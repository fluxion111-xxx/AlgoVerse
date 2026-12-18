"use client";

import { useEffect, useRef, useState } from "react";
import {
  DYNAMIC_CE_STORAGE_PREFIX,
  getCounterexampleById,
  type CounterexamplePayload,
  type CounterexampleTemplate,
  type DynamicCounterexampleRecord,
} from "@/lib/experiments/counterexamples";
import { CounterexampleComposer } from "./CounterexampleComposer";

export function CounterexampleBanner({
  room,
  onDiagnose,
  onSaveSnapshot,
  onApplyPayload,
}: {
  room: string;
  onDiagnose: (question: string) => void;
  onSaveSnapshot: () => void;
  onApplyPayload?: (payload: CounterexamplePayload) => Promise<boolean>;
}) {
  const [info, setInfo] = useState<{
    template: CounterexampleTemplate;
    prompt?: string;
    mode: "curated" | "dynamic" | "ai";
  } | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [usingAlt, setUsingAlt] = useState(false);
  const [applyStatus, setApplyStatus] = useState<"idle" | "applying" | "applied" | "manual">("idle");
  const autoAppliedKey = useRef("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ceKey = params.get("ceKey");
    if (ceKey) {
      try {
        const raw = sessionStorage.getItem(DYNAMIC_CE_STORAGE_PREFIX + ceKey);
        if (raw) {
          const parsed = JSON.parse(raw) as DynamicCounterexampleRecord;
          if (parsed?.template && parsed.template.space === room) {
            setInfo({ template: parsed.template, prompt: parsed.prompt, mode: parsed.mode ?? "dynamic" });
            setDismissed(false);
            setUsingAlt(false);
            setApplyStatus("idle");
            return;
          }
        }
      } catch {
        // Fall through to URL template lookup.
      }
    }
    const id = params.get("counterexample");
    const template = getCounterexampleById(id);
    if (template && template.space === room) {
      setInfo({ template, prompt: params.get("cePrompt") || undefined, mode: "curated" });
      setDismissed(false);
      setUsingAlt(false);
      setApplyStatus("idle");
    } else {
      setInfo(null);
    }
  }, [room]);

  useEffect(() => {
    if (!info?.template.payload || !onApplyPayload || dismissed) return;
    const key = `${info.template.id}:${JSON.stringify(info.template.payload)}`;
    if (autoAppliedKey.current === key) return;
    let cancelled = false;
    setApplyStatus("applying");
    void onApplyPayload(info.template.payload).then((ok) => {
      if (cancelled) return;
      if (ok) {
        autoAppliedKey.current = key;
        setApplyStatus("applied");
      } else {
        setApplyStatus("manual");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [info, onApplyPayload, dismissed]);

  if (!info || dismissed) return null;
  const { template, prompt, mode } = info;
  const payload = template.payload;

  const hasAlt =
    (payload?.kind === "paging" && typeof payload.altFrameCount === "number") ||
    (payload?.kind === "database" && Boolean(payload.altSql));

  async function applyVariant(alt: boolean) {
    if (!payload || !onApplyPayload) return;
    setApplyStatus("applying");
    let target: CounterexamplePayload = payload;
    if (alt && payload.kind === "paging" && payload.altFrameCount) {
      target = { ...payload, frameCount: payload.altFrameCount };
    } else if (alt && payload.kind === "database" && payload.altSql) {
      target = { ...payload, sql: payload.altSql };
    }
    const ok = await onApplyPayload(target);
    setUsingAlt(alt);
    setApplyStatus(ok ? "applied" : "manual");
  }

  return (
    <section
      aria-label="错题反例实验验证"
      data-counterexample-banner={template.id}
      data-counterexample-applied={applyStatus}
      style={{
        display: "grid",
        gap: 6,
        padding: "10px 18px",
        borderBottom: "1px solid #383838",
        background: "linear-gradient(95deg, #1b1b1b, #121212)",
        color: "#f2f2f2",
        fontSize: 13,
        lineHeight: 1.55,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <strong>反例验证实验 · {template.title}</strong>
          <span style={{ fontSize: 11, color: "#bdbdbd", border: "1px solid #3c3c3c", padding: "1px 6px" }}>
            {mode === "ai" ? "AI 动态定制" : mode === "dynamic" ? "自定义反例" : "精选反例"}
          </span>
          {payload && applyStatus === "applied" && (
            <span data-ce-injected="true" style={{ fontSize: 11, color: "#a7f3d0", border: "1px solid #2b4f3e", padding: "1px 6px" }}>
              {usingAlt ? "已切换对照参数并填入工作台" : "已自动填入反例参数 / 代码"}
            </span>
          )}
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {payload && onApplyPayload && (
            <button
              type="button"
              data-ce-apply
              onClick={() => void applyVariant(false)}
              style={{
                padding: "4px 10px",
                border: "1px solid #666",
                background: "#1f1f1f",
                color: "#f5f5f5",
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              重新填入反例
            </button>
          )}
          {hasAlt && onApplyPayload && (
            <button
              type="button"
              data-ce-toggle-alt
              onClick={() => void applyVariant(!usingAlt)}
              style={{
                padding: "4px 10px",
                border: "1px solid #888",
                background: usingAlt ? "#2c2c2c" : "transparent",
                color: "#f5f5f5",
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              {payload?.kind === "paging"
                ? usingAlt
                  ? `切回 ${payload.frameCount} 页框`
                  : `切换 ${payload.altFrameCount} 页框对照`
                : usingAlt
                  ? "切回反例 SQL"
                  : "切换对照 SQL"}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDiagnose(template.tutorQuestion)}
            style={{
              padding: "4px 10px",
              border: "1px solid #f2f2f2",
              background: "#f2f2f2",
              color: "#111",
              fontSize: 12,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            打开 AI 助教诊断
          </button>
          <button
            type="button"
            onClick={onSaveSnapshot}
            style={{
              padding: "4px 10px",
              border: "1px solid #555",
              background: "transparent",
              color: "#ededed",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            保存反例快照
          </button>
          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            style={{
              padding: "4px 10px",
              border: "1px solid #444",
              background: "transparent",
              color: "#cccccc",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            {composerOpen ? "收起自定义" : "换一题 / 贴错代码"}
          </button>
          <button
            type="button"
            aria-label="收起反例指引"
            onClick={() => setDismissed(true)}
            style={{ background: "none", border: 0, color: "#999", cursor: "pointer", fontSize: 16, lineHeight: 1 }}
          >
            ×
          </button>
        </div>
      </div>
      {prompt && <div style={{ color: "#bdbdbd", fontSize: 12 }}>来源错题：{prompt}</div>}
      <div style={{ display: "grid", gap: 3, color: "#d4d4d4" }}>
        <span><strong>常见误区：</strong>{template.misconception}</span>
        <span><strong>反例操作：</strong>{template.counterexampleSetup}</span>
        <span><strong>预期现象：</strong>{template.expectedObservation}</span>
      </div>
      {composerOpen && (
        <div style={{ marginTop: 6 }}>
          <CounterexampleComposer
            room={room}
            compact
            onGenerated={(record) => {
              if (record.template.space === room) {
                autoAppliedKey.current = "";
                setInfo({ template: record.template, prompt: record.prompt, mode: record.mode });
                setComposerOpen(false);
                setUsingAlt(false);
              }
            }}
          />
        </div>
      )}
    </section>
  );
}
