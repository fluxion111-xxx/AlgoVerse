import { runCircuit } from "@/components/experiments/studios/runCircuit";
import { readRequestJSON, RequestBodyError } from "@/lib/server/requestBody";

export async function POST(request:Request) {
  const origin=request.headers.get("origin");
  const site=request.headers.get("sec-fetch-site");
  const url=new URL(request.url);
  const authority=request.headers.get("x-forwarded-host")?.split(",",1)[0]?.trim() || request.headers.get("host") || url.host;
  const proto=(request.headers.get("x-forwarded-proto")?.split(",",1)[0]?.trim() || url.protocol.replace(":","")) + ":";
  if((origin && origin!==proto+"//"+authority) || (site && site!=="same-origin" && site!=="none")) {
    return Response.json({error:"请从本站运行。"},{status:403});
  }
  try {
    const {source,bits,taskId}=await readRequestJSON(request, 10_000) as {
      source: string; bits: string; taskId: string;
    };
    return Response.json(runCircuit(source,bits,taskId),{headers:{"Cache-Control":"no-store"}});
  } catch(error) {
    return Response.json({error:error instanceof Error ? error.message.slice(0,100) : "接线有误。"},
      {status:error instanceof RequestBodyError ? error.status : 400});
  }
}
