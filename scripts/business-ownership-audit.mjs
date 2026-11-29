// Approved read-only ownership investigation. No migration, claims or cutover.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import pg from 'pg';
import {sealedBackup,protectedSnapshot} from './business-backup.mjs';
import {projectRoot,settings,connection} from './business-db.mjs';
import {sha,canonical,verifyBackup} from './business-rehearsal-lib.mjs';
import {matchKnownPrincipals,ownershipDecision} from './business-ownership-lib.mjs';
import {hostPath} from './dev-stack.mjs';

const sources=[
  {container:'algoverse-identity-p2a-app-1',database:'algoverse_p2a',providerDatabase:'keycloak_p2a',realm:'algoverse-p2a',issuer:'https://auth.p2a.localhost:3443/realms/algoverse-p2a',dataMount:'.poc/identity/private/main-data'},
  {container:'algoverse-identity-so-so-app-1',database:'algoverse_so',providerDatabase:'keycloak_so',realm:'algoverse-so',issuer:'https://portal-so.p2a.localhost:3444/sso/realms/algoverse-so',dataMount:'.poc/identity/private/same-origin/main-data'},
];
const requireThat=(condition,code)=>{if(!condition)throw new Error(code);};
function docker(args,input) {
  const result=spawnSync('docker',args,{input,encoding:'utf8',windowsHide:true,timeout:20000,maxBuffer:2_000_000});
  requireThat(result.status===0&&!result.error,'READ_ONLY_CONTAINER_QUERY_FAILED');return result.stdout.trim();
}
function postgres(database,select) {
  requireThat(['algoverse_p2a','algoverse_so','keycloak_p2a','keycloak_so'].includes(database),'IDENTITY_DATABASE_NOT_ALLOWED');
  const input=`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\nSET LOCAL statement_timeout='10s';\n${select};\nROLLBACK;\n`;
  return JSON.parse(docker(['exec','-i','algoverse-identity-p2a-postgres-1','psql','-X','-w','-U','p2a_bootstrap','-d',database,'-Atq','-v','ON_ERROR_STOP=1'],input));
}
async function identitySources() {
  const output=[];
  for(const expected of sources){
    // Emit only public settings. Never inspect Config.Env or credential columns.
    const runtime=JSON.parse(docker(['exec',expected.container,'node','-e',
      "console.log(JSON.stringify({issuer:process.env.P2A_ISSUER,database:new URL(process.env.DATABASE_URL).pathname.slice(1),enabled:process.env.ALGOVERSE_IDENTITY_ENABLED==='true',dataDirectory:process.env.ALGOVERSE_DATA_DIR}))"]));
    requireThat(runtime.issuer===expected.issuer&&runtime.database===expected.database&&runtime.enabled&&runtime.dataDirectory==='/app/data/experiments','IDENTITY_SOURCE_MISMATCH');
    const mounts=JSON.parse(docker(['inspect','--format','{{json .Mounts}}',expected.container]));
    const dataMount=mounts.find(m=>m.Destination==='/app/data');
    requireThat(dataMount?.Type==='bind'&&hostPath(dataMount.Source)===hostPath(resolve(projectRoot,expected.dataMount)),'IDENTITY_DATA_DIRECTORY_NOT_ISOLATED');
    const accounts=postgres(expected.database,`select coalesce(json_agg(t),'[]'::json) from (
      select u.id as "userId",a."accountId" as subject,a."providerId" as provider,
        coalesce(u.email like '%@algoverse.invalid',false) as synthetic
      from public."user" u join public.account a on a."userId"=u.id
      where a."providerId"='keycloak-p2a' order by u.id,a."accountId") t`);
    const providerSubjects=postgres(expected.providerDatabase,`select coalesce(json_agg(t),'[]'::json) from (
      select u.id as subject,u.enabled from public.user_entity u join public.realm r on r.id=u.realm_id
      where r.name='${expected.realm}' order by u.id) t`);
    output.push({...expected,runtime,accounts,providerSubjects});
  }
  return output;
}
async function dbSnapshot(url,rehearsal=false) {
  const pool=new pg.Pool({connectionString:url,max:1,connectionTimeoutMillis:5000,statement_timeout:15000});
  const client=await pool.connect();
  try{
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const rows={};
    for(const table of ['owners','records','learning_progress','practice_records','practice_attempts','guest_claims'])
      rows[table]=Number((await client.query('select count(*) as n from business.'+table)).rows[0].n);
    const result={database:(await client.query('select current_database() as db')).rows[0].db,rows};
    if(rehearsal){
      requireThat(result.database==='algoverse_business_rehearsal','WRONG_REHEARSAL_DATABASE');
      result.unresolved=Number((await client.query("select count(*) as n from rehearsal.source_owners where resolution_state='unresolved'")).rows[0].n);
      result.boundOwners=Number((await client.query("select count(*) as n from business.owners where main_user_id is not null or issuer is not null or subject is not null or claimed_by is not null")).rows[0].n);
      result.raw=(await client.query("select relative_path,source_sha256,encode(sha256(raw_bytes),'hex') as actual from rehearsal.source_records order by relative_path")).rows;
      result.readerLogin=(await client.query("select rolcanlogin from pg_roles where rolname='algoverse_rehearsal_reader'")).rows[0].rolcanlogin;
      result.webCanConnect=(await client.query("select has_database_privilege('algoverse_business_app',current_database(),'CONNECT') as allowed")).rows[0].allowed;
    }else{
      requireThat(result.database==='algoverse_business','WRONG_CURRENT_DATABASE');
      result.schema=(await client.query('select checksum from public.business_schema_migrations where version=1')).rows[0].checksum;
    }
    await client.query('ROLLBACK');return result;
  }finally{client.release();await pool.end();}
}
async function serviceChecks() {
  const checks=[];
  for(const [label,url]of [['main','http://127.0.0.1:3000/'],['identity','http://127.0.0.1:3000/api/identity'],
    ['storage','http://127.0.0.1:3000/api/business/progress'],['arlo-entry','http://127.0.0.1:3000/ai-tutor'],['arlo-health','http://127.0.0.1:3088/health']]){
    const response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(20000)});
    const value={label,status:response.status};
    if(label==='identity'){const identity=await response.json();value.enabled=identity.enabled;value.authenticated=!!identity.principal;}
    if(label==='arlo-entry')value.location=response.headers.get('location');
    checks.push(value);
  }
  requireThat(checks.find(c=>c.label==='main').status===200&&checks.find(c=>c.label==='storage').status===409&&
    checks.find(c=>c.label==='arlo-health').status===200&&checks.find(c=>c.label==='arlo-entry').location==='http://localhost:3088/c/new?spec=arlo-deepseek-flash','PRESERVED_SERVICE_CHECK_FAILED');
  return checks;
}
export async function auditOwnership() {
  const {batch,manifest,control}=await sealedBackup(),before=await protectedSnapshot();
  const config=await settings(),currentUrl=connection(config,true),rehearsalUrl=new URL(currentUrl);
  rehearsalUrl.pathname='/algoverse_business_rehearsal';
  const currentBefore=await dbSnapshot(currentUrl),rehearsalBefore=await dbSnapshot(rehearsalUrl.href,true);
  const known=await identitySources();
  const sourceOwners=[...new Set(manifest.files.map(f=>f.sourceOwner))].sort();
  const groups=[],privateGroups=[];
  const identityFields=new Set(['owner','ownerId','owner_id','userId','user_id','issuer','subject','principal','identity','guestId','visitorId','accountId']);
  for(const [index,sourceOwner]of sourceOwners.entries()){
    const files=manifest.files.filter(f=>f.sourceOwner===sourceOwner),collections={},fields={};
    for(const file of files){
      collections[file.collection]=(collections[file.collection]??0)+1;
      const value=JSON.parse(await readFile(resolve(batch,'files',file.path),'utf8'));
      for(const key of Object.keys(value))if(identityFields.has(key))fields[key]=(fields[key]??0)+1;
    }
    const matches=matchKnownPrincipals(sourceOwner,known),decision=ownershipDecision(matches);
    const group={groupId:'G'+String(index+1).padStart(2,'0'),files:files.length,collections,
      firstFileMtime:new Date(Math.min(...files.map(f=>f.mtimeMs))).toISOString(),lastFileMtime:new Date(Math.max(...files.map(f=>f.mtimeMs))).toISOString(),
      topLevelIdentityFields:fields,knownPrincipalMatches:matches.length,uniqueStaticCandidate:decision.staticCandidate,
      controlledBrowserProof:false,explicitOwnershipConfirmation:false,state:decision.state,accountBinding:false};
    groups.push(group);privateGroups.push({...group,sourceDirectoryDigest:sourceOwner,matches});
  }
  const sourceExpected=new Map(manifest.files.map(f=>[f.path,f.sha256]));
  requireThat(rehearsalBefore.raw.length===835&&rehearsalBefore.raw.every(r=>r.source_sha256===sourceExpected.get(r.relative_path)&&r.actual===r.source_sha256),'REHEARSAL_BACKUP_MISMATCH');
  requireThat(rehearsalBefore.unresolved===11&&rehearsalBefore.boundOwners===0&&!rehearsalBefore.webCanConnect&&!rehearsalBefore.readerLogin,'ISOLATION_NOT_PRESERVED');
  await verifyBackup(resolve(projectRoot,'.algoverse-data'),batch,manifest);
  const after=await protectedSnapshot(),currentAfter=await dbSnapshot(currentUrl),rehearsalAfter=await dbSnapshot(rehearsalUrl.href,true);
  requireThat(canonical(before)===canonical(after),'PROTECTED_SOURCE_OR_ARLO_CHANGED');
  requireThat(canonical(currentBefore)===canonical(currentAfter)&&canonical(rehearsalBefore)===canonical(rehearsalAfter),'DATABASE_METADATA_OR_REHEARSAL_CHANGED');
  const services=await serviceChecks(),checkedAt=new Date().toISOString();
  const evidence={checkedAt,batch:control.batch,manifestSha256:manifest.manifestSha256,readOnly:true,
    sourceFiles:835,groups,summary:{groups:groups.length,verifiedGroups:groups.filter(g=>g.state==='verified-pending-approval').length,
      unresolvedGroups:groups.filter(g=>g.state==='unresolved').length,knownPrincipalCandidateGroups:groups.filter(g=>g.knownPrincipalMatches>0).length,
      classifiedAsGuestWithoutProof:0,accountBindingsCreated:0,identityFieldsPresentInFiles:groups.reduce((n,g)=>n+Object.values(g.topLevelIdentityFields).reduce((a,b)=>a+b,0),0)},
    identitySources:known.map(s=>({database:s.database,issuer:s.issuer,appAccountMappings:s.accounts.length,
      providerSubjects:s.providerSubjects.length,source:'isolated-identity-environment',usesSeparateDataDirectory:true})),
    isolation:{unresolvedRows:rehearsalAfter.unresolved,boundOwners:rehearsalAfter.boundOwners,webCanConnect:rehearsalAfter.webCanConnect,readerCanLogin:rehearsalAfter.readerLogin},
    preservation:{source835Unchanged:true,excluded138MetadataUnchanged:true,excludedContentsRead:false,aiCredentialsAccessed:false,
      originalArloDatabaseAccessed:false,protectedFilesAndOriginalArloUnchanged:true,currentBusinessMetadataUnchanged:true,rehearsalUnchanged:true,
      databaseWrites:0,productionMigration:false,mainSiteCutover:false,dependenciesAdded:false,certificateChanges:false,paidServices:false,modelRequests:0},services,
    limitations:['Known-principal matching covers only the two running isolated identity environments; no production identity provider is configured on the current 3000 site.',
      'No legacy guest Cookie was acquired or tested; a missing account match does not prove guest ownership.',
      'File timestamps and content familiarity are not ownership evidence.','No real-person identity or consent is inferred from an existing mapping.']};
  await writeFile(resolve(batch,'ownership-audit-private.json'),JSON.stringify({checkedAt,groups:privateGroups},null,2)+'\n',{mode:0o600});
  await writeFile(resolve(projectRoot,'integration/business/evidence/legacy-ownership-audit.json'),JSON.stringify(evidence,null,2)+'\n');
  console.log(JSON.stringify({readOnly:true,...evidence.summary,sourceFiles:835,mainSiteCutover:false}));return evidence;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await auditOwnership();}catch(e){console.error(/^[A-Z0-9_]+$/.test(e.message)?e.message:'OWNERSHIP_AUDIT_FAILED_PRIVATE_DETAILS_SUPPRESSED');process.exitCode=1;}
}
