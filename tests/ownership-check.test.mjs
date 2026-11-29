import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {serializeSignedCookie} from 'better-call';

registerHooks({resolve(specifier,context,next){
  if(specifier==='server-only')return{shortCircuit:true,url:'data:text/javascript,export {}'};
  if(specifier.startsWith('@/'))return next(new URL(`../src/${specifier.slice(2)}.ts`,import.meta.url).href,context);
  if(specifier.startsWith('./')&&!/\.[cm]?[jt]s$/.test(specifier)&&context.parentURL?.includes('/src/'))return next(new URL(specifier+'.ts',context.parentURL).href,context);
  return next(specifier,context);
}});
const check=await import('../src/lib/server/ownershipCheck.ts');
const session=await import('../src/lib/server/ownershipSession.ts');
const api=await import('../src/app/api/business/ownership/check/route.ts');
const page=await import('../src/app/ownership-check/route.ts');
const hash=value=>createHash('sha256').update(value).digest('hex');
const guest='a'.repeat(64),secure='v1.'+'b'.repeat(64),principal={issuer:'https://fixture.invalid/realm',subject:'fixture-subject'};
const groups=[{id:'G01',files:757,directory:hash(guest)},{id:'G02',files:6,directory:hash(secure)},
  {id:'G03',files:3,directory:hash('oidc.v1.'+hash(JSON.stringify([principal.issuer,principal.subject])))}];
const disabled={status:'disabled'};
const headers=cookie=>new Headers(cookie?{cookie}:{});
const request=(path='/api/business/ownership/check',extra={},method='GET')=>new Request('http://127.0.0.1:3000'+path,
  {method,headers:{host:'127.0.0.1:3000','x-algoverse-ownership-check':'read-only-v1',...extra}});

