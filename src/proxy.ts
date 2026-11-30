import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  // Next renders a Server Action's result through the loopback listener. An origin
  // redirect on that internal request would drop the cookie that owns the saved run.
  const documentRequest = (request.method === "GET" || request.method === "HEAD") && request.headers.get("rsc") !== "1";
  if (documentRequest && process.env.ALGOVERSE_UNIFIED_LOCAL === "true" && request.headers.get("host") === "127.0.0.1:3000") {
    return NextResponse.redirect(new URL(request.nextUrl.pathname + request.nextUrl.search, "http://localhost:3000"));
  }
  return NextResponse.next();
}
export const config = { matcher: ["/", "/ai-tutor", "/login", "/register", "/knowledge/:path*", "/learning-path/:path*", "/experiments/:path*"] };
