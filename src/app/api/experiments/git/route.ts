import { runGit } from "@/lib/studios/git";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const origin=request.headers.get("origin");
  const caller=request.headers.get("sec-fetch-site");
  const url=new URL(request.url);
  const host=request.headers.get("host")??url.host;
  if ((origin && origin!==url.protocol+"//"+host) || (caller && caller!=="same-origin" && caller!=="none"))
    return Response.json({error:"请从本站运行。"},{status:403});
  try {
    if (!request.body || Number(request.headers.get("content-length")) > 18000) throw Error("请求太大。");
    const reader = request.body.getReader();
    const parts: Uint8Array[] = [];
    let bytes = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 18000) {
        await reader.cancel();
        throw Error("请求太大。");
      }
      parts.push(value);
    }
    const { source,lesson,variant } = JSON.parse(Buffer.concat(parts).toString("utf8"));
    return Response.json(await runGit(source,lesson,variant));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "操作失败。" }, { status: 400 });
  }
}
