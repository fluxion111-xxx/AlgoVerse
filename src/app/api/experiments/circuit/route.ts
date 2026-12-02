import { runCircuit } from "@/components/experiments/studios/runCircuit";

export async function POST(request:Request) {
  const origin=request.headers.get("origin");
  const site=request.headers.get("sec-fetch-site");
  const url=new URL(request.url);
  const authority=request.headers.get("host") ?? url.host;
  if((origin && origin!==url.protocol+"//"+authority) || (site && site!=="same-origin" && site!=="none")) {
    return Response.json({error:"请从本站运行。"},{status:403});
  }
  const reader=request.body?.getReader();
  if(!reader) return new Response(null,{status:400});
  const decoder=new TextDecoder();
  let content="",size=0;
  try {
    while(true) {
      const part=await reader.read();
      if(part.done) break;
      size+=part.value.length;
      if(size>10000){await reader.cancel();return new Response(null,{status:413});}
      content+=decoder.decode(part.value,{stream:true});
    }
    const {source,bits,taskId}=JSON.parse(content+decoder.decode());
    return Response.json(runCircuit(source,bits,taskId),{headers:{"Cache-Control":"no-store"}});
  } catch(error) {
    return Response.json({error:error instanceof Error ? error.message.slice(0,100) : "接线有误。"}, {status:400});
  }
}
