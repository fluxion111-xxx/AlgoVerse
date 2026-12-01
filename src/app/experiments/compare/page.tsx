import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LabWorkspace } from "@/components/experiments/LabWorkspace";
import { RunComparison } from "@/components/experiments/RunComparison";
import { getExperimentEngine } from "@/lib/experimentEngines";
import { experimentEvidence } from "@/lib/experiments/evidence";
import { type ComparisonRun } from "@/lib/experiments/runComparison";
import { experimentCompareLink, withExperimentTask, workflowRoute } from "@/lib/navigation";
import { getExperimentContext, type ExperimentSearch } from "@/lib/server/experimentContext";
import { getComparableExperimentRuns, getExperimentRun, getRecentExperimentRuns } from "@/lib/server/experimentRecords";

export default async function ComparePage({ searchParams }: { searchParams: Promise<ExperimentSearch & { engine?: string }> }) {
  const { engine: id, runId, sessionId } = await searchParams;
  const selected = id ? getExperimentEngine(id) : undefined;
  if (id !== undefined && !selected) notFound();
  if (sessionId !== undefined && runId === undefined) {
    const { task, engine, workflow } = await getExperimentContext({ sessionId });
    if (selected && engine && selected.id !== engine.id) notFound();
    if (engine && !workflow?.isAI) redirect(withExperimentTask(engine.route, task));
    redirect(workflowRoute("run", task));
  }
  const run = runId === undefined ? null : await getExperimentRun(runId);
  if (runId !== undefined && (!run || (id && run.session.engineId !== id) ||
    (sessionId !== undefined && sessionId !== run.session.id))) notFound();
  const engine = run ? getExperimentEngine(run.session.engineId, run.session.engineVersion) : selected;
  if (run && !engine) notFound();
  const [recent, comparable] = await Promise.all([getRecentExperimentRuns(), run ? getComparableExperimentRuns(run, true) : []]);
  const candidates = comparable.filter(item => item.tool === engine?.id && item.version === engine.version);
  const position = candidates.findIndex(item => item.id === runId);
  const start = Math.max(0, Math.min(position, candidates.length - 12));
  const records = await Promise.all(candidates.slice(start, start + 12).map(async item => {
    const saved = item.id === run?.id ? run : await getExperimentRun(item.id);
    if (!saved || saved.session.engineId !== item.tool || saved.session.engineVersion !== item.version) return null;
    return { ...item, config: saved.session.config, metrics: experimentEvidence(saved.results) };
  }));
  const rounds = records.filter((item): item is ComparisonRun => item !== null);
  const history = recent.filter(item => !engine || item.engineId === engine.id);
  return <LabWorkspace className="catalog-page creator-studio">
    <div className="creator-spread">
      <header className="workflow-title"><h1>运行对比</h1>{engine && <p>{engine.creator.title}</p>}</header>
      {run && engine && <RunComparison key={run.id} rounds={rounds} current={run.id} engineRoute={engine.route}
        sessionId={run.session.id} topicId={run.topicId} />}
      <section className="workflow-note experiment-run-report">
        <h2>选择一轮实测</h2>
        {history.length ? <ul>{history.map(item => <li key={item.id}>
          <Link href={experimentCompareLink(item.id)} aria-current={item.id === runId ? "page" : undefined}>
            {getExperimentEngine(item.engineId)?.creator.title} · <time dateTime={item.completedAt}>{item.completedAt.slice(0, 16).replace("T", " ")} UTC</time>
          </Link></li>)}</ul> : <p>还没有运行记录。</p>}
        <div className="preset-actions">
          {engine && <Link className="catalog-direct" href={engine.route}>去运行实验</Link>}
          {engine ? <Link className="catalog-direct" href="/experiments/compare">查看所有实验记录</Link>
            : <Link className="catalog-direct" href="/experiments#courses">浏览实验</Link>}
        </div>
      </section>
    </div>
  </LabWorkspace>;
}
