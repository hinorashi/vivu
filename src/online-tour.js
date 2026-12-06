import * as T from 'three';
import { createPerson, posePerson } from './models/people.js';
import { createToyPlane, planeVariants } from './models/toy-plane.js';
import {
  chooseTourModelVariant,
  createTourMetrics,
  createTourOperationQueue,
  formatTourPresenceCount,
  formatTourDistance,
  formatTourDuration,
  normalizeLocomotionState,
  normalizePresencePayload,
  normalizeTravelerName
} from './online-tour-domain.js';
import { supabaseClientOptions, supabaseConfig } from './supabase-config.js';
import { supabaseErrorMessage } from './supabase-error.js';
import { toast } from './toast.js';
import {
  normalizeTourActorVariant,
  tourModelVariants
} from './tour-model-options.js';
import { isLegacyRandomVisitorName, randomVisitorName } from './visitor-name-config.js';
import { collisionBody } from './collision.js';

const channelTopic = `vivu-online-${supabaseConfig.profile || 'local'}`;
const anonymousKey = 'vivu-online-name';
const pendingSessionPrefix = 'vivu-online-pending-session:';
const remoteLimit = 24;
const onlinePersonVariants = Object.freeze(tourModelVariants('walk'));

function roundedLabel(text) {
  const label = document.createElement('canvas');
  label.width = 512;
  label.height = 104;
  const context = label.getContext('2d');
  context.clearRect(0, 0, label.width, label.height);
  context.fillStyle = '#284635e8';
  context.strokeStyle = '#fff8e8';
  context.lineWidth = 5;
  context.beginPath();
  context.roundRect(8, 8, 496, 88, 24);
  context.fill();
  context.stroke();
  context.fillStyle = '#fffdf2';
  context.font = '700 34px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const compact = text.length > 25 ? `${text.slice(0, 24)}…` : text;
  context.fillText(compact, 256, 52, 450);
  const sprite = new T.Sprite(new T.SpriteMaterial({
    map: new T.CanvasTexture(label),
    transparent: true,
    depthTest: false,
    depthWrite: false
  }));
  sprite.scale.set(2.6, .53, 1);
  sprite.renderOrder = 50;
  return sprite;
}

function disposeObject(root) {
  root.removeFromParent();
  root.traverse(object => {
    if (!object.isMesh && !object.isSprite) return;
    if (object.userData.sharedImportedAsset) return;
    object.geometry?.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      material?.map?.dispose();
      material?.dispose();
    }
  });
}

async function actorFor(mode, name, variantSeed, requestedVariant) {
  const root = new T.Group();
  const variants = mode === 'fly' ? planeVariants : onlinePersonVariants;
  const actorVariant = chooseTourModelVariant(variantSeed, variants, requestedVariant);
  let actor;
  let mixer = null;
  let action = null;
  let locomotion = null;
  if (mode === 'walk' && actorVariant.startsWith('poly-')) {
    const [{ loadHeritagePersonVariant }, { createImportedPerson }] = await Promise.all([
      import('./heritage-assets.js'),
      import('./models/imported-assets.js')
    ]);
    const source = await loadHeritagePersonVariant(actorVariant);
    const imported = createImportedPerson(source.scene, source.animations, source.height);
    actor = imported.root;
    actor.traverse(object => {
      if (object.isMesh) object.userData.sharedImportedAsset = true;
    });
    mixer = imported.mixer;
    action = imported.action;
    locomotion = imported;
  } else {
    actor = mode === 'fly'
      ? createToyPlane(actorVariant)
      : createPerson('walker', actorVariant);
  }
  root.add(actor);
  const label = roundedLabel(name);
  label.position.y = mode === 'fly' ? 2 : 2.35;
  root.add(label);
  root.userData = {
    actor, actorVariant, label, bornAt: performance.now(), mode, mixer, action,
    animation: locomotion, locomotionState: 'idle'
  };
  return root;
}

function poseTravelerModel(root, state, phase) {
  const locomotion = normalizeLocomotionState(state);
  const running = locomotion.startsWith('run');
  posePerson(
    root.userData.actor,
    'walker',
    locomotion === 'idle' ? 0 : phase * (running ? 1.55 : 1),
    { stride: running ? .58 : .4 }
  );
}

