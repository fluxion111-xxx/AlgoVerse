import { NextRequest, NextResponse } from "next/server";
import { identityConfig, safeReturnPath } from "@/lib/auth/config";
import { localIdentityEnabled, localSiteOrigin } from "@/lib/auth/local";

export async function POST(request: NextRequest) {
  const origin = localIdentityEnabled() ? localSiteOrigin : identityConfig()?.baseURL ?? request.nextUrl.origin;
  if (request.headers.get("origin") !== origin) return new Response(null, { status: 403 });
  const type = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (type !== "application/x-www-form-urlencoded" && type !== "multipart/form-data") {
    return new Response(null, { status: 415 });
  }
  let data: FormData;
  try {
    data = await request.formData();
  } catch {
    return new Response(null, { status: 400 });
  }
  const response = request.headers.get("accept")?.includes("application/json")
    ? NextResponse.json({ success: true })
    : NextResponse.redirect(new URL(safeReturnPath(data.get("returnTo")), origin), 303);
  // This records an entry preference, never an authenticated identity or an AI entitlement.
  response.cookies.set("algoverse_entry", "guest", {
    httpOnly: true, secure: origin.startsWith("https:"), sameSite: "lax", path: "/", maxAge: 30 * 86400,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
