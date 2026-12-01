"use client";

import { useState } from "react";
import Link from "next/link";
import { evidenceLabels } from "@/lib/experiments/evidence";
import { checkRunHypothesis, experimentRunComparison, hypothesisMetrics, type ComparisonRun, type Direction } from "@/lib/experiments/runComparison";
import { agentWorkbenchLink, runAnalysisLink } from "@/lib/navigation";

const directions: Record<Direction, string> = { increase: "增加", decrease: "减少", same: "相同" };

function parameterText(value: unknown) {
  return typeof value === "string" ? value : JSON.stringify(value) ?? "—";
}

export function RunComparison({ rounds, current, engineRoute, sessionId, topicId }: {
  rounds: ComparisonRun[]; current: string; engineRoute: string; sessionId: string; topicId?: string;
}) {
  const [selected, setSelected] = useState(rounds.slice(-3).map(({ id }) => id).includes(current) ?
    rounds.slice(-3).map(({ id }) => id) : [current, ...rounds.filter(({ id }) => id !== current).slice(0, 2).map(({ id }) => id)]);
  const [baselineId, setBaseline] = useState("");
  const [metricId, setMetric] = useState("");
  const [direction, setDirection] = useState<Direction>();
  const entries = rounds.filter(({ id }) => selected.includes(id));
  const baseline = entries.find(({ id }) => id === baselineId) ?? entries[0];
  const alternatives = entries.filter(({ id }) => id !== baseline?.id);
  const metrics = baseline ? hypothesisMetrics(baseline) : [];
  const metric = metrics.find(({ key, series }) => `${key}:${series}` === metricId) ?? metrics[0];
  const comparison = baseline && experimentRunComparison([baseline, ...alternatives], baseline.tool, baseline.version, true);
  const next = topicId ? `${engineRoute}?${new URLSearchParams({ topic: topicId })}` : engineRoute;
  return <section className="workflow-note experiment-run-report" aria-labelledby="compare-rounds-title">
    <h2 id="compare-rounds-title">按基线对照</h2>
    {rounds.length < 2 ? <p>再跑一轮，就能对照。</p> : <fieldset>
      <legend>选至少两轮</legend>
      <div className="preset-actions">
        {rounds.map(({ id, round }) => <label className="catalog-direct" key={id}>
          <input type="checkbox" checked={selected.includes(id)} onChange={event =>
            setSelected(event.target.checked ? [...selected, id] : selected.filter(value => value !== id))} />
          第 {round} 轮{id === current ? " · 当前" : ""}
        </label>)}
      </div>
    </fieldset>}
    {comparison && alternatives.length > 0 && <>
      <div className="preset-actions">
        <label>基线 <select value={baseline.id} onChange={event => setBaseline(event.target.value)}>
          {entries.map(({ id, round }) => <option key={id} value={id}>第 {round} 轮</option>)}
        </select></label>
        {metric && <>
          <label>实测指标 <select value={`${metric.key}:${metric.series}`} onChange={event => setMetric(event.target.value)}>
            {metrics.map(item => <option key={`${item.key}:${item.series}`} value={`${item.key}:${item.series}`}>{item.label}</option>)}
          </select></label>
          <label>猜想 <select value={direction ?? ""} onChange={event => setDirection(
            Object.hasOwn(directions, event.target.value) ? event.target.value as Direction : undefined)}>
            <option value="">选预期变化</option>
            {Object.entries(directions).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select></label>
        </>}
      </div>
      <p>结果只适用于所选轮次。</p>
      <div className="experiment-report-table" role="region" aria-label="选中轮次数据" tabIndex={0}>
        <table><thead><tr><th scope="col">轮次</th>{comparison.sorting && <th scope="col">输入序列</th>}
          {comparison.keys.map(key => <th scope="col" key={key}>{evidenceLabels[key] ?? key}</th>)}
        </tr></thead><tbody>
          {comparison.rounds.map(item => <tr key={item.id}>
            <th scope="row"><Link href={runAnalysisLink(item.id)}>第 {item.round} 轮{item.id === baseline.id ? " · 基线" : ""}</Link></th>
            {comparison.sorting && <td>{item.input?.join("、")}</td>}
            {comparison.keys.map(key => <td key={key}>{item.metrics[key] ?? "—"}</td>)}
          </tr>)}
        </tbody></table>
      </div>
      {comparison.sorting && <p>计数顺序 · 冒泡 / 快排</p>}
      <ol className="experiment-report-changes">
        {alternatives.map((run, index) => {
          const prediction = metric && direction ? checkRunHypothesis(baseline, run, metric.key, metric.series, direction) : undefined;
          const change = comparison.changes[index];
          return <li key={run.id}><strong>第 {baseline.round} → {run.round} 轮</strong>
            <p>{change?.detail}</p>
            {change?.parameters.length > 0 && <details>
              <summary>查看参数变化</summary>
              <dl>{change.parameters.map(({ label, previous, value }) => <div key={label}>
                <dt>{label}</dt>
                <dd style={{ overflowWrap: "anywhere" }}>{parameterText(previous)} → {parameterText(value)}</dd>
              </div>)}</dl>
            </details>}
            {prediction ? <p><strong>{prediction.supports ? "本轮支持猜想" : "本轮未支持猜想"}</strong>
              。{prediction.before.value} → {prediction.after.value}{prediction.after.unit}</p> :
              prediction === null ? <p>该指标缺少可比数值。</p> : null}
          </li>;
        })}
      </ol>
    </>}
    <div className="preset-actions">
      <Link className="catalog-direct" href={next}>再跑一轮</Link>
      <Link className="catalog-direct" href={agentWorkbenchLink({ sessionId, runId: current, focus: "analysis" })}>带本轮证据去探究</Link>
    </div>
  </section>;
}
