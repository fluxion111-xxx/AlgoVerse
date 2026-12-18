"use client";

import { useEffect, useState } from "react";
import { getCounterexampleById, type CounterexampleTemplate } from "@/lib/experiments/counterexamples";

export function CounterexampleBanner({
  room,
  onDiagnose,
  onSaveSnapshot,
}: {
  room: string;
  onDiagnose: (question: string) => void;
  onSaveSnapshot: () => void;
}) {
  const [info, setInfo] = useState<{ template: CounterexampleTemplate; prompt?: string } | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("counterexample");
    const template = getCounterexampleById(id);
    if (template && template.space === room) {
      setInfo({ template, prompt: params.get("cePrompt") || undefined });
      setDismissed(false);
    } else {
      setInfo(null);
    }
  }, [room]);

  if (!info || dismissed) return null;
  const { template, prompt } = info;

  return (
    <section
      aria-label="错题反例实验验证"
      data-counterexample-banner={template.id}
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
        <strong>反例验证实验 · {template.title}</strong>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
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
    </section>
  );
}
