// Reuse the installed authentication library's migration planner, not hand-built auth tables.
import { getMigrations } from 'better-auth/db/migration';
import { auth, pool } from './lib/auth.ts';
const plan = await getMigrations(auth.options);
if (plan.unsafeChanges.length || plan.schemaProblems.length) throw new Error('Unsafe auth schema migration refused.');
await plan.runMigrations();
console.log(JSON.stringify({event:'p2a_auth_schema_ready',tablesCreated:plan.toBeCreated.map(t=>t.table)}));
await pool.end();
