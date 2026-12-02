import { redirect, notFound } from "next/navigation";
import {
  getExperimentRun,
  getRuntimeRun,
} from "@/lib/server/experimentRecords";
import { labDirectory, labHref } from "@/lib/experimentCatalog";
export default async function Replay({
  params,
  searchParams,
}: {
  params: Promise<{ runId: string }>;
  searchParams: Promise<{ view?: string; step?: string; roomBody?: string }>;
}) {
  const { runId } = await params;
  const run = await getExperimentRun(runId);
  const external = run ? null : await getRuntimeRun(runId);
  const id = run?.session.engineId ?? external?.experimentId;
  if (!id) notFound();
  const q = await searchParams;
  const topic = run?.topicId ?? external?.topicId;
  const query = new URLSearchParams({ runId });
  if (q.roomBody === "1") query.set("roomBody", "1");
  if (
    topic &&
    labDirectory.some(
      (lab) =>
        lab.id === id && lab.topics.some((entry) => entry.topic.id === topic),
    )
  )
    query.set("topic", topic);
  redirect(
    labHref(id) +
      "?" +
      query +
      (q.view === "analysis" || q.step === "diagnosis"
        ? "#run-diagnosis"
        : "#run-results"),
  );
}
