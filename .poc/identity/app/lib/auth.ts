import { betterAuth } from 'better-auth';
import { genericOAuth } from 'better-auth/plugins';
import { Pool } from 'pg';

const building = process.env.NEXT_PHASE === 'phase-production-build';
function required(name: string) {
  const value = process.env[name];
  if (value) return value;
  if (building) return name === 'BETTER_AUTH_SECRET'
    ? 'P2A_BUILD_ONLY_NOT_A_RUNTIME_CREDENTIAL_00000000'
    : name === 'DATABASE_URL' ? 'postgresql://build.invalid/build' : 'https://build.invalid';
  throw new Error(`Missing P2-A setting: ${name}`);
}
export const issuer = required('P2A_ISSUER');
export const pool = new Pool({ connectionString: required('DATABASE_URL'), max: 5 });
export const auth = betterAuth({
  appName: 'AlgoVerse P2-A',
  baseURL: required('BETTER_AUTH_URL'),
  secret: required('BETTER_AUTH_SECRET'),
  database: pool,
  trustedOrigins: [required('BETTER_AUTH_URL')],
  emailAndPassword: { enabled: false },
  account: {
    accountLinking: { enabled: false },
    encryptOAuthTokens: true,
    storeStateStrategy: 'database',
  },
  session: { expiresIn: 3600, updateAge: 300, freshAge: 300, cookieCache: { enabled: false } },
  advanced: {
    useSecureCookies: true,
    cookiePrefix: 'p2a-algoverse',
    crossSubDomainCookies: { enabled: false },
  },
  logger: { level: 'error' },
  plugins: building ? [] : [genericOAuth({ config: [{
    providerId: 'keycloak-p2a',
    name: '统一登录',
    discoveryUrl: `${issuer}/.well-known/openid-configuration`,
    requireIdTokenVerification: true,
    clientId: required('P2A_OIDC_CLIENT_ID'),
    clientSecret: required('P2A_OIDC_CLIENT_SECRET'),
    scopes: ['openid', 'profile', 'email'],
    pkce: true,
    postLogoutRedirectURI: required('BETTER_AUTH_URL'),
  }] })],
});
