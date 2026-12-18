"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { canUseAITransport } from "@/lib/aiSettings";
import { useAccountEntry } from "./AuthEntryProvider";
import { StudyRecommendation, type StudyRecommendationData } from "./StudyRecommendation";

export function StudyAdvice({ program }: { program?: string }) {
  const { user, open } = useAccountEntry();
  const [advice, setAdvice] = useState<StudyRecommendationData & { basedOnRecords?: boolean }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const pending = useRef<AbortController | null>(null);
  const previous = useRef<string[]>([]);
  const step = useRef(0);

  useEffect(() => {
    setReady(true);
    return () => { pending.current?.abort(); pending.current = null; };
  }, []);

  async function generate() {
    if (!user || pending.current) return;
    if (!canUseAITransport(window.location)) { setError("请通过 HTTPS 使用 AI。"); return; }
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/ai/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ catalog: "courses", program, includeProgress: true, step: step.current, previous: previous.current }),
        signal: controller.signal,
      });
      const result = await response.json();
      if (pending.current !== controller) return;
      if (result.status === "complete") { setAdvice(undefined); setMessage(result.message); return; }
      if (!response.ok || result.status !== "advice") { setError(result.message ?? "生成失败，请重试。"); return; }
      setAdvice(result);
      previous.current = [...previous.current, result.key].slice(-6);
      step.current = (step.current + 1) % 1_000_000;
    } catch {
      if (pending.current === controller) setError("生成失败，请重试。");
    } finally {
      if (pending.current === controller) { pending.current = null; setBusy(false); }
    }
  }

  return <section className="study-advice" aria-labelledby="study-advice-title" aria-busy={busy}>
    <h3 id="study-advice-title">AI 学习建议</h3>
    <p>生成时发送进度和错题。</p>
    {user && <p>使用阿洛模型，可能产生费用。</p>}
    <div className="study-advice-actions">
      {user ? <button className="editorial-button editorial-button-primary" type="button" disabled={!ready || busy} onClick={generate}>
        {busy ? "正在生成…" : error ? "重试" : advice ? "换个角度" : "生成建议"}
      </button> : <button className="editorial-button editorial-button-primary" type="button" onClick={() => open("login")}>登录后生成</button>}
      <Link className="study-guide-link" href={program ? `/ai-tutor?${new URLSearchParams({ topic: program }).toString()}` : "/ai-tutor"} target="_blank" rel="noopener" prefetch={false}>打开阿洛</Link>
    </div>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {advice?.basedOnRecords && <p>换个角度看学习记录。</p>}
    {advice && <StudyRecommendation advice={advice} />}
  </section>;
}
