import {
  adminAuthorName,
  groupCommentsByFeedback,
  toggleHiddenStatus,
  toggleResolvedStatus,
  toggleVisibleStatus,
  visibleStatuses
} from './admin-domain.js';
import { supabaseClientOptions, supabaseConfig as config } from './supabase-config.js';
import { supabaseErrorMessage } from './supabase-error.js';

const $ = selector => document.querySelector(selector);
const requestedView = new URLSearchParams(location.search).get('view');
const validViews = new Set(['feedback', 'comments', 'dashboard']);
const state = {
  client: null,
  session: null,
  feedback: [],
  comments: [],
  emails: new Map(),
  view: validViews.has(requestedView) ? requestedView : requestedView === 'graph' ? 'dashboard' : 'feedback'
};

const escapeHtml = value => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

const date = value => new Date(value).toLocaleString('vi-VN');
const groupBy = (items, key) => items.reduce((groups, item) => {
  const name = key(item);
  (groups[name] ??= []).push(item);
  return groups;
}, {});
const target = item => item.scope === 'system'
  ? 'Toàn hệ thống'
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
  const result = await state.client.auth.getSession();
  state.session = result.data.session;
  state.client.auth.onAuthStateChange((_event, session) => {
    state.session = session;
    renderAuth();
    verifyAdmin();
  });
  document.querySelectorAll('[data-auth]').forEach(button => {
    button.onclick = () => signIn(button.dataset.auth);
  });
  $('#refresh-admin').onclick = load;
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
  const displayName = state.session.user.user_metadata?.full_name
    || state.session.user.user_metadata?.name
    || state.session.user.user_metadata?.preferred_username
    || state.session.user.email?.split('@')[0]
    || 'bạn';
  name.textContent = `Xin chào ${displayName}`;
  const logout = document.createElement('button');
  logout.type = 'button';
  logout.textContent = 'Đăng xuất';
  logout.onclick = () => state.client.auth.signOut();
  $('#admin-session').append(name, logout);
}

async function signIn(provider) {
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
    await navigator.clipboard.writeText($('#admin-command').textContent);
    $('#copy-admin-command').textContent = 'Đã copy lệnh';
  };
  const { data, error } = await state.client
    .from('admins')
    .select('user_id')
    .eq('user_id', state.session.user.id)
    .maybeSingle();
  if (error || !data) {
    $('#admin-denied').hidden = false;
    return;
  }
  $('#admin-app').hidden = false;
  await load();
}

async function load() {
  if (!state.session) return;
  $('#admin-status').textContent = 'Đang tải dữ liệu…';
  const [feedback, comments] = await Promise.all([
    state.client
      .from('feedback')
      .select('id,scope,place_id,latitude,longitude,category,title,body,visibility,status,is_anonymous,anonymous_name,author_id,deleted_at,deleted_by,created_at,author:profiles(display_name)')
      .in('status', ['pending', 'approved', 'resolved', 'rejected'])
      .order('created_at', { ascending: false })
      .limit(300),
    state.client
      .from('feedback_comments')
      .select('id,feedback_id,body,status,is_anonymous,anonymous_name,author_id,deleted_at,deleted_by,created_at,author:profiles(display_name)')
      .order('created_at', { ascending: false })
      .limit(300)
  ]);
  if (feedback.error || comments.error) {
    const error = feedback.error || comments.error;
    $('#admin-status').textContent = `Không tải được dữ liệu: ${supabaseErrorMessage(error)}`;
    return;
  }
  state.feedback = feedback.data ?? [];
  state.comments = comments.data ?? [];
  const userIds = [...new Set([
    ...state.feedback.map(item => item.author_id),
    ...state.comments.map(item => item.author_id)
  ].filter(Boolean))];
  if (userIds.length) {
    const identities = await state.client.rpc('admin_user_emails', { user_ids: userIds });
    if (identities.error) {
      $('#admin-status').textContent = `Không tải được thông tin tác giả: ${identities.error.message}`;
      return;
    }
    state.emails = new Map((identities.data ?? []).map(item => [item.id, item.email]));
  }
  $('#feedback-count').textContent = state.feedback.filter(item => !item.deleted_at && item.status === 'pending').length;
  $('#comment-count').textContent = state.comments.filter(item => !item.deleted_at && item.status === 'pending').length;
  $('#admin-status').textContent = `${state.feedback.length} góp ý · ${state.comments.length} bình luận.`;
  render();
}

function render() {
  if (state.view === 'comments') renderComments();
  else if (state.view === 'dashboard') renderDashboard();
  else renderFeedback();
}

function statusLabel(item) {
  if (item.deleted_at) return 'Đã xóa';
  if (item.status === 'resolved') return 'Đã xử lý';
  if (item.status === 'approved') return 'Đang hiện';
  if (item.status === 'rejected') return 'Đang ẩn';
  return 'Chờ xử lý';
}

function feedbackActions(item) {
  if (item.deleted_at) return '<span class="audit-note">Chỉ còn trong nhật ký quản trị; không hiện công khai.</span>';
  const isVisible = visibleStatuses.has(item.status);
  return `
    <div class="review-actions">
      <button type="button" data-action="show" data-id="${item.id}" aria-pressed="${isVisible}">
        ${isVisible ? '✓ Hiện' : 'Hiện'}
      </button>
      <button type="button" data-action="resolved" data-id="${item.id}" aria-pressed="${item.status === 'resolved'}">Đã xử lý</button>
      <button type="button" data-action="hide" data-id="${item.id}" aria-pressed="${item.status === 'rejected'}">Ẩn</button>
      <button type="button" class="danger" data-action="delete" data-id="${item.id}">Xóa</button>
    </div>`;
}

