// Synthetic native API regression, not browser automation or real model testing.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { app,chat,issuer,Jar,createClient,loginForm } from './protocol-client.mjs';
const accounts=JSON.parse(await readFile(new URL('../private/same-origin/accounts.json',import.meta.url),'utf8'));
const actorA=accounts.find(a=>a.email==='so-student-a@algoverse.invalid');
const actorB=accounts.find(a=>a.email==='so-student-b@algoverse.invalid');
if(!actorA||!actorB||actorA.username!=='so-student-a'||actorB.username!=='so-student-b')throw new Error('Fixed synthetic accounts required');
const hash=v=>createHash('sha256').update(String(v)).digest('hex');
const results=[],trace=[],sessions=[],ownedJars=new Set();let stage='start',lastMainSignIn=0;
const {request,navigate}=createClient(trace,()=>stage);
const check=(name,passed,detail={})=>{results.push({name,passed:Boolean(passed),...detail});console.log(JSON.stringify(results.at(-1)));if(!passed)throw new Error(name);};
const json=r=>{try{return JSON.parse(r.text);}catch{
  console.log(JSON.stringify({event:'unexpected_response_shape',stage,status:r.status,path:new URL(r.url).pathname,
    contentType:r.headers['content-type'],contentEncoding:r.headers['content-encoding']??null,
    bytes:Buffer.byteLength(r.text),html:/<!doctype|<html/i.test(r.text.slice(0,80)),sse:/^(event|data):/m.test(r.text.slice(0,100))}));
  throw new Error('Unexpected API response; body suppressed');}};
