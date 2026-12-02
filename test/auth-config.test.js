import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAuthProviders } from '../src/auth-config.js';

test('defaults to Google while Facebook remains unavailable', () => {
  assert.deepEqual(resolveAuthProviders(), ['google']);
});

test('enables and disables each OAuth provider independently', () => {
  assert.deepEqual(resolveAuthProviders({
    google: 'false',
    facebook: 'true'
  }), ['facebook']);
  assert.deepEqual(resolveAuthProviders({
    google: '0',
    facebook: '1'
  }), ['facebook']);
});

test('returns no providers when all auth entry points are disabled', () => {
  assert.deepEqual(resolveAuthProviders({
    google: 'false',
    facebook: 'false'
  }), []);
});

test('rejects misspelled provider flags', () => {
  assert.throws(
    () => resolveAuthProviders({ google: 'yes' }),
    /VITE_AUTH_GOOGLE_ENABLED chỉ nhận true\/false/
  );
});
