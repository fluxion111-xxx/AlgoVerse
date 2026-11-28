import "server-only";
import { betterAuth } from "better-auth";
import { genericOAuth } from "better-auth/plugins";
import { symmetricEncrypt } from "better-auth/crypto";
import { decodeJwt } from "jose";
import { Pool } from "pg";
import { headers } from "next/headers";
import { identityConfig } from "./config";

let instance: ReturnType<typeof createIdentity> | undefined;
function createIdentity() {
  const config = identityConfig();
  if (!config) throw new Error("Identity is not enabled");
  const pool = new Pool({ connectionString: config.databaseURL, max: 5 });
  const callbackTokens = new WeakMap<object, { idToken: string; subject: string; sid: string }>();
  async function captureCallbackToken(account: { idToken?: string | null }, context: object | null) {
    if (!context || !account.idToken) return;
    // Native account hooks and session hooks receive the same request context.
    // Capture its already-verified token before another browser updates the account.
    const claims = decodeJwt(account.idToken);
    if (claims.iss !== config!.issuer || typeof claims.sub !== "string" || typeof claims.sid !== "string") return;
    callbackTokens.set(context, { idToken: account.idToken, subject: claims.sub, sid: claims.sid });
  }
  const auth = betterAuth({
    appName: "智算万象",
    baseURL: config.baseURL,
    secret: config.secret,
    database: pool,
    trustedOrigins: [config.baseURL],
    emailAndPassword: { enabled: false },
    account: { accountLinking: { enabled: false }, encryptOAuthTokens: true, storeStateStrategy: "database" },
    session: {
      expiresIn: 3600, updateAge: 300, cookieCache: { enabled: false },
      additionalFields: {
        identityIssuer: { type: "string", required: false, input: false },
        identitySubject: { type: "string", required: false, input: false },
        identitySession: { type: "string", required: false, input: false },
        oidcLogoutToken: { type: "string", required: false, input: false, returned: false },
      },
    },
    databaseHooks: {
      account: { create: { before: captureCallbackToken }, update: { before: captureCallbackToken } },
      session: { create: { before: async (session, context) => {
      const callback = context && callbackTokens.get(context);
      if (!callback) return false;
      const result = await pool.query<{ accountId: string }>(
        'select "accountId" from "account" where "userId"=$1 and "providerId"=$2',
        [session.userId, "keycloak-p2a"],
      );
      if (result.rows.length !== 1 || callback.subject !== result.rows[0].accountId) return false;
      return { data: { ...session, identityIssuer: config.issuer, identitySubject: callback.subject, identitySession: callback.sid,
        oidcLogoutToken: await symmetricEncrypt({ key: config.secret, data: callback.idToken }) } };
    } } } },
    advanced: { useSecureCookies: true, cookiePrefix: "algoverse", crossSubDomainCookies: { enabled: false } },
    logger: { level: "error" },
    plugins: [genericOAuth({ config: [{
      providerId: "keycloak-p2a", name: "统一登录",
      discoveryUrl: `${config.issuer}/.well-known/openid-configuration`,
      requireIdTokenVerification: true, clientId: config.clientId, clientSecret: config.clientSecret,
      scopes: ["openid", "profile", "email"], pkce: true,
      postLogoutRedirectURI: `${config.baseURL}/welcome`,
    }] })],
  });
  return { auth, pool, config };
}

export function getIdentityService() {
  return instance ??= createIdentity();
}

export async function currentIdentity() {
  if (!identityConfig()) return null;
  const { auth, pool, config } = getIdentityService();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const result = await pool.query<{ accountId: string }>(
    'select "accountId" from "account" where "userId"=$1 and "providerId"=$2',
    [session.user.id, "keycloak-p2a"],
  );
  if (result.rows.length !== 1) return null;
  return {
    principal: { issuer: config.issuer, subject: result.rows[0].accountId },
    user: { id: session.user.id, name: session.user.name, email: session.user.email },
  };
}
