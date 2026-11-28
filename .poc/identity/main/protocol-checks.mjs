// Real authorization-code/PKCE requests against the local main site and native LibreChat.
// No browser automation, model calls, password grants, forged tokens or real accounts.
import https from 'node:https';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash, randomUUID, randomBytes } from 'node:crypto';

const app = 'https://app.p2a.localhost:3443';
const chat = 'https://chat.p2a.localhost:3443';
const auth = 'https://auth.p2a.localhost:3443';
const origins = new Set([app, chat, auth]);
const ca = await readFile(new URL('../private/tls/ca.crt', import.meta.url));
const accounts = JSON.parse(await readFile(new URL('../private/accounts.json', import.meta.url), 'utf8'));
if (accounts.length !== 2 || accounts.some(a => !/^p2a-student-[ab]@algoverse\.invalid$/.test(a.email))) throw new Error('Only fixed synthetic accounts are permitted');
const results = [];
const trace = [];
const chatLogins = [];
let lastMainSignIn = 0;
let stage = 'start';
const themedEntry = process.argv.includes('--themed-entry');
const entrySmoke = process.argv.includes('--entry-smoke');
const modalEntry = themedEntry || process.argv.includes('--modal-entry');
const hash = value => createHash('sha256').update(value).digest('hex');
function check(name, passed, detail = {}) {
  results.push({ name, passed, ...detail });
  console.log(JSON.stringify({ name, passed, ...detail }));
  if (!passed) throw new Error(name);
}
const decode = text => text.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'");
function field(tag, name) {
  return decode(new RegExp(`\\b${name}=["']([^"']*)["']`, 'i').exec(tag)?.[1] ?? '');
}
function form(html, id) {
  const tag = new RegExp(`<form\\b[^>]*\\bid=["']${id}["'][^>]*>`, 'i').exec(html)?.[0];
  if (!tag) return null;
  const values = {};
  const section = html.slice(html.indexOf(tag)).split('</form>')[0];
  for (const match of section.matchAll(/<input\b[^>]*>/gi)) {
    if (field(match[0], 'type') === 'hidden' && field(match[0], 'name')) values[field(match[0], 'name')] = field(match[0], 'value');
  }
  return { action: field(tag, 'action'), values };
}
class Jar {
  cookies = new Map();
  header(url) {
    return [...this.cookies.values()].filter(c => c.host === url.hostname && url.pathname.startsWith(c.path))
      .map(c => `${c.name}=${c.value}`).join('; ');
  }
  receive(url, values = []) {
    for (const value of values) {
      const [pair, ...attributes] = value.split(';');
      const index = pair.indexOf('=');
      const name = pair.slice(0, index), content = pair.slice(index + 1);
      const path = attributes.find(a => /^\s*path=/i.test(a))?.trim().slice(5) ?? '/';
      const key = `${url.hostname}|${path}|${name}`;
      if (attributes.some(a => /^\s*max-age=0\s*$/i.test(a) || /^\s*expires=/i.test(a) && Date.parse(a.trim().slice(8)) <= Date.now())) this.cookies.delete(key);
      else this.cookies.set(key, { host: url.hostname, path, name, value: content,
        secure: attributes.some(a => /^\s*secure\s*$/i.test(a)), httpOnly: attributes.some(a => /^\s*httponly\s*$/i.test(a)),
        domainAttribute: attributes.some(a => /^\s*domain=/i.test(a)) });
    }
  }
}
async function request(jar, value, options = {}) {
  const url = new URL(value);
  if (!origins.has(url.origin)) throw new Error('Non-local test destination refused');
  let body = options.body;
  // Exercise browser-facing HTTP endpoints while identifying this protocol client.
  // This does not execute a browser or replace its SameSite/visual acceptance.
  const headers = { 'X-P2A-Probe': options.probe ?? 'current',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36 AlgoVerse-P2A-Protocol/1.0',
    ...options.headers };
  if (jar && jar.header(url)) headers.Cookie = jar.header(url);
  if (body && !Buffer.isBuffer(body) && typeof body !== 'string') {
    body = JSON.stringify(body); headers['Content-Type'] = 'application/json';
  }
  if (body) headers['Content-Length'] = Buffer.byteLength(body);
  const response = await new Promise((resolve, reject) => {
    const req = https.request(url, {
      method: options.method ?? 'GET', headers, ca, timeout: 15000,
      lookup: (host, opts, callback) => callback(null, opts.all ? [{ address: '127.0.0.1', family: 4 }] : '127.0.0.1', 4),
    }, res => {
      const chunks = []; let size = 0;
      res.on('data', chunk => { size += chunk.length; if (size > 8_000_000) req.destroy(new Error('Response too large')); else chunks.push(chunk); });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8'), url: url.href }));
    });
    req.on('error', reject); req.on('timeout', () => req.destroy(new Error('Request timed out')));
    req.end(body);
  });
  if (jar) jar.receive(url, response.headers['set-cookie']);
  let redirectError;
  if (response.headers.location) {
    const location = new URL(response.headers.location, url);
    // Never record authorization codes, even if a provider changes their format.
    const value = location.searchParams.get('error');
    if (value && /^[a-zA-Z0-9_ -]{1,100}$/.test(value)) redirectError = value;
  }
  trace.push({ stage, origin: url.origin, method: options.method ?? 'GET', path: url.pathname, status: response.status, ...(redirectError ? { redirectError } : {}) });
  return response;
}
async function navigate(jar, value, options) {
  let response = await request(jar, value, options);
  for (let i = 0; response.headers.location && [301, 302, 303, 307, 308].includes(response.status); i++) {
    if (i > 12) throw new Error('Too many redirects');
    response = await request(jar, new URL(response.headers.location, response.url));
  }
  return response;
}
async function start(jar, register = false) {
  // Better Auth resets this rolling counter after a full idle interval.
  const spacing = 11000 - (Date.now() - lastMainSignIn);
  if (spacing > 0) await new Promise(resolve => setTimeout(resolve, spacing));
  lastMainSignIn = Date.now();
  const response = await request(jar, `${app}/api/auth/sign-in/social`, {
    method: 'POST', headers: { Origin: app }, body: {
      provider: 'keycloak-p2a', callbackURL: modalEntry ? '/?p2a_return=modal#process' : '/', disableRedirect: true,
      ...(register ? { additionalParams: { prompt: 'create' }, requestSignUp: true } : {}),
    },
  });
  check(`${stage}_native_signin_start`, response.status === 200, { status: response.status });
  const authorization = new URL(JSON.parse(response.text).url);
  check(`${stage}_code_pkce_state_nonce`, authorization.origin === auth && authorization.searchParams.get('response_type') === 'code' &&
    authorization.searchParams.get('code_challenge_method') === 'S256' && !!authorization.searchParams.get('state') && !!authorization.searchParams.get('nonce'));
  if (register) check('registration_prompt_create', authorization.searchParams.get('prompt') === 'create');
  const page = await navigate(jar, authorization);
  if (themedEntry) {
    check(`${stage}_native_theme_title_and_subtitle`, page.status === 200 && page.text.includes('欢迎来到智算万象') && page.text.includes('开启你的计算机科学探索之旅') && page.text.includes('ALGOVERSE'));
    check(`${stage}_real_provider_password_form`, page.text.includes('data-password-toggle') && page.text.includes('name="password"') && page.text.includes('passwordVisibility.js'));
    check(`${stage}_native_guest_and_close_return_to_main`, page.text.includes(app + '/?auth=guest') && page.text.includes('av-auth-close') && page.text.includes('暂不登录，游客体验'));
    const stylesheet = [...page.text.matchAll(/<link\b[^>]*>/gi)].map(match => field(match[0], 'href')).find(href => /algoverse-auth-v\d+\.css/.test(href));
    check(`${stage}_theme_stylesheet_link`, !!stylesheet);
    const css = await request(jar, new URL(stylesheet, page.url));
    check(`${stage}_theme_stylesheet_served`, css.status === 200 && css.text.length > 100);
    const toggleScript = [...page.text.matchAll(/<script\b[^>]*>/gi)].map(match => field(match[0], 'src')).find(src => src.includes('passwordVisibility.js'));
    const toggle = await request(jar, new URL(toggleScript, page.url));
    check(`${stage}_native_password_toggle_script_served`, toggle.status === 200);
    const presentationScript = [...page.text.matchAll(/<script\b[^>]*>/gi)].map(match => field(match[0], 'src')).find(src => src.includes('form-presentation-v1.js'));
    check(`${stage}_input_hint_script_link`, !!presentationScript);
    const presentation = await request(jar, new URL(presentationScript, page.url));
    check(`${stage}_input_hint_script_served`, presentation.status === 200);
  }
  return page;
}
async function signIn(jar, account) {
  const page = await start(jar);
  const login = form(page.text, 'kc-form-login');
  check(`${stage}_native_keycloak_form`, !!login);
  const response = await navigate(jar, login.action, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: auth },
    body: new URLSearchParams({ ...login.values, username: account.username, password: account.password }).toString() });
  const identity = await request(jar, `${app}/api/identity`);
  check(`${stage}_main_session_created`, identity.status === 200 && JSON.parse(identity.text).user?.email === account.email, { status: identity.status, callbackStatus: response.status });
  if (modalEntry) check(`${stage}_return_query_and_fragment_preserved`, new URL(response.url).searchParams.get('p2a_return') === 'modal' && new URL(response.url).hash === '#process');
  const publicSession = await request(jar, `${app}/api/auth/get-session`);
  check(`${stage}_logout_credential_not_exposed`, publicSession.status === 200 && !publicSession.text.includes('oidcLogoutToken'));
  return JSON.parse(identity.text);
}
async function chatLogin(jar, identity) {
  // Preserve LibreChat's default 7 requests / 5 minutes. An OIDC login uses
  // both its start and callback routes; no rate-control override is permitted.
  const now = Date.now();
  while (chatLogins.length && now - chatLogins[0] > 305000) chatLogins.shift();
  if (chatLogins.length >= 3) {
    const delay = Math.max(0, 306000 - (Date.now() - chatLogins[0]));
    console.log(JSON.stringify({ event: 'waiting_for_native_login_window', seconds: Math.ceil(delay / 1000) }));
    const deadline = Date.now() + delay;
    while (Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, Math.min(10000, deadline - Date.now())));
    chatLogins.length = 0;
  }
  chatLogins.push(Date.now());
  const entry = await request(jar, `${app}/ai-tutor`);
  check(`${stage}_main_enters_native_arlo`, entry.status === 307 && new URL(entry.headers.location, entry.url).origin === chat);
  const startIndex = trace.length;
  const page = await navigate(jar, `${chat}/oauth/openid`);
  check(`${stage}_second_app_no_password`, !form(page.text, 'kc-form-login') && new URL(page.url).pathname !== '/login' &&
    trace.slice(startIndex).some(t => t.origin === chat && t.path === '/oauth/openid/callback'), { passwordForms: form(page.text, 'kc-form-login') ? 1 : 0,
      ...(trace.slice(startIndex).find(t => t.redirectError) ? { errorCode: trace.slice(startIndex).find(t => t.redirectError).redirectError } : {}) });
  const refresh = await request(jar, `${chat}/api/auth/refresh`, { method: 'POST', headers: { Origin: chat }, body: {} });
  const data = JSON.parse(refresh.text);
  check(`${stage}_native_refresh`, refresh.status === 200 && typeof data.token === 'string', { status: refresh.status });
  const user = await request(jar, `${chat}/api/user`, { headers: { Authorization: `Bearer ${data.token}` } });
  const profile = JSON.parse(user.text);
  check(`${stage}_native_user_authenticated`, user.status === 200 && profile.email === identity.user.email, { status: user.status });
  check(`${stage}_ordinary_user_role`, profile.role === 'USER', { role: profile.role });
  const claims = JSON.parse(Buffer.from(data.token.split('.')[1], 'base64url'));
  check(`${stage}_same_issuer_subject`, claims.iss === identity.principal.issuer && claims.sub === identity.principal.subject,
    { subjectHash: hash(claims.sub), hasSessionId: typeof claims.sid === 'string' });
  return { token: data.token, claims };
}
async function native(jar, token, path, options = {}) {
  return request(jar, chat + path, { ...options, headers: { Origin: chat, Authorization: `Bearer ${token}`, ...options.headers } });
}
async function multipart(jar, token, path, formData) {
  const encoded = new Request('https://encoding.invalid', { method: 'POST', body: formData });
  return native(jar, token, path, { method: 'POST', headers: { 'Content-Type': encoded.headers.get('content-type') }, body: Buffer.from(await encoded.arrayBuffer()) });
}
async function logoutMain(jar) {
  const response = await request(jar, `${app}/api/identity/sign-out`, { method: 'POST', headers: { Origin: app }, body: {} });
  const data = JSON.parse(response.text);
  check(`${stage}_native_provider_logout`, response.status === 200 && typeof data.url === 'string');
  const page = await navigate(jar, data.url);
  check(`${stage}_provider_logout_completed`, page.status === 200 && new URL(page.url).origin === app);
}
async function suite() {
  stage = 'readiness';
  let ready = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    try { const health = await request(null, app + '/health'); ready = health.status === 200 && health.text.includes('algoverse-main'); }
    catch { /* A fresh local container can be starting. */ }
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  check('real_main_ready', ready);
  try {
    const previous = JSON.parse(await readFile(new URL('../evidence/main-identity-protocol.json', import.meta.url), 'utf8'));
    if (previous.trace?.some(t => t.origin === chat && t.path === '/oauth/openid')) {
      const deadline = Date.parse(previous.testedAt) + 306000;
      if (Date.now() < deadline) console.log(JSON.stringify({ event: 'preserving_existing_rate_window', seconds: Math.ceil((deadline - Date.now()) / 1000) }));
      while (Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, Math.min(10000, deadline - Date.now())));
    }
  } catch { /* A first run has no prior evidence. */ }
  stage = 'guest';
  const guest = new Jar();
  let response = await request(guest, app + '/');
  if (modalEntry) {
    check('first_visit_stays_on_real_home', response.status === 200 && response.text.includes('editorial-home') && !response.headers.location);
    check('home_has_modal_markup_and_three_entries', response.text.includes('<dialog') && response.text.includes('游客体验') && response.text.includes('立即注册'));
    if (themedEntry) check('home_entry_has_requested_copy_without_fake_password_fields', response.text.includes('欢迎来到智算万象') && response.text.includes('开启你的计算机科学探索之旅') && !response.text.includes('role="tablist"') && !response.text.includes('name="password"'));
    response = await request(guest, app + '/api/identity');
    check('first_visit_has_no_authenticated_identity_or_dismissal', response.status === 401 && JSON.parse(response.text).enabled === true && JSON.parse(response.text).entryDismissed === false);
    response = await request(guest, app + '/welcome');
    check('old_welcome_returns_to_home', response.status === 307 && new URL(response.headers.location, app).pathname === '/');
    for (const mode of ['login', 'register']) {
      response = await request(guest, app + `/${mode}?returnTo=%2Fexperiments%23workbench`);
      const location = new URL(response.headers.location, app);
      check(`legacy_${mode}_opens_home_modal`, response.status === 307 && location.pathname === '/' && location.searchParams.get('auth') === mode && location.searchParams.get('returnTo') === '/experiments#workbench');
    }
    const closed = new Jar();
    response = await request(closed, app + '/api/identity/guest', { method: 'POST', headers: { Origin: app, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'returnTo=%2F' });
    check('modal_dismiss_json_does_not_navigate', response.status === 200 && JSON.parse(response.text).success === true && !response.headers.location);
    response = await request(closed, app + '/api/identity');
    check('dismissal_persists_without_granting_identity', response.status === 401 && JSON.parse(response.text).entryDismissed === true && !JSON.parse(response.text).user);
    response = await request(closed, app + '/');
    check('dismissed_visitor_keeps_real_home', response.status === 200);
  } else {
    check('first_visit_has_three_entries', response.status === 307 && new URL(response.headers.location, response.url).pathname === '/welcome');
    response = await request(guest, app + '/welcome');
    check('main_welcome_buttons_enabled', response.status === 200 && !/<button[^>]*disabled/.test(response.text) && response.text.includes('游客体验'));
  }
  response = await request(guest, app + '/api/identity/guest', { method: 'POST', headers: { Origin: app, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'returnTo=%2F' });
  check('guest_entry_works', response.status === 303);
  response = await request(guest, app + '/');
  check('real_home_design_preserved', response.status === 200 && response.text.includes('editorial-home') && response.text.includes('发起实验') && response.text.includes('登录 / 注册'));
  for (const path of ['/experiments', '/learning-path']) {
    response = await request(guest, app + path);
    check(`guest_${path.slice(1)}`, response.status === 200);
  }
  response = await request(guest, app + '/ai-tutor');
  check('guest_ai_requires_login', response.status === 307 && new URL(response.headers.location, response.url).pathname === '/login');
  response = await request(guest, app + '/api/identity/guest', { method: 'POST', headers: { Origin: 'https://untrusted.invalid', 'Content-Type': 'application/x-www-form-urlencoded' }, body: '' });
  check('guest_cross_origin_denied', response.status === 403);
  response = await request(guest, app + '/api/experiments/history', { method: 'POST', headers: { Origin: app }, body: { question: 'P2A_GUEST_' + randomUUID() } });
  check('guest_temporary_workflow_saved', response.status === 201);
  const guestWorkflowId = JSON.parse(response.text).id;

  stage = 'registration';
  const registering = new Jar();
  const registrationPage = await start(registering, true);
  const registration = form(registrationPage.text, 'kc-register-form');
  check('native_registration_form', !!registration);
  const suffix = randomBytes(5).toString('hex');
  const registered = { username: `p2a-main-${suffix}`, email: `p2a-main-${suffix}@algoverse.invalid`, password: randomBytes(24).toString('base64url') + 'Aa9!' };
  await writeFile(new URL('../private/main-registered-account.json', import.meta.url), JSON.stringify(registered));
  const registeredPage = await navigate(registering, registration.action, { method: 'POST', headers: { Origin: auth, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...registration.values, username: registered.username, email: registered.email, firstName: 'P2A', lastName: '测试', password: registered.password, 'password-confirm': registered.password }).toString() });
  response = await request(registering, app + '/api/identity');
  check('registration_creates_real_main_session', response.status === 200 && JSON.parse(response.text).user?.email === registered.email, { status: response.status, callbackStatus: registeredPage.status });
  if (modalEntry) check('registration_returns_to_requested_query_and_fragment', new URL(registeredPage.url).searchParams.get('p2a_return') === 'modal' && new URL(registeredPage.url).hash === '#process');
  await logoutMain(registering);
  // The first existing account is LibreChat's native bootstrap administrator.
  // Exercise ordinary-user isolation with existing student B and this native registration.
  const actorA = accounts[1], actorB = registered;

  stage = 'A';
  const browser = guest;
  const identityA = await signIn(browser, actorA);
  const sessionA = await chatLogin(browser, identityA);
  const oldCookies = new Jar(); oldCookies.cookies = new Map(browser.cookies);
  if (entrySmoke) {
    stage = 'A_entry_logout';
    await logoutMain(browser);
    response = await request(oldCookies, app + '/api/identity');
    check('entry_main_logout_rejects_old_cookie', response.status === 401);
    response = await native(null, sessionA.token, '/api/user');
    check('entry_main_logout_rejects_chat_token_before_expiry', response.status === 401 && Date.now() < sessionA.claims.exp * 1000);
    stage = 'B_entry';
    const identityB = await signIn(browser, actorB);
    const sessionB = await chatLogin(browser, identityB);
    check('entry_two_accounts_have_distinct_subjects', identityA.principal.subject !== identityB.principal.subject);
    response = await native(browser, sessionB.token, '/api/auth/logout', { method: 'POST', body: {} });
    const logout = JSON.parse(response.text);
    check('entry_native_chat_logout_returns_provider', response.status === 200 && typeof logout.redirect === 'string');
    await navigate(browser, logout.redirect);
    response = await request(browser, app + '/api/identity');
    check('entry_chat_logout_revokes_main_session', response.status === 401);
    response = await native(null, sessionB.token, '/api/user');
    check('entry_chat_logout_rejects_old_bearer', response.status === 401 && Date.now() < sessionB.claims.exp * 1000);
    return;
  }
  const marker = `P2A_MAIN_${randomUUID()}`;
  response = await request(browser, app + '/api/experiments/history', { method: 'POST', headers: { Origin: app }, body: { question: marker } });
  check('A_main_workflow_persisted', response.status === 201, { status: response.status });
  const mainWorkflowId = JSON.parse(response.text).id;
  response = await request(browser, app + '/api/experiments/history');
  check('A_can_read_own_main_workflow', response.status === 200 && response.text.includes(mainWorkflowId));
  check('guest_data_not_silently_claimed', !response.text.includes(guestWorkflowId));
  let conversationId = randomUUID();
  const sourceConversationId = conversationId, messageId = randomUUID(), replyId = randomUUID();
  const now = new Date().toISOString();
  const conversation = { conversationId, title: marker, endpoint: 'P2A-No-Inference', model: 'p2a-disabled', branches: false, recursive: false, messages: [
    { messageId, conversationId, parentMessageId: null, sender: 'User', text: marker, isCreatedByUser: true, createdAt: now, updatedAt: now },
    { messageId: replyId, conversationId, parentMessageId: messageId, sender: 'Fixture', text: '这是合成记录。', isCreatedByUser: false, model: 'p2a-disabled', createdAt: now, updatedAt: now },
  ] };
  const imported = new FormData(); imported.append('file', new Blob([JSON.stringify(conversation)], { type: 'application/json' }), 'p2a-main-history.json');
  response = await multipart(browser, sessionA.token, '/api/convos/import', imported);
  check('A_native_history_persisted', response.status === 201, { status: response.status });
  // Native import intentionally replaces source IDs. Resolve the persisted ID
  // through A's own list before testing ownership or retention.
  response = await native(browser, sessionA.token, '/api/convos');
  const importedRows = JSON.parse(response.text);
  const savedConversations = Array.isArray(importedRows) ? importedRows : importedRows.conversations ?? [];
  const savedConversation = savedConversations.find(row => row.title === marker);
  check('A_resolves_native_import_id', response.status === 200 && typeof savedConversation?.conversationId === 'string');
  conversationId = savedConversation.conversationId;
  check('native_import_replaces_source_id', conversationId !== sourceConversationId);
  response = await native(browser, sessionA.token, `/api/messages/${conversationId}`);
  check('A_can_read_saved_messages', response.status === 200 && response.text.includes(marker));
  response = await native(browser, sessionA.token, '/api/memories', { method: 'POST', body: { key: 'p_main_' + hash(marker).replace(/[0-9]/g, ''), value: marker } });
  check('A_native_memory_persisted', response.status === 201, { status: response.status,
    ...(response.status !== 201 ? { serverError: JSON.parse(response.text).message ?? JSON.parse(response.text).error } : {}) });
  response = await native(browser, sessionA.token, '/api/keys', { method: 'PUT', body: { name: 'p2a_main_dummy', value: 'SYNTHETIC_NOT_A_PROVIDER_KEY', expiresAt: null } });
  check('A_native_dummy_key_persisted', response.status === 201, { status: response.status });
  const file = new FormData();
  file.append('endpoint', 'P2A-No-Inference'); file.append('endpointType', 'custom');
  file.append('file_id', randomUUID()); file.append('message_file', 'true'); file.append('tool_resource', 'context');
  file.append('file', new Blob([`# ${marker}\nprint(2 + 2)\n`], { type: 'text/x-python' }), 'p2a-main-synthetic.py');
  response = await multipart(browser, sessionA.token, '/api/files', file);
  const uploadStatus = response.status;
  console.log(JSON.stringify({ event: 'native_upload_response_shape', status: response.status, contentType: response.headers['content-type'], bytes: Buffer.byteLength(response.text), sse: response.text.startsWith('event:') || response.text.startsWith('data:'), html: /<!doctype|<html/i.test(response.text.slice(0, 80)) }));
  const ownFiles = await native(browser, sessionA.token, '/api/files');
  const fileRows = JSON.parse(ownFiles.text);
  const list = Array.isArray(fileRows) ? fileRows : fileRows.files ?? fileRows.data ?? [];
  const uploadedFile = list.filter(f => f.filename === 'p2a-main-synthetic.py').sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  const fileId = uploadedFile?.file_id;
  check('A_native_file_persisted', uploadStatus === 200 && ownFiles.status === 200 && typeof fileId === 'string', { status: uploadStatus });

  stage = 'A_other_session';
  const other = new Jar();
  const otherIdentity = await signIn(other, actorA);
  const otherChat = await chatLogin(other, otherIdentity);
  response = await request(null, app + '/api/auth/backchannel-logout', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'logout_token=invalid' });
  check('forged_main_logout_notification_denied', response.status === 400);
  response = await request(null, chat + '/oauth/openid/backchannel-logout', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'logout_token=invalid' });
  check('forged_chat_logout_notification_denied', response.status === 400);
  response = await request(browser, app + '/api/identity/sign-out', { method: 'POST', headers: { Origin: 'https://untrusted.invalid' }, body: {} });
  check('cross_origin_logout_denied', response.status === 403);

  stage = 'A_logout';
  await logoutMain(browser);
  response = await request(oldCookies, app + '/api/identity');
  check('old_main_cookie_rejected', response.status === 401, { status: response.status });
  response = await native(null, sessionA.token, '/api/user');
  check('old_bearer_rejected_before_expiry', response.status === 401 && Date.now() < sessionA.claims.exp * 1000, { status: response.status, beforeNaturalExpiry: Date.now() < sessionA.claims.exp * 1000 });
  response = await request(oldCookies, chat + '/api/auth/refresh', { method: 'POST', headers: { Origin: chat }, body: {} });
  check('old_refresh_rejected', [401, 403].includes(response.status), { status: response.status });
  response = await request(other, app + '/api/identity');
  check('other_browser_main_session_preserved', response.status === 200);
  response = await native(other, otherChat.token, '/api/user');
  check('other_browser_chat_session_preserved', response.status === 200);

  stage = 'B_same_browser';
  const identityB = await signIn(browser, actorB);
  const sessionB = await chatLogin(browser, identityB);
  check('account_switch_has_different_subject', identityA.principal.subject !== identityB.principal.subject);
  response = await request(browser, app + '/api/experiments/history');
  check('B_cannot_list_A_main_workflow', response.status === 200 && !response.text.includes(mainWorkflowId));
  response = await request(browser, app + '/api/experiments/history', { method: 'PUT', headers: { Origin: app }, body: { id: mainWorkflowId, focus: 'idea' } });
  check('B_cannot_update_A_main_workflow', response.status === 404, { status: response.status });
  response = await native(browser, sessionB.token, '/api/convos');
  check('B_cannot_list_A_history', response.status === 200 && !response.text.includes(marker));
  response = await native(browser, sessionB.token, `/api/messages/${conversationId}`);
  check('B_cannot_read_A_messages_directly', [403, 404].includes(response.status), { status: response.status });
  response = await native(browser, sessionB.token, '/api/memories');
  check('B_cannot_list_A_memories', response.status === 200 && !response.text.includes(marker));
  response = await native(browser, sessionB.token, '/api/keys?name=p2a_main_dummy');
  check('B_cannot_read_A_dummy_key', response.status === 200 && JSON.parse(response.text).expiresAt === null);
  response = await native(browser, sessionB.token, '/api/files');
  check('B_cannot_list_A_files', response.status === 200 && !response.text.includes(fileId));
  response = await native(browser, sessionB.token, `/api/files/${fileId}/preview`);
  check('B_cannot_read_A_file_directly', [403, 404].includes(response.status), { status: response.status });
  response = await native(browser, sessionA.token, '/api/user');
  check('B_cookies_do_not_revive_old_A_bearer', response.status === 401);
  check('old_A_request_does_not_expire_B_cookie', !(response.headers['set-cookie'] ?? []).some(value => /refreshToken=;/.test(value)));
  response = await native(browser, sessionB.token, '/api/user');
  check('B_session_survives_old_A_request', response.status === 200);

  stage = 'B_chat_logout';
  response = await native(browser, sessionB.token, '/api/auth/logout', { method: 'POST', body: {} });
  const logout = JSON.parse(response.text);
  check('native_chat_logout_returns_provider', response.status === 200 && typeof logout.redirect === 'string', { status: response.status });
  await navigate(browser, logout.redirect);
  response = await request(browser, app + '/api/identity');
  check('chat_logout_revokes_main_session', response.status === 401);
  response = await native(null, sessionB.token, '/api/user');
  check('chat_logout_rejects_own_old_bearer', response.status === 401 && Date.now() < sessionB.claims.exp * 1000);

  stage = 'A_relogin';
  await logoutMain(other);
  const identityAgain = await signIn(browser, actorA);
  const chatAgain = await chatLogin(browser, identityAgain);
  check('relogin_keeps_main_account_id', identityAgain.user.id === identityA.user.id);
  response = await request(browser, app + '/api/experiments/history');
  check('relogin_keeps_main_workflow', response.status === 200 && response.text.includes(mainWorkflowId));
  response = await native(browser, chatAgain.token, `/api/messages/${conversationId}`);
  check('relogin_keeps_history', response.status === 200 && response.text.includes(marker));
  await logoutMain(browser);
  response = await request(browser, app + '/api/experiments/history');
  check('logout_restores_only_visitor_namespace', response.status === 200 && response.text.includes(guestWorkflowId) && !response.text.includes(mainWorkflowId));
}
async function cookieSuite() {
  stage = 'cookie_cleanup';
  const browser = new Jar();
  await signIn(browser, accounts[1]);
  const name = '__Secure-algoverse.session_token';
  const credential = [...browser.cookies.values()].find(c => c.host === new URL(app).hostname && c.name === name);
  check('main_cookie_secure_httponly_host_only', !!credential?.secure && !!credential?.httpOnly && !credential?.domainAttribute);
  const stale = new Jar(); stale.cookies = new Map(browser.cookies);
  let response = await request(browser, app + '/api/auth/sign-out', { method: 'POST', headers: { Origin: app }, body: {} });
  const data = JSON.parse(response.text);
  check('native_signout_endpoint_clears_cookie', response.status === 200 && ![...browser.cookies.values()].some(c => c.host === new URL(app).hostname && c.name === name));
  await navigate(browser, data.url);
  response = await request(stale, app + '/api/identity');
  check('stale_session_rejected_and_cookie_expired', response.status === 401 && ![...stale.cookies.values()].some(c => c.host === new URL(app).hostname && c.name === name));
  for (const value of ['https://evil.invalid', '//evil.invalid', '/.//evil.invalid', '/folder/..//evil.invalid']) {
    response = await request(browser, app + '/api/identity/guest', { method: 'POST', headers: { Origin: app, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ returnTo: value }).toString() });
    check('unsafe_return_path_stays_on_main_' + results.length, response.status === 303 && new URL(response.headers.location, app).origin === app && new URL(response.headers.location, app).pathname === '/');
  }
}
const cookieOnly = process.argv.includes('--cookie-only');
try { await (cookieOnly ? cookieSuite() : suite()); }
catch (error) {
  results.push({ name: 'suite_error', stage, passed: false, error: /^[a-zA-Z0-9_ -]{1,120}$/.test(error.message) ? error.message : 'Protocol request failed' });
  console.error(JSON.stringify(results.at(-1))); process.exitCode = 1;
}
await mkdir(new URL('../evidence/', import.meta.url), { recursive: true });
await writeFile(new URL(cookieOnly ? '../evidence/main-identity-cookie.json' : themedEntry ? '../evidence/themed-entry-protocol.json' : modalEntry ? '../evidence/modal-entry-protocol.json' : '../evidence/main-identity-protocol.json', import.meta.url), JSON.stringify({
  testedAt: new Date().toISOString(), modelRequests: 0, browserAutomation: false, tlsVerification: true,
  syntheticOnly: true, results, trace, limitations: ['HTTP protocol checks do not prove browser SameSite behavior, visual layout, or UI cache clearing.'],
}, null, 2));
