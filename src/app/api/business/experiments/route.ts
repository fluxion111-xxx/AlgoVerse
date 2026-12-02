import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { getExperimentEngine } from "@/lib/experimentEngines";
import { isLabPublished } from "@/lib/labQuality";
import { containsPossibleAIKey } from "@/lib/aiSettings";
import { containsSavedAIKey } from "@/lib/server/aiCredentialSession";
import { getExperimentRun, getRuntimeRun, createWorkbenchSession, confirmExperimentSession, runExperimentSession } from "@/lib/server/experimentRecords";
import { businessPostgresEnabled } from "@/lib/server/businessDatabase";
import { businessRequestGate, businessResponseHeaders as headers } from "@/lib/server/businessRequest";

export async function GET(request: NextRequest) {
  if (!businessPostgresEnabled()) return Response.json({ error: "业务数据库尚未开启" }, { status: 409, headers });
  try {
    const id = request.nextUrl.searchParams.get("runId");
    const run = await getExperimentRun(id) ?? await getRuntimeRun(id);
    return run ? Response.json(run, { headers }) : Response.json({ error: "记录不存在" }, { status: 404, headers });
  } catch { return Response.json({ error: "实验读取失败" }, { status: 503, headers }); }
}
export async function POST(request: NextRequest) {
  const denied = businessRequestGate(request); if (denied) return denied;
  const body = await request.json().catch(() => null);
  try {
    if (body?.action === "create") {
      const engine = typeof body.engineId === "string" ? getExperimentEngine(body.engineId) : undefined;
      const seed = body.seed ?? 0;
      if (!engine || !isLabPublished(engine.id) || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return Response.json({ error: "实验参数有误" }, { status: 400, headers });
      const config = engine.configure(body.parameters, seed);
      if (!config) return Response.json({ error: "实验参数有误" }, { status: 400, headers });
      const text = JSON.stringify(config);
      const platformKey = process.env.SILICONFLOW_API_KEY;
      if (containsPossibleAIKey(text) || (platformKey && text.includes(platformKey)) || containsSavedAIKey(request, text)) return Response.json({ error: "请移除参数中的 Key" }, { status: 400, headers });
      const session = await createWorkbenchSession(engine.creator.title, engine.id, engine.version, config);
      return Response.json(session, { status: 201, headers });
    }
    if (body?.action === "confirm") {
      const session = await confirmExperimentSession(body.sessionId);
      return session ? Response.json({ confirmed: true }, { headers }) : Response.json({ error: "记录不存在" }, { status: 404, headers });
    }
    if (body?.action === "run") {
      const run = await runExperimentSession(body.sessionId, body.runId ?? randomUUID());
      return run ? Response.json(run, { status: 201, headers }) : Response.json({ error: "请先确认有效实验" }, { status: 409, headers });
    }
    return Response.json({ error: "实验操作有误" }, { status: 400, headers });
  } catch { return Response.json({ error: "实验保存失败" }, { status: 503, headers }); }
}
