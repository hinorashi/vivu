const shortcut = (action, {
  hold = false,
  repeat = true,
  allowInEditable = false
} = {}) => Object.freeze({ action, hold, repeat, allowInEditable });

export const shortcutDefinitions = Object.freeze({
  KeyM: shortcut('toggleMinimap', { repeat: false }),
  KeyF: shortcut('openFeedback', { repeat: false }),
  KeyC: shortcut('openChat', { repeat: false }),
  Escape: shortcut('escape', { repeat: false, allowInEditable: true }),
  KeyR: shortcut('changeToRandomPlace', { repeat: false }),
  KeyQ: shortcut('moveDownOrPreviousPlace', { hold: true }),
  KeyE: shortcut('moveUpOrNextPlace', { hold: true }),
  KeyW: shortcut('moveForward', { hold: true }),
  ArrowUp: shortcut('moveForward', { hold: true }),
  KeyS: shortcut('moveBackward', { hold: true }),
  ArrowDown: shortcut('moveBackward', { hold: true }),
  KeyA: shortcut('moveLeft', { hold: true }),
  ArrowLeft: shortcut('moveLeft', { hold: true }),
  KeyD: shortcut('moveRight', { hold: true }),
  ArrowRight: shortcut('moveRight', { hold: true }),
  ShiftLeft: shortcut('sprint', { hold: true }),
  ShiftRight: shortcut('sprint', { hold: true })
});

function isEditableTarget(target) {
  return Boolean(
    target?.matches?.('input,textarea,select')
    || target?.closest?.('input,textarea,select,[contenteditable="true"]')
    || target?.isContentEditable
  );
}

export function installKeyboardShortcuts({
  target = window,
  heldKeys = new Set(),
  canHandle = () => true,
  onAction = () => {}
} = {}) {
  const keydown = event => {
    const definition = shortcutDefinitions[event.code];
    if (!definition || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (isEditableTarget(event.target) && !definition.allowInEditable) {
      heldKeys.clear();
      return;
    }
    if (!canHandle(definition.action, event)) {
      heldKeys.clear();
      return;
    }
    if (!definition.repeat && event.repeat) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    const handled = onAction(definition.action, event);
    if (definition.hold && handled !== false) heldKeys.add(event.code);
  };
  const keyup = event => heldKeys.delete(event.code);
  target.addEventListener('keydown', keydown);
  target.addEventListener('keyup', keyup);
  return () => {
    target.removeEventListener('keydown', keydown);
    target.removeEventListener('keyup', keyup);
  };
}
