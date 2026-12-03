import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTourMetrics,
  createTourOperationQueue,
  formatTourDistance,
  formatTourDuration,
  normalizePresencePayload,
  normalizeTravelerName
} from '../src/online-tour-domain.js';

test('traveler names trim controls and cap display length', () => {
  assert.equal(normalizeTravelerName('  Bông\u0000  Sen  ', 'Du khách'), 'Bông Sen');
  assert.equal(normalizeTravelerName('', 'Du khách ẩn danh'), 'Du khách ẩn danh');
  assert.equal(normalizeTravelerName('a'.repeat(50)).length, 36);
});

test('presence payloads reject incomplete positions and normalize mode', () => {
  assert.deepEqual(
    normalizePresencePayload({
      sessionId: 'session-1',
      name: '  Lan Sen  ',
      mode: 'boat',
      moving: true,
      x: '2',
      y: 3,
      z: 4,
      yaw: 1
    }),
    {
      sessionId: 'session-1',
      name: 'Lan Sen',
      mode: 'walk',
      moving: true,
      x: 2,
      y: 3,
      z: 4,
      yaw: 1
    }
  );
  assert.equal(normalizePresencePayload({ x: 1, y: 2, z: 3 }), null);
});

test('tour metrics count movement but ignore position teleports', () => {
  const metrics = createTourMetrics(1_000);
  metrics.reset({ x: 0, y: 1.65, z: 0 }, 1_000);
  assert.deepEqual(
    metrics.sample({ x: 3, y: 1.65, z: 4 }, 3_000),
    { seconds: 2, distanceMeters: 5 }
  );
  assert.deepEqual(
    metrics.sample({ x: 300, y: 1.65, z: 400 }, 4_000),
    { seconds: 3, distanceMeters: 5 }
  );
  assert.deepEqual(
    metrics.sample({ x: 303, y: 1.65, z: 404 }, 5_000),
    { seconds: 4, distanceMeters: 10 }
  );
});

test('tour metrics format compact Vietnamese values', () => {
  assert.equal(formatTourDistance(321), '321 m');
  assert.match(formatTourDistance(1250), /1,25 km/);
  assert.equal(formatTourDuration(75), '1 phút 15 giây');
});

test('tour operation queue makes concurrent leave requests idempotent', async () => {
  const run = createTourOperationQueue();
  let active = true;
  let persisted = 0;
  const leave = () => run(async () => {
    if (!active) return;
    await Promise.resolve();
    persisted += 1;
    active = false;
  });
  await Promise.all([leave(), leave(), leave()]);
  assert.equal(persisted, 1);
});
