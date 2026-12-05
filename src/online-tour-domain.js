const validModes = new Set(['walk', 'fly']);
const validLocomotion = new Set(['idle', 'walk', 'run', 'run-back', 'run-left', 'run-right']);
const controlCharacters = /[\u0000-\u001f\u007f]/g;

export function normalizeTravelerName(value, fallback = 'Du khách Làng Sen') {
  const clean = String(value ?? '').replace(controlCharacters, '').replace(/\s+/g, ' ').trim();
  const normalizedFallback = String(fallback ?? 'Du khách Làng Sen')
    .replace(controlCharacters, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 36);
  return (clean || normalizedFallback || 'Du khách Làng Sen').slice(0, 36);
}

export function normalizePresencePayload(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const mode = validModes.has(payload.mode) ? payload.mode : 'walk';
  const position = ['x', 'y', 'z'].every(key => Number.isFinite(Number(payload[key])));
  const yaw = Number(payload.yaw);
  if (!position || !Number.isFinite(yaw)) return null;
  const actorVariant = typeof payload.actorVariant === 'string'
    ? payload.actorVariant.replace(/[^a-z0-9-]/gi, '').slice(0, 48)
    : '';
  const moving = Boolean(payload.moving);
  return {
    sessionId: normalizeTravelerName(payload.sessionId, crypto.randomUUID()).slice(0, 80),
    name: normalizeTravelerName(payload.name),
    mode,
    moving,
    locomotion: normalizeLocomotionState(payload.locomotion, moving),
    x: Number(payload.x),
    y: Number(payload.y),
    z: Number(payload.z),
    yaw,
    ...(actorVariant ? { actorVariant } : {})
  };
}

export function normalizeLocomotionState(value, moving = false) {
  return validLocomotion.has(value) ? value : (moving ? 'walk' : 'idle');
}

export function chooseTourModelVariant(seed, variants, requested) {
  if (!Array.isArray(variants) || variants.length === 0) {
    throw new TypeError('Danh sách mẫu actor Vi Vu không được rỗng.');
  }
  if (variants.includes(requested)) return requested;
  const input = String(seed ?? '');
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return variants[(hash >>> 0) % variants.length];
}

export function formatTourDistance(meters) {
  const value = Number(meters);
  if (!Number.isFinite(value) || value < 0) throw new RangeError('Quãng đường phải là số không âm.');
  return value < 1000
    ? `${Math.round(value).toLocaleString('vi-VN')} m`
    : `${(value / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} km`;
}

export function formatTourDuration(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const remaining = value % 60;
  if (hours > 0) return `${hours} giờ ${minutes} phút ${remaining} giây`;
  if (minutes > 0) return `${minutes} phút ${remaining} giây`;
  return `${remaining} giây`;
}

export function formatTourAccountMetrics(metrics) {
  const values = {
    totalSessions: Number(metrics?.total_sessions),
    totalDurationSeconds: Number(metrics?.total_duration_seconds),
    totalDistanceMeters: Number(metrics?.total_distance_meters),
    walkingSessions: Number(metrics?.walking_sessions),
    flyingSessions: Number(metrics?.flying_sessions)
  };
  if (!Object.values(values).every(value => Number.isFinite(value) && value >= 0)) {
    throw new TypeError('Tổng hành trình tài khoản không hợp lệ.');
  }
  if (values.totalSessions === 0) {
    return 'Tài khoản này chưa có chuyến Vi Vu nào đã hoàn thành.';
  }
  return [
    `${Math.floor(values.totalSessions).toLocaleString('vi-VN')} chuyến`,
    formatTourDuration(values.totalDurationSeconds),
    formatTourDistance(values.totalDistanceMeters),
    `Đi bộ ${Math.floor(values.walkingSessions).toLocaleString('vi-VN')} · Bay ${Math.floor(values.flyingSessions).toLocaleString('vi-VN')}.`
  ].join(' · ');
}

