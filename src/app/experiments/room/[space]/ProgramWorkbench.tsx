"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { cpp } from "@codemirror/lang-cpp";
import { python } from "@codemirror/lang-python";
import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { WorkbenchIcon } from "@/components/experiments/WorkbenchIcon";
import { programLanguages, programSourceLimit, programStdinLimit, type ProgramLanguage, type ProgramMode, type ProgramResult } from "@/lib/experiments/programRunner";
import { runBrowserPython } from "@/lib/experiments/browserPythonRunner";
import type { ProgramCommand } from "@/lib/experiments/liveRoom";
import type { RoomObservation } from "@/lib/experiments/roomObservation";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import type { PracticeAdapter } from "@/lib/experiments/practiceFiles";
import { programCopy } from "./programCopy";
import { nativePrograms, tracedExercise } from "@/lib/experiments/nativePrograms";
import { programFoundation, type TraceView } from "@/lib/experiments/programFoundations";
import { ProgramTraceScene } from "./ProgramTraceScene";
import { ProgramLessonEvidence } from "./ProgramLessonEvidence";
import "./program-workbench.css";

const starter = {
  python: `def total(values, index=0):
    if index == len(values):
        return 0
    return values[index] + total(values, index + 1)

numbers = [2, 4, 6]
result = total(numbers)
print(result)
`,
  c: `#include <stdio.h>

void add(int *value, int amount) {
    *value += amount;
}

int main(void) {
    int score = 7;
    add(&score, 5);
    printf("%d\\n", score);
    return 0;
}
`,
  cpp: `#include <iostream>
#include <vector>

int total(const std::vector<int>& values) {
    int sum = 0;
    for (int value : values) {
        sum += value;
    }
    return sum;
}

int main() {
    std::vector<int> numbers{2, 4, 6};
    std::cout << total(numbers) << '\\n';
}
`,
};
const names = { python: "Python", c: "C", cpp: "C++" };
const filenames = { python: "program.py", c: "program.c", cpp: "program.cpp" };
const engines = { python: "CPython 3.11", c: "Clang 14 / GDB", cpp: "Clang 14 / GDB" };
const markLine = StateEffect.define<number>();
const highlightLine = StateField.define({
  create: () => Decoration.none,
  update(range, transaction) {
    range = range.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (!effect.is(markLine)) continue;
      return effect.value > 0 && effect.value <= transaction.newDoc.lines
        ? Decoration.set([Decoration.line({ class: "program-current-line" }).range(transaction.newDoc.line(effect.value).from)])
        : Decoration.none;
    }
    return range;
  },
  provide: (field) => EditorView.decorations.from(field),
});
const ink = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.keyword, color: "#f1f1f1", fontWeight: "700" },
  { tag: [tags.string, tags.number, tags.bool], color: "#ccc", fontStyle: "italic" },
  { tag: tags.comment, color: "#999" },
  { tag: [tags.variableName, tags.typeName, tags.operator], color: "#e1e1e1" },
]));
const compilerExtensions = [cpp(), highlightLine, ink];
const pythonExtensions = [python(), highlightLine, ink];
const editorTheme = EditorView.theme({}, { dark: true });
const resultChannels = ["output", "error", "diagnostics"] as const;
type Channel = typeof resultChannels[number];
type Failure = "ready" | "stopped" | "unavailable" | "local-only" | "busy" | "invalid";
type State = {
  language: ProgramLanguage; drafts: Record<ProgramLanguage, string>; stdin: string; revision: number;
  busy: boolean; mode?: ProgramMode; failure: Failure; result?: ProgramResult; step: number; prediction?: string;
};
export type ProgramRestorePayload = {
  language?: ProgramLanguage;
  code?: string;
  stdin?: string;
  drafts?: Partial<Record<ProgramLanguage, string>>;
};
export type ProgramAdapter = {
  read: () => RoomObservation;
  execute: (command: ProgramCommand, revision: string) => Promise<RoomObservation>;
  restoreState?: (next: ProgramRestorePayload) => void;
};

function errorKey(value: unknown): Failure {
  return value === "local-only" || value === "busy" || value === "invalid" ? value : "unavailable";
}

