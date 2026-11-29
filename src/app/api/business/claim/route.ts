import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { businessDatabase } from "@/lib/server/businessDatabase";
import { businessGuestCookie, businessUser } from "@/lib/server/businessIdentity";
import { BusinessConflict } from "@/lib/server/businessStore";
import { businessRequestGate, businessResponseHeaders as headers } from "@/lib/server/businessRequest";
export async function POST(request: NextRequest) {
  const denied = businessRequestGate(request); if (denied) return denied;
  if (process.env.ALGOVERSE_BUSINESS_GUEST_CLAIM_ENABLED !== "true") return Response.json({ error: "游客认领尚未开启" }, { status: 409, headers });
  const body = await request.json().catch(() => null);
  if (body?.confirm !== "claim-current-guest" || Object.keys(body).length !== 1) return Response.json({ error: "请确认认领当前游客记录" }, { status: 400, headers });
  try {
    const actor = await businessUser();
    if (!actor) return Response.json({ error: "请先登录" }, { status: 401, headers });
    const jar = await cookies(); const secret = jar.get(businessGuestCookie())?.value;
    if (!secret) return Response.json({ error: "找不到当前游客记录" }, { status: 409, headers });
    const result = await (await businessDatabase()).claim(secret, actor);
    // The old secret remains unusable even when another tab replays its Cookie.
    jar.set(businessGuestCookie(), "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
    return Response.json(result, { headers });
  } catch (error) { return Response.json({ error: error instanceof BusinessConflict ? "归属冲突，记录未改动" : "认领暂未完成" }, { status: error instanceof BusinessConflict ? 409 : 503, headers }); }
}
