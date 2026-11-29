// Dedicated empty business database only. No legacy data importer exists here.
import { randomBytes, createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { docker, waitFor } from './dev-stack.mjs';

export const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const dir = resolve(projectRoot, 'integration/business/.private');
const compose = ['compose', '--project-name', 'algoverse-business', '-f', resolve(projectRoot,'integration/business/compose.yaml')];
export async function settings() {
  const value=JSON.parse(await readFile(resolve(dir,'settings.json'),'utf8'));
  if (value.database!=='algoverse_business' || !/^[a-f0-9]{64}$/.test(value.adminPassword) || !/^[a-f0-9]{64}$/.test(value.appPassword)) throw new Error('Invalid local business settings');
  return value;
}
export function connection(value, admin=false) {
  return `postgresql://${admin?'algoverse_business_admin':'algoverse_business_app'}:${admin?value.adminPassword:value.appPassword}@127.0.0.1:35432/algoverse_business`;
}
async function prepare() {
  try { await access(resolve(dir,'settings.json')); await settings(); console.log('业务配置已存在。未覆盖。'); return; }
  catch (e) { if(e.code!=='ENOENT') throw e; }
  // An existing database without its matching secrets must be recovered, not rekeyed.
  const exists=spawnSync('docker',['volume','inspect','algoverse-business_postgres-data'],{encoding:'utf8',windowsHide:true});
  if (exists.status===0) throw new Error('业务卷已存在。请恢复原配置，禁止重生成密码。');
  await mkdir(dir,{recursive:true,mode:0o700});
  if(process.platform==='win32') {
    const sid=spawnSync('whoami.exe',['/user','/fo','csv','/nh'],{encoding:'utf8',windowsHide:true}).stdout?.match(/S-1-5-[0-9-]+/)?.[0];
    if(!sid)throw new Error('Cannot identify current Windows user');
    const acl=spawnSync('icacls.exe',[dir,'/inheritance:r','/grant:r',`*${sid}:(OI)(CI)F`,'*S-1-5-18:(OI)(CI)F','*S-1-5-32-544:(OI)(CI)F'],{encoding:'utf8',windowsHide:true});
    if(acl.status!==0)throw new Error('Cannot protect generated settings directory');
  }
  const value={database:'algoverse_business',adminPassword:randomBytes(32).toString('hex'),appPassword:randomBytes(32).toString('hex')};
  await writeFile(resolve(dir,'settings.json'),JSON.stringify(value),{flag:'wx',mode:0o600});
  await writeFile(resolve(dir,'postgres.env'),`POSTGRES_USER=algoverse_business_admin\nPOSTGRES_PASSWORD=${value.adminPassword}\nPOSTGRES_DB=algoverse_business\n`,{flag:'wx',mode:0o600});
  await writeFile(resolve(dir,'bootstrap.sql'),`CREATE ROLE algoverse_business_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${value.appPassword}';\nREVOKE CONNECT ON DATABASE algoverse_business FROM PUBLIC;\nGRANT CONNECT ON DATABASE algoverse_business TO algoverse_business_app;\nREVOKE CONNECT ON DATABASE postgres FROM PUBLIC;\n`,{flag:'wx',mode:0o600});
  console.log('已生成独立业务库配置。');
}
async function migrate() {
  const pool=new pg.Pool({connectionString:connection(await settings(),true),max:1});
  const client=await pool.connect();
  try {
    const target=await client.query('select current_database() as db,current_user as role');
    if(target.rows[0].db!=='algoverse_business'||target.rows[0].role!=='algoverse_business_admin')throw new Error('Wrong schema target');
    const sql=await readFile(resolve(projectRoot,'integration/business/migrations/001-business.sql'),'utf8');
    const checksum=createHash('sha256').update(sql).digest('hex');
    await client.query('BEGIN');
    await client.query("select pg_advisory_xact_lock(73681942)");
    await client.query('CREATE TABLE IF NOT EXISTS public.business_schema_migrations(version integer PRIMARY KEY,checksum text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())');
    const old=await client.query('select checksum from public.business_schema_migrations where version=1');
    if(old.rowCount){if(old.rows[0].checksum!==checksum)throw new Error('Migration checksum mismatch');}
    else {
      const existing=await client.query("select to_regnamespace('business') as schema");
      if(existing.rows[0].schema)throw new Error('Unmanaged business schema; review required');
      await client.query(sql);
      await client.query('insert into public.business_schema_migrations(version,checksum) values(1,$1)',[checksum]);
    }
    await client.query('GRANT USAGE ON SCHEMA public TO algoverse_business_app');
    await client.query('GRANT SELECT ON public.business_schema_migrations TO algoverse_business_app');
    await client.query('COMMIT');console.log('业务表结构已就绪。未导入旧数据。');
  } catch(e){await client.query('ROLLBACK');throw e;}
  finally{client.release();await pool.end();}
}
export async function businessDb(action) {
  if(action==='prepare')return prepare();
  const value=await settings();
  if(action==='up'){
    docker(['image','inspect','--format','{{.Id}}','docker.io/library/postgres@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73']);
    docker([...compose,'config','--quiet']);
    docker([...compose,'up','-d','--no-recreate','--no-build','--pull','never']);
    await waitFor('业务 PostgreSQL',async()=>{const pool=new pg.Pool({connectionString:connection(value,true),connectionTimeoutMillis:2000,max:1});try{return (await pool.query('select 1')).rowCount===1;}finally{await pool.end();}},90);
    console.log('独立业务 PostgreSQL 已就绪。');return;
  }
  if(action==='migrate')return migrate();
  if(action==='check'){
    const pool=new pg.Pool({connectionString:connection(value),max:1});
    try{const result=await pool.query("select current_database() as database,current_user as role,(select rolsuper or rolbypassrls or rolcreatedb or rolcreaterole from pg_roles where rolname=current_user) as elevated,(select max(version) from public.business_schema_migrations) as version");
      if(result.rows[0].elevated||result.rows[0].version!==1)throw new Error('Invalid runtime database privileges');console.log(JSON.stringify(result.rows[0]));}
    finally{await pool.end();}return;
  }
  throw new Error('Use prepare, up, migrate or check');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await businessDb(process.argv[2]);}catch{console.error('业务库操作未完成。请检查本机配置、Docker 和端口；私密诊断已隐藏。');process.exitCode=1;}
}
