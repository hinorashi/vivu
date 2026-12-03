import './toast.css';

const toneIcons = {
  info: 'i',
  success: '✓',
  warning: '!',
  error: '!'
};

function region(system = false) {
  const selector = system ? '[data-toast-region="system"]' : '[data-toast-region="regular"]';
  let element = document.querySelector(selector);
  if (element) return element;
  element = document.createElement('div');
  element.className = system ? 'toast-region toast-region--system' : 'toast-region';
  element.dataset.toastRegion = system ? 'system' : 'regular';
  element.setAttribute('aria-label', 'Thông báo');
  document.body.append(element);
  return element;
}

function createToast(message, {
  tone = 'info',
  duration = 4500,
  confirm = false,
  confirmLabel = 'Đồng ý',
  cancelLabel = 'Hủy',
  system = false
} = {}) {
  const element = document.createElement('section');
  element.className = `toast toast--${tone}`;
  element.setAttribute('role', confirm ? 'alertdialog' : tone === 'error' ? 'alert' : 'status');
  element.setAttribute('aria-live', confirm ? 'off' : tone === 'error' ? 'assertive' : 'polite');
  if (confirm) element.setAttribute('aria-modal', 'true');

  const icon = document.createElement('span');
  icon.className = 'toast-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = toneIcons[tone] || toneIcons.info;

  const content = document.createElement('p');
  content.textContent = message;
  element.append(icon, content);

  const host = confirm ? document.createElement('div') : region(system);
  if (confirm) {
    host.className = 'toast-confirm-overlay';
    document.body.append(host);
  }
  host.append(element);
  requestAnimationFrame(() => element.classList.add('toast--visible'));

  let timer;
  let resolveConfirmation;
  let settled = false;
  const previousFocus = document.activeElement;
  const remove = value => {
    if (settled) return;
    settled = true;
    window.clearTimeout(timer);
    resolveConfirmation?.(value);
    if (confirm) {
      host.remove();
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
      return;
    }
    element.classList.remove('toast--visible');
    element.addEventListener('transitionend', () => element.remove(), { once: true });
    window.setTimeout(() => element.remove(), 250);
  };

  if (confirm) {
    const actions = document.createElement('div');
    actions.className = 'toast-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'toast-action toast-action--cancel';
    cancel.textContent = cancelLabel;
    cancel.onclick = () => remove(false);
    const submit = document.createElement('button');
    submit.type = 'button';
    submit.className = 'toast-action toast-action--confirm';
    submit.textContent = confirmLabel;
    submit.onclick = () => remove(true);
    actions.append(cancel, submit);
    element.append(actions);
    element.classList.add('toast--confirm');
    host.addEventListener('pointerdown', event => {
      if (event.target === host) remove(false);
    });
    element.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        remove(false);
      }
    });
    requestAnimationFrame(() => cancel.focus());
    return new Promise(resolve => { resolveConfirmation = resolve; });
  }

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'toast-close';
  close.setAttribute('aria-label', 'Đóng thông báo');
  close.textContent = '×';
  close.onclick = () => remove();
  element.append(close);
  if (duration > 0) timer = window.setTimeout(remove, duration);
}

export const toast = {
  info(message, options) {
    return createToast(message, { ...options, tone: 'info' });
  },
  success(message, options) {
    return createToast(message, { ...options, tone: 'success' });
  },
  warning(message, options) {
    return createToast(message, { ...options, tone: 'warning' });
  },
  error(message, options) {
    return createToast(message, { ...options, tone: 'error', duration: 6500 });
  },
  system(message, options) {
    return createToast(message, { ...options, system: true, tone: options?.tone ?? 'info' });
  },
  confirm(message, options) {
    return createToast(message, { ...options, tone: options?.tone ?? 'warning', confirm: true });
  },
  confirmDelete(subject) {
    return createToast(`Xóa ${subject}?`, {
      tone: 'error',
      confirm: true,
      confirmLabel: 'Xóa',
      cancelLabel: 'Hủy'
    });
  }
};
