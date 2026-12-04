import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { registerHooks } from 'node:module';
import { root, project, services, images, volumes, containerName, validateOriginal,
  validateCompose, startArgs, verifyDevRun, verifySite, site, arlo, startupSummary, siteAdapter, siteCommand,
  resourceContainer, resourceDatabaseState, bridgeTokenTarget, originalBridgeFile } from '../scripts/dev-stack.mjs';

test('loopback canonicalization preserves the cookie-bearing Server Action result request', async (t) => {
  const resolver = registerHooks({ resolve(id, context, next) {
    if (id === './lib/localHeaders') return next(id + '.ts', context);
    return next(id === 'next/server' ? 'next/server.js' : id, context);
  } });
  t.after(() => resolver.deregister());
  const previous = process.env.ALGOVERSE_UNIFIED_LOCAL;
  process.env.ALGOVERSE_UNIFIED_LOCAL = 'true';
  t.after(() => {
    if (previous === undefined) delete process.env.ALGOVERSE_UNIFIED_LOCAL;
    else process.env.ALGOVERSE_UNIFIED_LOCAL = previous;
  });
  const { NextRequest } = await import('next/server.js');
  const { proxy } = await import('../src/proxy.ts');
  const url = 'http://127.0.0.1:3000/experiments/databases/merge-join?runId=test';
  const host = { host: '127.0.0.1:3000' };
  assert.equal(proxy(new NextRequest(url, { headers: host })).headers.get('location'), url.replace('127.0.0.1', 'localhost'));
  for (const init of [{ headers: { ...host, rsc: '1' } }, { method: 'POST', headers: host }]) {
    assert.equal(proxy(new NextRequest(url, init)).headers.get('x-middleware-next'), '1');
  }
});

