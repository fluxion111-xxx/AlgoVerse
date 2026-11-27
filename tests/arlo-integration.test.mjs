import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getArloIntegration, isArloAvailable } from '../src/lib/arloIntegration.ts';

test('development uses native Arlo; production requires explicit cutover', () => {
  assert.equal(getArloIntegration({ NODE_ENV: 'development' }).chatUrl, 'http://localhost:3088/c/new?spec=arlo-deepseek-flash');
  assert.deepEqual(getArloIntegration({ NODE_ENV: 'production' }), { backend: 'legacy' });
  assert.deepEqual(getArloIntegration({ NODE_ENV: 'development', ALGOVERSE_ARLO_BACKEND: 'legacy' }), { backend: 'legacy' });
});

test('native production origin must be HTTPS and cannot smuggle credentials or destinations', () => {
  const base = { NODE_ENV: 'production', ALGOVERSE_ARLO_BACKEND: 'librechat' };
  for (const url of ['', 'http://localhost:3088', 'https://user:password@chat.example.test', 'https://chat.example.test/other', 'https://chat.example.test/?key=secret', 'https://chat.example.test/#other', 'javascript:alert(1)']) {
    assert.equal(getArloIntegration({ ...base, LIBRECHAT_PUBLIC_URL: url }).chatUrl, null, url);
  }
  assert.equal(getArloIntegration({ ...base, LIBRECHAT_PUBLIC_URL: 'https://arlo.example.test' }).origin, 'https://arlo.example.test');
});

test('HTTP is confined to local development, bad backend never silently falls back', () => {
  assert.equal(getArloIntegration({ NODE_ENV: 'development', LIBRECHAT_PUBLIC_URL: 'http://external.example.test' }).origin, null);
  assert.equal(getArloIntegration({ NODE_ENV: 'development', ALGOVERSE_ARLO_BACKEND: 'typo' }).chatUrl, null);
});

test('health failures do not launch the old inference implementation', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error('offline'); };
    assert.equal(await isArloAvailable('https://arlo.example.test'), false);
    globalThis.fetch = async (_url, init) => {
      assert.equal(init.redirect, 'error');
      assert.equal(init.cache, 'no-store');
      return new Response('ok');
    };
    assert.equal(await isArloAvailable('https://arlo.example.test'), true);
    assert.equal(await isArloAvailable(null), false);
  } finally { globalThis.fetch = original; }
});
