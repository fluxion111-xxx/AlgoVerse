import "server-only";
import type { NextRequest } from "next/server";
import { businessPostgresEnabled } from "./businessDatabase";
import { identityConfig } from "@/lib/auth/config";
export function businessRequestGate(request: NextRequest) {
  if (!businessPostgresEnabled()) return Response.json({ error: "业务数据库尚未开启" }, { status: 409 });
  // Next dev normalizes nextUrl's hostname. Use the actual Host, as the
  // existing experiment-history route does, or the configured HTTPS origin.
  const origin = identityConfig()?.baseURL ?? `${request.nextUrl.protocol}//${request.headers.get("host")}`;
  if (request.headers.get("origin") !== origin ||
      (request.headers.get("sec-fetch-site") && request.headers.get("sec-fetch-site") !== "same-origin") ||
      !request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 403 });
  return null;
}
export const businessResponseHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
