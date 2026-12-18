"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  counterexampleHref,
  DYNAMIC_CE_STORAGE_PREFIX,
  type CounterexampleTemplate,
  type DynamicCounterexampleRecord,
} from "@/lib/experiments/counterexamples";

export function CounterexampleComposer({
  topicId,
  room,
  initialPrompt = "",
  compact = false,
  onGenerated,
}: {
  topicId?: string;
  room?: string;
  initialPrompt?: string;
  compact?: boolean;
  onGenerated?: (record: DynamicCounterexampleRecord, href: string) => void;
}) {
  const router = useRouter();
  const [prompt, setPrompt] = useState(initialPrompt);
  const [wrongCode, setWrongCode] = useState("");
  const [useAI, setUseAI] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{
    mode: "curated" | "dynamic" | "ai";
    template: CounterexampleTemplate;
    href: string;
  } | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const cleanPrompt = prompt.trim();
    const cleanCode = wrongCode.trim();
    if (!cleanPrompt && !cleanCode) {
      setError("请至少填写你的错误理解/错题描述，或粘贴一段 SQL / Python / C / C++ 错误代码。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/experiments/counterexample", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topicId,
          room,
          prompt: cleanPrompt,
          wrongCode: cleanCode,
          useAI,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.template) {
        setError(data.error || "生成反例失败，请重试。");
        return;
      }
      const key = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 12) : String(Date.now());
      const record: DynamicCounterexampleRecord = {
        template: data.template,
        prompt: cleanPrompt || undefined,
        wrongCode: cleanCode || undefined,
        mode: data.mode ?? "dynamic",
        createdAt: new Date().toISOString(),
      };
      try {
        sessionStorage.setItem(DYNAMIC_CE_STORAGE_PREFIX + key, JSON.stringify(record));
      } catch {
        // Fallback cleanly to URL-only navigation when storage is unavailable.
      }
      const href = counterexampleHref(data.template, {
        topicId,
        prompt: cleanPrompt || undefined,
        dynamicKey: key,
      });
      setPreview({ mode: record.mode, template: data.template, href });
      if (onGenerated) {
        onGenerated(record, href);
      }
    } catch {
      setError("网络请求异常，请稍后再试。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      data-counterexample-composer
      style={{
        border: "1px solid #333",
        background: "#141414",
        padding: compact ? "12px 14px" : "16px 18px",
        display: "grid",
        gap: 10,
        fontSize: 13,
        color: "#ededed",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <strong>自定义错题 / 错误代码反例生成器</strong>
        <span style={{ color: "#9a9a9a", fontSize: 12 }}>支持自动解析 SQL、Python/C/C++、页置换序列并预填实验台</span>
      </div>
      <form onSubmit={submit} style={{ display: "grid", gap: 8 }}>
        <label style={{ display: "grid", gap: 4 }}>
          <span style={{ color: "#bdbdbd", fontSize: 12 }}>你的错题描述或直觉假设</span>
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="例如：页框从 3 增加到 4 缺页一定变少？或：为什么加了索引还是全表扫描？"
            style={{
              width: "100%",
              padding: "7px 10px",
              border: "1px solid #3a3a3a",
              background: "#0d0d0d",
              color: "#f5f5f5",
              font: "inherit",
            }}
          />
        </label>
        <label style={{ display: "grid", gap: 4 }}>
          <span style={{ color: "#bdbdbd", fontSize: 12 }}>可选：粘贴你的错误代码 / SQL / 页号序列（将自动填入实验室）</span>
          <textarea
            rows={compact ? 3 : 4}
            value={wrongCode}
            onChange={(e) => setWrongCode(e.target.value)}
            placeholder="例如：SELECT * FROM orders WHERE bucket + 0 = 42; 或 Python/C++ 代码 或 1 2 3 4 1 2 5 1 2 3 4 5"
            style={{
              width: "100%",
              padding: "7px 10px",
              border: "1px solid #3a3a3a",
              background: "#0d0d0d",
              color: "#f5f5f5",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              fontSize: 12,
              resize: "vertical",
            }}
          />
        </label>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#bdbdbd", fontSize: 12, cursor: "pointer" }}>
            <input type="checkbox" checked={useAI} onChange={(e) => setUseAI(e.target.checked)} />
            <span>优先调用已配置的阿洛模型深化反例（未配置 Key 时自动回退本地解析）</span>
          </label>
          <button
            type="submit"
            disabled={busy}
            style={{
              padding: "6px 14px",
              border: "1px solid #f5f5f5",
              background: "#f5f5f5",
              color: "#101010",
              fontWeight: 500,
              cursor: busy ? "wait" : "pointer",
            }}
          >
            {busy ? "正在构造反例…" : "生成专属反例实验"}
          </button>
        </div>
      </form>
      {error && <p role="alert" style={{ margin: 0, color: "#e5a0a0", fontSize: 12 }}>{error}</p>}
      {preview && (
        <div
          data-counterexample-preview
          style={{
            borderTop: "1px solid #2b2b2b",
            paddingTop: 10,
            display: "grid",
            gap: 6,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong>{preview.template.title}</strong>
            <span style={{ fontSize: 11, color: "#a3a3a3", border: "1px solid #383838", padding: "2px 6px" }}>
              {preview.mode === "ai" ? "AI 动态定制" : preview.mode === "dynamic" ? "自定义代码/参数解析" : "精选反例匹配"}
            </span>
          </div>
          <span style={{ color: "#cccccc" }}><strong>反例方案：</strong>{preview.template.counterexampleSetup}</span>
          {preview.template.payload && (
            <span style={{ color: "#9ee6b4", fontSize: 12 }}>
              已准备自动填入参数：{preview.template.payload.label ?? preview.template.payload.kind}
            </span>
          )}
          <div>
            <button
              type="button"
              onClick={() => router.push(preview.href)}
              style={{
                padding: "6px 12px",
                border: "1px solid #ededed",
                background: "#ededed",
                color: "#101010",
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              前往实验室并自动填入验证 ↗
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
