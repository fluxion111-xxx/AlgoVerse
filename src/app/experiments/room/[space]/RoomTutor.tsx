"use client";
import { roomCopy } from "./roomCopy";
import { useState, useEffect, useRef } from "react";
import type { RoomObservation } from "@/lib/experiments/roomObservation";
import { compareLiveResults, parseLiveRoomCommand, type LiveRoomAdapter, type LiveRoomPlan } from "@/lib/experiments/liveRoom";
import type { Language } from "./RoomShell";
import type { GuideContext } from "@/lib/experiments/onboarding";
import { guideCopy } from "./guideCopy";
import { WorkbenchIcon } from "@/components/experiments/WorkbenchIcon";

type Turn = { question: string; answer: string };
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
  inquiry,
  observe,
  execute,
  guidePrompt,
  close,
}: {
  language: Language;
  room: string;
  task?: string;
  native: boolean;
  topic?: string;
  inquiry?: string;
  observe: LiveRoomAdapter["readState"];
  execute?: LiveRoomAdapter["execute"];
  guidePrompt?: { question: string; context?: GuideContext };
  close: () => void;
}) {
  const copy = roomCopy[language];
  const [dialogue, remember] = useState<Turn[]>([]);
  const en = language === "en",
    [mode, setMode] = useState("guide"),
    [question, ask] = useState(""),
    [sample, setSample] = useState<RoomObservation>(),
    [baseline, pin] = useState<RoomObservation>(),
    [proposal, propose] = useState<{ plan: LiveRoomPlan; before: RoomObservation; question: string }>(),
    [notice, setNotice] = useState(""),
    [evidence, setEvidence] = useState<ReturnType<typeof compareLiveResults>>([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [answer, reply] = useState<{
      answer: string;
      next: string;
      model: string;
    }>();
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    if (guidePrompt) { ask(guidePrompt.question); setMode(guidePrompt.context?.issue ? "debug" : "guide"); }
  }, [guidePrompt]);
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
  async function askModel(action: "room" | "room-plan", current: RoomObservation, controller: AbortController,
    intent: string, prompt: string, previous?: RoomObservation) {
    const response = await fetch("/api/experiments/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({ action, room, task, native: native && task ? true : undefined, topic, inquiry, intent, question: prompt,
        language, observation: current, baseline: previous, guide: guidePrompt?.context,
        dialogue: dialogue.slice(-3).map((turn) => ({ question: turn.question.slice(0, 300), answer: turn.answer.slice(0, 700) })) }),
    });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 401) fail("signInRequired");
      else if (data.code === "credential_missing") fail("modelCredentialsMissing");
      else fail(en ? `LibreChat request failed (${response.status}).` : data.message);
      return;
    }
    return data;
  }
  async function work(operation: (controller: AbortController) => Promise<void>) {
    if (busy) return;
    wait(true);
    fail("");
    reply(undefined);
    const controller = new AbortController();
    abort.current = controller;
    try {
      await operation(controller);
    } catch {
      if (!controller.signal.aborted) fail("requestFailed");
    } finally {
      if (!controller.signal.aborted) wait(false);
    }
  }
  const send = () => work(async (controller) => {
    const data = await askModel("room", await refresh(), controller, mode, question, baseline);
    if (data) { reply(data); remember((turns) => [...turns.slice(-7), { question, answer: data.answer }]); }
  });
  const makePlan = () => work(async (controller) => {
    propose(undefined);
    setNotice("");
    const before = await refresh();
    const data = await askModel("room-plan", before, controller, "guide", question);
    if (!data) return;
    const command = parseLiveRoomCommand(room, data.command);
    if (command) propose({ plan: { purpose: data.purpose, command }, before, question });
    else setNotice(data.purpose);
  });
  const apply = () => work(async (controller) => {
    if (!proposal || !execute) return;
    const { plan, before, question: prompt } = proposal;
    propose(undefined);
    setNotice("");
    let after;
    try { after = await execute(plan.command, before.fields.revision); }
    catch {
      await observe().then(setSample).catch(() => {});
      fail(copy.liveRunFailed);
      return;
    }
    if (controller.signal.aborted) return;
    setSample(after);
    if (plan.command.kind === "program" && plan.command.mode === "edit") {
      setNotice(copy.programEditApplied);
      setEvidence([]);
      setMode("guide");
      return;
    }
    pin(baseline ?? before);
    setEvidence(compareLiveResults(baseline ?? before, after));
    setMode("compare");
    setNotice(copy.liveRunFinished);
    const data = await askModel("room", after, controller, "compare", prompt, baseline ?? before);
    if (data) { reply(data); remember((turns) => [...turns.slice(-7), { question: prompt, answer: data.answer }]); }
  });
  const missing = () => fail("missingObservation");
  return (
    <aside id="room-tutor" aria-label={copy.experimentTutor} onKeyDown={(event) => { if (event.key === "Escape") close(); }}>
      <header>
        <strong>{copy.experimentTutor}</strong>
        <button type="button" className="room-icon-control" onClick={close} aria-label={copy.closeTutor} title={copy.closeTutor}>
          <WorkbenchIcon icon="x" width={17} />
        </button>
      </header>
      {guidePrompt?.context && <p className="room-tutor-step">{guideCopy[language].title} · {guideCopy[language].steps[guidePrompt.context.step][0]}</p>}
      {dialogue.length > (answer ? 1 : 0) && <details><summary>{en ? "Earlier in this experiment" : "本实验的对话"}</summary>
        {dialogue.slice(0, answer ? -1 : undefined).map((turn, index) => <div key={index}><p>{turn.question}</p><p>{turn.answer}</p></div>)}
      </details>}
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
      </details>
      <button className="room-primary-action" disabled={busy} onClick={send}>
        {busy ? copy.waiting : copy.sendWithCurrentData}
      </button>
      {execute && (
        <section className="room-live-controls">
          <button type="button" disabled={busy || !question.trim()} onClick={makePlan}>{copy.proposeLiveRun}</button>
          {proposal && (
            <div>
              <p>{proposal.plan.purpose}</p>
              <pre data-live-plan>{proposal.plan.command.kind === "program" && proposal.plan.command.source
                ? proposal.plan.command.source : JSON.stringify(proposal.plan.command, null, 2)}</pre>
              <button type="button" className="room-primary-action" disabled={busy} onClick={apply}>{proposal.plan.command.kind === "program" && proposal.plan.command.mode === "edit" ? copy.applyProgramEdit : copy.applyLiveRun}</button>{" "}
              <button type="button" disabled={busy} onClick={() => propose(undefined)}>{copy.clear}</button>
            </div>
          )}
          {notice && <p role="status">{notice}</p>}
          {evidence.length > 0 && <details>
            <summary>{copy.measuredComparison}</summary>
            <dl data-live-evidence>
              {evidence.map(({ field, previous, current }) => (
                <div key={field}>
                  <dt>{copy.resultFields[field]}</dt>
                  <dd><pre>{copy.beforeRun}{"\n"}{previous ?? "—"}{"\n"}{copy.afterRun}{"\n"}{current ?? "—"}</pre></dd>
                </div>
              ))}
            </dl>
          </details>}
        </section>
      )}
      {error && (
        <p role="alert">
          {error === "requestFailed" ||
          error === "missingObservation" ||
          error === "modelCredentialsMissing" ||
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
