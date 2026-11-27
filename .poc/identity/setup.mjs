// Generates ONLY synthetic P2-A secrets. Never reads an existing environment file.
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('./', import.meta.url));
const privateDir = path.join(root, 'private');
try { await access(path.join(privateDir, 'generated.json')); console.log('P2-A synthetic configuration already exists; preserved.'); process.exit(0); } catch {}
await mkdir(path.join(privateDir, 'tls'), { recursive: true });
const random = () => randomBytes(32).toString('hex');
const appOrigin = 'https://app.p2a.localhost:3443';
const chatOrigin = 'https://chat.p2a.localhost:3443';
const issuer = 'https://auth.p2a.localhost:3443/realms/algoverse-p2a';
const secrets = { pgRoot: random(), pgKeycloak: random(), pgApp: random(), mongoRoot: random(), mongoApp: random(), appClient: random(), chatClient: random(), ba: random(), admin: random() };
const accounts = ['a', 'b'].map(n => ({ id: randomUUID(), username: `p2a-student-${n}`, email: `p2a-student-${n}@algoverse.invalid`, password: random() }));
async function save(name, text) { await writeFile(path.join(privateDir, name), text, { mode: 0o600 }); }
const env = entries => Object.entries(entries).map(([k,v])=>`${k}=${v}`).join('\n')+'\n';
await save('postgres.env', env({POSTGRES_USER:'p2a_bootstrap',POSTGRES_PASSWORD:secrets.pgRoot,POSTGRES_DB:'postgres',P2A_KEYCLOAK_PASSWORD:secrets.pgKeycloak,P2A_APP_PASSWORD:secrets.pgApp}));
await save('keycloak.env', env({KC_DB:'postgres',KC_DB_URL:'jdbc:postgresql://postgres:5432/keycloak_p2a',KC_DB_USERNAME:'keycloak_p2a',KC_DB_PASSWORD:secrets.pgKeycloak,KC_BOOTSTRAP_ADMIN_USERNAME:'p2a-bootstrap',KC_BOOTSTRAP_ADMIN_PASSWORD:secrets.admin}));
await save('app.env', env({DATABASE_URL:`postgresql://algoverse_p2a:${secrets.pgApp}@postgres:5432/algoverse_p2a`,BETTER_AUTH_SECRET:secrets.ba,BETTER_AUTH_URL:appOrigin,P2A_ISSUER:issuer,P2A_OIDC_CLIENT_ID:'algoverse-p2a',P2A_OIDC_CLIENT_SECRET:secrets.appClient,P2A_CHAT_URL:chatOrigin}));
await save('mongo.env', env({MONGO_INITDB_ROOT_USERNAME:'p2a_bootstrap',MONGO_INITDB_ROOT_PASSWORD:secrets.mongoRoot,MONGO_INITDB_DATABASE:'LibreChatP2A',P2A_MONGO_APP_PASSWORD:secrets.mongoApp}));
await save('librechat.env', env({MONGO_URI:`mongodb://librechat_p2a:${secrets.mongoApp}@mongodb:27017/LibreChatP2A?authSource=LibreChatP2A`,CREDS_KEY:random(),CREDS_IV:randomBytes(16).toString('hex'),JWT_SECRET:random(),JWT_REFRESH_SECRET:random(),OPENID_SESSION_SECRET:random(),OPENID_CLIENT_ID:'librechat-p2a',OPENID_CLIENT_SECRET:secrets.chatClient,OPENID_ISSUER:issuer}));
const client = (id,secret,origin,callback) => ({clientId:id,secret,protocol:'openid-connect',enabled:true,publicClient:false,standardFlowEnabled:true,directAccessGrantsEnabled:false,serviceAccountsEnabled:false,redirectUris:[origin+callback],webOrigins:[origin],attributes:{'pkce.code.challenge.method':'S256','post.logout.redirect.uris':origin+'/*'}});
const realm = {realm:'algoverse-p2a',enabled:true,displayName:'AlgoVerse · 登录验证',sslRequired:'all',registrationAllowed:false,resetPasswordAllowed:false,rememberMe:false,loginWithEmailAllowed:true,accessTokenLifespan:300,ssoSessionIdleTimeout:1800,ssoSessionMaxLifespan:3600,eventsEnabled:true,eventsExpiration:86400,enabledEventTypes:['LOGIN','LOGIN_ERROR','CODE_TO_TOKEN','CODE_TO_TOKEN_ERROR','LOGOUT','REFRESH_TOKEN','REFRESH_TOKEN_ERROR'],clients:[client('algoverse-p2a',secrets.appClient,appOrigin,'/api/auth/callback/keycloak-p2a'),client('librechat-p2a',secrets.chatClient,chatOrigin,'/oauth/openid/callback')],users:accounts.map((a,n)=>({id:a.id,username:a.username,email:a.email,emailVerified:true,enabled:true,firstName:'P2-A',lastName:n?'同学乙':'同学甲',credentials:[{type:'password',value:a.password,temporary:false}]}))};
await save('realm.json', JSON.stringify(realm,null,2));
await save('accounts.json', JSON.stringify(accounts,null,2));
const openssl = process.env.P2A_OPENSSL;
if (!openssl) throw new Error('Set P2A_OPENSSL to the existing Git OpenSSL executable. No certificate store will be modified.');
const tls = path.join(privateDir,'tls');
const run = args => {const r=spawnSync(openssl,args,{cwd:tls,encoding:'utf8',stdio:['ignore','pipe','pipe']});if(r.status!==0)throw new Error(`OpenSSL failed (${r.status}); no TLS bypass is allowed.`);};
run(['req','-x509','-newkey','rsa:3072','-sha256','-days','30','-nodes','-keyout','ca.key','-out','ca.crt','-subj','/CN=AlgoVerse P2A Synthetic Local CA']);
run(['req','-newkey','rsa:3072','-nodes','-keyout','server.key','-out','server.csr','-subj','/CN=*.p2a.localhost']);
await writeFile(path.join(tls,'leaf.ext'),'subjectAltName=DNS:*.p2a.localhost\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n');
run(['x509','-req','-in','server.csr','-CA','ca.crt','-CAkey','ca.key','-CAcreateserial','-out','server.crt','-days','7','-sha256','-extfile','leaf.ext']);
await save('generated.json',JSON.stringify({generatedAt:new Date().toISOString(),appOrigin,chatOrigin,issuer,syntheticAccounts:accounts.map(({id,username})=>({id,username})),note:'Synthetic local-only secrets; no existing AlgoVerse or LibreChat files were read.'},null,2));
console.log('Generated isolated synthetic configuration and seven-day TLS certificate. System trust store unchanged.');