export function formatTourPresenceCount(value) {
  const count = Math.max(0, Math.floor(Number(value) || 0));
  return count === 0
    ? ''
    : `Hiện có ${count.toLocaleString('vi-VN')} người đang vi vu.`;
}

export function distanceBetweenPositions(from, to) {
  const firstValues = ['x', 'y', 'z'].map(key => from?.[key]);
  const secondValues = ['x', 'y', 'z'].map(key => to?.[key]);
  const valuesValid = [...firstValues, ...secondValues]
    .every(value => value !== null && value !== '' && Number.isFinite(Number(value)));
  if (!valuesValid) {
    throw new TypeError('Vị trí người vi vu không hợp lệ.');
  }
  const first = firstValues.map(Number);
  const second = secondValues.map(Number);
  return Math.hypot(
    second[0] - first[0],
    second[1] - first[1],
    second[2] - first[2]
  );
}

export function onlineRosterLimit(rawLimit) {
  if (rawLimit === undefined || rawLimit === null || String(rawLimit).trim() === '') return 10;
  const limit = Number(rawLimit);
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error('VITE_ONLINE_ROSTER_LIMIT phải là số nguyên lớn hơn 0.');
  }
  return limit;
}

export function nearestTourParticipants(participants, from, limit) {
  const self = participants.find(participant => participant.self);
  const closest = participants
    .filter(participant => !participant.self)
    .map(participant => ({
      participant,
      distance: distanceBetweenPositions(from, participant.position)
    }))
    .sort((first, second) => first.distance - second.distance)
    .slice(0, Math.max(0, limit - (self ? 1 : 0)))
    .map(entry => entry.participant);
  return self ? [self, ...closest] : closest.slice(0, limit);
}

export function createTourMetrics(startedAt = performance.now()) {
  let start = startedAt;
  let elapsed = 0;
  let distance = 0;
  let previousPosition = null;

  return {
    reset(position, now = performance.now()) {
      start = now;
      elapsed = 0;
      distance = 0;
      previousPosition = position ? { ...position } : null;
    },
    sample(position, now = performance.now(), countDistance = true) {
      const current = { x: Number(position.x), y: Number(position.y), z: Number(position.z) };
      if (!Object.values(current).every(Number.isFinite)) {
        throw new TypeError('Vị trí phiên tham quan không hợp lệ.');
      }
      if (previousPosition && countDistance) {
        const segment = Math.hypot(
          current.x - previousPosition.x,
          current.y - previousPosition.y,
          current.z - previousPosition.z
        );
        if (segment < 80) distance += segment;
      }
      previousPosition = current;
      elapsed = Math.max(0, (now - start) / 1000);
      return { seconds: elapsed, distanceMeters: distance };
    },
    snapshot(now = performance.now()) {
      elapsed = Math.max(0, (now - start) / 1000);
      return { seconds: elapsed, distanceMeters: distance };
    }
  };
}

export function createTourOperationQueue() {
  let tail = Promise.resolve();
  return operation => {
    const result = tail.then(operation, operation);
    tail = result.catch(() => {});
    return result;
  };
}

export function createLatestOperation(operation, {
  intervalMs = 500,
  now = () => performance.now(),
  schedule = (callback, delay) => setTimeout(callback, delay),
  onError = error => { throw error; }
} = {}) {
  let running = false;
  let pending = null;
  let timer = null;
  let lastStartedAt = Number.NEGATIVE_INFINITY;

  const drain = async () => {
    if (running || pending === null) return;
    const wait = Math.max(0, intervalMs - (now() - lastStartedAt));
    if (wait > 0) {
      if (timer === null) {
        timer = schedule(() => {
          timer = null;
          void drain();
        }, wait);
      }
      return;
    }
    const value = pending;
    pending = null;
    running = true;
    lastStartedAt = now();
    try {
      await operation(value);
    } catch (error) {
      onError(error);
    } finally {
      running = false;
      void drain();
    }
  };

  return value => {
    if (value === pending) return;
    pending = value;
    void drain();
  };
}
