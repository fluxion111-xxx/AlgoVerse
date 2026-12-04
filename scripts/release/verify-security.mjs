import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { bridgeReady, docker } from '../dev-stack.mjs';

assert.ok(process.argv.slice(2).every(arg => arg === '--docker'));
const dockerMode = process.argv.includes('--docker');
const project = dockerMode ? 'algoverse-security-qa-docker' : 'algoverse-security-qa';
const site = 'http://localhost:' + (dockerMode ? 4317 : 3317);
const chat = 'http://localhost:' + (dockerMode ? 4388 : 3388);
const apiPort = dockerMode ? 4387 : 3387;
const internal = 'http://127.0.0.1:' + apiPort;
for (const [service, target, port] of [['api', '3080', apiPort], ['arlo-gateway', '80', dockerMode ? 4388 : 3388]]) {
  assert.equal(docker(['compose', '-p', project, '-f', 'compose.yaml', 'port', service, target]), '127.0.0.1:' + port);
}
const token = docker(['exec', `${project}-api-1`, 'cat', '/run/bridge/token']);
const browser = await chromium.launch({ channel: 'chrome' });
const guest = await browser.newContext();
const alice = await browser.newContext();
const bob = await browser.newContext();
const siteOrigin = { Origin: site };
const chatOrigin = { Origin: chat };
const failures = [];

async function check(label, run) {
  try {
    await run();
    console.log('PASS', label);
  } catch (error) {
    failures.push(label);
    console.error('FAIL', label, error.message.split('\n').filter(Boolean).slice(0, 3).join(' '));
  }
}

async function authAccount(context) {
  const name = 'qa' + randomBytes(6).toString('hex');
  const email = name + '@example.invalid';
  const password = randomBytes(24).toString('hex');
  const page = await context.newPage();
  page.on('request', request => {
    if (request.headers()['x-algoverse-bridge-token']) failures.push('browser sent a bridge credential header');
  });
  await page.goto(chat + '/register');
  await page.locator('input[type=email]').waitFor();
  const registered = await context.request.post(chat + '/api/auth/register', {
    headers: chatOrigin, data: { name, username: name, email, password, confirm_password: password },
  });
  assert.ok(registered.ok(), `registration HTTP ${registered.status()}`);
  await page.goto(chat + '/login');
  const form = page.locator('form').filter({ has: page.locator('input[type=password]') });
  await form.locator('input[name=email]').fill(email);
  await form.locator('input[type=password]').fill(password);
  const login = page.waitForResponse(response => response.url() === chat + '/api/auth/login' && response.request().method() === 'POST');
  await form.locator('button[type=submit]').click();
  const response = await login;
  assert.equal(response.status(), 200);
  const { token: sessionToken } = await response.json();
  const identity = await (await context.request.get(site + '/api/identity')).json();
  assert.ok(identity.user?.email === email, 'Next.js and LibreChat account differ');
  return { page, headers: { ...chatOrigin, Authorization: `Bearer ${sessionToken}` } };
}

