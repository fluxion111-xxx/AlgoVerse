"use client";

import { useEffect, useState, type RefObject } from "react";
import { parseCyk, parseCykInput } from "@/lib/studios/cyk";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import "./cyk-workbench.css";

const grammarSample = "S -> AX | AB\nX -> SB\nA -> a\nB -> b";
const copy = {
  zh: { title: "CYK 推导表", engine: "真实算法计算", subtitle: "先看单个字符，再合并相邻片段。", accepted: "能由 S 推导", rejected: "无法由 S 推导",
    previous: "缩短一层", next: "展开一层", sample: "示例输入", text: "输入串", grammar: "编辑文法", run: "重新计算", empty: "没有产生式能推导此片段。",
    error: "请检查文法是否符合乔姆斯基范式。输入串最多 24 字。", rules: "可用产生式", result: "当前计算", span: "片段" },
  en: { title: "CYK derivation chart", engine: "Algorithm computation", subtitle: "Start with single symbols and combine adjacent spans.", accepted: "Derivable from S", rejected: "Not derivable from S",
    previous: "Shorter spans", next: "Longer spans", sample: "Sample input", text: "Input string", grammar: "Edit grammar", run: "Recompute", empty: "No production derives this span.",
    error: "Use Chomsky normal form and an input of up to 24 symbols.", rules: "Matching productions", result: "Current computation", span: "Span" },
};

function calculate(grammar: string, input: string) {
  const source = JSON.stringify({ grammar, input });
  return { ...parseCyk(source), ...parseCykInput(source) };
}

export function CykWorkbench({ language, observation }: {
  language: RoomLanguage; observation: RefObject<Record<string, string>>;
}) {
  const labels = copy[language];
  const [grammar, setGrammar] = useState(grammarSample);
  const [input, setInput] = useState("aabb");
  const [record, setRecord] = useState(() => calculate(grammarSample, "aabb"));
  const [invalid, setInvalid] = useState(false);
  const [level, setLevel] = useState(1);
  const [cell, setCell] = useState({ length: 1, start: 0 });
  const substring = record.input.slice(cell.start, cell.start + cell.length);
  const variables = record.table[cell.length - 1]?.[cell.start] ?? [];
  const proof = record.rules.flatMap(([head, , rhs]) => {
    if (!variables.includes(head)) return [];
    if (cell.length === 1) return rhs === substring ? [`${head} → ${rhs}`] : [];
    for (let prefix = 1; prefix < cell.length; prefix++) {
      const left = record.table[prefix - 1]?.[cell.start];
      const right = record.table[cell.length - prefix - 1]?.[cell.start + prefix];
      if (left?.includes(rhs[0]) && right?.includes(rhs[1])) return [`${head} → ${rhs} · ${substring.slice(0, prefix)} + ${substring.slice(prefix)}`];
    }
    return [];
  });
  useEffect(() => {
    observation.current = { status: invalid ? "invalid draft" : "ready", code: record.grammar,
      syntax: JSON.stringify({ input: record.input, accepted: record.accepted, visibleLength: level,
        currentCell: { substring, variables, proof } }).slice(0, 2200) };
  }, [record, level, cell, invalid, observation]); // The selected cell and result determine the associated evidence.

  function run(next: string) {
    try {
      const result = calculate(grammar, next);
      setRecord(result); setInvalid(false);
      setLevel(Math.min(1, result.table.length)); setCell({ length: 1, start: 0 });
    } catch { setInvalid(true); }
  }
  function reveal(length: number) {
    setLevel(length);
    setCell({ length, start: 0 });
  }
  return <section className="cyk-workspace" aria-label={labels.title} data-cyk-workbench>
    <section className="cyk-stage">
      <p>{labels.engine} · OpenDSA OpenFLAP</p>
      <h2>{labels.title}</h2><p>{labels.subtitle}</p>
      <div className="cyk-layers">
        {record.table.slice(0, level).map((row, index) => <div className="cyk-layer" key={index}>
          <small aria-label={labels.span}>{index + 1}</small>
          {row.map((heads, start) => <button type="button" key={start}
            aria-pressed={cell.length === index + 1 && cell.start === start} data-derived={heads.length > 0}
            onClick={() => setCell({ length: index + 1, start })}>
            <code>{record.input.slice(start, start + index + 1)}</code><strong>{heads.join(", ") || "∅"}</strong>
          </button>)}
        </div>)}
        {record.table.length === 0 && <output>{record.accepted ? labels.accepted : labels.rejected} · ε</output>}
      </div>
      <div className="cyk-steps">
        <button type="button" disabled={level <= 1} onClick={() => reveal(level - 1)}>{labels.previous}</button>
        <button type="button" disabled={level >= record.table.length} onClick={() => reveal(level + 1)}>{labels.next}</button>
        <output aria-live="polite">{level} / {record.table.length} {level === record.table.length && (record.accepted ? labels.accepted : labels.rejected)}</output>
      </div>
      {record.table.length > 0 && <div aria-label={labels.rules}><h3>{labels.rules} · <code>{substring}</code></h3>
        {proof.length ? <ul>{proof.map((item, index) => <li key={index}><code>{item}</code></li>)}</ul> : <p>{labels.empty}</p>}
      </div>}
    </section>
    <aside className="cyk-controls">
      <p>{labels.sample}</p>
      <div className="cyk-steps">{["aabb", "abab", "aaabbb"].map(text => <button type="button" key={text}
        onClick={() => { setInput(text); run(text); }}>{text}</button>)}</div>
      <form onSubmit={event => { event.preventDefault(); run(input); }}>
        <label>{labels.text}<input value={input} maxLength={24} onChange={event => setInput(event.target.value)} /></label>
        <details><summary>{labels.grammar}</summary><textarea aria-label={labels.grammar} rows={6} maxLength={1400}
          value={grammar} onChange={event => setGrammar(event.target.value)} /></details>
        <button type="submit">{labels.run}</button>
      </form>
      {invalid && <p role="alert">{labels.error}</p>}
      <p>{labels.result} <code>{record.input || "ε"}</code></p>
    </aside>
  </section>;
}
