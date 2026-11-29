import { NextRequest } from "next/server";
import { setReadTopic } from "@/lib/server/experimentRecords";
import { getKnowledgeTopic } from "@/lib/knowledge";
import { businessRequestGate, businessResponseHeaders as headers } from "@/lib/server/businessRequest";
export async function POST(request: NextRequest) {
  const denied = businessRequestGate(request); if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (typeof body?.topicId !== "string" || typeof body.read !== "boolean" || !getKnowledgeTopic(body.topicId)) return Response.json({ error: "学习记录有误" }, { status: 400, headers });
  try { await setReadTopic(body.topicId, body.read); return Response.json({ saved: true }, { headers }); }
  catch { return Response.json({ error: "学习记录保存失败" }, { status: 503, headers }); }
}
