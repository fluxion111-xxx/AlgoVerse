"use client";
import { useTaskObservation } from "@/lib/experiments/taskObservation";

import { useState,useEffect } from "react";
import type { StudioProps } from "@/lib/labTasks/types";
import { parseTrainingSource, type TrainingInput } from "@/lib/labTasks/studioInputs";
import { trainRegression } from "@/lib/labTasks/trainRegression";
import type { RuntimeTrial } from "@/lib/runtimeTrial";
import { TrialSummary } from "./TrialSummary";
import styles from "./execution.module.css";

const num = (v: number) => String(Number(v.toPrecision(4)));
function plotAxis(values: number[], start: number, end: number) {
  const min = Math.min(...values), max = Math.max(...values);
  const pad = (max - min || 1) * 0.09;
  return (value: number) => start + (value - min + pad) / (max - min + pad * 2) * (end - start);
}

export function TrainingPlot({ trial, curve, en, selected }: { trial: RuntimeTrial; curve: boolean; en?: boolean; selected?: number }) {
  let input: TrainingInput;
  try { input = parseTrainingSource(String(trial.parameters.source)); } catch { return null; }
  const rounds = trial.steps.map(row => row.map(Number));
  const { samples, trainCount, predictAt } = input;
  const slope = Number(trial.metrics["斜率"]), intercept = Number(trial.metrics["截距"]);
  const predict = (x: number) => slope * x + intercept;
  const xs = curve ? rounds.map(row => row[0]) : [...samples.map(([x]) => x), predictAt];
  if (!xs.length) return null;
  const lo = Math.min(...xs), hi = Math.max(...xs);
  const ys = curve ? [0,...rounds.flatMap(row => [row[3],row[4]])] : [...samples.map(([,y]) => y),predict(lo),predict(hi)];
  if (![...xs,...ys].every(Number.isFinite)) return null;
  const x = plotAxis(xs, 55, 460), y = plotAxis(ys, 211, 16);
  return <figure className={styles.plot}>
    <figcaption>{curve ? en ? "Sample count and mean squared error" : "样本数与均方误差" : en ? "Samples and fitted line" : "样本与拟合直线"}</figcaption>
    <svg viewBox="0 0 490 250" role="img" aria-label={curve ? en ? "Training and holdout error" : "训练误差与固定留出误差" : en ? "Samples, fitted line and prediction" : "样本、拟合直线与预测点"}>
      {[25,81,137,193].map(v => <line key={v} x1="44" x2="472" y1={v} y2={v} stroke="currentColor" opacity=".15" strokeDasharray="2 5" />)}
      <path d="M44 12 V216 H474" fill="none" stroke="currentColor" opacity=".6" />
      <g fill="currentColor" fontSize="11"><text x="41" y="22" textAnchor="end">{num(Math.max(...ys))}</text>
        <text x="41" y="209" textAnchor="end">{num(Math.min(...ys))}</text>
        <text x={x(lo)} y="235">{num(lo)}</text>{lo !== hi && <text x={x(hi)} y="235">{num(hi)}</text>}</g>
      {curve ? [3,4].map((index,i) => <g key={index} stroke="currentColor">
        <polyline points={rounds.map(row => x(row[0])+","+y(row[index])).join(" ")} fill="none" strokeWidth="1.8" strokeDasharray={i ? "5 4" : undefined} />
        {rounds.map(row => <circle key={row[0]} cx={x(row[0])} cy={y(row[index])} r={i ? 3.2 : 2.2} fill={i ? "#202020" : "currentColor"} />)}</g>)
        : <><line x1={x(lo)} x2={x(hi)} y1={y(predict(lo))} y2={y(predict(hi))} stroke="currentColor" strokeWidth="1.8" />
          {samples.map(([px,py],i) => <g key={i}>
            {selected === i && <line x1={x(px)} x2={x(px)} y1={y(py)} y2={y(predict(px))} stroke="#d0ad87" strokeDasharray="3 2" />}
            <circle cx={x(px)} cy={y(py)} r={selected === i ? 6 : 4.2} fill={i < trainCount ? "currentColor" : "var(--training-heldout-fill, #f7f6f0)"}
              stroke={selected === i ? "#d0ad87" : "currentColor"} strokeWidth={selected === i ? 2 : 1}><title>{`${i + 1} · (${px}, ${py})`}</title></circle>
          </g>)}
          <path d={`M${x(predictAt)-5} ${y(predict(predictAt))-5}l10 10m-10 0l10 -10`} stroke="currentColor" strokeWidth="2" /></>}
    </svg>
    <small>{curve ? en ? "Solid: training. Dashed: holdout." : "实线为训练，虚线为留出。"
      : en ? "Solid dots: training. Hollow: holdout. Cross: prediction." : "实点训练，空心点留出。叉号是预测。"}</small>
  </figure>;
}

