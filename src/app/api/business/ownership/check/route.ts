import { approvedOwnershipGroups, checkExistingOwnership, InvalidOwnershipCookie, ownershipGate, ownershipHeaders, ownershipRequestOrigin } from "@/lib/server/ownershipCheck";
import { existingOwnershipAccount } from "@/lib/server/ownershipSession";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const denied = ownershipGate(request);
  if (denied) return Response.json({ error: denied === 400 ? "核验无需填写参数" : "请用原主站核验" }, { status: denied, headers: ownershipHeaders });
  try {
    const groups = await approvedOwnershipGroups();
    const account = await existingOwnershipAccount(request.headers, ownershipRequestOrigin(request)!);
    return Response.json(checkExistingOwnership(request.headers, groups, account, process.env.NODE_ENV === "production"), { headers: ownershipHeaders });
  } catch (error) {
    return Response.json({ error: error instanceof InvalidOwnershipCookie ? "凭证有歧义，请换原窗口" : "核验暂不可用，请保留原窗口" },
      { status: error instanceof InvalidOwnershipCookie ? 400 : 503, headers: ownershipHeaders });
  }
}
export function POST() { return new Response(null, { status: 405, headers: { ...ownershipHeaders, Allow: "GET, HEAD" } }); }
export function HEAD(request: Request) { return new Response(null, { status: ownershipGate(request) ?? 200, headers: ownershipHeaders }); }
