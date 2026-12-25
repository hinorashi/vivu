import {
  adminAuthorName,
  canToggleResolvedStatus,
  filterModerationItems,
  groupCommentsByFeedback,
  paginateItems,
  sortModerationItems,
  sortTourUsers,
  toggleVisibleStatus,
  visibleStatuses
} from './admin-domain.js';
import { loadAdminContactEmails, resolveAdminAccess } from './admin-access.js';
import { createKnowledgeAdmin } from './admin-knowledge.js';
import visitGraphUrl from '../assets/place-graph.json?url';
import { feedbackCategories, providerDisplayName } from './feedback-domain.js';
import { formatTourDuration } from './online-tour-domain.js';
import {
  authProviders,
  supabaseClientOptions,
  supabaseConfig as config
} from './supabase-config.js';
import { supabaseErrorMessage } from './supabase-error.js';
import { toast } from './toast.js';
import {
  formatVisitCount,
  normalizeGuideQuizAttempts,
  normalizeGuideQuizStats,
  normalizeSenQuestionUsers,
  normalizeTourSeries,
  normalizeTourStats,
  normalizeTourUsers,
  normalizeVisitActivity,
  normalizeVisitFeatures,
  normalizeVisitPlaces,
  normalizeVisitSeries,
  normalizeVisitStats,
  formatUsd,
  summarizeLlmUsage
} from './visitor-domain.js';

const $ = selector => document.querySelector(selector);
const requestedView = new URLSearchParams(location.search).get('view');
const validViews = new Set(['feedback', 'knowledge', 'dashboard']);
const categoryLabels = Object.fromEntries(feedbackCategories.map(item => [item.id, item.label]));
let visitPlaceLabels = new Map();
const visitFeatureLabels = {
  walk: 'Đi bộ',
  fly: 'Bay',
  tour360: 'Tour 360°',
  feedback: 'Góp ý',
  minimap: 'Sơ đồ vị trí'
};
const state = {
  client: null,
  session: null,
  knowledge: null,
  feedback: [],
  comments: [],
  visitStats: null,
  visitSeries: [],
  visitError: '',
  visitActivity: null,
  visitFeatures: [],
  visitPlaces: [],
  visitActivityError: '',
  quizStats: null,
  quizAttempts: [],
  quizError: '',
  senQuestionUsers: [],
  senQuestionError: '',
  llmUsage: null,
  llmUsageError: '',
  tourStats: null,
  tourSeries: [],
  tourUsers: [],
  tourUserError: '',
  tourError: '',
  autoApprove: null,
  autoApproveSaving: false,
  collapsed: new Map(),
  filters: new Set(),
  sort: 'pending',
  sortDirection: 'desc',
  page: 1,
  pageSize: 10,
  tourUserSort: 'distance',
  tourUserSortDirection: 'desc',
  tourUserPage: 1,
  tourUserPageSize: 10,
  senQuestionPage: 1,
  senQuestionPageSize: 10,
  view: validViews.has(requestedView) ? requestedView : 'feedback'
};

const escapeHtml = value => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

const adminIcons = {
  trash: '<path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  arrowDown: '<path d="M12 4v16m-5-5 5 5 5-5"/>',
  arrowUp: '<path d="M12 20V4m-5 5 5-5 5 5"/>',
  arrowLeft: '<path d="m15 18-6-6 6-6"/>',
  arrowRight: '<path d="m9 18 6-6-6-6"/>',
  anonymous: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.5-5 3.2-7 8-7s7.5 2 8 7"/>',
  pending: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  eyeOff: '<path d="m3 3 18 18M10.6 6.1A11 11 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-2.1 2.7M6.2 6.4C3.8 8.2 2.5 12 2.5 12S6 18 12 18a10 10 0 0 0 4-.8"/><path d="M9.8 9.8a3.1 3.1 0 0 0 4.4 4.4"/>',
  refresh: '<path d="M20 6v5h-5M4 18v-5h5"/><path d="M6.1 9a7 7 0 0 1 11.6-2L20 11M4 13l2.3 4A7 7 0 0 0 18 15"/>'
};
const adminIcon = (name, className = '') =>
  `<svg class="admin-icon ${className}" viewBox="0 0 24 24" aria-hidden="true">${adminIcons[name]}</svg>`;

const date = value => new Date(value).toLocaleString('vi-VN');
const groupBy = (items, key) => items.reduce((groups, item) => {
  const name = key(item);
  (groups[name] ??= []).push(item);
  return groups;
}, {});
const target = item => item.scope === 'system'
  ? 'Góp ý tổng thể'
  : item.scope === 'place'
    ? item.place_id
    : `${Number(item.latitude).toFixed(5)}, ${Number(item.longitude).toFixed(5)}`;

async function init() {
  if (!config.url || !config.key) {
    $('#admin-login').innerHTML = '<h1>Chưa cấu hình Supabase</h1><p>Thiết lập hai biến VITE_SUPABASE_* để mở trang quản trị.</p>';
    return;
  }
  const { createClient } = await import('@supabase/supabase-js');
  state.client = createClient(
    config.url,
    config.key,
    supabaseClientOptions({ persistSession: true, detectSessionInUrl: true })
  );
  state.knowledge = createKnowledgeAdmin({
    client: state.client,
    container: $('#admin-content'),
    onChange: () => {
      $('#knowledge-count').textContent = state.knowledge.pendingCount();
    }
  });
  const result = await state.client.auth.getSession();
  state.session = result.data.session;
  document.querySelectorAll('[data-auth]').forEach(button => {
    button.hidden = !authProviders.includes(button.dataset.auth);
  });
  if (!state.session && authProviders.length === 0) {
    $('#admin-login').innerHTML = '<h1>Đăng nhập quản trị đang tắt</h1><p>Chưa có nhà cung cấp xác thực nào được bật trong cấu hình môi trường.</p>';
  }
  state.client.auth.onAuthStateChange((_event, session) => {
    state.session = session;
    renderAuth();
    verifyAdmin();
  });
  document.querySelectorAll('[data-auth]').forEach(button => {
    button.onclick = () => signIn(button.dataset.auth);
  });
  $('#refresh-admin').onclick = load;
  $('#auto-approve-toggle').onclick = updateAutoApprove;
  document.querySelectorAll('[data-view]').forEach(button => {
    button.onclick = () => {
      state.view = button.dataset.view;
      document.querySelectorAll('[data-view]').forEach(item =>
        item.setAttribute('aria-current', String(item === button)));
      const url = new URL(location.href);
      url.searchParams.set('view', state.view);
      history.replaceState(null, '', url);
      render();
    };
  });
  document.querySelectorAll('[data-view]').forEach(button =>
    button.setAttribute('aria-current', String(button.dataset.view === state.view)));
  renderAuth();
  await verifyAdmin();
}

