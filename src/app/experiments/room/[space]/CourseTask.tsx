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
      {!lab && !snapshot && (() => {
        const domainRooms: Record<string, { href: string; label: string }> = {
          algorithms: { href: "/experiments/room/structures", label: "前往算法与结构工作台" },
          systems: { href: "/experiments/room/systems", label: "前往资源调度工作台" },
          networks: { href: "/experiments/room/networks", label: "前往网络传输工作台" },
          databases: { href: "/experiments/room/database", label: "前往数据库工作台" },
          programming: { href: "/experiments/room/programming", label: "前往程序执行工作台" },
          ai: { href: "/experiments/room/learning", label: "前往模型训练工作台" },
        };
        const targetRoom = engine?.domain ? domainRooms[engine.domain] : undefined;
        return (
          <section className="lab-block" style={{ maxWidth: "42rem", padding: "1.4rem 1.6rem", borderRadius: "14px", border: "1px solid #ffffff1a", background: "#171717" }}>
            <h2 style={{ marginTop: 0 }}>此旧版实验已升级至新版工作台</h2>
            <p style={{ color: "#b9b9b9", marginBottom: "1.1rem" }}>历史运行记录仍完整保留，可直接前往对应新版交互工作台继续实验。</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.7rem", alignItems: "center" }}>
              {successors[id] ? (
                <Link href={labHref(successors[id])} style={{ display: "inline-flex", alignItems: "center", padding: "0.52rem 1.15rem", borderRadius: "9999px", background: "#ffffff", color: "#141414", fontWeight: 500, textDecoration: "none" }}>进入新版实验 →</Link>
              ) : targetRoom ? (
                <Link href={targetRoom.href} style={{ display: "inline-flex", alignItems: "center", padding: "0.52rem 1.15rem", borderRadius: "9999px", background: "#ffffff", color: "#141414", fontWeight: 500, textDecoration: "none" }}>{targetRoom.label} →</Link>
              ) : null}
              <Link href="/experiments/compare" style={{ display: "inline-flex", alignItems: "center", padding: "0.5rem 1.05rem", borderRadius: "9999px", border: "1px solid #ffffff30", color: "#e8e8e8", textDecoration: "none" }}>查看我的记录</Link>
              <Link href="/experiments" style={{ display: "inline-flex", alignItems: "center", padding: "0.5rem 1.05rem", borderRadius: "9999px", border: "1px solid #ffffff20", color: "#bdbdbd", textDecoration: "none" }}>返回实验中心</Link>
            </div>
          </section>
        );
      })()}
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