test('only a held existing credential exposes its matched group and backup count',()=>{
  const output=check.checkExistingOwnership(headers('algoverse_visitor='+guest),groups,disabled,false);
  assert.deepEqual(output.guest,{status:'matched',group:{id:'G01',files:757}});
  assert.equal(output.ownershipState,'unresolved');assert.equal(output.realPersonVerified,false);
  assert.equal(output.accountBinding,false);assert.equal(output.migrated,false);assert.equal(output.cookieChanges,false);
  const json=JSON.stringify(output);for(const value of [guest,groups[0].directory,'G02','G03',principal.issuer])assert.ok(!json.includes(value));
});
test('missing, unknown and malformed visitors never enumerate other groups',()=>{
  for(const [cookie,status]of [[undefined,'missing'],['algoverse_visitor='+'c'.repeat(64),'unmatched'],['algoverse_visitor=../G01','invalid']]){
    const result=check.checkExistingOwnership(headers(cookie),groups,disabled,false);
    assert.deepEqual(result.guest,{status});assert.ok(!JSON.stringify(result).includes('G01'));
  }
  for(const cookie of ['algoverse_visitor='+guest+'; algoverse_visitor='+guest,'algoverse_visitor=%ZZ'])
    assert.throws(()=>check.checkExistingOwnership(headers(cookie),groups,disabled,false),check.InvalidOwnershipCookie);
});
test('secure visitor precedence and v1 prefix exactly follow the original file store',()=>{
  const cookie=`__Host-algoverse_visitor=${secure}; algoverse_visitor=${guest}`;
  assert.equal(check.checkExistingOwnership(headers(cookie),groups,disabled,true).guest.group.id,'G02');
  assert.equal(check.checkExistingOwnership(headers(cookie),groups,disabled,false).guest.group.id,'G01');
  assert.equal(check.checkExistingOwnership(headers('__Host-algoverse_visitor=invalid; algoverse_visitor='+guest),groups,disabled,true).guest.status,'invalid');
  assert.equal(check.checkExistingOwnership(headers('algoverse_visitor='+secure),groups,disabled,false).guest.status,'invalid');
});
test('account proof keeps issuer boundaries and never binds a held guest to an account',()=>{
  const result=check.checkExistingOwnership(headers('algoverse_visitor='+guest),groups,{status:'valid',principal},false);
  assert.equal(result.account.group.id,'G03');assert.equal(result.guest.group.id,'G01');assert.equal(result.activeIdentity,'account');
  assert.equal(result.accountBinding,false);assert.equal(result.realPersonVerified,false);
  assert.equal(check.checkExistingOwnership(headers(),groups,{status:'valid',principal:{...principal,issuer:principal.issuer+'/other'}},false).account.status,'unmatched');
});
test('session signatures are compatible with the installed Better Auth cookie stack',async()=>{
  const secret='fixture-secret-only',token='fixture-session-token';
  const cookie=await serializeSignedCookie('__Secure-algoverse.session_token',token,secret);
  const value=check.existingCookie(headers(cookie.split(';')[0]),'__Secure-algoverse.session_token');
  assert.equal(await session.verifiedSessionToken(value,secret),token);
  for(const invalid of [value+'x',value.replace(token,'different-token'),token+'.'+'界'.repeat(43)+'=',token+'.'+'A'.repeat(43)+'='])
    assert.equal(await session.verifiedSessionToken(invalid,secret),null);
});
test('valid, expired, revoked and ambiguous account checks use only a READ ONLY transaction',async()=>{
  for(const rows of [[{subject:principal.subject}],[],[{subject:'one'},{subject:'two'}]]){
    const calls=[];const client={query:async(sql,params)=>{calls.push({sql,params});return{rows:sql.startsWith('select ')?rows:[]};}};
    const proof=await session.queryOwnershipSession(client,'fixture-session-token',principal.issuer);
    assert.deepEqual(proof,rows.length===1?principal:null);
    assert.equal(calls[0].sql,'BEGIN READ ONLY');assert.equal(calls.at(-1).sql,'ROLLBACK');assert.equal(calls.length,3);
    assert.ok(calls[1].sql.includes('s."expiresAt">now()'));assert.ok(calls[1].sql.includes('s."identityIssuer"=$2'));
    assert.ok(!/\b(insert|update|delete|commit)\b/i.test(calls[1].sql));
  }
  const calls=[];
  await assert.rejects(session.queryOwnershipSession({query:async sql=>{calls.push(sql);if(sql.startsWith('select '))throw Error('fixture failure');return{rows:[]};}},'fixture-token',principal.issuer));
  assert.equal(calls.at(-1),'ROLLBACK');
});
test('sealed metadata defines precisely the approved 835 files and 11 stable group IDs',async()=>{
  const loaded=await check.approvedOwnershipGroups();assert.equal(loaded.length,11);assert.equal(loaded.reduce((n,g)=>n+g.files,0),835);
  assert.equal(loaded[0].id,'G01');assert.equal(loaded[0].files,757);
  assert.throws(()=>check.groupsFromManifest({backupVerified:true,manifestSha256:check.ownershipManifestSha,files:[]}));
});
test('API succeeds without credentials, sets no cookies, and exposes no source identifiers',async()=>{
  const prior=process.env.ALGOVERSE_IDENTITY_ENABLED;process.env.ALGOVERSE_IDENTITY_ENABLED='false';
  try{
    for(const cookie of [undefined,'algoverse_visitor='+'c'.repeat(64),'__Secure-algoverse.session_token=expired-fixture']){
      const input=request(undefined,cookie?{cookie}:{}),before=input.headers.get('cookie');
      const response=await api.GET(input);assert.equal(response.status,200);assert.equal(response.headers.get('set-cookie'),null);
      assert.ok(response.headers.get('cache-control').includes('no-store'));assert.equal(response.headers.get('access-control-allow-origin'),null);
      const result=await response.json();assert.equal(result.account.status,'disabled');assert.equal(result.ownershipState,'unresolved');
      assert.equal(input.headers.get('cookie'),before);assert.ok(!JSON.stringify(result).includes('directory'));
    }
  }finally{if(prior===undefined)delete process.env.ALGOVERSE_IDENTITY_ENABLED;else process.env.ALGOVERSE_IDENTITY_ENABLED=prior;}
});
test('other ports, remote hosts, cross-site reads, query owner selectors and writes are rejected',async()=>{
  for(const input of [request(undefined,{'sec-fetch-site':'cross-site'}),request(undefined,{origin:'https://other.invalid'}),
    request(undefined,{'x-algoverse-ownership-check':''}),new Request('http://127.0.0.1:3500/api/business/ownership/check'),
    new Request('http://evil.invalid:3000/api/business/ownership/check')])assert.equal((await api.GET(input)).status,403);
  assert.equal((await api.GET(request('/api/business/ownership/check?owner=G01'))).status,400);
  assert.equal(api.POST().status,405);assert.equal(api.POST().headers.get('set-cookie'),null);
  assert.equal(check.ownershipRequestOrigin(request(undefined,{host:'[malformed'})),null);
});
test('standalone page bypasses shared auth and has no cookie or inline-script side effects',async()=>{
  const response=page.GET(request('/ownership-check'));assert.equal(response.status,200);assert.equal(response.headers.get('set-cookie'),null);
  assert.ok(response.headers.get('content-security-policy').includes("frame-ancestors 'none'"));
  const html=await response.text();assert.ok(html.includes('页面不会自动核验。'));
  for(const value of ['/api/identity','AuthEntryProvider','/_next','localStorage','sessionStorage','document.cookie','G01'])assert.ok(!html.includes(value));
  const config=await readFile(new URL('../next.config.ts',import.meta.url),'utf8');
  assert.ok(config.includes('./integration/business/.private/**/*'),'private backup metadata must not enter traced build artifacts');
});
test('client makes one explicit read-only fetch and does not access cookie or storage APIs',async()=>{
  class Element{constructor(){this.textContent='';this.disabled=false;this.hidden=false;this.children=[];this.events={};}addEventListener(k,fn){this.events[k]=fn;}setAttribute(){}append(...items){this.children.push(...items);}replaceChildren(){this.children=[];}}
  const elements=new Map();for(const id of ['check-button','check-result','result-title','result-detail','result-groups','result-time','check-address'])elements.set(id,new Element());
  const document={getElementById:id=>elements.get(id),createElement:()=>new Element()};Object.defineProperty(document,'cookie',{get(){assert.fail('cookie read');},set(){assert.fail('cookie write');}});
  const calls=[];const source=await readFile(new URL('../public/ownership-check-client.js',import.meta.url),'utf8');
  runInNewContext(source,{document,location:{origin:'http://127.0.0.1:3000'},AbortSignal,Date,Error,
    fetch:async(url,options)=>{calls.push({url,options});return{ok:true,json:async()=>({guest:{status:'matched',group:{id:'G01',files:757}},account:{status:'disabled'},checkedAt:new Date().toISOString()})};}});
  assert.equal(calls.length,0);await elements.get('check-button').events.click();assert.equal(calls.length,1);
  assert.equal(calls[0].options.method,'GET');assert.equal(calls[0].options.credentials,'same-origin');assert.equal(calls[0].options.cache,'no-store');
  assert.equal(elements.get('result-title').textContent,'找到凭证匹配。');assert.equal(elements.get('check-button').disabled,false);
});
