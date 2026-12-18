"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import type { LessonExercise } from "@/content/lessons/types";
import type { PracticeResult } from "@/lib/knowledgePractice";
import { counterexampleHref, matchCounterexample } from "@/lib/experiments/counterexamples";
import { gradeVariantExercise, type PracticeAlternative } from "@/lib/practiceVariants";
import { CounterexampleComposer } from "@/components/CounterexampleComposer";

type Props = {
  id: string;
  index?: number;
  topicId?: string;
  prompt: string;
  kind: LessonExercise["kind"];
  level: LessonExercise["level"];
  options?: readonly string[];
  saved?: boolean;
  submit: (previous: PracticeResult | null, form: FormData) => Promise<PracticeResult | null>;
  submitSwitched?: (previous: PracticeResult | null, form: FormData) => Promise<PracticeResult | null>;
  alternatives?: readonly PracticeAlternative[];
};

const FORMAT_LABELS: Record<LessonExercise["kind"], string> = {
  single: "单选",
  boolean: "判断",
  code: "代码阅读",
  multiple: "多选",
  integer: "计算",
  text: "填空",
};

function AnswerForm({
  id,
  index,
  topicId,
  prompt,
  kind,
  level,
  options,
  saved,
  sourceLabel,
  hiddenTopicId,
  hiddenExerciseId,
  submit,
  onReset,
  onSwitch,
  canSwitch,
}: {
  id: string;
  index?: number;
  topicId?: string;
  prompt: string;
  kind: LessonExercise["kind"];
  level: LessonExercise["level"];
  options?: readonly string[];
  saved?: boolean;
  sourceLabel?: string;
  hiddenTopicId?: string;
  hiddenExerciseId?: string;
  submit: (previous: PracticeResult | null, form: FormData) => Promise<PracticeResult | null>;
  onReset: () => void;
  onSwitch?: () => void;
  canSwitch: boolean;
}) {
  const [result, action, pending] = useActionState(submit, null);
  const [sent, setSent] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const multi = kind === "multiple";
  const counterexample = result && !result.correct ? matchCounterexample({ topicId, prompt }) : null;

  return (
    <form
      action={action}
      onSubmit={() => setSent(true)}
      className="lesson-exercise knowledge-exercise av-exercise-card"
      id={id}
      aria-busy={pending}
    >
      {hiddenTopicId && <input type="hidden" name="_topicId" value={hiddenTopicId} />}
      {hiddenExerciseId && <input type="hidden" name="_exerciseId" value={hiddenExerciseId} />}
      <fieldset disabled={pending}>
        <div className="av-exercise-meta">
          {index !== undefined && <span className="av-exercise-num">第 {index + 1} 题</span>}
          <span className="av-exercise-tag">{FORMAT_LABELS[kind]}</span>
          <span className="av-exercise-tag">{level}</span>
          {sourceLabel && <span className="av-exercise-tag av-exercise-tag-switched">{sourceLabel}</span>}
          {saved !== undefined && !sourceLabel && (
            <span className="av-exercise-status" data-saved={saved ? "correct" : "incorrect"}>
              {saved ? "最近一次答对" : "最近一次答错"}
            </span>
          )}
        </div>
        <legend className="av-exercise-prompt">{prompt}</legend>
        {options ? (
          <div className="av-exercise-options">
            {options.map((option, optionIdx) => (
              <label key={`${id}-${optionIdx}`} className="av-exercise-option">
                <input
                  type={multi ? "checkbox" : "radio"}
                  name={multi ? "choices" : "choice"}
                  value={optionIdx}
                  required={!multi}
                />
                <span>{option}</span>
              </label>
            ))}
          </div>
        ) : (
          <label className="lesson-answer-input av-exercise-input-row">
            <span>你的答案</span>
            <input
              type="text"
              name="choice"
              inputMode={kind === "integer" ? "numeric" : "text"}
              placeholder={kind === "integer" ? "请输入整数结果" : "请输入你的答案"}
              maxLength={80}
              required
              autoComplete="off"
            />
          </label>
        )}
        <div className="av-exercise-actions">
          <button className="av-pill-btn av-pill-primary" type="submit" disabled={pending}>
            {pending ? "正在判题…" : "提交答案"}
          </button>
          <button className="av-pill-btn av-pill-ghost" type="button" onClick={onReset}>
            重新作答
          </button>
          {canSwitch && onSwitch && (
            <button className="av-pill-btn av-pill-secondary" type="button" data-switch-question onClick={onSwitch}>
              换一道题
            </button>
          )}
        </div>
      </fieldset>

      {result ? (
        <div className="knowledge-exercise-result av-exercise-result" role="status" data-answer={result.correct ? "correct" : "incorrect"}>
          <strong>{result.correct ? "答对了" : "答错了"}</strong>
          {result.wrong && <p className="av-exercise-wrong">{result.wrong}</p>}
          <p>{result.explanation}</p>
          {result.review && (
            <a className="av-exercise-review-link" href={`#lesson-${result.review}`}>
              查看对应讲解 →
            </a>
          )}
        </div>
      ) : sent && !pending ? (
        <p className="av-exercise-hint" role="status">
          {multi ? "请至少选择一项。" : "请先填写答案。"}
        </p>
      ) : null}

      {counterexample && (
        <div className="av-exercise-counterexample" data-counterexample-card={counterexample.id}>
          <div className="av-exercise-ce-head">
            <strong>用实验验证 · {counterexample.title}</strong>
          </div>
          <p>{counterexample.misconception}</p>
          <div className="av-exercise-ce-actions">
            <Link
              className="av-pill-btn av-pill-primary"
              href={counterexampleHref(counterexample, { topicId, prompt })}
            >
              进入实验室 ↗
            </Link>
            <button
              type="button"
              className="av-pill-btn av-pill-secondary"
              onClick={() => setCustomOpen((v) => !v)}
            >
              {customOpen ? "收起" : "自定义反例"}
            </button>
          </div>
          {customOpen && (
            <div style={{ marginTop: 8 }}>
              <CounterexampleComposer topicId={topicId} initialPrompt={prompt} compact />
            </div>
          )}
        </div>
      )}
    </form>
  );
}

