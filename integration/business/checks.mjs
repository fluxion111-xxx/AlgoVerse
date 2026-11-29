// Real HTTP requests, synthetic data only. Never calls model endpoints.
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
const origin='http://127.0.0.1:3500',results=[];
const cookies=new Map(),other=new Map();let stage='start';
const check=(name,passed)=>{results.push({name,passed:Boolean(passed)});if(!passed)throw new Error(name);};
async function api(jar,path,body,headers={}){
  const r=await fetch(origin+path,{redirect:'manual',signal:AbortSignal.timeout(45000),method:body?'POST':'GET',
    headers:{...(jar.size?{Cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')}:{}),...(body?{Origin:origin,'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined});
  for(const c of r.headers.getSetCookie()){
    const pair=c.split(';')[0],index=pair.indexOf('=');jar.set(pair.slice(0,index),pair.slice(index+1));
  }
  const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=null;}
  return{status:r.status,data,headers:r.headers};
}
const evidence={startedAt:new Date().toISOString(),syntheticOnly:true,legacyDataCopied:false,modelRequests:0,results};
try{
  stage='reading';let r=await api(cookies,'/api/business/progress');check('new_guest_has_no_other_progress',r.status===200&&r.data.readTopics.length===0);
  r=await api(cookies,'/api/business/learning',{topicId:'binary-search',read:true});check('reading_saved',r.status===200);
  const set=r.headers.getSetCookie();check('separate_httponly_business_cookie',set.some(c=>c.startsWith('algoverse_business_visitor=')&&c.includes('HttpOnly'))&&!cookies.has('algoverse_visitor'));
  r=await api(cookies,'/api/business/progress');check('reading_loaded',r.data.readTopics.includes('binary-search'));
  r=await api(other,'/api/business/progress');check('another_guest_cannot_read_progress',r.data.readTopics.length===0);
  stage='practice';r=await api(cookies,'/api/business/practice',{topicId:'binary-search',exerciseId:'direction',selection:'0',correct:true});
  check('server_grades_instead_of_trusting_client_correctness',r.status===200&&r.data.correct===false);
  r=await api(cookies,'/api/business/progress');check('wrong_answer_details_retained',r.data.practice['binary-search'].direction===false&&r.data.practiceDetails['binary-search'].direction.selectedOptions[0]===0);
  r=await api(cookies,'/api/business/practice',{topicId:'binary-search',exerciseId:'direction',selection:'2'});check('correct_retry_saved',r.status===200&&r.data.correct===true);
  r=await api(cookies,'/api/business/progress');check('latest_practice_is_correct',r.data.practice['binary-search'].direction===true);
  stage='experiment';r=await api(cookies,'/api/business/experiments',{action:'create',engineId:'sorting',parameters:{goalLabel:'合成排序验收',values:[3,1,2]}});
  check('existing_engine_creates_session',r.status===201&&r.data.engineId==='sorting');const sessionId=r.data.id;
  r=await api(cookies,'/api/business/experiments',{action:'run',sessionId});check('run_requires_confirmation',r.status===409);
  r=await api(other,'/api/business/experiments',{action:'confirm',sessionId});check('other_guest_cannot_confirm_session',r.status===404);
  r=await api(cookies,'/api/business/experiments',{action:'confirm',sessionId});check('owner_confirms_session',r.status===200);
  const runId=randomUUID();r=await api(cookies,'/api/business/experiments',{action:'run',sessionId,runId});
  check('real_engine_result_saved',r.status===201&&r.data.results.kind==='sorting'&&r.data.results.bubble.sorted.join(',')==='1,2,3');
  r=await api(cookies,'/api/business/experiments?runId='+runId);check('owner_reads_saved_run',r.status===200&&r.data.id===runId);
  r=await api(other,'/api/business/experiments?runId='+runId);check('other_guest_cannot_read_run_by_id',r.status===404);
  r=await api(cookies,'/api/business/progress');check('experiment_progress_aggregates_from_database',r.status===200&&r.data.byEngine.sorting.count===1&&r.data.recent.some(run=>run.id===runId));
  stage='workflow';r=await api(cookies,'/api/experiments/history',{question:'SYNTHETIC_BUSINESS_'+randomUUID()});check('original_history_api_writes_postgres',r.status===201);const draftId=r.data.id;
  r=await fetch(origin+'/api/experiments/history',{method:'PUT',signal:AbortSignal.timeout(30000),headers:{Origin:origin,'Content-Type':'application/json',Cookie:[...cookies].map(([k,v])=>k+'='+v).join('; ')},body:JSON.stringify({id:draftId,focus:'idea'})});
  check('original_workbench_view_saved',r.status===200);await r.arrayBuffer();
  const history=await api(cookies,'/api/experiments/history');check('original_history_api_lists_owned_draft',history.status===200&&history.data.partial===false&&history.data.items.some(item=>item.id===draftId));
  const foreign=await api(other,'/api/experiments/history');check('original_history_api_isolates_guest',foreign.status===200&&!foreign.data.items.some(item=>item.id===draftId));
  stage='security';r=await api(cookies,'/api/business/learning',{topicId:'binary-search',read:false},{Origin:'https://foreign.invalid'});check('foreign_origin_write_rejected',r.status===403);
  r=await api(cookies,'/api/business/claim',{confirm:'claim-current-guest',userId:'forged'});check('real_guest_claim_disabled_until_approved',r.status===409);
  const legacy=await fetch('http://127.0.0.1:3000/api/business/progress');check('original_site_not_silently_switched',legacy.status===409);await legacy.arrayBuffer();
  r=await api(cookies,'/api/business/learning',{topicId:'binary-search',read:false});check('unread_removes_database_marker',r.status===200);
  r=await api(cookies,'/api/business/progress');check('unread_persists',!r.data.readTopics.includes('binary-search'));
  evidence.syntheticReferences={sessionId,runId,draftId};evidence.passed=true;
}catch{evidence.passed=false;evidence.failureStage=stage;process.exitCode=1;}
evidence.finishedAt=new Date().toISOString();
await writeFile(new URL('./'+(evidence.passed?'http-acceptance.json':'http-failure-'+Date.now()+'.json'),import.meta.url),JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify({passed:evidence.passed,checks:results.length,failureStage:evidence.failureStage,modelRequests:0,cookiesPrinted:false}));
