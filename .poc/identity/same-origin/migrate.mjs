import pg from 'pg';
import { betterAuth } from 'better-auth';
import { genericOAuth } from 'better-auth/plugins';
import { getMigrations } from 'better-auth/db/migration';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
try {
  const { rows } = await pool.query('select current_database() as name');
  if (rows[0].name !== 'algoverse_so' || process.env.P2A_ISSUER !== 'https://portal-so.p2a.localhost:3444/sso/realms/algoverse-so') throw new Error('Only the new synthetic logical database is permitted.');
  const auth = betterAuth({ database: pool, baseURL: process.env.BETTER_AUTH_URL, secret: process.env.BETTER_AUTH_SECRET,
    emailAndPassword: { enabled: false }, session: { additionalFields: {
      identityIssuer: { type: 'string', required: false, input: false }, identitySubject: { type: 'string', required: false, input: false },
      identitySession: { type: 'string', required: false, input: false }, oidcLogoutToken: { type: 'string', required: false, input: false, returned: false },
    } }, plugins: [genericOAuth({ config: [{ providerId: 'keycloak-p2a', discoveryUrl: process.env.P2A_ISSUER + '/.well-known/openid-configuration',
      clientId: process.env.P2A_OIDC_CLIENT_ID, clientSecret: process.env.P2A_OIDC_CLIENT_SECRET, pkce: true, requireIdTokenVerification: true }] })] });
  const plan = await getMigrations(auth.options);
  if (plan.unsafeChanges.length || plan.schemaProblems.length) throw new Error('Unsafe auth migration refused.');
  await plan.runMigrations();
  await pool.query('CREATE INDEX IF NOT EXISTS session_oidc_identity ON session ("identityIssuer","identitySession")');
  console.log(JSON.stringify({ event: 'same_origin_auth_schema_ready', createdTables: plan.toBeCreated.map(t => t.table) }));
} finally { await pool.end(); }
