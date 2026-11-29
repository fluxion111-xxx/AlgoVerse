// Extend the retained POC using fresh synthetic identities and logical databases.
// Never read production/Arlo settings or copy existing account records.
import { randomBytes, randomUUID } from 'node:crypto';
import { access, mkdir, readFile, writeFile, cp } from 'node:fs/promises';
const base = new URL('../', import.meta.url);
const privateDir = new URL('private/same-origin/', base);
const app = 'https://portal-so.p2a.localhost:3444';
const chat = 'https://chat-so.p2a.localhost:3444';
const issuer = `${app}/sso/realms/algoverse-so`;
const marker = JSON.parse(await readFile(new URL('private/same-origin/preflight.json', base), 'utf8')).marker;
const tlsState = JSON.parse(await readFile(new URL('private/mkcert-state.json', base), 'utf8'));
let settings;
try { settings = JSON.parse(await readFile(new URL('auth-state.json', privateDir), 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
if (!settings) {
  const secret = () => randomBytes(32).toString('hex');
  settings = { preparedAt: new Date().toISOString(), app, chat, issuer, marker,
    pgApp: secret(), pgKeycloak: secret(), mongoApp: secret(), appClient: secret(), chatClient: secret(),
    betterAuth: secret(), admin: secret(), credsKey: secret(), credsIv: randomBytes(16).toString('hex'),
    jwt: secret(), jwtRefresh: secret(), openidSession: secret() };
  const accounts = ['bootstrap', 'student-a', 'student-b'].map((name, i) => ({
    id: randomUUID(), username: `so-${name}`, email: `so-${name}@algoverse.invalid`,
    password: `So-${i}-${randomBytes(12).toString('base64url')}`, firstName: '同源验证', lastName: name,
  }));
  await writeFile(new URL('accounts.json', privateDir), JSON.stringify(accounts, null, 2), { mode: 0o600, flag: 'wx' });
  await writeFile(new URL('auth-state.json', privateDir), JSON.stringify(settings, null, 2), { mode: 0o600, flag: 'wx' });
}
if (settings.issuer !== issuer || settings.app !== app) throw new Error('Existing same-origin state has a different issuer.');
const accounts = JSON.parse(await readFile(new URL('accounts.json', privateDir), 'utf8'));
if (accounts.length !== 3 || accounts.some(a => !/^so-(bootstrap|student-[ab])@algoverse\.invalid$/.test(a.email))) throw new Error('Synthetic accounts only.');
async function save(name, value) { await writeFile(new URL(name, privateDir), value, { mode: 0o600 }); }
const env = values => Object.entries(values).map(([key, value]) => `${key}=${value}`).join('\n') + '\n';
await save('app.env', env({
  DATABASE_URL: `postgresql://algoverse_so:${settings.pgApp}@postgres:5432/algoverse_so`,
  BETTER_AUTH_SECRET: settings.betterAuth, BETTER_AUTH_URL: app, P2A_ISSUER: issuer,
  P2A_OIDC_CLIENT_ID: 'algoverse-so', P2A_OIDC_CLIENT_SECRET: settings.appClient,
  ALGOVERSE_IDENTITY_ENABLED: 'true', ALGOVERSE_AUTH_MODAL_MODE: 'same-origin',
  ALGOVERSE_ARLO_BACKEND: 'librechat', LIBRECHAT_PUBLIC_URL: chat,
  ALGOVERSE_DATA_DIR: '/app/data/experiments',
}));
await save('keycloak.env', env({ KC_DB: 'postgres', KC_DB_URL: 'jdbc:postgresql://postgres:5432/keycloak_so',
  KC_DB_USERNAME: 'keycloak_so', KC_DB_PASSWORD: settings.pgKeycloak,
  KC_BOOTSTRAP_ADMIN_USERNAME: 'so-bootstrap-admin', KC_BOOTSTRAP_ADMIN_PASSWORD: settings.admin }));
await save('librechat.env', env({
  MONGO_URI: `mongodb://librechat_so:${settings.mongoApp}@mongodb:27017/LibreChatSO?authSource=LibreChatSO`,
  CREDS_KEY: settings.credsKey, CREDS_IV: settings.credsIv, JWT_SECRET: settings.jwt,
  JWT_REFRESH_SECRET: settings.jwtRefresh, OPENID_SESSION_SECRET: settings.openidSession,
  OPENID_CLIENT_ID: 'librechat-so', OPENID_CLIENT_SECRET: settings.chatClient, OPENID_ISSUER: issuer,
}));
const client = (clientId, secret, origin, callback, backchannel) => ({
  clientId, secret, protocol: 'openid-connect', enabled: true, publicClient: false,
  standardFlowEnabled: true, directAccessGrantsEnabled: false, serviceAccountsEnabled: false,
  redirectUris: [origin + callback], webOrigins: [origin], attributes: {
    'pkce.code.challenge.method': 'S256', 'post.logout.redirect.uris': origin + '/*',
    'backchannel.logout.url': backchannel, 'backchannel.logout.session.required': 'true',
  },
});
await save('realm.json', JSON.stringify({ realm: 'algoverse-so', enabled: true,
  displayName: '智算万象 · 同源隔离验证', sslRequired: 'all', registrationAllowed: true,
  resetPasswordAllowed: false, rememberMe: false, loginWithEmailAllowed: true,
  loginTheme: 'p2a', internationalizationEnabled: true, supportedLocales: ['zh-CN', 'en'], defaultLocale: 'zh-CN',
  accessTokenLifespan: 300, ssoSessionIdleTimeout: 1800, ssoSessionMaxLifespan: 3600,
  eventsEnabled: true, eventsExpiration: 86400,
  enabledEventTypes: ['LOGIN','LOGIN_ERROR','CODE_TO_TOKEN','CODE_TO_TOKEN_ERROR','LOGOUT','REFRESH_TOKEN','REFRESH_TOKEN_ERROR'],
  clients: [client('algoverse-so', settings.appClient, app, '/api/auth/callback/keycloak-p2a', 'http://so-app:3000/api/auth/backchannel-logout'),
    client('librechat-so', settings.chatClient, chat, '/oauth/openid/callback', 'http://so-librechat:3090/logout')],
  users: accounts.map(a => ({ id: a.id, username: a.username, email: a.email, emailVerified: true,
    firstName: a.firstName, lastName: a.lastName, enabled: true,
    credentials: [{ type: 'password', value: a.password, temporary: false }] })),
}, null, 2));
// SQL values are generated hex; database/role names are fixed, never user input.
await save('init-postgres.sql', String.raw`\set ON_ERROR_STOP on
SELECT 'CREATE ROLE algoverse_so LOGIN PASSWORD ''${settings.pgApp}''' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='algoverse_so') \gexec
SELECT 'CREATE ROLE keycloak_so LOGIN PASSWORD ''${settings.pgKeycloak}''' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='keycloak_so') \gexec
SELECT 'CREATE DATABASE algoverse_so OWNER algoverse_so' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname='algoverse_so') \gexec
SELECT 'CREATE DATABASE keycloak_so OWNER keycloak_so' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname='keycloak_so') \gexec
REVOKE CONNECT ON DATABASE algoverse_so FROM PUBLIC;
REVOKE CONNECT ON DATABASE keycloak_so FROM PUBLIC;
GRANT CONNECT ON DATABASE algoverse_so TO algoverse_so;
GRANT CONNECT ON DATABASE keycloak_so TO keycloak_so;
`);
await save('init-mongo.js', `if(!db.getSiblingDB('admin').auth(process.env.MONGO_INITDB_ROOT_USERNAME,process.env.MONGO_INITDB_ROOT_PASSWORD)) throw new Error('Bootstrap auth failed');
const target=db.getSiblingDB('LibreChatSO');
if(!target.getUser('librechat_so')) target.createUser({user:'librechat_so',pwd:'${settings.mongoApp}',roles:[{role:'readWrite',db:'LibreChatSO'}]});
print(JSON.stringify({sameOriginMongoReady:true,database:'LibreChatSO'}));
`);
await mkdir(new URL('main-data/', privateDir), { recursive: true });
await mkdir(new URL('main-shell/', privateDir), { recursive: true });
await cp(new URL('../../integration/arlo/shell/', base), new URL('main-shell/', privateDir), { recursive: true });
const { readdir } = await import('node:fs/promises');
for (const file of await readdir(new URL('main-shell/', privateDir))) {
  if (!/\.(html|js|conf)$/.test(file)) continue;
  const url = new URL(`main-shell/${file}`, privateDir);
  const text = await readFile(url, 'utf8');
  await writeFile(url, text.replaceAll('http://127.0.0.1:3000', app).replaceAll('http://localhost:3000', app)
    .replaceAll('href="/c/new?spec=arlo-deepseek-flash"', `href="${app}/ai-tutor"`));
}
for (const file of ['identity-entry.html','identity-entry.js']) await cp(new URL(file, import.meta.url),new URL(`main-shell/${file}`,privateDir));
await cp(new URL('keycloak-theme/p2a/', base), new URL('theme/p2a/', privateDir), { recursive: true });
const properties = new URL('theme/p2a/login/theme.properties', privateDir);
await writeFile(properties, (await readFile(properties, 'utf8'))
  .replace('https://app.p2a.localhost:3443', app)
  .replace('js/form-presentation-v1.js', 'js/form-presentation-v1.js js/same-origin-frame.js') + '\n');
await cp(new URL('frame-theme.js', import.meta.url), new URL('theme/p2a/login/resources/js/same-origin-frame.js', privateDir));
const themeCss = new URL('theme/p2a/login/resources/css/algoverse-auth-v3.css', privateDir);
await writeFile(themeCss, await readFile(themeCss, 'utf8') + '\n' + await readFile(new URL('frame-theme.css', import.meta.url), 'utf8'));
await save('ca.crt', await readFile(`${tlsState.LocalPath}/ca/rootCA.pem`));
console.log(JSON.stringify({ sameOriginPrepared: true, issuer, databases: ['algoverse_so','keycloak_so','LibreChatSO'],
  syntheticAccounts: accounts.length, secretsPrinted: false, credentialsMigrated: false }));
