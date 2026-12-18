import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { getMcpTrustedUserId } from "@/lib/server/mcpContext";

export const localIdentityEnabled = () => process.env.ALGOVERSE_UNIFIED_LOCAL === "true";
export const localSiteOrigin = process.env.ALGOVERSE_SITE_ORIGIN || "http://localhost:3000";
export const localArloOrigin = process.env.LIBRECHAT_PUBLIC_URL || "http://localhost:3088";
export const localGuestCookie = "algoverse_mongo_guest";

export async function localArloRequest(body: object, options?: { signal: AbortSignal; timeoutMs: number }) {
  const token = process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) throw new Error("LibreChat bridge is not configured");
  const jar = await cookies();
  const nativeCookies = ["refreshToken", "token_provider", localGuestCookie];
  const mcpUserId = getMcpTrustedUserId();
  const payload = mcpUserId && /^[a-f0-9]{24}$/.test(mcpUserId) ? { ...body, mcpUserId } : body;
  return fetch(new URL("/api/auth/algoverse", process.env.LIBRECHAT_INTERNAL_URL || "http://127.0.0.1:3087"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Algoverse-Bridge-Token": token,
      Cookie: nativeCookies.flatMap(name => {
        const cookie = jar.get(name);
        return cookie ? [`${name}=${encodeURIComponent(cookie.value)}`] : [];
      }).join("; "),
    },
    body: JSON.stringify(payload),
    cache: "no-store",
    redirect: "error",
    signal: options ? AbortSignal.any([options.signal, AbortSignal.timeout(options.timeoutMs)]) : AbortSignal.timeout(8000),
  });
}

export const currentLocalUser = cache(async () => {
  if (!(await cookies()).has("refreshToken")) return null;
  const response = await localArloRequest({ action: "session" });
  if (!response.ok) throw new Error("LibreChat session unavailable");
  const { user } = await response.json() as { user: { id: string; name: string; email: string } | null };
  if (user && !/^[a-f0-9]{24}$/.test(user.id)) throw new Error("Invalid LibreChat user");
  return user;
});
