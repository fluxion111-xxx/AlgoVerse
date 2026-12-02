"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { AccountEntry } from "@/components/AccountEntry";
import { readRoomLanguage } from "@/lib/experiments/roomLanguage";
import type {StudioControls} from "@/lib/labTasks/types";
import type { StudioDraft } from "@/lib/labDraft";

type AssistantProps = {
  engineId?: string;
  topicId?: string;
  runId?: string;
  baselineRunId?: string;
  baselines?: { id: string; label: string }[];
  hypothesis?: string;
  initialQuestion?: string;
  candidates?: string[];
  frames?: {id:string; label:string; data:unknown}[];
  liveSource?:string;
  controls?:StudioControls;
  draft?: StudioDraft;
  onApply?: (draft: StudioDraft) => void;
  onRunDraft?: (draft: StudioDraft, signal: AbortSignal) => Promise<void>;
};

type Action = "suggest" | "draft" | "diagnose" | "compare" | "frame";
type Reply = {
  idea: string;
  next: string;
  model: string;
  frameId?: string;
  frameLabel?: string;
  draft?: StudioDraft;
  recommendation?: { title: string; href: string };
  evidence?: { id: string; round: string; label: string; value: string; runId: string; source: string }[];
};

export function LabAssistant(props: AssistantProps) {
  const key = JSON.stringify([props.engineId, props.topicId, props.runId, props.baselineRunId,
    props.initialQuestion, props.candidates, props.baselines]);
  return <AssistantForm key={key} {...props} />;
}

