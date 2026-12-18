import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentLocalUser, localIdentityEnabled } from "@/lib/auth/local";
import { labDirectory, labHref } from "@/lib/experimentCatalog";
import { getExperimentEngine } from "@/lib/experimentEngines";
import { getExperimentContext, type ExperimentSearch } from "@/lib/server/experimentContext";
import { getAgentTask, getExperimentSnapshot, getQuickStart, getRuntimeRun, getWorkbenchResume, getWorkbenchView } from "@/lib/server/experimentRecords";
import { visibleSnapshotFields } from "@/lib/experiments/snapshotTypes";
import { researchWorkspace } from "@/lib/server/researchWorkbench";
import { ResearchWorkbench } from "./ResearchWorkbench";
import "./research.css";

export const metadata = { title: "问阿洛 · 实验中心" };
type Search = ExperimentSearch & { agentId?: string; research?: string; mode?: string; guide?: string; engine?: string; step?: string; focus?: string; diagnose?: string; snapshot?: string };
export default async function AskPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  const restoredSnapshot = query.snapshot ? await getExperimentSnapshot(query.snapshot) : null;
  const analysis = query.step === "diagnosis" || query.focus === "analysis" || query.diagnose === "1";
  if (query.mode === "quick-start" && query.sessionId) {
    const saved = await getQuickStart(query.sessionId);
    if (!saved) notFound();
    if (saved.run) redirect("/experiments/runs/" + saved.run.id);
    if (saved.session) redirect(labHref(saved.session.engineId) + "?sessionId=" + saved.session.id);
  }
  if (query.mode === "resume" && !query.agentId && !query.runId && !query.sessionId) {
    const { item } = await getWorkbenchResume();
    if (item) redirect(item.href);
  }
  if (query.engine && !query.sessionId && !query.runId && !restoredSnapshot) {
    if (!labDirectory.some(lab => lab.id === query.engine)) notFound();
    redirect(labHref(query.engine));
  }
  const external = query.runId && await getRuntimeRun(query.runId);
  if (external) {
    if (query.sessionId || query.agentId) notFound();
    redirect("/experiments/runs/" + external.id + (analysis ? "?view=analysis" : ""));
  }
  const context = await getExperimentContext(query);
  const task = query.agentId ? await getAgentTask(query.agentId) : null;
  if (query.agentId && (!task || (context.run && !task.runs.some(run => run.id === context.run!.id)) ||
    (query.sessionId && query.sessionId !== task.id && ![...task.pending,...task.runs].some(call => call.sessionId === query.sessionId)))) notFound();
  if (context.run) redirect("/experiments/runs/" + context.run.id + (analysis ? "?view=analysis" : ""));
  if (task?.researchStudio) redirect("/experiments/create?" + new URLSearchParams({ research: task.id }));
  const plan = context.session;
  if (plan && !task && query.step !== "question" && query.focus !== "idea" && labDirectory.some(lab => lab.id === plan.engineId))
    redirect(labHref(plan.engineId) + "?sessionId=" + plan.id);
  const view = await getWorkbenchView(task?.id ?? context.workflow?.id);
  const owner = query.research && localIdentityEnabled() ? await currentLocalUser() : null;
  const research = owner ? await getAgentTask(query.research) : null;
  if (owner && !research?.researchStudio) notFound();
  const question = view?.draftQuestion || task?.experimentGoal || task?.goal || context.workflow?.question ||
    (restoredSnapshot ? `基于快照「${restoredSnapshot.title}」继续验证参数变化对实测指标的影响` : "") ||
    (query.guide === "1" || query.mode === "quick-start" ? "输入相同，冒泡和快排各比较几次？" : "");
  return <main className="lab-frame"><nav className="lab-crumb"><Link href="/experiments">← 实验目录</Link><Link href="/experiments/compare">我的记录 ↗</Link></nav>
    {restoredSnapshot && (
      <section className="lab-block" data-restored-snapshot={restoredSnapshot.id}>
        <h2>已恢复实验快照 · {restoredSnapshot.title}</h2>
        <p>{restoredSnapshot.summary || `运行环境：${restoredSnapshot.environment.runtime}`}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 12, fontSize: 13 }}>
          <Link href={`/experiments/snapshots/${restoredSnapshot.id}`}>查看完整实验报告 ↗</Link>
          <Link href={`/experiments/compare?snapA=${restoredSnapshot.id}`}>加入多快照对比 ↗</Link>
          {restoredSnapshot.environment.engineId && labDirectory.some(lab => lab.id === restoredSnapshot.environment.engineId) && (
            <Link href={labHref(restoredSnapshot.environment.engineId)}>打开对应实验台 ↗</Link>
          )}
        </div>
        {visibleSnapshotFields(restoredSnapshot.fields).length > 0 && (
          <details open>
            <summary>已恢复参数与实测指标（{visibleSnapshotFields(restoredSnapshot.fields).length} 项）</summary>
            <pre>{JSON.stringify(Object.fromEntries(visibleSnapshotFields(restoredSnapshot.fields)), null, 2)}</pre>
          </details>
        )}
      </section>
    )}
    <ResearchWorkbench initialQuestion={question} initialHypothesis={view?.hypothesis}
      initialResearch={research ? researchWorkspace(research) : undefined} initialResearchOwner={owner?.id} />
    {task && <section className="lab-block"><h2>已保存的研究</h2><p>{task.goal}</p>
      {task.plan.map((step,i) => <p key={i}>{step}</p>)}
      {task.dialogue?.turns.map((turn,i) => <details key={i}><summary>{turn.message}</summary><p>{turn.reply}</p></details>)}
      {task.decisions.map((decision,i) => <p key={i}>{decision.observation}</p>)}
      {task.pending.map(call => <details key={call.id}><summary>待验证 · {getExperimentEngine(call.tool)?.creator.title}</summary><pre>{JSON.stringify(call.config,null,2)}</pre>
        {labDirectory.some(lab => lab.id === call.tool) && <Link href={labHref(call.tool) + "?" + new URLSearchParams({ research:task.id, proposal:call.id })}>用这组参数运行 →</Link>}</details>)}
      {task.runs.map((run,i) => <Link className="lab-history-row" key={run.id} href={"/experiments/runs/"+run.id}>第 {i+1} 轮 · {getExperimentEngine(run.tool)?.creator.title} ↗</Link>)}
    </section>}
    {plan && <section className="lab-block"><h2>已存方案</h2><p>{plan.question}</p><details><summary>查看参数</summary><pre>{JSON.stringify(plan.config,null,2)}</pre></details></section>}
  </main>;
}
