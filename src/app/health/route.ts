export function GET() {
  return Response.json({ service: "algoverse-main", status: "ok" }, { headers: { "Cache-Control": "no-store" } });
}
