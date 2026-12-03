import { supabaseConfig as config } from './supabase-config.js';
import { formatVisitCount, normalizeVisitStats } from './visitor-domain.js';

const visitorIdKey = 'vivu:visitor-id';
const sessionIdKey = 'vivu:visit-session-id';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function newId() {
  return crypto.randomUUID();
}

function readId(storage, key) {
  try {
    const existing = storage.getItem(key);
    if (existing && uuidPattern.test(existing)) return existing;
    const created = newId();
    storage.setItem(key, created);
    return created;
  } catch (error) {
    console.warn(`Không lưu được mã lượt truy cập trong ${key}.`, error);
    return newId();
  }
}

export function visitIdentity(persistentStorage = localStorage, tabStorage = sessionStorage) {
  return {
    visitorKey: readId(persistentStorage, visitorIdKey),
    sessionKey: readId(tabStorage, sessionIdKey)
  };
}

export function renderVisitCounter(root, stats) {
  root.querySelector('[data-visit="today"]').textContent = formatVisitCount(stats.todayVisits);
  root.querySelector('[data-visit="total"]').textContent = formatVisitCount(stats.totalVisits);
  root.querySelector('[data-visit="unique"]').textContent = formatVisitCount(stats.uniqueVisitors);
  root.dataset.state = 'ready';
  root.setAttribute(
    'aria-label',
    `${formatVisitCount(stats.todayVisits)} lượt truy cập hôm nay, ` +
    `${formatVisitCount(stats.totalVisits)} tổng lượt truy cập, ` +
    `${formatVisitCount(stats.uniqueVisitors)} người dùng ước tính`
  );
}

export function setupVisitCounter(root, toggle, mobileQuery, autoCloseDelay) {
  let closeTimer;

  function close() {
    clearTimeout(closeTimer);
    root.dataset.open = 'false';
    toggle.setAttribute('aria-expanded', 'false');
  }

  function open() {
    if (!mobileQuery.matches) return;
    root.dataset.open = 'true';
    toggle.setAttribute('aria-expanded', 'true');
    clearTimeout(closeTimer);
    closeTimer = setTimeout(close, autoCloseDelay);
  }

  toggle.addEventListener('click', () => {
    if (root.dataset.open === 'true') close();
    else open();
  });
  document.addEventListener('pointerdown', event => {
    if (event.target === toggle || toggle.contains(event.target) || root.contains(event.target)) return;
    close();
  });
  document.addEventListener('focusin', event => {
    if (event.target === toggle || toggle.contains(event.target) || root.contains(event.target)) return;
    close();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || root.dataset.open !== 'true') return;
    close();
    toggle.focus();
  });
  mobileQuery.addEventListener('change', close);
  close();
}

export async function trackVisitCounter(root) {
  if (!config.url || !config.key) {
    root.dataset.state = 'unavailable';
    root.setAttribute('aria-label', 'Chưa cấu hình thống kê lượt truy cập.');
    return null;
  }
  const { visitorKey, sessionKey } = visitIdentity();
  try {
    const response = await fetch(`${config.url}/rest/v1/rpc/record_visit`, {
      method: 'POST',
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        'Content-Type': 'application/json',
        'Content-Profile': config.schema
      },
      body: JSON.stringify({
        visitor_key: visitorKey,
        session_key: sessionKey
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || `Supabase trả lỗi ${response.status}.`);
    const stats = normalizeVisitStats(data);
    renderVisitCounter(root, stats);
    return stats;
  } catch (error) {
    root.dataset.state = 'error';
    root.setAttribute('aria-label', 'Chưa tải được chỉ số lượt truy cập.');
    console.error('Không ghi được lượt truy cập.', error);
    return null;
  }
}
