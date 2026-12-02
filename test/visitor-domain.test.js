import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatVisitCount,
  normalizeVisitSeries,
  normalizeVisitStats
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
