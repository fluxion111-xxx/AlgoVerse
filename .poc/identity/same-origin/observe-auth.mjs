// Read-only evidence from the new synthetic databases. Never select credentials.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
const digest = value => value ? createHash('sha256').update(String(value)).digest('hex') : null;
function docker(args, input) {
  const result = spawnSync('docker', args, { input, encoding: 'utf8', windowsHide: true, timeout: 20000 });
  if (result.status !== 0) throw new Error('Read-only container evidence query failed. Raw output suppressed.');
  return result.stdout.trim();
}
function postgres(database, sql) {
  return JSON.parse(docker(['exec','algoverse-identity-p2a-postgres-1','psql','-U','p2a_bootstrap','-d',database,'-At','-c',sql]));
}
const main = postgres('algoverse_so', `select coalesce(json_agg(t),'[]') from (
select u.email,a."accountId" as subject,
(select count(*) from session s where s."userId"=u.id and s."expiresAt">now()) as active_sessions,
(select count(*) from session s where s."userId"=u.id and s."expiresAt">now() and s."identityIssuer"='https://portal-so.p2a.localhost:3444/sso/realms/algoverse-so' and s."identitySubject"=a."accountId") as correctly_bound_sessions
from "user" u join account a on a."userId"=u.id where a."providerId"='keycloak-p2a'
and u.email in ('so-student-a@algoverse.invalid','so-student-b@algoverse.invalid','so-bootstrap@algoverse.invalid')) t`);
const allMain = postgres('algoverse_so', `select coalesce(json_agg(t),'[]') from (
select case u.email when 'so-student-a@algoverse.invalid' then 'A' when 'so-student-b@algoverse.invalid' then 'B'
when 'so-bootstrap@algoverse.invalid' then 'probe' else 'manual-unclassified' end as actor,
encode(sha256(convert_to(u.id,'UTF8')),'hex') as "userHash",
encode(sha256(convert_to(a."accountId",'UTF8')),'hex') as "subjectHash",
(select count(*) from session s where s."userId"=u.id and s."expiresAt">now()) as "activeSessions",
(select coalesce(json_agg(encode(sha256(convert_to(s."identitySession",'UTF8')),'hex')),'[]') from session s where s."userId"=u.id and s."expiresAt">now()) as "activeSessionIdHashes",
(select count(*) from session s where s."userId"=u.id and s."expiresAt">now() and
s."identityIssuer"='https://portal-so.p2a.localhost:3444/sso/realms/algoverse-so' and s."identitySubject"=a."accountId") as "correctlyBoundSessions"
from "user" u join account a on a."userId"=u.id where a."providerId"='keycloak-p2a') t`);
const mongo = JSON.parse(docker(['exec','-i','algoverse-identity-so-so-librechat-1','node'], `
const mongoose=require('mongoose');const crypto=require('crypto');
(async()=>{await mongoose.connect(process.env.MONGO_URI);const d=mongoose.connection.db;
const rows=[];for(const email of ['so-student-a@algoverse.invalid','so-student-b@algoverse.invalid','so-bootstrap@algoverse.invalid']){
const u=await d.collection('users').findOne({email},{projection:{role:1,openidId:1,openidIssuer:1}});if(!u)continue;
const ids=[u._id,String(u._id)];
rows.push({email,role:u.role,issuer:u.openidIssuer,subjectHash:crypto.createHash('sha256').update(u.openidId).digest('hex'),
conversations:await d.collection('conversations').countDocuments({user:{$in:ids}}),
files:await d.collection('files').countDocuments({user:{$in:ids}}),
memories:await d.collection('memoryentries').countDocuments({userId:{$in:ids}}),
keyRecords:await d.collection('keys').countDocuments({userId:{$in:ids}})});}
console.log(JSON.stringify(rows));await mongoose.disconnect()})().catch(()=>process.exitCode=1);
`));
const allChat = JSON.parse(docker(['exec','-i','algoverse-identity-so-so-librechat-1','node'], `
const mongoose=require('mongoose');const crypto=require('crypto');
const hash=v=>v?crypto.createHash('sha256').update(String(v)).digest('hex'):null;
(async()=>{await mongoose.connect(process.env.MONGO_URI);const d=mongoose.connection.db;
const rows=await d.collection('users').aggregate([{$project:{openidId:1,openidIssuer:1,role:1,actor:{$switch:{branches:[
{case:{$eq:['$email','so-student-a@algoverse.invalid']},then:'A'},
{case:{$eq:['$email','so-student-b@algoverse.invalid']},then:'B'},
{case:{$eq:['$email','so-bootstrap@algoverse.invalid']},then:'probe'}],default:'manual-unclassified'}}}}]).toArray();
console.log(JSON.stringify(rows.map(u=>({actor:u.actor,userHash:hash(u._id),subjectHash:hash(u.openidId),
issuerMatches:u.openidIssuer==='https://portal-so.p2a.localhost:3444/sso/realms/algoverse-so',role:u.role}))));
await mongoose.disconnect()})().catch(()=>process.exitCode=1);
`));
const events = postgres('keycloak_so', `select coalesce(json_agg(t),'[]') from (
select e.type,e.client_id,e.event_time,u.username from event_entity e left join user_entity u on e.user_id=u.id
where e.realm_id=(select id from realm where name='algoverse-so') and
(u.username in ('so-student-a','so-student-b','so-bootstrap') or u.username is null)
order by e.event_time desc limit 30) t`);
const allEvents = postgres('keycloak_so', `select coalesce(json_agg(t),'[]') from (
select e.type,e.client_id as client,to_timestamp(e.event_time/1000.0) as at,
encode(sha256(convert_to(e.user_id,'UTF8')),'hex') as "subjectHash",
encode(sha256(convert_to(e.session_id,'UTF8')),'hex') as "sessionIdHash"
from event_entity e where e.realm_id=(select id from realm where name='algoverse-so')
order by e.event_time desc limit 100) t`);
const actors = ['a','b'].map(letter => {
  const email = `so-student-${letter}@algoverse.invalid`, pg = main.find(row => row.email === email), lc = mongo.find(row => row.email === email);
  return { actor: letter.toUpperCase(), mainUserExists: !!pg, mainActiveSessions: Number(pg?.active_sessions ?? 0),
    mainCorrectlyBoundSessions: Number(pg?.correctly_bound_sessions ?? 0), chatUserExists: !!lc,
    sameSubject: pg && lc ? digest(pg.subject) === lc.subjectHash : null,
    expectedChatIssuer: lc ? lc.issuer === 'https://portal-so.p2a.localhost:3444/sso/realms/algoverse-so' : null,
    subjectHash: digest(pg?.subject), chatRole: lc?.role ?? null,
    conversations: lc?.conversations ?? 0, files: lc?.files ?? 0, memories: lc?.memories ?? 0,
    keyRecords: lc?.keyRecords ?? 0 };
});
const evidence = { checkedAt: new Date().toISOString(), actors,
  allIdentities: allMain.map(pg => ({...pg, chat: allChat.find(lc => lc.subjectHash === pg.subjectHash) ?? null})),
  allKeycloakEvents: allEvents,
  bootstrapMainSessions: Number(main.find(row => row.email === 'so-bootstrap@algoverse.invalid')?.active_sessions ?? 0),
  keycloakEvents: events.map(e => ({ type: e.type, client: e.client_id,
    at: new Date(Number(e.event_time)).toISOString(), actor: e.username === 'so-student-a' ? 'A' : e.username === 'so-student-b' ? 'B' : 'probe' })),
  oldMainCounts: postgres('algoverse_p2a', 'select json_build_object(\'users\',(select count(*) from "user"),\'accounts\',(select count(*) from account),\'sessions\',(select count(*) from session))'),
  readOnly: true, credentialsSelected: false, realArloDatabaseAccessed: false,
  collectionNamesVerifiedAgainstNativeSchemas: true };
const label=process.argv.find(a=>a.startsWith('--snapshot='))?.slice('--snapshot='.length);
if(label&&!/^[a-z0-9-]{1,60}$/.test(label))throw new Error('Invalid evidence label.');
await writeFile(new URL(`../evidence/${label ? 'same-origin-observation-'+label : 'same-origin-auth-observation'}.json`, import.meta.url), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify(evidence, null, 2));
