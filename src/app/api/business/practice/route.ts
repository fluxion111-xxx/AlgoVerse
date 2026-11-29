import { NextRequest } from "next/server";
import { submitKnowledgeExercise } from "@/lib/server/experimentRecords";
import { businessRequestGate, businessResponseHeaders as headers } from "@/lib/server/businessRequest";
export async function POST(request: NextRequest) {
  const denied = businessRequestGate(request); if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (typeof body?.topicId !== "string" || typeof body.exerciseId !== "string") return Response.json({ error: "练习记录有误" }, { status: 400, headers });
  try {
    const result = await submitKnowledgeExercise(body.topicId, body.exerciseId, body.selection);
    return result ? Response.json(result, { headers }) : Response.json({ error: "答案有误" }, { status: 400, headers });
  } catch { return Response.json({ error: "练习记录保存失败" }, { status: 503, headers }); }
}
