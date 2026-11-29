// Explicitly approved backup rehearsal. No account binding or production writes.
import pg from 'pg';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile,writeFile,access} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {settings,connection,projectRoot} from './business-db.mjs';
import {sealedBackup,protectedSnapshot} from './business-backup.mjs';
import {sha,canonical,verifyBackup} from './business-rehearsal-lib.mjs';
import {validateRecord,validateReferences} from './business-rehearsal-validation.mjs';

const database='algoverse_business_rehearsal',readerRole='algoverse_rehearsal_reader';
const schemaFile=resolve(projectRoot,'integration/business/migrations/001-business.sql');
const container='algoverse-business-postgres-1';
const tables=['business.owners','business.records','business.learning_progress','business.practice_records','business.practice_attempts','business.guest_claims',
  'rehearsal.batches','rehearsal.source_owners','rehearsal.source_records'];
const target=(value,admin=true)=>{const u=new URL(connection(value,admin));u.pathname='/'+database;return u.href;};
const poolFor=url=>new pg.Pool({connectionString:url,max:1,connectionTimeoutMillis:5000,statement_timeout:30000});
const requireThat=(condition,code)=>{if(!condition)throw new Error(code);};
const save=async(path,value)=>writeFile(path,JSON.stringify(value,null,2)+'\n',{mode:0o600});
const exists=async path=>{try{await access(path);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};
async function counts(client){const out={};for(const table of tables)out[table]=Number((await client.query('select count(*) as n from '+table)).rows[0].n);return out;}
async function mainBusinessMetadata(client){
  const result={};
  for(const table of tables.filter(t=>t.startsWith('business.'))){
    result[table]=Number((await client.query('select count(*) as n from '+table)).rows[0].n);
  }
  result.schemaChecksum=(await client.query('select checksum from public.business_schema_migrations where version=1')).rows[0].checksum;
  return result;
}
async function loadRecords(batch,manifest){
  const records=[];
  for(const meta of manifest.files){
    const bytes=await readFile(resolve(batch,'files',meta.path));
    requireThat(bytes.length===meta.bytes&&sha(bytes)===meta.sha256,'SEALED_BACKUP_CHANGED');
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes),value=JSON.parse(text),validation=validateRecord(meta,value);
    requireThat(validation.errors.length===0,'SOURCE_VALIDATION_FAILED');records.push({meta,bytes,text,value,validation});
  }
  const references=validateReferences(records);
  requireThat(references.length===0,'SOURCE_REFERENCE_VALIDATION_FAILED');
  return records;
}
async function importBatch(client,control,manifest,records,owners,forceRollback=false){
  requireThat((await client.query('select current_database() as db')).rows[0].db===database,'WRONG_IMPORT_TARGET');
  await client.query('BEGIN');
  try{
    await client.query('insert into rehearsal.batches(id,manifest_sha256,source_files) values($1,$2,835)',[control.batchId,manifest.manifestSha256]);
    for(const [sourceOwner,ownerId]of Object.entries(owners)){
      // No browser token or account can resolve this placeholder. Actual ownership
      // remains unresolved in the separate map; no real account ID is written.
      await client.query("insert into business.owners(id,kind,guest_digest) values($1,'guest',$2)",[ownerId,sha(randomBytes(32))]);
      await client.query('insert into rehearsal.source_owners(batch_id,owner_id,source_directory_digest) values($1,$2,$3)',[control.batchId,ownerId,sourceOwner]);
    }
    for(const record of records){const {meta,bytes,text}=record,owner=owners[meta.sourceOwner],mtime=new Date(meta.mtimeMs);
      await client.query(`insert into rehearsal.source_records(batch_id,owner_id,relative_path,namespace,record_key,raw_bytes,source_sha256,source_bytes,source_mtime,payload)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)`,[control.batchId,owner,meta.path,meta.namespace,meta.key,bytes,meta.sha256,meta.bytes,mtime,text]);
      const table=meta.collection==='read-topics'?'learning_progress':meta.collection==='practice'?'practice_records':'records';
      if(table==='records')await client.query('insert into business.records(owner_id,namespace,record_key,payload,created_at,updated_at) values($1,$2,$3,$4::jsonb,$5,$5)',[owner,meta.namespace,meta.key,text,mtime]);
      else await client.query(`insert into business.${table}(owner_id,record_key,payload,created_at,updated_at) values($1,$2,$3::jsonb,$4,$4)`,[owner,meta.key,text,mtime]);
    }
    if(forceRollback)throw new Error('EXPECTED_IMPORT_ROLLBACK');
    await client.query('COMMIT');
  }catch(e){await client.query('ROLLBACK');throw e;}
}
async function verifyDatabase(client,control,manifest,owners){
  const current=await counts(client);
  requireThat(current['rehearsal.source_records']===835&&current['rehearsal.source_owners']===11&&current['business.owners']===11,'IMPORTED_COUNTS_MISMATCH');
  requireThat(current['business.records']===790&&current['business.learning_progress']===11&&current['business.practice_records']===34,'TYPED_COUNTS_MISMATCH');
  requireThat(current['business.practice_attempts']===0&&current['business.guest_claims']===0,'UNAUTHORIZED_HISTORY_OR_CLAIM_CREATED');
  const bytes=await client.query(`select relative_path,source_sha256,source_bytes,encode(sha256(raw_bytes),'hex') as actual,octet_length(raw_bytes) as bytes,
    payload=convert_from(raw_bytes,'UTF8')::jsonb as equal from rehearsal.source_records where batch_id=$1 order by relative_path`,[control.batchId]);
  const expected=new Map(manifest.files.map(f=>[f.path,f]));
  for(const row of bytes.rows){const f=expected.get(row.relative_path);requireThat(f&&row.actual===f.sha256&&row.source_sha256===f.sha256&&row.bytes===f.bytes&&row.equal,'DATABASE_RAW_CONTENT_MISMATCH');}
  const typed=await client.query(`select count(*)::int as n from rehearsal.source_records s left join business.records r
    on r.owner_id=s.owner_id and r.namespace=s.namespace and r.record_key=s.record_key
    left join business.learning_progress l on l.owner_id=s.owner_id and s.namespace='read-topics' and l.record_key=s.record_key
    left join business.practice_records p on p.owner_id=s.owner_id and s.namespace='practice' and p.record_key=s.record_key
    where s.batch_id=$1 and (case when s.namespace='read-topics' then l.payload when s.namespace='practice' then p.payload else r.payload end) IS DISTINCT FROM s.payload`,[control.batchId]);
  requireThat(typed.rows[0].n===0,'TYPED_PAYLOAD_MISMATCH');
  const bindings=await client.query(`select
    (select count(*) from business.owners where main_user_id is not null or issuer is not null or subject is not null or claimed_by is not null) as bound,
    (select count(*) from rehearsal.source_owners where resolution_state<>'unresolved') as resolved`);
  requireThat(Number(bindings.rows[0].bound)===0&&Number(bindings.rows[0].resolved)===0,'ACCOUNT_BINDING_REFUSED');
  const maps=await client.query('select owner_id,source_directory_digest from rehearsal.source_owners where batch_id=$1',[control.batchId]);
  for(const row of maps.rows)requireThat(owners[row.source_directory_digest]===row.owner_id,'SOURCE_GROUP_REASSIGNED');
  const perOwner=await client.query('select owner_id,count(*)::int as n from rehearsal.source_records where batch_id=$1 group by owner_id',[control.batchId]);
  for(const row of perOwner.rows)requireThat(row.n===manifest.files.filter(f=>owners[f.sourceOwner]===row.owner_id).length,'OWNER_RECORD_COUNT_MISMATCH');
  return current;
}
async function rollbackCommitted(client,control,owners){
  requireThat((await client.query('select current_database() as db')).rows[0].db===database,'WRONG_ROLLBACK_TARGET');
  await client.query('BEGIN');
  try{
    const row=await client.query('select manifest_sha256 from rehearsal.batches where id=$1 FOR UPDATE',[control.batchId]);
    requireThat(row.rowCount===1&&row.rows[0].manifest_sha256===control.manifestSha256,'ROLLBACK_BATCH_MISMATCH');
    const ids=Object.values(owners);
    for(const table of ['business.records','business.learning_progress','business.practice_records','business.practice_attempts'])await client.query('delete from '+table+' where owner_id=ANY($1::uuid[])',[ids]);
    await client.query('delete from rehearsal.batches where id=$1',[control.batchId]);
    const removed=await client.query("delete from business.owners where id=ANY($1::uuid[]) and kind='guest' and main_user_id is null and claimed_by is null",[ids]);
    requireThat(removed.rowCount===11,'ROLLBACK_OWNER_MISMATCH');await client.query('COMMIT');
  }catch(e){await client.query('ROLLBACK');throw e;}
}
function nativeBackup(args,input){
  const result=spawnSync('docker',['exec',...(input?['-i']:[]),container,...args],{windowsHide:true,input,maxBuffer:64*1024*1024,timeout:60000});
  requireThat(!result.error&&result.status===0,'NATIVE_PG_BACKUP_OR_RESTORE_FAILED');return result.stdout;
}
async function readerIsolation(value,password,owners){
  const url=new URL(target(value));url.username=readerRole;url.password=password;
  const pool=poolFor(url.href);let pairs=0;
  try{
    const attrs=(await pool.query('select rolsuper,rolbypassrls,rolcreatedb,rolcreaterole from pg_roles where rolname=current_user')).rows[0];
    requireThat(Object.values(attrs).every(v=>v===false),'READER_PRIVILEGES_TOO_BROAD');
    const allowed=['business.records','business.learning_progress','business.practice_records','rehearsal.source_records'];
    for(const table of allowed){
      const p=(await pool.query("select has_table_privilege(current_user,$1,'INSERT,UPDATE,DELETE,TRUNCATE') as writes",[table])).rows[0];
      requireThat(p.writes===false,'READER_WRITES_ENABLED');
      requireThat(Number((await pool.query('select count(*) as n from '+table)).rows[0].n)===0,'RLS_CONTEXT_LEAK');
    }
    const client=await pool.connect();
    try{
      for(const own of Object.values(owners)){
        await client.query('BEGIN READ ONLY');await client.query("select set_config('algoverse.owner_id',$1,true)",[own]);
        requireThat(Number((await client.query('select count(*) as n from rehearsal.source_records')).rows[0].n)>0,'OWN_GROUP_NOT_READABLE');
        for(const foreign of Object.values(owners))if(foreign!==own){
          for(const table of allowed)requireThat(Number((await client.query('select count(*) as n from '+table+' where owner_id=$1',[foreign])).rows[0].n)===0,'CROSS_GROUP_READ_ALLOWED');pairs++;
        }
        await client.query('COMMIT');
      }
    }finally{if(client){await client.query('ROLLBACK');client.release();}}
  }finally{await pool.end();}
  const app=poolFor(target(value,false));let denied=false;
  try{await app.query('select 1');}catch(e){denied=e.code==='42501';}finally{await app.end();}
  requireThat(denied,'WEB_APPLICATION_CAN_CONNECT_REHEARSAL');return{crossGroupPairs:pairs,tablesPerPair:4,webApplicationConnectDenied:true,readerWritePrivileges:false};
}
async function main(){
  const {batch,manifest,control}=await sealedBackup();console.log('已核验受限备份。开始独立库预演。');
  const records=await loadRecords(batch,manifest),value=await settings();
  const statePath=resolve(batch,'execution-state.json');
  const state=await exists(statePath)?JSON.parse(await readFile(statePath,'utf8')):{};
  requireThat(!state.finished,'REHEARSAL_ALREADY_FINISHED');
  const readerFile=resolve(batch,'reader-private.json');
  const reader=await exists(readerFile)?JSON.parse(await readFile(readerFile,'utf8')):{password:randomBytes(32).toString('hex')};
  requireThat(/^[a-f0-9]{64}$/.test(reader.password),'INVALID_READER_SETTINGS');await save(readerFile,reader);
  const ownersFile=resolve(batch,'unresolved-owners-private.json');
  const owners=await exists(ownersFile)?JSON.parse(await readFile(ownersFile,'utf8')):Object.fromEntries([...new Set(manifest.files.map(f=>f.sourceOwner))].map(hash=>[hash,randomUUID()]));await save(ownersFile,owners);
  const masterPool=poolFor(connection(value,true)),master=await masterPool.connect();let dbPool,client;
  try{
    await master.query('select pg_advisory_lock(73681943)');
    const principal=await master.query('select current_database() as db,current_user as role');
    requireThat(principal.rows[0].db==='algoverse_business'&&principal.rows[0].role==='algoverse_business_admin','WRONG_CLUSTER_ADMIN');
    const businessBefore=await mainBusinessMetadata(master);await save(resolve(batch,'main-business-metadata-before.json'),businessBefore);
    let db=await master.query('select oid,pg_get_userbyid(datdba) as owner from pg_database where datname=$1',[database]);
    if(!db.rowCount){await master.query('CREATE DATABASE algoverse_business_rehearsal OWNER algoverse_business_admin TEMPLATE template0');
      db=await master.query('select oid,pg_get_userbyid(datdba) as owner from pg_database where datname=$1',[database]);state.databaseOid=db.rows[0].oid;await save(statePath,state);
    }
    requireThat(db.rows[0].oid===state.databaseOid&&db.rows[0].owner==='algoverse_business_admin','EXISTING_DATABASE_NOT_OWNED_BY_THIS_REHEARSAL');
    await master.query('REVOKE CONNECT ON DATABASE algoverse_business_rehearsal FROM PUBLIC');
    const role=await master.query('select oid from pg_roles where rolname=$1',[readerRole]);
    if(!role.rowCount)await master.query(`CREATE ROLE algoverse_rehearsal_reader LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD '${reader.password}'`);
    else requireThat(state.readerCreated,'EXISTING_READER_ROLE_REFUSED');
    state.readerCreated=true;await save(statePath,state);
    await master.query('ALTER ROLE algoverse_rehearsal_reader LOGIN');
    await master.query('GRANT CONNECT ON DATABASE algoverse_business_rehearsal TO algoverse_rehearsal_reader');
    dbPool=poolFor(target(value));client=await dbPool.connect();
    requireThat((await client.query('select current_database() as db')).rows[0].db===database,'WRONG_REHEARSAL_DATABASE');
    const sql=await readFile(schemaFile,'utf8'),schemaSha=sha(sql);
    if(!state.schemaApplied){
      await client.query('BEGIN');
      try{await client.query(sql);await client.query(await readFile(resolve(projectRoot,'integration/business/rehearsal-schema.sql'),'utf8'));
        await client.query('insert into rehearsal.installation(batch_id,manifest_sha256,business_schema_sha256) values($1,$2,$3)',[control.batchId,manifest.manifestSha256,schemaSha]);await client.query('COMMIT');}
      catch(e){await client.query('ROLLBACK');throw e;}
      state.schemaApplied=true;state.emptyCounts=await counts(client);await save(statePath,state);
    }
    const installation=(await client.query('select * from rehearsal.installation')).rows;
    requireThat(installation.length===1&&installation[0].batch_id===control.batchId&&installation[0].manifest_sha256===manifest.manifestSha256&&installation[0].business_schema_sha256===schemaSha,'REHEARSAL_INSTALLATION_MISMATCH');
    if(!state.forcedRollbackPassed){
      let expected=false;try{await importBatch(client,control,manifest,records,owners,true);}catch(e){expected=e.message==='EXPECTED_IMPORT_ROLLBACK';}
      requireThat(expected&&canonical(await counts(client))===canonical(state.emptyCounts),'FAILED_TRANSACTION_NOT_FULLY_ROLLED_BACK');state.forcedRollbackPassed=true;await save(statePath,state);console.log('835 条事务中断回滚通过。');
    }
    if(!state.committed){await importBatch(client,control,manifest,records,owners);state.committed=true;await save(statePath,state);}
    if(state.dumpReady&&state.dumpFormat!=='custom-data-only-v1'&&!state.nativeRestorePassed){
      // A full-schema archive restored with --data-only does not carry the
      // data-only FK dependency ordering. Keep that archive; rebuild from the
      // sealed file backup without disabling any constraints.
      requireThat(canonical(await counts(client))===canonical(state.emptyCounts),'ARCHIVE_UPGRADE_REQUIRES_EMPTY_REHEARSAL');
      await importBatch(client,control,manifest,records,owners);await verifyDatabase(client,control,manifest,owners);
      state.dumpReady=false;state.committedRollbackPassed=false;state.dumpFile='rehearsal-data-only.dump';await save(statePath,state);
    }
    if(!state.dumpReady){await verifyDatabase(client,control,manifest,owners);
      const args=['pg_dump','-U','algoverse_business_admin','-d',database,'--data-only','--format=custom','--no-owner','--no-privileges',...tables.flatMap(t=>['--table',t])];
      state.dumpFile??='rehearsal-data-only.dump';
      const dump=nativeBackup(args);await writeFile(resolve(batch,state.dumpFile),dump,{flag:'wx',mode:0o600});state.dumpSha256=sha(dump);state.dumpBytes=dump.length;state.dumpFormat='custom-data-only-v1';state.dumpReady=true;await save(statePath,state);console.log('已提交导入与原生数据库备份通过。');
    }
    if(!state.committedRollbackPassed){
      await rollbackCommitted(client,control,owners);requireThat(canonical(await counts(client))===canonical(state.emptyCounts),'COMMITTED_BATCH_ROLLBACK_INCOMPLETE');state.committedRollbackPassed=true;await save(statePath,state);console.log('已提交批次撤销通过，独立库回到空基线。');
    }
    if(!state.nativeRestorePassed){
      requireThat(state.dumpFile==='rehearsal-data-only.dump'&&state.dumpFormat==='custom-data-only-v1','INVALID_DATA_ARCHIVE');
      const dump=await readFile(resolve(batch,state.dumpFile));requireThat(sha(dump)===state.dumpSha256,'DUMP_INTEGRITY_MISMATCH');
      nativeBackup(['pg_restore','-U','algoverse_business_admin','-d',database,'--data-only','--single-transaction','--exit-on-error','--no-owner','--no-privileges'],dump);
      await verifyDatabase(client,control,manifest,owners);state.nativeRestorePassed=true;await save(statePath,state);console.log('pg_restore 恢复与逐文件完整性复核通过。');
    }
    const isolation=await readerIsolation(value,reader.password,owners);
    await master.query('ALTER ROLE algoverse_rehearsal_reader NOLOGIN');
    const readerDisabled=(await master.query('select not rolcanlogin as disabled from pg_roles where rolname=$1',[readerRole])).rows[0].disabled;
    requireThat(readerDisabled,'READER_LOGIN_NOT_DISABLED');
    const mainAfter=await mainBusinessMetadata(master);requireThat(canonical(mainAfter)===canonical(businessBefore),'MAIN_BUSINESS_METADATA_CHANGED');
    await verifyBackup(resolve(projectRoot,'.algoverse-data'),batch,manifest);
    const protectedBefore=JSON.parse(await readFile(resolve(batch,'protected-before.json'),'utf8')),protectedAfter=await protectedSnapshot();
    requireThat(canonical(protectedBefore)===canonical(protectedAfter),'ORIGINAL_APP_OR_ARLO_CHANGED');
    const finalCounts=await verifyDatabase(client,control,manifest,owners);
    const warnings={};for(const r of records)for(const w of r.validation.warnings)warnings[w]=(warnings[w]??0)+1;
    const report={checkedAt:new Date().toISOString(),batch:control.batch,batchId:control.batchId,sourceFiles:835,excludedFiles:138,unresolvedGroups:11,
      backup:{verified:true,relativePath:'integration/business/.private/legacy-rehearsal/'+control.batch,bytes:manifest.files.reduce((n,f)=>n+f.bytes,0),manifestSha256:manifest.manifestSha256,perFileSha256Verified:835,privateDirectoryAclRestricted:true,sourceBytesAndMetadataUnchanged:true,excludedMetadataUnchanged:true},
      import:{database,rawRecords:835,typedRecords:835,typedCounts:finalCounts,rawAndJsonbEqualityVerified:true,recordIdsNamespacesVersionsPreserved:true,validationErrors:0,referenceErrors:0,warnings},
      ownership:{groups:11,allUnresolved:true,currentAccountBindingsCreated:0,guestCookiesIssued:0,legacyGroupingPreserved:true,...isolation,readerLoginDisabledAfterTests:true,realPersonIdentityVerified:false},
      rollback:{forcedFullImportRollbackPassed:true,committedBatchUndoPassed:true,emptyBaselineRestored:true,nativePgDumpAndRestorePassed:true,dumpSha256:state.dumpSha256,dumpBytes:state.dumpBytes,filesVerifiedAfterRestore:835,restoredRehearsalRetained:true},
      preservation:{originalFilesModified:false,excludedContentsReadOrCopied:false,originalArloChanged:false,mainBusinessMetadataUnchanged:true,mainSiteCutover:false,accountBinding:false,dependenciesAdded:false,certificatesChanged:false,paidServicesCreated:false,modelRequests:0}};
    await writeFile(resolve(projectRoot,'integration/business/evidence/legacy-rehearsal-acceptance.json'),JSON.stringify(report,null,2)+'\n');
    state.finished=true;await save(statePath,state);console.log(JSON.stringify({passed:true,backup:835,imported:835,unresolvedGroups:11,isolationPairs:isolation.crossGroupPairs,rollback:true,restored:true,mainSiteCutover:false}));
  }finally{
    // Make the temporary inspection login unusable even after a failed check.
    if(state.readerCreated)await master.query('ALTER ROLE algoverse_rehearsal_reader NOLOGIN').catch(()=>{});
    if(client)client.release();if(dbPool)await dbPool.end();
    await master.query('select pg_advisory_unlock(73681943)').catch(()=>{});master.release();await masterPool.end();
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await main();}catch(e){console.error(JSON.stringify({failed:true,code:/^[A-Z0-9_]+$/.test(e.message)?e.message:'REHEARSAL_FAILED_PRIVATE_DETAILS_SUPPRESSED',sqlState:/^[0-9A-Z]{5}$/.test(e.code??'')?e.code:undefined}));process.exitCode=1;}
}
