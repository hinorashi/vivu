import { supabaseConfig as config } from './supabase-config.js';
import { createVisitActivityBuffer, visitFeatureKeys } from './visit-analytics.js';
import { formatVisitCount, normalizeVisitStats } from './visitor-domain.js';

const visitorIdKey = 'vivu:visitor-id';
const sessionIdKey = 'vivu:visit-session-id';
const sessionVisitorIdKey = 'vivu:visit-session-visitor-id';
const activityStateKey = 'vivu:visit-activity-state';
const visitFlushIntervalMs = 30_000;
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

function readActivityState(storage, sessionKey) {
  try {
    const raw = storage.getItem(activityStateKey);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    return saved?.sessionKey === sessionKey ? saved.snapshot : null;
  } catch (error) {
    console.warn('Không đọc được thống kê hoạt động tạm của tab.', error);
    return null;
  }
}

export function visitIdentity(persistentStorage = localStorage, tabStorage = sessionStorage) {
  const visitorKey = readId(persistentStorage, visitorIdKey);
  let sessionKey = readId(tabStorage, sessionIdKey);
  try {
    const sessionVisitorKey = tabStorage.getItem(sessionVisitorIdKey);
    if (sessionVisitorKey && sessionVisitorKey !== visitorKey) {
      sessionKey = newId();
      tabStorage.setItem(sessionIdKey, sessionKey);
    }
    tabStorage.setItem(sessionVisitorIdKey, visitorKey);
  } catch (error) {
    console.warn('Không lưu được liên kết lượt truy cập trong tab.', error);
  }
  return { visitorKey, sessionKey };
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

export function createVisitTracker({
  identity = visitIdentity(),
  fetchImpl = fetch,
  documentRef = document,
  windowRef = window,
  setIntervalRef = setInterval,
  clearIntervalRef = clearInterval,
  activityStorage = sessionStorage
} = {}) {
  const activity = createVisitActivityBuffer({
    visible: documentRef.visibilityState !== 'hidden',
    initialSnapshot: readActivityState(activityStorage, identity.sessionKey)
  });
  let started = false;
  let ready = false;
  let flushing = false;
  let flushRequested = false;
  let timer = null;
  let lastSnapshot = '';

  function markInteraction() {
    activity.interact();
  }

  function persist(snapshot) {
    try {
      activityStorage.setItem(activityStateKey, JSON.stringify({
        sessionKey: identity.sessionKey,
        snapshot
      }));
    } catch (error) {
      console.warn('Không lưu được thống kê hoạt động tạm của tab.', error);
    }
    return snapshot;
  }

  async function flush({ keepalive = false } = {}) {
    if (!ready) return false;
    if (flushing) {
      flushRequested = true;
      return false;
    }
    const snapshot = persist(activity.snapshot());
    const signature = JSON.stringify([
      snapshot.activeSeconds,
      ...visitFeatureKeys.map(key => snapshot.featureCounts[key] ?? 0),
      [...snapshot.visitedPlaceIds].sort()
    ]);
    if (signature === lastSnapshot) return true;

    flushing = true;
    try {
      const response = await fetchImpl(`${config.url}/rest/v1/rpc/record_visit_activity`, {
        method: 'POST',
        headers: {
          apikey: config.key,
          Authorization: `Bearer ${config.key}`,
          'Content-Type': 'application/json',
          'Content-Profile': config.schema
        },
        body: JSON.stringify({
          visitor_key: identity.visitorKey,
          session_key: identity.sessionKey,
          active_seconds: snapshot.activeSeconds,
          feature_counts: snapshot.featureCounts,
          visited_place_ids: snapshot.visitedPlaceIds
        }),
        keepalive
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || `Supabase trả lỗi ${response.status}.`);
      }
      if (data !== true) {
        throw new Error('Không tìm thấy phiên thống kê tương ứng để cập nhật.');
      }
      lastSnapshot = signature;
      return true;
    } catch (error) {
      console.error('Không đồng bộ được thống kê hoạt động.', error);
      return false;
    } finally {
      flushing = false;
      if (flushRequested) {
        flushRequested = false;
        void flush();
      }
    }
  }

  function setPageVisible(visible) {
    activity.setVisible(visible);
    if (!visible) void flush({ keepalive: true });
  }

  function start() {
    if (started) return;
    started = true;
    activity.interact();
    documentRef.addEventListener('pointerdown', markInteraction, { capture: true });
    documentRef.addEventListener('keydown', markInteraction, { capture: true });
    documentRef.addEventListener('wheel', markInteraction, { capture: true, passive: true });
    documentRef.addEventListener('visibilitychange', () => {
      setPageVisible(documentRef.visibilityState !== 'hidden');
    });
    windowRef.addEventListener('pagehide', () => {
      setPageVisible(false);
    });
    windowRef.addEventListener('pageshow', () => {
      setPageVisible(documentRef.visibilityState !== 'hidden');
    });
    timer = setIntervalRef(() => void flush(), visitFlushIntervalMs);
  }

  return {
    identity,
    feature(featureKey) {
      activity.feature(featureKey);
      persist(activity.snapshot());
    },
    flush,
    markReady() {
      ready = true;
    },
    selectPlace(placeId) {
      activity.selectPlace(placeId);
      persist(activity.snapshot());
    },
    start,
    stop() {
      if (timer !== null) {
        clearIntervalRef(timer);
        timer = null;
      }
    }
  };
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
  mobileQuery.addEventListener('change', close);
  close();
}

export async function trackVisitCounter(root, tracker = createVisitTracker()) {
  if (!config.url || !config.key) {
    root.dataset.state = 'unavailable';
    root.setAttribute('aria-label', 'Chưa cấu hình thống kê lượt truy cập.');
    return null;
  }
  tracker.start();
  const { visitorKey, sessionKey } = tracker.identity;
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
    tracker.markReady();
    const stats = normalizeVisitStats(data);
    renderVisitCounter(root, stats);
    void tracker.flush();
    return stats;
  } catch (error) {
    root.dataset.state = 'error';
    root.setAttribute('aria-label', 'Chưa tải được chỉ số lượt truy cập.');
    console.error('Không ghi được lượt truy cập.', error);
    return null;
  }
}
