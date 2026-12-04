import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chatHistoryMinutes,
  chatHistoryNotice,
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
