import { notFound, redirect } from "next/navigation";
import { registeredEngines } from "@/lib/experimentEngines";
import { labHref } from "@/lib/experimentCatalog";
type Params = { course:string; experiment:string };
export default async function OldLab({params,searchParams}:{params:Promise<Params>;searchParams:Promise<Record<string,string|string[]>>}) {
  const {course,experiment} = await params;
  const engine = registeredEngines.find(e=>e.route === "/experiments/"+course+"/"+experiment);
  if (!engine) notFound();
  const query = new URLSearchParams();
  for (const [k,v] of Object.entries(await searchParams)) if (typeof v === "string" && ["runId","sessionId","topic"].includes(k)) query.set(k,v);
  redirect(labHref(engine.id)+(query.size?"?"+query:""));
}
