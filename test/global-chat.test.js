import assert from 'node:assert/strict';
import test from 'node:test';
import {
  botQuotaMessage,
  canDeleteChatMessage,
  chatGuestNotice,
  chatIdentityChanged,
  chatHistoryMinutes,
  chatHistoryNotice,
  chatMentionCandidates,
  chatMentionQuery,
  chatMentionSegments,
  insertChatMention,
  serializeChatMentions,
  shiftChatMentions,
  chatMentionsUser,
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

test('mention picker only suggests Sen and active members', () => {
  const members = [
    { user_id: 'user-1', display_name: 'Nguyễn Lan' },
    { user_id: 'user-2', display_name: 'Sen' },
    { user_id: 'user-3', display_name: 'Mai Anh' }
  ];
  assert.deepEqual(chatMentionQuery('Chào @nguyen', 12), {
    start: 5, end: 12, query: 'nguyen'
  });
  assert.equal(chatMentionQuery('email@example', 13), null);
  assert.deepEqual(chatMentionCandidates(members, 'nguyen', {
    currentUserId: 'user-3'
  }).map(member => member.user_id), ['user-1']);
  assert.deepEqual(chatMentionCandidates(members, 'se', {
    currentUserId: 'user-3'
  }).map(member => member.display_name), ['Sen']);
});

test('mention ranges stay attached while text is edited', () => {
  const inserted = insertChatMention(
    'Chào @Ngu',
    { start: 5, end: 9, query: 'Ngu' },
    { user_id: 'user-1', display_name: 'Nguyễn Lan' }
  );
  assert.equal(inserted.value, 'Chào @Nguyễn Lan ');
  assert.deepEqual(inserted.selection, {
    user_id: 'user-1',
    start: 5,
    end: 16
  });
  const shifted = shiftChatMentions(
    inserted.value,
    'Xin chào @Nguyễn Lan ',
    [inserted.selection]
  );
  assert.deepEqual(shifted, [{
    user_id: 'user-1',
    start: 9,
    end: 20
  }]);
  assert.deepEqual(shiftChatMentions(
    inserted.value,
    'Chào @Nguyễn  ',
    [inserted.selection]
  ), []);
});

test('mention payload uses Unicode positions and renders marked names safely', () => {
  const raw = '  🌸 @Nguyễn Lan nhé ';
  const mentions = [{
    user_id: 'user-1',
    start: 5,
    end: 16
  }];
  const serialized = serializeChatMentions(raw, mentions);
  assert.deepEqual(serialized, [{
    user_id: 'user-1',
    start: 2,
    length: 11
  }]);
  assert.deepEqual(chatMentionSegments('🌸 @Nguyễn Lan nhé', serialized), [
    { text: '🌸 ', isMention: false },
    { text: '@Nguyễn Lan', isMention: true, userId: 'user-1' },
    { text: ' nhé', isMention: false }
  ]);
  assert.equal(chatMentionsUser(serialized, 'user-1'), true);
  assert.equal(chatMentionsUser(serialized, 'user-2'), false);
  assert.deepEqual(serializeChatMentions('Xin @sen nhé', []), [{
    user_id: null,
    start: 4,
    length: 4
  }]);
});
