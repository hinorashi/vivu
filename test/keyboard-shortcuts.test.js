import test from 'node:test';
import assert from 'node:assert/strict';
import {
  installKeyboardShortcuts,
  shortcutDefinitions
} from '../src/keyboard-shortcuts.js';

function keyboardEvent(type, code, extra = {}) {
  const event = new Event(type, { cancelable: true });
  for (const [key, value] of Object.entries({ code, ...extra })) {
    Object.defineProperty(event, key, { value });
  }
  return event;
}

test('shortcut registry exposes the requested quick actions', () => {
  assert.equal(shortcutDefinitions.KeyM.action, 'toggleMinimap');
  assert.equal(shortcutDefinitions.KeyF.action, 'openFeedback');
  assert.equal(shortcutDefinitions.KeyC.action, 'openChat');
});

test('keyboard shortcut manager dispatches M/F/C and blocks repeats', () => {
  const target = new EventTarget();
  const actions = [];
  installKeyboardShortcuts({
    target,
    onAction: action => actions.push(action)
  });

  target.dispatchEvent(keyboardEvent('keydown', 'KeyM'));
  target.dispatchEvent(keyboardEvent('keydown', 'KeyF'));
  target.dispatchEvent(keyboardEvent('keydown', 'KeyC', { repeat: true }));
  assert.deepEqual(actions, ['toggleMinimap', 'openFeedback']);
});

test('keyboard shortcut manager keeps held movement state and ignores typing', () => {
  const target = new EventTarget();
  const heldKeys = new Set();
  const actions = [];
  installKeyboardShortcuts({
    target,
    heldKeys,
    onAction: action => actions.push(action)
  });

  target.dispatchEvent(keyboardEvent('keydown', 'KeyW'));
  assert.deepEqual([...heldKeys], ['KeyW']);
  target.dispatchEvent(keyboardEvent('keyup', 'KeyW'));
  assert.deepEqual([...heldKeys], []);

  const typing = keyboardEvent('keydown', 'KeyC', {
    target: { matches: selector => selector === 'input,textarea,select' }
  });
  target.dispatchEvent(typing);
  assert.deepEqual(actions, ['moveForward']);
});
