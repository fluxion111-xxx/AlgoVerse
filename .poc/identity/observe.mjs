// Read-only evidence collector for the named synthetic P2-A environment.
// Never emits credential columns, token responses, cookie values or raw logs.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash, X509Certificate } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';

const execute = promisify(execFile);
const stage = process.argv[2] ?? 'baseline';
if (!/^[a-z0-9-]{1,40}$/.test(stage)) throw new Error('Use a short stage label.');
const issuer = 'https://auth.p2a.localhost:3443/realms/algoverse-p2a';
const emails = ['p2a-student-a@algoverse.invalid', 'p2a-student-b@algoverse.invalid'];
const fingerprint = value => value ? createHash('sha256').update(String(value)).digest('hex') : null;
async function docker(args) {
  const { stdout } = await execute('docker', args, { maxBuffer: 4 * 1024 * 1024, timeout: 20000 });
  return stdout.trim();
}
async function postgres(database, sql) {
  return JSON.parse(await docker(['exec', 'algoverse-identity-p2a-postgres-1',
    'psql', '-X', '-w', '-U', 'p2a_bootstrap', '-d', database, '-Atq', '-c',
    `BEGIN READ ONLY; ${sql}; COMMIT;`]));
}
const appSql = `SELECT coalesce(json_agg(row_to_json(t)), '[]'::json) FROM (
  SELECT u.id, u.email, a."accountId" AS subject, a."providerId" AS provider,
    (SELECT count(*) FROM public.session s WHERE s."userId"=u.id AND s."expiresAt">now()) AS active_sessions
  FROM public."user" u LEFT JOIN public.account a ON a."userId"=u.id
  WHERE u.email IN ('${emails.join("','")}') ORDER BY u.email
) t`;
const keycloakSql = `SELECT json_build_object(
  'users', (SELECT coalesce(json_agg(row_to_json(t)), '[]'::json) FROM (
    SELECT u.id, u.email,
      (SELECT count(*) FROM offline_user_session s WHERE s.user_id=u.id AND s.offline_flag='0') AS online_session_rows
    FROM user_entity u JOIN realm r ON r.id=u.realm_id
    WHERE r.name='algoverse-p2a' AND u.username IN ('p2a-student-a','p2a-student-b') ORDER BY u.email
  ) t),
  'events', (SELECT coalesce(json_agg(row_to_json(t)), '[]'::json) FROM (
    SELECT e.event_time, e.type, e.client_id, u.email, e.error
    FROM event_entity e JOIN user_entity u ON u.id=e.user_id JOIN realm r ON r.id=e.realm_id
    WHERE r.name='algoverse-p2a' AND u.username IN ('p2a-student-a','p2a-student-b')
    ORDER BY e.event_time DESC LIMIT 60
  ) t),
  'clients', (SELECT coalesce(json_agg(row_to_json(t)), '[]'::json) FROM (
    SELECT c.client_id, c.frontchannel_logout,
      EXISTS(SELECT 1 FROM client_attributes a WHERE a.client_id=c.id
        AND a.name='backchannel.logout.url' AND coalesce(a.value,'')<>'') AS backchannel_configured
    FROM client c JOIN realm r ON r.id=c.realm_id WHERE r.name='algoverse-p2a'
      AND c.client_id IN ('algoverse-p2a','librechat-p2a') ORDER BY c.client_id
  ) t)
)`;
const mongoScript = `
const mongoose = require('mongoose');
(async () => {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.db;
  const users = await db.collection('users').find(
    {email: {$in: ${JSON.stringify(emails)}}},
    {projection: {_id:1,email:1,openidId:1,openidIssuer:1,provider:1}}
  ).toArray();
  const output = [];
  for (const user of users) {
    const own = {user: user._id};
    output.push({id:String(user._id),email:user.email,subject:user.openidId,
      issuer:user.openidIssuer,provider:user.provider,
      activeSessions:await db.collection('sessions').countDocuments({...own,expiration:{$gt:new Date()}}),
      conversations:await db.collection('conversations').countDocuments({user:String(user._id)}),
      messages:await db.collection('messages').countDocuments({user:String(user._id)}),
      files:await db.collection('files').countDocuments(own),
      memories:await db.collection('memoryentries').countDocuments({userId:user._id}),
      keyRecords:await db.collection('keys').countDocuments({userId:user._id})});
  }
  console.log(JSON.stringify(output));
  await mongoose.disconnect();
})().catch(() => {console.error('P2A_MONGO_OBSERVATION_FAILED');process.exitCode=1});`;

