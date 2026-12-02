"use client";
import { roomCopy } from "./roomCopy";
import { useState, useEffect, useRef } from "react";
import type { RoomObservation } from "@/lib/experiments/roomObservation";
import type { Language } from "./RoomShell";
const intents = [
  "guide",
  "hint",
  "debug",
  "hypothesis",
  "compare",
  "analyze",
  "diagnose",
] as const;
export function RoomTutor({
  language,
  room,
  task,
  native,
  topic,
  observe,
  close,
}: {
  language: Language;
  room: string;
  task?: string;
  native: boolean;
  topic?: string;
  observe: () => Promise<RoomObservation>;
  close: () => void;
}) {
  const copy = roomCopy[language];
  const en = language === "en",
    [mode, setMode] = useState("guide"),
    [question, ask] = useState(""),
    [sample, setSample] = useState<RoomObservation>(),
    [baseline, pin] = useState<RoomObservation>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [answer, reply] = useState<{
      answer: string;
      next: string;
      model: string;
    }>();
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    let active = true;
    observe()
      .then((v) => {
        if (active) setSample(v);
      })
      .catch(() => {
        if (active) fail("missingObservation");
      });
    return () => {
      active = false;
      abort.current?.abort();
    };
  }, [observe]);
  async function refresh(asBaseline = false) {
    const current = await observe();
    fail("");
    setSample(current);
    if (asBaseline) pin(current);
    return current;
  }
  async function send() {
    if (busy) return;
    wait(true);
    fail("");
    reply(undefined);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const snapshot = await refresh();
      const response = await fetch("/api/experiments/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          action: "room",
          room,
          task,
          native: native && task ? true : undefined,
          topic,
          intent: mode,
          question,
          language,
          observation: snapshot,
          baseline,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        fail(
          response.status === 401
            ? "signInRequired"
            : en
              ? "LibreChat request failed (" +
                response.status +
                "). " +
                (data.code || "")
              : data.message,
        );
        return;
      }
      reply(data);
    } catch {
      if (!controller.signal.aborted) fail("requestFailed");
    } finally {
      if (!controller.signal.aborted) wait(false);
    }
  }
  const missing = () => fail("missingObservation");
  return (
    <aside id="room-tutor" aria-label={copy.experimentTutor}>
      <header>
        <strong>{copy.experimentTutor}</strong>
        <button onClick={close} aria-label={copy.closeTutor}>
          ×
        </button>
      </header>
      <label>
        {copy.explore}
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          {intents.map((v) => (
            <option key={v} value={v}>
              {copy[v]}
            </option>
          ))}
        </select>
      </label>
      <label>
        {copy.questionOrPrediction}
        <textarea
          maxLength={300}
          value={question}
          onChange={(e) => ask(e.target.value)}
        />
      </label>
      <details>
        <summary>{copy.currentObservation}</summary>
        <pre data-observation>
          {sample
            ? JSON.stringify(sample.fields, null, 2)
            : copy.waitingForTheEngine}
        </pre>
      </details>
      <div>
        <button onClick={() => refresh().catch(missing)}>
          {copy.refreshObservation}
        </button>{" "}
        <button onClick={() => refresh(true).catch(missing)}>
          {copy.pinBaseline}
        </button>
      </div>
      {baseline && (
        <small>
          {copy.baselineCaptured}{" "}
          <button onClick={() => pin(undefined)}>{copy.clear}</button>
        </small>
      )}
      <button disabled={busy} onClick={send}>
        {busy ? copy.waiting : copy.sendWithCurrentData}
      </button>
      {error && (
        <p role="alert">
          {error === "requestFailed" ||
          error === "missingObservation" ||
          error === "signInRequired"
            ? copy[error]
            : error}
        </p>
      )}
      {answer && (
        <section aria-live="polite">
          <p>{answer.answer}</p>
          <p>{answer.next}</p>
          <small>{answer.model}</small>
        </section>
      )}
    </aside>
  );
}
