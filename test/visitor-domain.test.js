import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatVisitCount,
  normalizeTourSeries,
  normalizeTourStats,
  normalizeVisitSeries,
  normalizeVisitStats,
  visitCounterAutoCloseDelay
} from '../src/visitor-domain.js';

test('visit counters preserve bigint totals and normalize RPC rows', () => {
  assert.deepEqual(normalizeVisitStats([{
    today_visits: '17',
    total_visits: '9007199254740993',
    unique_visitors: '42'
  }]), {
    todayVisits: 17n,
    totalVisits: 9007199254740993n,
    uniqueVisitors: 42n
  });

  test('tour stats normalize postgres bigint and numeric RPC values', () => {
    assert.deepEqual(normalizeTourStats([{
      total_sessions: '9007199254740993',
      total_distance_meters: '1234.5',
      average_duration_seconds: '45.2',
      average_distance_meters: '321.4',
      walking_sessions: '8',
      flying_sessions: '5',
      anonymous_sessions: '7'
    }]), {
      totalSessions: 9007199254740993n,
      totalDistanceMeters: 1234.5,
      averageDurationSeconds: 45.2,
      averageDistanceMeters: 321.4,
      walkingSessions: 8n,
      flyingSessions: 5n,
      anonymousSessions: 7n
    });
    assert.deepEqual(normalizeTourSeries([
      { day: '2026-12-03', sessions: 2, distance_meters: '500.25' }
    ]), [{ day: '2026-12-03', sessions: 2n, distanceMeters: 500.25 }]);
  });
  assert.match(formatVisitCount(12840n), /12[.\s]840/);
});

test('visit series sorts days and rejects negative counts', () => {
  assert.deepEqual(normalizeVisitSeries([
    { day: '2026-12-03', visits: 5 },
    { day: '2026-12-02', visits: '3' }
  ]), [
    { day: '2026-12-02', visits: 3n },
    { day: '2026-12-03', visits: 5n }
  ]);
  assert.throws(
    () => normalizeVisitStats({ today_visits: -1, total_visits: 0, unique_visitors: 0 }),
    /không thể âm/
  );
});

test('visit counter auto-close delay validates configurable seconds', () => {
  assert.equal(visitCounterAutoCloseDelay(), 3000);
  assert.equal(visitCounterAutoCloseDelay('1.5'), 1500);
  assert.throws(() => visitCounterAutoCloseDelay('0'), /lớn hơn 0/);
  assert.throws(() => visitCounterAutoCloseDelay('sớm'), /lớn hơn 0/);
});