async function main() {
  const [app, keycloak, mongoText, logs, caPem, leafPem] = await Promise.all([
    postgres('algoverse_p2a', appSql), postgres('keycloak_p2a', keycloakSql),
    docker(['exec','algoverse-identity-p2a-librechat-1','node','-e',mongoScript]),
    docker(['logs','--since','2h','--tail','3000','algoverse-identity-p2a-gateway-1']),
    readFile(new URL('./private/tls/ca.crt', import.meta.url)),
    readFile(new URL('./private/tls/server.crt', import.meta.url)),
  ]);
  const mongo = JSON.parse(mongoText);
  const gatewayEvents = [];
  for (const line of logs.split('\n')) {
    const match = /^(\d{4}-\S+) (app|auth|chat)\.p2a\.localhost (GET|POST|PUT|DELETE|PATCH) (\/[^ ?]*) (\d{3}) upstream=([0-9,-]+)(?: probe=([a-z-]+))?$/.exec(line);
    if (!match) continue;
    const [,time,host,method,uri,status,upstream,probe] = match;
    // Keep fixed auth/identity paths. Resource IDs and query strings are excluded.
    const path = uri.replace(/[a-f0-9]{8}-[a-f0-9-]{27,}/gi, ':resource');
    if (!/^\/(?:api\/(?:identity|auth|user|memories|keys|messages|convos|files)|oauth\/openid|realms\/algoverse-p2a\/protocol\/openid-connect|p2a-check)(?:\/|$)/.test(path)) continue;
    gatewayEvents.push({time,host,method,path,status:Number(status),upstream,probe:probe??null});
  }
  const actors = emails.map((email,index) => {
    const kc = keycloak.users.find(row=>row.email===email);
    const av = app.filter(row=>row.email===email);
    const lc = mongo.filter(row=>row.email===email);
    const linked = av.length===1 && lc.length===1;
    return {actor:index===0?'A':'B', keycloakPresent:!!kc,
      keycloakSubjectHash:fingerprint(kc?.id),
      keycloakOnlineSessionRows:Number(kc?.online_session_rows??0),
      app:av.map(row=>({userHash:fingerprint(row.id),subjectHash:fingerprint(row.subject),provider:row.provider,activeSessions:Number(row.active_sessions)})),
      librechat:lc.map(({id,subject,email:ignored,...row})=>({...row,userHash:fingerprint(id),subjectHash:fingerprint(subject)})),
      sameIdentity:linked ? !!kc && av[0].provider==='keycloak-p2a' && av[0].subject===kc.id
        && lc[0].subject===kc.id && lc[0].issuer===issuer : null};
  });
  const ca = new X509Certificate(caPem), leaf = new X509Certificate(leafPem);
  const now = Date.now();
  const result = {recordedAt:new Date().toISOString(),stage,readOnly:true,modelRequests:0,
    issuer,actors,clients:keycloak.clients,
    keycloakEvents:keycloak.events.map(({email,event_time,error,...row})=>({...row,
      actor:email===emails[0]?'A':'B',time:new Date(Number(event_time)).toISOString(),
      errorCode:error && /^[a-z0-9_]+$/i.test(error)?error:null})),
    gatewayEvents:gatewayEvents.slice(-180),
    tls:{caSubject:ca.subject,caSha256:ca.fingerprint256,caThumbprint:ca.fingerprint,
      leafSha256:leaf.fingerprint256,leafValidFrom:leaf.validFrom,leafValidTo:leaf.validTo,
      leafCurrentlyValid:Date.parse(leaf.validFrom)<=now&&now<Date.parse(leaf.validTo),
      coveredHosts:['app','auth','chat'].map(host=>({host:`${host}.p2a.localhost`,covered:!!leaf.checkHost(`${host}.p2a.localhost`)}))},
    limits:['Database ownership and event counts do not prove UI cache clearing or old bearer rejection.',
      'sameIdentity remains null until both applications have a mapped synthetic user.',
      'Keycloak online session rows are storage observations, not token-validity verdicts.']};
  const directory = new URL('./evidence/manual/', import.meta.url);
  await mkdir(directory,{recursive:true});
  const name = `${result.recordedAt.replace(/[:.]/g,'-')}-${stage}.json`;
  await writeFile(new URL(name,directory),JSON.stringify(result,null,2));
  console.log(JSON.stringify({evidence:`.poc/identity/evidence/manual/${name}`,stage,
    actors:actors.map(a=>({actor:a.actor,sameIdentity:a.sameIdentity,appUsers:a.app.length,
      chatUsers:a.librechat.length,appSessions:a.app.map(s=>s.activeSessions),chatSessions:a.librechat.map(s=>s.activeSessions)})),
    keycloakEvents:result.keycloakEvents.length,leafCurrentlyValid:result.tls.leafCurrentlyValid}));
}
main().catch(error=>{console.error(JSON.stringify({stage,failed:true,errorCode:error.code??error.name}));process.exitCode=1});
