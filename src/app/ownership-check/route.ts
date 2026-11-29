import { ownershipGate, ownershipHeaders } from "@/lib/server/ownershipCheck";
import { ownershipCheckHtml } from "@/lib/server/ownershipCheckPage";

export const dynamic = "force-dynamic";
// A route, rather than a React page, intentionally bypasses AuthEntryProvider.
// No layout hydration, automatic identity lookup, localStorage, or cookie refresh.
export function GET(request: Request) {
  const denied = ownershipGate(request, false);
  if (denied) return new Response("请在原 3000 主站打开。", { status: denied, headers: ownershipHeaders });
  return new Response(ownershipCheckHtml, { headers: { ...ownershipHeaders, "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'" } });
}
export function POST() { return new Response(null, { status: 405, headers: { ...ownershipHeaders, Allow: "GET, HEAD" } }); }