export default function ProgramWorkbench({ language, guide, closeGuide, adapter, lesson, active, practice }: {
  language: RoomLanguage; guide: boolean; closeGuide: () => void; adapter: RefObject<ProgramAdapter | null>; lesson?: string; active: boolean;
  practice?: RefObject<PracticeAdapter | null>;
}) {
  const copy = programCopy[language];
  const exercise = tracedExercise(lesson, Boolean(practice));
  const metadata = nativePrograms.find(item => item.id === lesson);
  const [state, write] = useState<State>(() => ({
    language: exercise?.language ?? "python",
    drafts: exercise ? { ...starter, [exercise.language]: exercise.variants[0].source } : starter,
    stdin: exercise?.variants[0].stdin ?? "", revision: 0, busy: false, failure: "ready", step: 0,
  }));
  const live = useRef(state);
  const initialDraft = useRef(state);
  const request = useRef<AbortController | null>(null);
  const editor = useRef<EditorView | null>(null);
  const [channel, setChannel] = useState<Channel>("output");
  const [frameIndex, setFrame] = useState(0);
  const [inspection, setInspection] = useState<"variables" | "memory">("variables");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(2);
  const [viewChoice, chooseView] = useState<TraceView>();
  const [baseline, pinBaseline] = useState<{ language: ProgramLanguage; result: ProgramResult }>();
  const source = state.drafts[state.language];
  const themeLanguage = exercise?.language === state.language;
  const guidedLesson = lesson && themeLanguage && exercise?.variants.some(variant => variant.source === source) ? lesson : undefined;
  const sceneTitle = metadata && (!practice || guidedLesson) ? (language === "en" ? metadata.english : metadata.title) : undefined;
  const present = state.result?.steps[state.step];
  const frame = present?.frames[frameIndex];
  const vars = frame?.variables ?? [];
  const preferredView = programFoundation(practice ? guidedLesson : lesson)?.view
    ?? (lesson === "c-string-terminator" || lesson === "c-struct-array-stride" ? "cells"
      : lesson === "cpp-scope-destruction" || lesson === "cpp-virtual-dispatch" || lesson === "python-exception-unwind" ? "calls"
      : present?.frames.some(item => item.variables.some(variable => variable.target)) || lesson?.startsWith("python-nested") || lesson === "python-rebind-mutate" ? "references"
      : present && present.frames.length > 1 ? "calls" : "values");
  // Match frames by depth from the caller, including recursive invocations.
  const previous = state.result?.steps[state.step - 1];
  const priorFrame = present && previous?.frames[previous.frames.length - present.frames.length + frameIndex];
  const priorVariables = priorFrame?.name === frame?.name ? priorFrame?.variables ?? [] : [];
  const priorValues = new Map(priorVariables.map(item => [item.name, item.value]));
  const addresses = present?.frames.flatMap((stackFrame) => stackFrame.variables.filter(({ address, target }) => address || target)) ?? [];
  const canSend = source.trim() && source.length <= programSourceLimit && !state.busy;
  const stepCount = state.result?.steps.length ?? 0;
  const matchedBaseline = baseline?.language === state.language ? baseline.result : undefined;
  const labels = language === "en" ? {
    stage: "Execution diagram", code: "Source and input", input: "Sample input", ready: "Choose a value, then trace the code.",
    call: "Function", result: "Output after running", play: "Auto play", pause: "Pause", model: "Live execution",
    pin: "Keep result A", compare: "Compare runs", prediction: "What output do you expect?", variants: "Experiment inputs",
    traceWait: "The next run will draw its call stack here.", same: "Same stdout", changed: "Different stdout",
  } : {
    stage: "执行图", code: "源码与输入", input: "示例输入", ready: "改一个值，再逐步运行。",
    call: "函数", result: "运行后看输出", play: "自动播放", pause: "暂停", model: "真实执行",
    pin: "保留结果 A", compare: "对照两次运行", prediction: "你预计会输出什么？", variants: "实验输入",
    traceWait: "运行后在这里看调用栈。", same: "输出相同", changed: "输出不同",
  };

  const update = useCallback((patch: Partial<State>) => {
    live.current = { ...live.current, ...patch, revision: live.current.revision + 1 };
    write(live.current);
  }, []);
  useEffect(() => {
    if (!practice) return;
    function load(next: Pick<State, "language" | "drafts" | "stdin">) {
      if (live.current.busy) throw Error("Stop the running program first");
      update({ ...next, step: 0, failure: "ready", result: undefined, mode: undefined, prediction: undefined });
      setPlaying(false);
      setFrame(0);
      setChannel("output");
      pinBaseline(undefined);
      setEditing(true);
    }
    practice.current = {
      read() {
        const { language, drafts, stdin, result } = live.current;
        return { language, drafts, stdin, result: result && {
          engine: result.engine, state: result.state, stdout: result.stdout, stderr: result.stderr, sampledSteps: result.steps.length,
        } };
      },
      restore(data) {
        const file = data as Partial<State> | null;
        if (!file || !file.language || !programLanguages.includes(file.language) ||
            typeof file.stdin !== "string" || [...file.stdin].length > programStdinLimit ||
            !file.drafts || !programLanguages.every(key => typeof file.drafts?.[key] === "string" && [...file.drafts[key]].length <= programSourceLimit)) {
          throw Error("Invalid program practice file");
        }
        load({ language: file.language, drafts: file.drafts, stdin: file.stdin });
      },
      reset: () => {
        const { language, drafts, stdin } = initialDraft.current;
        load({ language, drafts, stdin });
      },
    };
    return () => { practice.current = null; };
  }, [practice, update]);
  function choose(next: ProgramLanguage) {
    if (next === live.current.language) return;
    update({ language: next, result: undefined, failure: "ready", step: 0, mode: undefined });
    setFrame(0); setChannel("output");
    setPlaying(false);
  }
  function changeCode(value: string) {
    const current = live.current;
    if (current.busy || current.drafts[current.language] === value) return;
    update({ drafts: { ...current.drafts, [current.language]: value }, result: undefined, failure: "ready", step: 0, mode: undefined });
    setFrame(0);
    setPlaying(false);
  }
  const run = useCallback(async (mode: ProgramMode, replacement?: string) => {
    const current = live.current;
    const draft = replacement ?? current.drafts[current.language];
    if (current.busy || !draft.trim() || draft.length > programSourceLimit) throw Error("Program is busy or invalid");
    const abort = new AbortController();
    request.current = abort;
    update({ busy: true, mode, drafts: { ...current.drafts, [current.language]: draft }, result: undefined, failure: "ready", step: 0 });
    setFrame(0); setChannel("output"); setPlaying(false);
    try {
      const isLocalHost = typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
      let result: ProgramResult | undefined;

      if (current.language === "python" && !isLocalHost) {
        result = await runBrowserPython({ language: "python", mode, source: draft, stdin: current.stdin }, abort.signal);
      } else {
        const response = await fetch("/api/experiments/program", { method: "POST", headers: { "Content-Type": "application/json" }, signal: abort.signal,
          body: JSON.stringify({ language: current.language, mode, source: draft, stdin: current.stdin }) });
        const body = await response.json();
        if (request.current !== abort) return;
        if (!response.ok) {
          const failure = errorKey(body.error);
          if (current.language === "python" && (failure === "local-only" || failure === "unavailable")) {
            result = await runBrowserPython({ language: "python", mode, source: draft, stdin: current.stdin }, abort.signal);
          } else {
            update({ failure });
            return;
          }
        } else {
          result = body as ProgramResult;
        }
      }

      if (request.current !== abort || !result) return;
      if (result.state === "compile-error" || result.state === "runner-error") setChannel("diagnostics");
      else if (result.state === "runtime-error" && result.stderr) setChannel("error");
      else if (mode === "compile" && result.diagnostics) setChannel("diagnostics");
      update({ result });
    } catch {
      if (!abort.signal.aborted) update({ failure: "unavailable" });
    } finally {
      if (request.current === abort) { request.current = null; update({ busy: false }); }
    }
  }, [update]);

  useEffect(() => {
    if (!active || !exercise) return;
    // Only the local, shipped example starts automatically. Edited code always
    // needs an explicit run. Cancelling the timer also covers Strict Mode.
    const timer = setTimeout(() => {
      if (live.current.revision === 0) void run("debug");
    }, 80);
    return () => clearTimeout(timer);
  }, [active, exercise, run]);

  const read = useCallback((): RoomObservation => {
    const state = live.current;
    const { result, language, step } = state;
    const draft = state.drafts[language];
    const measured = result?.steps[step];
    return { room: "programming", fields: {
      language, ...(lesson && exercise?.language === language && exercise.variants.some(variant => variant.source === draft) && {lesson}), source: draft.length <= 2600 ? draft : draft.slice(0, 2600) + "\n[preview truncated]", revision: String(state.revision),
      status: state.busy ? "running" : result?.state ?? state.failure,
      controls: JSON.stringify({ language, actions: ["compile", "run", "debug", "edit"], sourceLength: draft.length, prediction: state.prediction }),
      engine: result?.engine || engines[language],
      ...(result && { lastOutput: result.stdout.slice(0, 2800), diagnostics: [result.diagnostics, result.stderr].filter(Boolean).join("\n").slice(0, 2800) }),
      ...(measured && { step: `${step + 1}/${result?.steps.length}`, line: String(measured.line), frames: JSON.stringify(measured.frames.slice(0, 4).map((frame) => ({ name: frame.name, line: frame.line,
        variables: frame.variables.slice(0, 3).map((variable) => ({ name: variable.name, value: variable.value.slice(0, 90), address: variable.address, target: variable.target })) }))) }),
    } };
  }, [lesson, exercise]);
  useEffect(() => {
    adapter.current = {
      read,
      async execute(command, revision) {
        if (revision !== String(live.current.revision) || command.language !== live.current.language || live.current.busy) throw Error("Program changed after review");
        if (command.mode === "edit" && command.source) {
          update({ drafts: { ...live.current.drafts, [command.language]: command.source }, result: undefined, step: 0, failure: "ready", mode: undefined });
          setFrame(0); setChannel("output"); setEditing(true); setPlaying(false);
        } else if (command.mode !== "edit") await run(command.mode, command.source);
        return read();
      },
      restoreState(next) {
        if (live.current.busy && request.current) {
          request.current.abort();
          request.current = null;
        }
        const targetLang = next.language && programLanguages.includes(next.language) ? next.language : live.current.language;
        const mergedDrafts = { ...live.current.drafts };
        if (next.drafts) {
          for (const lang of programLanguages) {
            const val = next.drafts[lang];
            if (typeof val === "string" && [...val].length <= programSourceLimit) mergedDrafts[lang] = val;
          }
        }
        if (typeof next.code === "string" && [...next.code].length <= programSourceLimit) {
          mergedDrafts[targetLang] = next.code;
        }
        const nextStdin = typeof next.stdin === "string" && [...next.stdin].length <= programStdinLimit
          ? next.stdin
          : live.current.stdin;
        update({ busy: false, language: targetLang, drafts: mergedDrafts, stdin: nextStdin, result: undefined, step: 0, failure: "ready", mode: undefined });
        setFrame(0);
        setChannel("output");
        setEditing(true);
        setPlaying(false);
      },
    };
    return () => { adapter.current = null; request.current?.abort(); };
  }, [adapter, read, run, update]);
  useEffect(() => {
    const view = editor.current;
    if (!view || !editing) return;
    const line = frame?.line ?? present?.line ?? 0;
    const effects = [markLine.of(line)];
    if (line > 0 && line <= view.state.doc.lines) view.dispatch({ effects: [...effects, EditorView.scrollIntoView(view.state.doc.line(line).from, { y: "nearest" })] });
    else view.dispatch({ effects });
  }, [frame?.line, present?.line, state.language, editing]);

  useEffect(() => {
    if (!active || !playing || state.busy || stepCount < 2) return;
    const timer = setInterval(() => {
      const step = live.current.step + 1;
      if (step >= stepCount) { setPlaying(false); return; }
      update({ step });
      setFrame(0);
    }, 1000 / playbackRate);
    return () => clearInterval(timer);
  }, [active, playing, state.busy, stepCount, update, playbackRate]);

  const editorExtensions = useMemo(() => [...(state.language === "python" ? pythonExtensions : compilerExtensions),
    EditorView.contentAttributes.of({ "aria-label": copy.editor })], [copy.editor, state.language]);
  function move(index: number) { update({ step: index }); setFrame(0); setPlaying(false); }
  const seedOptions = state.language === "c" ? [7, 14, 20] : [2, 5, 9];
  const draftFor = (value: number) => state.language === "c" ? starter.c.replace("score = 7", `score = ${value}`)
    : state.language === "cpp" ? starter.cpp.replace("{2, 4, 6}", `{${value}, 4, 6}`) : starter.python.replace("[2, 4, 6]", `[${value}, 4, 6]`);
  const matchingSeed = seedOptions.find((item) => draftFor(item) === source);
  const languageIndex = language === "en" ? 1 : 0;
  const canCompare = matchedBaseline && state.result?.state === "ok" && state.mode !== "compile";
  function stop() {
    const running = request.current;
    if (!running) return;
    request.current = null;
    running.abort();
    update({ busy: false, failure: "stopped" });
  }
  const resultText = state.result ? state.result[channel === "output" ? "stdout" : channel === "error" ? "stderr" : "diagnostics"] : "";
  const status = state.busy ? copy.running : state.result ? state.result.state === "ok" && state.mode === "compile" ? copy.checked : copy[state.result.state] : copy[state.failure];
  return <section className="program-workbench" aria-label={sceneTitle ?? copy.title} data-program-workbench data-program-lesson={lesson}>
    <header className="program-controls">
      <div className="program-languages" aria-label={copy.language}>
        {exercise && !practice ? <strong>{names[exercise.language]}</strong> : programLanguages.map((item) => <button type="button" key={item} aria-pressed={item === state.language} disabled={state.busy} onClick={() => choose(item)}>{names[item]}</button>)}
      </div>
      <div className="program-actions">
        <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}>{labels.code}</button>
        {state.busy ? <button type="button" className="program-primary" onClick={stop}>{copy.stop}</button>
          : <button type="button" className="program-primary" disabled={!canSend} onClick={() => void run("debug")}>{copy.debug}</button>}
      </div>
    </header>
    {guide && <aside className="program-help" aria-label={copy.introduction}>
      <div><strong>{copy.introduction}</strong><button type="button" className="room-icon-control" title={copy.close} aria-label={copy.close} onClick={closeGuide}><WorkbenchIcon icon="x" width={16} /></button></div>
      <ol><li>{copy.introRun}</li><li>{copy.introEdit}</li><li>{copy.introStep}</li></ol>
    </aside>}
    <div className="program-body">
      <section className="program-inspector" aria-label={labels.stage} data-program-visual>
        <div className="program-inspector-head"><h2>{sceneTitle ?? labels.stage}</h2><small>{labels.model} · {engines[state.language]}</small></div>
        {exercise && themeLanguage && <>{!practice && <p>{language === "en" ? metadata?.englishDescription : metadata?.description}</p>}
          <div className="program-languages" aria-label={labels.variants}>{exercise.variants.map(variant =>
            <button key={variant.label[0]} type="button" aria-pressed={source === variant.source && (variant.stdin === undefined || variant.stdin === state.stdin)} disabled={state.busy}
              onClick={() => {
                changeCode(variant.source);
                if (variant.stdin !== undefined && variant.stdin !== live.current.stdin) {
                  update({ stdin: variant.stdin, result: undefined, step: 0, mode: undefined, failure: "ready" });
                  setFrame(0); setPlaying(false);
                }
              }}>{variant.label[languageIndex]}</button>)}</div>
        </>}
        {(!exercise || practice && !guidedLesson) && <p>{language === "en" ? "Trace the edited program to inspect sampled lines, stack frames and values."
          : "运行后查看采样行。可逐帧检查变量。"}</p>}
        {!exercise && matchingSeed !== undefined && <div className="program-seed" aria-label={labels.variants}>
          <span>{labels.input}</span><div className="program-languages">{seedOptions.map((item) => <button type="button" key={item} aria-pressed={item === matchingSeed} disabled={state.busy} onClick={() => changeCode(draftFor(item))}>{item}</button>)}</div>
        </div>}
        {present && state.result ? <>
          <div className="program-stepper">
            <button type="button" className="room-icon-control" title={copy.stepBack} aria-label={copy.stepBack} disabled={state.step === 0} onClick={() => move(state.step - 1)}><WorkbenchIcon icon="chevron-left" width={17} /></button>
            <input type="range" min={0} max={state.result.steps.length - 1} value={state.step} aria-label={copy.stepSelect} onChange={(event) => move(Number(event.target.value))} />
            <button type="button" className="room-icon-control" title={copy.stepNext} aria-label={copy.stepNext} disabled={state.step >= state.result.steps.length - 1} onClick={() => move(state.step + 1)}><WorkbenchIcon icon="chevron-right" width={17} /></button>
            <span data-program-step>{state.step + 1} / {state.result.steps.length}</span>
            <button type="button" disabled={stepCount < 2} onClick={() => { if (!playing && state.step === stepCount - 1) move(0); setPlaying(!playing); }}>{playing ? labels.pause : labels.play}</button>
            <button type="button" disabled={state.step === 0} onClick={() => move(0)}>{language === "en" ? "Rewind" : "回到开头"}</button>
          </div>
          {frame && frame.line > 0 && frame.line <= source.split("\n").length && <div className="program-line-now"><small>{copy.frameLabel} {frame.line}</small><code>{source.split("\n")[frame.line - 1]}</code></div>}
          <div className="trace-view-picker">
            <label>{language === "en" ? "Diagram" : "图形方式"}
              <select value={viewChoice ?? preferredView} onChange={event => chooseView(event.target.value as TraceView)}>
              {Object.entries(language === "en" ? { values: "Variables", flow: "Execution path", cells: "Array cells", calls: "Call tree", references: "References" }
                : { values: "变量容器", flow: "执行路径", cells: "数组方格", calls: "调用树", references: "引用关系" }).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
              </select>
            </label>
            <select aria-label={language === "en" ? "Playback speed" : "播放速度"} value={playbackRate} onChange={event => setPlaybackRate(Number(event.target.value))}>
              {[1,2,4].map(rate=><option key={rate} value={rate}>{rate} {language === "en" ? "steps/s" : "步/秒"}</option>)}
            </select>
          </div>
          <ProgramTraceScene view={viewChoice ?? preferredView} steps={state.result.steps} at={state.step} frameIndex={frameIndex}
            previous={priorValues} previousItems={new Map(priorVariables.map(item => [item.name,item.items]))}
            source={source} guidedLesson={guidedLesson} english={language === "en"} python={state.language === "python"} onFrame={setFrame} onStep={move} />
          <details className="trace-details" open={detailsOpen} onToggle={event => setDetailsOpen(event.currentTarget.open)}>
            <summary>{language === "en" ? "Inspect trace data" : "查看轨迹明细"}</summary>
          <div className="program-languages program-inspection" aria-label={copy.trace}>{(["variables", "memory"] as const).map((item) => <button type="button" key={item} aria-pressed={inspection === item} onClick={() => setInspection(item)}>{copy[item]}</button>)}</div>
          {inspection === "variables" ? vars.length ? <dl className="program-values" aria-label={copy.variables}>{vars.map((item) => <div key={item.name}><dt><code>{item.name}</code><small>{item.type}</small></dt><dd>{priorValues.has(item.name) && priorValues.get(item.name) !== item.value && <><del aria-label={language === "en" ? "Previous value" : "上一步的值"}>{priorValues.get(item.name)}</del> → </>}<code>{item.value}</code></dd></div>)}</dl> : <p>{copy.none}</p>
          : <><p>{state.language === "python" ? copy.pythonMemory : copy.nativeMemory}</p>
            {addresses.length ? <ul className="program-memory" aria-label={copy.memory}>{addresses.map((item, index) => <li key={`${item.name}-${index}`}>
              <code>{item.name}</code><span>{state.language === "python" ? copy.object : copy.address}</span><code>{item.address ?? "—"}</code>
              {item.target && <div className="program-pointer"><span>{copy.pointsTo}</span><WorkbenchIcon icon="chevron-right" width={13} />
                <code>{item.target}</code><small>{addresses.find((candidate) => candidate.address === item.target)?.name}</small></div>}
              {item.items?.length ? <div className="program-memory-items">{item.items.map((value, cell) => <code key={cell}>{value}</code>)}</div> : null}
            </li>)}</ul> : <p>{copy.noMemory}</p>}</>}
          </details>
        </> : <div className="trace-empty">
          <p>{state.mode === "debug" && state.result ? copy.noSteps : state.busy
            ? (language === "en" ? "Collecting the execution trace…" : "正在采集执行轨迹…") : labels.traceWait}</p>
          {!state.busy && state.mode !== "debug" && <button type="button" disabled={!canSend} onClick={() => void run("debug")}>
            {language === "en" ? "Show execution steps" : "查看执行步骤"}
          </button>}
        </div>}
        {canCompare && <div className="program-compare" aria-label={labels.compare}>
          <strong>{labels.compare}</strong><div><code>A · {matchedBaseline.stdout.trim().slice(0, 150) || "—"}</code><code>B · {state.result?.stdout.trim().slice(0, 150) || "—"}</code></div>
          <small>{matchedBaseline.stdout === state.result?.stdout ? labels.same : labels.changed}</small>
        </div>}
      </section>
      <aside className="program-main" aria-label={copy.output}>
        {editing && <><div className="program-editor-header"><code>{filenames[state.language]}</code><small>{source.length} / {programSourceLimit}</small></div>
        <CodeMirror key={state.language} value={source} theme={editorTheme} height="var(--program-editor-height)" editable={!state.busy}
          extensions={editorExtensions} onCreateEditor={(view) => { editor.current = view; }} onChange={changeCode} />
        <div className="program-actions program-secondary-actions">
          {practice && <button type="button" disabled={!source || state.busy} onClick={() => changeCode("")}>{language === "en" ? "Clear source" : "清空源码"}</button>}
          <button type="button" disabled={!canSend} onClick={() => void run("compile")}>{state.language === "python" ? copy.pythonCompile : copy.compile}</button>
          <button type="button" disabled={!canSend} onClick={() => void run("run")}>{copy.run}</button>
        </div>
        <details className="program-input"><summary>{copy.input}</summary>
          <label><span>{copy.inputHint}</span><textarea aria-label={copy.input} value={state.stdin} disabled={state.busy} maxLength={programStdinLimit} placeholder={copy.stdinPlace}
            onChange={(event) => update({ stdin: event.target.value, result: undefined, step: 0, mode: undefined, failure: "ready" })} /></label>
        </details></>}
        <div className="program-console">
          <div className="program-console-head"><div className="program-languages" aria-label={copy.output}>
            {resultChannels.map((item) => <button type="button" key={item} aria-pressed={item === channel} onClick={() => setChannel(item)}>{copy[item]}</button>)}
          </div><small role="status" data-program-status={state.busy ? "running" : state.result?.state ?? state.failure}>{status}</small></div>
          <pre aria-label={copy[channel]} data-program-output={channel}>{resultText || copy.emptyOutput}</pre>
          {state.failure === "unavailable" && <p>{copy.setup}</p>}
        </div>
        {exercise && (!practice || guidedLesson) && state.result?.state === "ok" && state.mode !== "compile" && <div className="program-run-summary">
          <h3>{language === "en" ? "Run summary" : "本轮结果"}</h3>
          <ProgramLessonEvidence lesson={lesson} result={state.result} language={language} />
        </div>}
        <div className="program-notes"><label>{labels.prediction}<input value={state.prediction ?? ""} maxLength={140} placeholder={language === "en" ? "Type expected stdout…" : "输入预期输出，运行后自动核对…"} onChange={(event) => update({ prediction: event.target.value })} /></label>
        {state.prediction?.trim() && state.result?.state === "ok" && state.mode !== "compile" && (() => {
          const expected = state.prediction.trim();
          const actual = state.result.stdout.trim();
          const matched = expected === actual;
          return <small role="status" data-program-prediction-feedback style={{ color: matched ? "#86efac" : "#fca5a5" }}>
            {matched
              ? (language === "en" ? "✓ Matches actual output" : "✓ 与实际输出一致")
              : (language === "en" ? `× Actual output: ${actual || "(empty)"}` : `× 实际输出：${actual || "（空）"}`)}
          </small>;
        })()}
        {state.result?.state === "ok" && state.mode !== "compile" && <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <button type="button" onClick={() => pinBaseline({ language: state.language, result: state.result! })}>
            {matchedBaseline ? (language === "en" ? "Result A pinned ✓ (Update)" : "已保留结果 A ✓（点此更新）") : labels.pin}
          </button>
          {matchedBaseline && <button type="button" onClick={() => pinBaseline(undefined)}>
            {language === "en" ? "Clear A" : "清除结果 A"}
          </button>}
        </div>}
        {matchedBaseline && <small role="status" data-program-baseline-note>
          {language === "en"
            ? `Result A: ${matchedBaseline.stdout.trim().slice(0, 60) || "(empty)"} — change input and run again to compare.`
            : `已固定结果 A（输出：${matchedBaseline.stdout.trim().slice(0, 60) || "空"}），修改输入并再次运行即可对照差异。`}
        </small>}
        <details className="program-terms"><summary>{copy.notes}</summary><ul><li>{copy.explainStack}</li><li>{copy.beforeLine}</li><li>{copy.explainMemory}</li><li>{copy.resultLimit}</li></ul></details>
        {state.result && <small className="program-timing">{copy.runtime} {state.result.elapsedMs} ms</small>}
        </div>
      </aside>
    </div>
  </section>;
}
