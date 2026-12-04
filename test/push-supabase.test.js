import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSessionPoolerUrl } from '../scripts/push-supabase.mjs';

test('builds an IPv4 session pooler URL and encodes the database password', () => {
  const url = buildSessionPoolerUrl({
    projectRef: 'abcdefghijklmnopqrst',
    poolerHost: 'aws-0-ap-northeast-1.pooler.supabase.com',
    password: 'mật khẩu p@ss:#?'
  });

  const parsed = new URL(url);
  assert.equal(parsed.hostname, 'aws-0-ap-northeast-1.pooler.supabase.com');
  assert.equal(parsed.port, '5432');
  assert.equal(parsed.username, 'postgres.abcdefghijklmnopqrst');
  assert.equal(decodeURIComponent(parsed.password), 'mật khẩu p@ss:#?');
  assert.equal(parsed.searchParams.get('sslmode'), 'require');
  assert.doesNotMatch(url, /mật khẩu p@ss/);
});

test('rejects an untrusted pooler host before spawning the CLI', () => {
  assert.throws(
    () =>
      buildSessionPoolerUrl({
        projectRef: 'abcdefghijklmnopqrst',
        poolerHost: 'db.abcdefghijklmnopqrst.supabase.co:5432',
        password: 'secret'
      }),
    /hostname pooler\.supabase\.com/
  );
});
