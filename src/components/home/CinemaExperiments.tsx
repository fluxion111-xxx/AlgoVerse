"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { openExperimentQuestion } from "@/app/experiments/actions";
import { maxQuestionLength } from "@/lib/experimentCreator";
import { stableMergeLab } from "@/lib/experiments/curriculumAlgorithms";

const values = [2, 1, 2, 1];
const labels = ["A", "B", "C", "D"];
const x = (index: number) => 116 + index * 150;
const merge = stableMergeLab.run(stableMergeLab.preset(0)).metrics;
const outputs = {
  left: { order: merge.mergeStableIds.split("、").map(Number), inversions: merge.mergeStableReversed },
  right: { order: merge.mergeRightIds.split("、").map(Number), inversions: merge.mergeRightReversed },
};

export function CinemaMerge() {
  const [tie, setTie] = useState<"left" | "right">("left");
  const viz = useRef<HTMLDivElement>(null);
  const { order, inversions } = outputs[tie];

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animations = [...(viz.current?.querySelectorAll("path") ?? [])].map(path => {
      const length = path.getTotalLength();
      return path.animate([{ strokeDasharray: length, strokeDashoffset: length },
        { strokeDasharray: length, strokeDashoffset: 0 }], { duration: 600, easing: "ease-out" });
    });
    return () => animations.forEach(animation => animation.cancel());
  }, [tie]);

  function node(id: number, index: number, y: number) {
    return <g key={id}>
      <rect x={x(index) - 39} y={y - 24} width="78" height="48" rx="2" />
      <text x={x(index)} y={y + 7}>{values[id - 1]}<tspan fontSize="11" dy="7"> {labels[id - 1]}</tspan></text>
    </g>;
  }

  return <div className="merge-console">
    <div className="console-toolbar">
      <span>稳定归并</span>
      <div role="group" aria-label="同键规则" className="tie-switch">
        <button type="button" data-tie="left" aria-pressed={tie === "left"} onClick={() => setTie("left")}>先取左侧</button>
        <button type="button" data-tie="right" aria-pressed={tie === "right"} onClick={() => setTie("right")}>先取右侧</button>
      </div>
      <small>浏览器内真实执行</small>
    </div>
    <div className="merge-viz" id="merge-viz" ref={viz}>
      <svg viewBox="0 0 710 225" role="img" aria-label={`输入 2A、1B、2C、1D，输出 ${order.map(id => values[id - 1] + labels[id - 1]).join("、")}`}>
        <text className="label" x="39" y="50">输入</text><text className="label" x="39" y="181">输出</text>
        {order.map((id, i) => <path key={id} className={id > 2 ? "accent-path" : undefined}
          d={`M${x(id - 1)} 72 C${x(id - 1)} 141 ${x(i)} 121 ${x(i)} 151`} />)}
        {[1, 2, 3, 4].map((id, i) => node(id, i, 48))}{order.map((id, i) => node(id, i, 175))}
      </svg>
    </div>
    <div className="console-bottom">
      <p><span>同键逆序</span><strong id="merge-metric">{inversions} 对</strong></p>
      <p className="observation" role="status">{tie === "left" ? "同键记录保留原有次序。" : "同键记录改变了原有次序。"}</p>
      <a className="button" id="open-workbench" href="/experiments/lab/sorting">打开排序工作台</a>
    </div>
  </div>;
}

export function CinemaIdea({ ideas }: { ideas: string[] }) {
  const [error, submit, saving] = useActionState(openExperimentQuestion, "");
  const [idea, setIdea] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  return <form id="idea-form" action={submit} aria-busy={saving}>
    <label className="sr" htmlFor="idea">写下你的想法</label>
    <textarea ref={field} id="idea" name="question" maxLength={maxQuestionLength} required readOnly={saving}
      placeholder="例如，筛选位置会改变行数吗？" value={idea} onChange={event => setIdea(event.target.value)}
      aria-describedby={error ? "idea-error" : undefined} />
    {error && <p id="idea-error" role="alert">{error}</p>}
    <div className="idea-buttons">
      <button className="button pale" type="submit" disabled={saving}>{saving ? "正在创建…" : "带着想法去实验"}</button>
      <button id="inspiration" type="button" disabled={saving || !ideas.length} onClick={() => {
        const choices = ideas.length > 1 ? ideas.filter(text => text !== idea) : ideas;
        setIdea(choices[Math.floor(Math.random() * choices.length)]);
        field.current?.focus();
      }}>取一个灵感</button>
    </div>
  </form>;
}
