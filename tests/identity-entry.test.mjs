import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source=readFileSync(new URL('../.poc/identity/same-origin/identity-entry.js',import.meta.url),'utf8');
function run(target,blockedStorage=false){
  const stored=new Map(),redirects=[];
  const origin='https://chat-so.p2a.localhost:3444';
  runInNewContext(source,{URL,location:{origin,href:origin+'/algoverse-shell/identity-entry.html?return_to='+encodeURIComponent(target),replace:v=>redirects.push(v)},
    sessionStorage:{setItem:(k,v)=>{if(blockedStorage)throw new Error('blocked');stored.set(k,v);}}});
  return {stored,redirects};
}
test('entry only stores navigation references and initiates native OIDC',()=>{
  const target='/c/new?spec=arlo-deepseek-flash&av_topic=binary-search&av_run=11111111-1111-4111-8111-111111111111';
  const r=run(target);assert.equal(r.stored.get('post_login_redirect_to'),target);assert.equal(r.stored.size,1);assert.deepEqual(r.redirects,['/oauth/openid']);
});
test('untrusted redirects, scripts and credential-like parameters are rejected',()=>{
  for(const target of ['https://evil.invalid/','//evil.invalid/','/\t/evil.invalid/','/\\evil.invalid/','/c/new?token=secret','/login','/c/new#bad','/c/new?spec=<script>']){
    const r=run(target);assert.equal(r.stored.get('post_login_redirect_to'),'/c/new');assert.deepEqual(r.redirects,['/oauth/openid']);
  }
});
test('unavailable convenience storage never bypasses or blocks native authentication',()=>{
  const r=run('/c/new',true);assert.equal(r.stored.size,0);assert.deepEqual(r.redirects,['/oauth/openid']);
});