function renderAuth() {
  $('#admin-session').replaceChildren();
  $('#admin-session').removeAttribute('tabindex');
  $('#admin-session').removeAttribute('aria-label');
  if (!state.session) return;
  $('#admin-session').tabIndex = 0;
  $('#admin-session').setAttribute('aria-label', 'Tài khoản quản trị');
  const name = document.createElement('span');
  const displayName = providerDisplayName(
    state.session.user.user_metadata,
    state.session.user.email
  );
  name.textContent = `Xin chào ${displayName}`;
  const logout = document.createElement('button');
  logout.type = 'button';
  logout.className = 'ui-button ui-button--ghost ui-button--small';
  logout.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14 5h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-4m-3-4-3-3 3-3m-3 3h11"/></svg><span>Đăng xuất</span>';
  logout.onclick = () => state.client.auth.signOut();
  $('#admin-session').append(name, logout);
}

async function renderAdminContact() {
  const contact = $('#admin-contact');
  try {
    const emails = await loadAdminContactEmails(state.client);
    if (!emails.length) {
      contact.textContent = 'Chưa cấu hình email quản trị';
      return;
    }
    contact.replaceChildren(...emails.flatMap((email, index) => {
      const link = document.createElement('a');
      link.href = `mailto:${email}`;
      link.textContent = email;
      return index ? [document.createTextNode(', '), link] : [link];
    }));
  } catch (error) {
    contact.textContent = `Không tải được email quản trị (${error.message})`;
  }
}

async function signIn(provider) {
  if (!authProviders.includes(provider)) return;
  const { error } = await state.client.auth.signInWithOAuth({
    provider,
    options: { redirectTo: new URL('./admin.html', location.href).href }
  });
  if (error) $('#admin-status').textContent = error.message;
}

async function verifyAdmin() {
  $('#admin-login').hidden = Boolean(state.session);
  $('#admin-app').hidden = true;
  $('#admin-denied').hidden = true;
  if (!state.session) return;
  const email = state.session.user.email || 'Tài khoản này không cung cấp email';
  $('#admin-email').textContent = email;
  $('#admin-uuid').textContent = state.session.user.id;
  $('#admin-command').textContent = `npm run admin:grant:${config.profile} -- --email ${JSON.stringify(email)}`;
  $('#copy-admin-command').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('#admin-command').textContent);
      toast.success('Đã chép lệnh cấp quyền.');
    } catch (error) {
      console.error(error);
      toast.error('Chưa chép được lệnh cấp quyền.');
    }
  };
  const access = await resolveAdminAccess(state.client, state.session);
  if (access.status !== 'granted') {
    $('#admin-denied').hidden = false;
    if (access.status === 'error') {
      $('#admin-denied').querySelector('p').textContent =
        `Không kiểm tra được quyền quản trị: ${access.error.message}`;
    }
    await renderAdminContact();
    return;
  }
  $('#admin-app').hidden = false;
  await load();
}

async function load() {
  if (!state.session) return;
  $('#admin-status').textContent = 'Đang tải dữ liệu…';
  const [
    feedback,
    comments,
    settings,
    visitStats,
    visitSeries,
    visitActivity,
    visitFeatures,
    visitPlaces,
    loadedVisitPlaceLabels,
    quizStats,
    quizAttempts,
    senQuestionUsers,
    llmUsage,
    tourStats,
    tourSeries,
    tourUsers,
    knowledgeError
  ] = await Promise.all([
    state.client
      .from('feedback')
      .select('id,scope,place_id,latitude,longitude,category,title,body,visibility,status,is_anonymous,moderation_reasons,moderation_checked_at,author_id,deleted_at,deleted_by,created_at,author:profiles(display_name,anonymous_name)')
      .in('status', ['pending', 'approved', 'resolved', 'rejected'])
      .order('created_at', { ascending: false })
      .limit(300),
    state.client
      .from('feedback_comments')
      .select('id,feedback_id,body,status,is_anonymous,moderation_reasons,moderation_checked_at,author_id,deleted_at,deleted_by,created_at,author:profiles(display_name,anonymous_name)')
      .order('created_at', { ascending: false })
      .limit(300),
    state.client
      .from('feedback_settings')
      .select('auto_approve')
      .eq('id', 1)
      .single(),
    state.client.rpc('visit_stats'),
    state.client.rpc('admin_visit_series', { day_count: 30 }),
    state.client.rpc('admin_visit_activity', { day_count: 30 }),
    state.client.rpc('admin_visit_features', { day_count: 30 }),
    state.client.rpc('admin_visit_places', { day_count: 30 }),
    loadVisitPlaceLabels(),
    state.client.rpc('admin_guide_quiz_stats', { day_count: 30 }),
    state.client.rpc('admin_guide_quiz_attempts', { day_count: 30 }),
    state.client.rpc('admin_sen_question_users', { day_count: 30 }),
    state.client.rpc('admin_llm_usage', { day_count: 30 }),
    state.client.rpc('admin_tour_stats'),
    state.client.rpc('admin_tour_series', { day_count: 30 }),
    state.client.rpc('admin_tour_users', { day_count: null }),
    state.knowledge.load()
  ]);
  if (feedback.error || comments.error) {
    const error = feedback.error || comments.error;
    $('#admin-status').textContent = `Không tải được dữ liệu: ${supabaseErrorMessage(error)}`;
    return;
  }
  state.feedback = feedback.data ?? [];
  state.comments = comments.data ?? [];
  state.autoApprove = settings.error ? null : Boolean(settings.data?.auto_approve);
  state.visitError = visitStats.error
    ? supabaseErrorMessage(visitStats.error)
    : visitSeries.error
      ? supabaseErrorMessage(visitSeries.error)
      : '';
  state.visitStats = visitStats.error ? null : normalizeVisitStats(visitStats.data);
  state.visitSeries = visitSeries.error ? [] : normalizeVisitSeries(visitSeries.data);
  state.visitActivityError = visitActivity.error
    ? supabaseErrorMessage(visitActivity.error)
    : visitFeatures.error
      ? supabaseErrorMessage(visitFeatures.error)
      : visitPlaces.error
        ? supabaseErrorMessage(visitPlaces.error)
        : '';
  state.visitActivity = visitActivity.error ? null : normalizeVisitActivity(visitActivity.data);
  state.visitFeatures = visitFeatures.error ? [] : normalizeVisitFeatures(visitFeatures.data);
  state.visitPlaces = visitPlaces.error ? [] : normalizeVisitPlaces(visitPlaces.data);
  visitPlaceLabels = loadedVisitPlaceLabels;
  state.quizError = quizStats.error
    ? supabaseErrorMessage(quizStats.error)
    : quizAttempts.error
      ? supabaseErrorMessage(quizAttempts.error)
      : '';
  state.quizStats = quizStats.error ? null : normalizeGuideQuizStats(quizStats.data);
  state.quizAttempts = quizAttempts.error ? [] : normalizeGuideQuizAttempts(quizAttempts.data);
  state.senQuestionError = senQuestionUsers.error
    ? supabaseErrorMessage(senQuestionUsers.error)
    : '';
  state.senQuestionUsers = senQuestionUsers.error
    ? []
    : normalizeSenQuestionUsers(senQuestionUsers.data);
  state.llmUsageError = llmUsage.error ? supabaseErrorMessage(llmUsage.error) : '';
  state.llmUsage = llmUsage.error ? null : summarizeLlmUsage(llmUsage.data ?? [], vietnamToday());
  state.tourError = tourStats.error
    ? supabaseErrorMessage(tourStats.error)
    : tourSeries.error
    ? supabaseErrorMessage(tourSeries.error)
    : '';
  state.tourUserError = tourUsers.error ? supabaseErrorMessage(tourUsers.error) : '';
  state.tourStats = tourStats.error ? null : normalizeTourStats(tourStats.data);
  state.tourSeries = tourSeries.error ? [] : normalizeTourSeries(tourSeries.data);
  state.tourUsers = tourUsers.error ? [] : normalizeTourUsers(tourUsers.data);
  renderAutoApprove();
  $('#feedback-count').textContent = [
    ...state.feedback,
    ...state.comments
  ].filter(item => !item.deleted_at && item.status === 'pending').length;
  const warnings = [];
  if (settings.error) warnings.push(`không tải được chế độ duyệt tự động: ${supabaseErrorMessage(settings.error)}`);
  if (state.visitError) warnings.push(`không tải được thống kê truy cập: ${state.visitError}`);
  if (state.quizError) warnings.push(`không tải được thống kê giải đố: ${state.quizError}`);
  if (state.senQuestionError) warnings.push(`không tải được thống kê hỏi Sen: ${state.senQuestionError}`);
  if (state.llmUsageError) warnings.push(`không tải được chi phí LLM: ${state.llmUsageError}`);
  if (state.tourError) warnings.push(`không tải được thống kê vi vu online: ${state.tourError}`);
  if (state.tourUserError) warnings.push(`không tải được thống kê theo người: ${state.tourUserError}`);
  if (knowledgeError) warnings.push(`không tải được tư liệu Quê Bác: ${knowledgeError}`);
  $('#admin-status').textContent = `${state.feedback.length} góp ý · ${state.comments.length} bình luận.${warnings.length ? ` ${warnings.join(' · ')}.` : ''}`;
  render();
}

