import * as T from 'three';
import { createPerson, posePerson } from './models/people.js';
import { createToyPlane } from './models/toy-plane.js';
import {
  createTourMetrics,
  formatTourDistance,
  formatTourDuration,
  normalizePresencePayload,
  normalizeTravelerName
} from './online-tour-domain.js';
import { supabaseClientOptions, supabaseConfig } from './supabase-config.js';
import { supabaseErrorMessage } from './supabase-error.js';
import { toast } from './toast.js';

const channelTopic = `vivu-online-${supabaseConfig.profile || 'local'}`;
const anonymousKey = 'vivu-online-name';
const remoteLimit = 24;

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
    object.geometry?.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      material?.map?.dispose();
      material?.dispose();
    }
  });
}

function actorFor(mode, name) {
  const root = new T.Group();
  const actor = mode === 'fly'
    ? createToyPlane()
    : createPerson('walker', 'young-man-casual');
  root.add(actor);
  const label = roundedLabel(name);
  label.position.y = mode === 'fly' ? 2 : 2.35;
  root.add(label);
  root.userData = { actor, label, bornAt: performance.now(), mode };
  return root;
}

function anonymousName() {
  const cached = localStorage.getItem(anonymousKey);
  if (cached && normalizeTravelerName(cached).startsWith('Du khách ')) return cached;
  const name = `Du khách ${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
  localStorage.setItem(anonymousKey, name);
  return name;
}

export { anonymousName };

export function createOnlineTour({ scene, bounds, reducedMotion, onFrame, onMetrics, onRoster = () => {} }) {
  const metrics = createTourMetrics(0);
  const actors = new Map();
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
  let disposed = false;
  const announced = new Set();

  function removeActor(id) {
    const actor = actors.get(id);
    if (!actor) return;
    disposeObject(actor);
    actors.delete(id);
    onRoster(actors.size + Number(Boolean(session)));
  }

  function spawnEffect(root, time = performance.now()) {
    root.userData.bornAt = time;
    root.scale.setScalar(reducedMotion ? 1 : .02);
    document.body.classList.add('tour-arrival');
    window.setTimeout(() => document.body.classList.remove('tour-arrival'), 1600);
  }

  function upsertRemote(payload, announce = false) {
    const state = normalizePresencePayload(payload);
    if (!state || state.sessionId === session?.id) return;
    if (
      state.x < bounds.left - 1 || state.x > bounds.right + 1 ||
      state.z < bounds.top - 1 || state.z > bounds.bottom + 1 ||
      state.y < -10 || state.y > 260
    ) return;
    if (!actors.has(state.sessionId) && actors.size >= remoteLimit) return;
    let root = actors.get(state.sessionId);
    if (!root) {
      root = actorFor(state.mode, state.name);
      root.position.set(state.x, state.y, state.z);
      root.userData.target = new T.Vector3(state.x, state.y, state.z);
      root.userData.targetYaw = state.yaw;
      scene.add(root);
      actors.set(state.sessionId, root);
      spawnEffect(root);
      onRoster(actors.size + 1);
    } else if (root.userData.mode !== state.mode || root.userData.name !== state.name) {
      const previous = root.position.clone();
      disposeObject(root);
      root = actorFor(state.mode, state.name);
      root.position.copy(previous);
      root.userData.target = new T.Vector3(state.x, state.y, state.z);
      root.userData.targetYaw = state.yaw;
      scene.add(root);
      actors.set(state.sessionId, root);
    }
    root.userData.name = state.name;
    root.userData.mode = state.mode;
    root.userData.target.set(state.x, state.y, state.z);
    root.userData.targetYaw = state.yaw;
    if (announce && !announced.has(state.sessionId)) {
      announced.add(state.sessionId);
      toast.success(`${state.name} đã đặt chân đến quê Bác.`);
    }
    onFrame();
  }

  function reconcilePresence() {
    if (!channel || !session) return;
    const current = channel.presenceState();
    const present = new Set();
    for (const states of Object.values(current)) {
      for (const raw of states) {
        const state = normalizePresencePayload(raw);
        if (!state || state.sessionId === session.id) continue;
        present.add(state.sessionId);
        upsertRemote(state);
      }
    }
    for (const id of actors.keys()) if (!present.has(id)) removeActor(id);
  }

  async function connectRealtime() {
    realtimeErrorShown = false;
    if (!supabaseConfig.url || !supabaseConfig.key) {
      toast.warning('Chế độ nhiều người đang dùng ngoại tuyến vì chưa cấu hình Supabase.');
      return;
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
        presence: { key: session.id },
        broadcast: { self: false }
      }
    });
    channel
      .on('presence', { event: 'sync' }, reconcilePresence)
      .on('presence', { event: 'join' }, ({ newPresences }) => {
        for (const state of newPresences ?? []) upsertRemote(state, true);
      })
      .on('presence', { event: 'leave' }, ({ leftPresences }) => {
        for (const raw of leftPresences ?? []) {
          const state = normalizePresencePayload(raw);
          if (!state || state.sessionId === session.id) continue;
          if (actors.has(state.sessionId)) {
            removeActor(state.sessionId);
            toast.info(`Tạm biệt ${state.name} và xin hẹn gặp lại!`);
          }
          announced.delete(state.sessionId);
        }
        onFrame();
      })
      .on('broadcast', { event: 'traveler-position' }, ({ payload }) => {
        upsertRemote(payload);
      });
    channel.subscribe(async (status, error) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        realtimeReady = false;
        toast.error(`Chưa kết nối được phòng vi vu: ${error?.message || 'Realtime tạm thời gián đoạn.'}`);
        return;
      }
      if (status !== 'SUBSCRIBED' || !session) return;
      realtimeReady = true;
      realtimeErrorShown = false;
      const tracked = await channel.track({
        sessionId: session.id,
        name: session.name,
        mode: session.mode,
        x: session.position.x,
        y: session.position.y,
        z: session.position.z,
        yaw: session.yaw
      });
      if (tracked !== 'ok') {
        toast.error('Chưa đồng bộ được danh tính trong phòng vi vu.');
      }
    });
  }

  async function persist(snapshot) {
    if (!client || !session) return true;
    const { error } = await client.from('tour_sessions').insert({
      session_id: session.id,
      is_anonymous: session.anonymous,
      mode: session.mode,
      duration_seconds: Math.min(86400, Math.round(snapshot.seconds)),
      distance_meters: Math.min(2000000, Math.round(snapshot.distanceMeters)),
      started_at: session.startedAt
    });
    if (error) {
      toast.error(`Chưa lưu được thống kê chuyến đi: ${supabaseErrorMessage(error)}`);
      return false;
    }
    return true;
  }

  async function join({ name, anonymous, mode, position, yaw }) {
    if (session) await leave({ persist: true, announce: false });
    const id = crypto.randomUUID();
    session = {
      id,
      name: normalizeTravelerName(name, anonymousName()),
      anonymous: Boolean(anonymous),
      mode,
      position: position.clone(),
      yaw,
      startedAt: new Date().toISOString()
    };
    activeSeconds = 0;
    lastUpdate = 0;
    metrics.reset(session.position, 0);
    localActor = actorFor(mode, session.name);
    localActor.position.copy(position);
    localActor.rotation.y = yaw + Math.PI;
    localActor.visible = perspective === 'third';
    localActor.userData.name = session.name;
    scene.add(localActor);
    spawnEffect(localActor);
    onMetrics({ seconds: 0, distanceMeters: 0 });
    onRoster(1);
    toast.success(`${session.name} đã đặt chân đến quê Bác.`);
    onFrame();
    await connectRealtime();
  }

  async function leave({ persist: save = true, announce = true } = {}) {
    if (!session) return;
    const snapshot = metrics.snapshot(activeSeconds * 1000);
    const displayName = session.name;
    if (save) await persist(snapshot);
    if (announce) toast.info(`Tạm biệt ${displayName} và xin hẹn gặp lại!`);
    if (channel) {
      await channel.untrack();
      await client?.removeChannel(channel);
    }
    if (localActor) disposeObject(localActor);
    localActor = null;
    for (const id of [...actors.keys()]) removeActor(id);
    channel = null;
    realtimeReady = false;
    session = null;
    activeSeconds = 0;
    announced.clear();
    onFrame();
    onRoster(0);
  }

  async function setMode(mode, position, yaw) {
    if (!session || !['walk', 'fly'].includes(mode)) return;
    session.mode = mode;
    session.position.copy(position);
    session.yaw = yaw;
    if (localActor) disposeObject(localActor);
    localActor = actorFor(mode, session.name);
    localActor.position.copy(position);
    localActor.rotation.y = yaw + Math.PI;
    localActor.visible = perspective === 'third';
    localActor.userData.name = session.name;
    scene.add(localActor);
    spawnEffect(localActor);
    if (channel) {
      const tracked = await channel.track({
        sessionId: session.id,
        name: session.name,
        mode: session.mode,
        x: position.x,
        y: position.y,
        z: position.z,
        yaw
      });
      if (tracked !== 'ok') {
        toast.error('Chưa đổi được nhân vật trong phòng vi vu.');
      }
    }
    onFrame();
  }

  function update(dt, position, yaw, active = true) {
    if (!session || disposed) return;
    if (active) activeSeconds += Math.min(.1, Math.max(0, dt));
    session.position.copy(position);
    session.yaw = yaw;
    const snapshot = metrics.sample(position, activeSeconds * 1000, active);
    if (localActor) {
      localActor.position.copy(position);
      localActor.rotation.y = yaw + Math.PI;
      if (session.mode === 'walk') posePerson(localActor.userData.actor, 'walker', activeSeconds * 8);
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
        else posePerson(root.userData.actor, 'walker', now * .008);
        const life = (now - root.userData.bornAt) / 1000;
        if (life < .65) root.scale.setScalar(T.MathUtils.smoothstep(life / .65, 0, 1));
      }
    }
    if (localActor && !reducedMotion) {
      const life = (now - localActor.userData.bornAt) / 1000;
      if (life < .65) localActor.scale.setScalar(T.MathUtils.smoothstep(life / .65, 0, 1));
    }
    if (channel && realtimeReady && now - lastBroadcast >= 125) {
      lastBroadcast = now;
      void channel.send({
        type: 'broadcast',
        event: 'traveler-position',
        payload: {
          sessionId: session.id,
          name: session.name,
          mode: session.mode,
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
    }
    onFrame();
  }

  function setPerspective(next) {
    perspective = next === 'third' ? 'third' : 'first';
    if (localActor) localActor.visible = perspective === 'third';
    onFrame();
  }

  return {
    join,
    leave,
    update,
    setMode,
    setPerspective,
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
      return actors.size + Number(Boolean(session));
    },
    async dispose() {
      disposed = true;
      await leave({ persist: true, announce: false });
    }
  };
}
