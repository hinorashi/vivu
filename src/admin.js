const $ = selector => document.querySelector(selector);
const config = {
  url: import.meta.env.VITE_SUPABASE_URL?.trim() ?? '',
  key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''
};
const requestedView = new URLSearchParams(location.search).get('view');
const validViews = new Set(['feedback', 'comments', 'graph']);
const state = {
  client: null,
  session: null,
  feedback: [],
  comments: [],
  view: validViews.has(requestedView) ? requestedView : 'feedback'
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
  state.client = createClient(config.url, config.key, {
    auth: { persistSession: true, detectSessionInUrl: true }
  });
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
  $('#admin-command').textContent = `npm run admin:grant -- --email ${JSON.stringify(email)}`;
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
      .select('id,scope,place_id,latitude,longitude,category,title,body,visibility,status,is_anonymous,created_at,author:profiles(display_name)')
      .in('status', ['pending', 'approved', 'resolved', 'rejected'])
      .order('created_at', { ascending: false })
      .limit(300),
    state.client
      .from('feedback_comments')
      .select('id,feedback_id,body,status,is_anonymous,created_at,author:profiles(display_name)')
      .order('created_at', { ascending: false })
      .limit(300)
  ]);
  if (feedback.error || comments.error) {
    $('#admin-status').textContent = `Không tải được dữ liệu: ${feedback.error?.message || comments.error?.message}`;
    return;
  }
  state.feedback = feedback.data ?? [];
  state.comments = comments.data ?? [];
  $('#feedback-count').textContent = state.feedback.filter(item => item.status === 'pending').length;
  $('#comment-count').textContent = state.comments.filter(item => item.status === 'pending').length;
  $('#admin-status').textContent = `${state.feedback.length} góp ý · ${state.comments.length} bình luận.`;
  render();
}

function render() {
  if (state.view === 'comments') renderComments();
  else if (state.view === 'graph') renderGraph();
  else renderFeedback();
}

function renderFeedback() {
  $('#admin-content').innerHTML = `
    <div class="review-list">
      ${state.feedback.map(item => `
        <article class="review-card">
          <div class="review-meta"><span class="status ${item.status}">${escapeHtml(item.status)}</span><span>${escapeHtml(item.category)}</span><time>${escapeHtml(date(item.created_at))}</time></div>
          <h2>${escapeHtml(item.title)}</h2>
          <p>${escapeHtml(item.body)}</p>
          <div class="review-target"><b>${escapeHtml(target(item))}</b><span>${item.visibility === 'private' ? 'Riêng tư' : 'Công khai'} · ${item.is_anonymous ? 'Ẩn danh công khai' : escapeHtml(item.author?.display_name)}</span></div>
          ${item.scope === 'place' ? `<a href="./?place=${encodeURIComponent(item.place_id)}" target="_blank" rel="noreferrer">Mở điểm trong Vi Vu ↗</a>` : ''}
          <div class="review-actions">
            <button type="button" data-action="approved" data-id="${item.id}" ${item.status === 'approved' ? 'disabled' : ''}>Duyệt</button>
            <button type="button" data-action="resolved" data-id="${item.id}" ${item.status === 'resolved' ? 'disabled' : ''}>Đã xử lý</button>
            <button type="button" class="danger" data-action="rejected" data-id="${item.id}" ${item.status === 'rejected' ? 'disabled' : ''}>Từ chối</button>
          </div>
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
      const { error } = await state.client
        .from('feedback')
        .update({ status: button.dataset.action })
        .eq('id', feedback.id);
      if (error) {
        $('#admin-status').textContent = `Không cập nhật được: ${error.message}`;
        return;
      }
      await load();
    };
  });
}

function renderComments() {
  $('#admin-content').innerHTML = `
    <div class="review-list">
      ${state.comments.map(item => `
        <article class="review-card">
          <div class="review-meta"><span class="status ${item.status}">${escapeHtml(item.status)}</span><time>${escapeHtml(date(item.created_at))}</time></div>
          <p>${escapeHtml(item.body)}</p>
          <div class="review-target"><b>Thread: ${escapeHtml(item.feedback_id)}</b><span>${item.is_anonymous ? 'Ẩn danh công khai' : escapeHtml(item.author?.display_name)}</span></div>
          <div class="review-actions">
            <button type="button" data-comment-action="approved" data-id="${item.id}" ${item.status === 'approved' ? 'disabled' : ''}>Duyệt</button>
            <button type="button" class="danger" data-comment-action="rejected" data-id="${item.id}" ${item.status === 'rejected' ? 'disabled' : ''}>Từ chối</button>
          </div>
        </article>
      `).join('') || '<p class="empty">Chưa có bình luận.</p>'}
    </div>`;
  document.querySelectorAll('[data-comment-action]').forEach(button => {
    button.onclick = async () => {
      const { error } = await state.client
        .from('feedback_comments')
        .update({ status: button.dataset.commentAction })
        .eq('id', button.dataset.id);
      if (error) {
        $('#admin-status').textContent = `Không cập nhật được: ${error.message}`;
        return;
      }
      await load();
    };
  });
}

function renderGraph() {
  const counts = groupBy(state.feedback, item => item.status);
  const places = Object.entries(groupBy(
    state.feedback.filter(item => item.scope === 'place'),
    item => item.place_id
  )).sort((a, b) => b[1].length - a[1].length);
  $('#admin-content').innerHTML = `
    <div class="metric-grid">
      ${['pending', 'approved', 'resolved', 'rejected'].map(status => `
        <article><small>${status}</small><strong>${counts[status]?.length || 0}</strong></article>
      `).join('')}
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
