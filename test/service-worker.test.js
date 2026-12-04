import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const workerSource = readFileSync(
  new URL('../public/sw.js', import.meta.url),
  'utf8'
);

function interceptAssetResponse(response) {
  const listeners = new Map();
  const cacheWrites = [];
  const cache = {
    async match() {
      return undefined;
    },
    async put(request, cachedResponse) {
      cacheWrites.push({ request, response: cachedResponse });
      if (cachedResponse.status === 206) {
        throw new TypeError('Partial response (status code 206) is unsupported');
      }
    }
  };
  const self = {
    location: { origin: 'https://example.test' },
    clients: { async claim() {} },
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    async skipWaiting() {}
  };

  vm.runInNewContext(workerSource, {
    URL,
    Set,
    self,
    fetch: async () => response,
    caches: {
      async open() {
        return cache;
      },
      async keys() {
        return [];
      }
    }
  });

  let responsePromise;
  listeners.get('fetch')({
    request: {
      method: 'GET',
      mode: 'cors',
      url: 'https://example.test/vivu/assets/song.mp3'
    },
    respondWith(promise) {
      responsePromise = promise;
    }
  });

  return { cacheWrites, responsePromise };
}

test('service worker returns partial audio responses without caching them', async () => {
  const response = {
    ok: true,
    status: 206,
    clone() {
      return this;
    }
  };
  const { cacheWrites, responsePromise } = interceptAssetResponse(response);

  assert.equal(await responsePromise, response);
  assert.equal(cacheWrites.length, 0);
});

test('service worker caches complete asset responses', async () => {
  const response = {
    ok: true,
    status: 200,
    clone() {
      return this;
    }
  };
  const { cacheWrites, responsePromise } = interceptAssetResponse(response);

  assert.equal(await responsePromise, response);
  assert.equal(cacheWrites.length, 1);
});
