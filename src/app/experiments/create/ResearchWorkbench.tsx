"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useAccountEntry } from "@/components/AuthEntryProvider";
import { readRoomLanguage, saveRoomLanguage, type RoomLanguage } from "@/lib/experiments/roomLanguage";
import type { ResearchWorkspace } from "@/lib/server/researchWorkbench";

type ModelChoice = { endpoint: string; model: string; label: string; available: boolean };
type Analysis = { idea: string; next: string; model: string; evidence: { id: string; label: string; value: string; round: number }[] };
type Recommendation = { idea: string; recommendation?: { title: string; href: string }; model: string };
type TaskAction = "plan" | "run" | "analyze";

const copy = {
  zh: {
    title: "AI 实验工作台", savedHypothesis: "已存猜想",
    language: "实验语言", question: "想验证什么？", placeholder: "比较不同数据规模下的快排和冒泡。",
    privacy: "生成和分析使用阿洛模型，可能计费。", model: "阿洛模型", defaultModel: "使用阿洛默认模型",
    design: "设计实验", edit: "修改实验方案", confirm: "确认并运行", recover: "继续已确认的运行",
    analyze: "分析已运行结果", login: "登录后设计实验", arlo: "打开阿洛", busy: "正在处理…",
    settings: "在阿洛中管理模型凭据。", error: "请求失败，请重试。", review: "待验证方案",
    parameters: "查看参数", manual: "打开实验室手动调参", runs: "已运行结果", replay: "打开可视化回放",
    analysis: "基于真实结果的分析", round: "第 {n} 轮", clear: "新建实验", arraySize: "{n} 个元素",
  },
  en: {
    title: "AI Experiment Workbench", savedHypothesis: "Saved hypothesis",
    language: "Experiment language", question: "What would you like to test?", placeholder: "Compare quicksort and bubble sort on several input sizes.",
    privacy: "Planning and analysis use your Arlo model and may incur charges.", model: "Arlo model", defaultModel: "Use the Arlo default",
    design: "Design experiment", edit: "Update the plan", confirm: "Confirm and run", recover: "Resume confirmed runs",
    analyze: "Analyze measured results", login: "Sign in to design an experiment", arlo: "Open Arlo", busy: "Working…",
    settings: "Manage model credentials in Arlo.", error: "The request failed. Try again.", review: "Plan to review",
    parameters: "View parameters", manual: "Open the lab to edit manually", runs: "Measured results", replay: "Open visual replay",
    analysis: "Analysis of measured results", round: "Round {n}", clear: "New experiment", arraySize: "{n} elements",
  },
} as const;