function anonymousName() {
  const cached = localStorage.getItem(anonymousKey);
  if (cached && !isLegacyRandomVisitorName(cached)) return normalizeTravelerName(cached);
  const name = randomVisitorName(cached);
  localStorage.setItem(anonymousKey, name);
  return name;
}

export { anonymousName };

export function createOnlineTour({ scene, bounds, reducedMotion, onFrame, onMetrics, onRoster = () => {} }) {
  const metrics = createTourMetrics(0);
  const runTourOperation = createTourOperationQueue();
  const actors = new Map();
  const pendingActors = new Set();
  const observed = new Map();
  const lobbyId = `lobby-${crypto.randomUUID()}`;
  let client = null;
  let channel = null;
  let localActor = null;
  let session = null;
  let perspective = 'first';
  let lastBroadcast = 0;
  let activeSeconds = 0;
  let lastUpdate = 0;
  let realtimeReady = false;
  let realtimeErrorShown = false;
  let remoteActorErrorShown = false;
  let lobbyPromise = null;
  let lastSentPose = '';
  let disposed = false;
  let labelsVisible = true;
  let lastRosterUpdate = 0;
  let lastLobbyCount = null;
  let lobbyNoticeTimer = null;
  let lastLocalSessionId = null;
  const announced = new Set();
  const seenNotices = new Set();
  const finalizations = new Set();

  function roster() {
    const participants = [];
    if (session) {
      participants.push({
        id: session.id,
        name: session.name,
        mode: session.mode,
        position: session.position.clone(),
        self: true
      });
    }
    for (const [id, state] of observed) {
      if (id === session?.id) continue;
      participants.push({
        id,
        name: state.name,
        mode: state.mode,
        position: state.position.clone(),
        self: false
      });
    }
    return participants;
  }

  function emitRoster(force = false) {
    const now = performance.now();
    if (!force && now - lastRosterUpdate < 1000) return;
    lastRosterUpdate = now;
    onRoster(roster());
  }

  function showActorLabel(root, visible) {
    if (root?.userData?.label) root.userData.label.visible = visible;
  }

  function removeActor(id) {
    const actor = actors.get(id);
    if (!actor) return;
    disposeObject(actor);
    actors.delete(id);
    emitRoster(true);
  }

  function removeObserved(id) {
    const existed = observed.delete(id);
    if (existed) emitRoster(true);
    return existed;
  }

  function spawnEffect(root, time = performance.now()) {
    root.userData.bornAt = time;
    root.scale.setScalar(reducedMotion ? 1 : .02);
    document.body.classList.add('tour-arrival');
    window.setTimeout(() => document.body.classList.remove('tour-arrival'), 1600);
  }

  function showSystemNotice(payload) {
    if (!payload || typeof payload !== 'object') return;
    if (!session) {
      scheduleLobbyNotice();
      return;
    }
    const id = `${String(payload.type)}:${String(payload.sessionId)}`;
    if (!id || seenNotices.has(id)) return;
    seenNotices.add(id);
    const name = normalizeTravelerName(payload.name);
    if (payload.type === 'join') {
      toast.system(`${name} đã đặt chân đến quê Bác.`, { tone: 'success' });
    } else if (payload.type === 'leave') {
      toast.system(`Tạm biệt ${name} và xin hẹn gặp lại!`);
    }

    if (seenNotices.size > 200) {
      for (const old of [...seenNotices].slice(0, 100)) seenNotices.delete(old);
    }
  }

  function observedPayload(sessionId, state) {
    return {
      sessionId,
      name: state.name,
      mode: state.mode,
      moving: state.moving,
      locomotion: state.locomotion,
      actorVariant: state.actorVariant,
      x: state.position.x,
      y: state.position.y,
      z: state.position.z,
      yaw: state.yaw
    };
  }

  function currentPresenceCount() {
    if (!channel) return 0;
    const ids = new Set();
    for (const states of Object.values(channel.presenceState())) {
      for (const raw of states) {
        const state = normalizePresencePayload(raw);
        if (state) ids.add(state.sessionId);
      }
    }
    return ids.size;
  }

  function scheduleLobbyNotice(delay = 350) {
    if (session || lobbyNoticeTimer !== null) return;
    lobbyNoticeTimer = window.setTimeout(() => {
      lobbyNoticeTimer = null;
      if (session) return;
      const count = currentPresenceCount();
      if (count === lastLobbyCount) return;
      lastLobbyCount = count;
      const message = formatTourPresenceCount(count);
      if (message) toast.system(message);
    }, delay);
  }

  function announceLobbyPresence() {
    if (!session) scheduleLobbyNotice(1500);
  }

  function realtimeCanPush() {
    if (!realtimeReady || !channel) return false;
    const canPush = channel.channelAdapter?.canPush;
    return typeof canPush === 'function'
      ? canPush.call(channel.channelAdapter)
      : true;
  }

  async function sendSystemNotice(type, traveler = session) {
    if (!realtimeCanPush() || !traveler) return false;
    const payload = {
      eventId: crypto.randomUUID(),
      sessionId: traveler.id,
      name: traveler.name,
      mode: traveler.mode,
      type
    };
    seenNotices.add(`${type}:${traveler.id}`);
    try {
      await channel.send({ type: 'broadcast', event: 'tour-notice', payload });
      return true;
    } catch (error) {
      if (!realtimeErrorShown) {
        realtimeErrorShown = true;
        toast.warning(`Chưa gửi được thông báo hệ thống: ${error.message}`);
      }
      return false;
    }
  }

  function upsertRemote(payload, announce = false) {
    const state = normalizePresencePayload(payload);
    if (!state || state.sessionId === session?.id) return;
    if (
      state.x < bounds.left - 1 || state.x > bounds.right + 1 ||
      state.z < bounds.top - 1 || state.z > bounds.bottom + 1 ||
      state.y < -10 || state.y > 260
    ) return;
    const existing = observed.get(state.sessionId);
    if (!existing && observed.size >= remoteLimit) return;
    const position = new T.Vector3(state.x, state.y, state.z);
    observed.set(state.sessionId, {
      name: state.name,
      mode: state.mode,
      moving: state.moving,
      locomotion: state.locomotion,
      actorVariant: state.actorVariant,
      position,
      yaw: state.yaw
    });
    if (!existing) emitRoster(true);
    if (!session) {
      onFrame();
      return;
    }
    if (!actors.has(state.sessionId) && actors.size >= remoteLimit) return;
    const root = actors.get(state.sessionId);
    if (!root || (
      root.userData.mode !== state.mode
      || root.userData.name !== state.name
      || (
        state.actorVariant
        && root.userData.actorVariant !== state.actorVariant
        && (state.mode === 'fly' ? planeVariants : onlinePersonVariants).includes(state.actorVariant)
      )
    )) {
      if (root) {
        disposeObject(root);
        actors.delete(state.sessionId);
      }
      if (!pendingActors.has(state.sessionId)) {
        pendingActors.add(state.sessionId);
        let retry = false;
        void actorFor(
          state.mode,
          state.name,
          `${state.sessionId}:${state.mode}`,
          state.actorVariant
        ).then(nextRoot => {
          const latest = observed.get(state.sessionId);
          if (
            !session || disposed || !latest
            || latest.mode !== state.mode
            || latest.name !== state.name
            || (
              latest.actorVariant
              && latest.actorVariant !== nextRoot.userData.actorVariant
            )
          ) {
            disposeObject(nextRoot);
            retry = Boolean(session && !disposed && latest);
            return;
          }
          const stale = actors.get(state.sessionId);
          if (stale) disposeObject(stale);
          showActorLabel(nextRoot, labelsVisible);
          nextRoot.position.copy(latest.position);
          nextRoot.userData.target = latest.position.clone();
          nextRoot.userData.targetYaw = latest.yaw;
          nextRoot.userData.name = latest.name;
          nextRoot.userData.moving = latest.moving;
          nextRoot.userData.locomotionState = latest.locomotion;
          scene.add(nextRoot);
          actors.set(state.sessionId, nextRoot);
          spawnEffect(nextRoot);
          if (announce && !announced.has(state.sessionId)) {
            announced.add(state.sessionId);
            showSystemNotice({
              eventId: `presence-join:${state.sessionId}`,
              sessionId: state.sessionId,
              name: latest.name,
              type: 'join'
            });
          }
          emitRoster(true);
          onFrame();
        }).catch(error => {
          console.error('Không dựng được actor Vi Vu từ xa.', error);
          if (!remoteActorErrorShown) {
            remoteActorErrorShown = true;
            toast.warning('Một mẫu người Vi Vu chưa tải được. Các khách khác vẫn tiếp tục trong phòng.');
          }
        }).finally(() => {
          pendingActors.delete(state.sessionId);
          const latest = observed.get(state.sessionId);
          if (retry && latest) {
            const payload = observedPayload(state.sessionId, latest);
            queueMicrotask(() => upsertRemote(payload, announce));
          }
        });
      }
      return;
    }
    root.userData.name = state.name;
    root.userData.mode = state.mode;
    root.userData.moving = state.moving;
    root.userData.locomotionState = state.locomotion;
    root.userData.target.set(state.x, state.y, state.z);
    root.userData.targetYaw = state.yaw;
    if (announce && !announced.has(state.sessionId)) {
      announced.add(state.sessionId);
      showSystemNotice({
        eventId: `presence-join:${state.sessionId}`,
        sessionId: state.sessionId,
        name: state.name,
        type: 'join'
      });
    }
    onFrame();
  }

  function reconcilePresence() {
    if (!channel) return;
    const current = channel.presenceState();
    const present = new Set();
    for (const states of Object.values(current)) {
      for (const raw of states) {
        const state = normalizePresencePayload(raw);
        if (!state || state.sessionId === session?.id) continue;
        present.add(state.sessionId);
        upsertRemote(state);
      }
    }
    for (const id of observed.keys()) if (!present.has(id)) {
      removeObserved(id);
      if (actors.has(id)) removeActor(id);
    }
    if (!session) scheduleLobbyNotice();
    else for (const id of actors.keys()) if (!present.has(id)) removeActor(id);
  }

  function sessionRow(traveler, snapshot) {
    return {
      session_id: traveler.id,
      user_id: traveler.userId,
      visitor_id: traveler.visitorId,
      traveler_name: traveler.name,
      claim_key: traveler.claimKey,
      is_anonymous: traveler.anonymous,
      mode: traveler.mode,
      duration_seconds: Math.min(86400, Math.round(snapshot.seconds)),
      distance_meters: Math.min(2000000, Math.round(snapshot.distanceMeters)),
      started_at: traveler.startedAt
    };
  }

  function pendingSessionKey(sessionId) {
    return `${pendingSessionPrefix}${sessionId}`;
  }

  function readPendingSession(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      const startedAt = Date.parse(value?.started_at);
      const valid = value
        && typeof value === 'object'
        && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/iu.test(value.session_id)
        && ['walk', 'fly'].includes(value.mode)
        && Number.isFinite(Number(value.duration_seconds))
        && Number(value.duration_seconds) >= 0
        && Number(value.duration_seconds) <= 86400
        && Number.isFinite(Number(value.distance_meters))
        && Number(value.distance_meters) >= 0
        && Number(value.distance_meters) <= 2000000
        && Number.isFinite(startedAt)
        && startedAt <= Date.now() + 5000
        && startedAt >= Date.now() - 2 * 86400000;
      if (valid) {
        return {
          session_id: value.session_id,
          user_id: value.user_id || null,
          visitor_id: value.visitor_id || null,
          traveler_name: value.traveler_name || 'Du khách Làng Sen',
          claim_key: value.claim_key || null,
          is_anonymous: Boolean(value.is_anonymous),
          mode: value.mode,
          duration_seconds: Number(value.duration_seconds),
          distance_meters: Number(value.distance_meters),
          started_at: value.started_at,
          finished: value.finished === true
        };
      }
      localStorage.removeItem(key);
      return null;
    } catch (error) {
      console.warn('Không đọc được checkpoint phiên vi vu.', error);
      try {
        localStorage.removeItem(key);
      } catch (removeError) {
        console.warn('Không xóa được checkpoint hỏng.', removeError);
      }
      return null;
    }
  }

  function writePendingSession(row, finished = false) {
    try {
      localStorage.setItem(pendingSessionKey(row.session_id), JSON.stringify({
        ...row,
        finished
      }));
    } catch (error) {
      console.warn('Không lưu được checkpoint phiên vi vu.', error);
    }
  }

  function clearPendingSession(sessionId) {
    try {
      localStorage.removeItem(pendingSessionKey(sessionId));
    } catch (error) {
      console.warn('Không xóa được checkpoint phiên vi vu.', error);
    }
  }

  function checkpoint() {
    if (!session) return;
    writePendingSession(sessionRow(session, metrics.snapshot(activeSeconds * 1000)));
  }

  const persistingSessions = new Map();

  function persistRow(row, options) {
    const pending = persistingSessions.get(row.session_id);
    if (pending) return pending;
    const request = saveSessionRow(row, options)
      .finally(() => persistingSessions.delete(row.session_id));
    persistingSessions.set(row.session_id, request);
    return request;
  }

  async function saveSessionRow(row, { warn = true } = {}) {
    if (!client) return false;
    try {
      // The RPC inserts with caller rights and reports an existing session_id as saved,
      // so retries succeed without opening read access to tour_sessions.
      const { error } = await client.rpc('record_tour_session', { session: row });
      if (!error) {
        clearPendingSession(row.session_id);
        return true;
      }
      if (warn) toast.error(`Chưa lưu được thống kê chuyến đi: ${supabaseErrorMessage(error)}`);
      else console.warn('Chưa đồng bộ được checkpoint phiên vi vu.', error);
    } catch (error) {
      if (warn) toast.error(`Chưa lưu được thống kê chuyến đi: ${error.message}`);
      else console.warn('Không đồng bộ được checkpoint phiên vi vu.', error);
      return false;
    }
    return false;
  }

  async function flushPendingSessions() {
    const keys = [];
    try {
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key?.startsWith(pendingSessionPrefix)) keys.push(key);
      }
    } catch (error) {
      console.warn('Không duyệt được checkpoint phiên vi vu.', error);
      return false;
    }
    const rows = keys
      .map(readPendingSession)
      .filter(row => row?.finished && row.session_id !== session?.id);
    const results = await Promise.all(rows.map(({ finished, ...row }) =>
      persistRow(row, { warn: false })));
    return results.every(Boolean);
  }

  async function connectLobbyInternal() {
    realtimeErrorShown = false;
    if (!supabaseConfig.url || !supabaseConfig.key) {
      toast.warning('Chế độ nhiều người đang dùng ngoại tuyến vì chưa cấu hình Supabase.');
      return false;
    }
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(
      supabaseConfig.url,
      supabaseConfig.key,
      supabaseClientOptions({
        persistSession: false,
        detectSessionInUrl: false,
        storageKey: 'vivu-online-presence'
      })
    );
    channel = client.channel(channelTopic, {
      config: {
        presence: { key: lobbyId },
        broadcast: { self: false }
      }
    });
    channel
      .on('presence', { event: 'sync' }, reconcilePresence)
      .on('presence', { event: 'join' }, ({ newPresences }) => {
        for (const raw of newPresences ?? []) {
          const state = normalizePresencePayload(raw);
          if (!state || state.sessionId === session?.id) continue;
          if (!session) {
            upsertRemote(state);
            scheduleLobbyNotice();
            continue;
          }
          upsertRemote(state);
          if (!announced.has(state.sessionId)) {
            announced.add(state.sessionId);
            showSystemNotice({
              eventId: `presence-join:${state.sessionId}`,
              sessionId: state.sessionId,
              name: state.name,
              type: 'join'
            });
          }
        }
      })
      .on('presence', { event: 'leave' }, ({ leftPresences }) => {
        for (const raw of leftPresences ?? []) {
          const state = normalizePresencePayload(raw);
          if (!state || state.sessionId === session?.id) continue;
          removeObserved(state.sessionId);
          if (!session) {
            if (state.sessionId === lastLocalSessionId) {
              lastLocalSessionId = null;
              lastLobbyCount = currentPresenceCount();
            } else {
              scheduleLobbyNotice();
            }
            continue;
          }
          if (actors.has(state.sessionId)) removeActor(state.sessionId);
          if (announced.has(state.sessionId)) showSystemNotice({
            eventId: `presence-leave:${state.sessionId}`,
            sessionId: state.sessionId,
            name: state.name,
            type: 'leave'
          });
          announced.delete(state.sessionId);
        }
        onFrame();
      })
      .on('broadcast', { event: 'traveler-position' }, ({ payload }) => {
        upsertRemote(payload);
        emitRoster();
      })
      .on('broadcast', { event: 'tour-notice' }, ({ payload }) => {
        showSystemNotice(payload);
      });
    if (!session) scheduleLobbyNotice(1500);
    await flushPendingSessions();
    await new Promise((resolve) => {
      channel.subscribe(async (status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          realtimeReady = false;
          if (!realtimeErrorShown) {
            realtimeErrorShown = true;
            toast.error(`Chưa kết nối được phòng vi vu: ${error?.message || 'Realtime tạm thời gián đoạn.'}`);
          }
          resolve(false);
          return;
        }
        if (status !== 'SUBSCRIBED') return;
        realtimeReady = true;
        realtimeErrorShown = false;
        void flushPendingSessions();
        if (!session) scheduleLobbyNotice();
        if (session) {
          try {
            await channel.track({
              sessionId: session.id,
              name: session.name,
              mode: session.mode,
              actorVariant: session.actorVariant,
              moving: Boolean(session.moving),
              locomotion: session.locomotion ?? 'idle',
              x: session.position.x,
              y: session.position.y,
              z: session.position.z,
              yaw: session.yaw
            });
          } catch (error) {
            console.warn('Không khôi phục được presence vi vu.', error);
          }
        }
        resolve(true);
      });
    });
    return realtimeReady;
  }

  function connectLobby() {
    if (realtimeReady) return Promise.resolve(true);
    if (lobbyPromise) return lobbyPromise;
    lobbyPromise = connectLobbyInternal()
      .finally(() => {
        if (!realtimeReady) lobbyPromise = null;
      });
    return lobbyPromise;
  }

  async function trackCurrentSession() {
    if (!realtimeCanPush() || !session) return;
    const payload = {
      sessionId: session.id,
      name: session.name,
      mode: session.mode,
      actorVariant: session.actorVariant,
      moving: Boolean(session.moving),
      locomotion: session.locomotion ?? 'idle',
      x: session.position.x,
      y: session.position.y,
      z: session.position.z,
      yaw: session.yaw
    };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const tracked = await channel.track(payload);
        if (tracked === 'ok') return true;
      } catch (error) {
        if (attempt === 1) console.warn('Không đồng bộ được presence vi vu.', error);
      }
      if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 250));
    }
    return false;
  }

  async function join({
    name,
    anonymous,
    userId,
    visitorId,
    accessToken,
    refreshToken,
    mode,
    position,
    yaw,
    actorVariants = {}
  }) {
    if (session) await leaveInternal({ persist: true, announce: false });
    await connectLobby();
    if (userId && accessToken && refreshToken) {
      const { error } = await client.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken
      });
      if (error) throw error;
    }
    const id = crypto.randomUUID();
    const joining = {
      id,
      name: normalizeTravelerName(name, anonymousName()),
      anonymous: Boolean(anonymous),
      userId: userId || null,
      visitorId: visitorId || crypto.randomUUID(),
      claimKey: crypto.randomUUID(),
      mode,
      position: position.clone(),
      yaw,
      actorVariants: {
        walk: normalizeTourActorVariant('walk', actorVariants.walk),
        fly: normalizeTourActorVariant('fly', actorVariants.fly)
      },
      startedAt: new Date().toISOString()
    };
    localActor = await actorFor(
      mode,
      joining.name,
      crypto.randomUUID(),
      joining.actorVariants[mode]
    );
    session = joining;
    activeSeconds = 0;
    lastUpdate = 0;
    metrics.reset(session.position, 0);
    session.actorVariant = localActor.userData.actorVariant;
    showActorLabel(localActor, labelsVisible);
    localActor.position.copy(position);
    localActor.rotation.y = yaw + Math.PI;
    localActor.visible = perspective === 'third';
    localActor.userData.name = session.name;
    scene.add(localActor);
    spawnEffect(localActor);
    onMetrics({ seconds: 0, distanceMeters: 0 });
    emitRoster(true);
    checkpoint();
    toast.system(`Chào mừng ${session.name} đến với Làng Sen Quê Bác.`, { tone: 'success' });
    onFrame();
    await trackCurrentSession();
    reconcilePresence();
    await sendSystemNotice('join');
  }

  async function leaveInternal({ persist: save = true, announce = true } = {}) {
    if (!session) return;
    const snapshot = metrics.snapshot(activeSeconds * 1000);
    const leaving = {
      ...session,
      position: session.position.clone()
    };
    const row = sessionRow(leaving, snapshot);
    lastLocalSessionId = leaving.id;
    writePendingSession(row, true);
    if (announce) toast.system(`Tạm biệt ${leaving.name} và xin hẹn gặp lại!`);
    const notice = sendSystemNotice('leave', leaving);
    if (save) {
      const savePromise = persistRow(row);
      finalizations.add(savePromise);
      void savePromise.finally(() => finalizations.delete(savePromise));
    }
    if (localActor) disposeObject(localActor);
    localActor = null;
    for (const id of [...actors.keys()]) removeActor(id);
    session = null;
    activeSeconds = 0;
    announced.clear();
    onFrame();
    emitRoster(true);
    try {
      await notice;
      if (realtimeCanPush()) await channel.untrack();
    } catch (error) {
      console.warn('Không gỡ được trạng thái phòng vi vu.', error);
    }
  }

  async function setMode(mode, position, yaw, requestedVariant) {
    if (!session || !['walk', 'fly'].includes(mode)) return;
    const nextVariants = {
      ...session.actorVariants,
      [mode]: normalizeTourActorVariant(mode, requestedVariant)
    };
    const nextActor = await actorFor(
      mode,
      session.name,
      crypto.randomUUID(),
      nextVariants[mode]
    );
    session.actorVariants = nextVariants;
    session.mode = mode;
    session.position.copy(position);
    session.yaw = yaw;
    if (localActor) disposeObject(localActor);
    localActor = nextActor;
    session.actorVariant = localActor.userData.actorVariant;
    showActorLabel(localActor, labelsVisible);
    localActor.position.copy(position);
    localActor.rotation.y = yaw + Math.PI;
    localActor.visible = perspective === 'third';
    localActor.userData.name = session.name;
    scene.add(localActor);
    spawnEffect(localActor);
    if (realtimeCanPush()) {
      await trackCurrentSession();
    }
    checkpoint();
    emitRoster(true);
    onFrame();
  }

  async function setIdentity(name, anonymous, actorVariants = session?.actorVariants ?? {}) {
    if (!session) return;
    const nextName = normalizeTravelerName(name, anonymousName());
    session.anonymous = Boolean(anonymous);
    const nextActorVariants = {
      walk: normalizeTourActorVariant('walk', actorVariants.walk),
      fly: normalizeTourActorVariant('fly', actorVariants.fly)
    };
    const variantChanged = nextActorVariants[session.mode] !== session.actorVariants[session.mode];
    const nameChanged = nextName !== session.name;
    if (!nameChanged && !variantChanged) return;
    const nextActor = await actorFor(
      session.mode,
      nextName,
      variantChanged ? crypto.randomUUID() : `${session.id}:${session.mode}`,
      variantChanged
        ? nextActorVariants[session.mode]
        : session.actorVariant
    );
    session.name = nextName;
    session.actorVariants = nextActorVariants;
    if (localActor) disposeObject(localActor);
    localActor = nextActor;
    session.actorVariant = localActor.userData.actorVariant;
    showActorLabel(localActor, labelsVisible);
    localActor.position.copy(session.position);
    localActor.rotation.y = session.yaw + Math.PI;
    localActor.visible = perspective === 'third';
    localActor.userData.name = session.name;
    scene.add(localActor);
    if (realtimeCanPush()) await trackCurrentSession();
    emitRoster(true);
    onFrame();
  }

  function update(dt, position, yaw, active = true, requestedLocomotion = false) {
    if (!session || disposed) return;
    const locomotion = normalizeLocomotionState(
      requestedLocomotion,
      typeof requestedLocomotion === 'boolean' ? requestedLocomotion : false
    );
    const moving = locomotion !== 'idle';
    if (active) activeSeconds += Math.min(.1, Math.max(0, dt));
    session.position.copy(position);
    session.yaw = yaw;
    session.moving = moving;
    session.locomotion = locomotion;
    const snapshot = metrics.sample(position, activeSeconds * 1000, active);
    if (localActor) {
      localActor.position.copy(position);
      localActor.rotation.y = yaw + Math.PI;
      if (session.mode === 'walk') {
        if (localActor.userData.animation) {
          localActor.userData.animation.update(dt, locomotion);
        } else poseTravelerModel(localActor, locomotion, activeSeconds * 8);
      }
      else localActor.userData.actor.getObjectByName('propeller').rotation.z += dt * 26;
    }
    const now = performance.now();
    for (const root of actors.values()) {
      root.position.lerp(root.userData.target, Math.min(1, dt * 10));
      root.rotation.y = T.MathUtils.lerp(
        root.rotation.y,
        root.userData.targetYaw + Math.PI,
        Math.min(1, dt * 10)
      );
      if (!reducedMotion) {
        if (root.userData.mode === 'fly') root.userData.actor.getObjectByName('propeller').rotation.z += dt * 26;
        else if (root.userData.animation) {
          root.userData.animation.update(dt, root.userData.locomotionState ?? 'idle');
        } else poseTravelerModel(root, root.userData.locomotionState ?? 'idle', now * .008);
        const life = (now - root.userData.bornAt) / 1000;
        if (life < .65) root.scale.setScalar(T.MathUtils.smoothstep(life / .65, 0, 1));
      }
    }
    if (localActor && !reducedMotion) {
      const life = (now - localActor.userData.bornAt) / 1000;
      if (life < .65) localActor.scale.setScalar(T.MathUtils.smoothstep(life / .65, 0, 1));
    }
    const poseKey = `${session.mode}:${locomotion}:${position.x.toFixed(2)}:${position.y.toFixed(2)}:${position.z.toFixed(2)}:${yaw.toFixed(3)}`;
    if (realtimeCanPush()
      && poseKey !== lastSentPose
      && now - lastBroadcast >= 200) {
      lastBroadcast = now;
      lastSentPose = poseKey;
      void channel.send({
        type: 'broadcast',
        event: 'traveler-position',
        payload: {
          sessionId: session.id,
          name: session.name,
          mode: session.mode,
          actorVariant: session.actorVariant,
          moving,
          locomotion,
          x: position.x,
          y: position.y,
          z: position.z,
          yaw
        }
      }).catch(error => {
        if (realtimeErrorShown) return;
        realtimeErrorShown = true;
        toast.warning(`Phòng vi vu đang chập chờn: ${error?.message || 'Chưa gửi được vị trí mới.'}`);
      });
    }
    if (now - lastUpdate >= 1000) {
      lastUpdate = now;
      onMetrics(snapshot);
      checkpoint();
      emitRoster(true);
    }
    onFrame();
  }

  function setPerspective(next) {
    perspective = next === 'third' ? 'third' : 'first';
    if (localActor) localActor.visible = perspective === 'third';
    onFrame();
  }

  function setLabelsVisible(visible) {
    labelsVisible = Boolean(visible);
    showActorLabel(localActor, labelsVisible);
    for (const actor of actors.values()) showActorLabel(actor, labelsVisible);
    onFrame();
  }

  return {
    join: input => runTourOperation(() => join(input)),
    leave: options => runTourOperation(() => leaveInternal(options)),
    update,
    setMode: (mode, position, yaw, requestedVariant) =>
      runTourOperation(() => setMode(mode, position, yaw, requestedVariant)),
    setIdentity: (name, anonymous, actorVariants) =>
      runTourOperation(() => setIdentity(name, anonymous, actorVariants)),
    setPerspective,
    setLabelsVisible,
    connectLobby,
    announceLobbyPresence,
    checkpoint,
    teleport(position) {
      if (!session) return;
      session.position.copy(position);
      metrics.sample(position, activeSeconds * 1000, false);
    },
    formatMetrics(snapshot) {
      return `${formatTourDuration(snapshot.seconds)} · ${formatTourDistance(snapshot.distanceMeters)}`;
    },
    get active() {
      return Boolean(session);
    },
    get session() {
      return session ? { ...session, position: session.position.clone() } : null;
    },
    get onlineCount() {
      return observed.size + Number(Boolean(session));
    },
    collisionActors() {
      return [...actors.entries()].map(([id, root]) => ({
        ...collisionBody(root.userData.mode, root.position),
        id
      }));
    },
    async dispose() {
      disposed = true;
      if (lobbyNoticeTimer !== null) {
        window.clearTimeout(lobbyNoticeTimer);
        lobbyNoticeTimer = null;
      }
      await runTourOperation(() => leaveInternal({ persist: true, announce: false }));
      await Promise.allSettled([...finalizations]);
      if (channel) {
        await client?.removeChannel(channel);
        channel = null;
        realtimeReady = false;
      }
    }
  };
}
