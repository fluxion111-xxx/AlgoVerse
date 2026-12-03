"use client";

import { useState } from "react";
import { readWindowRanks } from "@/lib/experiments/nativeDatabaseCases";

export type RankRow = { id: number; section: string; points: number; ordinal: number; rank: number; dense: number };

export function rankingRows(fields: string[], rows: unknown[][]): RankRow[] | undefined {
  const columns = ["id", "section", "points", "row_number", "rank", "dense_rank"].map(name => fields.indexOf(name));
  if (columns.some(index => index < 0)) return;
  return rows.slice(0, 48).flatMap(row => {
    const [id, section, points, ordinal, rank, dense] = columns.map(index => row[index]);
    return typeof id === "number" && typeof section === "string" && typeof points === "number" && typeof ordinal === "number" && typeof rank === "number" && typeof dense === "number" ? [{ id, section, points, ordinal, rank, dense }] : [];
  });
}

const copy = {
  zh: { title: "窗口排名", description: "每条记录保留一行。横条表示分数，右侧是 PostgreSQL 算出的三个名次。", group: "按组排名", all: "整体排名", value: "记录 2 的分数", edit: "更新并重算", none:"本次查询没有返回记录。", fields: "行号 / 名次 / 稠密名次" },
  en: { title: "Window ranks", description: "Each row survives the calculation. Bars show scores, with three PostgreSQL rankings alongside.", group: "Rank within sections", all: "Rank all rows", value: "Score for row 2", edit: "Update and recalculate", none:"This query returned no rows.", fields:"Row number / Rank / Dense rank" },
};

export function DatabaseRankGraph({ rows, perSection, language, run, busy }: {rows: RankRow[]; perSection?: boolean; language: "zh" | "en"; busy: boolean; run: (sql: string) => Promise<void>}) {
  const text = copy[language];
  const [score, setScore] = useState("89");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  async function compare(group: boolean, update = false) {
    setWorking(true); setError("");
    try {
      if (update) await run(`UPDATE public.scores SET points = ${Number(score)} WHERE id = 2`);
      await run(readWindowRanks(group));
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setWorking(false); }
  }
  const disabled = busy || working;
  return <section className="db-window" aria-label={text.title}>
    <h3>{text.title}</h3><p>{text.description}</p>
    <div className="db-actions">{[true, false].map(group => <button key={String(group)} type="button" disabled={disabled} aria-pressed={group === perSection} onClick={() => void compare(group)}>{group ? text.group : text.all}</button>)}
      <label>{text.value} <input type="number" value={score} min="0" max="100" step="1" onChange={event => setScore(event.target.value)} /></label><button type="button" disabled={disabled || !/^\d{1,3}$/.test(score) || Number(score)>100} onClick={() => void compare(perSection ?? true, true)}>{text.edit}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <p>{text.fields}</p>
    <ol aria-live="polite">{rows.map((row, index) => <li key={index} data-rank-id={row.id}>
      <code>{row.section} · #{row.id}</code><meter min="0" max={Math.max(100, row.points)} value={row.points} aria-label={String(row.points)} /><strong>{row.points}</strong><samp>{row.ordinal} / {row.rank} / {row.dense}</samp>
    </li>)}</ol>
    {!rows.length && <p>{text.none}</p>}
  </section>;
}
