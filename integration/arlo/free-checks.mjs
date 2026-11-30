// Free acceptance checks only. Never calls a chat, completion or title endpoint.
// Uses the two synthetic accounts created by the isolated POC, never a real Key.
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
const base = 'http://localhost:3088';
const site = 'http://localhost:3000';
const accounts = JSON.parse(await readFile(new URL('../../.poc/librechat/runtime/private/accounts.json', import.meta.url)));
const evidence = [];
async function request(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${base}${path}`, { method, headers: {
    'User-Agent': 'Mozilla/5.0 AlgoVerseLocalAcceptance', Origin: base,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(body ? { 'Content-Type': 'application/json' } : {}),
  }, body: body ? JSON.stringify(body) : undefined });
  const text = await response.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: response.status, data, cookies: response.headers.getSetCookie().map(line => line.split(";", 1)[0]).join("; ") };
}
function check(name, passed, detail = {}) {
  evidence.push({ name, passed: !!passed, ...detail });
  assert.ok(passed, name + (detail.status ? ' HTTP ' + detail.status : ''));
}
const tokens = [];
const sessions = [];
for (const account of accounts) {
  const login = await request('/api/auth/login', { method: 'POST', body: { email: account.email, password: account.password } });
  check(`synthetic_native_login_${tokens.length + 1}`, login.status === 200 && !!login.data.token);
  tokens.push(login.data.token);
  sessions.push(login.cookies);
}
for (const path of ['/api/memories', '/api/convos', '/api/files']) {
  const response = await request(path);
  check(`unauthenticated_${path}`, response.status === 401, { status: response.status });
}
const startup = await request('/api/config', { token: tokens[0] });
const config = startup.data;
check('native_branding', config.appTitle === '阿洛 · 智算万象');
check('native_theme', config.interface?.theme?.name === 'algoverse-neutral');
check('native_specs', config.modelSpecs?.list?.length === 4 && config.modelSpecs.list.every(s => s.preset.max_tokens === 1024), { specs: config.modelSpecs?.list?.map(s => ({ name: s.name, endpoint: s.preset.endpoint, model: s.preset.model, maxContextTokens: s.preset.maxContextTokens, max_tokens: s.preset.max_tokens })) });
check('native_footer_links_removed', config.customFooter === '');
const key = 'avqa_' + crypto.randomUUID().replace(/[^a-f]/g, '');
const value = 'Synthetic acceptance preference: explain with small arrays.';
const created = await request('/api/memories', { method: 'POST', token: tokens[0], body: { key, value } });
check('native_memory_create', created.status === 201 && created.data.created === true, { status: created.status });
const own = await request('/api/memories', { token: tokens[0] });
check('native_memory_read', JSON.stringify(own.data).includes(value));
const other = await request('/api/memories', { token: tokens[1] });
check('native_memory_other_user_isolated', !JSON.stringify(other.data).includes(value));
const removed = await request(`/api/memories/${key}`, { method: 'DELETE', token: tokens[0] });
check('synthetic_memory_cleanup', removed.status === 200, { status: removed.status });
const launch = await fetch(`${site}/ai-tutor`, { redirect: 'manual', headers: { Cookie: sessions[0] } });
check('site_native_redirect', launch.status === 307 && launch.headers.get('location') === `${base}/c/new?spec=arlo-deepseek-flash`, { status: launch.status, location: launch.headers.get('location') });
const rollback = await fetch(`${site}/ai-tutor/legacy?topic=binary-search`, { redirect: 'manual' });
check('old_entry_clears_legacy_preference', rollback.status === 303 && rollback.headers.getSetCookie().some(c => c.includes('Max-Age=0')));
const old = await fetch(`${site}/ai-tutor?topic=binary-search&agentId=old`, { redirect:'manual',headers: { Cookie: sessions[0] + '; algoverse_arlo_legacy=1' } });
const oldLocation=new URL(old.headers.get('location'));
check('old_preferences_and_ids_do_not_open_old_chat', old.status===307&&oldLocation.origin===base&&oldLocation.searchParams.get('av_topic')==='binary-search'&&!oldLocation.searchParams.has('agentId'));
const reset = await fetch(`${site}/ai-tutor/native`, { redirect: 'manual' });
check('native_reset', reset.status === 303 && reset.headers.getSetCookie().some(c => c.includes('Max-Age=0')));
const resetContext = await fetch(`${site}/ai-tutor/native?topic=binary-search&returnTo=https://external.example.test`, { redirect: 'manual' });
check('native_reset_preserves_only_learning_context', resetContext.headers.get('location') === '/ai-tutor?topic=binary-search');
const topic = await fetch(`${site}/api/ai/arlo/context?topic=binary-search`);
const topicData = await topic.json();
check('course_context_download', topic.status === 200 && topicData.topic.id === 'binary-search' && topic.headers.get('cache-control') === 'private, no-store');
check('course_download_no_practice_or_credentials', !('practice' in topicData) && !('apiKey' in topicData) && !('exercises' in topicData.topic));
const denied = await fetch(`${site}/api/ai/arlo/context?runId=11111111-1111-4111-8111-111111111111`);
check('experiment_without_owner_denied', denied.status === 404);
const forbidden = await request('/api/ai/tutor', { method: 'POST', body: {} });
check('gateway_never_routes_old_tutor', forbidden.status === 410);
const html = await (await fetch(base)).text();
check('native_stylesheet_served', html.includes('href="/arlo.css"') && (await fetch(`${base}/arlo.css`)).status === 200);
check('existing_header_in_native_shell', html.includes('id="algoverse-navigation"')&&html.includes('知识中心')&&!html.includes('/ai-tutor/legacy'));
const shell=await fetch(`${base}/algoverse-shell/navigation.js`);
check('navigation_script_correct_mime',shell.status===200&&/javascript/.test(shell.headers.get('content-type')));
const loginHtml=await(await fetch(`${base}/login`)).text();
check('native_login_has_return_navigation',loginHtml.includes('aria-label="AlgoVerse 智算万象首页"')&&loginHtml.includes('id="root"'));
const registerHtml=await(await fetch(`${base}/register`)).text();
check('native_register_has_return_navigation',registerHtml.includes('aria-label="AlgoVerse 智算万象首页"')&&registerHtml.includes('id="root"'));
const welcome=await(await fetch(`${site}/welcome`)).text();
check('welcome_preview_honest_auth_status',welcome.includes('data-homepage="cinema"') && welcome.includes('登录 / 注册'));
await mkdir(new URL('./evidence/', import.meta.url), { recursive: true });
await writeFile(new URL('./evidence/free-checks.json', import.meta.url), JSON.stringify({ testedAt: new Date().toISOString(), modelRequests: 0, checks: evidence }, null, 2));
console.log(JSON.stringify({ passed: evidence.filter(e => e.passed).length, failed: evidence.filter(e => !e.passed).map(e => e.name), modelRequests: 0 }));
