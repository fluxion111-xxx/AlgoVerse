"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { runGit } from "@/lib/studios/git";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import {gitInvestigations} from "@/lib/experiments/finalGit";
import {capstoneGitInvestigations} from "@/lib/experiments/capstoneGit";
import "./git-index.css";

type Snapshot = Awaited<ReturnType<typeof runGit>>;
const starter = [["write", "版本一"], ["add"], ["write", "版本二"]];
const empty:string[][]=[];
const copy = {
  zh: { title:"Git 文件的三个状态", engine:"真实执行 · 内存中的独立 Git 仓库", lead:"先提交，再看 HEAD 保存了哪个版本。", file:"工作树", index:"暂存区", head:"最新提交",
    write:"写入文件", stage:"暂存", commit:"提交", message:"提交说明", log:"提交历史", step:"查看操作后的状态", current:"回到当前操作", rewind:"撤销一步", reset:"重开示例",
    error:"Git 操作失败。", running:"正在计算 Git 对象…", draft:"编辑 notes.txt", actor:"当前分支", apply:"编辑与提交", ready:"运行示例", historical:"历史状态，继续编辑请回到最新操作。" },
  en: { title:"Three Git states", engine:"Live execution · Isolated in-memory Git repository", lead:"Commit once and see which version HEAD keeps.", file:"Working tree", index:"Staging area", head:"Latest commit",
    write:"Write file", stage:"Stage", commit:"Commit", message:"Commit message", log:"Commit history", step:"State after operation", current:"Return to latest", rewind:"Undo last operation", reset:"Reset sample",
    error:"Git operation failed.", running:"Computing Git objects…", draft:"Edit notes.txt", actor:"Current branch", apply:"Edit and commit", ready:"Run example", historical:"Return to the latest operation to keep editing." },
};

export function GitIndexWorkbench({ language, observation, lesson }: {
  lesson?: string; language: RoomLanguage; observation: RefObject<Record<string, string>>;
}) {
  const labels = copy[language];
  const course=[...gitInvestigations,...capstoneGitInvestigations].find(c=>c.id===lesson);
  const [variant,setVariant]=useState(0);
  const initial=course?empty:starter;
  const [ops,setOps]=useState(initial);
  const [result, setResult] = useState<Snapshot>();
  const [frame, setFrame] = useState(0);
  const [file, setFile] = useState("版本三");
  const [message, setMessage] = useState("Update notes");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = useRef<AbortController | null>(null);

  const apply = useCallback(async (next: string[][]) => {
    if (run.current) return;
    const controller = new AbortController();
    run.current = controller;
    setBusy(true); setFailed(false);
    try {
      const response = await fetch("/api/experiments/git", {
        method: "POST", headers: { "content-type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({source: JSON.stringify(next),lesson:course?.id,variant}),
      });
      if (!response.ok) throw Error();
      const record = await response.json() as Snapshot;
      if (run.current !== controller) return;
      setOps(next); setResult(record); setFrame(record.trial.steps.length - 1);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (run.current === controller) { run.current = null; setBusy(false); }
    }
  }, [course,variant]);
  useEffect(() => {
    void apply(initial);
    return () => { run.current?.abort(); run.current = null; };
  }, [apply,initial]);
  const snapshot = result?.trial.steps[frame];
  const historical = result && frame < result.trial.steps.length - 1;
  const unavailable = busy || !result || Boolean(historical) || ops.length >= 32;
  useEffect(() => {
    observation.current = snapshot ? { command: snapshot[0], history: JSON.stringify(result?.log.slice(0,8)),
      graph: JSON.stringify({ branch: snapshot[1], worktree: snapshot[2], index: snapshot[3], head: snapshot[4], oid: snapshot[5] }) } :
      { command: busy ? "running" : failed ? "failed" : "ready" };
  }, [busy, failed, result, snapshot, observation]);
  const append = (...op: string[]) => apply([...ops, op]);

  return <section className="git-index-workbench" data-git-index aria-label={labels.title}>
    <section className="git-index-stage">
      <p>{labels.engine}</p><h2>{course?course.title[language==="en"?1:0]:labels.title}</h2><p>{course?course.task[language==="en"?1:0]:labels.lead}</p>
      <div className="git-index-flow">
        {[labels.file, labels.index, labels.head].map((label, index) => <div className="git-index-zone" key={index} data-git-zone={index}>
          <strong>{label}</strong>
          <small>{index === 2 ? snapshot?.[5] ?? "HEAD" : "notes.txt"}</small>
          <code>{snapshot?.[index + 2] ?? "—"}</code>
        </div>)}
      </div>
      {course && snapshot?.[6] && <p data-git-observed>{snapshot[6]}</p>}
      {result && <>
        <div className="git-index-steps">
          <input type="range" aria-label={labels.step} min={0} max={result.trial.steps.length - 1} value={frame}
            onChange={event => setFrame(Number(event.target.value))} />
          <output>{frame}/{result.trial.steps.length - 1} · {snapshot?.[0]}</output>
          {historical && <button type="button" onClick={() => setFrame(result.trial.steps.length - 1)}>{labels.current}</button>}
        </div>
        {historical && <p>{labels.historical}</p>}
        <h3>{labels.log} · {snapshot?.[1]}</h3>
        <ol className="git-index-commits">{result.log.slice(Math.max(0, result.log.findIndex(({ oid }) => oid === snapshot?.[5]))).map(({ oid, message }) =>
          <li key={oid}><code>{oid}</code> <span>{message}</span></li>)}</ol>
      </>}
      {busy && <p role="status">{labels.running}</p>}
      {failed && <p role="alert">{labels.error}</p>}
    </section>
    <aside className="git-index-controls" aria-label={labels.apply}>
      {course && <label>{language==="en"?"Compare runs":"对比方案"}<select data-git-variant value={variant} disabled={busy} onChange={e=>setVariant(Number(e.target.value))}>{course.labels.map((pair,i)=><option key={i} value={i}>{pair[language==="en"?1:0]}</option>)}</select></label>}
      <label>{labels.draft}<textarea rows={3} maxLength={160} value={file} onChange={event => setFile(event.target.value)} /></label>
      <button type="button" disabled={unavailable} onClick={() => append("write", file)}>{labels.write}</button>
      <button type="button" disabled={unavailable} onClick={() => append("add")}>{labels.stage}</button>
      <label>{labels.message}<input maxLength={160} value={message} onChange={event => setMessage(event.target.value)} /></label>
      <button type="button" disabled={unavailable || !message.trim()} onClick={() => append("commit", message)}>{labels.commit}</button>
      <button type="button" disabled={busy || !result || !ops.length} onClick={() => apply(ops.slice(0, -1))}>{labels.rewind}</button>
      <button type="button" disabled={busy} onClick={() => apply(initial)}>{result ? labels.reset : labels.ready}</button>
    </aside>
  </section>;
}
