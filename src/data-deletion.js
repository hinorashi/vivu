import {
  authProviders,
  supabaseClientOptions,
  supabaseConfig as config
} from './supabase-config.js';
import { providerDisplayName } from './feedback-domain.js';

const $ = selector => document.querySelector(selector);
let client;
let session;

function status(message, error = false) {
  $('#deletion-status').textContent = message;
  $('#deletion-status').className = error ? 'error' : 'success';
}

async function render() {
  const authenticated = Boolean(session);
  $('#deletion-login').hidden = authenticated;
  $('#deletion-confirm').hidden = !authenticated;
  if (!authenticated && authProviders.length === 0) {
    $('#deletion-login h2').textContent = 'Đăng nhập tạm thời không khả dụng';
    $('#deletion-login p').textContent = 'Chưa có nhà cung cấp xác thực nào được bật. Liên hệ quản trị viên nếu bạn cần xóa dữ liệu.';
  }
  if (authenticated) {
    $('#deletion-identity').textContent = `Đang đăng nhập: ${providerDisplayName(session.user.user_metadata, session.user.email)}`;
  }
}

async function init() {
  if (!config.url || !config.key) {
    status('Chức năng xóa dữ liệu chưa được cấu hình. Hãy quay lại sau khi quản trị viên kết nối Supabase.', true);
    document.querySelectorAll('[data-auth]').forEach(button => { button.disabled = true; });
    return;
  }
  const { createClient } = await import('@supabase/supabase-js');
  client = createClient(
    config.url,
    config.key,
    supabaseClientOptions({
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    })
  );
  const result = await client.auth.getSession();
  session = result.data.session;
  document.querySelectorAll('[data-auth]').forEach(button => {
    button.hidden = !authProviders.includes(button.dataset.auth);
  });
  client.auth.onAuthStateChange((_event, nextSession) => {
    session = nextSession;
    render();
  });
  document.querySelectorAll('[data-auth]').forEach(button => {
    button.onclick = async () => {
      if (!authProviders.includes(button.dataset.auth)) return;
      const { error } = await client.auth.signInWithOAuth({
        provider: button.dataset.auth,
        options: { redirectTo: new URL('./data-deletion.html', location.href).href }
      });
      if (error) status(`Không đăng nhập được: ${error.message}`, true);
    };
  });
  $('#confirm-delete').onchange = event => {
    $('#delete-account').disabled = !event.target.checked;
  };
  $('#deletion-logout').onclick = () => client.auth.signOut();
  $('#delete-account').onclick = async () => {
    if (!$('#confirm-delete').checked || !session) return;
    $('#delete-account').disabled = true;
    status('Đang xóa dữ liệu…');
    const { error } = await client.rpc('delete_my_data');
    if (error) {
      status(`Không xóa được dữ liệu: ${error.message}`, true);
      $('#delete-account').disabled = false;
      return;
    }
    await client.auth.signOut({ scope: 'local' });
    status('Đã xóa tài khoản cùng góp ý, bình luận và dữ liệu trò chuyện liên quan.', false);
    $('#deletion-confirm').hidden = true;
    $('#deletion-login').hidden = false;
  };
  await render();
}

init().catch(error => {
  console.error(error);
  status(`Không mở được trang xóa dữ liệu: ${error.message}`, true);
});
