// Entry routing only. Chat, credentials, history and inference belong to LibreChat.
export const arloLegacyCookie = "algoverse_arlo_legacy";
export const arloDefaultSpec = "arlo-deepseek-flash";
export type ArloEntryContext = {
  topic?: unknown;
  runId?: unknown;
  snapshotId?: unknown;
  compareWith?: unknown;
  source?: unknown;
  chapter?: unknown;
  agentId?: unknown;
  prompt?: unknown;
};
export type ArloIntegration = { backend: "librechat"; origin: string | null; chatUrl: string | null };

export function getArloIntegration(env: NodeJS.ProcessEnv = process.env): ArloIntegration {
  const backend = env.ALGOVERSE_ARLO_BACKEND ?? "librechat";
  const raw = env.LIBRECHAT_PUBLIC_URL ?? (env.NODE_ENV === "development" ? "http://localhost:3088" : "");
  try {
    const url = new URL(raw);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (backend !== "librechat" || url.username || url.password || url.search || url.hash || url.pathname !== "/" ||
      (url.protocol !== "https:" && !((env.NODE_ENV !== "production" || env.ALGOVERSE_UNIFIED_LOCAL === "true") && local && url.protocol === "http:"))) throw new Error("Invalid native origin");
    return { backend: "librechat", origin: url.origin, chatUrl: `${url.origin}/c/new?spec=${arloDefaultSpec}` };
  } catch { return { backend: "librechat", origin: null, chatUrl: null }; }
}

export function arloChatLink(chatUrl: string, context: ArloEntryContext = {}) {
  const url = new URL(chatUrl);
  // Reference IDs only. Ownership is still checked by the site's download API.
  if (typeof context.topic === "string" && /^[a-z0-9-]{1,100}$/.test(context.topic)) url.searchParams.set("av_topic", context.topic);
  if (typeof context.runId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(context.runId)) url.searchParams.set("av_run", context.runId);
  if (typeof context.snapshotId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(context.snapshotId)) url.searchParams.set("av_snapshot", context.snapshotId);
  if (typeof context.compareWith === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(context.compareWith)) url.searchParams.set("av_compare", context.compareWith);
  if (typeof context.source === "string" && /^[a-z0-9_-]{1,80}$/i.test(context.source)) url.searchParams.set("av_source", context.source);
  if (typeof context.chapter === "string" && context.chapter.length > 0 && context.chapter.length <= 180) url.searchParams.set("av_chapter", context.chapter);
  if (typeof context.agentId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(context.agentId)) url.searchParams.set("av_agent", context.agentId);
  if (typeof context.prompt === "string" && context.prompt.trim().length > 0) url.searchParams.set("prompt", context.prompt.trim().slice(0, 1200));
  return url.href;
}

// Navigation only. LibreChat still owns the OIDC flow and all session creation.
export function arloIdentityLink(chatUrl: string) {
  const target = new URL(chatUrl);
  const entry = new URL("/algoverse-shell/identity-entry.html", target.origin);
  entry.searchParams.set("return_to", target.pathname + target.search);
  return entry.href;
}

const arloHealthCache = new Map<string, { ok: boolean; expiresAt: number }>();

export async function isArloAvailable(origin: string | null) {
  if (!origin) return false;
  const now = Date.now();
  const cached = arloHealthCache.get(origin);
  if (cached && cached.expiresAt > now) return cached.ok;
  try {
    const response = await fetch(new URL("/health", process.env.LIBRECHAT_HEALTH_URL || origin), { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(1800) });
    const ok = response.ok;
    arloHealthCache.set(origin, { ok, expiresAt: now + (ok ? 5000 : 1500) });
    return ok;
  } catch {
    arloHealthCache.set(origin, { ok: false, expiresAt: now + 1500 });
    return false;
  }
}
