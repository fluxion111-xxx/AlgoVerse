import { redirect,notFound } from "next/navigation";
import { getExperimentRun,getRuntimeRun } from "@/lib/server/experimentRecords";
import { labHref } from "@/lib/experimentCatalog";
export default async function Replay({params,searchParams}:{params:Promise<{runId:string}>; searchParams:Promise<{view?:string;step?:string}>}) {
  const {runId}=await params;
  const run=await getExperimentRun(runId);
  const id=run?.session.engineId??(await getRuntimeRun(runId))?.experimentId;
  if (!id) notFound();
  const q=await searchParams;
  redirect(labHref(id)+"?"+new URLSearchParams({runId})+(q.view==="analysis"||q.step==="diagnosis"?"#run-diagnosis":"#run-results"));
}
