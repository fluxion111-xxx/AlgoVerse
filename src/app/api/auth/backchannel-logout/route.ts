import { identityEnabled } from "@/lib/auth/config";
import { receiveLogout } from "@/lib/auth/backchannel";

export async function POST(request: Request) {
  if (!identityEnabled()) return new Response(null, { status: 503 });
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return new Response(null, { status: 415 });
  const body = await request.text();
  if (body.length > 16384) return new Response(null, { status: 413 });
  const token = new URLSearchParams(body).get("logout_token");
  if (!token) return new Response(null, { status: 400 });
  try { await receiveLogout(token); }
  catch { return new Response(null, { status: 400 }); }
  return new Response(null, { status: 200, headers: { "Cache-Control": "no-store" } });
}
