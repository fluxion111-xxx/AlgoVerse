"use client";

import { useState } from "react";
import type { RuntimeTrial } from "@/lib/runtimeTrial";
import styles from "./runtime.module.css";

export type RuntimeLabProps = { initial?: RuntimeTrial; onResult?: (trial: RuntimeTrial) => Promise<void> };

export function RuntimeEvidence({ trial, previous, onResult }: RuntimeLabProps & { trial: RuntimeTrial; previous?: RuntimeTrial }) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!onResult || saving || saved) return;
    setSaving(true);
    setError("");
    try {
      await onResult(trial);
      setSaved(true);
    } catch {
      setError("保存失败，可再试。");
    } finally {
      setSaving(false);
    }
  }
  return <section className={styles.evidence} aria-label="本轮结果">
    <h3>本轮证据</h3>
    <p>{Object.entries(trial.parameters).filter(([key])=>key!=="source").map(([key, val]) => key + " " + (typeof val === "boolean" ? val ? "开启" : "关闭" : val)).join(" · ")}</p>
    {trial.hypothesis && <p>我的猜想 · {trial.hypothesis}</p>}
    <div className={styles.scroll}><table><thead><tr><th>指标</th>{previous && <th>上一轮</th>}<th>本轮</th></tr></thead>
      <tbody>{Object.entries(trial.metrics).map(([key,val]) => <tr key={key}><th scope="row">{key}</th>{previous && <td>{previous.metrics[key]}</td>}<td>{val}</td></tr>)}</tbody></table></div>
    <h4>运行过程</h4>
    <div className={styles.scroll}><table><thead><tr>{trial.columns.map((c,i) => <th key={i}>{c}</th>)}</tr></thead><tbody>
      {trial.steps.map((row,i) => <tr key={i}>{row.map((c,j) => <td key={j}>{c}</td>)}</tr>)}
    </tbody></table></div>
    <div className={styles.footer}><small>{trial.runtimeVersion}</small>
      {onResult && <button type="button" onClick={save} disabled={saving || saved}>{saved ? "已保存" : saving ? "保存中" : "保存本轮"}</button>}
    </div>{error && <p role="alert">{error}</p>}
  </section>;
}
