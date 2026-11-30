import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arloChatLink, arloIdentityLink, getArloIntegration, isArloAvailable } from '../src/lib/arloIntegration.ts';

test('only native Arlo is served when a chat origin is configured', () => {
  assert.equal(getArloIntegration({ NODE_ENV: 'development' }).chatUrl, 'http://localhost:3088/c/new?spec=arlo-deepseek-flash');
  assert.deepEqual(getArloIntegration({ NODE_ENV: 'production' }), { backend: 'librechat', origin: null, chatUrl: null });
  assert.deepEqual(getArloIntegration({ NODE_ENV: 'development', ALGOVERSE_ARLO_BACKEND: 'legacy' }), { backend: 'librechat', origin: null, chatUrl: null });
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

test('native entry carries only validated reference IDs, never a legacy chat or untrusted destination', () => {
  const base='http://localhost:3088/c/new?spec=arlo-deepseek-flash';
  const url=new URL(arloChatLink(base,{topic:'binary-search',runId:'11111111-1111-4111-8111-111111111111',agentId:'old',returnTo:'https://external.example.test'}));
  assert.equal(url.origin,'http://localhost:3088');
  assert.equal(url.searchParams.get('av_topic'),'binary-search');
  assert.equal(url.searchParams.get('av_run'),'11111111-1111-4111-8111-111111111111');
  assert.equal(url.searchParams.size,3);
  assert.equal(arloChatLink(base,{topic:'<script>',runId:['11111111-1111-4111-8111-111111111111']}),base);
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

test('OIDC entry keeps the native destination and validated learning references', () => {
  const target=arloChatLink('https://chat-so.p2a.localhost:3444/c/new?spec=arlo-deepseek-flash',{topic:'binary-search',runId:'11111111-1111-4111-8111-111111111111'});
  const entry=new URL(arloIdentityLink(target));
  assert.equal(entry.origin,'https://chat-so.p2a.localhost:3444');
  assert.equal(entry.pathname,'/algoverse-shell/identity-entry.html');
  assert.equal(entry.searchParams.get('return_to'),new URL(target).pathname+new URL(target).search);
  assert.equal(entry.searchParams.size,1);
});
