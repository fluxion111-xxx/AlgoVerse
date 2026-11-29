import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { settings, connection } from '../scripts/business-db.mjs';
import { createBusinessStore, BusinessConflict, validateAddress } from '../src/lib/server/businessStore.ts';

test('business database isolation, concurrency and guest ownership', async t => {
  const pool = new pg.Pool({connectionString:connection(await settings()),max:8});
  const store = createBusinessStore(pool);
  const batch = randomUUID();
  const actor = name => ({userId:`synthetic-${name}-${batch}`,issuer:'https://business-test.algoverse.invalid/realm',subject:randomUUID()});
  const a = actor('a'), b = actor('b');
  const secret = () => randomBytes(32).toString('hex');
  try {
    const A=await store.user(a), B=await store.user(b);
    await t.test('stable app ID and external identity cannot be reassigned',async()=>{
      assert.equal(await store.user(a),A);
      await assert.rejects(store.user({...a,subject:randomUUID()}),BusinessConflict);
      await assert.rejects(store.user({...a,userId:'different-'+batch}),BusinessConflict);
    });
    await t.test('runtime role cannot create tables, bypass RLS or truncate',async()=>{
      const {rows}=await pool.query("select rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,has_schema_privilege(current_user,'business','CREATE') as ddl,has_table_privilege(current_user,'business.records','TRUNCATE') as truncate from pg_roles where rolname=current_user");
      assert.ok(Object.values(rows[0]).every(v=>v===false));
    });
    const record=randomUUID();
    await t.test('write-once arbitration keeps one winner under concurrent requests',async()=>{
      const attempts=await Promise.all(Array.from({length:12},(_,i)=>store.once(A,'workflow-drafts',record,{revision:0,question:'synthetic-'+i})));
      assert.equal(attempts.filter(a=>a.inserted).length,1);
      const winner=attempts.find(a=>a.inserted).value;
      for(const attempt of attempts)assert.deepEqual(attempt.value,winner);
      assert.deepEqual(await store.read(B,'workflow-drafts',record),null);
      assert.deepEqual(await store.list(B,'workflow-drafts'),[]);
    });
    await t.test('database policies reject direct cross-owner access and context leakage',async()=>{
      assert.equal((await pool.query('select count(*)::int as n from business.records')).rows[0].n,0);
      const client=await pool.connect();try{await client.query('BEGIN');await client.query("select set_config('algoverse.owner_id',$1,true)",[B]);
        assert.equal((await client.query('select count(*)::int as n from business.records where owner_id=$1',[A])).rows[0].n,0);
        assert.equal((await client.query('delete from business.records where owner_id=$1',[A])).rowCount,0);
      }finally{await client.query('ROLLBACK');client.release();}
      assert.ok(await store.read(A,'workflow-drafts',record));
    });
    await t.test('learning, practice history and revision listings retain their semantics',async()=>{
      await store.once(A,'read-topics','binary-search',{readAt:new Date().toISOString()});
      await store.replace(A,'practice','binary-search.test',{correct:false,selectedOptions:[0]});
      await store.replace(A,'practice','binary-search.test',{correct:true});
      assert.equal((await store.read(A,'practice','binary-search.test')).correct,true);
      assert.deepEqual(await store.list(A,'read-topics'),['binary-search.json']);
      await store.once(A,`revisions/${record}`,'1',{revision:1});
      await store.once(A,`revisions/${record}`,'2',{revision:2});
      assert.deepEqual(await store.list(A,`revisions/${record}`),['1.json','2.json']);
      assert.ok((await store.mtime(A,'practice','binary-search.test')) instanceof Date);
      await store.remove(A,'read-topics','binary-search');
      assert.equal(await store.read(A,'read-topics','binary-search'),null);
    });
    await t.test('guest records do not auto-attach; explicit claim is atomic and replay-safe',async()=>{
      const token=secret(), G=await store.guest(token,true), run=randomUUID();
      await store.once(G,'runs',run,{id:run,synthetic:true});
      await store.once(G,'read-topics','binary-search',{readAt:new Date().toISOString()});
      await store.replace(G,'practice','binary-search.test',{correct:false});
      assert.equal(await store.read(A,'runs',run),null);
      assert.equal(await store.guest('0'.repeat(64)),null);
      assert.deepEqual(await store.claim(token,a),{claimed:true,alreadyClaimed:false});
      assert.equal((await store.read(A,'runs',run)).id,run);
      assert.equal(await store.read(B,'runs',run),null);
      assert.equal(await store.guest(token),null);
      assert.equal(await store.guest(token,true),null);
      await assert.rejects(store.once(G,'runs',randomUUID(),{synthetic:true}),BusinessConflict);
      assert.deepEqual(await store.claim(token,a),{claimed:true,alreadyClaimed:true});
      await assert.rejects(store.claim(token,b),BusinessConflict);
    });
    await t.test('claim conflicts roll back every table instead of replacing user data',async()=>{
      const token=secret(),G=await store.guest(token,true), key=randomUUID();
      await store.once(G,'runs',key,{value:'guest'});await store.once(B,'runs',key,{value:'user'});
      await store.once(G,'read-topics','binary-search',{readAt:new Date().toISOString()});
      await assert.rejects(store.claim(token,b),BusinessConflict);
      assert.equal(await store.guest(token),G);
      assert.equal((await store.read(G,'runs',key)).value,'guest');
      assert.equal((await store.read(B,'runs',key)).value,'user');
      assert.ok(await store.read(G,'read-topics','binary-search'));
    });
    await t.test('two accounts racing for one guest produce exactly one claimant',async()=>{
      const token=secret(),G=await store.guest(token,true),key=randomUUID();await store.once(G,'runs',key,{synthetic:true});
      const results=await Promise.allSettled([store.claim(token,a),store.claim(token,b)]);
      assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
      const reads=await Promise.all([store.read(A,'runs',key),store.read(B,'runs',key)]);
      assert.equal(reads.filter(Boolean).length,1);
    });
    await t.test('claim waits for an in-flight guest write and retains that record',async()=>{
      const token=secret(),G=await store.guest(token,true),key=randomUUID(),client=await pool.connect();
      let claiming;
      try {
        await client.query('BEGIN');
        await client.query('select id from business.owners where id=$1 FOR SHARE',[G]);
        await client.query("select set_config('algoverse.owner_id',$1,true)",[G]);
        claiming=store.claim(token,a);
        await client.query("insert into business.records(owner_id,namespace,record_key,payload) values($1,'runs',$2,$3::jsonb)",[G,key,JSON.stringify({inFlight:true})]);
        await client.query('COMMIT');
      }catch(e){await client.query('ROLLBACK');throw e;}
      finally{client.release();}
      await claiming;
      assert.equal((await store.read(A,'runs',key)).inFlight,true);
      assert.equal(await store.guest(token),null);
    });
    await t.test('invalid identifiers never become SQL names or filesystem paths',()=>{
      for(const [ns,key]of [['../runs','x'],['runs',"x' OR true--"],['agent-tasks/../../','0'],['practice','../../key']])assert.throws(()=>validateAddress(A,ns,key));
    });
  }finally{await pool.end();}
});
