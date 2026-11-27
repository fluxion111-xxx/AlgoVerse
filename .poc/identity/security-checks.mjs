// Negative authentication API checks against the isolated synthetic stack only.
import https from 'node:https';
import { readFile, writeFile } from 'node:fs/promises';
const ca=await readFile(new URL('./private/tls/ca.crt',import.meta.url));
const generatedEnv=await readFile(new URL('./private/app.env',import.meta.url),'utf8');
const setting=name=>generatedEnv.split('\n').find(s=>s.startsWith(name+'='))?.slice(name.length+1).trim();
const checks=[];
function request(host,path,{method='GET',body,headers={}}={}) {
  return new Promise((resolve,reject)=>{
    const r=https.request({hostname:'127.0.0.1',port:3443,servername:host,ca,path,method,headers:{Host:host+':3443',Origin:'https://'+host+':3443','User-Agent':'Mozilla/5.0 P2A-SecurityCheck',...(body?{'Content-Type':'application/x-www-form-urlencoded','Content-Length':Buffer.byteLength(body)}:{}),...headers}},res=>{const out=[];res.on('data',d=>out.push(d));res.on('end',()=>{let data;try{data=JSON.parse(Buffer.concat(out).toString());}catch{}resolve({status:res.statusCode,data,location:res.headers.location,cookieNames:(res.headers['set-cookie']??[]).map(c=>c.split('=')[0])});});});r.setTimeout(10000,()=>r.destroy(new Error('timeout')));r.on('error',reject);if(body)r.write(body);r.end();
  });
}
const record=(name,pass,detail={})=>checks.push({name,passed:!!pass,...detail});
const app='app.p2a.localhost',chat='chat.p2a.localhost';
const fake=await request(app,'/api/identity',{headers:{Cookie:'__Secure-p2a-algoverse.session_token=synthetic-invalid-session'}});
record('forged_app_cookie_denied',fake.status===401,{status:fake.status});
const bearer=await request(chat,'/api/user',{headers:{Authorization:'Bearer invalid.synthetic.signature'}});
record('forged_chat_bearer_denied',bearer.status===401,{status:bearer.status});
for(const [host,callback] of [[app,'/api/auth/callback/keycloak-p2a'],[chat,'/oauth/openid/callback']]) {
  const response=await request(host,callback+'?code=synthetic-not-a-code&state=synthetic-invalid-state');
  const destination=response.location?new URL(response.location,'https://'+host+':3443').pathname:null;
  record(`${host}_invalid_oauth_state_denied`,(response.status>=400||!!destination?.includes('error')||destination==='/login')&&!response.cookieNames.some(n=>n.includes('session_token')||n==='refreshToken'),{status:response.status,redirectPath:destination});
}
const form=new URLSearchParams({grant_type:'password',client_id:'algoverse-p2a',client_secret:setting('P2A_OIDC_CLIENT_SECRET'),username:'synthetic-not-used',password:'synthetic-not-used'}).toString();
const grant=await request('auth.p2a.localhost','/realms/algoverse-p2a/protocol/openid-connect/token',{method:'POST',body:form});
record('password_grant_disabled',grant.status===400&&grant.data?.error==='unauthorized_client',{status:grant.status,errorCode:grant.data?.error});
const av=await request(app,'/api/identity');record('negative_tests_created_no_app_session',av.status===401);
const lc=await request(chat,'/api/user');record('negative_tests_created_no_chat_session',lc.status===401);
await writeFile(new URL('./evidence/security-checks.json',import.meta.url),JSON.stringify({testedAt:new Date().toISOString(),modelRequests:0,checks},null,2));
console.log(JSON.stringify({passed:checks.filter(c=>c.passed).length,failed:checks.filter(c=>!c.passed)}));
if(checks.some(c=>!c.passed))process.exitCode=1;
