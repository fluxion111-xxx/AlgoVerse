import { NextRequest, NextResponse } from "next/server";
import { arloLegacyCookie } from "@/lib/arloIntegration";

export function GET(request: NextRequest) {
  const target = new URL("/ai-tutor", request.url);
  for (const key of ["topic", "runId", "agentId", "from"]) {
    const value = request.nextUrl.searchParams.get(key);
    if (value) target.searchParams.set(key, value);
  }
  // A relative Location preserves the browser's host and its visitor cookies.
  // Next's internal request URL may normalize 127.0.0.1 to localhost in dev.
  const response = new NextResponse(null, { status: 303, headers: { Location: `/ai-tutor${target.search}` } });
  response.cookies.set(arloLegacyCookie, "1", { httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/ai-tutor", maxAge: 2592000 });
  return response;
}
