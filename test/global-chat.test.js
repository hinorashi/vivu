import assert from 'node:assert/strict';
import test from 'node:test';
import {
  botQuotaMessage,
  canDeleteChatMessage,
  chatGuestNotice,
  chatIdentityChanged,
  chatHistoryMinutes,
  chatHistoryNotice,
  shouldCloseChatOnOutsidePointer,
  shouldSendChatOnEnter,
  validateChatMessage
} from '../src/global-chat-domain.js';

test('Enter sends on all devices, while Shift+Enter and IME composition stay in the input', () => {
  assert.equal(shouldSendChatOnEnter({ key: 'Enter', shiftKey: false, isComposing: false }), true);
  assert.equal(shouldSendChatOnEnter({ key: 'Enter', shiftKey: true, isComposing: false }), false);
  assert.equal(shouldSendChatOnEnter({ key: 'Enter', shiftKey: false, isComposing: true }), false);
  assert.equal(shouldSendChatOnEnter({ key: 'a', shiftKey: false, isComposing: false }), false);
});

test('chat history accepts zero and configurable minutes but rejects unsafe SQL/config values', () => {
  assert.equal(chatHistoryMinutes(), 30);
  assert.equal(chatHistoryMinutes(' 45 '), 45);
  assert.equal(chatHistoryMinutes('0'), 0);
  assert.equal(chatHistoryMinutes('1440'), 1440);
  for (const value of ['', '-1', '1.5', 'Infinity', '1441', '30; delete', '0x10']) {
    assert.throws(() => chatHistoryMinutes(value), /CHAT_HISTORY_MINUTES/);
  }
});

test('chat validates trimmed text and counts Unicode characters like Postgres', () => {
  assert.equal(validateChatMessage(' \n Chào cả nhà! \r\n'), 'Chào cả nhà!');
  assert.equal(validateChatMessage('🌸'.repeat(1000)), '🌸'.repeat(1000));
  assert.throws(() => validateChatMessage('🌸'.repeat(1001)), /1000/);
  for (const value of [null, '', ' \n\t']) {
    assert.throws(() => validateChatMessage(value), /1000/);
  }
});

test('arrival notice explains history visibility, including no-history mode', () => {
  assert.match(chatHistoryNotice(45), /45 phút trước khi tham gia/);
  assert.match(chatHistoryNotice(0), /chỉ thấy được tin nhắn từ lúc tham gia/);
  assert.doesNotMatch(chatHistoryNotice(0), /0 phút/);
});

test('guest notice encourages sign-in without promising participation', () => {
  assert.match(chatGuestNotice(30), /30 phút gần đây/);
  assert.match(chatGuestNotice(30), /Đăng nhập/);
  assert.match(chatGuestNotice(0), /tin mới nhất/);
  assert.doesNotMatch(chatGuestNotice(0), /0 phút/);
});

test('only message owners and admins can see delete controls', () => {
  const ownMessage = { kind: 'message', userId: 'user-1' };
  assert.equal(canDeleteChatMessage(ownMessage, {
    currentUserId: 'user-1', isAdmin: false
  }), true);
  assert.equal(canDeleteChatMessage(ownMessage, {
    currentUserId: 'user-2', isAdmin: true
  }), true);
  assert.equal(canDeleteChatMessage(ownMessage, {
    currentUserId: 'user-2', isAdmin: false
  }), false);
  assert.equal(canDeleteChatMessage(ownMessage, {
    currentUserId: null, isAdmin: false
  }), false);
  assert.equal(canDeleteChatMessage({ kind: 'join', userId: 'user-1' }, {
    currentUserId: 'user-1', isAdmin: true
  }), false);
});

test('only admins can remove Sen replies, which have no author', () => {
  const botReply = { kind: 'bot', userId: null };
  assert.equal(canDeleteChatMessage(botReply, { currentUserId: 'admin', isAdmin: true }), true);
  assert.equal(canDeleteChatMessage(botReply, { currentUserId: 'user-1', isAdmin: false }), false);
  assert.equal(canDeleteChatMessage(botReply, { currentUserId: null, isAdmin: false }), false);
});

test('Sen quota notice rounds the wait up to whole minutes', () => {
  const now = new Date('2026-12-06T10:00:00Z');
  assert.match(botQuotaMessage('2026-12-06T10:12:01Z', now), /13 phút/);
  assert.match(botQuotaMessage('2026-12-06T09:59:00Z', now), /1 phút/);
  assert.match(botQuotaMessage(undefined, now), /ít phút/);
});

test('chat confirmation actions keep the panel open', () => {
  assert.equal(shouldCloseChatOnOutsidePointer({
    panelHidden: false,
    inPanel: false,
    inToggle: false,
    inConfirmation: true
  }), false);
  assert.equal(shouldCloseChatOnOutsidePointer({
    panelHidden: false,
    inPanel: false,
    inToggle: false,
    inConfirmation: false
  }), true);
  assert.equal(shouldCloseChatOnOutsidePointer({
    panelHidden: false,
    inPanel: true,
    inToggle: false,
    inConfirmation: false
  }), false);
});

test('chat token refresh does not reset the guest or member view', () => {
  const member = { user: { id: 'user-1', is_anonymous: false } };
  assert.equal(chatIdentityChanged(null, null), false);
  assert.equal(chatIdentityChanged(
    { user: { id: 'anonymous-1', is_anonymous: true } },
    null
  ), false);
  assert.equal(chatIdentityChanged(member, {
    ...member,
    access_token: 'new-token'
  }), false);
  assert.equal(chatIdentityChanged(member, null), true);
  assert.equal(chatIdentityChanged(null, member), true);
});
