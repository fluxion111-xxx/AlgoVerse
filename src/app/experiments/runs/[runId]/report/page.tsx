import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import { experimentEvidence } from "@/lib/experiments/evidence";
import { buildDeterministicReport } from "@/lib/experiments/reportBuilder";
import type { ExperimentSnapshot } from "@/lib/experiments/snapshotTypes";
import { getExperimentRun, getRuntimeRun } from "@/lib/server/experimentRecords";
import { ReportView } from "@/components/experiments/ReportView";

export const dynamic = "force-dynamic";
export const metadata = { title: "实验运行报告｜智算万象" };

export default async function RunReportPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const run = await getExperimentRun(runId);
  const rt = run ? null : await getRuntimeRun(runId);
  if (!run && !rt) notFound();

  const snapshot: ExperimentSnapshot = run
    ? {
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
        summary: run.hypothesis ?? `已完成 ${run.session.engineId} 实测运行。`,
        fields: {
          ...Object.fromEntries(
            Object.entries(run.session.config as Record<string, unknown>).map(([k, v]) => [
              `参数·${k}`,
              typeof v === "string" ? v : JSON.stringify(v),
            ]),
          ),
          ...experimentEvidence(run.results),
        },
        restoreHref: `/experiments/runs/${run.id}`,
      }
    : {
        id: rt!.id,
        createdAt: rt!.completedAt,
        title: `${rt!.experimentId} 实验运行`,
        source: "room",
        space: rt!.experimentId,
        topicId: rt!.topicId,
        runId: rt!.id,
        environment: { runtime: `${rt!.experimentId} (${rt!.trial.runtimeVersion ?? "runtime"})` },
        summary: rt!.trial.hypothesis ?? "已完成实验室运行记录。",
        fields: {
          ...Object.fromEntries(Object.entries(rt!.trial.parameters ?? {}).map(([k, v]) => [`参数·${k}`, String(v)])),
          ...Object.fromEntries(Object.entries(rt!.trial.metrics ?? {}).map(([k, v]) => [`指标·${k}`, String(v)])),
        },
        restoreHref: `/experiments/runs/${rt!.id}`,
      };

  const report = buildDeterministicReport(randomUUID(), `${snapshot.title} · 实验报告`, [snapshot]);
  return <ReportView initial={report} />;
}
