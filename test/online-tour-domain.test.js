import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseTourModelVariant,
  createTourMetrics,
  createLatestOperation,
  createTourOperationQueue,
  distanceBetweenPositions,
  formatTourAccountMetrics,
  formatTourDistance,
  formatTourDuration,
  formatTourPresenceCount,
  nearestTourParticipants,
  normalizePresencePayload,
  normalizeTravelerName,
  onlineRosterLimit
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
      locomotion: 'walk',
      x: 2,
      y: 3,
      z: 4,
      yaw: 1
    }
  );
  assert.equal(normalizePresencePayload({ x: 1, y: 2, z: 3 }), null);
  assert.equal(normalizePresencePayload({
    x:1,y:1,z:1,yaw:0,locomotion:'run-left'
  }).locomotion,'run-left');
  assert.equal(normalizePresencePayload({
    x:1,y:1,z:1,yaw:0,locomotion:'attack',moving:true
  }).locomotion,'walk');
});

test('tour model selection is stable per session and validates remote variants', () => {
  const variants = ['classic', 'sunbird', 'biplane'];
  assert.equal(
    chooseTourModelVariant('session-123:fly', variants),
    chooseTourModelVariant('session-123:fly', variants)
  );
  assert.ok(variants.includes(chooseTourModelVariant('random-roll-456:walk', variants)));
  assert.equal(chooseTourModelVariant('session-123:fly', variants, 'sunbird'), 'sunbird');
  assert.ok(variants.includes(chooseTourModelVariant('session-123:fly', variants, 'tampered')));
  assert.throws(() => chooseTourModelVariant('session-123:fly', []), /không được rỗng/);
  assert.equal(
    normalizePresencePayload({
      sessionId: 'session-2',
      mode: 'fly',
      actorVariant: 'sunbird',
      x: 0,
      y: 8,
      z: 0,
      yaw: 0
    }).actorVariant,
    'sunbird'
  );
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
  assert.equal(formatTourPresenceCount(0), '');
  assert.equal(formatTourPresenceCount(1), 'Hiện có 1 người đang vi vu.');
  assert.equal(formatTourPresenceCount(12), 'Hiện có 12 người đang vi vu.');
});

test('tour account metrics format all completed sessions', () => {
  assert.equal(
    formatTourAccountMetrics({
      total_sessions: '7',
      total_duration_seconds: '3725',
      total_distance_meters: '1250',
      walking_sessions: '4',
      flying_sessions: '3'
    }),
    '7 chuyến · 1 giờ 2 phút 5 giây · 1,25 km · Đi bộ 4 · Bay 3.'
  );
  assert.match(
    formatTourAccountMetrics({
      total_sessions: 0,
      total_duration_seconds: 0,
      total_distance_meters: 0,
      walking_sessions: 0,
      flying_sessions: 0
    }),
    /chưa có chuyến/
  );
  assert.throws(() => formatTourAccountMetrics({ total_sessions: -1 }), /không hợp lệ/);
});

test('traveler distances use the full 3D position', () => {
  assert.equal(
    distanceBetweenPositions(
      { x: 1, y: 2, z: 3 },
      { x: 4, y: 6, z: 15 }
    ),
    13
  );
  assert.throws(
    () => distanceBetweenPositions({ x: 1, y: 2, z: 3 }, { x: null, y: 0, z: 0 }),
    TypeError
  );
});

test('online roster limits nearby travelers while keeping self visible', () => {
  const participants = [
    { id: 'far', self: false, position: { x: 20, y: 0, z: 0 } },
    { id: 'self', self: true, position: { x: 0, y: 0, z: 0 } },
    { id: 'near', self: false, position: { x: 2, y: 0, z: 0 } },
    { id: 'middle', self: false, position: { x: 8, y: 0, z: 0 } }
  ];
  assert.deepEqual(
    nearestTourParticipants(participants, participants[1].position, 3).map(item => item.id),
    ['self', 'near', 'middle']
  );
  assert.equal(onlineRosterLimit(), 10);
  assert.equal(onlineRosterLimit('5'), 5);
  assert.throws(() => onlineRosterLimit('2.5'), /số nguyên/);
  assert.throws(() => onlineRosterLimit('0'), /số nguyên/);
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

test('latest operation throttle drops intermediate mode spam', async () => {
  const timers = [];
  let clock = 1000;
  const applied = [];
  let finish;
  const blocked = new Promise(resolve => { finish = resolve; });
  const request = createLatestOperation(async value => {
    applied.push(value);
    await blocked;
  }, {
    intervalMs: 500,
    now: () => clock,
    schedule: (callback, delay) => {
      timers.push({ callback, at: clock + delay });
      return timers.length;
    }
  });
  for (let index = 0; index < 20; index += 1) {
    request(index % 2 ? 'walk' : 'fly');
    await Promise.resolve();
  }
  assert.deepEqual(applied, ['fly']);
  request('walk');
  finish();
  await Promise.resolve();
  await Promise.resolve();
  clock += 500;
  while (timers.length) timers.shift().callback();
  await Promise.resolve();
  assert.deepEqual(applied, ['fly', 'walk']);
});
