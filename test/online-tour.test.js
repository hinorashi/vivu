import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createClient } from '@supabase/supabase-js';

const source = readFileSync(new URL('../src/online-tour.js', import.meta.url), 'utf8');
const persistenceSource = source.slice(
  source.indexOf('  const persistingSessions'),
  source.indexOf('  async function flushPendingSessions(')
);

// Mirrors vivu.record_tour_session: an existing session_id returns false with 200
// instead of a 409, and never touches the saved row.
function persistenceHarness({ failure = null } = {}) {
  const rows = new Map();
  const pending = new Set();
  const warnings = [];
  const requests = [];
  const statuses = [];
  const client = createClient('https://tour.test', 'test-key', {
    db: { schema: 'vivu' },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (url, options) => {
        requests.push({ url, options });
        await new Promise(resolve => setTimeout(resolve, 5));
        const { session: row } = JSON.parse(options.body);
        const status = failure ? 401 : 200;
        statuses.push(status);
        if (failure) return Response.json(failure, { status });
        const inserted = new URL(url).pathname.endsWith('/rpc/record_tour_session')
          && !rows.has(row.session_id);
        if (inserted) rows.set(row.session_id, row);
        return Response.json(inserted, { status });
      }
    }
  });
  const persist = vm.runInNewContext(`${persistenceSource}\npersistRow`, {
    client,
    clearPendingSession: id => pending.delete(id),
    console: { warn: (...args) => warnings.push(args) },
    toast: { error: message => warnings.push(message) },
    supabaseErrorMessage: error => error.message
  });
  return { persist, rows, pending, warnings, requests, statuses };
}

test('replayed tour finalizations succeed without conflicts or changing totals', async () => {
  const { persist, rows, pending, warnings, requests, statuses } = persistenceHarness();
  const row = { session_id: 'session-1', duration_seconds: 30, distance_meters: 100 };
  pending.add(row.session_id);
  assert.equal(await persist(row, { warn: false }), true);
  pending.add(row.session_id);
  assert.equal(await persist({ ...row, distance_meters: 200 }, { warn: false }), true);
  assert.equal(rows.size, 1);
  assert.equal(rows.get(row.session_id).distance_meters, 100);
  assert.equal(pending.size, 0);
  assert.deepEqual(warnings, []);
  assert.deepEqual(statuses, [200, 200]);
  for (const { options } of requests) {
    assert.equal(options.method, 'POST');
    assert.equal(new Headers(options.headers).get('Content-Profile'), 'vivu');
  }
});

test('concurrent finalizations of one session share a single request', async () => {
  const { persist, rows, requests } = persistenceHarness();
  const row = { session_id: 'session-3' };
  assert.deepEqual(await Promise.all([
    persist(row, { warn: true }),
    persist(row, { warn: false })
  ]), [true, true]);
  assert.equal(requests.length, 1);
  assert.equal(rows.size, 1);
});

test('failed tour writes keep checkpoints and report the actual error', async () => {
  const failure = { code: '42501', message: 'permission denied for table tour_sessions' };
  const { persist, rows, pending, warnings } = persistenceHarness({ failure });
  const row = { session_id: 'session-2' };
  pending.add(row.session_id);
  assert.equal(await persist(row, { warn: false }), false);
  assert.equal(rows.size, 0);
  assert.ok(pending.has(row.session_id));
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0][1].code, '42501');
});
