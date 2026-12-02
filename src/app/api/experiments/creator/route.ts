export function POST() {
  return Response.json({ status: "error", message: "请打开新版实验工作台。", href: "/experiments" },
    { status: 410, headers: { "Cache-Control": "private, no-store" } });
}
