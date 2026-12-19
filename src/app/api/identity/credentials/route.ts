import { NextRequest, NextResponse } from "next/server";
import { localIdentityEnabled, localSiteOrigin } from "@/lib/auth/local";

export const dynamic = "force-dynamic";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ALLOWED_UPSTREAM_COOKIES = new Set(["refreshToken", "token_provider"]);

function parseCookieHeader(raw: string): { name: string; value: string; maxAge?: number } | null {
  const parts = raw.split(";").map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return null;
  const eq = parts[0].indexOf("=");
  if (eq <= 0) return null;
  const name = parts[0].slice(0, eq).trim();
  const value = parts[0].slice(eq + 1).trim();
  if (!ALLOWED_UPSTREAM_COOKIES.has(name) || !value) return null;
  let maxAge: number | undefined;
  for (const attr of parts.slice(1)) {
    const [k, v] = attr.split("=", 2).map((s) => s.trim());
    const lower = k.toLowerCase();
    if (lower === "max-age" && v && /^\d+$/.test(v)) {
      maxAge = Number(v);
    } else if (lower === "expires" && v && maxAge === undefined) {
      const parsed = Date.parse(v);
      if (Number.isFinite(parsed)) {
        maxAge = Math.max(0, Math.floor((parsed - Date.now()) / 1000));
      }
    }
  }
  return { name, value, maxAge };
}

function deriveUsername(email: string, name: string): string {
  const base = email.split("@")[0].toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 14)
    || name.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 14)
    || "user";
  const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 6);
  return `${base}_${suffix}`;
}

function mapRegisterError(status: number, message: string): string {
  const lower = message.toLowerCase();
  if (status === 409 || lower.includes("already exists") || lower.includes("already in use") || lower.includes("duplicate")) {
    return "该邮箱已被注册，请直接登录。";
  }
  if (status === 429) return "操作过于频繁，请稍后再试。";
  if (status === 400 || status === 422) return "请检查姓名、邮箱与密码格式（密码至少 8 位）。";
  return "注册未完成，请稍后重试。";
}

function mapLoginError(status: number, message: string): string {
  const lower = message.toLowerCase();
  if (status === 429) return "登录尝试过多，请稍后再试。";
  if (
    status === 400 || status === 401 || status === 403 || status === 404 || status === 422 ||
    lower.includes("invalid") || lower.includes("credential") || lower.includes("not found") || lower.includes("password")
  ) {
    return "邮箱或密码错误；云端与本地数据库相互独立，如尚未在云端注册请先点击下方「立即注册」。";
  }
  return "登录服务暂时不可用，请稍后重试。";
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { message?: unknown; error?: unknown };
    if (typeof data.message === "string") return data.message;
    if (typeof data.error === "string") return data.error;
  } catch {
    // Ignore non-JSON error bodies.
  }
  return "";
}

export async function POST(request: NextRequest) {
  if (!localIdentityEnabled()) {
    return NextResponse.json({ error: "当前环境未启用统一账号登录。" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if (
    request.headers.get("origin") !== localSiteOrigin ||
    (request.headers.has("sec-fetch-site") && request.headers.get("sec-fetch-site") !== "same-origin")
  ) {
    return new Response(null, { status: 403 });
  }
  const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return new Response(null, { status: 415 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "请求参数无效。" }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "请求参数无效。" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const intent = body.intent === "register" ? "register" : "login";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";

  if (!EMAIL_PATTERN.test(email) || email.length > 160) {
    return NextResponse.json({ error: "请输入有效的邮箱地址。" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json({ error: "密码长度需在 8 到 128 位之间。" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (intent === "register" && (name.length < 1 || name.length > 80)) {
    return NextResponse.json({ error: "请输入 1 到 80 个字符的昵称。" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const internalBase = process.env.LIBRECHAT_INTERNAL_URL || "http://127.0.0.1:3087";
  const secure = localSiteOrigin.startsWith("https:");
  const headers = { "Cache-Control": "no-store" };

  try {
    if (intent === "register") {
      const registerResponse = await fetch(new URL("/api/auth/register", internalBase), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          username: deriveUsername(email, name),
          email,
          password,
          confirm_password: password,
        }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      if (!registerResponse.ok) {
        const message = await readErrorMessage(registerResponse);
        const status = [400, 409, 422, 429].includes(registerResponse.status) ? registerResponse.status : 502;
        return NextResponse.json({ error: mapRegisterError(registerResponse.status, message) }, { status, headers });
      }
    }

    const loginResponse = await fetch(new URL("/api/auth/login", internalBase), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });

    if (!loginResponse.ok) {
      const message = await readErrorMessage(loginResponse);
      const isAuthFailure = [400, 401, 403, 404, 422].includes(loginResponse.status);
      const status = loginResponse.status === 429 ? 429 : isAuthFailure ? 401 : 502;
      return NextResponse.json({ error: mapLoginError(loginResponse.status, message) }, { status, headers });
    }

    const upstreamCookies = loginResponse.headers.getSetCookie()
      .map(parseCookieHeader)
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
    if (!upstreamCookies.some((cookie) => cookie.name === "refreshToken")) {
      return NextResponse.json({ error: "登录凭证未生成，请重试。" }, { status: 502, headers });
    }

    const data = (await loginResponse.json()) as {
      user?: { _id?: unknown; id?: unknown; name?: unknown; email?: unknown };
    };
    const rawId = typeof data.user?._id === "string" ? data.user._id
      : typeof data.user?.id === "string" ? data.user.id : "";
    const user = rawId ? {
      id: rawId,
      name: typeof data.user?.name === "string" ? data.user.name : name || email.split("@")[0],
      email: typeof data.user?.email === "string" ? data.user.email : email,
    } : null;

    const response = NextResponse.json({ success: true, user }, { status: 200, headers });
    for (const cookie of upstreamCookies) {
      response.cookies.set(cookie.name, cookie.value, {
        httpOnly: true,
        secure,
        sameSite: "lax",
        path: "/",
        maxAge: cookie.maxAge ?? 7 * 86400,
      });
    }
    return response;
  } catch {
    return NextResponse.json({ error: "登录服务暂未连上。" }, { status: 503, headers });
  }
}
