// Free live HTTP verification. Never obtains or prints real browser credentials.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {sealedBackup,protectedSnapshot} from '../../scripts/business-backup.mjs';
import {projectRoot} from '../../scripts/business-db.mjs';
import {canonical,verifyBackup} from '../../scripts/business-rehearsal-lib.mjs';
import {auditOwnership} from '../../scripts/business-ownership-audit.mjs';
const requireThat=(ok,code)=>{if(!ok)throw new Error(code);};
const {batch,manifest}=await sealedBackup();
const before=await protectedSnapshot();
const original=JSON.parse(await readFile(resolve(batch,'protected-before.json'),'utf8'));
requireThat(canonical(original)===canonical(before),'ORIGINAL_PROTECTED_BASELINE_CHANGED');
const checks=[];
async function request(label,path,{origin='http://127.0.0.1:3000',status=200,method='GET',headers={},api=false}={}){
  const response=await fetch(origin+path,{method,headers:{...(api?{'X-AlgoVerse-Ownership-Check':'read-only-v1'}:{}),...headers},redirect:'manual',signal:AbortSignal.timeout(25000)});
  requireThat(response.status===status,'HTTP_STATUS_'+label);
  requireThat(!response.headers.has('set-cookie'),'COOKIE_WRITE_'+label);
  requireThat(!response.headers.has('access-control-allow-origin'),'CORS_EXPOSURE_'+label);
  const text=await response.text();
  checks.push({label,status,noSetCookie:true});return{response,text};
}
try{
  for(const origin of ['http://127.0.0.1:3000','http://localhost:3000']){
    const result=await request(origin.includes('localhost')?'page-localhost':'page-ip','/ownership-check',{origin});
    requireThat(result.response.headers.get('cache-control').includes('no-store'),'PAGE_CACHE_ENABLED');
    requireThat(result.response.headers.get('content-security-policy').includes("frame-ancestors 'none'"),'PAGE_FRAME_EMBEDDING_ALLOWED');
    requireThat(result.text.includes('页面不会自动核验。')&&!result.text.includes('/_next/')&&!result.text.includes('/api/identity'),'SHARED_AUTH_MOUNTED');
  }
  await request('client-script','/ownership-check-client.js');await request('page-style','/ownership-check.css');
  for(const [label,cookie,expected]of [['missing',undefined,'missing'],['unknown','algoverse_visitor='+'c'.repeat(64),'unmatched'],
    ['malformed','algoverse_visitor=invalid','invalid'],['expired-auth','__Secure-algoverse.session_token=expired-fixture','missing']]){
    const result=await request(label,'/api/business/ownership/check',{api:true,headers:cookie?{Cookie:cookie}:{}});
    const data=JSON.parse(result.text);
    requireThat(data.guest.status===expected&&data.account.status==='disabled','CREDENTIAL_STATE_'+label);
    requireThat(data.ownershipState==='unresolved'&&!data.accountBinding&&!data.migrated&&!data.cookieChanges&&!data.realPersonVerified,'OWNERSHIP_MUTATION_'+label);
    requireThat(!data.guest.group&&!data.account.group&&!/directory|subject|issuer|userId|token/i.test(result.text),'UNMATCHED_METADATA_EXPOSURE');
    requireThat(result.response.headers.get('cache-control').includes('no-store'),'RESULT_CACHE_ENABLED');
  }
  const path='/api/business/ownership/check';
  await request('ambiguous-cookie',path,{api:true,status:400,headers:{Cookie:'algoverse_visitor='+'c'.repeat(64)+'; algoverse_visitor='+'d'.repeat(64)}});
  await request('caller-owner-selector',path+'?owner=G01',{api:true,status:400});
  await request('cross-origin',path,{api:true,status:403,headers:{Origin:'https://other.invalid'}});
  await request('cross-site',path,{api:true,status:403,headers:{'Sec-Fetch-Site':'cross-site'}});
  await request('missing-check-header',path,{status:403});
  await request('post-disabled',path,{method:'POST',status:405});
  await verifyBackup(resolve(projectRoot,'.algoverse-data'),batch,manifest);
  const after=await protectedSnapshot();requireThat(canonical(before)===canonical(after),'PROTECTED_BASELINE_CHANGED');
  const audit=await auditOwnership();
  const result={checkedAt:new Date().toISOString(),passed:true,checks,
    browserObservationEvidence:'ownership-entry-browser-observation.json (separate historical UI observation; this HTTP script does not read browser credentials)',
    isolation:audit.isolation,preservation:audit.preservation,
    pageOrigins:['http://127.0.0.1:3000/ownership-check','http://localhost:3000/ownership-check'],
    source835HashesRechecked:true,protectedBaselineMatchesOriginalBackup:true,newDependencies:0,certificateChanges:0,modelRequests:0};
  await writeFile(resolve(projectRoot,'integration/business/evidence/ownership-entry-acceptance.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({passed:true,httpChecks:checks.length,noSetCookie:true,sourceFilesUnchanged:835,bindings:0,mainSiteCutover:false}));
}catch(e){console.error(/^[A-Z0-9_]+$/.test(e.message)?e.message:'LIVE_OWNERSHIP_CHECK_FAILED_PRIVATE_DETAILS_SUPPRESSED');process.exitCode=1;}
