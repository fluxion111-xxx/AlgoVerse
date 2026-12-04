import { spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { parseEnv } from 'node:util';
import { link, mkdir, open, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, services, serviceLabels, startupSummary, containerName, site, arlo, docker, preflight, composeArgs,
  inspectOriginal, validateOriginal, portAvailable, verifyDevRun, verifySite, request, waitFor, startArgs, ensureDocker,
  siteAdapter, resourceContainer, resourceDatabaseState, bridgeReady, bridgeTokenTarget, originalBridgeFile } from './dev-stack.mjs';

const args = process.argv.slice(2);
const production = args.includes('--production');
const starting = args.length === 0 || production;
const status = Object.fromEntries(Object.keys(serviceLabels).map(service => [service, '未检查']));
const reused = '运行中（已复用）';
const started = '运行中（本次启动）';
let child, lock, bridgeToken, cancelled = false, childEnded = false;
const stateDir = resolve(root, '.algoverse-dev');
const lockPath = resolve(stateDir, 'launcher.lock');
const runId = randomUUID();

async function legacyBridgeToken() {
  try { return await readFile(originalBridgeFile, 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  await mkdir(stateDir, { recursive: true });
  const candidate = `${originalBridgeFile}.${randomUUID()}`;
  await writeFile(candidate, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  try { await link(candidate, originalBridgeFile); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  finally { await unlink(candidate); }
  return readFile(originalBridgeFile, 'utf8');
}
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
    let contents = await readFile(lockPath, 'utf8');
    // A concurrent launcher can see the file immediately after exclusive creation.
    if (!contents) {
      await new Promise(resolve => setTimeout(resolve, 100));
      contents = await readFile(lockPath, 'utf8');
    }
    const previous = JSON.parse(contents);
    const pid = typeof previous === 'number' ? previous : previous?.pid;
    if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error('启动锁异常。请检查 .algoverse-dev/launcher.lock。');
    try {
      process.kill(pid, 0);
    }
    catch (error) {
      if (error.code !== 'ESRCH') throw error;
      await unlink(lockPath);
      return acquireLock(allowReuse);
    }
    if (!allowReuse) throw new Error('主站仍在运行。请先在启动它的窗口按 Ctrl+C。');
    if (typeof previous.runId !== 'string') throw new Error('旧启动器仍在运行。请先在启动它的窗口按 Ctrl+C，再运行 npm run dev。');
    return previous.runId;
  }
  await lock.writeFile(JSON.stringify({ pid: process.pid, runId }));
  return null;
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
  return bridgeReady(3087, bridgeToken);
}

async function requireIPv6PortFree() {
  if (!await portAvailable(3000, '::1')) throw new Error('IPv6 的 3000 端口已被占用。请关闭对应进程，再运行 npm run dev。');
}

async function syncNavigation() {
  const { publicNavigation } = await import('../integration/arlo/build-navigation.mjs');
  const served = async () => {
    const response = await request(arlo + '/login', 15000);
    const settings = await request(arlo + '/c/new?av_settings=profile', 15000);
    return response.ok && (await response.text()).includes(publicNavigation) &&
      settings.headers.get('content-security-policy')?.includes("frame-ancestors 'self' " + site);
  };
  if (await served()) return;
  docker(['exec', containerName('arlo-gateway'), 'nginx', '-t']);
  docker(['exec', containerName('arlo-gateway'), 'nginx', '-s', 'reload']);
  await waitFor('阿洛公共导航', served, 30, () => cancelled);
}

async function reuseStack(existingRunId) {
  console.log('检测到已有启动进程，正在核对服务…');
  await requireIPv6PortFree();
  await waitFor('当前工作区的主站', () => verifyDevRun(existingRunId), 120, () => cancelled);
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
    status.resources = resourceDatabaseState() === 'running' && siteCheck.status === 'fulfilled' ? reused : '未就绪';
    return Object.values(status).every(value => value === reused);
  }, 120, () => cancelled);
}

async function main() {
  if (args.length > 1 || args.some(a => !['--check', '--stop', '--services', '--production', '--help'].includes(a))) throw new Error('启动参数无效。');
  if (args.includes('--help')) {
    console.log('npm run dev             启动主站、原阿洛和知识库\nnpm run dev:all:check   只读预检\nnpm run dev:all:stop    停止原阿洛，保留数据\nCtrl+C 停止本次主站，Docker 服务继续运行。'); return;
  }
  if (args.includes('--check')) {
    await preflight();
    resourceDatabaseState();
    console.log('预检通过。未启停服务。'); return;
  }
  const existingRunId = args.includes('--services') ? null : await acquireLock(starting);
  if (existingRunId) {
    bridgeToken = (await readFile(originalBridgeFile, 'utf8')).trim();
    const current = await (await request(site + '/health')).json();
    if (current.mode !== (production ? 'production' : 'development')) throw new Error('已有另一种启动模式占用 3000。请在对应 CMD 按 Ctrl+C，再切换模式。');
    await reuseStack(existingRunId);
    await syncNavigation();
    console.log(startupSummary(status));
    return;
  }
  if (starting) {
    console.log(`主站源码：${root}`);
    await requireIPv6PortFree();
    if (!await portAvailable(3000)) throw new Error('3000 端口已被其他服务占用。请在旧窗口按 Ctrl+C，或用 netstat -ano 查到占用进程后关闭它，再运行 npm run dev。');
    await ensureDocker(() => cancelled);
  }
  const { containers: before, env } = await preflight();
  if (args.includes('--stop')) {
    docker(composeArgs('stop', '--timeout', '30', 'arlo-gateway', 'api', 'mongodb'), env);
    console.log('原阿洛已停止。数据保留。'); return;
  }
  bridgeToken = (await legacyBridgeToken()).trim();
  if (!/^[a-f0-9]{64}$/.test(bridgeToken)) throw new Error('原阿洛内部桥令牌无效。');
  observeContainers(before);
  const resourcesAlreadyRunning = resourceDatabaseState() === 'running';
  if (!resourcesAlreadyRunning) {
    console.log('正在启动现有知识库 PostgreSQL…');
    if (!await portAvailable(35433)) throw new Error('知识库 PostgreSQL 的 35433 端口已占用。');
    docker(['start', resourceContainer]);
  }
  await waitFor(serviceLabels.resources, () => {
    docker(['exec', resourceContainer, 'pg_isready', '-q', '-h', '127.0.0.1', '-U', 'algoverse_resources_admin', '-d', 'algoverse_resources']);
    return true;
  }, 120, () => cancelled);
  status.resources = resourcesAlreadyRunning ? reused : started;
  let arloChanged = false;
  for (const service of services) {
    if (cancelled) throw new Error('启动已取消。');
    // Check the container IDs before using the original instances.
    const current = inspectOriginal(); validateOriginal(current);
    const c = current.find(c => c.service === service);
    if (c.id !== before.find(b => b.service === service).id) throw new Error('原容器在启动期间发生变化。');
    const needsBridge = service === 'api' && (!c.unified || !c.mounts.some(mount => mount.Destination === bridgeTokenTarget));
    const startsNow = c.state !== 'running' || needsBridge;
    if (startsNow) console.log(`正在启动 ${serviceLabels[service]}…`);
    if (needsBridge) {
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
  if (args.includes('--services')) return;
  const reader = process.env.ALGOVERSE_RESOURCE_READ_URL || parseEnv(await readFile(resolve(root, '.env.development.local'), 'utf8')).ALGOVERSE_RESOURCE_READ_URL;
  if (!reader) throw new Error('原知识库缺少只读连接 ALGOVERSE_RESOURCE_READ_URL。');
  console.log('正在启动智算万象主站…');
  status.site = '未就绪';
  child = spawn(process.execPath, [resolve(root, 'node_modules/next/dist/bin/next'), ...(production ? ['start'] : ['dev', '--webpack']), '--hostname', '127.0.0.1', '--port', '3000'], {
    cwd: root, windowsHide: true, detached: process.platform !== 'win32', stdio: 'inherit',
    env: { ...process.env, NODE_ENV: production ? 'production' : 'development', NEXT_TELEMETRY_DISABLED: '1', ALGOVERSE_RESOURCE_READ_URL: reader,
      ALGOVERSE_NEXT_DIST_DIR: 'main', ALGOVERSE_LOCAL_RUN_ID: runId,
      ALGOVERSE_UNIFIED_LOCAL: 'true', ALGOVERSE_IDENTITY_ENABLED: 'false', ALGOVERSE_BUSINESS_STORAGE: 'file',
      ALGOVERSE_ARLO_BACKEND: 'librechat', LIBRECHAT_PUBLIC_URL: arlo,
      ALGOVERSE_ARLO_BRIDGE_TOKEN: bridgeToken },
  });
  const childExit = new Promise(resolve => {
    child.once('error', () => { childEnded = true; resolve(1); });
    child.once('exit', code => { childEnded = true; resolve(code ?? (cancelled ? 0 : 1)); });
  });
  await waitFor('当前工作区的主站', () => verifyDevRun(runId), 120, () => cancelled || childEnded);
  await requireIPv6PortFree();
  await verifySite();
  await syncNavigation();
  status.site = started;
  const after = inspectOriginal(); validateOriginal(after);
  observeContainers(after);
  if (after.some(container => container.state !== 'running')) throw new Error('有服务在启动期间停止。');
  const stable = before.every(b => {
    const a = after.find(c => c.service === b.service);
    return a.image === b.image && (b.service === 'api' ? a.unified : a.id === b.id) &&
      b.mounts.filter(m => ![siteAdapter, bridgeTokenTarget].includes(m.Destination)).every(m =>
        a.mounts.some(current => current.Type === m.Type && current.Name === m.Name &&
          current.Destination === m.Destination && current.Source === m.Source));
  });
  if (!stable) throw new Error('原镜像或数据挂载不匹配。');
  await writeFile(resolve(stateDir, 'startup-last.json'), JSON.stringify({ checkedAt: new Date().toISOString(),
    project: 'algoverse-librechat-poc', source: root, site, arlo, reusedSite: false, originalDataMountsPreserved: stable,
    containers: after.map(({ id, name, image, state, mounts }) => ({ id, name, image, state, mounts })),
    modelRequests: 0, migrationsRun: false, certificateChanges: false, dependenciesInstalled: false, unifiedIdentityCutover: true }, null, 2));
  console.log(startupSummary(status));
  console.log('\nCtrl+C 停止本次主站');
  const code = await childExit;
  if (code && !cancelled) process.exitCode = code;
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
