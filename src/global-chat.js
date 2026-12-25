import './global-chat.css';
import {
  botQuotaMessage,
  canDeleteChatMessage,
  chatGuestNotice,
  chatIdentityChanged,
  chatHistoryNotice,
  chatMentionCandidates,
  chatMentionQuery,
  chatMentionSegments,
  chatMentionsUser,
  insertChatMention,
  serializeChatMentions,
  shiftChatMentions,
  shouldCloseChatOnOutsidePointer,
  shouldSendChatOnEnter,
  validateChatMessage
} from './global-chat-domain.js';
import { botName, mentionsBot } from './knowledge-domain.js';
import { resolveAdminAccess } from './admin-access.js';
import { supabaseConfig } from './supabase-config.js';
import { supabaseErrorMessage } from './supabase-error.js';
import { toast } from './toast.js';

export function createGlobalChat({ client, session, currentPlace = () => null }) {
  const $ = id => document.getElementById(`global-chat-${id}`);
  const panel = $('panel');
  const toggle = $('toggle');
  const messages = $('messages');
  const input = $('input');
  const mentionList = $('mentions');
  const entries = new Map();
  const entryElements = new Map();
  let activeMembers = [];
  let mentionTrigger = null;
  let mentionOptions = [];
  let mentionIndex = 0;
  let mentionSelections = [];
  let previousInputValue = '';
  let membersLoadedAt = 0;
  let desiredSession = session;
  let active = null;
  let viewer = null;
  let isAdmin = false;
  let channel = null;
  let timer = null;
  let nudgeTimer = null;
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

  function clearEntries() {
    entries.clear();
    entryElements.clear();
    messages.replaceChildren();
  }

  function renderMessageBody(row) {
    const body = document.createElement('p');
    for (const segment of chatMentionSegments(row.body, row.mentions)) {
      if (!segment.isMention) {
        body.append(document.createTextNode(segment.text));
        continue;
      }
      const mention = document.createElement('span');
      mention.className = 'global-chat-mention';
      if (segment.userId === active?.userId) mention.classList.add('is-self');
      mention.textContent = segment.text;
      body.append(mention);
    }
    return body;
  }

  function closeMentionMenu() {
    mentionTrigger = null;
    mentionOptions = [];
    mentionIndex = 0;
    mentionList.hidden = true;
    mentionList.replaceChildren();
    input.removeAttribute('aria-activedescendant');
  }

  function renderMentionMenu() {
    if (!mentionTrigger || !active) {
      closeMentionMenu();
      return;
    }
    mentionOptions = chatMentionCandidates(activeMembers, mentionTrigger.query, {
      currentUserId: active.userId,
      botName
    });
    if (!mentionOptions.length) {
      closeMentionMenu();
      return;
    }
    mentionIndex = Math.min(mentionIndex, mentionOptions.length - 1);
    const fragment = document.createDocumentFragment();
    mentionOptions.forEach((member, index) => {
      const option = document.createElement('button');
      option.type = 'button';
      option.id = `global-chat-mention-option-${index}`;
      option.className = 'global-chat-mention-option';
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(index === mentionIndex));
      option.dataset.mentionIndex = String(index);
      const avatar = document.createElement('span');
      avatar.className = member.is_bot
        ? 'global-chat-mention-avatar is-bot'
        : 'global-chat-mention-avatar';
      avatar.textContent = member.is_bot ? '✦' : member.display_name.slice(0, 1).toUpperCase();
      const text = document.createElement('span');
      text.textContent = `@${member.display_name}`;
      const detail = document.createElement('small');
      detail.textContent = member.is_bot ? 'Trợ lý tham quan' : 'Đang chuyện trò';
      const label = document.createElement('span');
      label.className = 'global-chat-mention-label';
      label.append(text, detail);
      option.append(avatar, label);
      option.addEventListener('pointerdown', event => event.preventDefault());
      option.addEventListener('click', () => chooseMention(index));
      fragment.append(option);
    });
    mentionList.replaceChildren(fragment);
    mentionList.hidden = false;
    input.setAttribute(
      'aria-activedescendant',
      `global-chat-mention-option-${mentionIndex}`
    );
  }

  async function loadMembers({ force = false } = {}) {
    if (!active) return;
    if (!force && Date.now() - membersLoadedAt < 10000) {
      renderMentionMenu();
      return;
    }
    const { data, error } = await client.rpc('global_chat_members', {
      session_id: active.id
    });
    if (error) throw error;
    activeMembers = data ?? [];
    membersLoadedAt = Date.now();
    renderMentionMenu();
  }

  function updateMentionMenu() {
    if (!active || input.disabled) return closeMentionMenu();
    mentionTrigger = chatMentionQuery(input.value, input.selectionStart);
    mentionIndex = 0;
    renderMentionMenu();
    if (mentionTrigger) void loadMembers().catch(report);
  }

  function chooseMention(index) {
    const member = mentionOptions[index];
    if (!member || !mentionTrigger) return;
    const inserted = insertChatMention(input.value, mentionTrigger, member);
    mentionSelections = shiftChatMentions(
      input.value,
      inserted.value,
      mentionSelections
    );
    mentionSelections.push(inserted.selection);
    input.value = inserted.value;
    previousInputValue = inserted.value;
    input.setSelectionRange(inserted.caret, inserted.caret);
    input.focus({ preventScroll: true });
    closeMentionMenu();
  }

  function stopNudge() {
    clearTimeout(nudgeTimer);
    toggle.classList.remove('is-nudging');
  }

  function setOpen(open, { restoreFocus = true } = {}) {
    panel.hidden = !open;
    document.body.classList.toggle('global-chat-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', `${open ? 'Đóng' : 'Mở'} trò chuyện chung`);
    if (open) {
      stopNudge();
      unread = 0;
      $('unread').hidden = true;
      messages.scrollTop = messages.scrollHeight;
      if (!input.disabled && !$('form').hidden) input.focus({ preventScroll: true });
    } else if (restoreFocus) {
      toggle.focus({ preventScroll: true });
    }
  }

  function nudgeForNewMessages(count) {
    unread += count;
    $('unread').textContent = unread > 99 ? '99+' : String(unread);
    $('unread').hidden = false;
    stopNudge();
    void toggle.offsetWidth;
    toggle.classList.add('is-nudging');
    nudgeTimer = window.setTimeout(stopNudge, 2400);
  }

  function removeEntry(id) {
    const key = String(id);
    entries.delete(Number(key));
    entryElements.get(key)?.remove();
    entryElements.delete(key);
  }

  async function deleteEntry(row, button) {
    if (!active || !canDeleteChatMessage(
      { kind: row.kind, userId: row.user_id },
      { currentUserId: active.userId, isAdmin }
    )) return;
    if (!await toast.confirmDelete('tin nhắn này')) return;
    button.disabled = true;
    const membership = active;
    try {
      const { error } = await client.rpc('global_chat_delete', {
        session_id: membership.id,
        target_message_id: row.id
      });
      if (error) throw error;
      removeEntry(row.id);
      toast.success('Đã xóa tin nhắn.');
    } catch (error) {
      button.disabled = false;
      report(error);
    }
  }

  function botExtras(row) {
    const parts = [];
    const question = entries.get(row.reply_to);
    const quote = document.createElement('blockquote');
    quote.className = 'global-chat-reply-quote';
    quote.textContent = question?.body
      ? `${question.display_name}: ${question.body.length > 120 ? `${question.body.slice(0, 120)}…` : question.body}`
      : 'Trả lời một câu hỏi trước đó';
    parts.push(quote);
    const body = document.createElement('p');
    body.textContent = row.body;
    parts.push(body);
    if (Array.isArray(row.sources) && row.sources.length) {
      const list = document.createElement('ul');
      list.className = 'global-chat-sources';
      list.setAttribute('aria-label', 'Nguồn tư liệu');
      for (const source of row.sources) {
        if (!/^https:\/\//.test(source?.url ?? '')) continue;
        const link = document.createElement('a');
        link.href = source.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = source.publisher || source.title;
        link.title = source.title;
        const itemElement = document.createElement('li');
        itemElement.append(link);
        list.append(itemElement);
      }
      if (list.childElementCount) parts.push(list);
      const suggestions = row.sources.find(source => source?.kind === 'search_suggestions');
      if (typeof suggestions?.html === 'string') {
        // Google's Search Suggestions must be shown as-is; no scripts, links open in a new tab.
        const frame = document.createElement('iframe');
        frame.className = 'global-chat-search-suggestions';
        frame.title = 'Gợi ý tìm kiếm Google';
        frame.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox');
        frame.setAttribute('referrerpolicy', 'no-referrer');
        frame.srcdoc = `<!doctype html><meta charset="utf-8"><base target="_blank"><style>body{margin:0}</style>${suggestions.html}`;
        parts.push(frame);
      }
    }
    return parts;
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
      const own = row.user_id != null && row.user_id === active?.userId;
      const bot = row.kind === 'bot';
      const time = new Date(row.created_at);
      const clock = time.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      if (row.kind !== 'message' && !bot) {
        item.className = 'global-chat-event';
        item.textContent = `${row.display_name} ${row.kind === 'join' ? 'đã tham gia' : 'đã rời'} chuyện trò · ${clock}`;
      } else {
        item.className = `global-chat-message${own ? ' is-own' : ''}${bot ? ' is-bot' : ''}`;
        const meta = document.createElement('div');
        meta.className = 'global-chat-message-meta';
        const name = document.createElement('strong');
        name.textContent = bot
          ? `${botName} · trợ lý tham quan`
          : own ? `${row.display_name} (bạn)` : row.display_name;
        const timestamp = document.createElement('time');
        timestamp.dateTime = row.created_at;
        timestamp.title = time.toLocaleString('vi-VN');
        timestamp.textContent = clock;
        meta.append(name, timestamp);
        if (canDeleteChatMessage(
          { kind: row.kind, userId: row.user_id },
          { currentUserId: active?.userId, isAdmin }
        )) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'ui-button ui-button--danger ui-button--icon ui-button--small global-chat-delete';
          button.setAttribute('aria-label', own ? 'Xóa tin nhắn của bạn' : 'Xóa tin nhắn này');
          button.title = own ? 'Xóa tin nhắn của bạn' : 'Xóa tin nhắn này';
          button.innerHTML = '<svg aria-hidden="true"><use href="#trash-icon"/></svg>';
          button.addEventListener('click', () => { void deleteEntry(row, button); });
          meta.append(button);
        }
        if (bot) {
          item.append(meta, ...botExtras(row));
        } else {
          item.append(meta, renderMessageBody(row));
        }
        newMessages += 1;
        if (
          !initial
          && !older
          && !own
          && chatMentionsUser(row.mentions, active?.userId)
        ) {
          toast.info(`${row.display_name} vừa nhắc bạn trong chuyện trò.`);
        }
      }
      entryElements.set(String(row.id), item);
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
      nudgeForNewMessages(newMessages);
    }
  }

  async function load({ older = false, initial = false } = {}) {
    if (!viewer) return;
    const currentViewer = viewer;
    if (loading) {
      refreshNeeded = true;
      await loading;
      if (!older && !initial) return;
    }
    if (viewer !== currentViewer) return;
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
        if (viewer !== currentViewer || suspended) return;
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
    viewer = null;
    isAdmin = false;
    activeMembers = [];
    membersLoadedAt = 0;
    closeMentionMenu();
    if (channel) {
      const previousChannel = channel;
      channel = null;
      await client.removeChannel(previousChannel);
    }
    if (previous) await leave(previous);
  }

  function subscribe(view) {
    channel = client.channel(`vivu-chat-${view.id}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: supabaseConfig.schema, table: 'global_chat_messages'
      }, payload => {
        const row = payload.new;
        if (!row?.id || entries.has(row.id)) {
          void load().catch(report);
          return;
        }
        if (row.kind === 'bot') {
          render([{ ...row, display_name: botName }]);
          return;
        }
        if (row.kind === 'join' || row.kind === 'leave') {
          void loadMembers({ force: true }).catch(report);
        }
        void client.rpc('public_profile_names', { user_ids: [row.user_id] })
          .then(({ data, error }) => {
            if (error) throw error;
            render([{ ...row, display_name: data?.[0]?.display_name || 'Thành viên Vi Vu' }]);
          })
          .catch(error => {
            report(error);
            render([{ ...row, display_name: 'Thành viên Vi Vu' }]);
          });
      })
      .on('postgres_changes', {
        event: 'DELETE', schema: supabaseConfig.schema, table: 'global_chat_messages'
      }, payload => {
        if (payload.old?.id == null) {
          clearEntries();
          void load({ initial: true }).catch(report);
        } else {
          removeEntry(payload.old.id);
        }
      })
      .subscribe(status => {
        if (viewer !== view) return;
        if (status === 'SUBSCRIBED') {
          $('status').textContent = active
            ? 'Cả nhà cùng chuyện trò, vui vẻ và tôn trọng nhau nhé!'
            : 'Đang xem chuyện trò trực tiếp.';
          $('retry').hidden = true;
          failureShown = false;
          void load().catch(report);
        } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
          report(new Error('Kết nối chat trực tiếp bị gián đoạn.'));
        }
      });
  }

  async function connectMember() {
    const payload = desiredSession.access_token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
    const authSessionId = JSON.parse(atob(payload)).session_id;
    if (!authSessionId) throw new Error('Phiên đăng nhập thiếu mã phiên chat.');
    if (active?.userId === desiredSession.user.id && active.authSessionId === authSessionId) {
      active.accessToken = desiredSession.access_token;
      return;
    }
    await disconnect();
    const access = await resolveAdminAccess(client, desiredSession);
    if (access.status === 'error') throw access.error;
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
    viewer = membership;
    isAdmin = access.status === 'granted';
    clearEntries();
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
    await loadMembers({ force: true });
    subscribe(membership);
    timer = setInterval(() => {
      enqueue(async () => {
        if (active !== membership) return;
        try {
          await action('heartbeat');
          await loadMembers();
          await load();
        } catch (error) {
          if (error.code !== '42501') throw error;
          await disconnect();
          await connect();
        }
      });
    }, 30000);
  }

  async function connectGuest() {
    if (viewer && !active) return;
    await disconnect();
    const guest = { id: crypto.randomUUID(), public: true };
    const { data: policy, error } = await client.rpc('global_chat_policy');
    if (error) throw error;
    if (suspended || (desiredSession && !desiredSession.user.is_anonymous)) return;
    viewer = guest;
    clearEntries();
    pendingMessage = null;
    $('login').hidden = false;
    $('form').hidden = true;
    input.disabled = true;
    $('policy').textContent = chatGuestNotice(policy.history_minutes);
    $('status').textContent = 'Đang kết nối tin mới…';
    await load({ initial: true });
    subscribe(guest);
    timer = setInterval(() => {
      enqueue(async () => {
        if (viewer !== guest) return;
        await load();
      });
    }, 30000);
  }

  async function connect() {
    if (suspended) return;
    const signedIn = Boolean(desiredSession && !desiredSession.user.is_anonymous);
    if (signedIn) await connectMember();
    else await connectGuest();
  }

  function enqueue(operation) {
    queue = queue.then(operation).catch(report);
    return queue;
  }

  function updateSession(nextSession) {
    const identityChanged = chatIdentityChanged(desiredSession, nextSession);
    desiredSession = nextSession;
    toggle.hidden = false;
    const signedIn = Boolean(nextSession && !nextSession.user.is_anonymous);
    if (identityChanged) {
      input.value = '';
      previousInputValue = '';
      mentionSelections = [];
      input.disabled = true;
      $('form').hidden = true;
      $('older').hidden = true;
      clearEntries();
      unread = 0;
      $('unread').hidden = true;
      stopNudge();
      closeMentionMenu();
    }
    if (!signedIn) {
      $('login').hidden = false;
      $('policy').textContent = 'Bạn có thể xem chuyện trò chung. Đăng nhập để gửi lời chào nhé!';
      $('status').textContent = 'Đang tải tin nhắn…';
    }
    enqueue(connect);
  }

  toggle.addEventListener('click', () => setOpen(panel.hidden));
  $('close').addEventListener('click', () => setOpen(false));
  document.addEventListener('pointerdown', event => {
    const target = event.target;
    if (shouldCloseChatOnOutsidePointer({
      panelHidden: panel.hidden,
      inPanel: panel.contains(target),
      inToggle: toggle.contains(target),
      inConfirmation: target instanceof Element && Boolean(
        target.closest('.toast-confirm-overlay')
      )
    })) {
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
  input.addEventListener('input', () => {
    mentionSelections = shiftChatMentions(
      previousInputValue,
      input.value,
      mentionSelections
    );
    previousInputValue = input.value;
    updateMentionMenu();
  });
  input.addEventListener('click', updateMentionMenu);
  input.addEventListener('keyup', event => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) updateMentionMenu();
  });
  mentionList.addEventListener('pointerdown', event => event.preventDefault());
  input.addEventListener('keydown', event => {
    if (!mentionList.hidden && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(event.key)) {
      event.preventDefault();
      if (event.key === 'Escape') {
        closeMentionMenu();
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        chooseMention(mentionIndex);
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      mentionIndex = (mentionIndex + step + mentionOptions.length) % mentionOptions.length;
      renderMentionMenu();
      return;
    }
    if (shouldSendChatOnEnter(event)) {
      event.preventDefault();
      $('form').requestSubmit();
    }
  });
  async function askBot(messageId, membership, place) {
    const idleStatus = $('status').textContent;
    $('status').textContent = `${botName} đang tra tư liệu…`;
    try {
      const { error } = await client.functions.invoke('chat-bot', { body: { message_id: messageId, place } });
      if (error) {
        const status = error.context?.status;
        const detail = await error.context?.json?.().catch(() => null);
        if (status === 429) toast.warning(botQuotaMessage(detail?.retry_at));
        else if (status !== 409) toast.error(`${botName} chưa trả lời được: ${detail?.error || error.message}`);
        return;
      }
      if (active === membership) await load();
    } catch (error) {
      toast.error(`${botName} chưa trả lời được: ${supabaseErrorMessage(error)}`);
    } finally {
      if ($('status').textContent === `${botName} đang tra tư liệu…`) $('status').textContent = idleStatus;
    }
  }

  $('form').addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || !active) return;
    let body;
    const rawBody = input.value;
    const messageMentions = serializeChatMentions(rawBody, mentionSelections);
    try {
      body = validateChatMessage(rawBody);
    } catch (error) {
      toast.warning(error.message);
      return;
    }
    const membership = active;
    sending = true;
    $('send').disabled = true;
    const mentionSignature = JSON.stringify(messageMentions);
    if (
      pendingMessage?.body !== body
      || pendingMessage?.mentionSignature !== mentionSignature
    ) {
      pendingMessage = {
        body,
        mentionSignature,
        mentions: messageMentions,
        id: crypto.randomUUID()
      };
    }
    try {
      const { data: sent, error } = await client.rpc('global_chat_send', {
        session_id: membership.id,
        message_body: body,
        message_id: pendingMessage.id,
        message_mentions: pendingMessage.mentions
      });
      if (error) throw error;
      if (active !== membership) return;
      if (input.value === rawBody) {
        input.value = '';
        previousInputValue = '';
        mentionSelections = [];
        closeMentionMenu();
      }
      pendingMessage = null;
      await load();
      messages.scrollTop = messages.scrollHeight;
      if (mentionsBot(body) && sent?.message_id) void askBot(sent.message_id, membership, currentPlace());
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
