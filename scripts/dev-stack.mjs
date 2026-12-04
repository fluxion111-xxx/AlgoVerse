// Orchestration only. Never reads user records, credentials or private env files.
import { spawnSync } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import net from 'node:net';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const project = 'algoverse-librechat-poc';
export const site = 'http://localhost:3000';
export const arlo = 'http://localhost:3088';
const resourceProject = 'algoverse-resources';
const resourceMount = '/var/lib/postgresql/data';
export const resourceContainer = `${resourceProject}-postgres-1`;
export const images = {
  api: 'sha256:4a3967a47031c1fdba8302a6a341be7671101e40b617f7934ba25aac69fcea2b',
  mongodb: 'sha256:098862b1339f031900ca66cf8fef799e616d6324fa41b9a263f2ec899552c1ef',
  'arlo-gateway': 'sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3',
};
export const services = ['mongodb', 'api', 'arlo-gateway'];
export const serviceLabels = {
  site: '智算万象主站',
  'arlo-gateway': '阿洛网关',
  api: 'LibreChat API',
  mongodb: 'MongoDB',
  resources: '知识库 PostgreSQL',
};
export function startupSummary(status) {
  return [
    '智算万象 · 本地服务',
    `  主站           ${site}`,
    `  AI 助教        ${site}/ai-tutor`,
    `  阿洛直达       ${arlo}`,
    '',
    '服务状态',
    ...Object.entries(serviceLabels).map(([service, label]) => `  ${label} · ${status[service]}`),
  ].join('\n');
}
export const containerName = service => `${project}-${service}-1`;
export const siteAdapter = '/app/algoverse-site.cjs';
export const bridgeTokenTarget = '/run/bridge/token';
export const originalBridgeFile = resolve(root, '.algoverse-dev/arlo-bridge-token');
export const siteCommand = ['node', '--require', siteAdapter, 'api/server/index.js'];
export const volumes = {
  mongodb: { '/data/db': `${project}_mongo-data` },
  api: { '/app/data': `${project}_app-data`, '/app/uploads': `${project}_uploads`,
    '/app/client/public/images': `${project}_images`, '/app/logs': `${project}_logs` },
};
export function hostPath(path) {
  return path.replaceAll('\\', '/').replace(/^\/run\/desktop\/mnt\/host\/([a-z])\//i, '$1:/').replace(/\/$/, '').toLowerCase();
}
const inspectFormat = '{"id":{{json .Id}},"name":{{json .Name}},"image":{{json .Image}},"mounts":{{json .Mounts}},"networkNames":{{json .NetworkSettings.Networks}},"ports":{{json .HostConfig.PortBindings}},"project":{{json (index .Config.Labels "com.docker.compose.project")}},"service":{{json (index .Config.Labels "com.docker.compose.service")}},"state":{{json .State.Status}},"unified":{{eq (json .Config.Cmd) (json (split "node --require /app/algoverse-site.cjs api/server/index.js" " "))}},"publicEnv":[""{{range .Config.Env}}{{if or (eq . "CONFIG_PATH=/app/arlo.yaml") (eq . "MONGO_URI=mongodb://mongodb:27017/LibreChatPOC") (eq . "DOMAIN_CLIENT=http://localhost:3088") (eq . "ALLOW_SOCIAL_LOGIN=false")}},{{json .}}{{end}}{{end}}]}';

export function engineCommand(env = process.env) {
  const value = env.ALGOVERSE_CONTAINER_ENGINE || 'docker';
  if (!['docker', 'podman'].includes(value)) throw Error('容器引擎只能设为 docker 或 podman。');
  return value;
}
export function docker(args, env = process.env, timeout = 45000) {
  // Capture errors; Compose can include private env values in diagnostics.
  const result = spawnSync(engineCommand(env), args, { cwd: root, env, encoding: 'utf8', windowsHide: true,
    timeout, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error('容器引擎操作失败。请检查引擎、Compose、权限及端口。未输出私密配置。');
  return result.stdout.trim();
}
export function inspectOriginal(run = docker) {
  const output = run(['inspect', '--format', inspectFormat, ...services.map(containerName)]);
  try { return output.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line)); }
  catch { throw new Error('无法识别原容器。'); }
}
export function validateOriginal(containers, workspace = root) {
  if (containers.length !== services.length) throw new Error('原容器不完整。不会新建空实例。');
  for (const service of services) {
    const c = containers.find(c => c.name === '/' + containerName(service));
    if (!c || c.project !== project || c.service !== service || c.image !== images[service]) throw new Error('原实例或镜像不匹配。');
    if (!['running', 'exited', 'created'].includes(c.state)) throw new Error('原容器状态异常。');
    if (!c.networkNames?.[`${project}_poc`] || Object.keys(c.networkNames).length !== 1) throw new Error('原网络不匹配。');
    for (const [dest, name] of Object.entries(volumes[service] ?? {})) {
      const mount = c.mounts.find(m => m.Destination === dest);
      if (mount?.Type !== 'volume' || mount.Name !== name) throw new Error('原数据卷不匹配。');
    }
    const ports = Object.entries(c.ports ?? {}).flatMap(([target, bindings]) => (bindings ?? []).map(b => ({ target, ...b })));
    const expected = service === 'api' ? ['3080/tcp', '3087'] : ['80/tcp', '3088'];
    if (service === 'mongodb' ? ports.length !== 0 : ports.length !== 1 || ports[0].target !== expected[0] || ports[0].HostPort !== expected[1] || ports[0].HostIp !== '127.0.0.1') throw new Error('原端口映射不匹配。');
  }
  const api = containers.find(c => c.service === 'api');
  const expectedBinds = {
    '/app/arlo.yaml': 'integration/arlo/librechat.yaml', '/app/librechat.yaml': '.poc/librechat/runtime/librechat.yaml',
  };
  if (api.unified) expectedBinds[siteAdapter] = 'integration/arlo/site.cjs';
  if (api.mounts.some(mount => mount.Destination === bridgeTokenTarget)) {
    expectedBinds[bridgeTokenTarget] = '.algoverse-dev/arlo-bridge-token';
  }
  const gateway = containers.find(c => c.service === 'arlo-gateway');
  const gatewayBinds = { '/etc/nginx/nginx.conf': 'integration/arlo/nginx.conf',
    '/etc/nginx/arlo-navigation-filter.conf': 'integration/arlo/shell/filter.conf',
    '/usr/share/nginx/algoverse': 'integration/arlo/shell', '/usr/share/nginx/html/arlo.css': 'integration/arlo/arlo.css' };
  for (const [container, binds] of [[api, expectedBinds], [gateway, gatewayBinds]]) {
    for (const [dest, path] of Object.entries(binds)) {
      const mount = container.mounts.find(m => m.Destination === dest);
      if (mount?.Type !== 'bind' || mount.RW !== false || hostPath(mount.Source) !== hostPath(resolve(workspace, path))) throw new Error('配置挂载不属于当前项目。');
    }
  }
  for (const required of ['CONFIG_PATH=/app/arlo.yaml', 'MONGO_URI=mongodb://mongodb:27017/LibreChatPOC',
    'DOMAIN_CLIENT=http://localhost:3088', 'ALLOW_SOCIAL_LOGIN=false']) {
    if (!api.publicEnv?.includes(required)) throw new Error('原完整阿洛配置不匹配。不会切换认证实例。');
  }
  const config = containers.find(c => c.service === 'mongodb').mounts.find(m => m.Destination === '/data/configdb');
  if (config?.Type !== 'volume' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(config.Name)) throw new Error('原 Mongo 配置卷缺失。');
  return config.Name;
}
export function composeArgs(...args) {
  return ['compose', '--project-name', project, '-f', resolve(root, 'compose.original.yaml'), ...args];
}
export function validateCompose(config, configVolume) {
  if (config.name !== project || Object.keys(config.services).sort().join() !== [...services].sort().join()) throw new Error('Compose 包含非原阿洛服务。');
  for (const [service, digest] of Object.entries(images)) {
    if (!config.services[service].image?.endsWith('@' + digest) || config.services[service].build) throw new Error('Compose 镜像不匹配。');
    if (config.services[service].environment?.P2A_SESSION_GUARD) throw new Error('拒绝测试实例配置。');
  }
  const expectedVolumes = { 'mongo-data': `${project}_mongo-data`, 'mongo-config': configVolume,
    'app-data': `${project}_app-data`, uploads: `${project}_uploads`, images: `${project}_images`, logs: `${project}_logs` };
  for (const [key, name] of Object.entries(expectedVolumes)) {
    if (config.volumes?.[key]?.external !== true || config.volumes[key].name !== name) throw new Error('Compose 必须使用原外部卷。');
  }
  if (config.networks?.poc?.external !== true || config.networks.poc.name !== `${project}_poc`) throw new Error('Compose 必须复用原网络。');
  const api = config.services.api;
  const adapter = api.volumes?.find(v => v.target === siteAdapter);
  const bridge = api.volumes?.find(v => v.target === bridgeTokenTarget);
  if (JSON.stringify(api.command) !== JSON.stringify(siteCommand) || adapter?.type !== 'bind' ||
      !adapter.read_only || hostPath(adapter.source) !== hostPath(resolve(root, 'integration/arlo/site.cjs')) ||
      bridge?.type !== 'bind' || !bridge.read_only || hostPath(bridge.source) !== hostPath(originalBridgeFile)) {
    throw new Error('统一账号配置未挂接到原阿洛。');
  }
}

export async function bridgeReady(port, token) {
  if (!/^[a-f0-9]{64}$/.test(token ?? '')) return false;
  const response = await fetch(`http://127.0.0.1:${port}/api/auth/algoverse`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Algoverse-Bridge-Token': token },
    body: '{"action":"session"}', redirect: 'error', signal: AbortSignal.timeout(5000),
  });
  return response.ok && (await response.json()).user === null;
}
export async function preflight(run = docker) {
  for (const path of ['.poc/librechat/runtime/.env', 'node_modules/next/dist/bin/next',
    'integration/arlo/shell/filter.conf', 'integration/arlo/shell/locale.conf', 'integration/arlo/shell/locale-filter.conf',
    'integration/arlo/shell/default-language.conf', 'integration/arlo/shell/navigation.js', 'integration/arlo/site.cjs']) {
    try { await access(resolve(root, path)); } catch { throw new Error('缺少本机配置或已安装依赖。请查看 DEV-ALL.md；不会自动安装或生成凭据。'); }
  }
  const yaml = await readFile(resolve(root, 'integration/arlo/librechat.yaml'), 'utf8');
  if (yaml.includes('P2A-No-Inference') || !['name: DeepSeek', 'name: DashScope-Beijing', 'deepseek-flash', 'qwen3.8-flash', 'user_provided'].every(s => yaml.includes(s))) throw new Error('原模型配置不完整。');
  const version = run(['compose', 'version', '--short']).replace(/^v/, '').split('.').map(Number);
  if (version[0] < 2 || version[0] === 2 && version[1] < 20 || !Number.isFinite(version[0])) throw new Error('需要支持 include 的 Compose。不会自动升级。');
  const containers = inspectOriginal(run);
  const configVolume = validateOriginal(containers);
  const env = { ...process.env, ALGOVERSE_PROJECT_ROOT: root.replaceAll('\\', '/').replace(/\/$/, ''), ALGOVERSE_MONGO_CONFIG_VOLUME: configVolume };
  run(['volume', 'inspect', '--format', '{{.Name}}', ...new Set(containers.flatMap(c => c.mounts.filter(m => m.Type === 'volume').map(m => m.Name)))], env);
  run(['network', 'inspect', '--format', '{{.Name}}', `${project}_poc`], env);
  const config = JSON.parse(run(composeArgs('config', '--format', 'json', '--no-env-resolution'), env));
  validateCompose(config, configVolume);
  return { containers, env };
}
export function resourceDatabaseState(run = docker) {
  const format = '{"project":{{json (index .Config.Labels "com.docker.compose.project")}},"service":{{json (index .Config.Labels "com.docker.compose.service")}},"state":{{json .State.Status}},"ports":{{json .HostConfig.PortBindings}},"mounts":{{json .Mounts}}}';
  const database = JSON.parse(run(['inspect', '--format', format, resourceContainer]));
  const ports = database.ports?.['5432/tcp'];
  if (database.project !== resourceProject || database.service !== 'postgres' ||
      !['running', 'exited', 'created'].includes(database.state) ||
      ports?.length !== 1 || ports[0].HostIp !== '127.0.0.1' || ports[0].HostPort !== '35433' ||
      !database.mounts?.some(mount => mount.Type === 'volume' && mount.Name === `${resourceProject}_resource-data` && mount.Destination === resourceMount)) {
    throw new Error('现有知识库容器、端口或数据卷不匹配。');
  }
  return database.state;
}
export async function portAvailable(port, host = '127.0.0.1') {
  return await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', err => {
      if (err.code === 'EADDRINUSE') resolve(false);
      else if (host === '::1' && ['EADDRNOTAVAIL', 'EAFNOSUPPORT'].includes(err.code)) resolve(true);
      else reject(err);
    });
    server.listen(port, host, () => server.close(() => resolve(true)));
  });
}
export async function request(url, timeout = 5000) {
  return fetch(url, { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(timeout), headers: { 'User-Agent': 'AlgoVerse-Startup/1.0' } });
}
export async function verifyDevRun(runId, fetchRequest = request) {
  const health = await fetchRequest(site + '/health');
  return health.ok && health.headers.get('X-Algoverse-Local-Run') === runId;
}
export async function verifySite(fetchRequest = request) {
  const home = await fetchRequest(site, 15000);
  const html = await home.text();
  const knownHome = html.includes('data-homepage="copper"');
  if (!home.ok || !knownHome || !html.includes('data-site-navigation="2"') || !html.includes('href="/experiments"') || !html.includes('href="/knowledge"')) {
    throw new Error('3000 端口未提供智算万象首页及统一导航。');
  }
  const identity = await fetchRequest(site + '/api/identity', 15000);
  const data = await identity.json();
  if (identity.status !== 200 || data.enabled !== true || data.nativeOrigin !== arlo) {
    throw new Error('主站未连上原阿洛认证。');
  }
  const entry = await fetchRequest(site + '/ai-tutor', 15000);
  if (!entry.ok || !(await entry.text()).includes('登录后聊天')) throw new Error('主站游客入口未就绪。');
  const catalog = await fetchRequest(site + '/api/resources?size=1', 15000);
  if (!catalog.ok || !Array.isArray((await catalog.json()).resources)) {
    throw new Error('知识库未就绪。请检查现有 PostgreSQL 和本机资源库只读连接。');
  }
}
export async function waitFor(label, check, seconds = 120, cancelled = () => false) {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    if (cancelled()) throw new Error('启动已取消。');
    try { if (await check()) return; } catch { /* Readiness can lag startup. */ }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error(label + '就绪超时。容器和数据保留。');
}
export async function ensureDocker(cancelled = () => false) {
  if (engineCommand() === 'podman') {
    try {
      if (docker(['info', '--format', '{{.Host.OS}}'], process.env, 8000) !== 'linux') throw Error();
      docker(['compose', 'version'], process.env, 8000);
    } catch {
      throw Error('Podman 未就绪。请启动 Linux machine 并安装 Compose provider。');
    }
    return;
  }
  let os;
  try { os = docker(['info', '--format', '{{.OSType}}'], process.env, 5000); }
  catch {
    if (process.platform !== 'win32') throw new Error('请先启动 Docker 引擎。');
    console.log('正在启动已安装的 Docker Desktop…');
    docker(['desktop', 'start', '--detach']);
    await waitFor('Docker Desktop', () => docker(['info', '--format', '{{.OSType}}'], process.env, 5000) === 'linux', 90, cancelled);
    os = 'linux';
  }
  if (os !== 'linux') throw new Error('需要 Docker Linux 容器。不会更改系统配置。');
}
export function startArgs(service) {
  if (!services.includes(service)) throw new Error('Unknown service');
  return composeArgs('up', '-d', '--no-deps', '--no-recreate', '--no-build', '--pull', 'never', service);
}