function renderFeedback() {
  $('#admin-content').innerHTML = `
    <div class="review-list">
      ${state.feedback.map(item => `
        <article class="review-card ${item.deleted_at ? 'deleted' : ''}">
          <div class="review-meta"><span class="status ${item.deleted_at ? 'deleted' : item.status}">${escapeHtml(statusLabel(item))}</span><span>${escapeHtml(item.category)}</span><time>${escapeHtml(date(item.created_at))}</time></div>
          <h2>${escapeHtml(item.title)}</h2>
          <p>${escapeHtml(item.body)}</p>
          <div class="review-target"><b>${escapeHtml(target(item))}</b><span>${item.visibility === 'private' ? 'Riêng tư' : 'Công khai'} · ${escapeHtml(adminAuthorName(item, state.emails))}</span></div>
          ${item.scope === 'place' ? `<a href="./?place=${encodeURIComponent(item.place_id)}" target="_blank" rel="noreferrer">Mở điểm trong Vi Vu ↗</a>` : ''}
          ${feedbackActions(item)}
        </article>
      `).join('') || '<p class="empty">Chưa có góp ý.</p>'}
    </div>`;
  bindFeedbackActions();
}

function bindFeedbackActions() {
  document.querySelectorAll('[data-action][data-id]').forEach(button => {
    button.onclick = async () => {
      const feedback = state.feedback.find(item => item.id === button.dataset.id);
      if (!feedback) return;
      const action = button.dataset.action;
      if (action === 'delete' && !window.confirm(`Xóa góp ý “${feedback.title}”? Nội dung sẽ được lưu trong nhật ký quản trị nhưng không còn hiện công khai.`)) return;
      const update = action === 'delete'
        ? { deleted_at: new Date().toISOString(), deleted_by: state.session.user.id }
        : {
          status: action === 'show'
            ? toggleVisibleStatus(feedback.status)
            : action === 'resolved'
              ? toggleResolvedStatus(feedback.status)
              : toggleHiddenStatus(feedback.status)
        };
      const { error } = await state.client.from('feedback').update(update).eq('id', feedback.id);
      if (error) {
        $('#admin-status').textContent = `Không cập nhật được: ${error.message}`;
        return;
      }
      await load();
    };
  });
}

function renderComments() {
  const groups = groupCommentsByFeedback(state.comments);
  const grouped = [...groups.entries()].sort(([, a], [, b]) =>
    new Date(b[0].created_at) - new Date(a[0].created_at));
  $('#admin-content').innerHTML = `
    <div class="comment-tree-list">
      ${grouped.map(([feedbackId, comments]) => {
        const feedback = state.feedback.find(item => item.id === feedbackId);
        return `
          <section class="comment-tree">
            <header>
              <div>
                <small>THREAD · ${comments.length} BÌNH LUẬN</small>
                <h2>${escapeHtml(feedback?.title || 'Góp ý không nằm trong 300 bản ghi gần nhất')}</h2>
              </div>
              <a href="${feedback?.scope === 'place' ? `./?place=${encodeURIComponent(feedback.place_id)}` : './'}" target="_blank" rel="noreferrer">Mở bản đồ ↗</a>
            </header>
            <div class="comment-tree-items">
              ${comments.sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).map(item => `
                <article class="comment-tree-item ${item.deleted_at ? 'deleted' : ''}">
                  <div class="comment-branch" aria-hidden="true"></div>
                  <div>
                    <div class="review-meta"><span class="status ${item.deleted_at ? 'deleted' : item.status}">${escapeHtml(statusLabel(item))}</span><time>${escapeHtml(date(item.created_at))}</time></div>
                    <p>${escapeHtml(item.body)}</p>
                    <div class="review-target"><span>${escapeHtml(adminAuthorName(item, state.emails))}</span></div>
                    ${item.deleted_at
                      ? '<span class="audit-note">Đã ẩn khỏi giao diện và giữ lại trong nhật ký.</span>'
                      : `<div class="review-actions">
                          <button type="button" data-comment-action="show" data-id="${item.id}" aria-pressed="${visibleStatuses.has(item.status)}">Hiện</button>
                          <button type="button" data-comment-action="hide" data-id="${item.id}" aria-pressed="${item.status === 'rejected'}">Ẩn</button>
                          <button type="button" class="danger" data-comment-action="delete" data-id="${item.id}">Xóa</button>
                        </div>`}
                  </div>
                </article>
              `).join('')}
            </div>
          </section>`;
      }).join('') || '<p class="empty">Chưa có bình luận.</p>'}
    </div>`;
  document.querySelectorAll('[data-comment-action]').forEach(button => {
    button.onclick = async () => {
      const comment = state.comments.find(item => item.id === button.dataset.id);
      if (!comment) return;
      const action = button.dataset.commentAction;
      if (action === 'delete' && !window.confirm('Xóa bình luận này? Nội dung vẫn được giữ trong nhật ký quản trị.')) return;
      const update = action === 'delete'
        ? { deleted_at: new Date().toISOString(), deleted_by: state.session.user.id }
        : { status: action === 'show' ? toggleVisibleStatus(comment.status) : toggleHiddenStatus(comment.status) };
      const { error } = await state.client.from('feedback_comments').update(update).eq('id', comment.id);
      if (error) {
        $('#admin-status').textContent = `Không cập nhật được: ${error.message}`;
        return;
      }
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
    <div class="metric-grid">
      ${['pending', 'approved', 'resolved', 'rejected'].map(status => `
        <article><small>${({ pending: 'Chờ xử lý', approved: 'Đang hiện', resolved: 'Đã xử lý', rejected: 'Đang ẩn' })[status]}</small><strong>${counts[status]?.length || 0}</strong></article>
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
}

init().catch(error => {
  console.error(error);
  $('#admin-status').textContent = `Không mở được trang quản trị: ${error.message}`;
});