async function loadVisitPlaceLabels() {
  try {
    const response = await fetch(visitGraphUrl);
    if (!response.ok) {
      throw new Error(`Không tải được tên địa điểm (${response.status}).`);
    }
    const graph = await response.json();
    return new Map(
      graph.nodes
        .filter(node => node.kind === 'place' && node.provider === 'vivu')
        .map(node => [node.placeId, node.label])
    );
  } catch (error) {
    console.error('Không tải được tên địa điểm cho thống kê.', error);
    return new Map();
  }
}

function renderAutoApprove() {
  const toggle = $('#auto-approve-toggle');
  const label = $('#auto-approve-label');
  const description = $('#auto-approve-description');
  toggle.disabled = state.autoApprove === null || state.autoApproveSaving;
  toggle.setAttribute('aria-checked', String(Boolean(state.autoApprove)));
  label.textContent = state.autoApprove === null
    ? 'Không tải được cấu hình'
    : state.autoApprove
      ? 'Đang tự duyệt'
      : 'Đang chờ quản trị duyệt';
  description.textContent = state.autoApprove
    ? 'Nội dung mới bình thường được duyệt ngay; nội dung nghi ngờ sẽ vào hàng chờ để quản trị viên kiểm tra.'
    : 'Góp ý và bình luận mới sẽ vào hàng chờ duyệt. Nội dung cũ không thay đổi.';
}

async function updateAutoApprove() {
  if (state.autoApprove === null || state.autoApproveSaving) return;
  const next = !state.autoApprove;
  state.autoApproveSaving = true;
  renderAutoApprove();
  const { data, error } = await state.client
    .rpc('set_feedback_auto_approve', { enabled: next });
  state.autoApproveSaving = false;
  if (error) {
    $('#admin-status').textContent = `Không đổi được chế độ duyệt: ${supabaseErrorMessage(error)}`;
    renderAutoApprove();
    return;
  }
  state.autoApprove = Boolean(data);
  $('#admin-status').textContent = state.autoApprove
    ? 'Đã bật tự duyệt cho nội dung sạch; nội dung nghi ngờ vẫn chờ quản trị.'
    : 'Đã tắt tự duyệt. Nội dung mới sẽ vào hàng chờ quản trị.';
  renderAutoApprove();
}

function render() {
  $('.auto-approve-setting').hidden = state.view === 'knowledge';
  if (state.view === 'dashboard') renderDashboard();
  else if (state.view === 'knowledge') state.knowledge.render();
  else renderFeedback();
}

function statusLabel(item) {
  if (item.deleted_at) return 'Đã xóa';
  if (item.status === 'resolved') return 'Đã xử lý';
  if (item.status === 'approved') return 'Chờ xử lý';
  if (item.status === 'rejected') return 'Đang ẩn';
  return 'Chờ duyệt';
}

function commentStatusLabel(item) {
  if (item.deleted_at) return 'Đã xóa';
  if (item.status === 'pending') return 'Chờ duyệt';
  if (item.status === 'rejected') return 'Đang ẩn';
  return 'Đã duyệt';
}

function feedbackActions(item) {
  if (item.deleted_at) return '<span class="audit-note">Chỉ còn trong nhật ký quản trị; không hiện công khai.</span>';
  const isVisible = visibleStatuses.has(item.status);
  return `<button class="visibility-toggle" type="button" role="switch" data-action="visibility"
        data-id="${item.id}" aria-checked="${isVisible}">
        ${adminIcon(isVisible ? 'eye' : 'eyeOff')}
        <span>${isVisible ? 'Hiện' : 'Ẩn'}</span>
        <i aria-hidden="true"></i>
      </button>
      <button type="button" class="ui-button ui-button--danger ui-button--icon review-delete" data-action="delete" data-id="${item.id}"
        aria-label="Xóa góp ý" title="Xóa góp ý">${adminIcon('trash')}</button>`;
}

