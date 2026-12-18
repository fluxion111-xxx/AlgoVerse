"use client";

import { useState } from "react";
import Link from "next/link";
import { buildComparisonRows } from "@/lib/experiments/reportBuilder";
import type { ExperimentSnapshot } from "@/lib/experiments/snapshotTypes";

export function CompareDiffPanel({
  snapshots,
  initialA,
}: {
  snapshots: ExperimentSnapshot[];
  initialA?: string;
}) {
  const [selected, setSelected] = useState<string[]>(() => (initialA && snapshots.some((s) => s.id === initialA) ? [initialA] : []));

  function toggle(id: string) {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  const snapA = snapshots.find((s) => s.id === selected[0]);
  const snapB = snapshots.find((s) => s.id === selected[1]);
  const rows = snapA && snapB ? buildComparisonRows(snapA, snapB) : [];

  return (
    <section className="lab-block">
      <style>{`
        .av-snap-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 11px 12px; border-radius: 10px; transition: background-color .15s ease; }
        .av-snap-row:hover { background: #ffffff0a; }
        .av-snap-meta { display: grid; gap: 3px; min-width: 0; }
        .av-snap-meta strong { font-size: 14px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .av-snap-meta small { color: var(--av-muted, #a3a3a3); font-size: 12px; }
        .av-snap-links { display: inline-flex; gap: 12px; font-size: 12px; white-space: nowrap; }
        .av-snap-links a { text-decoration: underline; text-underline-offset: 4px; color: var(--av-text, #f5f5f5); }
        .av-diff-box { margin-top: 18px; border: 1px solid #ffffff16; border-radius: 14px; padding: 18px; background: #151515; }
        .av-diff-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 12px; }
        .av-diff-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13px; border: 1px solid #ffffff16; border-radius: 10px; overflow: hidden; }
        .av-diff-table th, .av-diff-table td { border-bottom: 1px solid #ffffff12; border-right: 1px solid #ffffff0e; padding: 8px 11px; text-align: left; }
        .av-diff-table th:last-child, .av-diff-table td:last-child { border-right: 0; }
        .av-diff-table tbody tr:last-child td { border-bottom: 0; }
        .av-diff-table th { background: #1c1c1c; color: #b5b5b5; font-weight: 500; }
        .av-diff-changed { background: #ffffff0c; }
      `}</style>
      <div className="lab-section-head">
        <h2>实验快照</h2>
        <span>{snapshots.length} 份{selected.length > 0 ? ` · 已选 ${selected.length}/2` : ""}</span>
      </div>
      {snapshots.length === 0 ? (
        <p className="lab-empty">
          暂无快照。在实验室顶部点击「保存快照」即可记录当前参数与结果。
        </p>
      ) : (
        <div>
          {snapshots.map((snap) => (
            <div className="av-snap-row" key={snap.id}>
              <input
                type="checkbox"
                aria-label={`选择对比 ${snap.title}`}
                checked={selected.includes(snap.id)}
                onChange={() => toggle(snap.id)}
              />
              <div className="av-snap-meta">
                <strong>{snap.title}</strong>
                <small>
                  {snap.space}{snap.task ? ` / ${snap.task}` : ""} ·{" "}
                  {new Date(snap.createdAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}
                </small>
              </div>
              <div className="av-snap-links">
                <Link href={snap.restoreHref}>恢复实验 ↗</Link>
                <Link href={`/experiments/snapshots/${snap.id}`}>实验报告 ↗</Link>
                <Link href={`/ai-tutor?snapshotId=${snap.id}`}>问阿洛 ↗</Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {snapA && snapB && (
        <div className="av-diff-box">
          <div className="av-diff-head">
            <strong>双轮快照并排对比：{snapA.title} vs {snapB.title}</strong>
            <Link
              href={`/experiments/snapshots/${snapA.id}?compareWith=${snapB.id}`}
              style={{ fontSize: 13, textDecoration: "underline", textUnderlineOffset: 4 }}
            >
              生成对照实验报告 ↗
            </Link>
          </div>
          <table className="av-diff-table">
            <thead>
              <tr>
                <th>参数 / 指标</th>
                <th>快照 1</th>
                <th>快照 2</th>
                <th style={{ width: 72 }}>变化</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className={row.changed ? "av-diff-changed" : undefined}>
                  <td style={{ color: "#cfcfcf" }}>{row.label}</td>
                  <td>{row.left}</td>
                  <td>{row.right}</td>
                  <td>{row.changed ? "已变化" : "一致"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