export function DeepExercise(props: Props) {
  const [attempt, setAttempt] = useState(0);
  const [activeAlt, setActiveAlt] = useState<PracticeAlternative | null>(null);
  const [seenKeys, setSeenKeys] = useState<string[]>(["__original__"]);

  const alternatives = props.alternatives ?? [];
  const canSwitch = alternatives.length > 0;

  function handleSwitch() {
    if (!alternatives.length) return;
    const currentKey = activeAlt ? activeAlt.key : "__original__";
    const unseen = alternatives.filter((item) => !seenKeys.includes(item.key) && item.key !== currentKey);
    if (unseen.length > 0) {
      const next = unseen[0];
      setActiveAlt(next);
      setSeenKeys((prev) => [...prev, next.key]);
      setAttempt((v) => v + 1);
      return;
    }
    // All alternatives seen: cycle cleanly back to original (if currently on an alternative) or first non-current alternative.
    if (activeAlt !== null) {
      setActiveAlt(null);
      setSeenKeys(["__original__"]);
      setAttempt((v) => v + 1);
    } else {
      const next = alternatives[0];
      setActiveAlt(next);
      setSeenKeys(["__original__", next.key]);
      setAttempt((v) => v + 1);
    }
  }

  const activeSubmit: Props["submit"] = !activeAlt
    ? props.submit
    : activeAlt.mode === "curriculum" && props.submitSwitched
      ? props.submitSwitched
      : async (_prev, form) =>
          activeAlt.mode === "variant" ? gradeVariantExercise(activeAlt, form.get("choice")) : null;

  return (
    <div className="lesson-exercise-sheet">
      <AnswerForm
        key={`${activeAlt?.key ?? "orig"}-${attempt}`}
        id={props.id}
        index={props.index}
        topicId={activeAlt?.sourceTopicId ?? props.topicId}
        prompt={activeAlt?.prompt ?? props.prompt}
        kind={activeAlt?.kind ?? props.kind}
        level={activeAlt?.level ?? props.level}
        options={activeAlt ? activeAlt.options : props.options}
        saved={activeAlt ? undefined : props.saved}
        sourceLabel={activeAlt?.sourceLabel}
        hiddenTopicId={activeAlt?.mode === "curriculum" ? activeAlt.sourceTopicId : undefined}
        hiddenExerciseId={activeAlt?.mode === "curriculum" ? activeAlt.exerciseId : undefined}
        submit={activeSubmit}
        onReset={() => setAttempt((v) => v + 1)}
        onSwitch={handleSwitch}
        canSwitch={canSwitch}
      />
    </div>
  );
}
