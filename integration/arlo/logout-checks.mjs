// Native local logout acceptance: synthetic accounts only, no model requests.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const origin='http://localhost:3088';
const accounts=JSON.parse(await readFile(new URL('../../.poc/librechat/runtime/private/accounts.json',import.meta.url)));
const checks=[];
function check(name,passed,detail={}){checks.push({name,passed:!!passed,...detail});assert.ok(passed,name);}
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function request(path,{method='GET',body,session,cookie}={}){
  const response=await fetch(origin+path,{method,headers:{Origin:origin,'User-Agent':'Mozilla/5.0 AlgoVerse-Logout-Acceptance',...(body?{'Content-Type':'application/json'}:{}),...(session?.token?{Authorization:`Bearer ${session.token}`}:{}) ,...((cookie??session?.cookie)?{Cookie:cookie??session.cookie}:{})},body:body?JSON.stringify(body):undefined,redirect:'manual'});
  const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}
  return{status:response.status,data,cookies:response.headers.getSetCookie()};
}
async function login(){const r=await request('/api/auth/login',{method:'POST',body:{email:accounts[0].email,password:accounts[0].password}});assert.equal(r.status,200);assert.ok(r.data.token);return{token:r.data.token,userId:r.data.user.id??r.data.user._id,cookie:r.cookies.map(c=>c.split(';')[0]).join('; ')};}
try {
  const a=await login(),b=await login();
  check('two_independent_native_sessions',typeof a.userId==='string'&&a.userId.length>0&&a.userId===b.userId&&a.cookie!==b.cookie);
  const userBefore=await request('/api/user',{session:b});
  const historyBefore=await request('/api/convos',{session:b});
  const filesBefore=await request('/api/files',{session:b});
  const memoriesBefore=await request('/api/memories',{session:b});
  check('synthetic_data_readable_before_logout',[userBefore,historyBefore,filesBefore,memoriesBefore].every(r=>r.status===200));
  const logout=await request('/api/auth/logout',{method:'POST',session:a});
  check('native_logout_succeeds',logout.status===200,{status:logout.status});
  const cleared=['refreshToken','openid_access_token','openid_id_token','openid_user_id','token_provider'];
  check('session_cookies_expired',cleared.every(name=>logout.cookies.some(c=>c.startsWith(name+'=;')&&/Expires=Thu, 01 Jan 1970/i.test(c))));
  const refreshA=await request('/api/auth/refresh',{method:'POST',cookie:a.cookie});
  check('logged_out_refresh_cannot_issue_token',!refreshA.data?.token,{status:refreshA.status});
  const noCredential=await request('/api/user');
  check('without_credentials_returns_unauthenticated',noCredential.status===401,{status:noCredential.status});
  const refreshB=await request('/api/auth/refresh',{method:'POST',cookie:b.cookie});
  check('other_session_can_still_refresh',refreshB.status===200&&!!refreshB.data?.token);
  const userAfter=await request('/api/user',{session:b});
  check('account_preserved',userAfter.status===200&&(userAfter.data.id??userAfter.data._id)===(userBefore.data.id??userBefore.data._id));
  for(const [label,path,before] of [['history','/api/convos',historyBefore],['files','/api/files',filesBefore],['memories','/api/memories',memoriesBefore]]){
    const after=await request(path,{session:b});check(`${label}_unchanged`,after.status===200&&digest(after.data)===digest(before.data));
  }
  const relogin=await login();check('same_account_can_login_again',relogin.userId===a.userId);
  // Cleanup only sessions created by this test. No account or data deletion.
  await request('/api/auth/logout',{method:'POST',session:relogin});
  const bCookie=refreshB.cookies.map(c=>c.split(';')[0]).join('; ')||b.cookie;
  await request('/api/auth/logout',{method:'POST',session:{...b,cookie:bCookie,token:refreshB.data.token}});
  const provenance=JSON.parse(await readFile(new URL('./shell/locale-provenance.json',import.meta.url)));
  const locale=await request(`/assets/${provenance.localeAsset}`);
  check('native_locale_uses_logout_wording',locale.status===200&&locale.data.includes('`退出登录`')&&!locale.data.includes('`注销`'));
  const entry=await request(`/assets/${provenance.entryAsset}`);
  const html=await request('/login');
  check('native_locale_cache_invalidated_by_versioned_urls',entry.status===200&&entry.data.includes(provenance.localeAsset)&&html.data.includes(provenance.entryAsset)&&!entry.data.includes(provenance.asset));
} catch(error){checks.push({name:'completed',passed:false,error:error.message});process.exitCode=1;}
await writeFile(new URL('./evidence/logout-checks.json',import.meta.url),JSON.stringify({testedAt:new Date().toISOString(),modelRequests:0,accountDeletionRequests:0,checks},null,2)+'\n');
console.log(JSON.stringify({passed:checks.filter(c=>c.passed).length,failed:checks.filter(c=>!c.passed),modelRequests:0}));
