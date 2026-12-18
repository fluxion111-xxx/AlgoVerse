"use client";

import { useEffect, useMemo, useState, type RefObject } from "react";
import { pageReplacementEngine } from "@/lib/experiments/pageReplacement";
import { pagingPreset } from "@/lib/experiments/systemReuseCases";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import "./page-workbench.css";

const copy = {
  zh: { title: "页面置换", intro: "同一串页号，用三种策略处理。", simulation: "教学仿真 · 固定页框", hit: "命中", fault: "缺页", evicted: "淘汰页",
    cursor: "访问进度", prev: "上一步", next: "下一步", play: "自动播放", pause: "暂停", reset: "重置", frames: "页框数", input: "访问序列",
    confirm: "应用序列", invalid: "请输入 1 至 48 个页号，每个在 0–99 之间。", opt: "OPT 使用未来访问顺序，作为理论基线。", page: "当前访问" },
  en: { title: "Page replacement", intro: "Compare three policies on the same reference sequence.", simulation: "Teaching simulation · Fixed frame count", hit: "Hit", fault: "Fault", evicted: "Evicted page",
    cursor: "Reference progress", prev: "Previous", next: "Next", play: "Auto play", pause: "Pause", reset: "Reset", frames: "Frame count", input: "Page sequence",
    confirm: "Apply sequence", invalid: "Enter 1 to 48 page numbers between 0 and 99.", opt: "OPT uses future references. It is a theoretical baseline.", page: "Current page" },
};
const frameOptions = [1, 2, 3, 4, 5, 6, 7, 8];

export type PageControlPayload = { references?: number[]; frameCount?: number; cursor?: number };

export function PageWorkbench({ language, observation, lesson, controlRef }: {
  language: RoomLanguage;
  observation: RefObject<Record<string, string>>;
  lesson?: string;
  controlRef?: RefObject<((next: PageControlPayload) => void) | null>;
}) {
  const labels = copy[language];
  const sample = useMemo(() => pagingPreset(lesson) ?? pageReplacementEngine.preset(0), [lesson]);
  const [frameCount, setFrames] = useState(sample.frameCount);
  const [references, setReferences] = useState(sample.references);
  const [input, setInput] = useState(sample.references.join(" "));
  const [cursor, setCursor] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    if (!controlRef) return;
    controlRef.current = (next) => {
      setPlaying(false);
      setInvalid(false);
      const nextFrames = typeof next.frameCount === "number" && frameOptions.includes(next.frameCount) ? next.frameCount : frameCount;
      const nextRefs = Array.isArray(next.references) && next.references.length > 0 && next.references.length <= 48
        ? next.references.map((n) => Math.max(0, Math.min(99, Math.round(Number(n) || 0))))
        : references;
      if (typeof next.frameCount === "number" && frameOptions.includes(next.frameCount)) setFrames(nextFrames);
      if (Array.isArray(next.references) && next.references.length > 0) {
        setReferences(nextRefs);
        setInput(nextRefs.join(" "));
      }
      if (typeof next.cursor === "number" && Number.isFinite(next.cursor)) {
        setCursor(Math.max(0, Math.min(nextRefs.length, Math.round(next.cursor))));
      } else {
        setCursor(Math.min(1, nextRefs.length));
      }
    };
    return () => { controlRef.current = null; };
  }, [controlRef, frameCount, references]);
  const { policies } = useMemo(() => pageReplacementEngine.run({ ...sample, frameCount, references }), [sample, frameCount, references]);
  useEffect(() => {
    observation.current = { algorithm: "FIFO / LRU / OPT", processes: JSON.stringify({ references, frameCount }),
      playback: `${cursor}/${references.length}`, lastRun: JSON.stringify(policies.map(({ policy, steps }) => ({ policy, ...steps[cursor - 1] }))) };
  }, [policies, references, frameCount, cursor, observation]);
  useEffect(() => {
    if (!playing) return;
    if (cursor >= references.length) { setPlaying(false); return; }
    const timer = setTimeout(() => setCursor(cursor + 1), 710);
    return () => clearTimeout(timer);
  }, [cursor, playing, references.length]);
  function seek(step: number) { setPlaying(false); setCursor(step); }

  return <section className="paging-workbench" aria-label={labels.title} data-page-workbench>
    <section className="paging-stage">
      <p>{labels.simulation}</p><h2>{labels.title}</h2><p>{labels.intro}</p>
      <div className="paging-sequence">{references.map((page, index) => <button type="button" key={index} onClick={() => seek(index + 1)}
        aria-pressed={index === cursor - 1}>{page}</button>)}</div>
      {policies.map(({ policy, steps }) => {
        const current = steps[cursor - 1];
        return <section key={policy} className="paging-lane" data-policy={policy}>
          <h3>{policy}</h3>
          <div className="paging-frames">{Array.from({ length: frameCount }, (_, index) => <code key={index}
            data-signal={index === current?.slot ? (current.hit ? "hit" : "fault") : undefined}>{current?.frames[index] ?? "–"}</code>)}</div>
          <p>{labels.hit} <strong>{current?.hits ?? 0}</strong> · {labels.fault} <strong>{current?.faults ?? 0}</strong>
            {current?.evicted != null && <small>{labels.evicted} {current.evicted}</small>}</p>
        </section>;
      })}
      <div className="paging-playback">
        <button type="button" disabled={cursor < 1} onClick={() => seek(cursor - 1)}>{labels.prev}</button>
        <button type="button" disabled={cursor === references.length} onClick={() => seek(cursor + 1)}>{labels.next}</button>
        <button type="button" onClick={() => { if (!playing && cursor === references.length) setCursor(0); setPlaying(!playing); }}>
          {playing ? labels.pause : labels.play}</button>
        <input type="range" min={0} max={references.length} aria-label={labels.cursor} value={cursor} onChange={event => seek(Number(event.target.value))} />
        <output aria-live="polite">{cursor} / {references.length}</output>
      </div>
      <p>{labels.opt}</p>
    </section>
    <aside className="paging-controls">
      <label>{labels.frames}<select value={frameCount} onChange={event => { setFrames(Number(event.target.value)); setPlaying(false); }}>
        {frameOptions.map(value => <option key={value}>{value}</option>)}</select></label>
      <form onSubmit={event => {
        event.preventDefault();
        if (!/^\d{1,2}(?:[\s,，]+\d{1,2})*$/.test(input.trim())) { setInvalid(true); return; }
        const proposed = input.trim().split(/[\s,，]+/).map(Number);
        if (!pageReplacementEngine.validate({ ...sample, frameCount, references: proposed })) { setInvalid(true); return; }
        setReferences(proposed); setInvalid(false); seek(1);
      }}>
        <label>{labels.input}<textarea rows={3} maxLength={240} value={input} onChange={event => setInput(event.target.value)} /></label>
        <button type="submit">{labels.confirm}</button>
      </form>
      {invalid && <p role="alert">{labels.invalid}</p>}
      <button type="button" onClick={() => { setInput(sample.references.join(" ")); setFrames(sample.frameCount); setReferences(sample.references); setInvalid(false); seek(1); }}>{labels.reset}</button>
    </aside>
  </section>;
}
