export const identityEnabled = () => process.env.ALGOVERSE_IDENTITY_ENABLED === "true";

export function identityConfig() {
  if (!identityEnabled()) return null;
  function setting(name: string) {
    const value = process.env[name];
    if (!value) throw new Error(`Missing identity setting: ${name}`);
    return value;
  }
  const baseURL = new URL(setting("BETTER_AUTH_URL"));
  const issuer = new URL(setting("P2A_ISSUER"));
  for (const url of [baseURL, issuer]) {
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
      throw new Error("Identity endpoints require credential-free HTTPS URLs");
    }
  }
  return {
    baseURL: baseURL.origin,
    issuer: issuer.href.replace(/\/$/, ""),
    databaseURL: setting("DATABASE_URL"),
    secret: setting("BETTER_AUTH_SECRET"),
    clientId: setting("P2A_OIDC_CLIENT_ID"),
    clientSecret: setting("P2A_OIDC_CLIENT_SECRET"),
  };
}

export { safeReturnPath } from "./return-path";
