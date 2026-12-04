import { NextRequest, NextResponse } from "next/server";
import { localHeaders } from "./lib/localHeaders";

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
    for (const rule of localHeaders(site.port, arlo.port)) {
      const prefix = rule.source.replace("/:path*", "/");
      if (path === rule.source || (rule.source.endsWith("/:path*") && path.startsWith(prefix))) {
        for (const {key, value} of rule.headers) response.headers.set(key, value);
      }
    }
  }
  return response;
}
export const config = { matcher: ["/", "/ai-tutor", "/login", "/register", "/knowledge/:path*", "/learning-path/:path*", "/experiments/:path*", "/professional/:path*", "/navigation/account"] };
