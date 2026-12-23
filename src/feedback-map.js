import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { project, unproject } from './map.js';
import {
  commentSubmissionMessage,
  feedbackMarkerVisible,
  feedbackSubmissionMessage,
  feedbackPinBounceDuration,
  FeedbackValidationError,
  feedbackCategories,
  feedbackLimits,
  mergeVisibleFeedback,
  moderateFeedback,
  providerDisplayName,
  publicAuthorName,
  validateFeedback
} from './feedback-domain.js';
import {
  authProviders,
  supabaseClientOptions,
  supabaseConfig as config
} from './supabase-config.js';
import { supabaseErrorMessage } from './supabase-error.js';
import { toast } from './toast.js';
import modelCatalogUrl from '../assets/model-thumbnails/tour-model-catalog.webp?url';
import {
  normalizeTourActorVariant,
  tourModelOptions
} from './tour-model-options.js';
import { randomVisitorName } from './visitor-name-config.js';

const $ = selector => document.querySelector(selector);
const categoryLabels = Object.fromEntries(feedbackCategories.map(item => [item.id, item.label]));
const authReturnKey = 'vivu-feedback-auth-return';
const sendIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 4 16 8-16 8 3-8-3-8Zm3 8h13" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"/></svg>';
const modelCatalogOrder = [
  ...tourModelOptions.walk.map(option => ({ mode: 'walk', id: option.id })),
  ...tourModelOptions.fly.map(option => ({ mode: 'fly', id: option.id }))
];

const escapeHtml = value => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

const formatDate = value => {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '' : date.toLocaleDateString('vi-VN');
};

const sessionDisplayName = session => {
  const user = session?.user;
  return providerDisplayName(user?.user_metadata, user?.email);
};

