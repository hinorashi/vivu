import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAdminContactEmails, resolveAdminAccess } from '../src/admin-access.js';

const clientReturning = result => ({
  from(table) {
    assert.equal(table, 'admins');
    return {
      select(columns) {
        assert.equal(columns, 'user_id');
        return {
          eq(column, value) {
            assert.equal(column, 'user_id');
            assert.equal(value, 'admin-1');
            return { maybeSingle: async () => result };
          }
        };
      }
    };
  }
});

test('requires an authenticated session before checking admin access', async () => {
  const access = await resolveAdminAccess({
    from() {
      assert.fail('admin rows must not be queried without a session');
    }
  }, null);

  assert.deepEqual(access, { status: 'signed-out' });
});

test('grants graph access only to a user in the admin allowlist', async () => {
  const session = { user: { id: 'admin-1' } };

  assert.deepEqual(
    await resolveAdminAccess(clientReturning({ data: { user_id: 'admin-1' }, error: null }), session),
    { status: 'granted' }
  );
  assert.deepEqual(
    await resolveAdminAccess(clientReturning({ data: null, error: null }), session),
    { status: 'denied' }
  );
});

test('surfaces admin allowlist lookup failures', async () => {
  const error = new Error('database unavailable');
  const access = await resolveAdminAccess(
    clientReturning({ data: null, error }),
    { user: { id: 'admin-1' } }
  );

  assert.deepEqual(access, { status: 'error', error });
});

test('loads unique admin contact emails and rejects lookup failures', async () => {
  assert.deepEqual(await loadAdminContactEmails({
    rpc(name) {
      assert.equal(name, 'admin_contact_emails');
      return Promise.resolve({
        data: [
          { email: ' admin@example.com ' },
          { email: null },
          { email: 'admin@example.com' }
        ],
        error: null
      });
    }
  }), ['admin@example.com']);

  const error = new Error('contact lookup unavailable');
  await assert.rejects(
    loadAdminContactEmails({
      rpc: async () => ({ data: null, error })
    }),
    error
  );
});
