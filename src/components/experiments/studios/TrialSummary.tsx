"use client";

import { useState } from "react";
import type { RuntimeTrial } from "@/lib/runtimeTrial";
import styles from "./execution.module.css";

function display(value: string | number | undefined) {
  return typeof value === "number" ? String(Number(value.toPrecision(7))) : value ?? "—";
}

export function TrialSummary({ trial, previous, onResult }: { trial: RuntimeTrial; previous?: RuntimeTrial;
  onResult?: (value: RuntimeTrial) => Promise<void> }) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!onResult || saving || saved) return;
    setSaving(true);
    try { await onResult(trial); setSaved(true); }
    catch { setError("保存失败，请重试。"); }
    finally { setSaving(false); }
  }
  return <section aria-label="运行指标" className={styles.summary}>
    <table><thead><tr><th>指标</th>{previous && <th>上轮</th>}<th>本轮</th></tr></thead>
      <tbody>{Object.entries(trial.metrics).map(([key,value]) => <tr key={key}><th scope="row">{key}</th>
        {previous && <td>{display(previous.metrics[key])}</td>}<td>{display(value)}</td></tr>)}</tbody></table>
    {onResult && <button type="button" disabled={saving || saved} onClick={save}>{saved ? "已保存" : saving ? "保存中…" : "保存本轮"}</button>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
