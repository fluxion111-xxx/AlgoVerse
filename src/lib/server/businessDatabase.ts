import "server-only";
import { Pool } from "pg";
import { createBusinessStore, validateAddress } from "./businessStore";

export function businessPostgresEnabled() {
  const mode = process.env.ALGOVERSE_BUSINESS_STORAGE ?? "file";
  if (mode !== "file" && mode !== "postgres") throw new Error("Unknown business storage; refusing fallback");
  return mode === "postgres";
}
let store: ReturnType<typeof createBusinessStore> | undefined;
let ready: Promise<void> | undefined;
export async function businessDatabase() {
  if (!businessPostgresEnabled()) throw new Error("PostgreSQL business storage is disabled");
  if (!store) {
    const raw = process.env.ALGOVERSE_BUSINESS_DATABASE_URL;
    if (!raw) throw new Error("Missing dedicated business database URL");
    const url = new URL(raw);
    if (!["postgresql:", "postgres:"].includes(url.protocol) || url.pathname !== "/algoverse_business" || decodeURIComponent(url.username) !== "algoverse_business_app") throw new Error("Invalid dedicated business database target");
    const pool = new Pool({ connectionString: raw, max: 8, connectionTimeoutMillis: 5000, statement_timeout: 15000 });
    pool.on("error", () => { console.error("BUSINESS_DATABASE_POOL_ERROR"); });
    store = createBusinessStore(pool);
    ready = pool.query("select current_database() as db,current_user as role,(select rolsuper or rolbypassrls or rolcreatedb or rolcreaterole from pg_roles where rolname=current_user) as elevated,(select max(version) from public.business_schema_migrations) as version")
      .then(({ rows }) => { if (rows[0].db !== "algoverse_business" || rows[0].role !== "algoverse_business_app" || rows[0].elevated || rows[0].version !== 1) throw new Error("Business schema or runtime role invalid"); })
      .catch(error => { store = undefined; ready = undefined; void pool.end(); throw error; });
  }
  await ready;
  if (!store) throw new Error("Business database unavailable");
  return store;
}
export function businessRecordPath(owner: string, namespace: string, key: string) {
  validateAddress(owner, namespace, key); return `business:${owner}:${namespace}:${key}`;
}
export function businessRecordAddress(path: string) {
  const parts = path.split(":");
  if (parts.length !== 4 || parts[0] !== "business") throw new Error("Invalid business record reference");
  const [, owner, namespace, key] = parts;
  validateAddress(owner, namespace, key); return { owner, namespace, key };
}
