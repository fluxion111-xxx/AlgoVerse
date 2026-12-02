"use client";
import { useTaskObservation } from "@/lib/experiments/taskObservation";

import { useEffect, useRef, useState } from "react";
import type { StudioProps } from "@/lib/labTasks/types";
import type { RuntimeTrial } from "@/lib/runtimeTrial";
import { RuntimeEvidence } from "../runtime/RuntimeEvidence";
import styles from "./editable.module.css";

const createIndex = "CREATE INDEX orders_bucket_idx ON orders(bucket);\n";

function startingSql({task, initial}:StudioProps) {
  const params = initial?.parameters;
  if (typeof params?.source === "string") return params.source;
  if (task.id === "postgres-query-plan" && typeof params?.["查询上界"] === "number") {
    return (params["建立索引"] ? createIndex : "") +
      "EXPLAIN ANALYZE\nSELECT id FROM orders\nWHERE bucket BETWEEN 1 AND " + params["查询上界"] + ";";
  }
  return task.starter;
}

export function SqlStudio(props: StudioProps) {
  const {task,initial,onResult,onSourceChange,onControlsChange} = props;
  const [sql,setSql] = useState(()=>startingSql(props));
  const [rows,setRows] = useState(Number(initial?.parameters["样本行数"] ?? 12000));
  const [hypothesis,setHypothesis] = useState(initial?.hypothesis ?? "");
  const [results,setResults] = useState<RuntimeTrial[]>([]);
  const [round,setRound] = useState(0);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const worker = useRef<Worker|null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  function stop() {
    worker.current?.terminate();
    worker.current = null;
    clearTimeout(timer.current);
  }
  useEffect(()=>stop,[]);
  useEffect(()=>{onSourceChange?.(sql);},[onSourceChange,sql]);
  useEffect(()=>{onControlsChange?.({rows,hypothesis});},[onControlsChange,rows,hypothesis]);
  function edit(value:string) { setSql(value); }
  function run() {
    if (worker.current) return;
    setMessage("");
    const fail = (reason:string) => { stop(); setBusy(false); setMessage(reason); };
    try {
      const current = new Worker("/lab-runtime/sql-studio-worker.mjs",{type:"module"});
      worker.current=current;
      setBusy(true);
      current.onerror=()=>fail("引擎中断，可再试。");
      current.onmessage=({data})=>{
        if (current!==worker.current) return;
        if (!data.trial) { fail(data.error || "查询失败。"); return; }
        const trial:RuntimeTrial = {...data.trial,hypothesis:hypothesis.trim()};
        setResults(old=>[...old.slice(-1),trial]); setRound(n=>n+1);
        stop(); setBusy(false);
      };
      current.postMessage({source:sql,rows});
      timer.current=setTimeout(()=>fail("已超时，请缩短查询。"),45000);
    } catch { fail("引擎未能启动。"); }
  }
  const trial = results.at(-1);
  useTaskObservation({source:sql,parameters:{rows,hypothesis},status:busy?"running":message?"error":trial?"completed":"ready",error:message||undefined,trial});
  return <section className={styles.studio} aria-label="SQL 工作台">
    <form onSubmit={e=>{e.preventDefault();run();}}>
      <fieldset disabled={busy} className={styles.form}>
        <legend>查询编辑器</legend>
        <div className={styles.queryGrid}>
          <textarea aria-label="SQL 编辑器" className={styles.code} spellCheck={false} maxLength={2048} rows={9} value={sql} required onChange={e=>edit(e.target.value)}/>
          <aside className={styles.schema}><h3>课内数据表</h3><b>orders</b><code>id, customer_id, bucket,<br/>amount, discount, status</code>
            <b>customers</b><code>id, region</code><small>128 位客户。8 位未下单。<br/>每 5 单有一笔空折扣。</small></aside>
        </div>
        <div className={styles.row}>
          <label>订单数 <input aria-label="订单数" type="number" min={1000} max={50000} step={1} value={rows||""} onChange={e=>setRows(Number(e.target.value))} required/></label>
          <button type="button" disabled={sql.length+createIndex.length>2048 || /^\s*CREATE\s+INDEX/i.test(sql)} onClick={()=>edit(createIndex+sql)}>加上桶索引</button>
          <button type="button" onClick={()=>edit(task.starter)}>还原语句</button>
        </div>
        <details className={styles.help}><summary>可用语法</summary><p>支持单层 SELECT。</p><p>可分组、排序、建索引。</p>
          <p>用客户编号连接两表。</p><code>customers c JOIN orders o ON c.id = o.customer_id</code>
          <p>表别名用 c 和 o。</p><p>常用列别名为 n、total、mean。</p><p>最多展示 80 行。</p>
        </details>
        <label className={styles.guess}>我的猜想<input maxLength={300} value={hypothesis} onChange={e=>setHypothesis(e.target.value)} placeholder="这次会查到几行？"/></label>
      </fieldset>
      <div className={styles.actions}><button disabled={busy} type="submit">{busy?"运行中…":"运行查询"}</button>
        {busy && <button type="button" onClick={()=>{stop();setBusy(false);setMessage("已取消。");}}>取消</button>}
        <a href="/lab-runtime/licenses/pglite.txt">开源许可</a></div>
    </form>
    {message && <p role="alert">{message}</p>}
    {trial && <RuntimeEvidence key={round} trial={trial} previous={results.length>1?results[0]:initial}
      onResult={!busy && trial.parameters.source===sql && trial.parameters["样本行数"]===rows ? onResult : undefined}/>}
  </section>;
}
