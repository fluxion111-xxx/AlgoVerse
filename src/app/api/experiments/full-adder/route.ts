import { runFullAdder } from "@/components/experiments/runtime/full-adder.cjs";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const bits = new URL(request.url).searchParams.get("bits");
  if (!bits || !/^[01]{3}$/.test(bits)) return Response.json({ error: "请输入三个比特。" }, { status: 400 });
  return Response.json(runFullAdder(bits), { headers: { "Cache-Control": "no-store" } });
}
