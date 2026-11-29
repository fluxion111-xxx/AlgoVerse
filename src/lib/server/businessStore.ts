// PostgreSQL persistence; caller supplies only server-verified owners.
import { createHash, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";

export type BusinessUser = { userId: string; issuer: string; subject: string };
export class BusinessConflict extends Error {}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const namespaces = new Set(["sessions", "runs", "workflow-drafts", "quick-starts", "diagnoses", "workbench-views", "workbench-active", "read-topics", "practice"]);
export function validateAddress(owner: string, namespace: string, key?: string) {
  if (!uuid.test(owner) || !(namespaces.has(namespace) || /^(revisions|confirmations|agent-tasks)(\/[0-9a-f-]{36})?$/.test(namespace)) ||
      (namespace.includes("/") && !uuid.test(namespace.split("/")[1])) ||
      (key !== undefined && !/^[a-z0-9][a-z0-9.-]{0,200}$/.test(key))) throw new Error("Invalid business record address");
}
function table(namespace: string) {
  return namespace === "read-topics" ? "learning_progress" : namespace === "practice" ? "practice_records" : "records";
}
function recordScope(owner: string, namespace: string, key: string) {
  const general = table(namespace) === "records";
  return { name: table(namespace), filter: `owner_id=$1 AND record_key=$2${general ? " AND namespace=$3" : ""}`,
    params: general ? [owner, key, namespace] : [owner, key] };
}
function json(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected record object");
  return JSON.stringify(value);
}
export function createBusinessStore(pool: Pool) {
  async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try { await client.query("BEGIN"); const value = await work(client); await client.query("COMMIT"); return value; }
    catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  }
  async function context(client: PoolClient, owner: string, source = "") {
    await client.query("select set_config('algoverse.owner_id',$1,true),set_config('algoverse.claim_source',$2,true)", [owner, source]);
  }
  async function owned<T>(owner: string, work: (client: PoolClient) => Promise<T>) {
    if (!uuid.test(owner)) throw new Error("Invalid owner");
    return transaction(async client => {
      // Claim takes FOR UPDATE on the same rows; an in-flight write cannot escape it.
      const row = await client.query("select id from business.owners where id=$1 and claimed_by is null FOR SHARE", [owner]);
      if (!row.rowCount) throw new BusinessConflict("Owner unavailable");
      await context(client, owner); return work(client);
    });
  }
  async function user(actor: BusinessUser) {
    if (!actor.userId || actor.userId.length > 200 || !actor.subject || actor.subject.length > 300 || !actor.issuer.startsWith("https://")) throw new Error("Invalid verified user");
    await pool.query("insert into business.owners(id,kind,main_user_id,issuer,subject) values($1,'user',$2,$3,$4) on conflict do nothing", [randomUUID(), actor.userId, actor.issuer, actor.subject]);
    const row = await pool.query("select id from business.owners where main_user_id=$1 and issuer=$2 and subject=$3 and kind='user'", [actor.userId, actor.issuer, actor.subject]);
    if (row.rowCount !== 1) throw new BusinessConflict("External identity already bound differently");
    return row.rows[0].id as string;
  }
  async function guest(secret: string, create = false): Promise<string | null> {
    if (!/^[a-f0-9]{64}$/.test(secret)) return null;
    const digest = createHash("sha256").update("algoverse-business-guest-v1:" + secret).digest("hex");
    if (create) await pool.query("insert into business.owners(id,kind,guest_digest) values($1,'guest',$2) on conflict do nothing", [randomUUID(), digest]);
    const row = await pool.query("select id from business.owners where kind='guest' and guest_digest=$1 and claimed_by is null", [digest]);
    return row.rows[0]?.id ?? null;
  }
  async function read<T>(owner: string, namespace: string, key: string): Promise<T | null> {
    validateAddress(owner, namespace, key); const scope = recordScope(owner, namespace, key);
    return owned(owner, async client => (await client.query(`select payload from business.${scope.name} where ${scope.filter}`, scope.params)).rows[0]?.payload ?? null);
  }
  async function write<T>(owner: string, namespace: string, key: string, value: T, once: boolean) {
    validateAddress(owner, namespace, key); const scope = recordScope(owner, namespace, key);
    const general = scope.name === "records";
    return owned(owner, async client => {
      const params = general ? [owner, key, namespace, json(value)] : [owner, key, json(value)];
      const payloadParam = general ? "$4" : "$3";
      const conflict = once ? "DO NOTHING" : "DO UPDATE SET payload=excluded.payload,updated_at=clock_timestamp()";
      const result = await client.query(`insert into business.${scope.name}(owner_id,record_key,${general ? "namespace," : ""}payload)
        values($1,$2,${general ? "$3," : ""}${payloadParam}::jsonb) on conflict(owner_id,${general ? "namespace," : ""}record_key) ${conflict} returning payload`, params);
      if (namespace === "practice" && result.rowCount) await client.query("insert into business.practice_attempts(id,owner_id,record_key,payload) values($1,$2,$3,$4::jsonb)", [randomUUID(), owner, key, json(value)]);
      if (result.rowCount) return { inserted: true, value };
      const saved = await client.query(`select payload from business.${scope.name} where ${scope.filter}`, scope.params);
      if (!saved.rowCount) throw new Error("Concurrent record disappeared");
      return { inserted: false, value: saved.rows[0].payload as T };
    });
  }
  async function list(owner: string, namespace: string): Promise<string[]> {
    validateAddress(owner, namespace);
    return owned(owner, async client => {
      if (namespace === "read-topics" || namespace === "practice") {
        return (await client.query(`select record_key from business.${table(namespace)} where owner_id=$1 order by record_key`, [owner])).rows.map(row => row.record_key + ".json");
      }
      const rows = await client.query("select namespace,record_key from business.records where owner_id=$1 and (namespace=$2 or namespace LIKE $3) order by namespace,record_key", [owner, namespace, namespace + "/%"]);
      return [...new Set<string>(rows.rows.map(row => row.namespace === namespace ? row.record_key + ".json" : row.namespace.slice(namespace.length + 1).split("/")[0]))];
    });
  }
  async function mtime(owner: string, namespace: string, key: string) {
    validateAddress(owner, namespace, key); const scope = recordScope(owner, namespace, key);
    return owned(owner, async client => {
      const result = await client.query(`select updated_at from business.${scope.name} where ${scope.filter}`, scope.params);
      if (!result.rowCount) throw Object.assign(new Error("Missing record"), { code: "ENOENT" });
      return result.rows[0].updated_at as Date;
    });
  }
  async function remove(owner: string, namespace: string, key: string) {
    validateAddress(owner, namespace, key); const scope = recordScope(owner, namespace, key);
    await owned(owner, client => client.query(`delete from business.${scope.name} where ${scope.filter}`, scope.params));
  }
  async function claim(secret: string, actor: BusinessUser) {
    const target = await user(actor);
    if (!/^[a-f0-9]{64}$/.test(secret)) throw new BusinessConflict("Guest proof missing");
    const digest = createHash("sha256").update("algoverse-business-guest-v1:" + secret).digest("hex");
    return transaction(async client => {
      const sourceRow = await client.query("select id from business.owners where kind='guest' and guest_digest=$1", [digest]);
      const source = sourceRow.rows[0]?.id;
      if (!source) throw new BusinessConflict("Guest proof invalid");
      const locked = await client.query("select id,kind,claimed_by from business.owners where id=ANY($1::uuid[]) order by id FOR UPDATE", [[source, target]]);
      const old = locked.rows.find(row => row.id === source);
      if (old?.claimed_by === target) return { claimed: true, alreadyClaimed: true };
      if (locked.rowCount !== 2 || old?.claimed_by || old?.kind !== "guest") throw new BusinessConflict("Guest already claimed");
      await context(client, target, source);
      const collision = await client.query(`select 1 from business.records s join business.records t
        on t.owner_id=$2 and t.namespace=s.namespace and t.record_key=s.record_key
        where s.owner_id=$1 and s.payload IS DISTINCT FROM t.payload limit 1`, [source, target]);
      if (collision.rowCount) throw new BusinessConflict("Conflicting experiment identifiers; nothing claimed");
      await client.query(`insert into business.records(owner_id,namespace,record_key,payload,created_at,updated_at)
        select $2,namespace,record_key,payload,created_at,updated_at from business.records where owner_id=$1 on conflict do nothing`, [source, target]);
      for (const name of ["learning_progress", "practice_records"]) {
        const comparison = name === "learning_progress" ? "<" : ">";
        await client.query(`insert into business.${name}(owner_id,record_key,payload,created_at,updated_at)
          select $2,record_key,payload,created_at,updated_at from business.${name} where owner_id=$1
          on conflict(owner_id,record_key) do update set payload=excluded.payload,updated_at=excluded.updated_at
          where excluded.updated_at ${comparison} business.${name}.updated_at`, [source, target]);
      }
      await client.query("update business.practice_attempts set owner_id=$2 where owner_id=$1", [source, target]);
      for (const name of ["records", "learning_progress", "practice_records"]) await client.query(`delete from business.${name} where owner_id=$1`, [source]);
      await client.query("update business.owners set claimed_by=$2 where id=$1", [source, target]);
      await client.query("insert into business.guest_claims(guest_id,user_id) values($1,$2)", [source, target]);
      return { claimed: true, alreadyClaimed: false };
    });
  }
  return { user, guest, read, list, mtime, remove, claim,
    once: <T>(owner: string, namespace: string, key: string, value: T) => write(owner, namespace, key, value, true),
    replace: <T>(owner: string, namespace: string, key: string, value: T) => write(owner, namespace, key, value, false) };
}
