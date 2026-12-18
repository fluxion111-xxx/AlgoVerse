import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { labDirectory, labHref } from "@/lib/experimentCatalog";
import { getExperimentEngine } from "@/lib/experimentEngines";
import { getExperimentContext, type ExperimentSearch } from "@/lib/server/experimentContext";
import { getLabHistory, getRuntimeRun, getWorkbenchHistory, listExperimentSnapshots } from "@/lib/server/experimentRecords";
import { CompareDiffPanel } from "@/components/experiments/CompareDiffPanel";

export const metadata = { title: "我的实验记录｜智算万象" };
function researchHref(href: string) {
  const query = new URL(href, "http://localhost").searchParams;
  const agentId = query.get("agentId");
  return agentId ? "/experiments/create?" + new URLSearchParams({ agentId }) : href;
}
const time = (value: string) => new Date(value).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
export default async function HistoryPage({searchParams}: {searchParams: Promise<ExperimentSearch & {engine?: string; page?: string; snapA?: string}>}) {
  const {engine: filter, runId, sessionId, page: requested, snapA} = await searchParams;
  const title = (id: string) => labDirectory.find(lab => lab.id === id)?.title ?? getExperimentEngine(id)?.creator.title;
  if (filter && !title(filter)) notFound();
  if (runId || sessionId) {
    const external = runId && await getRuntimeRun(runId);
    if (external) {
      if (sessionId || (filter && external.experimentId !== filter)) notFound();
      redirect("/experiments/runs/" + external.id);
    }
    const {run, session, workflow} = await getExperimentContext({runId,sessionId});
    if (filter && session && session.engineId !== filter) notFound();
    if (run) redirect("/experiments/runs/" + run.id);
    if (session) redirect(labHref(session.engineId) + "?sessionId=" + session.id);
    if (workflow) redirect("/experiments/create?sessionId=" + workflow.id);
  }
  const [all, projects, snapshots] = await Promise.all([getLabHistory(filter), getWorkbenchHistory(), listExperimentSnapshots(filter)]);
  const limit = 24;
  const pages = Math.max(1,Math.ceil(all.length / limit));
  const page = Math.max(1,Math.min(pages,Number.parseInt(requested ?? "1",10) || 1));
  const href = (n: number) => "/experiments/compare?" + new URLSearchParams({page:String(n), ...(filter && {engine:filter})});
  return <main className="lab-frame"><nav className="lab-crumb"><Link href="/experiments">← 实验目录</Link><Link href="/experiments/create">问阿洛 ↗</Link></nav>
    <header className="lab-intro"><p className="lab-overline">AlgoVerse / Journal</p><h1 className="lab-title">我的实验记录与对比</h1></header>
    <CompareDiffPanel snapshots={snapshots} initialA={snapA} />
    <section className="lab-block"><div className="lab-section-head"><h2>{filter ? title(filter) : "运行历史"}</h2><span>{all.length} 轮</span></div>
      {all.slice((page-1)*limit,page*limit).map(run => <div className="lab-history-row" key={run.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <Link href={"/experiments/runs/"+run.id} style={{ flex: 1 }}><span>{title(run.engineId) ?? run.engineId}</span></Link>
        <span style={{ display: "inline-flex", gap: 12, fontSize: 12 }}>
          <Link href={`/experiments/runs/${run.id}/report`} style={{ textDecoration: "underline", textUnderlineOffset: 4 }}>实验报告 ↗</Link>
          <small>{time(run.completedAt)}</small>
        </span>
      </div>)}
      {!all.length && <p className="lab-empty">还没有运行记录。<Link href="/experiments">去选个实验 →</Link></p>}
      {pages>1 && <nav className="lab-pages">{page>1&&<Link href={href(page-1)}>← 上一页</Link>}{page} / {pages}{page<pages&&<Link href={href(page+1)}>下一页 →</Link>}</nav>}
    </section>
    {!!projects.items.length && <section className="lab-block"><h2>已存研究与草稿</h2>{projects.items.map(item =>
      <Link className="lab-history-row" key={item.id} href={researchHref(item.href)}><span>{item.title || item.question}</span><small>{item.rounds} 轮 ↗</small></Link>)}</section>}
    {projects.partial && <p role="status">部分历史暂时无法读取。</p>}
  </main>;
}
