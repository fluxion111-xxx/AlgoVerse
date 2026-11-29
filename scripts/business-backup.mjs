// User-approved 835-file backup only. Excluded files are stat'ed, never copied.
import { mkdir,readFile,writeFile,lstat,access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { projectRoot } from './business-db.mjs';
import { inventory,assertApproved,backupFiles,verifyBackup,contained,sha } from './business-rehearsal-lib.mjs';
import { inspectOriginal } from './dev-stack.mjs';

export const privateRoot=resolve(projectRoot,'integration/business/.private');
export async function privateAcl(path) {
  if(process.platform==='win32'){
    const r=spawnSync('powershell.exe',['-NoProfile','-File',resolve(projectRoot,'scripts/Check-BusinessBackupAcl.ps1'),'-Path',path],{encoding:'utf8',windowsHide:true,timeout:10000});
    if(r.status!==0)throw new Error('BACKUP_ACL_NOT_RESTRICTED');
  }else if((await lstat(path)).mode&0o077)throw new Error('BACKUP_MODE_NOT_RESTRICTED');
}
export async function protectedSnapshot(){
  const paths=['src/app/page.tsx','src/app/home-editorial.css','src/lib/experimentEngines.ts','package.json','package-lock.json',
    'integration/arlo/librechat.yaml','integration/arlo/nginx.conf','integration/arlo/compose.yaml',
    'src/lib/server/experimentRecords.ts','src/lib/server/businessDatabase.ts','src/lib/server/businessIdentity.ts'];
  const hashes={};for(const path of paths)hashes[path]=sha(await readFile(resolve(projectRoot,path)));
  return {hashes,arlo:inspectOriginal()};
}
export async function createApprovedBackup(){
  await privateAcl(privateRoot);
  const source=resolve(projectRoot,'.algoverse-data'),found=await inventory(source);assertApproved(found);
  const parent=resolve(privateRoot,'legacy-rehearsal');await mkdir(parent,{recursive:true,mode:0o700});await privateAcl(parent);
  const batchName='rehearsal-'+new Date().toISOString().replace(/[-:.]/g,'').replace(/\d{3}Z$/,'Z')+'-'+randomUUID().slice(0,8);
  const batch=contained(parent,resolve(parent,batchName));await mkdir(batch,{mode:0o700});await privateAcl(batch);
  const before=await protectedSnapshot();
  await writeFile(resolve(batch,'protected-before.json'),JSON.stringify(before,null,2),{flag:'wx',mode:0o600});
  const manifest=await backupFiles(source,batch,found);
  await writeFile(resolve(batch,'manifest.json'),JSON.stringify(manifest,null,2),{flag:'wx',mode:0o600});
  await verifyBackup(source,batch,manifest);
  const control={batch:batchName,batchId:randomUUID(),approval:'User explicitly approved only the 835 classified business files; no account binding or main-site cutover.',manifestSha256:manifest.manifestSha256};
  await writeFile(resolve(batch,'control.json'),JSON.stringify(control,null,2),{flag:'wx',mode:0o600});
  await writeFile(resolve(privateRoot,'latest-rehearsal.json'),JSON.stringify({batch:batchName}),{mode:0o600});
  console.log(JSON.stringify({backupVerified:true,files:manifest.files.length,owners:11,excluded:138,batch:batchName,bytes:manifest.files.reduce((n,f)=>n+f.bytes,0)}));
  return {batch,manifest,control};
}
export async function sealedBackup(){
  const latest=JSON.parse(await readFile(resolve(privateRoot,'latest-rehearsal.json'),'utf8'));
  if(!/^rehearsal-\d{8}T\d{6}Z-[a-f0-9]{8}$/.test(latest.batch))throw new Error('INVALID_BACKUP_BATCH');
  const batch=contained(resolve(privateRoot,'legacy-rehearsal'),resolve(privateRoot,'legacy-rehearsal',latest.batch));
  await privateAcl(batch);const manifest=JSON.parse(await readFile(resolve(batch,'manifest.json'),'utf8'));
  const control=JSON.parse(await readFile(resolve(batch,'control.json'),'utf8'));
  if(control.batch!==latest.batch||control.manifestSha256!==manifest.manifestSha256)throw new Error('BACKUP_CONTROL_MISMATCH');
  await verifyBackup(resolve(projectRoot,'.algoverse-data'),batch,manifest);
  return {batch,manifest,control};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await createApprovedBackup();}catch(e){console.error(/^[A-Z0-9_]+$/.test(e.message)?e.message:'BACKUP_FAILED_PRIVATE_DETAILS_SUPPRESSED');process.exitCode=1;}
}
