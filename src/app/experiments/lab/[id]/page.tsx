import { redirect, notFound } from "next/navigation";
import { labDirectory, labHref } from "@/lib/experimentCatalog";
import {
  CourseTask,
  type CourseTaskSearch,
} from "../../room/[space]/CourseTask";

export const dynamic = "force-dynamic";
export default async function LegacyExperiment({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<CourseTaskSearch>;
}) {
  const { id } = await params;
  const query = await searchParams;
  if (labDirectory.some((lab) => lab.id === id)) {
    const next = new URLSearchParams();
    for (const key of [
      "topic",
      "runId",
      "sessionId",
      "research",
      "proposal",
    ] as const) {
      const value = query[key];
      if (typeof value === "string") next.set(key, value);
    }
    redirect(labHref(id) + (next.size ? "?" + next : ""));
  }
  if (query.runId !== undefined && typeof query.runId !== "string") notFound();
  return <CourseTask id={id} query={query} />;
}
