import type { NextRequest } from "next/server";
import { getLabSpace } from "@/lib/labSpaces";
import { MAX_SNAPSHOT_BYTES, sanitizeFieldMap, type SnapshotSource } from "@/lib/experiments/snapshotTypes";
import { getExperimentSnapshot, listExperimentSnapshots, saveExperimentSnapshot } from "@/lib/server/experimentRecords";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (id) {
    const snapshot = await getExperimentSnapshot(id);
    if (!snapshot) return Response.json({ error: "快照不存在" }, { status: 404 });
    return Response.json({ snapshot });
  }
  const space = request.nextUrl.searchParams.get("space") || undefined;
  const snapshots = await listExperimentSnapshots(space);
  return Response.json({ snapshots });
}

export async function POST(request: NextRequest) {
  const rawText = await request.text().catch(() => "");
  if (!rawText || Buffer.byteLength(rawText, "utf8") > MAX_SNAPSHOT_BYTES) {
    return Response.json({ error: "快照体积超出限制（最大 128KB）" }, { status: 413 });
  }
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawText);
  } catch {
    return Response.json({ error: "无效的 JSON 请求体" }, { status: 400 });
  }

  const space = typeof body.space === "string" ? body.space.trim().slice(0, 40) : "";
  if (!space || (!getLabSpace(space) && space !== "research")) {
    return Response.json({ error: "无效的实验模块标识" }, { status: 400 });
  }

  const source: SnapshotSource =
    body.source === "research" || body.source === "counterexample" ? body.source : "room";
  const title = typeof body.title === "string" && body.title.trim()
    ? body.title.trim().slice(0, 120)
    : `${getLabSpace(space)?.name ?? space}实验快照`;
  const summary = typeof body.summary === "string" ? body.summary.trim().slice(0, 400) : "";
  const task = typeof body.task === "string" && body.task.trim() ? body.task.trim().slice(0, 120) : undefined;
  const topicId = typeof body.topicId === "string" && body.topicId.trim() ? body.topicId.trim().slice(0, 120) : undefined;
  const runId = typeof body.runId === "string" && body.runId.trim() ? body.runId.trim().slice(0, 80) : undefined;
  const language = body.language === "en" ? "en" : "zh";
  const rawRestore = typeof body.restoreHref === "string" ? body.restoreHref.trim() : "";
  const restoreHref = rawRestore.startsWith("/") ? rawRestore.slice(0, 500) : `/experiments/room/${space}`;
  const envObj = body.environment && typeof body.environment === "object" ? (body.environment as Record<string, unknown>) : {};
  const runtime = typeof envObj.runtime === "string" && envObj.runtime.trim()
    ? envObj.runtime.trim().slice(0, 120)
    : `${getLabSpace(space)?.name ?? space}工作台`;

  const snapshot = await saveExperimentSnapshot({
    title,
    source,
    space,
    task,
    topicId,
    runId,
    language,
    environment: {
      runtime,
      engineId: typeof envObj.engineId === "string" ? envObj.engineId.slice(0, 60) : undefined,
      engineVersion: typeof envObj.engineVersion === "number" ? envObj.engineVersion : undefined,
    },
    summary,
    fields: sanitizeFieldMap(body.fields),
    restoreHref,
  });

  return Response.json({
    snapshot,
    reportHref: `/experiments/snapshots/${snapshot.id}`,
    compareHref: `/experiments/compare?snapA=${snapshot.id}`,
  });
}
