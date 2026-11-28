// Additive migration of the existing native Better Auth schema in the P2-A database.
import pg from 'pg';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const connection = await pool.connect();
try {
  if (process.env.ALGOVERSE_IDENTITY_ENABLED !== 'true') throw new Error('Identity must be explicitly enabled');
  const result = await connection.query('select current_database() as name');
  if (result.rows[0].name !== 'algoverse_p2a') throw new Error('Only the isolated P2-A database is permitted');
  await connection.query('BEGIN');
  await connection.query('ALTER TABLE session ADD COLUMN IF NOT EXISTS "identityIssuer" text, ADD COLUMN IF NOT EXISTS "identitySubject" text, ADD COLUMN IF NOT EXISTS "identitySession" text, ADD COLUMN IF NOT EXISTS "oidcLogoutToken" text');
  await connection.query('CREATE INDEX IF NOT EXISTS session_oidc_identity ON session ("identityIssuer","identitySession")');
  await connection.query('COMMIT');
  console.log(JSON.stringify({ event: 'main_identity_schema_ready', additiveOnly: true }));
} catch (error) { await connection.query('ROLLBACK'); throw error; }
finally { connection.release(); await pool.end(); }