try {
  const health = await (await guest.request.get(site + '/health')).json();
  console.log('Browser and site:', browser.version(), health.mode);
  await check('private bridge accepts the local server session check', async () => {
    assert.equal(await bridgeReady(apiPort, token), true);
  });
  if (dockerMode) await check('the npm and Docker test installations use independent bridge tokens', async () => {
    const other = docker(['exec', 'algoverse-security-qa-api-1', 'cat', '/run/bridge/token']);
    assert.ok(other !== token);
    assert.equal(await bridgeReady(apiPort, other), false);
  });
  await check('public bridge access is refused and the old header grants no access', async () => {
    for (const [origin, headers] of [[chat, {}], [internal, {}], [internal, { 'X-Algoverse-Local': '1' }],
      [internal, { 'X-Algoverse-Bridge-Token': randomBytes(32).toString('hex') }]]) {
      const response = await guest.request.post(origin + '/api/auth/algoverse', { headers, data: { action: 'session' } });
      assert.equal(response.status(), 404);
    }
  });
  await check('guest entry, JSON size limits, cross-origin rejection and browser headers', async () => {
    const page = await guest.newPage();
    await page.goto(site);
    const guestEntry = page.waitForResponse(response => response.url() === site + '/api/identity/guest' && response.request().method() === 'POST');
    await page.getByRole('button', { name: /游客体验|游客身份继续/ }).click();
    assert.equal((await guestEntry).status(), 200, 'guest entry POST');
    const who = await (await guest.request.get(site + '/api/identity')).json();
    assert.equal(who.entryDismissed, true);
    assert.equal(who.user, null);
    const nonSite = { Origin: 'https://example.invalid' };
    assert.equal((await guest.request.post(site + '/api/ai/learning', { headers: nonSite, data: {} })).status(), 403);
    assert.equal((await guest.request.post(site + '/api/ai/learning', { headers: siteOrigin, data: { long: 'a'.repeat(9000) } })).status(), 413);
    assert.equal((await guest.request.get(site + '/api/experiments/research')).status(), 401);
    const response = await guest.request.get(site + '/api/identity');
    assert.match(response.headers()['cache-control'], /private.*no-store/);
    assert.equal(response.headers()['x-content-type-options'], 'nosniff');
    assert.equal(response.headers()['x-powered-by'], undefined);
    const bundleUrls = await page.locator('script[src*="/_next/static/"]').evaluateAll(scripts => scripts.map(script => script.src));
    assert.ok(bundleUrls.length > 0);
    for (const url of [site, site + '/api/identity', ...new Set(bundleUrls)]) {
      assert.equal(new URL(url).origin, site);
      const asset = await guest.request.get(url);
      assert.ok(!(await asset.text()).includes(token) && !JSON.stringify(asset.headers()).includes(token));
    }
    await page.close();
  });
  await check('local compiler denies secret access, stops a loop and accepts the next run', async () => {
    const run = async source => {
      const response = await guest.request.post(site + '/api/experiments/program', { headers: siteOrigin,
        data: { language: 'python', mode: 'run', source, stdin: '' } });
      assert.equal(response.status(), 200, 'compiler HTTP status');
      return response.json();
    };
    const environment = await run('import os\nprint(any(name in os.environ for name in ["ALGOVERSE_ARLO_BRIDGE_TOKEN", "SILICONFLOW_API_KEY", "DATABASE_URL"]))');
    assert.equal(environment.state, 'ok');
    assert.equal(environment.stdout.trim(), 'False');
    assert.equal((await run('while True:\n    pass')).state, 'limit');
    const recovery = await run('print(13 + 29)');
    assert.equal(recovery.state, 'ok');
    assert.equal(recovery.stdout.trim(), '42');
  });
  const coursePage = await guest.newPage();
  const catalog = JSON.parse(await readFile(new URL('../../integration/resources/courses.json', import.meta.url)));
  for (const course of catalog.courses) await check('course ' + course.id, async () => {
    const response = await coursePage.goto(`${site}/knowledge/study?program=${encodeURIComponent(course.id)}`, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200);
    await coursePage.getByText(course.title, { exact: true }).first().waitFor({ state: 'visible', timeout: 8000 });
  });
  await coursePage.close();

  let a, b;
  await check('two registrations, browser logins and Next.js sessions', async () => {
    a = await authAccount(alice);
    b = await authAccount(bob);
  });
  if (a && b) {
    await check('native tutor, four models and no-key responses from course and experiment routes', async () => {
      const { page, headers } = a;
      const startup = await (await alice.request.get(chat + '/api/config', { headers })).json();
      assert.equal(startup.modelSpecs.list.length, 4);
      const response = await alice.request.get(site + '/api/experiments/research');
      assert.equal(response.status(), 200);
      const models = await response.json();
      assert.equal(models.models.length, 4);
      assert.ok(models.models.every(model => model.available === false));
      const advice = await alice.request.post(site + '/api/ai/learning', { headers: siteOrigin, data: { catalog: 'courses', includeProgress: true } });
      assert.equal(advice.status(), 409, 'course AI missing-key status');
      const research = await alice.request.post(site + '/api/experiments/research', { headers: siteOrigin,
        data: { action: 'plan', language: 'zh', confirmAI: true, question: '比较两种排序' } });
      assert.equal(research.status(), 409, 'experiment AI missing-key status');
      await page.goto(site + '/ai-tutor', { waitUntil: 'domcontentloaded' });
      await page.waitForURL(url => url.origin === chat && url.pathname.startsWith('/c/'));
      await page.locator('textarea').first().waitFor();
    });
    await check('learning history persists on refresh and stays within its account', async () => {
      await a.page.goto(site + '/knowledge/study?topic=binary-search');
      await a.page.getByRole('button', { name: '标记已读', exact: true }).click();
      await a.page.getByRole('button', { name: '撤销已读', exact: true }).waitFor();
      await a.page.reload();
      await a.page.getByRole('button', { name: '撤销已读', exact: true }).waitFor();
      const recent = async context => (await (await context.request.get(site + '/api/knowledge/learning-records')).json()).recent;
      assert.ok((await recent(alice)).length > 0);
      assert.equal((await recent(bob)).length, 0);
      assert.equal((await recent(guest)).length, 0);
    });
    await check('experiment draft is private between accounts and guest', async () => {
      const question = 'Audit experiment ' + randomUUID();
      const draft = await alice.request.post(site + '/api/experiments/history', { headers: siteOrigin, data: { question } });
      assert.equal(draft.status(), 201);
      const { id } = await draft.json();
      const view = await alice.request.put(site + '/api/experiments/history', { headers: siteOrigin, data: { id, focus: 'idea' } });
      assert.equal(view.status(), 200);
      const history = async context => await (await context.request.get(site + '/api/experiments/history')).text();
      assert.ok((await history(alice)).includes(id));
      assert.ok(!(await history(bob)).includes(id));
      assert.ok(!(await history(guest)).includes(id));
      const otherView = await bob.request.put(site + '/api/experiments/history', { headers: siteOrigin, data: { id, focus: 'idea' } });
      assert.equal(otherView.status(), 404);
    });
    await check('synthetic imported chat stays within its account', async () => {
      const conversationId = randomUUID();
      const title = 'Isolated audit chat ' + randomUUID();
      const convo = { conversationId, title, endpoint: 'DeepSeek', model: 'deepseek-flash', createdAt: new Date().toISOString(),
        messages: [{ conversationId, messageId: randomUUID(), parentMessageId: '00000000-0000-0000-0000-000000000000',
          sender: 'User', text: title, isCreatedByUser: true }] };
      const result = await alice.request.post(chat + '/api/convos/import', { headers: a.headers,
        multipart: { file: { name: 'audit.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(convo)) } } });
      assert.equal(result.status(), 201);
      const conversations = (context, headers) => context.request.get(chat + '/api/convos', { headers });
      assert.ok((await (await conversations(alice, a.headers)).text()).includes(title));
      assert.ok(!(await (await conversations(bob, b.headers)).text()).includes(title));
      assert.equal((await conversations(guest, {})).status(), 401);
    });
    await check('synthetic attachment stays within its account', async () => {
      const name = 'audit-' + randomUUID() + '.txt';
      const response = await alice.request.post(chat + '/api/files', { headers: a.headers, multipart: {
        file: { name, mimeType: 'text/plain', buffer: Buffer.from('Synthetic test attachment') },
        file_id: randomUUID(), endpoint: 'DeepSeek', message_file: 'true', tool_resource: 'context',
      } });
      assert.ok(response.ok(), `upload HTTP ${response.status()}`);
      const files = (context, headers) => context.request.get(chat + '/api/files', { headers });
      const ownFiles = await (await files(alice, a.headers)).json();
      const ownFile = (Array.isArray(ownFiles) ? ownFiles : ownFiles.files)?.find(file => file.filename === name);
      assert.ok(ownFile?.file_id);
      assert.ok(!(await (await files(bob, b.headers)).text()).includes(name));
      assert.equal((await files(guest, {})).status(), 401);
      const { user } = await (await alice.request.get(site + '/api/identity')).json();
      const download = `${chat}/api/files/download/${user.id}/${ownFile.file_id}`;
      const ownDownload = await alice.request.get(download, { headers: a.headers });
      assert.equal(ownDownload.status(), 200);
      assert.match(await ownDownload.text(), /Synthetic test attachment/);
      const otherDownload = await bob.request.get(download, { headers: b.headers });
      assert.ok([403, 404].includes(otherDownload.status()), 'cross-account file access is refused');
      assert.equal((await guest.request.get(download)).status(), 401);
    });
    await check('logout clears the Next.js session and preserves the other account', async () => {
      const response = await alice.request.post(site + '/api/identity/sign-out', { headers: siteOrigin, data: {} });
      assert.equal(response.status(), 200);
      assert.equal((await (await alice.request.get(site + '/api/identity')).json()).user, null);
      assert.ok((await (await bob.request.get(site + '/api/identity')).json()).user);
      assert.equal((await alice.request.get(site + '/api/experiments/research')).status(), 401);
    });
  }
} finally {
  await browser.close();
}
assert.equal(failures.length, 0, failures.join(', '));
