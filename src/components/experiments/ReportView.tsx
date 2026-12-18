"use client";

import { useState } from "react";
import Link from "next/link";
import { buildComparisonRows } from "@/lib/experiments/reportBuilder";
import { formatSnapshotFieldsForDisplay } from "@/lib/experiments/reportFormatters";
import type { ExperimentReport } from "@/lib/experiments/snapshotTypes";

export function ReportView({ initial }: { initial: ExperimentReport }) {
  const [report, setReport] = useState(initial);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  function downloadMarkdown() {
    const blob = new Blob([report.markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.title.replace(/[\\/:*?"<>|]/g, "-")}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(report.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("复制失败，请使用下载 Markdown。");
    }
  }

  async function enrichWithAI() {
    if (generating) return;
    setGenerating(true);
    setError("");
    try {
      const snapshotIds = report.snapshots.filter((s) => !s.runId || s.source !== "research").map((s) => s.id);
      const runIds = report.snapshots.filter((s) => s.runId).map((s) => s.runId!);
      const res = await fetch("/api/experiments/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshotIds, runIds, title: report.title, useAI: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "生成失败，请稍后重试。");
        return;
      }
      if (data.report) setReport(data.report);
    } catch {
      setError("请求失败，请检查网络连接。");
    } finally {
      setGenerating(false);
    }
  }

  const diffRows = report.snapshots.length >= 2
    ? buildComparisonRows(report.snapshots[0], report.snapshots[1])
    : [];

  return (
    <main className="lab-frame av-report-page">
      <style>{`
        .av-report-actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 18px 0 28px; }
        .lab-notebook .av-report-btn,
        .av-report-btn { padding: 8px 18px; border: 1px solid #ffffff24; border-radius: 9999px; background: #ffffff08; color: var(--av-text, #f5f5f5); font: inherit; font-size: 13.5px; cursor: pointer; transition: background-color .16s ease, border-color .16s ease, transform .12s ease; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
        .lab-notebook .av-report-btn:hover,
        .av-report-btn:hover { border-color: #ffffff44; background: #ffffff14; }
        .lab-notebook .av-report-btn:active,
        .av-report-btn:active { transform: scale(.98); }
        .lab-notebook .av-report-btn-primary,
        .av-report-btn-primary { background: var(--av-button, #fff); color: var(--av-on-button, #101010); border-color: var(--av-button, #fff); font-weight: 600; }
        .lab-notebook .av-report-btn-primary:hover,
        .av-report-btn-primary:hover { opacity: .92; background: #fff; color: #101010; }
        .av-report-meta { display: flex; flex-wrap: wrap; gap: 8px 20px; color: var(--av-muted, #a3a3a3); font-size: 13px; margin-top: 8px; }
        .av-report-section { border-top: 1px solid var(--av-line, #333); padding: 22px 0; }
        .av-report-section h2 { font-size: 17px; font-weight: 600; margin: 0 0 12px; }
        .av-report-section h3 { font-size: 15px; font-weight: 500; margin: 16px 0 8px; }
        .av-report-section p { line-height: 1.7; color: #dcdcdc; margin: 0 0 10px; }
        .av-report-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13px; margin-top: 10px; border: 1px solid #ffffff18; border-radius: 12px; overflow: hidden; }
        .av-report-table th, .av-report-table td { border-bottom: 1px solid #ffffff12; border-right: 1px solid #ffffff10; padding: 9px 12px; text-align: left; vertical-align: top; word-break: break-word; }
        .av-report-table th:last-child, .av-report-table td:last-child { border-right: 0; }
        .av-report-table tbody tr:last-child td { border-bottom: 0; }
        .av-report-table th { background: #181818; color: #bdbdbd; font-weight: 500; }
        .av-report-changed { background: #ffffff0b; }
        .av-report-lines { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; }
        .av-report-lines li { line-height: 1.55; color: #e6e6e6; }
        .av-report-code { margin: 0; padding: 8px 10px; border-radius: 8px; background: #111; border: 1px solid #ffffff12; font-size: 12.5px; line-height: 1.55; white-space: pre-wrap; overflow-x: auto; color: #ececec; }
        .av-report-error { padding: 10px 14px; border-radius: 10px; border: 1px solid #5c3333; background: #211414; color: #fca5a5; font-size: 13px; margin: 0 0 16px; }
        .av-report-list { margin: 0; padding-left: 20px; line-height: 1.75; color: #d8d8d8; }
        @media print {
          header.av-header, .lab-crumb, .av-report-actions, .route-feedback { display: none !important; }
          body, .av-report-page { background: #fff !important; color: #111 !important; max-width: 100% !important; padding: 0 !important; }
          .av-report-section p, .av-report-list, .av-report-meta { color: #222 !important; }
          .av-report-table th { background: #f2f2f2 !important; color: #111 !important; }
          .av-report-table th, .av-report-table td { border-color: #bbb !important; }
        }
      `}</style>
      <nav className="lab-crumb">
        <Link href="/experiments/compare">← 我的实验记录与对比</Link>
        {report.snapshots[0]?.restoreHref && (
          <Link href={report.snapshots[0].restoreHref}>在实验室中复现 ↗</Link>
        )}
      </nav>
      <header className="lab-intro">
        <p className="lab-overline">实验报告</p>
        <h1 className="lab-title">{report.title}</h1>
        <div className="av-report-meta">
          <span>{new Date(report.createdAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}</span>
          <span>{report.mode === "ai" ? `阿洛分析（${report.model ?? "LibreChat"}）` : "实测数据记录"}</span>
          <span>{report.snapshots.length} 组快照</span>
        </div>
      </header>

      <div className="av-report-actions">
        <button type="button" className="av-report-btn av-report-btn-primary" onClick={downloadMarkdown}>
          下载 Markdown
        </button>
        <button type="button" className="av-report-btn" onClick={() => window.print()}>
          打印 / PDF
        </button>
        <button type="button" className="av-report-btn" onClick={copyMarkdown}>
          {copied ? "已复制" : "复制文本"}
        </button>
        {report.snapshots[0]?.id && (
          <Link
            href={
              report.snapshots[1]?.id
                ? `/ai-tutor?snapshotId=${report.snapshots[0].id}&compareWith=${report.snapshots[1].id}`
                : `/ai-tutor?snapshotId=${report.snapshots[0].id}`
            }
            className="av-report-btn"
          >
            发给阿洛 ↗
          </Link>
        )}
        {report.mode !== "ai" && (
          <button type="button" className="av-report-btn" disabled={generating} onClick={enrichWithAI}>
            {generating ? "分析中…" : "用阿洛分析"}
          </button>
        )}
      </div>
      {error && <p role="alert" className="av-report-error">{error}</p>}

      <section className="av-report-section">
        <h2>一、实验目的</h2>
        <p>{report.purpose}</p>
      </section>

      <section className="av-report-section">
        <h2>二、运行环境与参数快照</h2>
        {report.snapshots.map((snap, idx) => (
          <div key={snap.id} style={{ marginBottom: 20 }}>
            <h3>
              快照 {idx + 1}：{snap.title}{" "}
              <Link href={snap.restoreHref} style={{ fontSize: 12, marginLeft: 8, textDecoration: "underline" }}>
                恢复该实验态 ↗
              </Link>
            </h3>
            <p style={{ fontSize: 13, color: "#a3a3a3" }}>
              模块：{snap.space}{snap.task ? ` / ${snap.task}` : ""} · 环境：{snap.environment.runtime}
              {snap.summary ? ` · ${snap.summary}` : ""}
            </p>
            {(() => {
              const items = formatSnapshotFieldsForDisplay(snap.fields);
              if (items.length === 0) return null;
              return (
                <table className="av-report-table">
                  <thead>
                    <tr><th style={{ width: "28%" }}>参数 / 观测项</th><th>实测结果</th></tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.rawKey}>
                        <td style={{ color: "#cfcfcf" }}>{item.label}</td>
                        <td>
                          {item.code ? (
                            <pre className="av-report-code">{item.text}</pre>
                          ) : item.lines ? (
                            <ul className="av-report-lines">
                              {item.lines.map((line, i) => <li key={i}>{line}</li>)}
                            </ul>
                          ) : (
                            item.text
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
            })()}
          </div>
        ))}
      </section>

      {diffRows.length > 0 && (
        <section className="av-report-section">
          <h2>三、双轮参数与指标差异对照</h2>
          <table className="av-report-table">
            <thead>
              <tr>
                <th>对比项</th>
                <th>快照 1（{report.snapshots[0].title}）</th>
                <th>快照 2（{report.snapshots[1].title}）</th>
                <th style={{ width: 80 }}>状态</th>
              </tr>
            </thead>
            <tbody>
              {diffRows.map((row) => (
                <tr key={row.key} className={row.changed ? "av-report-changed" : undefined}>
                  <td style={{ color: "#cfcfcf" }}>{row.label}</td>
                  <td>{row.left}</td>
                  <td>{row.right}</td>
                  <td>{row.changed ? "已变化" : "一致"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="av-report-section">
        <h2>{diffRows.length > 0 ? "四" : "三"}、现象分析与诊断</h2>
        <p>{report.analysis}</p>
      </section>

      <section className="av-report-section">
        <h2>{diffRows.length > 0 ? "五" : "四"}、实验结论</h2>
        <p>{report.conclusion}</p>
      </section>

      {report.followUpQuestions.length > 0 && (
        <section className="av-report-section">
          <h2>{diffRows.length > 0 ? "六" : "五"}、延伸思考与后续验证</h2>
          <ol className="av-report-list">
            {report.followUpQuestions.map((q, i) => <li key={i}>{q}</li>)}
          </ol>
        </section>
      )}
    </main>
  );
}
