import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { experimentEvidence } from "@/lib/experiments/evidence";
import { buildDeterministicReport, renderReportMarkdown } from "@/lib/experiments/reportBuilder";
import type { ExperimentReport, ExperimentSnapshot } from "@/lib/experiments/snapshotTypes";
import { getExperimentRun, getExperimentSnapshot, getRuntimeRun, saveExperimentReport } from "@/lib/server/experimentRecords";
import { requestLibreChatTaskJson } from "@/lib/server/libreChatAI";
import { currentLocalUser } from "@/lib/auth/local";

export const dynamic = "force-dynamic";

async function loadSnapshotFromRunId(runId: string): Promise<ExperimentSnapshot | null> {
  const run = await getExperimentRun(runId);
  if (run) {
    const metrics = experimentEvidence(run.results);
    const configFields: Record<string, string> = {};
    for (const [k, v] of Object.entries(run.session.config as Record<string, unknown>)) {
      configFields[`参数·${k}`] = typeof v === "string" ? v : JSON.stringify(v);
    }
    return {
      id: run.id,
      createdAt: run.completedAt,
      title: run.session.question || `${run.session.engineId} 实验运行`,
      source: "research",
      space: run.session.engineId,
      topicId: run.topicId,
      runId: run.id,
      environment: {
        runtime: `服务端计算引擎 (${run.session.engineId} v${run.session.engineVersion})`,
        engineId: run.session.engineId,
        engineVersion: run.session.engineVersion,
      },
      summary: run.hypothesis ?? `已完成 ${run.session.engineId} 实测计算。`,
      fields: { ...configFields, ...metrics },
      restoreHref: `/experiments/runs/${run.id}`,
    };
  }
  const rt = await getRuntimeRun(runId);
  if (rt) {
    const fields: Record<string, string> = {};
    for (const [k, v] of Object.entries(rt.trial.parameters ?? {})) fields[`参数·${k}`] = String(v);
    for (const [k, v] of Object.entries(rt.trial.metrics ?? {})) fields[`指标·${k}`] = String(v);
    return {
      id: rt.id,
      createdAt: rt.completedAt,
      title: `${rt.experimentId} 实验运行`,
      source: "room",
      space: rt.experimentId,
      topicId: rt.topicId,
      runId: rt.id,
      environment: { runtime: `${rt.experimentId} (${rt.trial.runtimeVersion ?? "runtime"})` },
      summary: rt.trial.hypothesis ?? "已完成实验室运行记录。",
      fields,
      restoreHref: `/experiments/runs/${rt.id}`,
    };
  }
  return null;
}

export async function POST(request: NextRequest) {
  let body: { snapshotIds?: string[]; runIds?: string[]; title?: string; useAI?: boolean };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "无效请求" }, { status: 400 });
  }

  const snapshots: ExperimentSnapshot[] = [];
  for (const id of (body.snapshotIds ?? []).slice(0, 4)) {
    const snap = await getExperimentSnapshot(id);
    if (snap) snapshots.push(snap);
  }
  for (const id of (body.runIds ?? []).slice(0, 4)) {
    const snap = await loadSnapshotFromRunId(id);
    if (snap) snapshots.push(snap);
  }

  if (snapshots.length === 0) {
    return Response.json({ error: "未找到可用的实验快照或运行记录" }, { status: 404 });
  }

  const reportId = randomUUID();
  const title = (typeof body.title === "string" && body.title.trim())
    ? body.title.trim().slice(0, 120)
    : snapshots.length >= 2
      ? `${snapshots[0].title} · 对照实验报告`
      : `${snapshots[0].title} · 实验报告`;

  let report: ExperimentReport = buildDeterministicReport(reportId, title, snapshots);

  if (body.useAI !== false) {
    try {
      const user = await currentLocalUser().catch(() => null);
      if (user) {
        const evidence = snapshots.map((s) => ({
          title: s.title,
          space: s.space,
          runtime: s.environment.runtime,
          summary: s.summary,
          fields: s.fields,
        }));
        const ai = await requestLibreChatTaskJson<{
          purpose?: string;
          analysis?: string;
          conclusion?: string;
          followUpQuestions?: string[];
        }>({
          task: snapshots.length >= 2 ? "experiment_comparison" : "experiment_diagnosis",
          instructions:
            "你是智算万象 AlgoVerse 的严谨计算机实验报告助手。只允许依据提供的真实实验快照参数和实测指标撰写分析，严禁编造任何未给出的数字或结论。返回严格 JSON：{\"purpose\":\"...\",\"analysis\":\"...\",\"conclusion\":\"...\",\"followUpQuestions\":[\"...\",\"...\"]}。",
          input: evidence,
          maxTokens: 900,
          signal: request.signal,
          validate: (val) => {
            if (!val || typeof val !== "object" || Array.isArray(val)) return null;
            const o = val as Record<string, unknown>;
            if (typeof o.analysis !== "string" && typeof o.conclusion !== "string") return null;
            return {
              purpose: typeof o.purpose === "string" ? o.purpose : undefined,
              analysis: typeof o.analysis === "string" ? o.analysis : undefined,
              conclusion: typeof o.conclusion === "string" ? o.conclusion : undefined,
              followUpQuestions: Array.isArray(o.followUpQuestions)
                ? o.followUpQuestions.filter((q): q is string => typeof q === "string" && q.trim().length > 0).slice(0, 4)
                : undefined,
            };
          },
        });
        if (ai?.result) {
          const merged: Omit<ExperimentReport, "markdown"> = {
            ...report,
            mode: "ai",
            model: ai.model.label || ai.model.model,
            purpose: ai.result.purpose?.trim() || report.purpose,
            analysis: ai.result.analysis?.trim() || report.analysis,
            conclusion: ai.result.conclusion?.trim() || report.conclusion,
            followUpQuestions: ai.result.followUpQuestions?.length ? ai.result.followUpQuestions : report.followUpQuestions,
          };
          report = { ...merged, markdown: renderReportMarkdown(merged) };
        }
      }
    } catch {
      // Gracefully keep deterministic report when AI credentials or model are unavailable.
    }
  }

  await saveExperimentReport(report);
  return Response.json({ report, href: `/experiments/snapshots/${snapshots[0].id}?report=${report.id}` });
}
