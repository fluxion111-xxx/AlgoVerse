import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  if (process.env.ALGOVERSE_UNIFIED_LOCAL === "true" && request.headers.get("host") === "127.0.0.1:3000") {
    return NextResponse.redirect(new URL(request.nextUrl.pathname + request.nextUrl.search, "http://localhost:3000"));
  }
  return NextResponse.next();
}
export const config = { matcher: ["/", "/ai-tutor", "/login", "/register", "/learning-path/:path*", "/experiments/:path*"] };
