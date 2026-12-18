"use client";

import { useState } from "react";
import Link from "next/link";
import { buildComparisonRows } from "@/lib/experiments/reportBuilder";
import { visibleSnapshotFields, type ExperimentReport } from "@/lib/experiments/snapshotTypes";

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
        .av-report-btn { padding: 8px 14px; border: 1px solid var(--av-line, #333); background: transparent; color: var(--av-text, #f5f5f5); font: inherit; font-size: 13px; cursor: pointer; transition: background-color .16s ease, border-color .16s ease, transform .14s ease; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
        .av-report-btn:hover { border-color: var(--av-muted, #a3a3a3); background: #ffffff10; }
        .av-report-btn:active { transform: translateY(1px); }
        .av-report-btn-primary { background: var(--av-button, #fff); color: var(--av-on-button, #101010); border-color: var(--av-button, #fff); font-weight: 500; }
        .av-report-btn-primary:hover { opacity: .9; background: var(--av-button, #fff); }
        .av-report-meta { display: flex; flex-wrap: wrap; gap: 8px 20px; color: var(--av-muted, #a3a3a3); font-size: 13px; margin-top: 8px; }
        .av-report-section { border-top: 1px solid var(--av-line, #333); padding: 22px 0; }
        .av-report-section h2 { font-size: 17px; font-weight: 600; margin: 0 0 12px; }
        .av-report-section h3 { font-size: 15px; font-weight: 500; margin: 16px 0 8px; }
        .av-report-section p { line-height: 1.7; color: #dcdcdc; margin: 0 0 10px; }
        .av-report-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 10px; }
        .av-report-table th, .av-report-table td { border: 1px solid #2b2b2b; padding: 8px 10px; text-align: left; vertical-align: top; word-break: break-word; }
        .av-report-table th { background: #181818; color: #bdbdbd; font-weight: 500; }
        .av-report-changed { background: #ffffff0b; }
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
        <p className="lab-overline">AlgoVerse / Reproducible Lab Report</p>
        <h1 className="lab-title">{report.title}</h1>
        <div className="av-report-meta">
          <span>生成时间：{new Date(report.createdAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}</span>
          <span>模式：{report.mode === "ai" ? `阿洛 AI 分析（${report.model ?? "LibreChat"}）` : "实测数据标准模板"}</span>
          <span>实验快照：{report.snapshots.length} 组</span>
        </div>
      </header>

      <div className="av-report-actions">
        <button type="button" className="av-report-btn av-report-btn-primary" onClick={downloadMarkdown}>
          下载 Markdown (.md)
        </button>
        <button type="button" className="av-report-btn" onClick={() => window.print()}>
          打印 / 导出 PDF
        </button>
        <button type="button" className="av-report-btn" onClick={copyMarkdown}>
          {copied ? "已复制 Markdown" : "复制 Markdown"}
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
            带这份数据问阿洛 ↗
          </Link>
        )}
        {report.mode !== "ai" && (
          <button type="button" className="av-report-btn" disabled={generating} onClick={enrichWithAI}>
            {generating ? "正在调用阿洛生成分析…" : "用阿洛 AI 深化诊断"}
          </button>
        )}
      </div>
      {error && <p role="alert" style={{ color: "#e5a0a0", fontSize: 13 }}>{error}</p>}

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
            {visibleSnapshotFields(snap.fields).length > 0 && (
              <table className="av-report-table">
                <thead>
                  <tr><th style={{ width: "34%" }}>参数 / 观测项</th><th>实测值</th></tr>
                </thead>
                <tbody>
                  {visibleSnapshotFields(snap.fields).map(([k, v]) => (
                    <tr key={k}><td>{k}</td><td>{v}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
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
                  <td>{row.key}</td>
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