const rows=(r,name)=>{const v=json(r);return Array.isArray(v)?v:v[name]??v.data??[];};
const native=(jar,token,path,options={})=>request(jar,chat+path,{...options,headers:{Origin:chat,Authorization:`Bearer ${token}`,...options.headers}});
async function multipart(jar,token,path,data){const encoded=new Request('https://encoding.invalid',{method:'POST',body:data});return native(jar,token,path,{method:'POST',headers:{'Content-Type':encoded.headers.get('content-type')},body:Buffer.from(await encoded.arrayBuffer())});}
async function signIn(jar,actor){
  ownedJars.add(jar);
  const delay=11000-(Date.now()-lastMainSignIn);if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay));lastMainSignIn=Date.now();
  const attempt=randomUUID();let r=await request(jar,app+'/api/auth/sign-in/social',{method:'POST',headers:{Origin:app},body:{provider:'keycloak-p2a',callbackURL:`/auth/embedded-complete?attempt=${attempt}`,disableRedirect:true}});
  check(stage+'_signin_start',r.status===200,{status:r.status});
  const auth=new URL(json(r).url);
  check(stage+'_code_pkce_state_nonce',auth.origin===app&&auth.pathname.startsWith('/sso/')&&auth.searchParams.get('response_type')==='code'&&auth.searchParams.get('code_challenge_method')==='S256'&&auth.searchParams.has('state')&&auth.searchParams.has('nonce'));
  r=await navigate(jar,auth);const form=loginForm(r.text);check(stage+'_real_native_form',!!form);
  r=await navigate(jar,form.action,{method:'POST',headers:{Origin:app,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({...form.hidden,username:actor.username,password:actor.password}).toString()});
  check(stage+'_native_callback',new URL(r.url).pathname==='/auth/embedded-complete'&&new URL(r.url).searchParams.get('attempt')===attempt);
  r=await request(jar,app+'/api/identity');const identity=json(r);
  check(stage+'_main_identity',r.status===200&&identity.user?.email===actor.email&&identity.principal?.issuer===issuer);
  return identity;
}
async function chatLogin(jar,identity){
  let r=await request(jar,app+'/ai-tutor');check(stage+'_main_routes_to_isolated_chat',r.status===307&&new URL(r.headers.location,r.url).origin===chat);
  const entry=new URL(r.headers.location,r.url);
  check(stage+'_main_requires_native_oidc_handoff',entry.pathname==='/algoverse-shell/identity-entry.html'&&entry.searchParams.get('return_to')?.startsWith('/c/new?spec=arlo-'));
  r=await request(jar,entry);check(stage+'_handoff_page_is_scoped_and_uncached',r.status===200&&r.text.includes('/algoverse-shell/identity-entry.js')&&r.headers['cache-control']==='no-store'&&r.headers['content-security-policy']?.includes("frame-ancestors 'none'"));
  r=await request(jar,chat+'/algoverse-shell/identity-entry.js');check(stage+'_handoff_only_uses_native_redirect_contract',r.status===200&&r.text.includes('post_login_redirect_to')&&r.text.includes("location.replace('/oauth/openid')"));
  const start=trace.length;r=await navigate(jar,chat+'/oauth/openid');
  check(stage+'_no_second_password',!loginForm(r.text)&&trace.slice(start).some(t=>t.origin===chat&&t.path==='/oauth/openid/callback')&&new URL(r.url).pathname!=='/login');
  r=await request(jar,chat+'/api/auth/refresh',{method:'POST',headers:{Origin:chat},body:{}});const data=json(r);
  check(stage+'_native_refresh',r.status===200&&typeof data.token==='string',{status:r.status});
  const claims=JSON.parse(Buffer.from(data.token.split('.')[1],'base64url'));
  check(stage+'_issuer_subject_match',claims.iss===issuer&&claims.sub===identity.principal.subject);
  r=await native(jar,data.token,'/api/user');const profile=json(r);
  check(stage+'_ordinary_correct_user',r.status===200&&profile.email===identity.user.email&&profile.role==='USER');
  const out={token:data.token,claims,userId:profile.id??profile._id};sessions.push(out);return out;
}
async function logoutMain(jar){
  let r=await request(jar,app+'/api/identity/sign-out',{method:'POST',headers:{Origin:app},body:{}});const data=json(r);
  check(stage+'_main_native_logout',r.status===200&&typeof data.url==='string');
  const url=new URL(data.url);check(stage+'_logout_destination',url.origin===app&&url.pathname===new URL(issuer).pathname+'/protocol/openid-connect/logout');
  r=await navigate(jar,url);check(stage+'_provider_logout_completed',r.status===200&&new URL(r.url).origin===app);
}
const marker='P2A_SO_'+randomUUID(),keyName='p2a_so_dummy_'+randomUUID().replaceAll('-','');
const evidence={startedAt:new Date().toISOString(),marker,results,trace,syntheticActorsOnly:true,browserAutomation:false,manualAcceptance:false,realDataUsed:false,modelRequests:0,credentialsPrinted:false};
const browser=new Jar(),other=new Jar();
try{
  stage='guest';let r=await request(browser,app+'/api/identity');check('guest_is_not_authenticated',r.status===401);
  r=await request(browser,app+'/api/identity/guest',{method:'POST',headers:{Origin:app,Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body:'returnTo=%2F'});check('guest_entry_native',r.status===200);
  r=await request(browser,app+'/api/experiments/history',{method:'POST',headers:{Origin:app},body:{question:'GUEST_'+marker}});check('guest_temporary_record_created',r.status===201);
  const guestId=json(r).id;
  stage='A';const identityA=await signIn(browser,actorA),sessionA=await chatLogin(browser,identityA),frozenA=browser.clone();
  const sessionCookies=[...browser.cookies.values()].filter(c=>c.name.includes('algoverse')&&c.name.includes('session'));
  check('main_cookie_secure_httponly_host_only',sessionCookies.length>0&&sessionCookies.every(c=>c.secure&&c.httpOnly&&!c.domainAttribute));
  r=await request(browser,app+'/api/auth/get-session');check('session_response_hides_logout_secret',!r.text.includes('oidcLogoutToken'));
  r=await request(browser,app+'/api/experiments/history',{method:'POST',headers:{Origin:app},body:{question:marker}});check('A_main_record_created',r.status===201);const workflowId=json(r).id;
  r=await request(browser,app+'/api/experiments/history');check('A_owns_main_record_and_does_not_claim_guest',r.status===200&&r.text.includes(workflowId)&&!r.text.includes(guestId));
  const sourceId=randomUUID(),messageId=randomUUID(),now=new Date().toISOString();
  const fixture={conversationId:sourceId,title:marker,endpoint:'P2A-No-Inference',model:'p2a-disabled',branches:false,recursive:false,messages:[{messageId,conversationId:sourceId,parentMessageId:null,sender:'User',text:marker,isCreatedByUser:true,createdAt:now,updatedAt:now}]};
  const imported=new FormData();imported.append('file',new Blob([JSON.stringify(fixture)],{type:'application/json'}),'p2a-so-synthetic-history.json');
  r=await multipart(browser,sessionA.token,'/api/convos/import',imported);check('A_native_history_imported',r.status===201,{status:r.status});
  r=await native(browser,sessionA.token,'/api/convos');const saved=rows(r,'conversations').find(c=>c.title===marker),conversationId=saved?.conversationId;
  check('A_resolves_own_imported_conversation',r.status===200&&typeof conversationId==='string'&&conversationId!==sourceId);
  r=await native(browser,sessionA.token,`/api/messages/${conversationId}`);check('A_reads_own_messages',r.status===200&&r.text.includes(marker));
  const memoryKey='p_so_'+hash(marker).replace(/[0-9]/g,'');
  r=await native(browser,sessionA.token,'/api/memories',{method:'POST',body:{key:memoryKey,value:marker}});check('A_native_memory_saved',r.status===201,{status:r.status});
  const expiry=new Date(Date.now()+86400000).toISOString();
  r=await native(browser,sessionA.token,'/api/keys',{method:'PUT',body:{name:keyName,value:'SYNTHETIC_NOT_A_PROVIDER_KEY',expiresAt:expiry}});check('A_dummy_credential_saved',r.status===201);
  r=await native(browser,sessionA.token,'/api/keys?name='+keyName);check('A_dummy_credential_metadata_present',r.status===200&&json(r).expiresAt!=null&&!r.text.includes('SYNTHETIC_NOT_A_PROVIDER_KEY'));
  const file=new FormData();file.append('endpoint','P2A-No-Inference');file.append('endpointType','custom');file.append('file_id',randomUUID());file.append('message_file','true');file.append('tool_resource','context');
  file.append('file',new Blob([`# ${marker}\nprint(2 + 2)\n`],{type:'text/x-python'}),'p2a-so-'+marker+'.py');
  r=await multipart(browser,sessionA.token,'/api/files',file);check('A_native_attachment_upload',r.status===200,{status:r.status});
  r=await native(browser,sessionA.token,'/api/files');const fileId=rows(r,'files').find(f=>f.filename==='p2a-so-'+marker+'.py')?.file_id;
  check('A_attachment_list_owned',r.status===200&&typeof fileId==='string');
  evidence.fixtures={mainRecordId:workflowId,guestRecordId:guestId,conversationId,fileId,memoryKey,dummyKeyName:keyName};
  stage='A_other_session';await signIn(other,actorA);
  stage='A_main_logout';await logoutMain(browser);
  r=await request(frozenA,app+'/api/identity');check('A_old_main_cookie_rejected',r.status===401);
  r=await native(null,sessionA.token,'/api/user');check('A_old_bearer_rejected_before_expiry',r.status===401&&Date.now()<sessionA.claims.exp*1000);
  r=await request(frozenA,chat+'/api/auth/refresh',{method:'POST',headers:{Origin:chat},body:{}});check('A_old_refresh_rejected',r.status===401||r.status===403);
  r=await request(other,app+'/api/identity');check('other_session_of_same_user_survives',r.status===200);
  stage='B_same_jar';const identityB=await signIn(browser,actorB),sessionB=await chatLogin(browser,identityB);
  check('A_B_distinct_subjects_and_user_ids',identityA.principal.subject!==identityB.principal.subject&&identityA.user.id!==identityB.user.id&&sessionA.userId!==sessionB.userId);
  r=await request(browser,app+'/api/experiments/history');check('B_cannot_list_A_main_record',r.status===200&&!r.text.includes(workflowId));
  r=await request(browser,app+'/api/experiments/history',{method:'PUT',headers:{Origin:app},body:{id:workflowId,focus:'idea'}});check('B_cannot_write_A_main_record',r.status===404);
  r=await native(browser,sessionB.token,'/api/convos');check('B_cannot_list_A_conversation',r.status===200&&!r.text.includes(conversationId)&&!r.text.includes(marker));
  r=await native(browser,sessionB.token,`/api/messages/${conversationId}`);check('B_cannot_directly_read_A_messages',[403,404].includes(r.status));
  r=await native(browser,sessionB.token,'/api/memories');check('B_cannot_list_A_memory',r.status===200&&!r.text.includes(marker));
  r=await native(browser,sessionB.token,'/api/keys?name='+keyName);check('B_has_no_A_credential_metadata',r.status===200&&json(r).expiresAt===null);
  r=await native(browser,sessionB.token,'/api/files');check('B_cannot_list_A_attachment',r.status===200&&!r.text.includes(fileId));
  r=await native(browser,sessionB.token,`/api/files/${fileId}/preview`);check('B_cannot_directly_read_A_attachment',[403,404].includes(r.status));
  r=await native(browser,sessionA.token,'/api/user');check('B_cookies_cannot_revive_old_A_bearer',r.status===401);
  check('stale_A_response_does_not_delete_B_refresh_cookie',!(r.headers['set-cookie']??[]).some(c=>/^refreshToken=;/i.test(c)));
  r=await native(browser,sessionB.token,'/api/user');check('B_session_survives_stale_A_request',r.status===200);
  stage='B_chat_logout';const frozenB=browser.clone();r=await native(browser,sessionB.token,'/api/auth/logout',{method:'POST',body:{}});
  const redirect=json(r).redirect;check('chat_native_logout_redirect',r.status===200&&typeof redirect==='string');await navigate(browser,redirect);
  r=await request(frozenB,app+'/api/identity');check('chat_logout_revokes_main_old_cookie',r.status===401);
  r=await native(null,sessionB.token,'/api/user');check('chat_logout_revokes_old_bearer_before_expiry',r.status===401&&Date.now()<sessionB.claims.exp*1000);
  r=await request(frozenB,chat+'/api/auth/refresh',{method:'POST',headers:{Origin:chat},body:{}});check('chat_logout_revokes_old_refresh_cookie',r.status===401||r.status===403);
  stage='other_session_cleanup';await logoutMain(other);
  stage='A_relogin';const again=await signIn(browser,actorA),chatAgain=await chatLogin(browser,again);
  check('relogin_keeps_original_main_and_mongo_user_ids',again.user.id===identityA.user.id&&chatAgain.userId===sessionA.userId);
  r=await native(browser,chatAgain.token,`/api/messages/${conversationId}`);check('relogin_keeps_history',r.status===200&&r.text.includes(marker));
  r=await native(browser,chatAgain.token,'/api/memories');check('relogin_keeps_memory',r.status===200&&r.text.includes(marker));
  r=await native(browser,chatAgain.token,'/api/files');check('relogin_keeps_attachment',r.status===200&&r.text.includes(fileId));
  r=await native(browser,chatAgain.token,'/api/keys?name='+keyName);check('relogin_keeps_dummy_credential_metadata',r.status===200&&json(r).expiresAt!=null);
  stage='final_logout';await logoutMain(browser);
  r=await request(browser,app+'/api/experiments/history');check('logout_restores_guest_namespace_without_A_record',r.status===200&&r.text.includes(guestId)&&!r.text.includes(workflowId));
  evidence.identities=[{actor:'A',subjectHash:hash(identityA.principal.subject),mainUserHash:hash(identityA.user.id),chatUserHash:hash(sessionA.userId)},{actor:'B',subjectHash:hash(identityB.principal.subject),mainUserHash:hash(identityB.user.id),chatUserHash:hash(sessionB.userId)}];
}catch(error){evidence.failure={stage,check:results.findLast(r=>!r.passed)?.name??'request_or_parse_failure'};console.error(JSON.stringify(evidence.failure));process.exitCode=1;
}finally{
  // Native sign-out only, scoped to jars created by this test. Never delete data.
  stage='cleanup';const cleanup=[];
  for(const jar of ownedJars){try{const r=await request(jar,app+'/api/identity');if(r.status===200){await logoutMain(jar);cleanup.push({nativeLogout:true});}}catch{cleanup.push({nativeLogout:false});}}
  evidence.finishedAt=new Date().toISOString();evidence.cleanup=cleanup;evidence.passed=results.length>0&&results.every(r=>r.passed)&&!evidence.failure;
  await writeFile(new URL('../evidence/same-origin-dual-account-protocol.json',import.meta.url),JSON.stringify(evidence,null,2));
  console.log(JSON.stringify({passed:evidence.passed,checks:results.length,modelRequests:0,browserAutomation:false}));
}
