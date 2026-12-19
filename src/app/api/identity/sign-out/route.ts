import { NextRequest } from "next/server";
import { symmetricDecrypt } from "better-auth/crypto";
import { identityEnabled } from "@/lib/auth/config";
import { getIdentityService } from "@/lib/auth/server";
import { localArloRequest, localIdentityEnabled, localSiteOrigin } from "@/lib/auth/local";
import { revokeCredentialSessions } from "@/lib/server/aiCredentialSession";

export async function POST(request: NextRequest) {
  if (localIdentityEnabled()) {
    if (request.headers.get("origin") !== localSiteOrigin ||
        (request.headers.has("sec-fetch-site") && request.headers.get("sec-fetch-site") !== "same-origin")) {
      return new Response(null, { status: 403 });
    }
    try {
      const native = await localArloRequest({
        action: "logout",
        scope: localSiteOrigin.startsWith("https:") ? "all" : "single",
      });
      if (!native.ok) return new Response(null, { status: 503 });
      const headers = new Headers({ "Cache-Control": "no-store" });
      for (const cookie of native.headers.getSetCookie()) headers.append("Set-Cookie", cookie);
      if (native.status === 204 || localSiteOrigin.startsWith("https:")) {
        const attrs = localSiteOrigin.startsWith("https:")
          ? "Path=/; Max-Age=0; SameSite=Lax; HttpOnly; Secure"
          : "Path=/; Max-Age=0; SameSite=Strict; HttpOnly";
        for (const name of ["refreshToken", "token_provider", "session_hint"]) {
          headers.append("Set-Cookie", `${name}=; ${attrs}`);
        }
      }
      revokeCredentialSessions(request, headers);
      return Response.json({ success: true, url: "/" }, { headers });
    } catch {
      return new Response(null, { status: 503 });
    }
  }
  if (!identityEnabled()) return new Response(null, { status: 503 });
  const { auth, pool, config } = getIdentityService();
  if (request.headers.get("origin") !== config.baseURL) return new Response(null, { status: 403 });
  const current = await auth.api.getSession({ headers: request.headers });
  if (!current) return new Response(null, { status: 401 });
  const result = await pool.query<{ oidcLogoutToken: string }>(
    'select "oidcLogoutToken" from session where id=$1 and "userId"=$2', [current.session.id, current.user.id],
  );
  if (!result.rows[0]?.oidcLogoutToken) return Response.json({ error: "请重新登录后退出" }, { status: 409 });
  const hint = await symmetricDecrypt({ key: config.secret, data: result.rows[0].oidcLogoutToken });
  // Native Better Auth removes its session and credentials. Its account-level ID
  // token may belong to another browser; bind the provider hint to THIS session.
  const response = await auth.handler(new Request(`${config.baseURL}/api/auth/sign-out`, {
    method: "POST", headers: request.headers,
    body: JSON.stringify({ callbackURL: "/welcome", disableRedirect: true }),
  }));
  if (!response.ok) return response;
  const data = await response.json();
  if (typeof data.url !== "string") return Response.json({ error: "身份源退出未完成" }, { status: 502 });
  const url = new URL(data.url);
  if (url.origin !== new URL(config.issuer).origin || url.pathname !== `${new URL(config.issuer).pathname}/protocol/openid-connect/logout`) {
    return Response.json({ error: "退出地址校验失败" }, { status: 502 });
  }
  url.searchParams.set("id_token_hint", hint);
  const headers = new Headers(response.headers);
  headers.delete("content-length"); headers.delete("location"); headers.set("Cache-Control", "no-store");
  try { revokeCredentialSessions(request, headers); }
  catch { return new Response(null, { status: 503 }); }
  return Response.json({ success: true, url: url.href }, { headers });
}
