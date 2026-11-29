// Entry routing only. Chat, credentials, history and inference belong to LibreChat.
export const arloLegacyCookie = "algoverse_arlo_legacy";
export const arloDefaultSpec = "arlo-deepseek-flash";
export type ArloEntryContext = { topic?: unknown; runId?: unknown };
export type ArloIntegration = { backend: "legacy" } | { backend: "librechat"; origin: string | null; chatUrl: string | null };

export function getArloIntegration(env: NodeJS.ProcessEnv = process.env): ArloIntegration {
  const backend = env.ALGOVERSE_ARLO_BACKEND ?? (env.NODE_ENV === "development" ? "librechat" : "legacy");
  if (backend === "legacy") return { backend: "legacy" };
  const raw = env.LIBRECHAT_PUBLIC_URL ?? (env.NODE_ENV === "development" ? "http://localhost:3088" : "");
  try {
    const url = new URL(raw);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (backend !== "librechat" || url.username || url.password || url.search || url.hash || url.pathname !== "/" ||
      (url.protocol !== "https:" && !(env.NODE_ENV !== "production" && local && url.protocol === "http:"))) throw new Error("Invalid native origin");
    return { backend: "librechat", origin: url.origin, chatUrl: `${url.origin}/c/new?spec=${arloDefaultSpec}` };
  } catch { return { backend: "librechat", origin: null, chatUrl: null }; }
}

export function arloChatLink(chatUrl: string, context: ArloEntryContext = {}) {
  const url = new URL(chatUrl);
  // Reference IDs only. Ownership is still checked by the site's download API.
  if (typeof context.topic === "string" && /^[a-z0-9-]{1,100}$/.test(context.topic)) url.searchParams.set("av_topic", context.topic);
  if (typeof context.runId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(context.runId)) url.searchParams.set("av_run", context.runId);
  return url.href;
}

// Navigation only. LibreChat still owns the OIDC flow and all session creation.
export function arloIdentityLink(chatUrl: string) {
  const target = new URL(chatUrl);
  const entry = new URL("/algoverse-shell/identity-entry.html", target.origin);
  entry.searchParams.set("return_to", target.pathname + target.search);
  return entry.href;
}

export async function isArloAvailable(origin: string | null) {
  if (!origin) return false;
  try {
    const response = await fetch(`${origin}/health`, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(1800) });
    return response.ok;
  } catch { return false; }
}
