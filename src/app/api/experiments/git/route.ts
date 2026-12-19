import { runGit } from "@/lib/studios/git";
import { readRequestJSON, RequestBodyError } from "@/lib/server/requestBody";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const origin=request.headers.get("origin");
  const caller=request.headers.get("sec-fetch-site");
  const url=new URL(request.url);
  const host=request.headers.get("x-forwarded-host")?.split(",",1)[0]?.trim() || request.headers.get("host") || url.host;
  const proto=(request.headers.get("x-forwarded-proto")?.split(",",1)[0]?.trim() || url.protocol.replace(":","")) + ":";
  if ((origin && origin!==proto+"//"+host) || (caller && caller!=="same-origin" && caller!=="none"))
    return Response.json({error:"请从本站运行。"},{status:403});
  try {
    const { source,lesson,variant } = await readRequestJSON(request, 18_000) as {
      source: string; lesson?: string; variant?: number;
    };
    return Response.json(await runGit(source,lesson,variant));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "操作失败。" },
      { status: error instanceof RequestBodyError ? error.status : 400 });
  }
}
