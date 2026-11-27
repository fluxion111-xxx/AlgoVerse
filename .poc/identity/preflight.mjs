// API-level preflight with certificate verification; never follows login URLs
// or calls a paid model. No cookies, state values or tokens enter evidence.
import https from 'node:https';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
const ca = await readFile(new URL('./private/tls/ca.crt', import.meta.url));
const findings = [];
function req(host, path, { method='GET', body }={}) {
  return new Promise((resolve,reject)=>{
    const payload=body?JSON.stringify(body):undefined;
    const request=https.request({hostname:'127.0.0.1',port:3443,servername:host,ca,path,method,headers:{Host:`${host}:3443`,Origin:`https://${host}:3443`,'User-Agent':'Mozilla/5.0 AlgoVerse-P2A-Preflight',...(body?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)}:{})}},response=>{
      const chunks=[];response.on('data',d=>chunks.push(d));response.on('end',()=>{const text=Buffer.concat(chunks).toString();let data;try{data=JSON.parse(text);}catch{data=text;}resolve({status:response.statusCode,headers:response.headers,data});});
    });request.setTimeout(10000,()=>request.destroy(new Error('timeout')));request.on('error',reject);if(payload)request.write(payload);request.end();
  });
}
function record(name, passed, detail={}) { findings.push({name,passed:!!passed,...detail}); }
for(const host of ['app.p2a.localhost','chat.p2a.localhost']) {
  try { const r=await req(host,'/health');record(`${host}_health_tls`,r.status===200,{status:r.status}); }catch(e){record(`${host}_health_tls`,false,{error:e.code??e.message});}
}
try {
  const r=await req('auth.p2a.localhost','/realms/algoverse-p2a/.well-known/openid-configuration');
  record('oidc_discovery',r.status===200&&r.data.issuer==='https://auth.p2a.localhost:3443/realms/algoverse-p2a',{status:r.status,issuer:r.data.issuer,pkceS256:r.data.code_challenge_methods_supported?.includes('S256')});
  const cfg=await req('chat.p2a.localhost','/api/config');
  record('native_oidc_enabled',cfg.status===200&&cfg.data.openidLoginEnabled===true,{openidLoginEnabled:cfg.data.openidLoginEnabled,emailLoginEnabled:cfg.data.emailLoginEnabled,registrationEnabled:cfg.data.registrationEnabled});
  const identity=await req('app.p2a.localhost','/api/identity');record('app_unauthenticated_denied',identity.status===401,{status:identity.status});
  const lc=await req('chat.p2a.localhost','/api/user');record('chat_unauthenticated_denied',lc.status===401,{status:lc.status});
  const register=await req('app.p2a.localhost','/api/auth/sign-up/email',{method:'POST',body:{email:'not-created@algoverse.invalid',password:'SyntheticNotUsed123!',name:'Not Created'}});
  record('no_second_password_registration',register.status>=400,{status:register.status});
  const inference=await req('chat.p2a.localhost','/api/agents/chat/P2A-No-Inference',{method:'POST',body:{}});record('inference_hard_blocked',inference.status===403,{status:inference.status});
  const start=await req('app.p2a.localhost','/api/auth/sign-in/social',{method:'POST',body:{provider:'keycloak-p2a',callbackURL:'/'}});
  const avUrl=typeof start.data?.url==='string'?new URL(start.data.url):null;
  record('app_code_pkce_start',start.status===200&&avUrl?.searchParams.get('code_challenge_method')==='S256',{status:start.status,authorizationHost:avUrl?.host,clientId:avUrl?.searchParams.get('client_id'),responseType:avUrl?.searchParams.get('response_type'),statePresent:!!avUrl?.searchParams.get('state'),noncePresent:!!avUrl?.searchParams.get('nonce')});
  const chat=await req('chat.p2a.localhost','/oauth/openid');
  const chatUrl=chat.headers.location?new URL(chat.headers.location):null;
  record('chat_code_pkce_start',chat.status===302&&chatUrl?.searchParams.get('code_challenge_method')==='S256',{status:chat.status,authorizationHost:chatUrl?.host,clientId:chatUrl?.searchParams.get('client_id'),responseType:chatUrl?.searchParams.get('response_type'),statePresent:!!chatUrl?.searchParams.get('state'),noncePresent:!!chatUrl?.searchParams.get('nonce')});
} catch(e) { record('preflight_completed',false,{error:e.code??e.message}); }
await mkdir(new URL('./evidence/',import.meta.url),{recursive:true});
await writeFile(new URL('./evidence/preflight.json',import.meta.url),JSON.stringify({testedAt:new Date().toISOString(),modelRequests:0,findings},null,2));
console.log(JSON.stringify({passed:findings.filter(r=>r.passed).length,failed:findings.filter(r=>!r.passed)}));
if(findings.some(r=>!r.passed))process.exitCode=1;