function AssistantForm({ engineId, topicId, runId, baselineRunId, baselines, hypothesis, initialQuestion, candidates, frames, draft, liveSource, controls, onApply, onRunDraft }: AssistantProps) {
  const [question, setQuestion] = useState(initialQuestion?.slice(0, 300) || "");
  const [baseline, setBaseline] = useState(baselineRunId ?? baselines?.[0]?.id);
  const [frameId, setFrameId] = useState(frames?.[0]?.id);
  const frame = frames?.find(item => item.id === frameId);
  const [reply, setReply] = useState<Reply>();
  const [error, setError] = useState<{ message: string; status?: number; code?: string }>();
  const [busy, setBusy] = useState(false);
  const [generatedFrom, setGeneratedFrom] = useState<string>();
  const [applied, setApplied] = useState(false);
  const [executing, setExecuting] = useState(false);
  const active = useRef<AbortController | null>(null);
  const draftKey = JSON.stringify([draft?.source, controls]);
  const field = useId();
  const context = new URLSearchParams();
  if (topicId) context.set("topic", topicId);
  if (runId) context.set("runId", runId);
  const tutorHref = "/ai-tutor" + (context.size ? "?" + context : "");
  useEffect(() => () => active.current?.abort(), []);

  async function ask(action: Action) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError(undefined);
    setReply(undefined);
    setApplied(false);
    setGeneratedFrom(action === "draft" ? draftKey : undefined);
    try {
      const response = await fetch("/api/experiments/assistant", {
        method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, language: readRoomLanguage(), question: question.trim(), hypothesis, engineId, topicId, candidates, runId,
          ...((action === "draft" || action === "suggest") && { source: draft?.source ?? liveSource, controls, hypothesis:controls?.hypothesis??hypothesis }),
          ...(action === "frame" && { frameId }), ...(action === "compare" && { baselineRunId: baseline }) }),
      });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (response.ok) setReply(result);
      else setError({ message: result.message || "阿洛暂时无法回答。", status: response.status, code: result.code });
    } catch {
      if (!controller.signal.aborted) setError({ message: "未收到回复，请重试。" });
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function execute(candidate: StudioDraft) {
    if (!onRunDraft || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setError(undefined);
    setExecuting(true);
    try {
      await onRunDraft(candidate, controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) setError({ message: error instanceof Error ? error.message : "运行失败，请重试。" });
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) setExecuting(false);
    }
  }

  return <details className="lab-assistant" open={initialQuestion ? true : undefined}>
    <summary>问阿洛</summary>
    <div className="lab-assistant-body">
      <label htmlFor={field}>{runId ? "想核对什么？" : "想验证什么？"}</label>
      <textarea id={field} rows={2} maxLength={300} value={question}
        onChange={event => setQuestion(event.target.value)} placeholder={runId ? "我的猜想符合结果吗？" : "写下你的问题"} />
      {runId && baselines && baselines.length > 0 && <label>对比基线
        <select value={baseline} disabled={busy} onChange={event => { setBaseline(event.target.value); setReply(undefined); }}>
          {baselines.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select></label>}
      {frame && <details className="lab-frame-picker" id="frame-evidence"><summary>查看关键步骤</summary>
        <label>选择步骤<select value={frame.id} onChange={event => {setFrameId(event.target.value); setReply(undefined);}}>
          {frames?.map(item => <option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
        <pre>{JSON.stringify(frame.data,null,2)}</pre><button type="button" disabled={busy} onClick={() => void ask("frame")}>解释这一步</button>
      </details>}
      <p>模型调用使用阿洛额度。</p>
      <div className="lab-assistant-actions">
        <button type="button" disabled={busy || executing} onClick={() => void ask("suggest")}>{engineId ? "建议下一轮" : "推荐实验"}</button>
        {draft && onApply && draft.experimentId === engineId && <button type="button" disabled={busy || executing} onClick={() => void ask("draft")}>用当前输入生成草稿</button>}
        {runId && <button type="button" disabled={busy || executing} onClick={() => void ask("diagnose")}>分析本轮</button>}
        {runId && baseline && runId !== baseline && <button type="button" disabled={busy || executing} onClick={() => void ask("compare")}>解读两轮</button>}
        {busy && <button type="button" onClick={() => {
          active.current?.abort();
          active.current = null;
          setBusy(false);
        }}>取消</button>}
        <Link href={tutorHref}>打开阿洛对话 ↗</Link>
      </div>
      <div aria-live="polite" aria-busy={busy || executing}>
        {busy && <p>阿洛正在分析…</p>}
        {error && <div><p role="alert">{error.message}</p>
          {error.status === 401 && <AccountEntry label="登录阿洛" />}
        </div>}
        {reply && <div className="lab-assistant-answer">
          {reply.frameLabel && <a href="#frame-evidence">{reply.frameLabel} ↗</a>}
          <p>{reply.draft && <strong>待验证的猜想 · </strong>}{reply.idea}</p>
          {reply.evidence && <ul>{reply.evidence.map(item => <li key={item.id}>
            <Link href={"/experiments/runs/" + encodeURIComponent(item.runId)}>
              {item.round === "A" ? "基线" : "本轮"} · {item.label} · {item.value}
            </Link><small> {item.source}</small>
          </li>)}</ul>}
          <p>{reply.draft && <strong>运行后观察 · </strong>}{reply.next}</p>
          {reply.recommendation && <Link href={reply.recommendation.href}>{reply.recommendation.title}</Link>}
          {reply.draft && draft && onApply && reply.draft.experimentId === draft.experimentId && <div className="lab-draft-preview">
            <h3>配置预览</h3>
            <pre>{reply.draft.source}</pre>
            {applied ? <p role="status">已载入，可编辑后运行。</p> : draftKey === generatedFrom
              ? <div className="lab-assistant-actions">
                <button type="button" disabled={executing} onClick={() => { onApply(reply.draft!); setApplied(true); }}>确认载入草稿</button>
                {onRunDraft && <button type="button" disabled={executing} onClick={() => void execute(reply.draft!)}>
                  {executing ? "引擎运行中…" : "确认运行并保存"}
                </button>}
              </div>
              : <p role="status">输入已变，请重新生成。</p>}
          </div>}
          <small>{reply.model}</small>
        </div>}
      </div>
    </div>
  </details>;
}
