export const dynamic = "force-dynamic";

export function GET() {
  const headers = new Headers({ "Cache-Control": "no-store" });
  const run = process.env.ALGOVERSE_LOCAL_RUN_ID;
  if (run) headers.set("X-Algoverse-Local-Run", run);
  return Response.json({ service: "algoverse-main", homepage: "copper", mode: process.env.NODE_ENV, status: "ok" }, { headers });
}