export function ResearchWorkbench({ initialQuestion, initialHypothesis, initialResearch, initialResearchOwner }: {
  initialQuestion: string;
  initialHypothesis?: string;
  initialResearch?: ResearchWorkspace;
  initialResearchOwner?: string;
}) {
  const { user, open } = useAccountEntry();
  const field = useId();
  const [language, setLanguage] = useState<RoomLanguage>("zh");
  const [question, setQuestion] = useState(initialResearch?.goal ?? initialQuestion);
  const [workspace, setWorkspace] = useState(initialResearch);
  const [owner, setOwner] = useState(initialResearchOwner);
  const [analysis, setAnalysis] = useState<Analysis>();
  const [notice, setNotice] = useState<Recommendation>();
  const [models, setModels] = useState<ModelChoice[]>([]);
  const [choice, setChoice] = useState(-1);
  const [busy, setBusy] = useState<TaskAction>();
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  const research = user?.id === owner ? workspace : undefined;
  const words = copy[language];
  const round = (number: number) => words.round.replace("{n}", String(number));

  useEffect(() => setLanguage(readRoomLanguage()), []);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    setModels([]);
    setChoice(-1);
    if (owner && user?.id && user.id !== owner) {
      pending.current?.abort();
      setQuestion("");
      setOwner(undefined);
      setWorkspace(undefined);
      setAnalysis(undefined);
      setNotice(undefined);
    }
    if (!user?.id) return;
    const request = new AbortController();
    void fetch("/api/experiments/research", { signal: request.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!request.signal.aborted && Array.isArray(data?.models)) setModels(data.models);
      }).catch(() => {});
    return () => request.abort();
  }, [owner, user?.id]);

  async function request(action: TaskAction) {
    if (!user || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(action);
    setError("");
    setNotice(undefined);
    const selected = models[choice];
    try {
      const response = await fetch("/api/experiments/research", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ action, taskId: research?.id, revision: research?.revision,
          question: question.trim(), language, confirmAI: action !== "run",
          choice: selected && { endpoint: selected.endpoint, model: selected.model } }),
      });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) { setError(result.message || words.error); return; }
      if (result.research) {
        setWorkspace(result.research);
        setOwner(user.id);
        setAnalysis(undefined);
        window.history.replaceState(window.history.state, "", "/experiments/create?" + new URLSearchParams({ research: result.research.id }));
      } else if (result.analysis) setAnalysis(result.analysis);
      else if (result.idea) setNotice(result);
    } catch {
      if (!controller.signal.aborted) setError(words.error);
    } finally {
      if (pending.current === controller) { pending.current = null; setBusy(undefined); }
    }
  }

  function clear() {
    setWorkspace(undefined);
    setQuestion("");
    setAnalysis(undefined);
    setNotice(undefined);
    setError("");
    window.history.replaceState(window.history.state, "", "/experiments/create");
  }

  const phase = research?.phase;
  return <div lang={language === "en" ? "en" : "zh-Hans"}>
    <header className="lab-intro"><p className="lab-overline">AlgoVerse / Arlo</p><h1 className="lab-title">{words.title}</h1></header>
    <section className="lab-analysis"><div className="research-workbench">
    {initialHypothesis && <blockquote>{words.savedHypothesis} · {initialHypothesis}</blockquote>}
    <form onSubmit={event => { event.preventDefault(); void request("plan"); }}>
      <div className="research-toolbar">
        <label htmlFor={field}>{words.question}</label>
        <label className="research-language"><span>{words.language}</span>
          <select aria-label={words.language} value={language} disabled={!!busy} onChange={event => {
            const lang = event.target.value as RoomLanguage;
            setLanguage(lang);
            saveRoomLanguage(lang);
          }}><option value="zh">中文</option><option value="en">English</option></select>
        </label>
      </div>
      <textarea id={field} rows={3} maxLength={300} placeholder={words.placeholder}
        value={owner && !research ? "" : question} disabled={!!busy || (!!owner && !research)}
        onChange={event => setQuestion(event.target.value)} />
      {user && models.length > 0 && <label className="research-model">{words.model}
        <select value={choice} onChange={event => setChoice(Number(event.target.value))} disabled={!!busy}>
          <option value={-1}>{words.defaultModel}</option>
          {models.map((model, index) => <option key={model.endpoint + "/" + model.model} value={index} disabled={!model.available}>{model.label}</option>)}
        </select>
      </label>}
      <p className="research-meta">{words.privacy}</p>
      <div className="research-actions">
        {user ? <button type="submit" disabled={!!busy || !question.trim() || phase === "running"}>
          {research ? words.edit : words.design}
        </button> : <button type="button" onClick={() => open("login")}>{words.login}</button>}
        <Link href="/ai-tutor" prefetch={false} target="_blank" rel="noopener">{words.arlo} ↗</Link>
        {research && <button type="button" onClick={clear} disabled={!!busy}>{words.clear}</button>}
      </div>
    </form>
    <div aria-live="polite" aria-busy={!!busy}>
      {busy && <p role="status">{words.busy}</p>}
      {error && <p role="alert">{error}</p>}
      {user && notice && <div className="research-answer"><p>{notice.idea}</p>
        {notice.recommendation && <Link href={notice.recommendation.href}>{notice.recommendation.title} ↗</Link>}
        <small>{notice.model}</small>
      </div>}
    </div>
    {research && <>
      {research.plans.length > 0 && <section className="research-section">
        <h2>{words.review} · {research.title}</h2>
        <p>{research.idea}</p>
        {research.model && <small className="research-meta">{research.model}</small>}
        <ol className="research-rounds">{research.plans.map((plan, index) => <li key={plan.id}>
          <details><summary>{round(research.runs.length + index + 1)} · {words.parameters}</summary>
            <pre>{JSON.stringify(plan.config, null, 2)}</pre>
          </details>
          <Link href={plan.href}>{words.manual} ↗</Link>
        </li>)}</ol>
        {(phase === "confirm" || phase === "running") && <div className="research-actions">
          <button type="button" disabled={!!busy || !user} onClick={() => void request("run")}>
            {phase === "running" ? words.recover : words.confirm}
          </button>
        </div>}
      </section>}
      {research.runs.length > 0 && <section className="research-section">
        <h2>{words.runs} · {research.title}</h2>
        <ol className="research-rounds">{research.runs.map((run, index) => <li key={run.id}>
          <h3>{round(index + 1)}{"values" in run.config && Array.isArray(run.config.values)
            ? " · " + words.arraySize.replace("{n}", String(run.config.values.length)) : ""}</h3>
          <dl className="lab-metrics">{run.metrics.map(metric => <div key={metric.label}><dt>{metric.label}</dt><dd>{metric.value}</dd></div>)}</dl>
          <details><summary>{words.parameters}</summary><pre>{JSON.stringify(run.config, null, 2)}</pre></details>
          <Link href={run.href}>{words.replay} ↗</Link>
        </li>)}</ol>
        <div className="research-actions">
          <button type="button" disabled={!!busy || !user || phase === "running"} onClick={() => void request("analyze")}>{words.analyze}</button>
        </div>
      </section>}
    </>}
    {research && analysis && <section className="research-section research-answer" aria-live="polite">
      <h2>{words.analysis}</h2>
      <p>{analysis.idea}</p><p>{analysis.next}</p>
      <ul>{analysis.evidence.map(item => <li key={item.id}>{round(item.round)} · {item.label} · {item.value}</li>)}</ul>
      <small>{analysis.model}</small>
    </section>}
    {user && models.length > 0 && !models.some(model => model.available) && <p className="research-meta">{words.settings}</p>}
    </div></section>
  </div>;
}
