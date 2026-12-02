import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";

export const localIdentityEnabled = () => process.env.ALGOVERSE_UNIFIED_LOCAL === "true";
export const localSiteOrigin = "http://localhost:3000";
export const localArloOrigin = "http://localhost:3088";
export const localGuestCookie = "algoverse_mongo_guest";

export async function localArloRequest(body: object, options?: { signal: AbortSignal; timeoutMs: number }) {
  const jar = await cookies();
  const nativeCookies = ["refreshToken", "token_provider", localGuestCookie];
  return fetch("http://127.0.0.1:3087/api/auth/algoverse", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Algoverse-Local": "1",
      Cookie: nativeCookies.flatMap(name => {
        const cookie = jar.get(name);
        return cookie ? [`${name}=${encodeURIComponent(cookie.value)}`] : [];
      }).join("; "),
    },
    body: JSON.stringify(body),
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
