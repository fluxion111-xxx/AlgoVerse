// Reuse the same Node source resolver as the existing engine tests.
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
registerHooks({resolve(specifier,context,next){
  let url;
  if(specifier.startsWith('@/'))url=new URL('../src/'+specifier.slice(2),import.meta.url);
  else if(specifier.startsWith('.')&&context.parentURL?.includes('/src/'))url=new URL(specifier,context.parentURL);
  if(url&&!/\.[cm]?[jt]sx?$/.test(url.pathname))for(const suffix of ['.ts','/index.ts']){
    const candidate=new URL(url.href+suffix);if(existsSync(fileURLToPath(candidate)))return next(candidate.href,context);
  }
  return next(specifier,context);
}});
const {getExperimentEngine}=await import('../src/lib/experimentEngines.ts');
const {getKnowledgeTopic}=await import('../src/lib/knowledge.ts');
const {hasPracticeExercise}=await import('../src/lib/knowledgePractice.ts');
const {isWorkbenchFocus}=await import('../src/lib/workbenchHistory.ts');
const {parseEvidencePosition}=await import('../src/lib/experiments/evidencePosition.ts');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const session=(value,id)=>object(value)&&value.id===id&&uuid.test(id)&&typeof value.question==='string'&&
  Number.isSafeInteger(value.engineVersion)&&value.engineVersion>0&&!!getExperimentEngine(value.engineId,value.engineVersion)?.validate(value.config)&&date(value.createdAt);
