import { NextRequest, NextResponse } from "next/server";
import { localHeaders } from "./lib/localHeaders";

function safeOrigin(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function requestOrigin(request: NextRequest): string | null {
  const protoHeader = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const hostHeader = (request.headers.get("x-forwarded-host") || request.headers.get("host"))?.split(",")[0]?.trim();
  if (hostHeader && /^[a-z0-9.-]+(:\d{1,5})?$/i.test(hostHeader)) {
    const proto = protoHeader === "https" || protoHeader === "http" ? protoHeader : request.nextUrl.protocol.replace(":", "");
    return safeOrigin(`${proto}://${hostHeader}`);
  }
  return safeOrigin(request.nextUrl.origin);
}

function allowedLabOrigins(site: URL, reqOrigin: string | null): string[] {
  const list = new Set<string>();
  const addWithLoopback = (origin: string) => {
    list.add(origin);
    try {
      const parsed = new URL(origin);
      const port = parsed.port ? `:${parsed.port}` : "";
      if (parsed.hostname === "localhost") list.add(`${parsed.protocol}//127.0.0.1${port}`);
      else if (parsed.hostname === "127.0.0.1") list.add(`${parsed.protocol}//localhost${port}`);
    } catch {
      // Ignore invalid origin.
    }
  };
  if (process.env.ALGOVERSE_SITE_ORIGIN) {
    const configured = safeOrigin(process.env.ALGOVERSE_SITE_ORIGIN);
    if (configured) addWithLoopback(configured);
  }
  if (reqOrigin) addWithLoopback(reqOrigin);
  if (list.size === 0) addWithLoopback(site.origin);
  return [...list];
}

export function proxy(request: NextRequest) {
  const site = new URL(process.env.ALGOVERSE_SITE_ORIGIN || "http://localhost:3000");
  const arlo = new URL(process.env.LIBRECHAT_PUBLIC_URL || "http://localhost:3088");
  const path = request.nextUrl.pathname;
  const documentRequest = ["GET", "HEAD"].includes(request.method) && request.headers.get("rsc") !== "1";
  if (documentRequest && process.env.ALGOVERSE_UNIFIED_LOCAL === "true" && request.headers.get("host") === "127.0.0.1:" + site.port) {
    const target = new URL(site.origin);
    target.pathname = path;
    target.search = request.nextUrl.search;
    return NextResponse.redirect(target);
  }
  const response = NextResponse.next();
  if (path.startsWith("/professional/") || path === "/navigation/account") {
    const origins = allowedLabOrigins(site, requestOrigin(request));
    for (const rule of localHeaders(site.port || "3000", arlo.port || "3088", origins, arlo.origin)) {
      const prefix = rule.source.replace("/:path*", "/");
      if (path === rule.source || (rule.source.endsWith("/:path*") && path.startsWith(prefix))) {
        for (const {key, value} of rule.headers) response.headers.set(key, value);
      }
    }
  }
  return response;
}
export const config = { matcher: ["/", "/ai-tutor", "/login", "/register", "/knowledge/:path*", "/learning-path/:path*", "/experiments/:path*", "/professional/:path*", "/navigation/account"] };
