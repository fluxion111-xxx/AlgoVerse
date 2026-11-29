import { identityConfig, identityEnabled } from "@/lib/auth/config";
import { currentIdentity } from "@/lib/auth/server";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const identity = await currentIdentity();
  const response = NextResponse.json({ enabled: identityEnabled(), embeddedLogin: identityConfig()?.embeddedLogin === true, entryDismissed: request.cookies.get("algoverse_entry")?.value === "guest", ...identity }, {
    status: identity || !identityEnabled() ? 200 : 401,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
  if (!identity && identityEnabled() && request.cookies.has("__Secure-algoverse.session_token")) {
    response.cookies.set("__Secure-algoverse.session_token", "", { secure: true, httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  }
  return response;
}