export function validateRecord(meta,value){
  const errors=[],warnings=[],refs=[];
  const expect=(passed,code)=>{if(!passed)errors.push(code);};
  const reference=(namespace,key,code)=>{if(typeof key==='string')refs.push({namespace,key,code});};
  expect(object(value),'EXPECTED_JSON_OBJECT');if(!object(value))return{errors,warnings,refs};
  const {collection,namespace,key}=meta,parent=namespace.split('/')[1];
  if(!['read-topics','practice','workbench-active'].includes(collection)){
    if(parent)expect(uuid.test(parent)&&/^(0|[1-9][0-9]*)$/.test(key),'INVALID_VERSION_ADDRESS');
    else expect(uuid.test(key),'INVALID_RECORD_ID');
  }
  if(collection==='sessions')expect(session(value,key),'INVALID_SESSION_OR_ENGINE_CONFIG');
  if(collection==='runs'){
    expect(value.id===key&&object(value.session)&&session(value.session,value.session.id)&&object(value.results)&&date(value.completedAt)&&date(value.confirmedAt),'INVALID_RUN_SNAPSHOT');
    if(value.session?.id)refs.push({any:[['sessions',value.session.id],['workflow-drafts',value.session.id]],code:'RUN_PARENT_NOT_IN_SCOPE'});
  }
  if(collection==='read-topics'){
    expect(/^[a-z0-9-]+$/.test(key)&&date(value.readAt),'INVALID_READING_MARK');
    if(!getKnowledgeTopic(key))warnings.push('TOPIC_NOT_IN_CURRENT_CATALOG');
  }
  if(collection==='practice'){
    const match=/^([a-z0-9-]+)\.([a-z0-9-]+)$/.exec(key);
    expect(!!match&&typeof value.correct==='boolean','INVALID_PRACTICE_RECORD');
    if(value.attemptedAt!==undefined)expect(date(value.attemptedAt),'INVALID_ATTEMPT_TIMESTAMP');
    if(value.selectedOptions!==undefined)expect(Array.isArray(value.selectedOptions)&&value.selectedOptions.every(i=>Number.isSafeInteger(i)&&i>=0),'INVALID_SELECTED_OPTIONS');
    if(match&&!hasPracticeExercise(match[1],match[2]))warnings.push('EXERCISE_NOT_IN_CURRENT_CATALOG');
  }
  if(collection==='workflow-drafts')expect(value.revision===0&&typeof value.question==='string','INVALID_WORKFLOW_DRAFT');
  if(collection==='revisions'){
    expect(Number(key)>=1&&value.revision===Number(key)&&typeof value.question==='string','INVALID_WORKFLOW_REVISION');
    if(value.plan)expect(session(value.plan,parent),'INVALID_REVISION_PLAN');
    if(value.previousPlan)expect(session(value.previousPlan,parent),'INVALID_PRIOR_PLAN');
    refs.push({any:[['workflow-drafts',parent],['sessions',parent]],code:'REVISION_PARENT_NOT_IN_SCOPE'});
  }
  if(collection==='confirmations'){
    expect(date(value.confirmedAt),'INVALID_CONFIRMATION_TIMESTAMP');
    if(parent)reference('revisions/'+parent,key,'CONFIRMATION_REVISION_NOT_IN_SCOPE');
    else refs.push({any:[['sessions',key],['workflow-drafts',key]],code:'CONFIRMATION_PARENT_NOT_IN_SCOPE'});
  }
  if(collection==='agent-tasks'){
    expect(value.id===parent&&value.revision===Number(key)&&typeof value.goal==='string'&&typeof value.phase==='string'&&
      Array.isArray(value.pending)&&Array.isArray(value.runs)&&Array.isArray(value.decisions)&&(!value.dialogue||Array.isArray(value.dialogue.turns)),'INVALID_AGENT_REVISION');
    for(const run of Array.isArray(value.runs)?value.runs:[])reference('runs',run?.id,'AGENT_RUN_NOT_IN_SCOPE');
  }
  if(collection==='quick-starts')expect(value.id===key&&uuid.test(value.runId)&&typeof value.question==='string'&&date(value.createdAt)&&Number.isSafeInteger(value.seed),'INVALID_QUICK_START');
  if(collection==='diagnoses'){
    expect(value.runId===key,'DIAGNOSIS_RUN_ID_MISMATCH');reference('runs',key,'DIAGNOSIS_RUN_NOT_IN_SCOPE');
  }
  if(collection==='workbench-views'){
    expect(isWorkbenchFocus(value.focus),'INVALID_WORKBENCH_FOCUS');
    if(value.runId!==undefined){expect(uuid.test(value.runId),'INVALID_WORKBENCH_RUN_ID');reference('runs',value.runId,'WORKBENCH_RUN_NOT_IN_SCOPE');}
    if(value.evidence!==undefined)expect(value.focus==='run'&&!!value.runId&&!!parseEvidencePosition(value.evidence),'INVALID_WORKBENCH_EVIDENCE');
    if(value.hypothesis!==undefined)expect(typeof value.hypothesis==='string','INVALID_HYPOTHESIS');
    if(value.draftQuestion!==undefined)expect(typeof value.draftQuestion==='string','INVALID_DRAFT_QUESTION');
    refs.push({any:[['sessions',key],['workflow-drafts',key]],agent:key,code:'WORKBENCH_PARENT_NOT_IN_SCOPE'});
  }
  if(collection==='workbench-active'){
    expect(key==='current'&&uuid.test(value.id),'INVALID_ACTIVE_POINTER');
    refs.push({any:[['sessions',value.id],['workflow-drafts',value.id]],agent:value.id,code:'ACTIVE_POINTER_NOT_IN_SCOPE'});
  }
  return{errors,warnings,refs};
}
export function validateReferences(records){
  const key=(owner,ns,id)=>owner+'|'+ns+'|'+id;
  const local=new Set(records.map(r=>key(r.meta.sourceOwner,r.meta.namespace,r.meta.key)));
  const global=new Map();for(const r of records){const k=r.meta.namespace+'|'+r.meta.key;const owners=global.get(k)??new Set();owners.add(r.meta.sourceOwner);global.set(k,owners);}
  const issues=[];
  for(const r of records)for(const ref of r.validation.refs){
    const targets=ref.any??[[ref.namespace,ref.key]];
    const agentPresent=ref.agent&&records.some(t=>t.meta.sourceOwner===r.meta.sourceOwner&&t.meta.namespace==='agent-tasks/'+ref.agent);
    if(agentPresent||targets.some(([ns,id])=>local.has(key(r.meta.sourceOwner,ns,id))))continue;
    const foreign=targets.some(([ns,id])=>[...(global.get(ns+'|'+id)??[])].some(owner=>owner!==r.meta.sourceOwner));
    issues.push({path:r.meta.path,code:foreign?'CROSS_OWNER_REFERENCE_NOT_FOLLOWED':ref.code});
  }
  return issues;
}
