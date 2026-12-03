import "../../visualization.css";
import { randomBytes, randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import Link from "next/link";
import { labFrames } from "@/lib/experiments/labFrames";
import { getExperimentEngine } from "@/lib/experimentEngines";
import { labDirectory, labHref } from "@/lib/experimentCatalog";
import { successors } from "@/lib/labQuality";
import { courseTopicHref } from "@/lib/learningCatalog";
import { experimentReviewTopics } from "@/lib/knowledge";
import { runtimeLabs } from "@/lib/runtimeTrial";
import {
  getExperimentContext,
  type ExperimentSearch,
} from "@/lib/server/experimentContext";
import {
  getComparableExperimentRuns,
  getAgentTask,
  getDiagnosis,
  getRuntimeRun,
  getRuntimeRounds,
} from "@/lib/server/experimentRecords";
import { experimentEvidence, evidenceLabels } from "@/lib/experiments/evidence";
import { runKnowledgeExperiment, runLabExperiment } from "../../actions";
import { EngineStation } from "../../lab/[id]/EngineStation";
import { RuntimeStation } from "../../lab/[id]/RuntimeStation";
import { RunComparison } from "@/components/experiments/RunComparison";
import { LabAssistant } from "@/components/experiments/LabAssistant";

export type CourseTaskSearch = ExperimentSearch & {
  topic?: string;
  research?: string;
  proposal?: string;
};
export async function CourseTask({
  id,
  query: q,
}: {
  id: string;
  query: CourseTaskSearch;
}) {
  const lab = labDirectory.find((x) => x.id === id);
  const runtime = runtimeLabs.find((x) => x.id === id);
  const engine = getExperimentEngine(id);
  if (!lab && !engine && !runtime) notFound();
  const observed = runtime && q.runId ? await getRuntimeRun(q.runId) : null;
  if (runtime && (q.sessionId || (q.runId && observed?.experimentId !== id)))
    notFound();
  const proposal =
    q.research && q.proposal
      ? (await getAgentTask(q.research))?.pending.find(
          (call) => call.id === q.proposal,
        )
      : undefined;
  if (
    (q.research || q.proposal) &&
    (!proposal ||
      !lab ||
      q.runId ||
      q.sessionId ||
      proposal.tool !== id ||
      engine?.version !== proposal.version ||
      !engine.validate(proposal.config))
  )
    notFound();
  const context = runtime ? null : await getExperimentContext(q);
  if (context?.session && context.engine?.id !== id) notFound();
  const run = context?.run ?? null;
  const snapshot = run ?? observed;
  const topics =
    lab?.topics ?? (engine ? experimentReviewTopics(engine.id) : []);
  const origin = snapshot
    ? (snapshot.topicId ?? q.topic)
    : (q.topic ?? topics[0]?.topic.id);
  const entry = topics.find((e) => e.topic.id === origin);
  if (q.topic !== undefined && (!entry || q.topic !== origin)) notFound();
  const lead = entry ?? topics[0];
  const title = id === "network-transmission" && engine ? engine.creator.title : lab?.title ?? runtime?.title ?? engine!.creator.title;
  const [history, savedDiagnosis, externalRounds] = await Promise.all([
    run ? getComparableExperimentRuns(run, true) : [],
    snapshot ? getDiagnosis(snapshot.id) : null,
    observed ? getRuntimeRounds(observed) : [],
  ]);
  const rounds = history
    .filter((round) => round.tool === id && round.version === engine?.version)
    .map((round, index) => ({ ...round, round: round.round ?? index + 1 }));
  const baselines = run
    ? rounds
        .filter((round) => round.id !== run.id)
        .map((round) => ({ id: round.id, label: "第 " + round.round + " 轮" }))
    : externalRounds
        .filter((round) => round.id !== observed?.id)
        .map((round) => ({
          id: round.id,
          label: new Date(round.completedAt).toLocaleString("zh-CN", {
            timeZone: "Asia/Shanghai",
          }),
        }));
  const hypothesis = run?.hypothesis ?? observed?.trial.hypothesis;
  const metrics = run
    ? Object.entries(experimentEvidence(run.results))
    : observed
      ? Object.entries(observed.trial.metrics)
      : [];
  const assistant = {
    frames: snapshot ? labFrames(snapshot) : undefined,
    engineId: id,
    topicId: entry?.topic.id,
    runId: snapshot?.id,
    baselines,
    baselineRunId: run ? baselines.at(-1)?.id : baselines[0]?.id,
    hypothesis,
  };
  return (
    <section
      className="lab-frame lab-station course-task"
      id="knowledge-lab"
      data-course-task={id}
    >
      {!lab && (
        <nav className="lab-crumb">
          <Link href="/experiments/compare">我的记录 ↗</Link>
        </nav>
      )}
      <header className="lab-intro">
        <p className="lab-overline">{runtime?.runtime ?? "教学模拟"}</p>
        <h1 className="lab-title">{title}</h1>
        <div className="lab-return">
          {lead && (
            <Link
              href={courseTopicHref(lead, entry ? snapshot?.id : undefined)}
            >
              回到知识点 · {lead.topic.title} ↗
            </Link>
          )}
          {topics.length > 1 && (
            <details>
              <summary>相关知识点（{topics.length}）</summary>
              {topics.map((e) => (
                <Link href={courseTopicHref(e)} key={e.topic.id}>
                  {e.topic.title} ↗
                </Link>
              ))}
            </details>
          )}
        </div>
      </header>
      {!lab && !snapshot && (
        <section className="lab-block">
          <h2>此实验已归档</h2>
          <p>历史结果可在记录中回看。</p>
          {successors[id] && (
            <p>
              <Link href={labHref(successors[id])}>进入新版实验 →</Link>
            </p>
          )}
          <Link href="/experiments/compare">查看我的记录 →</Link>
        </section>
      )}
      {engine && (lab || run) && (
        <EngineStation
          key={run?.id ?? context?.session?.id ?? proposal?.id ?? id}
          engineId={engine.id}
          initial={
            context?.session?.config ??
            proposal?.config ??
            engine.preset(randomBytes(4).readUInt32BE(0))
          }
          sessionId={context?.session?.id}
          revision={context?.session?.revision ?? 0}
          run={run}
          runId={randomUUID()}
          archived={!lab}
          action={
            entry
              ? runKnowledgeExperiment.bind(null, entry.topic.id)
              : runLabExperiment
          }
        />
      )}
      {lab && runtime && (
        <RuntimeStation
          key={observed?.id ?? id}
          initial={observed?.trial}
          task={runtime}
          topic={entry?.topic.id}
          assistant={assistant}
        />
      )}
      {snapshot && (
        <section className="lab-block" id="run-results">
          <p className="lab-overline">
            {observed && !observed.verified ? "浏览器观测" : "引擎实测"}
          </p>
          <h2>本轮结果</h2>
          {hypothesis && <blockquote>我的猜想 · {hypothesis}</blockquote>}
          <dl className="lab-metrics">
            {metrics.map(([key, value]) => (
              <div key={key}>
                <dt>{evidenceLabels[key] ?? key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {run && "report" in run.results && (
            <p>{run.results.report.conclusion}</p>
          )}
          {observed && (
            <>
              <p>{observed.trial.runtimeVersion}</p>
              <details>
                <summary>保存的输入与轨迹</summary>
                <pre>{JSON.stringify(observed.trial.parameters, null, 2)}</pre>
                <div className="lab-table-scroll">
                  <table>
                    <thead>
                      <tr>
                        {observed.trial.columns.map((s, i) => (
                          <th key={i}>{s}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {observed.trial.steps.map((row, i) => (
                        <tr key={i}>
                          {row.map((v, j) => (
                            <td key={j}>{v}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
          {engine && run && (
            <RunComparison
              key={run.id}
              rounds={rounds}
              current={run.id}
              sessionId={run.session.id}
              engineRoute={labHref(id)}
              topicId={entry?.topic.id}
            />
          )}
          {observed && externalRounds.length > 1 && (
            <div className="lab-table-scroll">
              <h3>历次同版本观测</h3>
              <table>
                <thead>
                  <tr>
                    <th>运行时间</th>
                    {metrics.map(([k]) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {externalRounds.map((r) => (
                    <tr key={r.id}>
                      <th>
                        <Link href={"/experiments/runs/" + r.id}>
                          {new Date(r.completedAt).toLocaleString("zh-CN", {
                            timeZone: "Asia/Shanghai",
                          })}
                        </Link>
                      </th>
                      {metrics.map(([k]) => (
                        <td key={k}>{r.trial.metrics[k] ?? "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {snapshot && (!runtime || savedDiagnosis) && (
        <section
          className="lab-analysis"
          id={runtime ? undefined : "run-diagnosis"}
        >
          <h2>实验诊断</h2>
          {savedDiagnosis && (
            <details>
              <summary>已保存的诊断</summary>
              <p>{savedDiagnosis.conclusion}</p>
              <p>{savedDiagnosis.explanation}</p>
              <p>{savedDiagnosis.suggestion}</p>
            </details>
          )}
          {!runtime && (run || !lab) && <LabAssistant {...assistant} />}
        </section>
      )}
    </section>
  );
}
