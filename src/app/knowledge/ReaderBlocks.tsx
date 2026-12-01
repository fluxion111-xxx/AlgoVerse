"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export function ReaderTabs({ tabs, title }: { tabs: { label: string; content: ReactNode }[]; title?: string }) {
  const [selected, setSelected] = useState(0);
  const groupId = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : event.key === "ArrowRight" ? (index + 1) % tabs.length
      : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : undefined;
    if (next === undefined) return;
    event.preventDefault();
    setSelected(next);
    buttons.current[next]?.focus();
  }
  return <div className="reader-tabs">
    <div role="tablist" aria-label={title || "代码选项"}>
      {tabs.map(({ label }, index) => <button key={index} ref={node => { buttons.current[index] = node; }}
        type="button" role="tab" id={groupId + "-tab-" + index} aria-selected={selected === index}
        tabIndex={selected === index ? 0 : -1} aria-controls={groupId + "-panel-" + index}
        onKeyDown={event => navigate(event, index)} onClick={() => setSelected(index)}>{label}</button>)}
    </div>
    {tabs.map(({ content }, index) => <div key={index} id={groupId + "-panel-" + index} role="tabpanel"
      aria-labelledby={groupId + "-tab-" + index} hidden={index !== selected}>{content}</div>)}
  </div>;
}

type Choice = { content: ReactNode; correct: boolean; explanation: string };

export function ReaderQuiz({ title, choices, multiple, id }: {
  title: string; choices: Choice[]; multiple: boolean; id?: string;
}) {
  const name = useId();
  const [selected, setSelected] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const correct = choices.some(choice => choice.correct) && choices.every((choice, index) => choice.correct === selected.includes(index));
  return <fieldset className="reader-quiz" id={id}>
    <legend>{title || "随堂自测"}</legend>
    <div className="reader-quiz-options">{choices.map(({ content }, index) => <label key={index}>
      <input type={multiple ? "checkbox" : "radio"} name={name} checked={selected.includes(index)} onChange={() => {
        setSubmitted(false);
        setSelected(current => multiple ? current.includes(index) ? current.filter(value => value !== index) : [...current, index] : [index]);
      }} />
      <span>{content}</span>
    </label>)}</div>
    {choices.some(choice => choice.correct) && <>
      <button type="button" disabled={!selected.length} onClick={() => setSubmitted(true)}>查看答案</button>
      {submitted && <div role="status">
        <strong>{correct ? "答对了。" : "再看一下解析。"}</strong>
        <ul>{choices.filter((choice, index) => choice.correct || selected.includes(index)).map((choice, index) =>
          choice.explanation && <li key={index}>{choice.explanation}</li>)}</ul>
      </div>}
    </>}
  </fieldset>;
}
