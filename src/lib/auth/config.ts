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
  const embeddedLogin = process.env.ALGOVERSE_AUTH_MODAL_MODE === "same-origin";
  if (embeddedLogin && (baseURL.origin !== issuer.origin || !issuer.pathname.startsWith("/sso/"))) {
    throw new Error("Embedded login requires the same HTTPS origin and /sso/ provider path");
  }
  return {
    embeddedLogin,
    baseURL: baseURL.origin,
    issuer: issuer.href.replace(/\/$/, ""),
    databaseURL: setting("DATABASE_URL"),
    secret: setting("BETTER_AUTH_SECRET"),
    clientId: setting("P2A_OIDC_CLIENT_ID"),
    clientSecret: setting("P2A_OIDC_CLIENT_SECRET"),
  };
}

export { safeReturnPath } from "./return-path";
