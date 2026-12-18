import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import { buildDeterministicReport } from "@/lib/experiments/reportBuilder";
import { getExperimentReport, getExperimentSnapshot } from "@/lib/server/experimentRecords";
import { ReportView } from "@/components/experiments/ReportView";

export const dynamic = "force-dynamic";
export const metadata = { title: "实验快照与报告｜智算万象" };

export default async function SnapshotReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ snapshotId: string }>;
  searchParams: Promise<{ report?: string; compareWith?: string }>;
}) {
  const { snapshotId } = await params;
  const query = await searchParams;
  if (query.report) {
    const existing = await getExperimentReport(query.report);
    if (existing) return <ReportView initial={existing} />;
  }
  const [primary, second] = await Promise.all([
    getExperimentSnapshot(snapshotId),
    query.compareWith ? getExperimentSnapshot(query.compareWith) : Promise.resolve(null),
  ]);
  if (!primary) notFound();
  const snapshots = second ? [primary, second] : [primary];
  const title = second ? `${primary.title} vs ${second.title} · 对照实验报告` : `${primary.title} · 实验报告`;
  const report = buildDeterministicReport(randomUUID(), title, snapshots);
  return <ReportView initial={report} />;
}
