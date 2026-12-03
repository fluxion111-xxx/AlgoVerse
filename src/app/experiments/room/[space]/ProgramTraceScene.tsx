import type { ProgramStep, ProgramVariable } from "@/lib/experiments/programRunner";
import type { TraceView } from "@/lib/experiments/programFoundations";
import { ProgramReferences } from "./ProgramReferences";
import { ProgramTraceGraph } from "./ProgramTraceGraph";

function arrayValues(variable: ProgramVariable) {
  if (variable.items) return variable.items;
  // GDB reports a bounded textual snapshot of a numeric array.
  if (!/\[\d+\]$/.test(variable.type) || !/^\{\s*-?\d+(?:,\s*-?\d+)*\s*\}$/.test(variable.value)) return;
  return variable.value.slice(1,-1).split(",").map(value=>value.trim());
}

function selectedIndex(lesson: string | undefined, array: ProgramVariable, vars: ProgramVariable[], line: string) {
  const value = (name: string) => vars.find(variable => variable.name === name)?.value;
  if (lesson === "python-array-sum" && array.name === "numbers" && /\bnumbers\[index\]/.test(line)) return Number(value("index"));
  if (lesson === "c-array-pointer" && array.name === "numbers" && /=\s*\*cursor\b/.test(line)
    && vars.some(v => v.name === "cursor" && v.target && v.target !== "0x0")) {
    return Number(value("index"));
  }
  if ((lesson === "python-row-cells" || lesson === "python-nested-loop-grid") && /\bgrid\[row\]\[col\]/.test(line)) {
    const row = value("row");
    const rowName = row === "0" ? "top" : row === "1" ? "bottom" : undefined;
    return array.name === rowName ? Number(value("col")) : undefined;
  }
}

function ValueTiles({ variables, previous, english }: {
  variables: ProgramVariable[]; previous: Map<string, string>; english: boolean;
}) {
  return <div className="trace-value-tiles">
    {variables.map(variable => <div key={variable.name} data-changed={previous.has(variable.name) && previous.get(variable.name) !== variable.value}>
      <header><code>{variable.name}</code><small>{variable.type}</small></header>
      {previous.has(variable.name) && previous.get(variable.name) !== variable.value && <del aria-label={english ? "Previous value" : "旧值"}>{previous.get(variable.name)}</del>}
      <output title={variable.value}>{variable.value}</output>
    </div>)}
  </div>;
}

export function ProgramTraceScene({ steps, at, frameIndex, previous, previousItems, source, view, english, python, guidedLesson, onFrame, onStep }: {
  steps: ProgramStep[]; at: number; frameIndex: number; previous: Map<string, string>; source: string;
  previousItems: Map<string, string[] | undefined>;
  guidedLesson?: string;
  view: TraceView; english: boolean; python: boolean; onFrame: (index: number) => void; onStep: (index: number) => void;
}) {
  const step = steps[at];
  const frame = step.frames[frameIndex];
  const variables = frame?.variables ?? [];
  const cells = variables.flatMap(variable => {
    const items = arrayValues(variable);
    return items?.length ? [{variable,items}] : [];
  });
  const lines = source.split("\n");
  const line = lines[(frame?.line ?? step.line) - 1]?.trim() ?? "";
  const heapPhase = guidedLesson === "c-stack-heap"
    ? step.line <= lines.findIndex(text => text.includes("malloc(")) + 1 ? "before"
      : step.line > lines.findIndex(text => text.includes("free(")) + 1 ? "released"
      : step.frames.some(frame => frame.variables.some(item => item.name === "heap" && item.target && item.target !== "0x0")) ? "allocated" : "before"
    : undefined;
  const objects = guidedLesson === "cpp-virtual-dispatch" || guidedLesson === "cpp-scope-destruction" || guidedLesson === "cpp-copy-constructor"
    ? step.frames.flatMap(frame => frame.variables.filter(item => /^(operation|first|second|original|outer|inner|this)$/.test(item.name))
      .map(item => ({frame:frame.name, item})))
    : [];
  const method = objects.length ? step.frames.find(frame => frame.name.includes("::"))?.name : undefined;
  const showValues = view !== "cells" || !cells.length;
  return <div className="trace-board" data-trace-view={view}>
    {(view === "flow" || view === "calls") && <ProgramTraceGraph steps={steps} at={at} source={source} mode={view} en={english} onStep={onStep} />}
    {step.frames.length > 1 && <ol className="trace-frame-track" aria-label={english ? "Call stack" : "调用栈"}>
      {step.frames.map((entry, index) => <li key={index}><button type="button" aria-pressed={index === frameIndex} onClick={() => onFrame(index)}>
        <code>{entry.name === "<module>" ? (english ? "Program" : "主程序") : entry.name}</code><small>{entry.line}</small>
      </button></li>)}
    </ol>}
    {view === "cells" && cells.map(({variable,items}) => {
      const { name } = variable;
      const highlight = selectedIndex(guidedLesson,variable,variables,line);
      const last = previousItems.get(name);
      return <div key={name} className="trace-cell-row" data-trace-cells={name}>
        <code>{name}</code>
        <ol>{items.map((value, index) => <li key={index} data-target={highlight === index}
          data-changed={last !== undefined && last[index] !== value}>
          <small>{highlight === index ? "↓ " : ""}{index}</small><code>{value}</code></li>)}</ol>
      </div>;
    })}
    {view === "references" && <ProgramReferences step={step} python={python} english={english} heapPhase={heapPhase} />}
    {objects.length > 0 && <figure className="trace-object-stage">
      <figcaption>{english ? "Objects at this step" : "本步对象"}</figcaption>
      {method && <output data-current-method={method}>{method}</output>}
      <ul>{objects.map(({frame,item},index) => <li key={frame + item.name + index}>
        <code>{item.name}</code><strong>{item.type}</strong><small>{frame}{item.target ? " → "+item.target : ""}</small>
      </li>)}</ul>
    </figure>}
    {showValues && <ValueTiles variables={variables} previous={previous} english={english} />}
    {!showValues && <ValueTiles variables={variables.filter(item => !arrayValues(item))} previous={previous} english={english} />}
  </div>;
}
