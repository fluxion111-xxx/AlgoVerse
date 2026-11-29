// Protocol checks with synthetic bootstrap only. This is not browser automation.
import https from 'node:https';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
const app = 'https://portal-so.p2a.localhost:3444';
const chat = 'https://chat-so.p2a.localhost:3444';
const issuer = `${app}/sso/realms/algoverse-so`;
const ca = await readFile(new URL('../private/same-origin/ca.crt', import.meta.url));
const accounts = JSON.parse(await readFile(new URL('../private/same-origin/accounts.json', import.meta.url), 'utf8'));
const bootstrap = accounts.find(a => a.email === 'so-bootstrap@algoverse.invalid');
if (!bootstrap) throw new Error('Synthetic bootstrap account missing.');
const trace = [], results = [];
const check = (name, passed) => {
  results.push({ name, passed: Boolean(passed) }); console.log(JSON.stringify(results.at(-1)));
  if (!passed) throw new Error(name);
};
class Jar {
  values = new Map();
  header(url) { return [...this.values.values()].filter(c => c.host === url.hostname && url.pathname.startsWith(c.path))
    .map(c => `${c.name}=${c.value}`).join('; '); }
  receive(url, values = []) {
    for (const value of values) {
      const [pair, ...attributes] = value.split(';'), split = pair.indexOf('=');
      const name = pair.slice(0, split), content = pair.slice(split + 1);
      const path = attributes.find(a => /^\s*path=/i.test(a))?.trim().slice(5) ?? '/';
      const key = `${url.hostname}|${path}|${name}`;
      if (attributes.some(a => /^\s*max-age=0\s*$/i.test(a) || /^\s*expires=/i.test(a) && Date.parse(a.trim().slice(8)) <= Date.now())) this.values.delete(key);
      else this.values.set(key, { host: url.hostname, path, name, value: content });
    }
  }
}
async function request(jar, value, options = {}) {
  const url = new URL(value);
  if (![app, chat].includes(url.origin)) throw new Error('Unexpected test destination.');
  let body = options.body;
  const headers = { 'User-Agent': 'Mozilla/5.0 AlgoVerse-SameOrigin-Protocol/1.0', ...options.headers };
  if (jar?.header(url)) headers.Cookie = jar.header(url);
  if (body && typeof body !== 'string') { body = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
  if (body) headers['Content-Length'] = Buffer.byteLength(body);
  const response = await new Promise((resolve, reject) => {
    const req = https.request(url, { ca, rejectUnauthorized: true, method: options.method ?? 'GET', headers, timeout: 15000,
      lookup: (_host, opts, callback) => callback(null, opts.all ? [{ address: '127.0.0.1', family: 4 }] : '127.0.0.1', 4),
    }, res => {
      const chunks = []; let size = 0;
      res.on('data', chunk => { size += chunk.length; if (size > 8_000_000) req.destroy(new Error('Response too large')); else chunks.push(chunk); });
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8'), url: url.href }));
    });
    req.on('error', reject); req.on('timeout', () => req.destroy(new Error('Request timeout'))); req.end(body);
  });
  if (jar) jar.receive(url, response.headers['set-cookie']);
  trace.push({ origin: url.origin, path: url.pathname, method: options.method ?? 'GET', status: response.status });
  return response;
}
async function navigate(jar, url, options) {
  let response = await request(jar, url, options);
  for (let i = 0; response.headers.location && [301,302,303,307,308].includes(response.status); i++) {
    if (i >= 12) throw new Error('Redirect loop');
    response = await request(jar, new URL(response.headers.location, response.url));
  }
  return response;
}
const decode = text => text.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'");
const field = (tag, name) => decode(new RegExp(`\\b${name}=["']([^"']*)["']`, 'i').exec(tag)?.[1] ?? '');
function form(html) {
  const tag = /<form\b[^>]*\bid=["']kc-form-login["'][^>]*>/i.exec(html)?.[0];
  if (!tag) return null;
  const section = html.slice(html.indexOf(tag)).split('</form>')[0], hidden = {};
  for (const input of section.matchAll(/<input\b[^>]*>/gi)) {
    if (field(input[0], 'type') === 'hidden' && field(input[0], 'name')) hidden[field(input[0], 'name')] = field(input[0], 'value');
  }
  return { action: field(tag, 'action'), hidden };
}
try {
  let response = await request(null, issuer + '/.well-known/openid-configuration');
  const metadata = JSON.parse(response.text);
  check('native_discovery_exact_same_origin_issuer', response.status === 200 && metadata.issuer === issuer && metadata.authorization_endpoint.startsWith(issuer));
  response = await request(null, app + '/api/identity');
  check('main_unauthenticated_and_embedded_mode_enabled', response.status === 401 && JSON.parse(response.text).embeddedLogin === true);
  response = await request(null, app + '/');
  check('original_home_served_without_redirect', response.status === 200 && response.text.includes('editorial-home') && !response.headers.location);
  response = await request(null, app + '/sso/admin/'); check('provider_admin_not_public', response.status === 404);
  const jar = new Jar(), attempt = randomUUID();
  response = await request(jar, app + '/api/auth/sign-in/social', { method: 'POST', headers: { Origin: app },
    body: { provider: 'keycloak-p2a', callbackURL: `/auth/embedded-complete?attempt=${attempt}`, disableRedirect: true } });
  check('native_better_auth_signin_start', response.status === 200);
  const authorization = new URL(JSON.parse(response.text).url);
  check('authorization_code_pkce_state_nonce', authorization.origin === app && authorization.pathname.startsWith('/sso/') &&
    authorization.searchParams.get('response_type') === 'code' && authorization.searchParams.get('code_challenge_method') === 'S256' &&
    authorization.searchParams.get('state') && authorization.searchParams.get('nonce'));
  response = await navigate(jar, authorization);
  const login = form(response.text);
  check('real_native_username_password_form', response.status === 200 && login && response.text.includes('name="password"') && response.text.includes('name="username"'));
  check('native_frame_security_unchanged', response.headers['x-frame-options'] === 'SAMEORIGIN' && response.headers['content-security-policy']?.includes("frame-ancestors 'self'"));
  check('native_form_and_action_same_origin', new URL(login.action).origin === app && new URL(login.action).pathname.startsWith('/sso/'));
  check('theme_and_frame_presentation_script_available', response.text.includes('欢迎来到智算万象') && response.text.includes('same-origin-frame.js'));
  response = await navigate(jar, login.action, { method: 'POST', headers: { Origin: app, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...login.hidden, username: bootstrap.username, password: bootstrap.password }).toString() });
  check('native_callback_reaches_completion_page', new URL(response.url).pathname === '/auth/embedded-complete' && new URL(response.url).searchParams.get('attempt') === attempt);
  response = await request(jar, app + '/api/identity');
  const identity = JSON.parse(response.text);
  check('native_main_session_created', response.status === 200 && identity.user.email === bootstrap.email && identity.principal.issuer === issuer);
  response = await request(jar, app + '/api/auth/get-session');
  check('logout_credential_not_exposed', !response.text.includes('oidcLogoutToken'));
  response = await request(jar, app + '/ai-tutor');
  check('main_points_to_isolated_native_chat', response.status === 307 && new URL(response.headers.location).origin === chat);
  const start = trace.length;
  response = await navigate(jar, chat + '/oauth/openid');
  check('native_chat_sso_without_second_password', !form(response.text) && trace.slice(start).some(t => t.origin === chat && t.path === '/oauth/openid/callback') && new URL(response.url).pathname !== '/login');
  response = await request(jar, chat + '/api/auth/refresh', { method: 'POST', headers: { Origin: chat }, body: {} });
  const refreshed = JSON.parse(response.text);
  check('native_librechat_refresh', response.status === 200 && typeof refreshed.token === 'string');
  const claims = JSON.parse(Buffer.from(refreshed.token.split('.')[1], 'base64url'));
  check('both_apps_same_issuer_and_subject', claims.iss === identity.principal.issuer && claims.sub === identity.principal.subject);
  response = await request(jar, chat + '/api/user', { headers: { Authorization: `Bearer ${refreshed.token}` } });
  const profile = JSON.parse(response.text);
  check('native_librechat_synthetic_user_role', response.status === 200 && profile.email === bootstrap.email && profile.role === 'USER');
  const frozen = new Jar(); frozen.values = new Map(jar.values);
  response = await request(jar, app + '/api/identity/sign-out', { method: 'POST', headers: { Origin: app }, body: {} });
  const logout = JSON.parse(response.text);
  check('native_provider_logout_url', response.status === 200 && new URL(logout.url).origin === app && new URL(logout.url).pathname === new URL(issuer).pathname + '/protocol/openid-connect/logout');
  response = await navigate(jar, logout.url); check('native_logout_completed', response.status === 200 && new URL(response.url).origin === app);
  response = await request(frozen, app + '/api/identity'); check('main_old_cookie_rejected', response.status === 401);
  response = await request(null, chat + '/api/user', { headers: { Authorization: `Bearer ${refreshed.token}` } });
  check('signed_backchannel_revokes_native_chat_before_expiry', response.status === 401 && Date.now() < claims.exp * 1000);
  console.log(JSON.stringify({ subjectHash: createHash('sha256').update(identity.principal.subject).digest('hex'), syntheticBootstrapOnly: true, browserVerified: false }));
} catch (error) {
  console.error(JSON.stringify({ failed: true, message: error.message })); process.exitCode = 1;
} finally {
  await writeFile(new URL('../evidence/same-origin-native-auth.json', import.meta.url), JSON.stringify({ checkedAt: new Date().toISOString(),
    results, trace, syntheticBootstrapOnly: true, manualStudentsUsed: false, browserAutomation: false, browserEmbeddingVerified: false,
    realDataUsed: false, modelRequests: 0, credentialsPrinted: false }, null, 2));
}
