// Read-only database and runtime evidence. No credential column or real user content is emitted.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const execute = promisify(execFile);
const hash = value => createHash('sha256').update(String(value)).digest('hex');
async function docker(args) {
  const { stdout } = await execute('docker', args, { timeout: 20000, maxBuffer: 2_000_000 });
  return stdout.trim();
}
async function postgres(database, sql) {
  return JSON.parse(await docker(['exec', 'algoverse-identity-p2a-postgres-1', 'psql', '-X', '-w', '-U', 'p2a_bootstrap', '-d', database, '-Atq', '-c', `BEGIN READ ONLY; ${sql}; COMMIT;`]));
}
const registration = JSON.parse(await readFile(new URL('../private/main-registered-account.json', import.meta.url), 'utf8'));
if (!/^p2a-main-[a-f0-9]+@algoverse\.invalid$/.test(registration.email)) throw new Error('Synthetic registration required');
const actors = ['p2a-student-b@algoverse.invalid', registration.email];
const actorSql = actors.map(value => `'${value}'`).join(',');
const app = await postgres('algoverse_p2a', `select json_build_object(
  'totals',json_build_object('users',(select count(*) from public."user"),'accounts',(select count(*) from account),'sessions',(select count(*) from session)),
  'actors',(select coalesce(json_agg(row_to_json(t)),'[]'::json) from (
    select u.id,u.email,a."accountId" as subject,a."providerId" as provider,
      (select count(*) from session s where s."userId"=u.id and s."expiresAt">now()) as active_sessions,
      (select count(*) from session s where s."userId"=u.id and s."oidcLogoutToken" is not null) as encrypted_logout_records,
      (select count(*) from session s where s."userId"=u.id and s."oidcLogoutToken" like 'eyJ%') as plaintext_logout_records
    from public."user" u join account a on a."userId"=u.id where u.email in (${actorSql}) order by u.email
  ) t))`);
