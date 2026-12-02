"use client";
import { useTaskObservation } from "@/lib/experiments/taskObservation";
import { useState } from "react";
import type { StudioProps } from "@/lib/labTasks/types";
import type { runGit } from "@/lib/studios/git";
import { TrialNotebook } from "./TrialNotebook";
export function GitStudio({ task, initial, onResult, onSourceChange }: StudioProps) {
  const [ops, setOps] = useState<string[][]>(() =>
    JSON.parse(String(initial?.parameters.source ?? task.starter)),
  );
  const [result, setResult] = useState<Awaited<ReturnType<typeof runGit>>>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [file, setFile] = useState("新的笔记"),
    [message, setMessage] = useState("修改笔记"),
    [branch, setBranch] = useState("topic");
  async function apply(next: string[][]) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/experiments/git", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ source: JSON.stringify(next) }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      setOps(next);
      setResult(data);
      onSourceChange?.(JSON.stringify(next));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const append = (...op: string[]) => apply([...ops, op]);
  const head = result?.trial.steps.at(-1);
  useTaskObservation({parameters:{file,message,branch},status:busy?"running":error?"error":result?"completed":"ready",error:error||undefined,trial:result?.trial});
  return (
    <section className="studio">
      <fieldset disabled={busy}>
        <div className="studio-tools">
          <button onClick={() => apply(ops)}>重放当前操作</button>
          <button onClick={() => apply([])}>新建空白实验</button>
          {result && (
            <button disabled={!ops.length} onClick={() => apply(ops.slice(0, -1))}>
              撤销一步
            </button>
          )}
        </div>
        {result && (
          <>
            <div className="studio-split">
              <div>
                <label className="studio-label">
                  notes.txt
                  <textarea rows={3} maxLength={160} value={file} onChange={(e) => setFile(e.target.value)} />
                </label>
                <div className="studio-tools">
                  <button onClick={() => append("write", file)}>写入工作树</button>
                  <button onClick={() => append("add")}>暂存文件</button>
                </div>
                <label className="studio-label">
                  提交说明
                  <input value={message} maxLength={160} onChange={(e) => setMessage(e.target.value)} />
                </label>
                <button onClick={() => append("commit", message)}>提交暂存区</button>
              </div>
              <div>
                <h3>当前文件</h3>
                <dl className="git-files">
                  {["工作树", "暂存区", "HEAD"].map((s, i) => (
                    <div key={s}>
                      <dt>{s}</dt>
                      <dd>{head?.[2 + i]}</dd>
                    </div>
                  ))}
                </dl>
                <label className="studio-label">
                  分支名
                  <input value={branch} maxLength={24} onChange={(e) => setBranch(e.target.value)} />
                </label>
                <div className="studio-tools">
                  <button onClick={() => append("branch", branch)}>创建分支</button>
                  <button onClick={() => append("checkout", branch)}>切换分支</button>
                  <button onClick={() => append("merge", branch)}>快进合并</button>
                </div>
              </div>
            </div>
            <h3>分支与提交</h3>
            <p>{result.branches.map((b) => b.name + " → " + b.oid).join("　")}</p>
            <ol className="event-list">
              {result.log.map((l) => (
                <li key={l.oid}>
                  <code>{l.oid}</code> {l.message} <small>{l.parent.join(", ")}</small>
                </li>
              ))}
            </ol>
          </>
        )}
      </fieldset>
      {busy && <p role="status">正在执行 Git 操作…</p>}
      {error && <p role="alert">{error}</p>}
      <TrialNotebook initial={initial} trial={result?.trial} onResult={onResult} />
    </section>
  );
}
