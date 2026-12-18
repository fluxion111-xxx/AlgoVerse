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
        padding: "10px clamp(14px, 2vw, 24px)",
        borderBottom: "1px solid #ffffff16",
        background: "#151515",
        color: "#e8e8e8",
        fontSize: 13,
        lineHeight: 1.55,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <strong style={{ color: "#f5f5f5", fontWeight: 600 }}>{template.title}</strong>
          {payload && applyStatus === "applied" && (
            <span data-ce-injected="true" style={{ fontSize: 12, color: "#9fd6b7" }}>
              · {usingAlt ? "已切换对照参数" : "已填入参数"}
            </span>
          )}
          {mode === "ai" && <span style={{ fontSize: 12, color: "#a3a3a3" }}>· 阿洛定制</span>}
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {hasAlt && onApplyPayload && (
            <button
              type="button"
              data-ce-toggle-alt
              className="av-pill-btn av-pill-primary"
              style={{ minHeight: 30, padding: "0 13px", fontSize: 12 }}
              onClick={() => void applyVariant(!usingAlt)}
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
          {payload && onApplyPayload && (
            <button
              type="button"
              data-ce-apply
              className="av-pill-btn av-pill-secondary"
              style={{ minHeight: 30, padding: "0 12px", fontSize: 12 }}
              onClick={() => void applyVariant(false)}
            >
              重置参数
            </button>
          )}
          <button
            type="button"
            className="av-pill-btn av-pill-secondary"
            style={{ minHeight: 30, padding: "0 12px", fontSize: 12 }}
            onClick={() => onDiagnose(template.tutorQuestion)}
          >
            问阿洛
          </button>
          <button
            type="button"
            className="av-pill-btn av-pill-secondary"
            style={{ minHeight: 30, padding: "0 12px", fontSize: 12 }}
            onClick={onSaveSnapshot}
          >
            保存快照
          </button>
          <button
            type="button"
            className="av-pill-btn av-pill-ghost"
            style={{ minHeight: 30, padding: "0 10px", fontSize: 12 }}
            onClick={() => setComposerOpen((v) => !v)}
          >
            {composerOpen ? "收起" : "自定义"}
          </button>
          <button
            type="button"
            aria-label="收起反例指引"
            className="av-pill-btn av-pill-ghost"
            style={{ minHeight: 28, width: 28, padding: 0, fontSize: 16 }}
            onClick={() => setDismissed(true)}
          >
            ×
          </button>
        </div>
      </div>
      {prompt && <div style={{ color: "#9e9e9e", fontSize: 12 }}>来源：{prompt}</div>}
      <p style={{ margin: 0, color: "#bdbdbd", fontSize: 13 }}>
        {template.counterexampleSetup} {template.expectedObservation}
      </p>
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
