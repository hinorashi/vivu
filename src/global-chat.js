import './global-chat.css';
import {
  chatHistoryNotice,
  shouldSendChatOnEnter,
  validateChatMessage
} from './global-chat-domain.js';
import { supabaseConfig } from './supabase-config.js';
import { supabaseErrorMessage } from './supabase-error.js';
import { toast } from './toast.js';

export function createGlobalChat({ client, session }) {
  const $ = id => document.getElementById(`global-chat-${id}`);
  const panel = $('panel');
  const toggle = $('toggle');
  const messages = $('messages');
  const input = $('input');
  const entries = new Map();
  let desiredSession = session;
  let active = null;
  let channel = null;
  let timer = null;
  let queue = Promise.resolve();
  let loading = null;
  let refreshNeeded = false;
  let unread = 0;
  let suspended = false;
  let sending = false;
  let pendingMessage = null;
  let failureShown = false;

  function report(error) {
    console.error('Trò chuyện chung:', error);
    $('status').textContent = 'Chưa kết nối được. Bạn có thể thử lại nhé.';
    $('retry').hidden = false;
    if (!failureShown) {
      toast.error(`Chat chưa sẵn sàng: ${supabaseErrorMessage(error)}`);
      failureShown = true;
    }
  }

  function setOpen(open, { restoreFocus = true } = {}) {
    panel.hidden = !open;
    document.body.classList.toggle('global-chat-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', `${open ? 'Đóng' : 'Mở'} trò chuyện chung`);
    if (open) {
      unread = 0;
      $('unread').hidden = true;
      messages.scrollTop = messages.scrollHeight;
      if (!input.disabled && !$('form').hidden) input.focus({ preventScroll: true });
    } else if (restoreFocus) {
      toggle.focus({ preventScroll: true });
    }
  }

  function render(rows, { older = false, initial = false } = {}) {
    const nearBottom = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 60;
    const previousHeight = messages.scrollHeight;
    const fragment = document.createDocumentFragment();
    const sorted = [...rows].sort((a, b) => a.id - b.id);
    let newMessages = 0;
    for (const row of sorted) {
      if (entries.has(row.id)) continue;
      entries.set(row.id, row);
      const item = document.createElement('li');
      const own = row.user_id === active?.userId;
      const time = new Date(row.created_at);
      const clock = time.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      if (row.kind !== 'message') {
        item.className = 'global-chat-event';
        item.textContent = `${row.display_name} ${row.kind === 'join' ? 'đã tham gia' : 'đã rời'} chuyện trò · ${clock}`;
      } else {
        item.className = `global-chat-message${own ? ' is-own' : ''}`;
        const name = document.createElement('strong');
        name.textContent = own ? `${row.display_name} (bạn)` : row.display_name;
        const timestamp = document.createElement('time');
        timestamp.dateTime = row.created_at;
        timestamp.title = time.toLocaleString('vi-VN');
        timestamp.textContent = clock;
        const body = document.createElement('p');
        body.textContent = row.body;
        item.append(name, timestamp, body);
        if (!own) newMessages += 1;
      }
      fragment.append(item);
    }
    if (older) {
      messages.prepend(fragment);
      messages.scrollTop += messages.scrollHeight - previousHeight;
    } else {
      messages.append(fragment);
      if (initial || nearBottom) messages.scrollTop = messages.scrollHeight;
    }
    if (initial || older) $('older').hidden = rows.length < 100;
    if (!initial && !older && panel.hidden && newMessages) {
      unread += newMessages;
      $('unread').textContent = unread > 99 ? '99+' : String(unread);
      $('unread').hidden = false;
    }
  }

  async function load({ older = false, initial = false } = {}) {
    if (!active) return;
    const membership = active;
    if (loading) {
      refreshNeeded = true;
      await loading;
      if (!older && !initial) return;
    }
    if (active !== membership) return;
    const ids = [...entries.keys()];
    let parameters = older
      ? { before_id: Math.min(...ids) }
      : initial || !ids.length ? {} : { after_id: Math.max(...ids) };
    const operation = (async () => {
      let firstPage = true;
      let more;
      do {
        refreshNeeded = false;
        const { data, error } = await client.rpc('global_chat_history', parameters);
        if (error) throw error;
        if (active !== membership || desiredSession?.user.id !== membership.userId || suspended) return;
        render(data, { older, initial: firstPage && initial });
        more = !older && (refreshNeeded || (!(firstPage && initial) && data.length === 100));
        parameters = { after_id: Math.max(...entries.keys()) };
        firstPage = false;
      } while (more);
    })();
    loading = operation;
    try {
      await operation;
    } finally {
      if (loading === operation) loading = null;
    }
  }

  async function action(kind, membership = active, extra = {}) {
    const { data, error } = await client.rpc('global_chat_action', {
      action: kind, session_id: membership.id, ...extra
    });
    if (error) throw error;
    return data;
  }

  async function leave(membership) {
    const response = await fetch(`${supabaseConfig.url}/rest/v1/rpc/global_chat_action`, {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: supabaseConfig.key,
        Authorization: `Bearer ${membership.accessToken}`,
        'Content-Type': 'application/json',
        'Content-Profile': supabaseConfig.schema
      },
      body: JSON.stringify({ action: 'leave', session_id: membership.id })
    });
    if (!response.ok) throw new Error(`Không ghi được sự kiện rời chat (HTTP ${response.status}).`);
  }

  async function disconnect() {
    clearInterval(timer);
    timer = null;
    const previous = active;
    active = null;
    if (channel) {
      const previousChannel = channel;
      channel = null;
      await client.removeChannel(previousChannel);
    }
    if (previous) await leave(previous);
  }

  async function connect() {
    if (suspended || !desiredSession || desiredSession.user.is_anonymous) return;
    const payload = desiredSession.access_token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
    const authSessionId = JSON.parse(atob(payload)).session_id;
    if (!authSessionId) throw new Error('Phiên đăng nhập thiếu mã phiên chat.');
    if (active?.userId === desiredSession.user.id && active.authSessionId === authSessionId) {
      active.accessToken = desiredSession.access_token;
      return;
    }
    await disconnect();
    const membership = {
      id: crypto.randomUUID(),
      userId: desiredSession.user.id,
      authSessionId,
      accessToken: desiredSession.access_token
    };
    const policy = await action('join', membership);
    if (suspended || desiredSession?.user.id !== membership.userId) {
      await leave(membership);
      return;
    }
    active = membership;
    entries.clear();
    messages.replaceChildren();
    pendingMessage = null;
    $('policy').textContent = chatHistoryNotice(policy.history_minutes);
    toast.info(policy.history_minutes === 0
      ? 'Bạn có thể tham gia chuyện trò chung.'
      : `Chào mừng trở lại. Bạn có thể xem lại tin nhắn từ ${policy.history_minutes} phút trước.`,
    { duration: 7000 });
    $('login').hidden = true;
    $('form').hidden = false;
    input.disabled = false;
    $('send').disabled = false;
    $('status').textContent = 'Đang kết nối tin mới…';
    await load({ initial: true });
    channel = client.channel(`vivu-chat-${membership.id}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: supabaseConfig.schema, table: 'global_chat_messages'
      }, () => { void load().catch(report); })
      .subscribe(status => {
        if (active !== membership) return;
        if (status === 'SUBSCRIBED') {
          $('status').textContent = 'Cả nhà cùng chuyện trò, vui vẻ và tôn trọng nhau nhé!';
          $('retry').hidden = true;
          failureShown = false;
          void load().catch(report);
        } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
          report(new Error('Kết nối chat trực tiếp bị gián đoạn.'));
        }
      });
    timer = setInterval(() => {
      enqueue(async () => {
        if (active !== membership) return;
        try {
          await action('heartbeat');
          await load();
        } catch (error) {
          if (error.code !== '42501') throw error;
          await disconnect();
          await connect();
        }
      });
    }, 30000);
  }

  function enqueue(operation) {
    queue = queue.then(operation).catch(report);
    return queue;
  }

  function updateSession(nextSession) {
    desiredSession = nextSession;
    toggle.hidden = false;
    const signedIn = Boolean(nextSession && !nextSession.user.is_anonymous);
    if (!signedIn || (active && active.userId !== nextSession.user.id)) {
      input.value = '';
      input.disabled = true;
      $('form').hidden = true;
      $('older').hidden = true;
      entries.clear();
      messages.replaceChildren();
      unread = 0;
      $('unread').hidden = true;
    }
    if (!signedIn) {
      $('login').hidden = false;
      $('policy').textContent = 'Đăng nhập để gặp gỡ du khách. Khách chưa đăng nhập không thể tham gia trò chuyện.';
      $('status').textContent = '';
    }
    enqueue(async () => {
      if (!signedIn) await disconnect();
      else await connect();
    });
  }

  toggle.addEventListener('click', () => setOpen(panel.hidden));
  $('close').addEventListener('click', () => setOpen(false));
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) {
      setOpen(false, { restoreFocus: false });
    }
  });
  function syncVisualViewport() {
    const viewport = window.visualViewport;
    if (!viewport) return;
    panel.classList.toggle('is-keyboard', viewport.height < window.innerHeight - 120);
    panel.style.setProperty('--chat-visible-height', `${viewport.height + viewport.offsetTop}px`);
  }
  window.visualViewport?.addEventListener('resize', syncVisualViewport);
  window.visualViewport?.addEventListener('scroll', syncVisualViewport);
  syncVisualViewport();
  $('login').addEventListener('click', () => document.getElementById('header-login').click());
  $('retry').addEventListener('click', () => {
    enqueue(async () => {
      await disconnect();
      await connect();
    });
  });
  $('older').addEventListener('click', async () => {
    $('older').disabled = true;
    try {
      await load({ older: true });
    } catch (error) {
      report(error);
    } finally {
      $('older').disabled = false;
    }
  });
  input.addEventListener('keydown', event => {
    if (shouldSendChatOnEnter(event)) {
      event.preventDefault();
      $('form').requestSubmit();
    }
  });
  $('form').addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || !active) return;
    let body;
    try {
      body = validateChatMessage(input.value);
    } catch (error) {
      toast.warning(error.message);
      return;
    }
    const membership = active;
    sending = true;
    $('send').disabled = true;
    if (pendingMessage?.body !== body) pendingMessage = { body, id: crypto.randomUUID() };
    try {
      await action('send', membership, { message_body: body, message_id: pendingMessage.id });
      if (active !== membership) return;
      if (input.value.trim() === body) input.value = '';
      pendingMessage = null;
      await load();
      messages.scrollTop = messages.scrollHeight;
    } catch (error) {
      report(error);
    } finally {
      sending = false;
      $('send').disabled = !active;
    }
  });
  client.auth.onAuthStateChange((_event, nextSession) => {
    // Supabase auth callbacks must return before making further client requests.
    setTimeout(() => updateSession(nextSession), 0);
  });
  window.addEventListener('pagehide', () => {
    suspended = true;
    clearInterval(timer);
    if (active) {
      const previous = active;
      active = null;
      void leave(previous).catch(error => console.warn('Sự kiện rời chat sẽ được chốt khi hết hạn phiên.', error));
    }
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    suspended = false;
    enqueue(async () => {
      await disconnect();
      await connect();
    });
  });
  updateSession(session);
}
