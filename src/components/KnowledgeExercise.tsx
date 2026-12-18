"use client";

import { useActionState } from "react";
import Link from "next/link";
import type { PracticeResult } from "@/lib/knowledgePractice";
import { counterexampleHref, matchCounterexample } from "@/lib/experiments/counterexamples";

export function KnowledgeExercise({ id, topicId, prompt, options, submit }: {
  id: string;
  topicId?: string;
  prompt: string;
  options: readonly string[];
  submit: (previous: PracticeResult | null, form: FormData) => Promise<PracticeResult | null>;
}) {
  const [result, action, pending] = useActionState(submit, null);
  const counterexample = result && !result.correct ? matchCounterexample({ topicId, prompt }) : null;
  return <form action={action} className="knowledge-exercise" aria-busy={pending}>
    <fieldset disabled={pending}>
      <legend>{prompt}</legend>
      {options.map((option, index) => <label key={option} htmlFor={`${id}-${index}`}>
        <input id={`${id}-${index}`} type="radio" name="choice" value={index} required /> <span>{option}</span>
      </label>)}
      <button className="catalog-jump" type="submit">{pending ? "正在判题…" : "提交答案"}</button>
    </fieldset>
    <p className="knowledge-exercise-result" role="status" data-answer={result ? result.correct ? "correct" : "incorrect" : undefined}>
      {result && <><strong>{result.correct ? "答对了。" : "再想想。"}</strong> <span>{result.explanation}</span></>}
    </p>
    {counterexample && (
      <div
        data-counterexample-card={counterexample.id}
        style={{
          marginTop: 12,
          padding: "12px 14px",
          border: "1px solid #3a3a3a",
          background: "#161616",
          display: "grid",
          gap: 6,
          fontSize: 13,
          lineHeight: 1.55,
        }}
      >
        <strong style={{ color: "#f5f5f5" }}>用反例实验推翻错误直觉 · {counterexample.title}</strong>
        <span style={{ color: "#bdbdbd" }}>{counterexample.misconception}</span>
        <div>
          <Link
            href={counterexampleHref(counterexample, { topicId, prompt })}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              marginTop: 4,
              padding: "6px 12px",
              background: "#f5f5f5",
              color: "#101010",
              fontWeight: 500,
              textDecoration: "none",
            }}
          >
            前往实验室验证反例 ↗
          </Link>
        </div>
      </div>
    )}
  </form>;
}
