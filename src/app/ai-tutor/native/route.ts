import { NextRequest, NextResponse } from "next/server";
import { arloLegacyCookie } from "@/lib/arloIntegration";

export function GET(request: NextRequest) {
  const target = new URL("/ai-tutor", request.url);
  for (const key of ["topic", "runId", "agentId", "from"]) {
    const value = request.nextUrl.searchParams.get(key);
    if (value) target.searchParams.set(key, value);
  }
  const response = new NextResponse(null, { status: 303, headers: { Location: `/ai-tutor${target.search}` } });
  response.cookies.set(arloLegacyCookie, "", { httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/ai-tutor", maxAge: 0 });
  return response;
}