export function createFeedbackMap({
  canvas,
  camera,
  map,
  stops,
  onHint,
  onFrame,
  onPickingChange,
  onFocusFeedback,
  onSelectLocation,
  onIdentityChange,
  onOpen
}) {
  const panel = $('#feedback-panel');
  const markerLayer = $('#feedback-markers');
  const cursorPin = $('#feedback-cursor-pin');
  const state = {
    client: null,
    session: null,
    feedback: [],
    comments: new Map(),
    groups: new Map(),
    selected: null,
    compose: null,
    previewPosition: null,
    view: 'feed',
    picking: false,
    dropping: false,
    dropToken: 0,
    pointerStart: null,
    visible: true,
    hint: '',
    displayName: '',
    anonymousName: '',
    onlineAnonymous: false,
    walkActorVariant: null,
    flyActorVariant: null,
    userPreferences: null
  };
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const point = new Vector3();
  const projected = new Vector3();
  const ground = new Plane(new Vector3(0, 1, 0), 0);
  const pinBounceDuration = feedbackPinBounceDuration(import.meta.env.VITE_FEEDBACK_PIN_BOUNCE_SECONDS);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobileLayout = matchMedia('(max-width: 700px)');
  cursorPin.style.setProperty('--feedback-pin-bounce-duration', `${pinBounceDuration}ms`);
  const enabled = Boolean(config.url && config.key);
  const feedbackAvailable = authProviders.length > 0;
  for (const selector of [
    '#feedback-general-link',
    '#feedback-pick-link',
    '#place-feedback-link',
    '#feedback-markers'
  ]) {
    const element = $(selector);
    if (element) element.hidden = !feedbackAvailable;
  }

  async function connect() {
    if (!enabled || !feedbackAvailable) return;
    const { createClient } = await import('@supabase/supabase-js');
    state.client = createClient(
      config.url,
      config.key,
      supabaseClientOptions({
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      })
    );
    const sessionResult = await state.client.auth.getSession();
    state.session = sessionResult.data.session;
    await loadProfile();
    onIdentityChange?.(identity());
    import('./global-chat.js')
      .then(({ createGlobalChat }) => createGlobalChat({
        client: state.client,
        session: state.session,
        // Sen only gets the place while its location pane is on screen.
        currentPlace: () => (state.selectedPlace && $('#place-detail')?.hidden === false
          ? { id: state.selectedPlace.id, name: state.selectedPlace.name }
          : null)
      }))
      .catch(error => {
        console.error('Không mở được trò chuyện chung.', error);
        toast.error('Chưa mở được trò chuyện chung. Thử tải lại trang nhé.');
      });
    state.client.auth.onAuthStateChange((_event, session) => {
      state.session = session;
      Promise.all([loadProfile(), loadFeedback()]).then(() => {
        renderPanel();
        onIdentityChange?.(identity());
        if (session) restoreAuthReturn();
      });
    });
    await loadFeedback();
    if (state.session) restoreAuthReturn();
    state.client
      .channel('vivu-feedback')
      .on('postgres_changes', {
        event: '*',
        schema: config.schema,
        table: 'feedback'
      }, loadFeedback)
      .on('postgres_changes', {
        event: '*',
        schema: config.schema,
        table: 'feedback_comments'
      }, () => {
        loadFeedback();
        if (state.selected) loadComments(state.selected.id);
      })
      .on('postgres_changes', {
        event: 'update',
        schema: config.schema,
        table: 'profiles'
      }, () => {
        Promise.all([loadProfile(), loadFeedback()]).then(() => {
          onIdentityChange?.(identity());
        });
      })
      .subscribe();
  }

  async function loadProfile() {
    if (!state.client || !state.session) {
      state.displayName = '';
      state.anonymousName = '';
      state.onlineAnonymous = true;
      state.walkActorVariant = null;
      state.flyActorVariant = null;
      state.userPreferences = null;
      return;
    }
    const { data, error } = await state.client
      .from('profiles')
      .select('display_name,anonymous_name,online_anonymous,walk_actor_variant,fly_actor_variant,user_preferences,label_preferences')
      .eq('id', state.session.user.id)
      .maybeSingle();
    if (error) {
      console.error(error);
      showNotice(`Không tải được hồ sơ: ${error.message}`, true);
      return;
    }
    state.displayName = data?.display_name?.trim() || sessionDisplayName(state.session);
    state.anonymousName = data?.anonymous_name ?? '';
    state.onlineAnonymous = Boolean(data?.online_anonymous);
    state.walkActorVariant = normalizeTourActorVariant('walk', data?.walk_actor_variant);
    state.flyActorVariant = normalizeTourActorVariant('fly', data?.fly_actor_variant);
    state.userPreferences = data?.user_preferences ?? data?.label_preferences ?? null;
  }

  async function attachCurrentProfiles(items) {
    if (!state.client || !items.length) return items;
    const userIds = [...new Set(items.map(item => item.author_id).filter(Boolean))];
    if (!userIds.length) return items;
    const { data, error } = await state.client.rpc('public_profile_names', { user_ids: userIds });
    if (error) {
      console.error(error);
      showNotice(`Không tải được tên hiện tại: ${supabaseErrorMessage(error)}`, true);
      return items;
    }
    const profiles = new Map((data ?? []).map(item => [item.id, {
      display_name: item.display_name,
      anonymous_name: item.anonymous_name
    }]));
    for (const item of items) {
      const profile = profiles.get(item.author_id);
      if (profile) item.author = profile;
    }
    return items;
  }

  async function loadFeedback() {
    if (!state.client) return false;
    const publicQuery = state.client
      .from('feedback')
      .select('id,scope,place_id,latitude,longitude,category,title,body,status,is_anonymous,author_id,deleted_at,created_at,comments:feedback_comments(count)')
      .is('deleted_at', null)
      .eq('visibility', 'public')
      .in('status', ['approved', 'resolved'])
      .is('comments.deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(250);
    const ownQuery = state.session
      ? state.client
        .from('feedback')
        .select('id,scope,place_id,latitude,longitude,category,title,body,visibility,status,is_anonymous,author_id,deleted_at,created_at,comments:feedback_comments(count)')
        .is('deleted_at', null)
        .eq('author_id', state.session.user.id)
        .in('status', ['pending', 'approved', 'resolved'])
        .is('comments.deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(50)
      : null;
    const [publicResult, ownResult] = await Promise.all([
      publicQuery,
      ownQuery ?? Promise.resolve({ data: [], error: null })
    ]);
    if (publicResult.error || ownResult.error) {
      const error = publicResult.error || ownResult.error;
      console.error(error);
      showNotice(`Không tải được góp ý: ${supabaseErrorMessage(error)}`, true);
      return false;
    }
    state.feedback = await attachCurrentProfiles(
      mergeVisibleFeedback(publicResult.data ?? [], ownResult.data ?? [])
    );
    if (state.selected && !state.feedback.some(item => item.id === state.selected.id)) {
      state.selected = null;
      state.view = 'feed';
      state.group = null;
    }
    buildGroups();
    renderPanel();
    onFrame();
    return true;
  }

  function buildGroups() {
    state.groups.clear();
    for (const feedback of state.feedback) {
      if (!feedbackMarkerVisible(feedback, state.session?.user.id)) continue;
      const key = feedback.scope === 'place'
        ? `place:${feedback.place_id}`
        : `location:${Number(feedback.latitude).toFixed(5)},${Number(feedback.longitude).toFixed(5)}`;
      const group = state.groups.get(key) ?? { id: key, items: [], position: null };
      group.items.push(feedback);
      if (!group.position) {
        if (feedback.scope === 'place') {
          const stop = stops.find(item => item.id === feedback.place_id);
          if (stop) group.position = new Vector3(stop.anchor[0], stop.labelHeight + 3, stop.anchor[1]);
        } else {
          const [x, z] = project([feedback.longitude, feedback.latitude]);
          group.position = new Vector3(x, 4, z);
        }
      }
      state.groups.set(key, group);
    }
    markerLayer.replaceChildren();
    for (const group of state.groups.values()) {
      if (!group.position) continue;
      const button = document.createElement('button');
      const resolved = group.items.every(item => item.status === 'resolved');
      button.className = `feedback-marker ${resolved ? 'feedback-resolved' : 'feedback-pending'}`;
      button.type = 'button';
      button.title = group.items.length > 1
        ? `${group.items.length} góp ý tại vị trí này`
        : group.items[0].title;
      button.setAttribute('aria-label', button.title);
      button.innerHTML = `<span>${group.items.length > 1 ? group.items.length : '●'}</span>`;
      button.onclick = () => openGroup(group);
      markerLayer.append(button);
      group.element = button;
    }
  }

  function update() {
    markerLayer.hidden = !feedbackAvailable || !state.visible;
    if (state.visible) {
      for (const group of state.groups.values()) {
        if (!group.element || !group.position) continue;
        projected.copy(group.position).project(camera);
        const visible = Math.abs(projected.x) < .98
          && Math.abs(projected.y) < .96
          && Math.abs(projected.z) <= 1;
        group.element.hidden = !visible;
        if (!visible) continue;
        group.element.style.left = `${(projected.x + 1) / 2 * canvas.clientWidth}px`;
        group.element.style.top = `${(1 - projected.y) / 2 * canvas.clientHeight}px`;
      }
    }
    if (state.previewPosition && !state.picking) {
      projected.copy(state.previewPosition).project(camera);
      const visible = Math.abs(projected.x) < .98
        && Math.abs(projected.y) < .96
        && Math.abs(projected.z) <= 1;
      cursorPin.hidden = !visible;
      if (visible) {
        cursorPin.style.left = `${(projected.x + 1) / 2 * canvas.clientWidth}px`;
        cursorPin.style.top = `${(1 - projected.y) / 2 * canvas.clientHeight}px`;
        cursorPin.classList.add('feedback-cursor-pin-locked');
      }
    }
  }

  function openGroup(group) {
    if (!feedbackAvailable) return;
    if (group.items.length === 1) {
      openThread(group.items[0]);
      return;
    }
    onFocusFeedback?.(group.items[0]);
    state.view = 'feed';
    state.group = group.items;
    openPanel();
    renderPanel();
  }

  function openFeed(scope = 'all') {
    if (!feedbackAvailable) return;
    clearPreview();
    stopPicking();
    state.view = 'feed';
    state.group = null;
    state.filter = scope;
    state.selected = null;
    openPanel();
    renderPanel();
  }

  async function openThread(feedback) {
    if (!feedbackAvailable) return;
    onFocusFeedback?.(feedback);
    clearPreview();
    stopPicking();
    state.selected = feedback;
    state.view = 'thread';
    state.group = null;
    openPanel();
    renderPanel();
    await loadComments(feedback.id);
  }

  async function loadComments(feedbackId) {
    if (!state.client) return;
    const { data, error } = await state.client
      .from('feedback_comments')
      .select('id,body,status,is_anonymous,author_id,deleted_at,created_at')
      .is('deleted_at', null)
      .eq('feedback_id', feedbackId)
      .order('created_at');
    if (error) {
      console.error(error);
      showNotice(`Không tải được bình luận: ${error.message}`, true);
      return;
    }
    state.comments.set(feedbackId, await attachCurrentProfiles(data ?? []));
    renderPanel();
  }

  function openComposer(compose) {
    if (!feedbackAvailable) return;
    if (compose.scope !== 'location') clearPreview();
    stopPicking();
    if (compose.scope !== 'location') cursorPin.hidden = true;
    state.compose = compose;
    state.view = 'compose';
    openPanel();
    renderPanel();
  }

  function openPlace(place) {
    if (!feedbackAvailable) return;
    openComposer({ scope: 'place', placeId: place.id, placeName: place.name });
  }

  function beginPick() {
    if (!feedbackAvailable) return;
    closePanel();
    clearPreview();
    state.dropping = false;
    state.picking = true;
    state.pointerStart = null;
    state.hint = $('#hint').textContent;
    document.body.classList.add('feedback-picking');
    cursorPin.hidden = true;
    cursorPin.classList.remove('feedback-cursor-pin-locked', 'feedback-cursor-pin-dropping');
    $('#feedback-pick-link').setAttribute('aria-pressed', 'true');
    onPickingChange(true);
    onHint('Vuốt để xoay · Hai ngón/chạm phải để kéo · Chạm để ghim');
  }

  function stopPicking({ preserveDrop = false } = {}) {
    state.picking = false;
    state.pointerStart = null;
    document.body.classList.remove('feedback-picking');
    if (!preserveDrop) {
      state.dropToken += 1;
      state.dropping = false;
      if (!state.previewPosition) cursorPin.classList.remove('feedback-cursor-pin-dropping');
      if (!state.previewPosition) cursorPin.hidden = true;
    }
    $('#feedback-pick-link').setAttribute('aria-pressed', 'false');
    onPickingChange(false);
    if (state.hint) onHint(state.hint);
    state.hint = '';
  }

  async function pickPoint(event) {
    if (!state.picking || state.dropping) return;
    const start = state.pointerStart;
    state.pointerStart = null;
    if (!start
      || event.pointerId !== start.pointerId
      || start.moved
      || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(pointer, camera);
    if (!raycaster.ray.intersectPlane(ground, point)) return;
    if (point.x < map.left || point.x > map.right || point.z < map.top || point.z > map.bottom) {
      showNotice('Hãy chọn một vị trí nằm trong phạm vi bản đồ Làng Sen.', true);
      return;
    }
    const [longitude, latitude] = unproject([point.x, point.z]);
    state.previewPosition = point.clone().setY(1.5);
    state.dropping = true;
    const dropToken = ++state.dropToken;
    onSelectLocation?.({ x: point.x, z: point.z, latitude, longitude });
    stopPicking({ preserveDrop: true });
    cursorPin.hidden = false;
    cursorPin.classList.add('feedback-cursor-pin-locked', 'feedback-cursor-pin-dropping');
    onFrame();
    if (mobileLayout.matches && !reducedMotion && pinBounceDuration > 0) {
      await new Promise(resolve => window.setTimeout(resolve, pinBounceDuration));
    }
    if (dropToken !== state.dropToken || !state.previewPosition || !state.dropping) return;
    state.dropping = false;
    openComposer({ scope: 'location', latitude, longitude });
  }

  function moveCursorPin(event) {
    if (!state.picking || state.dropping || state.previewPosition) return;
    if (state.pointerStart && event.pointerId === state.pointerStart.pointerId) {
      const moved = Math.hypot(
        event.clientX - state.pointerStart.x,
        event.clientY - state.pointerStart.y
      ) > 8;
      if (moved) {
        state.pointerStart.moved = true;
        cursorPin.hidden = true;
      }
      return;
    }
    if (event.pointerType === 'touch') return;
    const rect = canvas.getBoundingClientRect();
    cursorPin.style.left = `${event.clientX - rect.left}px`;
    cursorPin.style.top = `${event.clientY - rect.top}px`;
    cursorPin.hidden = false;
  }

  function openPanel() {
    if (panel.hidden) onOpen?.();
    document.body.classList.add('feedback-panel-open');
    panel.hidden = false;
    panel.classList.remove('feedback-panel-error');
  }

  function closePanel({ preservePreview = false } = {}) {
    if (!state.picking && !preservePreview) clearPreview();
    panel.hidden = true;
    document.body.classList.remove('feedback-panel-open');
  }

  function clearPreview() {
    state.dropToken += 1;
    state.dropping = false;
    state.previewPosition = null;
    cursorPin.hidden = true;
    cursorPin.classList.remove('feedback-cursor-pin-locked', 'feedback-cursor-pin-dropping');
  }

  function dismiss() {
    stopPicking();
    clearPreview();
    state.compose = null;
    state.selected = null;
    state.group = null;
    state.view = 'feed';
    panel.hidden = true;
    document.body.classList.remove('feedback-panel-open');
  }

  function showNotice(message, error = false) {
    if (error) toast.error(message);
    else toast.success(message);
  }

  function publicName(item) {
    return publicAuthorName(item);
  }

  function targetLabel(item) {
    if (item.scope === 'place') return stops.find(stop => stop.id === item.place_id)?.name || 'Địa điểm Vi Vu';
    if (item.scope === 'location') return `${Number(item.latitude).toFixed(5)}° B · ${Number(item.longitude).toFixed(5)}° Đ`;
    return 'Góp ý tổng thể';
  }

  function feedbackStatusLabel(status) {
    if (status === 'resolved') return 'Đã xử lý';
    if (status === 'approved') return '';
    return 'Chờ kiểm duyệt';
  }

  function feedbackStatusBadge(item) {
    const label = feedbackStatusLabel(item.status);
    return label
      ? `<span class="feedback-status ${escapeHtml(item.status)}">${label}</span>`
      : '';
  }

  const resolvedIcon = '<svg class="feedback-resolved-icon" viewBox="0 0 24 24" role="img" aria-label="Đã xử lý"><circle cx="12" cy="12" r="9"/><path d="m7.5 12 3 3 6-6.5"/></svg>';

  function renderFeed() {
    const items = state.group ?? state.feedback.filter(item =>
      state.filter && state.filter !== 'all' ? item.scope === state.filter : true);
    const cards = items.map(item => {
      const commentCount = Number(item.comments?.[0]?.count ?? state.comments.get(item.id)?.length ?? 0);
      return `
        <div class="feedback-card-shell ${item.status === 'resolved' ? 'is-resolved' : ''} ${item.author_id === state.session?.user.id ? 'is-own' : ''}">
          <button class="feedback-card" type="button" data-feedback-id="${escapeHtml(item.id)}">
            <span class="feedback-title-row">
              <strong>${escapeHtml(item.title)}</strong>
              ${item.status === 'resolved' ? resolvedIcon : ''}
            </span>
            <span class="feedback-badges">
              <span class="feedback-scope">${escapeHtml(targetLabel(item))}</span>
              <span class="feedback-kind ${categoryClass(item.category)}">${escapeHtml(categoryLabels[item.category])}</span>
              ${feedbackStatusBadge(item)}
            </span>
            <span class="feedback-excerpt">${escapeHtml(item.body)}</span>
            <span class="feedback-card-byline">
              <span class="feedback-author">${escapeHtml(publicName(item))}</span>
              <time datetime="${escapeHtml(item.created_at)}">${escapeHtml(formatDate(item.created_at))}</time>
              <span class="feedback-comment-count">${commentCount} bình luận</span>
            </span>
          </button>
          ${item.author_id === state.session?.user.id ? `<button class="feedback-delete-own" type="button" data-delete-feedback="${escapeHtml(item.id)}">Xóa góp ý</button>` : ''}
        </div>`;
    }).join('');
    return `
      <div class="feedback-panel-heading">
        <div><small>GÓP Ý CỦA CỘNG ĐỒNG</small><h2>${state.group ? 'Góp ý tại vị trí này' : 'Trên bản đồ Vi Vu'}</h2></div>
        <button type="button" data-feedback-action="close" aria-label="Đóng">×</button>
      </div>
      <div class="feedback-actions">
        <button type="button" class="primary" data-feedback-action="pick"><svg aria-hidden="true"><use href="#location-tag-icon"/></svg>Ghim góp ý trên bản đồ</button>
        <button type="button" data-feedback-action="system"><svg aria-hidden="true"><use href="#feedback-icon"/></svg>Góp ý tổng thể</button>
      </div>
      <div class="feedback-tabs" role="tablist">
        ${['all', 'location', 'place', 'system'].map(scope => `
          <button type="button" role="tab" aria-selected="${state.filter === scope || (!state.filter && scope === 'all')}"
            data-feedback-filter="${scope}">${({ all: 'Tất cả', location: 'Vị trí', place: 'Địa điểm', system: 'Tổng thể' })[scope]}</button>
        `).join('')}
      </div>
      <div class="feedback-feed">
        ${enabled ? (cards || '<p class="feedback-empty">Chưa có góp ý nào đang hiện trong mục này.</p>') :
          '<p class="feedback-config">Chưa cấu hình Supabase. Xem hướng dẫn trong README.</p>'}
      </div>
    `;
  }

  function renderThread() {
    const item = state.selected;
    if (!item) return renderFeed();
    const comments = state.comments.get(item.id) ?? [];
    const list = comments.map(comment => `
      <article class="feedback-comment ${comment.status === 'pending' ? 'pending' : ''}">
        <div>
          <b class="feedback-author">${escapeHtml(publicName(comment))}</b>
          <small>${comment.status === 'pending' ? 'Chờ kiểm duyệt · ' : ''}${escapeHtml(formatDate(comment.created_at))}</small>
        </div>
        <p>${escapeHtml(comment.body)}</p>
        ${comment.author_id === state.session?.user.id ? `<button class="feedback-delete-own comment-delete" type="button" data-delete-comment="${escapeHtml(comment.id)}">Xóa</button>` : ''}
      </article>
    `).join('');
    const identity = state.session ? '' : authButtons('Đăng nhập để trả lời');
    return `
      <div class="feedback-panel-heading">
        <button type="button" class="feedback-back" data-feedback-action="back">←</button>
        <div><small>${escapeHtml(targetLabel(item))}</small><h2>${escapeHtml(item.title)}</h2></div>
        <button type="button" data-feedback-action="close" aria-label="Đóng">×</button>
      </div>
      <div class="feedback-thread-scroll">
        <article class="feedback-original ${item.status === 'resolved' ? 'is-resolved' : ''}">
          <div class="feedback-card-topline">
            <span class="feedback-badges">
              <span class="feedback-scope">${escapeHtml(targetLabel(item))}</span>
              <span class="feedback-kind ${categoryClass(item.category)}">${escapeHtml(categoryLabels[item.category])}</span>
              ${feedbackStatusBadge(item)}
            </span>
            ${item.status === 'resolved' ? resolvedIcon : ''}
            ${item.author_id === state.session?.user.id ? `<button class="feedback-delete-own" type="button" data-delete-feedback="${escapeHtml(item.id)}">Xóa góp ý</button>` : ''}
          </div>
          <p class="feedback-thread-body">${escapeHtml(item.body)}</p>
          <div class="feedback-card-byline">
            <span class="feedback-author">${escapeHtml(publicName(item))}</span>
            <time datetime="${escapeHtml(item.created_at)}">${escapeHtml(formatDate(item.created_at))}</time>
            <span class="feedback-comment-count">${comments.length} bình luận</span>
          </div>
        </article>
        <h3>${comments.length ? `Bình luận · ${comments.length}` : 'Chưa có bình luận'}</h3>
        <div class="feedback-comments">${list}</div>
      </div>
      ${identity}
      ${item.status === 'pending' ? '<p class="feedback-waiting">Góp ý này đang chờ kiểm duyệt. Bạn có thể bình luận sau khi được duyệt.</p>' : `
      <form id="feedback-comment-form" class="feedback-comment-form" ${state.session ? '' : 'hidden'}>
        <textarea name="body" rows="2" minlength="2" maxlength="2000" required placeholder="Bổ sung thông tin hoặc nguồn đối chiếu…"></textarea>
        <label class="feedback-anonymous"><input type="checkbox" name="anonymous"> Ẩn danh</label>
        <label class="feedback-alias" data-anonymous-field hidden>Bí danh<input name="anonymous_name" maxlength="60" value="${escapeHtml(state.anonymousName)}" placeholder="Ví dụ: Lan Sen"></label>
        <button class="primary feedback-submit" type="submit">${sendIcon} Gửi bình luận</button>
      </form>`}
    `;
  }

  function composeTarget() {
    if (!state.compose) return '';
    if (state.compose.scope === 'place') return state.compose.placeName || 'Địa điểm đã chọn';
    if (state.compose.scope === 'location') return `${state.compose.latitude.toFixed(5)}° B · ${state.compose.longitude.toFixed(5)}° Đ`;
    return 'Góp ý tổng thể';
  }

  function authButtons(action) {
    const providers = {
      google: `
        <button class="auth-google" type="button" data-feedback-auth="google">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z"/><path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.17v2.85A11 11 0 0 0 12 23Z"/><path fill="#fbbc05" d="M5.84 14.11A6.6 6.6 0 0 1 5.5 12c0-.73.12-1.44.34-2.11V7.04H2.17A11 11 0 0 0 1 12c0 1.78.43 3.46 1.17 4.96l3.67-2.85Z"/><path fill="#ea4335" d="M12 5.36c1.62 0 3.07.56 4.21 1.64l3.16-3.16A10.57 10.57 0 0 0 12 1 11 11 0 0 0 2.17 7.04l3.67 2.85C6.71 7.29 9.14 5.36 12 5.36Z"/></svg>
          Google
        </button>`,
      facebook: `
        <button class="auth-facebook" type="button" data-feedback-auth="facebook">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.7 22v-9h3l.45-3.5H13.7V7.27c0-1.01.28-1.7 1.73-1.7h1.85V2.44c-.32-.04-1.42-.13-2.7-.13-2.67 0-4.5 1.63-4.5 4.62V9.5H7.06V13h3.02v9h3.62Z"/></svg>
          Facebook
        </button>`
    };
    return `
      <div class="feedback-login">
        <span>${escapeHtml(action)}</span>
        ${authProviders.map(provider => providers[provider]).join('')}
      </div>`;
  }

  function renderComposer() {
    const identity = state.session ? '' : authButtons('Đăng nhập để gửi');
    return `
      <div class="feedback-panel-heading">
        <button type="button" class="feedback-back" data-feedback-action="back">←</button>
        <div><small>GÓP Ý TRỰC TIẾP</small><h2>${escapeHtml(composeTarget())}</h2></div>
        <button type="button" data-feedback-action="close" aria-label="Đóng">×</button>
      </div>
      ${enabled ? identity : '<p class="feedback-config">Chưa cấu hình Supabase. Góp ý chưa được gửi.</p>'}
      <form id="feedback-compose-form" class="feedback-compose-form">
        <fieldset class="feedback-category-picker">
          <legend>Loại góp ý</legend>
          <div>${feedbackCategories.filter(item => item.id !== 'general').map(item => `
            <button type="button" class="${categoryClass(item.id)}" data-feedback-category="${item.id}" aria-pressed="false">${item.label}</button>
          `).join('')}</div>
          <small>Không chọn loại nào sẽ ghi là “Góp ý chung”.</small>
          <input type="hidden" name="category" value="general">
        </fieldset>
        <label>Tiêu đề<input name="title" minlength="${feedbackLimits.titleMin}" maxlength="${feedbackLimits.titleMax}" required placeholder="Mô tả ngắn điều bạn nhận thấy"></label>
        <label>Chi tiết<textarea name="body" rows="4" minlength="${feedbackLimits.bodyMin}" maxlength="${feedbackLimits.bodyMax}" required placeholder="Vị trí có gì? Phần nào cần bổ sung, sửa hoặc kiểm chứng? Có thể kèm liên kết nguồn."></textarea></label>
        <div class="feedback-compose-options">
          <div class="feedback-visibility-picker">
            <span>Cách gửi</span>
            <button type="button" data-feedback-visibility aria-pressed="false">
              <span data-feedback-visibility-label>Đăng công khai trên Vi Vu</span>
              <i aria-hidden="true"></i>
            </button>
            <input type="hidden" name="visibility" value="public">
          </div>
          <label class="feedback-anonymous"><input type="checkbox" name="anonymous"> Ẩn danh công khai</label>
        </div>
        <label class="feedback-alias" data-anonymous-field hidden>Bí danh<input name="anonymous_name" maxlength="60" value="${escapeHtml(state.anonymousName)}" placeholder="Ví dụ: Lan Sen"></label>
        <p class="feedback-review-note">Nội dung công khai sẽ xuất hiện sau khi quản trị viên duyệt.</p>
        <button class="primary feedback-submit" type="submit" ${state.session && enabled ? '' : 'disabled'}>${sendIcon} Gửi góp ý</button>
      </form>
    `;
  }

  function renderPanel() {
    const login = $('#header-login');
    const adminLink = $('#header-admin-link');
    const sessionGroup = $('#header-session');
    const greeting = $('#header-greeting');
    if (login) login.hidden = !feedbackAvailable || Boolean(state.session);
    if (adminLink) adminLink.hidden = !state.session;
    if (sessionGroup) sessionGroup.hidden = !state.session;
    if (greeting) {
      greeting.textContent = state.session
        ? `Xin chào ${state.displayName || sessionDisplayName(state.session)}`
        : '';
    }
    const currentDraft = capturePanelDraft();
    const markup = state.view === 'thread'
      ? renderThread()
      : state.view === 'compose'
        ? renderComposer()
        : renderFeed();
    panel.dataset.view = state.view;
    panel.innerHTML = markup;
    bindPanel();
    restorePanelDraft(currentDraft);
  }

  function capturePanelDraft() {
    const composeForm = panel.querySelector('#feedback-compose-form');
    if (composeForm) {
      const form = new FormData(composeForm);
      return {
        view: 'compose',
        title: form.get('title'),
        body: form.get('body'),
        category: form.get('category'),
        visibility: form.get('visibility'),
        anonymous: form.has('anonymous'),
        anonymousName: form.get('anonymous_name')
      };
    }
    const commentForm = panel.querySelector('#feedback-comment-form');
    if (commentForm) {
      const form = new FormData(commentForm);
      return {
        view: 'thread',
        comment: form.get('body'),
        anonymousComment: form.has('anonymous'),
        anonymousName: form.get('anonymous_name')
      };
    }
    return null;
  }

  function restorePanelDraft(draft) {
    if (!draft) return;
    const form = panel.querySelector(draft.view === 'compose'
      ? '#feedback-compose-form'
      : '#feedback-comment-form');
    if (!form) return;
    if (draft.view === 'compose') {
      form.elements.title.value = draft.title ?? '';
      form.elements.body.value = draft.body ?? '';
      form.elements.category.value = draft.category ?? 'general';
      form.elements.visibility.value = draft.visibility ?? 'public';
      form.elements.anonymous.checked = Boolean(draft.anonymous);
      if (form.elements.anonymous_name) form.elements.anonymous_name.value = draft.anonymousName ?? state.anonymousName;
      const selectedCategory = form.querySelector(`[data-feedback-category="${CSS.escape(String(draft.category ?? ''))}"]`);
      if (selectedCategory && draft.category !== 'general') selectedCategory.setAttribute('aria-pressed', 'true');
      const visibilityToggle = form.querySelector('[data-feedback-visibility]');
      if (draft.visibility === 'private' && visibilityToggle) {
        visibilityToggle.setAttribute('aria-pressed', 'true');
        form.querySelector('[data-feedback-visibility-label]').textContent = 'Chỉ gửi riêng cho quản trị viên';
      }
    } else {
      form.elements.body.value = draft.comment ?? '';
      form.elements.anonymous.checked = Boolean(draft.anonymousComment);
      if (form.elements.anonymous_name) form.elements.anonymous_name.value = draft.anonymousName ?? state.anonymousName;
    }
    syncAnonymousField(form);
  }

  function rememberAuthReturn() {
    const draft = capturePanelDraft();
    sessionStorage.setItem(authReturnKey, JSON.stringify({
      view: state.view,
      compose: state.compose,
      selectedId: state.selected?.id ?? null,
      draft
    }));
  }

  function restoreAuthReturn() {
    const raw = sessionStorage.getItem(authReturnKey);
    if (!raw) return;
    let saved;
    try {
      saved = JSON.parse(raw);
    } catch {
      sessionStorage.removeItem(authReturnKey);
      return;
    }
    sessionStorage.removeItem(authReturnKey);
    if (saved.view === 'compose' && saved.compose) {
      if (saved.compose.scope === 'location') {
        onFocusFeedback?.(saved.compose);
      } else if (saved.compose.scope === 'place') {
        onFocusFeedback?.({ scope: 'place', place_id: saved.compose.placeId });
      }
      state.compose = saved.compose;
      state.view = 'compose';
      if (saved.compose.scope === 'location') {
        const [x, z] = project([saved.compose.longitude, saved.compose.latitude]);
        state.previewPosition = new Vector3(x, 1.5, z);
      }
      openPanel();
      renderPanel();
      restorePanelDraft(saved.draft);
      onFrame();
      return;
    }
    if (saved.view === 'thread' && saved.selectedId) {
      const feedback = state.feedback.find(item => item.id === saved.selectedId);
      if (feedback) {
        openThread(feedback).then(() => restorePanelDraft(saved.draft));
      }
    }
  }

  function bindPanel() {
    panel.querySelector('[data-feedback-action="close"]')?.addEventListener('click', closePanel);
    panel.querySelector('[data-feedback-action="back"]')?.addEventListener('click', () => openFeed(state.compose?.scope || 'all'));
    panel.querySelector('[data-feedback-action="pick"]')?.addEventListener('click', beginPick);
    panel.querySelector('[data-feedback-action="system"]')?.addEventListener('click', () =>
      openComposer({ scope: 'system' }));
    panel.querySelectorAll('[data-feedback-filter]').forEach(button => {
      button.onclick = () => {
        state.group = null;
        state.filter = button.dataset.feedbackFilter;
        renderPanel();
      };
    });
    panel.querySelectorAll('[data-feedback-id]').forEach(button => {
      button.onclick = () => {
        const feedback = state.feedback.find(item => item.id === button.dataset.feedbackId);
        if (feedback) openThread(feedback);
      };
    });
    panel.querySelectorAll('[data-feedback-auth]').forEach(button => {
      button.onclick = () => signIn(button.dataset.feedbackAuth);
    });
    panel.querySelectorAll('[data-feedback-category]').forEach(button => {
      button.onclick = () => {
        const wasSelected = button.getAttribute('aria-pressed') === 'true';
        panel.querySelectorAll('[data-feedback-category]').forEach(item =>
          item.setAttribute('aria-pressed', String(!wasSelected && item === button)));
        panel.querySelector('[name="category"]').value = wasSelected ? 'general' : button.dataset.feedbackCategory;
      };
    });
    panel.querySelector('[data-feedback-visibility]')?.addEventListener('click', event => {
      const button = event.currentTarget;
      const isPrivate = button.getAttribute('aria-pressed') !== 'true';
      button.setAttribute('aria-pressed', String(isPrivate));
      panel.querySelector('[name="visibility"]').value = isPrivate ? 'private' : 'public';
      panel.querySelector('[data-feedback-visibility-label]').textContent = isPrivate
        ? 'Chỉ gửi riêng cho quản trị viên'
        : 'Đăng công khai trên Vi Vu';
    });
    panel.querySelectorAll('[name="anonymous"]').forEach(checkbox => {
      checkbox.addEventListener('change', () => syncAnonymousField(checkbox.form));
    });
    panel.querySelectorAll('[data-delete-feedback]').forEach(button => {
      button.onclick = () => deleteOwnFeedback(button.dataset.deleteFeedback);
    });
    panel.querySelectorAll('[data-delete-comment]').forEach(button => {
      button.onclick = () => deleteOwnComment(button.dataset.deleteComment);
    });
    panel.querySelector('#feedback-compose-form')?.addEventListener('submit', submitFeedback);
    panel.querySelector('#feedback-comment-form')?.addEventListener('submit', submitComment);
    panel.querySelectorAll('form').forEach(syncAnonymousField);
  }

  function syncAnonymousField(form) {
    const checkbox = form?.elements?.anonymous;
    const field = form?.querySelector('[data-anonymous-field]');
    if (!checkbox || !field) return;
    field.hidden = !checkbox.checked;
    form.elements.anonymous_name.required = checkbox.checked;
  }

  async function saveAnonymousName(form) {
    if (!state.client || !state.session || !form.has('anonymous')) return null;
    const anonymousName = String(form.get('anonymous_name') ?? '').trim();
    if (!anonymousName || anonymousName.length > 60) {
      throw new FeedbackValidationError('anonymous_name', 'Bí danh phải có từ 1 đến 60 ký tự.');
    }
    return saveAnonymousAlias(anonymousName);
  }

  async function saveAnonymousAlias(value) {
    if (!state.client || !state.session) {
      throw new Error('Hãy đăng nhập trước khi lưu bí danh.');
    }
    const anonymousName = String(value ?? '').trim();
    if (!anonymousName || anonymousName.length > 60) {
      throw new FeedbackValidationError('anonymous_name', 'Bí danh phải có từ 1 đến 60 ký tự.');
    }
    if (anonymousName !== state.anonymousName) {
      const { error } = await state.client
        .from('profiles')
        .update({ anonymous_name: anonymousName })
        .eq('id', state.session.user.id);
      if (error) throw error;
      state.anonymousName = anonymousName;
    }
    onIdentityChange?.(identity());
    return anonymousName;
  }

  function identity() {
    return {
      signedIn: Boolean(state.session),
      userId: state.session?.user.id ?? null,
      accessToken: state.session?.access_token ?? null,
      refreshToken: state.session?.refresh_token ?? null,
      displayName: state.session
        ? state.displayName || sessionDisplayName(state.session)
        : '',
      anonymousName: state.anonymousName,
      onlineAnonymous: !state.session || state.onlineAnonymous,
      walkActorVariant: state.walkActorVariant,
      flyActorVariant: state.flyActorVariant,
      preferences: state.userPreferences,
      providers: [...authProviders]
    };
  }

  async function saveProfile({
    displayName,
    anonymousName,
    onlineAnonymous,
    walkActorVariant,
    flyActorVariant
  }) {
    if (!state.client || !state.session) throw new Error('Hãy đăng nhập trước khi sửa hồ sơ.');
    const cleanDisplayName = String(displayName ?? '').trim().replace(/\s+/g, ' ');
    const cleanAlias = String(anonymousName ?? '').trim().replace(/\s+/g, ' ');
    if (!cleanDisplayName || cleanDisplayName.length > 120) {
      throw new FeedbackValidationError('display_name', 'Tên hiển thị phải có từ 1 đến 120 ký tự.');
    }
    if (cleanAlias.length > 60) {
      throw new FeedbackValidationError('anonymous_name', 'Bí danh không được quá 60 ký tự.');
    }
    const cleanWalkActorVariant = normalizeTourActorVariant('walk', walkActorVariant);
    const cleanFlyActorVariant = normalizeTourActorVariant('fly', flyActorVariant);
    const { error } = await state.client
      .from('profiles')
      .update({
        display_name: cleanDisplayName,
        anonymous_name: cleanAlias || null,
        online_anonymous: Boolean(onlineAnonymous),
        walk_actor_variant: cleanWalkActorVariant,
        fly_actor_variant: cleanFlyActorVariant
      })
      .eq('id', state.session.user.id);
    if (error) throw error;
    state.displayName = cleanDisplayName;
    state.anonymousName = cleanAlias;
    state.onlineAnonymous = Boolean(onlineAnonymous);
    state.walkActorVariant = cleanWalkActorVariant;
    state.flyActorVariant = cleanFlyActorVariant;
    await Promise.all([loadFeedback(), loadCurrentThreadProfiles()]);
    renderPanel();
    onIdentityChange?.(identity());
  }

  async function saveUserPreferences(preferences) {
    if (!state.client || !state.session) return false;
    const { error } = await state.client
      .from('profiles')
      .update({
        user_preferences: preferences,
        label_preferences: preferences.labels
      })
      .eq('id', state.session.user.id);
    if (error) throw error;
    state.userPreferences = preferences;
    return true;
  }

  async function loadCurrentThreadProfiles() {
    if (!state.selected) return;
    const comments = state.comments.get(state.selected.id) ?? [];
    await attachCurrentProfiles(comments);
  }

  async function deleteOwnFeedback(id) {
    if (!state.client || !await toast.confirmDelete('góp ý này')) return;
    const { error } = await state.client.rpc('delete_my_feedback', { target_id: id });
    if (error) {
      showNotice(`Không xóa được góp ý: ${error.message}`, true);
      return;
    }
    state.selected = null;
    state.view = 'feed';
    showNotice('Đã xóa góp ý.');
    await loadFeedback();
  }

  async function deleteOwnComment(id) {
    if (!state.client || !await toast.confirmDelete('bình luận này')) return;
    const { error } = await state.client.rpc('delete_my_feedback_comment', { target_id: id });
    if (error) {
      showNotice(`Không xóa được bình luận: ${error.message}`, true);
      return;
    }
    showNotice('Đã xóa bình luận.');
    if (state.selected) await loadComments(state.selected.id);
  }

  async function signIn(provider, { rememberFeedback = true } = {}) {
    if (!authProviders.includes(provider)) {
      showNotice('Nhà cung cấp đăng nhập này hiện đã được tắt.', true);
      return false;
    }
    if (!enabled || !state.client) {
      showNotice('Chưa cấu hình Supabase; không thể đăng nhập.', true);
      return false;
    }
    if (rememberFeedback) rememberAuthReturn();
    const { error } = await state.client.auth.signInWithOAuth({
      provider,
      options: { redirectTo: new URL(location.pathname, location.origin).href }
    });
    if (error) {
      if (rememberFeedback) sessionStorage.removeItem(authReturnKey);
      showNotice(`Không đăng nhập được: ${error.message}`, true);
      return false;
    }
    return true;
  }

  async function claimTourSession(sessionId, claimKey) {
    if (!state.client || !state.session) return false;
    const { data, error } = await state.client.rpc('claim_tour_session', {
      target_session_id: sessionId,
      target_claim_key: claimKey
    });
    if (error) throw error;
    return Boolean(data);
  }

  async function loadMyTourMetrics() {
    if (!state.client || !state.session) {
      throw new Error('Hãy đăng nhập để xem tổng hành trình.');
    }
    const { data, error } = await state.client.rpc('my_tour_metrics');
    if (error) throw error;
    if (!Array.isArray(data) || !data[0]) {
      throw new Error('Không nhận được tổng hành trình của tài khoản.');
    }
    return data[0];
  }

  async function submitFeedback(event) {
    event.preventDefault();
    if (!state.session || !state.client) {
      showNotice('Hãy đăng nhập trước khi gửi góp ý.', true);
      return;
    }
    const form = new FormData(event.currentTarget);
    try {
      const feedback = validateFeedback({
        ...state.compose,
        category: form.get('category'),
        title: form.get('title'),
        content: form.get('body'),
        visibility: form.get('visibility'),
        anonymous: form.has('anonymous')
      });
      const moderation = moderateFeedback(`${feedback.title}\n${feedback.content}`);
      await saveAnonymousName(form);
      const { data: created, error } = await state.client.from('feedback').insert({
        scope: feedback.scope,
        place_id: feedback.placeId,
        latitude: feedback.latitude,
        longitude: feedback.longitude,
        category: feedback.category,
        title: feedback.title,
        body: feedback.content,
        visibility: feedback.visibility,
        status: 'pending',
        moderation_reasons: moderation.reasons,
        is_anonymous: feedback.anonymous,
        author_id: state.session.user.id
      }).select('id').single();
      if (error) throw error;
      const receipt = await state.client
        .from('feedback')
        .select('status')
        .eq('id', created.id)
        .single();
      if (receipt.error) {
        console.error(receipt.error);
        const refreshed = await loadFeedback();
        closePanel({ preservePreview: !refreshed });
        showNotice('Góp ý đã được gửi, nhưng chưa xác nhận được trạng thái hiển thị.', true);
        return;
      }
      const refreshed = await loadFeedback();
      closePanel({ preservePreview: !refreshed });
      showNotice(feedbackSubmissionMessage(receipt.data.status, feedback.visibility));
    } catch (error) {
      showNotice(error instanceof FeedbackValidationError ? error.message : `Không gửi được: ${error.message}`, true);
    }
  }

  async function submitComment(event) {
    event.preventDefault();
    if (!state.session || !state.client || !state.selected) return;
    const feedbackId = state.selected.id;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = String(form.get('body') ?? '').trim();
    if (body.length < 2 || body.length > 2000) {
      showNotice('Bình luận phải có từ 2 đến 2000 ký tự.', true);
      return;
    }
    try {
      await saveAnonymousName(form);
    } catch (error) {
      showNotice(error.message, true);
      return;
    }
    const { data: created, error } = await state.client.from('feedback_comments').insert({
      feedback_id: feedbackId,
      body,
      author_id: state.session.user.id,
      is_anonymous: form.has('anonymous'),
      status: 'pending',
      moderation_reasons: moderateFeedback(body).reasons
    }).select('id').single();
    if (error) {
      showNotice(`Không gửi được bình luận: ${error.message}`, true);
      return;
    }
    const receipt = await state.client
      .from('feedback_comments')
      .select('status')
      .eq('id', created.id)
      .single();
    if (receipt.error) {
      console.error(receipt.error);
      showNotice('Bình luận đã được gửi, nhưng chưa xác nhận được trạng thái hiển thị.', true);
      await loadComments(feedbackId);
      return;
    }
    const activeForm = state.selected?.id === feedbackId
      ? panel.querySelector('#feedback-comment-form')
      : null;
    (activeForm ?? formElement).reset();
    const submissionMessage = commentSubmissionMessage(receipt.data.status);
    if (submissionMessage) showNotice(submissionMessage);
    await loadComments(feedbackId);
  }

  function categoryClass(category) {
    if (category === 'suggestion') return 'feedback-yellow';
    if (category === 'missing') return 'feedback-orange';
    if (category === 'position') return 'feedback-blue';
    if (category === 'source') return 'feedback-purple';
    if (category === 'bug') return 'feedback-red';
    return 'feedback-green';
  }

  canvas.addEventListener('pointerdown', event => {
    if (!state.picking || event.button !== 0) return;
    if (!event.isPrimary) {
      state.pointerStart = null;
      cursorPin.hidden = true;
      return;
    }
    state.pointerStart = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
      moved: false
    };
    if (event.pointerType === 'touch') cursorPin.hidden = true;
  });
  canvas.addEventListener('pointermove', moveCursorPin);
  canvas.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'touch') moveCursorPin(event);
  });
  canvas.addEventListener('pointerleave', () => {
    if (!state.previewPosition && !state.pointerStart && !state.dropping) cursorPin.hidden = true;
  });
  canvas.addEventListener('pointerup', pickPoint);
  canvas.addEventListener('pointercancel', () => { state.pointerStart = null; });
  window.addEventListener('pointerdown', event => {
    if (panel.hidden || state.picking || event.button !== 0) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (panel.contains(target)
      || target.closest('#feedback-general-link, #place-feedback-link, #feedback-markers')) {
      return;
    }
    dismiss();
  });
  $('#feedback-general-link').addEventListener('click', () => openFeed());
  $('#feedback-pick-link').addEventListener('click', () => {
    if (state.picking) stopPicking();
    else beginPick();
  });
  $('#place-feedback-link').addEventListener('click', event => {
    const place = event.currentTarget.feedbackPlace;
    if (place) openPlace(place);
  });
  $('#header-login').addEventListener('click', () => signIn(authProviders[0]));
  let profileBaseline = null;
  const profileForm = $('#profile-dialog-form');
  const profileSubmit = profileForm?.querySelector('button[type="submit"]');
  const modelPanels = {
    walk: $('#profile-model-panel-walk'),
    fly: $('#profile-model-panel-fly')
  };
  const modelContainers = {
    walk: $('#profile-walk-models'),
    fly: $('#profile-fly-models')
  };
  function selectedProfileModel(mode) {
    const selected = profileForm?.querySelector(`input[name="profile-${mode}-model"]:checked`);
    return normalizeTourActorVariant(mode, selected?.value);
  }
  function normalizedProfileValues() {
    return {
      displayName: $('#profile-display-name').value.trim().replace(/\s+/g, ' '),
      anonymousName: $('#profile-anonymous-name').value.trim().replace(/\s+/g, ' '),
      onlineAnonymous: $('#profile-online-anonymous').checked,
      walkActorVariant: selectedProfileModel('walk'),
      flyActorVariant: selectedProfileModel('fly')
    };
  }
  function syncProfileSubmitState() {
    if (!profileSubmit || !profileBaseline) return;
    const current = normalizedProfileValues();
    profileSubmit.disabled = current.displayName === profileBaseline.displayName
      && current.anonymousName === profileBaseline.anonymousName
      && current.onlineAnonymous === profileBaseline.onlineAnonymous
      && current.walkActorVariant === profileBaseline.walkActorVariant
      && current.flyActorVariant === profileBaseline.flyActorVariant;
  }
  function resetProfileBaseline(value = normalizedProfileValues()) {
    profileBaseline = {
      displayName: value.displayName.trim().replace(/\s+/g, ' '),
      anonymousName: value.anonymousName.trim().replace(/\s+/g, ' '),
      onlineAnonymous: Boolean(value.onlineAnonymous),
      walkActorVariant: normalizeTourActorVariant('walk', value.walkActorVariant),
      flyActorVariant: normalizeTourActorVariant('fly', value.flyActorVariant)
    };
    syncProfileSubmitState();
  }
  function renderProfileModels(mode, selectedVariant) {
    const container = modelContainers[mode];
    if (!container) return;
    const normalized = normalizeTourActorVariant(mode, selectedVariant);
    container.replaceChildren();
    for (const option of tourModelOptions[mode]) {
      const label = document.createElement('label');
      label.className = 'profile-model-choice';
      label.style.setProperty('--model-color', option.color);
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = `profile-${mode}-model`;
      input.value = option.id ?? '';
      input.checked = option.id === normalized;
      const preview = document.createElement('span');
      preview.className = 'profile-model-preview';
      preview.setAttribute('aria-hidden', 'true');
      const thumbnailIndex = modelCatalogOrder.findIndex(item =>
        item.mode === mode && item.id === option.id
      );
      const column = thumbnailIndex % 4;
      const row = Math.floor(thumbnailIndex / 4);
      preview.style.backgroundImage = `url("${modelCatalogUrl}")`;
      preview.style.backgroundPosition = `${column * 100 / 3}% ${row * 100 / 5}%`;
      preview.dataset.random = String(option.id === null);
      const copy = document.createElement('span');
      copy.className = 'profile-model-copy';
      const title = document.createElement('strong');
      title.textContent = option.label;
      const description = document.createElement('span');
      description.textContent = option.description;
      copy.append(title, description);
      label.append(input, preview, copy);
      container.append(label);
    }
  }
  function selectProfileModelMode(mode, focus = false) {
    for (const tab of document.querySelectorAll('[data-profile-model-mode]')) {
      const selected = tab.dataset.profileModelMode === mode;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focus) tab.focus();
    }
    for (const [panelMode, panel] of Object.entries(modelPanels)) {
      if (panel) panel.hidden = panelMode !== mode;
    }
  }
  renderProfileModels('walk', state.walkActorVariant);
  renderProfileModels('fly', state.flyActorVariant);
  selectProfileModelMode('walk');
  for (const tab of document.querySelectorAll('[data-profile-model-mode]')) {
    tab.addEventListener('click', () => selectProfileModelMode(tab.dataset.profileModelMode));
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      selectProfileModelMode(
        tab.dataset.profileModelMode === 'walk' ? 'fly' : 'walk',
        true
      );
    });
  }
  $('#header-profile')?.addEventListener('click', () => {
    if (!state.session) return;
    $('#profile-display-name').value = state.displayName || sessionDisplayName(state.session);
    const anonymousNameInput = $('#profile-anonymous-name');
    anonymousNameInput.value = state.anonymousName;
    $('#profile-online-anonymous').checked = state.onlineAnonymous;
    renderProfileModels('walk', state.walkActorVariant);
    renderProfileModels('fly', state.flyActorVariant);
    selectProfileModelMode('walk');
    $('#profile-dialog-status').textContent = '';
    resetProfileBaseline();
    $('#profile-dialog').showModal();
  });
  $('#profile-random-name')?.addEventListener('click', () => {
    const input = $('#profile-anonymous-name');
    input.value = randomVisitorName(input.value);
    syncProfileSubmitState();
  });
  for (const input of [
    $('#profile-display-name'),
    $('#profile-anonymous-name'),
    $('#profile-online-anonymous'),
    modelContainers.walk,
    modelContainers.fly
  ]) {
    input?.addEventListener('input', syncProfileSubmitState);
    input?.addEventListener('change', syncProfileSubmitState);
  }
  $('#profile-dialog-cancel')?.addEventListener('click', () => $('#profile-dialog').close());
  $('#profile-dialog-logout')?.addEventListener('click', async () => {
    if (!state.client || !state.session) return;
    $('#profile-dialog').close();
    const confirmed = await toast.confirm('Ở lại vi vu thêm đã?', {
      confirmLabel: 'Mai quay lại nhé',
      cancelLabel: 'Vi vu tiếp',
      tone: 'warning'
    });
    if (!confirmed) return;
    const { error } = await state.client.auth.signOut();
    if (error) {
      toast.error(`Không đăng xuất được: ${error.message}`);
      return;
    }
    toast.success('Đã đăng xuất. Hẹn gặp lại bạn!');
  });
  profileForm?.addEventListener('submit', async event => {
    event.preventDefault();
    if (!profileSubmit || profileSubmit.disabled) return;
    profileSubmit.disabled = true;
    $('#profile-dialog-status').textContent = 'Đang lưu hồ sơ…';
    try {
      const values = normalizedProfileValues();
      await saveProfile({
        displayName: values.displayName,
        anonymousName: values.anonymousName,
        onlineAnonymous: values.onlineAnonymous,
        walkActorVariant: values.walkActorVariant,
        flyActorVariant: values.flyActorVariant
      });
      resetProfileBaseline(values);
      $('#profile-dialog-status').textContent = 'Đã cập nhật hồ sơ Vi Vu.';
      toast.success('Đã cập nhật hồ sơ.');
      $('#profile-dialog').close();
    } catch (error) {
      $('#profile-dialog-status').textContent = error.message;
      toast.error(error.message);
    } finally {
      syncProfileSubmitState();
    }
  });

  onIdentityChange?.(identity());
  renderPanel();
  connect().catch(error => {
    console.error(error);
    showNotice(`Không kết nối được Supabase: ${error.message}`, true);
  });

  return {
    update,
    beginPick,
    openPlace,
    openFeed,
    isPicking: () => state.picking,
    previewPosition: () => state.previewPosition,
    setVisible: visible => {
      state.visible = visible;
      update();
    },
    setSelectedPlace: place => {
      $('#place-feedback-link').feedbackPlace = place;
      state.selectedPlace = place;
    },
    cancelPick: stopPicking,
    dismiss,
    identity,
    signIn,
    claimTourSession,
    loadMyTourMetrics,
    saveAnonymousAlias,
    saveProfile,
    saveUserPreferences
  };
}
