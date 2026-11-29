import { spawn, spawnSync } from 'node:child_process';
import { mkdir, open, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, services, serviceLabels, startupSummary, containerName, site, arlo, docker, preflight, composeArgs,
  inspectOriginal, validateOriginal, portAvailable, verifySite, request, waitFor, startArgs, ensureDocker, siteAdapter } from './dev-stack.mjs';

const args = process.argv.slice(2);
const starting = args.length === 0;
const status = Object.fromEntries(Object.keys(serviceLabels).map(service => [service, '未检查']));
const reused = '运行中（已复用）';
const started = '运行中（本次启动）';
let child, lock, cancelled = false, childEnded = false;
const stateDir = resolve(root, '.algoverse-dev');
const lockPath = resolve(stateDir, 'launcher.lock');
function stopChild() {
  if (!child?.pid || childEnded || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  else { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* Already exited. */ } }
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { cancelled = true; stopChild(); });
async function acquireLock(allowReuse) {
  await mkdir(stateDir, { recursive: true });
  try { lock = await open(lockPath, 'wx'); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const pid = Number(await readFile(lockPath, 'utf8'));
    if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error('启动锁异常。请检查 .algoverse-dev/launcher.lock。');
    try {
      process.kill(pid, 0);
      if (allowReuse) return false;
      throw new Error('已有一键启动在运行。');
    }
    catch (error) { if (error.code !== 'ESRCH') throw error; }
    await unlink(lockPath);
    lock = await open(lockPath, 'wx');
  }
  await lock.writeFile(String(process.pid));
  return true;
}

function observeContainers(containers) {
  for (const { service, state } of containers) {
    if (state === 'running') {
      if (![started, reused].includes(status[service])) status[service] = '运行中（待检查）';
    } else {
      status[service] = state === 'created' ? '未启动' : '已停止';
    }
  }
}

async function serviceReady(service) {
  if (service === 'mongodb') {
    docker(['exec', containerName(service), 'mongosh', '--quiet', '--eval', 'if (!db.adminCommand({ping:1}).ok) quit(1)']);
    return true;
  }
  if (service === 'arlo-gateway') return (await request(arlo + '/health')).ok;
  const response = await fetch('http://127.0.0.1:3087/api/auth/algoverse', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Algoverse-Local': '1' },
    body: JSON.stringify({ action: 'session' }), redirect: 'error', signal: AbortSignal.timeout(5000),
  });
  return response.ok && (await response.json()).user === null;
}

async function reuseStack() {
  console.log('检测到已有启动进程，正在核对服务…');
  await waitFor('已有服务', async () => {
    const containers = inspectOriginal();
    validateOriginal(containers);
    observeContainers(containers);
    const [siteCheck, ...checks] = await Promise.allSettled([
      verifySite(),
      ...services.map(service => {
        const container = containers.find(c => c.service === service);
        return container.state === 'running' && (service !== 'api' || container.unified) && serviceReady(service);
      }),
    ]);
    status.site = siteCheck.status === 'fulfilled' ? reused : '未就绪';
    for (const [index, check] of checks.entries()) {
      const service = services[index];
      if (check.status === 'fulfilled' && check.value) status[service] = reused;
      else if (status[service].startsWith('运行中')) status[service] = '未就绪';
    }
    return Object.values(status).every(value => value === reused);
  }, 120, () => cancelled);
}

