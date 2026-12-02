"use client";
import { useTaskObservation } from "@/lib/experiments/taskObservation";

import { useEffect, useRef, useState } from "react";
import type { StudioProps } from "@/lib/labTasks/types";
import type { RuntimeTrial } from "@/lib/runtimeTrial";
import { TrialSummary } from "./TrialSummary";
import styles from "./execution.module.css";

export function CodeStudio({ task, initial, onSourceChange, onResult, onControlsChange }: StudioProps) {
  const [source, setSource] = useState(typeof initial?.parameters.source === "string" ? initial.parameters.source : task.starter);
  const [prediction, setPrediction] = useState(initial?.hypothesis ?? "");
  const [trial, setTrial] = useState(initial);
  const [previous, setPrevious] = useState<RuntimeTrial>();
  const [rows, setRows] = useState<string[][]>(initial?.steps ?? []);
  const [frame, setFrame] = useState(Math.max(0, rows.length - 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const worker = useRef<Worker | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const row = rows[frame];
  useTaskObservation({source,parameters:{prediction},status:busy?"running":trial?"completed":rows.length?"paused":"ready",error:error||undefined,trial,frame:row&&{index:frame+1,total:rows.length,row}});
  useEffect(()=>{onControlsChange?.({step:rows.length ? frame+1 : 0,hypothesis:prediction});},[onControlsChange,frame,rows.length,prediction]);
  function stop() {
    clearTimeout(timer.current);
    worker.current?.terminate();
    worker.current = null;
  }
  useEffect(() => () => stop(), []);
  function reset() {
    stop();
    if (trial) setPrevious(trial);
    setTrial(undefined); setRows([]); setFrame(0); setBusy(false); setError("");
  }
  function execute(action: "run" | "step") {
    if (busy) return;
    setError("");
    const fresh = !worker.current;
    if (fresh && trial) { setPrevious(trial); setTrial(undefined); }
    try {
      const runner = worker.current ?? new Worker("/lab-runtime/program-worker.js");
      worker.current = runner;
      setBusy(true);
      const fail = (message: string) => {
        if (worker.current !== runner) return;
        stop(); setBusy(false); setError(message);
      };
      runner.onerror = () => fail("解释器加载失败。");
      runner.onmessage = ({ data }) => {
        if (worker.current !== runner) return;
        clearTimeout(timer.current);
        if (data.error) { fail(data.error); return; }
        setRows(data.rows); setFrame(data.rows.length - 1); setBusy(false);
        if (data.trial) {
          setTrial({ ...data.trial, hypothesis: prediction.trim() });
          stop();
        }
      };
      timer.current = setTimeout(() => fail("运行超时，已停止。"), 5000);
      runner.postMessage(fresh ? { action, source } : { action });
    } catch { stop(); setBusy(false); setError("浏览器无法开启解释器。"); }
  }
  return <div className={styles.studio}>
    <div className={styles.split}>
      <label className={styles.editor}>程序 · JavaScript ES5
        <textarea aria-label="程序源码" className={styles.code} spellCheck={false} maxLength={2048}
          value={source} onChange={e => { reset(); setSource(e.target.value); onSourceChange?.(e.target.value); }} />
        <small>支持数值、循环和函数。</small>
      </label>
      <section className={styles.inspector} aria-label="单步变量观测">
        <h3>变量观察</h3>
        {row ? <><p>{row[0] === "结束" ? "执行完毕" : "下一行 · " + row[0]}　/　调用层 {row[1]}</p>
          <pre>{row[3]}</pre><output>{row[2]}</output></> : <p>点击单步，查看变量。</p>}
        {rows.length > 1 && <label>回看 {frame + 1} / {rows.length}<input aria-label="回看执行轨迹" type="range"
          min="0" max={rows.length - 1} value={frame} onChange={e => setFrame(Number(e.target.value))} /></label>}
      </section>
    </div>
    <label className={styles.hypothesis}>运行前的猜想
      <input value={prediction} maxLength={300} onChange={e => setPrediction(e.target.value)} placeholder="最后会得到多少？" /></label>
    <div className={styles.actions}>
      <button type="button" disabled={busy} onClick={() => execute("step")}>单步执行</button>
      <button type="button" disabled={busy} onClick={() => execute("run")}>{busy ? "执行中…" : "运行到结束"}</button>
      <button type="button" onClick={reset}>重新开始</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {trial && <TrialSummary key={JSON.stringify(trial)} trial={trial} previous={previous} onResult={onResult} />}
    <a className={styles.license} href="/lab-runtime/licenses/programming.txt">JS-Interpreter · 开源声明</a>
  </div>;
}
