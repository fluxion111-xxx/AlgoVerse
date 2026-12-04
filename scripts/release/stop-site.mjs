import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { root } from '../dev-stack.mjs';

async function stop() {
  process.chdir(root);
  if (existsSync('.env')) process.loadEnvFile('.env');
  const port = Number(process.env.SITE_PORT || 3000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) throw Error('主站端口无效。');
  const file = join(root,'.algoverse-dev',port === 3000 ? 'launcher.lock' : 'launcher-'+port+'.lock');
  if (!existsSync(file)) { console.log('未找到本目录的 npm 主站进程。Docker 主站可使用 docker compose stop site。'); return; }
  const {pid,runId} = JSON.parse(readFileSync(file,'utf8'));
  if (!Number.isSafeInteger(pid) || pid <= 0 || typeof runId !== 'string') throw Error('无效的启动锁。');
  const health = await fetch('http://127.0.0.1:'+port+'/health',{redirect:'error',signal:AbortSignal.timeout(5000)});
  if (health.headers.get('x-algoverse-local-run') !== runId || (await health.json()).homepage !== 'copper') throw Error('端口上的服务与本目录不匹配。');
  if (process.platform === 'win32') {
    const children = spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
      'Get-CimInstance Win32_Process -Filter "ParentProcessId='+pid+'" | Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress'],{encoding:'utf8',windowsHide:true});
    if (children.status !== 0 || !children.stdout.trim()) throw Error('无法核对 Next.js 子进程。');
    const decoded=JSON.parse(children.stdout);
    const bin=resolve(root,'node_modules/next/dist/bin/next').toLowerCase();
    const candidates=[].concat(decoded).filter(p=>p.CommandLine?.toLowerCase().replaceAll('/','\\').includes(bin));
    if(candidates.length!==1) throw Error('未找到唯一的本目录 Next.js 主站进程，请在启动窗口按 Ctrl+C。');
    const result=spawnSync('taskkill.exe',['/PID',String(candidates[0].ProcessId),'/T','/F'],{windowsHide:true,stdio:'ignore'});
    if(result.status!==0) throw Error('未能结束指定的主站子进程。');
  } else process.kill(pid,'SIGTERM');
  console.log('已请求停止当前目录的 npm 主站，数据库继续运行。');
}
stop().catch(error=>{console.error(error.message);process.exitCode=1;});