async function main() {
  if (args.length > 1 || args.some(a => !['--check', '--stop', '--help'].includes(a))) throw new Error('支持 --check、--stop、--help。');
  if (args.includes('--help')) {
    console.log('npm run dev:all         启动主站与原阿洛\nnpm run dev:all:check   只读预检\nnpm run dev:all:stop    停止原阿洛，保留数据\nCtrl+C 停止本次主站；Docker 服务继续运行。'); return;
  }
  if (args.includes('--check')) {
    await preflight();
    console.log('预检通过。未启停服务。'); return;
  }
  if (!await acquireLock(starting)) {
    await reuseStack();
    console.log(startupSummary(status));
    return;
  }
  if (starting) await ensureDocker(() => cancelled);
  const { containers: before, env } = await preflight();
  if (args.includes('--stop')) {
    docker(composeArgs('stop', '--timeout', '30', 'arlo-gateway', 'api', 'mongodb'), env);
    console.log('原阿洛已停止。数据保留。'); return;
  }
  observeContainers(before);
  const launchSite = await portAvailable(3000);
  status.site = launchSite ? '未启动' : '端口已占用（待检查）';
  if (!launchSite) {
    await verifySite(false);
    status.site = reused;
  }
  let arloChanged = false;
  for (const service of services) {
    if (cancelled) throw new Error('启动已取消。');
    // Check the container IDs before using the original instances.
    const current = inspectOriginal(); validateOriginal(current);
    const c = current.find(c => c.service === service);
    if (c.id !== before.find(b => b.service === service).id) throw new Error('原容器在启动期间发生变化。');
    const startsNow = c.state !== 'running' || (service === 'api' && !c.unified);
    if (startsNow) console.log(`正在启动 ${serviceLabels[service]}…`);
    if (service === 'api' && !c.unified) {
      console.log('更新原 API 的启动配置。');
      docker(composeArgs('up', '-d', '--no-deps', '--force-recreate', '--no-build', '--pull', 'never', 'api'), env, 120000);
    } else if (c.state !== 'running') {
      const port = service === 'api' ? 3087 : service === 'arlo-gateway' ? 3088 : null;
      if (port && !await portAvailable(port)) throw new Error(`${port} 端口已占用。不会结束其他服务。`);
      docker(startArgs(service), env);
    }
    arloChanged ||= startsNow;
    if (service === 'arlo-gateway' && (arloChanged || !await serviceReady(service).catch(() => false))) {
      docker(['exec', c.name.slice(1), 'nginx', '-t'], env);
      docker(['exec', c.name.slice(1), 'nginx', '-s', 'reload'], env);
    }
    status[service] = '未就绪';
    await waitFor(serviceLabels[service], () => serviceReady(service), 120, () => cancelled);
    status[service] = startsNow ? started : reused;
  }
  if (cancelled) throw new Error('启动已取消。');
  let childExit;
  if (launchSite) {
    console.log('正在启动智算万象主站…');
    status.site = '未就绪';
    child = spawn(process.execPath, [resolve(root, 'node_modules/next/dist/bin/next'), 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', '3000'], {
      cwd: root, windowsHide: true, detached: process.platform !== 'win32', stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'development', NEXT_TELEMETRY_DISABLED: '1',
        ALGOVERSE_UNIFIED_LOCAL: 'true', ALGOVERSE_IDENTITY_ENABLED: 'false', ALGOVERSE_BUSINESS_STORAGE: 'file',
        ALGOVERSE_ARLO_BACKEND: 'librechat', LIBRECHAT_PUBLIC_URL: arlo },
    });
    childExit = new Promise(resolve => {
      child.once('error', () => { childEnded = true; resolve(1); });
      child.once('exit', code => { childEnded = true; resolve(code ?? (cancelled ? 0 : 1)); });
    });
    await waitFor('主站', async () => {
      const response = await request(site + '/api/identity', 15000);
      return [200, 401].includes(response.status);
    }, 120, () => cancelled || childEnded);
  }
  await verifySite();
  status.site = launchSite ? started : reused;
  const after = inspectOriginal(); validateOriginal(after);
  observeContainers(after);
  if (after.some(container => container.state !== 'running')) throw new Error('有服务在启动期间停止。');
  const stable = before.every(b => {
    const a = after.find(c => c.service === b.service);
    return a.image === b.image && (b.service === 'api' ? a.unified : a.id === b.id) &&
      b.mounts.filter(m => m.Destination !== siteAdapter).every(m =>
        a.mounts.some(current => current.Type === m.Type && current.Name === m.Name &&
          current.Destination === m.Destination && current.Source === m.Source));
  });
  if (!stable) throw new Error('原镜像或数据挂载不匹配。');
  await writeFile(resolve(stateDir, 'startup-last.json'), JSON.stringify({ checkedAt: new Date().toISOString(),
    project: 'algoverse-librechat-poc', site, arlo, reusedSite: !launchSite, originalDataMountsPreserved: stable,
    containers: after.map(({ id, name, image, state, mounts }) => ({ id, name, image, state, mounts })),
    modelRequests: 0, migrationsRun: false, certificateChanges: false, dependenciesInstalled: false, unifiedIdentityCutover: true }, null, 2));
  console.log(startupSummary(status));
  if (childExit) {
    console.log('\nCtrl+C 停止本次主站');
    const code = await childExit;
    if (code && !cancelled) process.exitCode = code;
  }
}
try { await main(); }
catch (error) {
  if (child) status.site = '启动未完成';
  if (starting) console.error(startupSummary(status));
  console.error(error.message);
  process.exitCode = cancelled ? 130 : 1;
}
finally {
  stopChild();
  if (lock) { await lock.close(); await unlink(lockPath).catch(() => {}); }
}