const keycloak = await postgres('keycloak_p2a', `select json_build_object(
  'syntheticUsers',(select count(*) from user_entity u join realm r on r.id=u.realm_id where r.name='algoverse-p2a' and u.email like '%@algoverse.invalid'),
  'loginEvents',(select count(*) from event_entity e join realm r on r.id=e.realm_id where r.name='algoverse-p2a' and e.type='LOGIN'),
  'codeExchangeEvents',(select count(*) from event_entity e join realm r on r.id=e.realm_id where r.name='algoverse-p2a' and e.type='CODE_TO_TOKEN'),
  'logoutEvents',(select count(*) from event_entity e join realm r on r.id=e.realm_id where r.name='algoverse-p2a' and e.type='LOGOUT'),
  'clients',(select json_agg(json_build_object('client',c.client_id,'backchannelConfigured',exists(select 1 from client_attributes a where a.client_id=c.id and a.name='backchannel.logout.url' and a.value<>''))) from client c join realm r on r.id=c.realm_id where r.name='algoverse-p2a' and c.client_id in ('algoverse-p2a','librechat-p2a'))
)`);
const mongoScript = `const mongoose=require('mongoose');(async()=>{
 await mongoose.connect(process.env.MONGO_URI);const db=mongoose.connection.db;const output=[];
 for(const email of ${JSON.stringify(actors)}){
  const u=await db.collection('users').findOne({email},{projection:{_id:1,openidId:1,openidIssuer:1,role:1}});
  if(!u){output.push({present:false});continue;}
  const ids=[u._id,String(u._id)];
  output.push({id:String(u._id),subject:u.openidId,issuer:u.openidIssuer,role:u.role,
   conversations:await db.collection('conversations').countDocuments({user:{$in:ids}}),
   messages:await db.collection('messages').countDocuments({user:{$in:ids}}),
   files:await db.collection('files').countDocuments({user:{$in:ids}}),
   memories:await db.collection('memoryentries').countDocuments({userId:{$in:ids}}),
   keyRecords:await db.collection('keys').countDocuments({userId:{$in:ids}})});
 }
 console.log(JSON.stringify({actors:output,revokedSessions:await db.collection('algoverse_oidc_logout').countDocuments({})}));await mongoose.disconnect();
})().catch(()=>{console.error('ISOLATED_MONGO_READ_FAILED');process.exitCode=1})`;
const mongo = JSON.parse(await docker(['exec', 'algoverse-identity-p2a-librechat-1', 'node', '-e', mongoScript]));
const mongoRealCounts = `const mongoose=require('mongoose');(async()=>{await mongoose.connect(process.env.MONGO_URI);const d=mongoose.connection.db;const o={};for(const n of ['users','conversations','messages','files'])o[n]=await d.collection(n).countDocuments({});console.log(JSON.stringify(o));await mongoose.disconnect()})().catch(()=>{process.exitCode=1})`;
const existingArlo = JSON.parse(await docker(['exec', 'algoverse-librechat-poc-api-1', 'node', '-e', mongoRealCounts]));
const mainImage = JSON.parse(await docker(['inspect', '--format', '{{json .Image}}', 'algoverse-identity-p2a-app-1']));
const existingArloStartedAt = JSON.parse(await docker(['inspect', '--format', '{{json .State.StartedAt}}', 'algoverse-librechat-poc-api-1']));
async function logoutEvents(container) {
  const logs = await docker(['logs', '--since', '15m', '--timestamps', container]);
  return logs.split('\n').flatMap(line => {
    try {
      const data = JSON.parse(line.slice(line.indexOf('{')));
      if (data.event !== 'oidc_backchannel_logout') return [];
      return [{ time: line.split(' ')[0], event: data.event,
        ...(typeof data.revokedSessions === 'number' ? { revokedSessions: data.revokedSessions } : {}),
        ...(data.sessionRevoked === true ? { sessionRevoked: true } : {}) }];
    } catch { return []; }
  });
}
const serverEvents = { main: await logoutEvents('algoverse-identity-p2a-app-1'), librechat: await logoutEvents('algoverse-identity-p2a-librechat-1') };
const result = {
 recordedAt:new Date().toISOString(),readOnly:true,modelRequests:0,
 app:{totals:app.totals,actors:actors.map((email,index)=>{
  const rows=app.actors.filter(a=>a.email===email);return {actor:index?'B':'A',mappings:rows.map(r=>({userHash:hash(r.id),subjectHash:hash(r.subject),provider:r.provider,activeSessions:Number(r.active_sessions),encryptedLogoutRecords:Number(r.encrypted_logout_records),plaintextLogoutRecords:Number(r.plaintext_logout_records)}))};
 })},
 librechat:{actors:mongo.actors.map((r,index)=>r.present===false?{actor:index?'B':'A',present:false}:{actor:index?'B':'A',userHash:hash(r.id),subjectHash:hash(r.subject),issuer:r.issuer,role:r.role,conversations:r.conversations,messages:r.messages,files:r.files,memories:r.memories,keyRecords:r.keyRecords}),revokedSessions:mongo.revokedSessions},
 keycloak,serverEvents,existingArlo:{counts:existingArlo,startedAt:existingArloStartedAt},mainImage,
 sameIdentity:actors.map((email,index)=>{const av=app.actors.filter(a=>a.email===email),lc=mongo.actors[index];return {actor:index?'B':'A',passed:av.length===1&&av[0].provider==='keycloak-p2a'&&av[0].subject===lc.subject&&lc.issuer==='https://auth.p2a.localhost:3443/realms/algoverse-p2a'}}),
 limitations:['Aggregate counts include retained synthetic records from failed test attempts.','Existing Arlo was queried only for aggregate counts; no real message, file, key or credential was read.'],
};
await writeFile(new URL(process.argv.includes('--modal-entry') ? '../evidence/modal-entry-database.json' : '../evidence/main-identity-database.json',import.meta.url),JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
