import { notFound, redirect } from "next/navigation";
import { getKnowledgeTopic, getDefaultKnowledgeTopic } from "@/lib/knowledge";
import { courseTopicHref } from "@/lib/learningCatalog";
import { directoryHref } from "@/lib/experimentCatalog";
import { getExperimentRun } from "@/lib/server/experimentRecords";
import { getCourse } from "@/lib/courses";
export default async function OldCourse({params,searchParams}:{params:Promise<{course:string}>;searchParams:Promise<{view?:string;topic?:string;runId?:string}>}) {
  const course=getCourse((await params).course);
  if (!course) notFound();
  const {topic,view,runId}=await searchParams;
  const entry=topic ? getKnowledgeTopic(topic) : getDefaultKnowledgeTopic(course.slug);
  if (topic && entry?.domain.id !== course.slug) notFound();
  if (runId && (!entry || (await getExperimentRun(runId))?.topicId !== entry.topic.id)) notFound();
  if (entry && (view==="knowledge" || (topic && !view))) redirect(courseTopicHref(entry,runId));
  if (runId) redirect("/experiments/runs/"+encodeURIComponent(runId));
  redirect(directoryHref({subject:course.slug==="ai"?"artificial-intelligence":course.slug}));
}
