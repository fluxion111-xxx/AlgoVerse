// Opt-in fresh-data preview. The original :3000 site and its storage stay intact.
import { spawn, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { settings, connection, businessDb } from './business-db.mjs';
import { root, docker, preflight, services, inspectOriginal, validateOriginal, startArgs, request, waitFor, portAvailable, ensureDocker } from './dev-stack.mjs';
let child, ended=false, stopping=false;
function stop(){stopping=true;if(!child?.pid||ended)return;
  if(process.platform==='win32')spawnSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});
  else try{process.kill(-child.pid,'SIGTERM');}catch{}
}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
try {
  if(!await portAvailable(3500))throw new Error('3500 端口已占用。未结束现有服务。');
  await ensureDocker(()=>stopping);
  const config=await settings();
  await businessDb('up');
  await businessDb('check'); // Never runs schema changes from a dev launcher.
  const {env}=await preflight();
  for(const service of services){
    const c=inspectOriginal();validateOriginal(c);
    if(c.find(x=>x.service===service).state!=='running')docker(startArgs(service),env);
    await waitFor(service,async()=>{
      if(service==='mongodb'){docker(['exec','algoverse-librechat-poc-mongodb-1','mongosh','--quiet','--eval','if (!db.adminCommand({ping:1}).ok) quit(1)']);return true;}
      return (await request(`http://127.0.0.1:${service==='api'?3087:3088}/health`)).ok;
    },120,()=>stopping);
  }
  await waitFor('原阿洛',async()=>(await request('http://127.0.0.1:3088/health')).ok,120,()=>stopping);
  child=spawn(process.execPath,[resolve(root,'node_modules/next/dist/bin/next'),'dev','--hostname','127.0.0.1','--port','3500'],{
    cwd:root,windowsHide:true,detached:process.platform!=='win32',stdio:'inherit',env:{...process.env,NODE_ENV:'development',NEXT_TELEMETRY_DISABLED:'1',
      ALGOVERSE_NEXT_DIST_DIR:'business',ALGOVERSE_BUSINESS_STORAGE:'postgres',ALGOVERSE_BUSINESS_DATABASE_URL:connection(config),
      ALGOVERSE_ARLO_BACKEND:'librechat',LIBRECHAT_PUBLIC_URL:'http://localhost:3088'} });
  const exit=new Promise(resolve=>{child.once('exit',code=>{ended=true;resolve(code??0);});child.once('error',()=>{ended=true;resolve(1);});});
  console.log('业务库预览：http://127.0.0.1:3500\n当前 3000 主站与旧数据保留。\n本入口使用独立 PostgreSQL。');
  process.exitCode=await exit;
}catch{console.error('业务预览未启动。请检查 business:prepare/up/migrate/check 和端口；未修改旧存储。');process.exitCode=1;}
finally{stop();}