function renderFeedback() {
  const groups = groupCommentsByFeedback(state.comments);
  const orphanComments = [];
  for (const [feedbackId, comments] of groups) {
    if (!state.feedback.some(item => item.id === feedbackId)) orphanComments.push(...comments);
  }
  const filtered = filterModerationItems(state.feedback, state.filters, groups);
  const sorted = sortModerationItems(
    filtered,
    groups,
    state.sort,
    state.sortDirection
  );
  const paged = paginateItems(sorted, state.page, state.pageSize);
  const feedback = paged.items;
  state.page = paged.page;
  for (const item of feedback) {
    if (!state.collapsed.has(item.id)) {
      state.collapsed.set(
        item.id,
        !(groups.get(item.id) ?? []).some(comment => !comment.deleted_at && comment.status === 'pending')
      );
    }
  }
  const allCollapsed = feedback.length > 0 && feedback.every(item => state.collapsed.get(item.id));
  $('#admin-content').innerHTML = `
    <div class="review-filterbar">
      <div class="review-filter-group">
        <span>Lọc</span>
        <button type="button" data-admin-filter="anonymous" aria-pressed="${state.filters.has('anonymous')}">${adminIcon('anonymous')}Ẩn danh</button>
        <button type="button" data-admin-filter="pending" aria-pressed="${state.filters.has('pending')}">${adminIcon('pending')}Chờ duyệt</button>
        <button type="button" data-admin-filter="hidden" aria-pressed="${state.filters.has('hidden')}">${adminIcon('eyeOff')}Đang ẩn</button>
      </div>
      <div class="review-filter-group">
        <span>Sắp xếp</span>
        ${[
          ['pending', 'Chờ duyệt'],
          ['processing', 'Chờ xử lý'],
          ['created', 'Thời gian'],
          ['comments', 'Nhiều bình luận']
        ].map(([key, label]) => `
          <button type="button" data-admin-sort="${key}" aria-pressed="${state.sort === key}">
            ${label}${state.sort === key ? adminIcon(state.sortDirection === 'desc' ? 'arrowDown' : 'arrowUp', 'sort-direction') : ''}
          </button>`).join('')}
      </div>
    </div>
    <div class="review-list-toolbar">
      <span>${sorted.length} góp ý${state.filters.size ? ' đã lọc' : ''} · Trang ${paged.page}/${paged.pageCount}</span>
      <button type="button" data-toggle-all>${adminIcon(allCollapsed ? 'chevronRight' : 'chevronDown')}${allCollapsed ? 'Mở tất cả' : 'Thu gọn tất cả'}</button>
    </div>
    <div class="review-list">
      ${feedback.map(item => {
        const comments = groups.get(item.id) ?? [];
        const pendingComments = comments.filter(comment =>
          !comment.deleted_at && comment.status === 'pending').length;
        const collapsed = state.collapsed.get(item.id);
        const bodyId = `review-card-body-${item.id}`;
        return `
        <article class="review-card ${item.deleted_at ? 'deleted' : ''}">
          <div class="review-title-row">
            <h2>
              <button class="review-title-toggle" type="button" data-thread-toggle="${item.id}"
                aria-expanded="${!collapsed}" aria-controls="${bodyId}">
                ${escapeHtml(item.title)}
              </button>
            </h2>
            <div class="review-card-controls">
              ${canToggleResolvedStatus(item) ? `<label class="review-resolved">
                <input type="checkbox" data-resolved="${item.id}"
                  ${item.status === 'resolved' ? 'checked' : ''}>
                <span>Đã xử lý</span>
              </label>` : ''}
              <div class="review-inline-actions">${feedbackActions(item)}</div>
              <button class="thread-toggle" type="button" data-thread-toggle="${item.id}"
                aria-expanded="${!collapsed}" aria-label="${collapsed ? 'Mở góp ý' : 'Thu gọn góp ý'}"
                title="${collapsed ? 'Mở góp ý' : 'Thu gọn góp ý'}">${adminIcon(collapsed ? 'chevronRight' : 'chevronDown')}</button>
            </div>
          </div>
          <div class="review-card-summary">
            <span class="status ${item.deleted_at ? 'deleted' : item.status}">${escapeHtml(statusLabel(item))}</span>
            <span class="review-category category-${escapeHtml(item.category)}">${escapeHtml(categoryLabels[item.category] || item.category)}</span>
            <span>${comments.length} bình luận${pendingComments ? ` · ${pendingComments} chờ duyệt` : ''}</span>
            ${moderationReasonsMarkup(item)}
            <time>${escapeHtml(date(item.created_at))}</time>
          </div>
          <div id="${bodyId}" class="review-card-body" ${collapsed ? 'hidden' : ''}>
            <p>${escapeHtml(item.body)}</p>
            <div class="review-target"><b>${escapeHtml(target(item))}</b><span>${item.visibility === 'private' ? 'Riêng tư' : 'Công khai'} · ${escapeHtml(adminAuthorName(item))}</span></div>
            ${item.scope === 'place' ? `<a href="./?place=${encodeURIComponent(item.place_id)}" target="_blank" rel="noreferrer">Mở điểm trong Vi Vu ↗</a>` : ''}
            ${renderThreadComments(comments)}
          </div>
        </article>
      `; }).join('') || '<p class="empty">Không có góp ý phù hợp bộ lọc.</p>'}
      ${orphanComments.length ? `
        <section class="review-card">
          <div class="review-meta"><span class="status pending">Cần đối chiếu</span></div>
          <h2>Bình luận thuộc góp ý ngoài 300 bản ghi gần nhất</h2>
          ${renderThreadComments(orphanComments)}
        </section>` : ''}
    </div>
    ${paginationMarkup(paged)}`;
  bindFeedbackActions();
  bindCommentActions();
  bindThreadControls(paged);
}

function paginationMarkup({ page, pageCount }) {
  if (pageCount <= 1) return '';
  return `
    <nav class="review-pagination" aria-label="Phân trang góp ý">
      <button type="button" data-admin-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>${adminIcon('arrowLeft')}Trước</button>
      <span>Trang ${page} / ${pageCount}</span>
      <button type="button" data-admin-page="${page + 1}" ${page === pageCount ? 'disabled' : ''}>Sau${adminIcon('arrowRight')}</button>
    </nav>`;
}

function bindFeedbackActions() {
  document.querySelectorAll('[data-action][data-id]').forEach(button => {
    button.onclick = async () => {
      const feedback = state.feedback.find(item => item.id === button.dataset.id);
      if (!feedback) return;
      const action = button.dataset.action;
      if (action === 'delete' && !await toast.confirmDelete('góp ý này')) return;
      const update = action === 'delete'
        ? { deleted_at: new Date().toISOString(), deleted_by: state.session.user.id }
        : {
          status: action === 'visibility'
            ? toggleVisibleStatus(feedback.status)
            : feedback.status
        };
      const { error } = await state.client.from('feedback').update(update).eq('id', feedback.id);
      if (error) {
        $('#admin-status').textContent = `Không cập nhật được: ${error.message}`;
        toast.error(`Không cập nhật được góp ý: ${error.message}`);
        return;
      }
      toast.success(action === 'delete' ? 'Đã xóa góp ý.' : 'Đã cập nhật trạng thái hiển thị.');
      await load();
    };
  });
}