export function TrainingStudio({ task, initial, onSourceChange, onResult, onControlsChange }: StudioProps) {
  const [source, setSource] = useState(typeof initial?.parameters.source === "string" ? initial.parameters.source : task.starter);
  const [prediction, setPrediction] = useState(initial?.hypothesis ?? "");
  useEffect(()=>{onControlsChange?.({hypothesis:prediction});},[onControlsChange,prediction]);
  const [curve, setCurve] = useState(task.id === "train-holdout");
  const [trial, setTrial] = useState(initial);
  const [previous, setPrevious] = useState<RuntimeTrial>();
  const [error, setError] = useState("");
  useTaskObservation({source,parameters:{prediction,curve},status:error?"error":trial?"completed":"ready",error:error||undefined,trial});
  let input: TrainingInput | undefined;
  try { input = parseTrainingSource(source); } catch { /* Keep partial edits in the source field. */ }
  function edit(text: string) {
    if (trial) setPrevious(trial);
    setTrial(undefined); setError(""); setSource(text); onSourceChange?.(text);
  }
  function run() {
    try {
      const next = trainRegression(source);
      if (trial) setPrevious(trial);
      setError(""); setTrial({ ...next, hypothesis: prediction.trim() });
    } catch (e) { setError(e instanceof Error ? e.message : "训练失败。"); }
  }
  return <div className={styles.studio}>
    <div className={styles.split}><div>
      <label className={styles.editor}>样本与配置 · JSON
        <textarea className={styles.data} aria-label="训练数据" spellCheck={false} maxLength={2048}
          value={source} onChange={e => edit(e.target.value)} /></label>
      <small>每行样本是一组 [x, y]。</small>
      {input && <div className={styles.sliders}>
        <label>训练样本 · {input.trainCount}<input aria-label="训练样本数" type="range" min="2"
          max={input.samples.length - 1} value={input.trainCount} onChange={e => edit(JSON.stringify({ ...input, trainCount: Number(e.target.value) }))} /></label>
        <label>预测位置<input type="number" value={input.predictAt} step="any" min="-10000" max="10000"
          onChange={e => { if (Number.isFinite(e.target.valueAsNumber)) edit(JSON.stringify({ ...input, predictAt: e.target.valueAsNumber })); }} /></label>
      </div>}
    </div><section className={styles.inspector} aria-label="训练可视化">
      <div className={styles.tabs}><button type="button" aria-pressed={!curve} onClick={() => setCurve(false)}>拟合图</button>
        <button type="button" aria-pressed={curve} onClick={() => setCurve(true)}>学习曲线</button></div>
      {trial ? <TrainingPlot trial={trial} curve={curve} /> : <p>训练后查看本轮曲线。</p>}
    </section></div>
    <label className={styles.hypothesis}>训练前的猜想
      <input value={prediction} maxLength={300} placeholder="预测点会落在哪？" onChange={e => setPrediction(e.target.value)} /></label>
    <div className={styles.actions}><button type="button" onClick={run}>训练并预测</button></div>
    {error && <p role="alert">{error}</p>}
    {trial && <TrialSummary key={JSON.stringify(trial)} trial={trial} previous={previous} onResult={onResult} />}
    <a className={styles.license} href="/lab-runtime/licenses/training.txt">ml.js · 开源声明</a>
  </div>;
}