function original() {
  return services.map(service => ({ id: service, name: '/' + containerName(service), image: images[service], project, service,
    state: 'exited', networkNames: { [`${project}_poc`]: {} },
    ports: service === 'mongodb' ? {} : { [service === 'api' ? '3080/tcp' : '80/tcp']: [{ HostIp: '127.0.0.1', HostPort: service === 'api' ? '3087' : '3088' }] },
    mounts: [ ...Object.entries(volumes[service] ?? {}).map(([Destination, Name]) => ({ Type: 'volume', Destination, Name })),
      ...(service === 'mongodb' ? [{ Type: 'volume', Destination: '/data/configdb', Name: 'existing-config-volume' }] :
        Object.entries(service === 'api' ? { '/app/arlo.yaml': 'integration/arlo/librechat.yaml', '/app/librechat.yaml': '.poc/librechat/runtime/librechat.yaml' } :
          { '/etc/nginx/nginx.conf': 'integration/arlo/nginx.conf', '/etc/nginx/arlo-navigation-filter.conf': 'integration/arlo/shell/filter.conf', '/usr/share/nginx/algoverse': 'integration/arlo/shell', '/usr/share/nginx/html/arlo.css': 'integration/arlo/arlo.css' })
          .map(([Destination, path]) => ({ Type: 'bind', Destination, Source: resolve(root, path), RW: false }))) ],
    publicEnv: service === 'api' ? ['CONFIG_PATH=/app/arlo.yaml', 'MONGO_URI=mongodb://mongodb:27017/LibreChatPOC', 'DOMAIN_CLIENT=http://localhost:3088', 'ALLOW_SOCIAL_LOGIN=false'] : [],
  }));
}
test('only the existing full instance and exact data ownership are accepted', () => {
  assert.equal(validateOriginal(original()), 'existing-config-volume');
  for (const mutate of [
    c => c.pop(), c => { c[1].project = 'algoverse-identity-so'; },
    c => { c[1].image = 'sha256:new-image'; },
    c => { c[1].mounts[0].Name = 'new-empty-app-data'; },
    c => { c[1].publicEnv = ['CONFIG_PATH=/app/p2a.yaml']; },
    c => { c[1].mounts.find(m => m.Destination === '/app/arlo.yaml').Source = 'C:/another-project/librechat.yaml'; },
    c => { c[0].mounts = c[0].mounts.filter(m => m.Destination !== '/data/configdb'); },
  ]) { const c = original(); mutate(c); assert.throws(() => validateOriginal(c)); }
});
test('published database ports and public application bindings stop startup', () => {
  const db = original(); db[0].ports = { '27017/tcp': [{ HostIp: '127.0.0.1', HostPort: '27017' }] };
  assert.throws(() => validateOriginal(db));
  const app = original(); app[1].ports['3080/tcp'][0].HostIp = '0.0.0.0';
  assert.throws(() => validateOriginal(app));
});
test('Docker Desktop paths resolve to the same workspace without accepting writable config mounts', () => {
  const c = original();
  if (/^[a-z]:/i.test(root)) for (const container of c) for (const m of container.mounts) if (m.Type === 'bind') m.Source = m.Source.replaceAll('\\', '/').replace(/^([a-z]):\//i, '/run/desktop/mnt/host/$1/');
  assert.equal(validateOriginal(c), 'existing-config-volume');
  c[1].mounts.find(m => m.Type === 'bind').RW = true;
  assert.throws(() => validateOriginal(c));
});
function config() {
  const servicesByName = Object.fromEntries(services.map(service => [service, { image: 'registry/example@' + images[service] }]));
  servicesByName.api.command = siteCommand;
  servicesByName.api.volumes = [
    { type: 'bind', source: resolve(root, 'integration/arlo/site.cjs'), target: siteAdapter, read_only: true },
    { type: 'bind', source: originalBridgeFile, target: bridgeTokenTarget, read_only: true },
  ];
  return { name: project, services: servicesByName,
    networks: { poc: { external: true, name: `${project}_poc` } },
    volumes: Object.fromEntries(Object.entries({ 'mongo-data': `${project}_mongo-data`, 'mongo-config': 'existing-config-volume',
      'app-data': `${project}_app-data`, uploads: `${project}_uploads`, images: `${project}_images`, logs: `${project}_logs` }).map(([key, name]) => [key, { external: true, name }])) };
}
test('Compose cannot provision a replacement database or introduce another app', () => {
  validateCompose(config(), 'existing-config-volume');
  for (const mutate of [c => { c.volumes['mongo-data'].external = false; },
    c => { c.volumes.uploads.name = 'new-uploads'; }, c => { c.services.test = {}; },
    c => { c.services.api.volumes[0].read_only = false; },
    c => { c.services.api.volumes.pop(); }, c => { c.services.api.volumes[1].source = 'C:/another-project/token'; },
    c => { c.services.api.build = '.'; }, c => { c.networks.poc.external = false; }]) {
    const c = config(); mutate(c); assert.throws(() => validateCompose(c, 'existing-config-volume'));
  }
});
test('service start never recreates, builds or pulls images', () => {
  for (const service of services) {
    const args = startArgs(service);
    for (const flag of ['--no-deps', '--no-recreate', '--no-build']) assert.ok(args.includes(flag));
    assert.equal(args[args.indexOf('--pull') + 1], 'never');
    assert.equal(args.at(-1), service);
  }
  assert.throws(() => startArgs('so-librechat'));
});
test('the resource database must keep its original local port and volume', () => {
  const database = {
    project: 'algoverse-resources', service: 'postgres', state: 'exited',
    ports: { '5432/tcp': [{ HostIp: '127.0.0.1', HostPort: '35433' }] },
    mounts: [{ Type: 'volume', Name: 'algoverse-resources_resource-data', Destination: '/var/lib/postgresql/data' }],
  };
  const inspect = args => {
    assert.equal(args[0], 'inspect');
    assert.equal(args.at(-1), resourceContainer);
    return JSON.stringify(database);
  };
  assert.equal(resourceDatabaseState(inspect), 'exited');
  database.mounts[0].Name = 'another-volume';
  assert.throws(() => resourceDatabaseState(inspect));
});
test('only the launcher run recorded in the workspace can be reused', async () => {
  const probe = token => async () => new Response(null, { headers: { 'X-Algoverse-Local-Run': token } });
  assert.equal(await verifyDevRun('current-run', probe('current-run')), true);
  assert.equal(await verifyDevRun('current-run', probe('different-run')), false);
  assert.equal(await verifyDevRun('current-run', async () => new Response()), false);
});
function responses({ tutor = '登录后聊天', identity = { enabled: true, nativeOrigin: 'http://localhost:3088' },
  home = '<div data-homepage="copper" data-site-navigation="2"><a href="/experiments">实验中心</a> <a href="/knowledge">知识中心</a></div>', catalog = { resources: [] } } = {}) {
  const routes = { '/': new Response(home), '/api/identity': Response.json(identity),
    '/ai-tutor': new Response(tutor), '/api/resources': Response.json(catalog) };
  return async url => routes[new URL(url).pathname];
}
test('the guest tutor, original LibreChat account source and knowledge catalog must be ready', async () => {
  await verifySite(responses());
  await assert.rejects(verifySite(responses({ tutor: '连接暂时中断。' })));
  await assert.rejects(verifySite(responses({ identity: { enabled: true, nativeOrigin: 'http://localhost:3087' } })));
  await assert.rejects(verifySite(responses({ catalog: { error: '资源库暂不可用' } })));
});
test('an unrelated or legacy site occupying the port is never silently overridden', async () => {
  await assert.rejects(verifySite(responses({home: '<main data-homepage="cinema" data-site-navigation="2"><a href="/experiments"></a><a href="/knowledge"></a></main>'})));
  await assert.rejects(verifySite(responses({ home: 'Another website' })));
  await assert.rejects(verifySite(responses({ home: 'AlgoVerse <a href="/experiments">实验中心</a> <a href="/knowledge">知识中心</a>' })));
  await assert.rejects(verifySite(responses({ home: 'AlgoVerse <a href="/experiments">实验中心</a> <a href="/learning-path">旧学习路径</a>' })));
  await assert.rejects(verifySite(responses({ identity: { enabled: false } })));
});
test('the summary lists both site entry points and distinguishes each observed state', () => {
  const summary = startupSummary({
    site: '运行中（本次启动）',
    'arlo-gateway': '运行中（已复用）',
    api: '未就绪',
    mongodb: '已停止',
    resources: '运行中（已复用）',
  });
  for (const line of [site, site + '/ai-tutor', arlo, '智算万象主站 · 运行中（本次启动）',
    '阿洛网关 · 运行中（已复用）', 'LibreChat API · 未就绪', 'MongoDB · 已停止']) {
    assert.ok(summary.includes(line), line);
  }
});