function bindThreadControls() {
  document.querySelectorAll('[data-admin-filter]').forEach(button => {
    button.onclick = () => {
      const filter = button.dataset.adminFilter;
      if (state.filters.has(filter)) state.filters.delete(filter);
      else state.filters.add(filter);
      state.page = 1;
      renderFeedback();
    };
  });
  document.querySelectorAll('[data-admin-sort]').forEach(button => {
    button.onclick = () => {
      const key = button.dataset.adminSort;
      state.sortDirection = state.sort === key && state.sortDirection === 'desc' ? 'asc' : 'desc';
      state.sort = key;
      state.page = 1;
      renderFeedback();
    };
  });
  document.querySelectorAll('[data-admin-page]').forEach(button => {
    button.onclick = () => {
      state.page = Number(button.dataset.adminPage);
      renderFeedback();
      $('#admin-content').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });
  document.querySelectorAll('[data-thread-toggle]').forEach(button => {
    button.onclick = () => {
      state.collapsed.set(button.dataset.threadToggle, !state.collapsed.get(button.dataset.threadToggle));
      renderFeedback();
    };
  });
  document.querySelectorAll('[data-resolved]').forEach(input => {
    input.onchange = async () => {
      const { error } = await state.client
        .from('feedback')
        .update({ status: input.checked ? 'resolved' : 'approved' })
        .eq('id', input.dataset.resolved);
      if (error) {
        $('#admin-status').textContent = `Không cập nhật được: ${error.message}`;
        toast.error(`Không cập nhật được góp ý: ${error.message}`);
        input.checked = !input.checked;
        return;
      }
      toast.success(input.checked ? 'Đã đánh dấu góp ý là đã xử lý.' : 'Đã chuyển góp ý về hàng chờ xử lý.');
      await load();
    };
  });
  $('[data-toggle-all]')?.addEventListener('click', () => {
    const allCollapsed = state.feedback.every(item => state.collapsed.get(item.id));
    for (const item of state.feedback) state.collapsed.set(item.id, !allCollapsed);
    renderFeedback();
  });
}

function renderThreadComments(comments) {
  if (!comments.length) return '';
  return `
    <section class="comment-thread" aria-label="Bình luận của góp ý">
      <div class="comment-thread-heading"><b>${comments.length} bình luận</b><span>Theo thời gian gửi</span></div>
      <div class="comment-tree-items">
        ${[...comments].sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).map(item => `
          <article class="comment-tree-item ${item.deleted_at ? 'deleted' : ''}">
            <div class="comment-branch" aria-hidden="true"></div>
            <div>
              <div class="comment-item-top">
                <div class="review-meta"><span class="status ${item.deleted_at ? 'deleted' : item.status}">${escapeHtml(commentStatusLabel(item))}</span><time>${escapeHtml(date(item.created_at))}</time></div>
                ${item.deleted_at ? '' : `<div class="review-actions">
                    <button class="visibility-toggle" type="button" role="switch" data-comment-action="visibility"
                      data-id="${item.id}" aria-checked="${visibleStatuses.has(item.status)}"
                      aria-label="${visibleStatuses.has(item.status) ? 'Ẩn bình luận' : 'Hiện bình luận'}">
                      ${adminIcon(visibleStatuses.has(item.status) ? 'eye' : 'eyeOff')}
                      <span>${visibleStatuses.has(item.status) ? 'Hiện' : 'Ẩn'}</span>
                      <i aria-hidden="true"></i>
                    </button>
                    <button type="button" class="ui-button ui-button--danger ui-button--icon review-delete" data-comment-action="delete"
                      data-id="${item.id}" aria-label="Xóa bình luận" title="Xóa bình luận">${adminIcon('trash')}</button>
                  </div>`}
              </div>
              ${moderationReasonsMarkup(item)}
              <p>${escapeHtml(item.body)}</p>
              <div class="review-target"><span>${escapeHtml(adminAuthorName(item))}</span></div>
              ${item.deleted_at ? '<span class="audit-note">Đã ẩn khỏi giao diện và giữ lại trong nhật ký.</span>' : ''}
            </div>
          </article>
        `).join('')}
      </div>
    </section>`;
}

function moderationReasonsMarkup(item) {
  const reasons = Array.isArray(item.moderation_reasons)
    ? item.moderation_reasons.filter(Boolean)
    : [];
  if (item.status !== 'pending' || !reasons.length) return '';
  return `<span class="moderation-reasons" title="Bộ lọc local đánh dấu để quản trị viên kiểm tra">
    Nghi ngờ: ${reasons.map(escapeHtml).join(' · ')}
  </span>`;
}

function bindCommentActions() {
  document.querySelectorAll('[data-comment-action]').forEach(button => {
    button.onclick = async () => {
      const comment = state.comments.find(item => item.id === button.dataset.id);
      if (!comment) return;
      const action = button.dataset.commentAction;
      if (action === 'delete' && !await toast.confirmDelete('bình luận này')) return;
      const update = action === 'delete'
        ? { deleted_at: new Date().toISOString(), deleted_by: state.session.user.id }
        : { status: toggleVisibleStatus(comment.status) };
      const { error } = await state.client.from('feedback_comments').update(update).eq('id', comment.id);
      if (error) {
        $('#admin-status').textContent = `Không cập nhật được: ${error.message}`;
        toast.error(`Không cập nhật được bình luận: ${error.message}`);
        return;
      }
      toast.success(action === 'delete' ? 'Đã xóa bình luận.' : 'Đã cập nhật trạng thái bình luận.');
      await load();
    };
  });
}

function renderDashboard() {
  const activeFeedback = state.feedback.filter(item => !item.deleted_at);
  const counts = groupBy(activeFeedback, item => item.status);
  const places = Object.entries(groupBy(
    activeFeedback.filter(item => item.scope === 'place'),
    item => item.place_id
  )).sort((a, b) => b[1].length - a[1].length);
  $('#admin-content').innerHTML = `
    ${renderVisitDashboard()}
    ${renderTourDashboard()}
    <div class="metric-grid">
      ${['pending', 'approved', 'resolved', 'rejected'].map(status => `
        <article><small>${({ pending: 'Chờ duyệt', approved: 'Chờ xử lý', resolved: 'Đã xử lý', rejected: 'Đang ẩn' })[status]}</small><strong>${counts[status]?.length || 0}</strong></article>
      `).join('')}
      <article><small>Đã xóa</small><strong>${state.feedback.filter(item => item.deleted_at).length}</strong></article>
    </div>
    <section class="graph-summary">
      <div><small>ĐIỂM NÓNG</small><h2>Địa điểm có nhiều phản hồi</h2></div>
      ${places.map(([place, items]) => `
        <a href="./?place=${encodeURIComponent(place)}" target="_blank" rel="noreferrer">
          <span>${escapeHtml(place)}</span><b>${items.length}</b>
        </a>
      `).join('') || '<p class="empty">Chưa có phản hồi gắn địa điểm.</p>'}
    </section>`;
  bindTourUserControls();
    bindSenQuestionControls();
}

function renderTourDashboard() {
  if (state.tourError || !state.tourStats) {
    return `<section class="visit-error">
      <div><small>THỐNG KÊ DI CHUYỂN</small><h2>Chưa có số liệu vi vu</h2></div>
      <p>${escapeHtml(state.tourError || 'Chưa tải được thời gian và quãng đường di chuyển.')}</p>
    </section>`;
  }
  const maxSessions = state.tourSeries.reduce(
    (max, item) => item.sessions > max ? item.sessions : max,
    1n
  );
  const bars = state.tourSeries.map((item, index) => {
    const height = Number(item.sessions * 100n / maxSessions);
    const dateLabel = new Date(`${item.day}T12:00:00+07:00`)
      .toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
    return `<div class="visit-bar-column" title="${escapeHtml(
      `${dateLabel}: ${formatVisitCount(item.sessions)} chuyến · ${(item.distanceMeters / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} km`
    )}">
      <div class="visit-bar-track"><i class="visit-bar tour-bar${index === state.tourSeries.length - 1 ? ' is-today' : ''}" style="height:${Math.max(2, height)}%"></i></div>
      <span>${index % 5 === 0 || index === state.tourSeries.length - 1 ? escapeHtml(dateLabel) : ''}</span>
    </div>`;
  }).join('');
  const duration = Math.round(state.tourStats.averageDurationSeconds);
  const sortedTourUsers = sortTourUsers(
    state.tourUsers,
    state.tourUserSort,
    state.tourUserSortDirection
  );
  const pagedTourUsers = paginateItems(
    sortedTourUsers,
    state.tourUserPage,
    state.tourUserPageSize
  );
  state.tourUserPage = pagedTourUsers.page;
  const travelers = pagedTourUsers.items.map(item => {
    const totalDuration = Math.round(item.totalDurationSeconds);
    const name = escapeHtml(item.displayName);
    const identity = item.authenticated
      ? `Tài khoản${item.email ? ` · ${escapeHtml(item.email)}` : ''}`
      : 'Khách ẩn danh';
    return `<tr>
      <td><strong>${name}</strong><span>${identity}</span></td>
      <td>${formatVisitCount(item.totalSessions)}</td>
      <td>${Math.floor(totalDuration / 3600) ? `${Math.floor(totalDuration / 3600)}g ` : ''}${Math.floor(totalDuration % 3600 / 60)}p</td>
      <td>${(item.totalDistanceMeters / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} km</td>
      <td>${item.authenticated
        ? `Tài khoản · ${formatVisitCount(item.walkingSessions)} bộ / ${formatVisitCount(item.flyingSessions)} bay / ${formatVisitCount(item.anonymousSessions)} ẩn danh`
        : 'Khách · không đăng nhập'}</td>
    </tr>`;
  }).join('');
  return `<section class="visit-overview tour-overview">
    <div class="visit-heading">
      <div><small>THỐNG KÊ DI CHUYỂN</small><h2>Hành trình đi bộ và bay</h2></div>
      <p>Chỉ tính phiên đã rời bản đồ; vị trí và tên hiện diện không được lưu vào bảng thống kê.</p>
    </div>
    <div class="metric-grid tour-metric-grid">
      <article><small>Số chuyến</small><strong>${formatVisitCount(state.tourStats.totalSessions)}</strong></article>
      <article><small>Tổng quãng đường</small><strong>${(state.tourStats.totalDistanceMeters / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} km</strong></article>
      <article><small>Thời gian trung bình</small><strong>${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')}</strong></article>
      <article><small>Đi bộ / bay</small><strong>${formatVisitCount(state.tourStats.walkingSessions)} / ${formatVisitCount(state.tourStats.flyingSessions)}</strong></article>
    </div>
    <div class="visit-chart">
      <div class="visit-chart-title"><h3>Số chuyến vi vu trong 30 ngày</h3><span>Ẩn danh: ${formatVisitCount(state.tourStats.anonymousSessions)}</span></div>
      <div class="visit-chart-bars" aria-label="Biểu đồ số chuyến di chuyển 30 ngày gần nhất">${bars}</div>
    </div>
    <div class="tour-user-list">
      <div class="visit-chart-title">
        <h3>Hành trình theo người · trọn đời</h3>
        <span>${formatVisitCount(state.tourUsers.length)} người · Trang ${pagedTourUsers.page}/${pagedTourUsers.pageCount}</span>
      </div>
      <div class="tour-user-table-wrap">
        <table class="tour-user-table">
          <thead><tr>
            ${[
              ['name', 'Người vi vu'],
              ['sessions', 'Chuyến'],
              ['duration', 'Thời gian'],
              ['distance', 'Quãng đường'],
              ['account', 'Loại tài khoản']
            ].map(([key, label]) => `
              <th scope="col">
                <button type="button" class="ui-button ui-button--ghost ui-button--small tour-user-sort"
                  data-tour-user-sort="${key}" aria-pressed="${state.tourUserSort === key}">
                  <span>${label}</span>
                  ${state.tourUserSort === key
                    ? adminIcon(state.tourUserSortDirection === 'desc' ? 'arrowDown' : 'arrowUp', 'sort-direction')
                    : ''}
                </button>
              </th>`).join('')}
          </tr></thead>
          <tbody>${travelers || `<tr><td colspan="5">${escapeHtml(state.tourUserError || 'Chưa có hành trình đã hoàn thành.')}</td></tr>`}</tbody>
        </table>
      </div>
      ${tourUserPaginationMarkup(pagedTourUsers)}
    </div>
  </section>`;
}

function tourUserPaginationMarkup({ page, pageCount }) {
  if (pageCount <= 1) return '';
  return `
    <nav class="review-pagination tour-user-pagination" aria-label="Phân trang hành trình theo người">
      <button type="button" class="ui-button ui-button--secondary ui-button--small"
        data-tour-user-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>
        ${adminIcon('arrowLeft')}Trước
      </button>
      <span>Trang ${page} / ${pageCount}</span>
      <button type="button" class="ui-button ui-button--secondary ui-button--small"
        data-tour-user-page="${page + 1}" ${page === pageCount ? 'disabled' : ''}>
        Sau${adminIcon('arrowRight')}
      </button>
    </nav>`;
}

function bindTourUserControls() {
  document.querySelectorAll('[data-tour-user-sort]').forEach(button => {
    button.onclick = () => {
      const key = button.dataset.tourUserSort;
      state.tourUserSortDirection = state.tourUserSort === key
        ? state.tourUserSortDirection === 'desc' ? 'asc' : 'desc'
        : key === 'name' ? 'asc' : 'desc';
      state.tourUserSort = key;
      state.tourUserPage = 1;
      renderDashboard();
    };
  });
  document.querySelectorAll('[data-tour-user-page]').forEach(button => {
    button.onclick = () => {
      state.tourUserPage = Number(button.dataset.tourUserPage);
      renderDashboard();
      $('.tour-user-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });
}

function bindSenQuestionControls() {
  document.querySelectorAll('[data-sen-question-page]').forEach(button => {
    button.onclick = () => {
      state.senQuestionPage = Number(button.dataset.senQuestionPage);
      renderDashboard();
      $('.sen-question-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });
}

function renderVisitDashboard() {
  if (state.visitError || !state.visitStats) {
    return `<section class="visit-error">
      <div><small>THỐNG KÊ TRUY CẬP</small><h2>Chưa có số liệu mới</h2></div>
      <p>${escapeHtml(state.visitError || 'Chưa tải được thống kê lượt truy cập.')}</p>
    </section>`;
  }
  const maxVisits = state.visitSeries.reduce(
    (max, item) => item.visits > max ? item.visits : max,
    1n
  );
  const bars = state.visitSeries.map((item, index) => {
    const height = Number(item.visits * 100n / maxVisits);
    const dateLabel = new Date(`${item.day}T12:00:00+07:00`)
      .toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
    const label = index % 5 === 0 || index === state.visitSeries.length - 1
      ? dateLabel
      : '';
    return `<div class="visit-bar-column" title="${escapeHtml(`${dateLabel}: ${formatVisitCount(item.visits)} lượt`)}">
      <div class="visit-bar-track"><i class="visit-bar${index === state.visitSeries.length - 1 ? ' is-today' : ''}" style="height:${Math.max(2, height)}%"></i></div>
      <span>${escapeHtml(label)}</span>
    </div>`;
  }).join('');
  const activity = state.visitActivityError || !state.visitActivity
    ? `<p class="visit-activity-error">${escapeHtml(
      state.visitActivityError || 'Chưa tải được thống kê hoạt động.'
    )}</p>`
    : `<div class="visit-activity">
      <div class="metric-grid visit-activity-metric-grid">
        <article><small>Phiên có hoạt động</small><strong>${formatVisitCount(state.visitActivity.activeSessions)}</strong></article>
        <article><small>Tổng thời gian hoạt động</small><strong>${escapeHtml(formatTourDuration(Number(state.visitActivity.totalActiveSeconds)))}</strong></article>
        <article><small>Trung bình mỗi phiên</small><strong>${escapeHtml(formatTourDuration(state.visitActivity.averageActiveSeconds))}</strong></article>
        <article><small>Địa điểm mỗi phiên có ghé</small><strong>${state.visitActivity.averageVisitedPlaces.toLocaleString('vi-VN', {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1
        })}</strong></article>
      </div>
      <div class="visit-breakdown">
        <section>
          <div class="visit-chart-title"><h3>Tính năng được dùng</h3><span>30 ngày</span></div>
          <ol class="visit-ranking">
            ${state.visitFeatures.map(item => `
              <li><span>${escapeHtml(visitFeatureLabels[item.feature] ?? item.feature)}</span><b>${formatVisitCount(item.usageCount)}</b></li>
            `).join('') || '<li class="empty">Chưa có lượt dùng.</li>'}
          </ol>
        </section>
        <section>
          <div class="visit-chart-title"><h3>Địa điểm được ghé nhiều</h3><span>${formatVisitCount(state.visitActivity.visitedSessions)} phiên có ghé</span></div>
          <ol class="visit-ranking">
            ${state.visitPlaces.map(item => `
              <li>
                <a href="./?place=${encodeURIComponent(item.placeId)}" target="_blank" rel="noreferrer">
                  ${escapeHtml(visitPlaceLabels.get(item.placeId) ?? item.placeId)}
                </a>
                <b>${formatVisitCount(item.sessionCount)}</b>
              </li>
            `).join('') || '<li class="empty">Chưa có địa điểm đủ 8 giây hoạt động.</li>'}
          </ol>
        </section>
      </div>
      <p class="visit-privacy-note">Số liệu chỉ gộp theo phiên ẩn danh; không lưu đường đi, tọa độ camera hay thời điểm từng người ghé điểm.</p>
    </div>`;
  const quiz = state.quizError || !state.quizStats
    ? `<p class="visit-activity-error">${escapeHtml(
      state.quizError || 'Chưa tải được lịch sử giải đố.'
    )}</p>`
    : `<div class="guide-quiz-summary">
      <div class="visit-chart-title">
        <div><small>HƯỚNG DẪN VIÊN</small><h3>Giải đố Quê Bác</h3></div>
        <span>20 lượt gần nhất · 30 ngày</span>
      </div>
      <div class="metric-grid guide-quiz-metrics">
        <article><small>Vòng đã mở</small><strong>${formatVisitCount(state.quizStats.totalAttempts)}</strong></article>
        <article><small>Vòng hoàn thành</small><strong>${formatVisitCount(state.quizStats.completedAttempts)}</strong></article>
        <article><small>Tỷ lệ trả lời đúng</small><strong>${Math.round(state.quizStats.averageCorrect * 100)}%</strong></article>
        <article><small>Vòng đúng hết</small><strong>${formatVisitCount(state.quizStats.perfectAttempts)}</strong></article>
      </div>
      <ol class="guide-quiz-history">
        ${state.quizAttempts.map(item => {
          const started = new Date(item.startedAt);
          const timeLabel = Number.isNaN(started.getTime())
            ? ''
            : started.toLocaleString('vi-VN', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit'
            });
          return `<li>
            <time datetime="${escapeHtml(item.startedAt)}">${escapeHtml(timeLabel)}</time>
            <span class="guide-quiz-status${item.completedAt ? ' is-complete' : ''}">
              ${item.completedAt ? 'Đã xong' : 'Chưa xong'}
            </span>
            <strong>${item.correctCount}/${item.questionCount} đúng</strong>
          </li>`;
        }).join('') || '<li class="empty">Chưa có ai mở vòng giải đố.</li>'}
      </ol>
      <p class="visit-privacy-note">Chỉ lưu số câu đúng/tổng số câu; không lưu câu hỏi, lựa chọn, đáp án hay tài khoản đã chơi.</p>
    </div>`;
  const senQuestions = renderSenQuestionDashboard();
  const llmUsage = renderLlmUsageDashboard();
  return `<section class="visit-overview">
      <div class="visit-heading"><div><small>THỐNG KÊ TRUY CẬP</small><h2>Mọi người đang vi vu ghé thăm</h2></div><p>“Người dùng” là ước tính theo ID trình duyệt ngẫu nhiên.</p></div>
      <div class="metric-grid visit-metric-grid">
        <article><small>Truy cập hôm nay</small><strong>${formatVisitCount(state.visitStats.todayVisits)}</strong></article>
        <article><small>Tổng lượt truy cập</small><strong>${formatVisitCount(state.visitStats.totalVisits)}</strong></article>
        <article><small>Lượng người dùng</small><strong>${formatVisitCount(state.visitStats.uniqueVisitors)}</strong></article>
      </div>
      <div class="visit-chart">
        <div class="visit-chart-title"><h3>Lượt truy cập 30 ngày qua</h3><span>Việt Nam · UTC+7</span></div>
        <div class="visit-chart-bars" aria-label="Biểu đồ lượt truy cập 30 ngày gần nhất">${bars}</div>
      </div>
      ${activity}
      ${quiz}
      ${senQuestions}
      ${llmUsage}
    </section>`;
}

function renderSenQuestionDashboard() {
  if (state.senQuestionError) {
    return `<p class="visit-activity-error">${escapeHtml(state.senQuestionError)}</p>`;
  }
  const paged = paginateItems(
    state.senQuestionUsers,
    state.senQuestionPage,
    state.senQuestionPageSize
  );
  state.senQuestionPage = paged.page;
  const rows = paged.items.map(item => {
    const lastAsked = new Date(item.lastAskedAt);
    const timeLabel = Number.isNaN(lastAsked.getTime())
      ? ''
      : lastAsked.toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    return `<tr>
      <td><strong>${escapeHtml(item.displayName)}</strong><span>${escapeHtml(item.email || item.userId)}</span></td>
      <td>${formatVisitCount(item.questionCount)}</td>
      <td>${formatVisitCount(item.recentQuestionCount)}</td>
      <td><time datetime="${escapeHtml(item.lastAskedAt)}">${escapeHtml(timeLabel)}</time></td>
    </tr>`;
  }).join('');
  return `<div class="tour-user-list sen-question-list">
    <div class="visit-chart-title">
      <div><small>TRỢ LÝ SEN</small><h3>Số lần hỏi theo người</h3></div>
      <span>${formatVisitCount(state.senQuestionUsers.length)} người · Trang ${paged.page}/${paged.pageCount}</span>
    </div>
    <div class="tour-user-table-wrap">
      <table class="tour-user-table">
        <thead><tr>
          <th scope="col">Người hỏi</th>
          <th scope="col">Tổng đã ghi</th>
          <th scope="col">30 ngày</th>
          <th scope="col">Lần hỏi gần nhất</th>
        </tr></thead>
        <tbody>${rows || '<tr><td colspan="4">Chưa có ai hỏi Sen.</td></tr>'}</tbody>
      </table>
    </div>
    ${senQuestionPaginationMarkup(paged)}
    <p class="visit-privacy-note">Chỉ gộp số câu hỏi theo tài khoản đã đăng nhập kể từ khi bật theo dõi; dashboard không nhận nội dung câu hỏi.</p>
  </div>`;
}

const llmKindLabels = {
  answer: 'Trả lời @Sen',
  embedding: 'Embedding',
  check: 'Kiểm tra kết nối',
  rewrite: 'Viết lại tư liệu'
};
const vietnamToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

function renderLlmUsageDashboard() {
  if (state.llmUsageError || !state.llmUsage) {
    return `<p class="visit-activity-error">${escapeHtml(state.llmUsageError || 'Chưa tải được chi phí LLM.')}</p>`;
  }
  const { totals, rows } = state.llmUsage;
  const tokens = value => formatVisitCount(Math.round(value));
  const body = rows.map(item => `<tr>
      <td><strong>${escapeHtml(item.model)}</strong><span>${escapeHtml(item.provider)} · ${escapeHtml(llmKindLabels[item.kind] ?? item.kind)}</span></td>
      <td>${tokens(item.calls)}${item.failures ? ` <span>(${tokens(item.failures)} lỗi)</span>` : ''}</td>
      <td>${tokens(item.inputTokens)} / ${tokens(item.outputTokens)}</td>
      <td>${formatUsd(item.costUsd)}${item.unpricedCalls ? ` <span>+${tokens(item.unpricedCalls)} lượt chưa có giá</span>` : ''}</td>
    </tr>`).join('');
  return `<div class="tour-user-list llm-usage-list">
    <div class="visit-chart-title">
      <div><small>TRỢ LÝ SEN</small><h3>Chi phí gọi LLM</h3></div>
      <span>30 ngày · ước tính</span>
    </div>
    <div class="metric-grid llm-usage-metrics">
      <article><small>Chi phí 30 ngày</small><strong>${formatUsd(totals.costUsd)}</strong></article>
      <article><small>Hôm nay</small><strong>${formatUsd(totals.todayCostUsd)}</strong></article>
      <article><small>Lượt gọi</small><strong>${tokens(totals.calls)}</strong></article>
      <article><small>Token vào / ra</small><strong>${tokens(totals.inputTokens)} / ${tokens(totals.outputTokens)}</strong></article>
    </div>
    <div class="tour-user-table-wrap">
      <table class="tour-user-table">
        <thead><tr>
          <th scope="col">Model</th>
          <th scope="col">Lượt gọi</th>
          <th scope="col">Token vào / ra</th>
          <th scope="col">Chi phí</th>
        </tr></thead>
        <tbody>${body || '<tr><td colspan="4">Chưa có lượt gọi LLM nào trong 30 ngày.</td></tr>'}</tbody>
      </table>
    </div>
    <p class="visit-privacy-note">Token do nhà cung cấp báo về; chi phí tính theo giá đặt trong secret <code>LLM_PRICE_*</code> lúc gọi, có thể lệch hóa đơn thật.${totals.unpricedCalls ? ' Có lượt gọi chưa được tính tiền vì chưa đặt giá.' : ''}</p>
  </div>`;
}

function senQuestionPaginationMarkup({ page, pageCount }) {
  if (pageCount <= 1) return '';
  return `
    <nav class="review-pagination tour-user-pagination" aria-label="Phân trang người hỏi Sen">
      <button type="button" class="ui-button ui-button--secondary ui-button--small"
        data-sen-question-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>
        ${adminIcon('arrowLeft')}Trước
      </button>
      <span>Trang ${page} / ${pageCount}</span>
      <button type="button" class="ui-button ui-button--secondary ui-button--small"
        data-sen-question-page="${page + 1}" ${page === pageCount ? 'disabled' : ''}>
        Sau${adminIcon('arrowRight')}
      </button>
    </nav>`;
}

init().catch(error => {
  console.error(error);
  $('#admin-status').textContent = `Không mở được trang quản trị: ${error.message}`;
  toast.error(`Không mở được trang quản trị: ${error.message}`);
});
