import { NextRequest } from "next/server";
import { identityEnabled } from "@/lib/auth/config";
import { getIdentityService } from "@/lib/auth/server";

export const dynamic = "force-dynamic";
async function handle(request: NextRequest) {
  if (!identityEnabled()) return Response.json({ error: "本地认证尚未启动" }, { status: 503 });
  return getIdentityService().auth.handler(request);
}
export const GET = handle;
export const POST = handle;
