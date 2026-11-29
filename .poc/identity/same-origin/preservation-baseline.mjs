// Metadata/public-config snapshot only. Never read private envs or Mongo records.
import { spawnSync } from 'node:child_process';
import { readFile,writeFile,stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const names=['algoverse-librechat-poc-api-1','algoverse-librechat-poc-mongodb-1','algoverse-librechat-poc-arlo-gateway-1'];
const format='{"id":{{json .Id}},"image":{{json .Image}},"name":{{json .Name}},"state":{{json .State.Status}},"startedAt":{{json .State.StartedAt}},"finishedAt":{{json .State.FinishedAt}},"restartCount":{{json .RestartCount}},"mounts":{{json .Mounts}}}';
const result=spawnSync('docker',['inspect','--format',format,...names],{encoding:'utf8',windowsHide:true,timeout:20000});
if(result.status!==0)throw new Error('Original container metadata unavailable; details suppressed');
const containers=result.stdout.trim().split('\n').map(line=>JSON.parse(line));
const files=['integration/arlo/librechat.yaml','integration/arlo/compose.yaml','.poc/librechat/runtime/librechat.yaml',
  'integration/arlo/nginx.conf','integration/arlo/shell/navigation.js','integration/arlo/shell/filter.conf',
  'src/app/page.tsx','src/app/home-editorial.css','src/lib/experimentEngines.ts','package.json','package-lock.json'];
const checksums={};
for(const path of files){try{checksums[path]=createHash('sha256').update(await readFile(new URL('../../../'+path,import.meta.url))).digest('hex');}catch(error){if(error.code!=='ENOENT')throw error;checksums[path]=null;}}
const privateEnv=await stat(new URL('../../librechat/runtime/.env',import.meta.url));
const current={checkedAt:new Date().toISOString(),containers,publicSourceChecksums:checksums,
  privateEnvironmentMetadata:{bytes:privateEnv.size,modifiedAt:privateEnv.mtime.toISOString(),contentRead:false},
  originalDatabaseRead:false,credentialValuesRead:false,fullDataIntegrityVerified:false};
const base=new URL('../evidence/arlo-preservation-baseline.json',import.meta.url);
if(process.argv.includes('--compare')){
  const baseline=JSON.parse(await readFile(base,'utf8'));
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  current.comparison={baselineAt:baseline.checkedAt,containersUnchanged:equal(containers,baseline.containers),
    publicSourceUnchanged:equal(checksums,baseline.publicSourceChecksums),privateEnvironmentMetadataUnchanged:equal(current.privateEnvironmentMetadata,baseline.privateEnvironmentMetadata)};
  await writeFile(new URL('../evidence/arlo-preservation-current.json',import.meta.url),JSON.stringify(current,null,2));
  console.log(JSON.stringify(current.comparison));
  if(Object.entries(current.comparison).some(([name,value])=>name.endsWith('Unchanged')&&value!==true))process.exitCode=1;
}else{
  // Exclusive create retains the first pre-test state rather than silently replacing it.
  await writeFile(base,JSON.stringify(current,null,2),{flag:'wx'});
  console.log(JSON.stringify({baselineSaved:true,originalContainers:containers.length,credentialValuesRead:false}));
}
