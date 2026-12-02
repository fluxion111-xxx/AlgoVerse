"use client";
import { useTaskObservation } from "@/lib/experiments/taskObservation";
import { useEffect, useMemo, useState } from "react";
import { clockRelation, simulateEvents, eventTrial, type EventAction } from "@/lib/studios/events";
import type { StudioProps } from "@/lib/labTasks/types";
import { TrialNotebook } from "./TrialNotebook";
export function EventStudio({ task, initial, onResult, onSourceChange }: StudioProps) {
  const [ops, setOps] = useState<EventAction[]>(() =>
    JSON.parse(String(initial?.parameters.source ?? task.starter)),
  );
  useEffect(() => {
    onSourceChange?.(JSON.stringify(ops));
  }, [ops, onSourceChange]);
  const [from, setFrom] = useState(0),
    [to, setTo] = useState(1),
    [left, setLeft] = useState(0),
    [right, setRight] = useState(1);
  const model = useMemo(() => simulateEvents(ops), [ops]);
  const { clocks, pending, trace } = model;
  const append = (op: EventAction) => {
    if (ops.length < 60) setOps([...ops, op]);
  };
  const names = ["A", "B", "C"],
    options = names.map((n, i) => (
      <option key={n} value={i}>
        {n}
      </option>
    ));
  const a = trace[Math.min(left, trace.length - 1)],
    b = trace[Math.min(right, trace.length - 1)];
  const trial = eventTrial(JSON.stringify(ops), model);
  useTaskObservation({source:JSON.stringify(ops),parameters:{from,to,left,right},status:trial?"completed":"ready",trial});
  return (
    <section className="studio">
      <div className="clock-lanes">
        {clocks.map((c, i) => (
          <div key={i}>
            <h3>进程 {names[i]}</h3>
            <strong>{c.time}</strong>
            <code>[{c.vector.join(", ")}]</code>
          </div>
        ))}
      </div>
      <div className="studio-tools">
        <label>
          发起进程{" "}
          <select value={from} onChange={(e) => setFrom(+e.target.value)}>
            {options}
          </select>
        </label>
        <button disabled={ops.length >= 60} onClick={() => append(["local", from])}>
          本地事件
        </button>
        <label>
          收件进程{" "}
          <select value={to} onChange={(e) => setTo(+e.target.value)}>
            {options}
          </select>
        </label>
        <button disabled={from === to || ops.length >= 60} onClick={() => append(["send", from, to])}>
          发出消息
        </button>
        <button onClick={() => setOps(ops.slice(0, -1))} disabled={!ops.length}>
          撤销一步
        </button>
      </div>
      <h3>传输中的消息</h3>
      <div className="studio-tools">
        {pending.length ? (
          pending.map((m) => (
            <button key={m.id} disabled={ops.length >= 60} onClick={() => append(["deliver", m.id])}>
              投递 #{m.id} · {names[m.from]} → {names[m.to]}
            </button>
          ))
        ) : (
          <span>当前没有在途消息</span>
        )}
      </div>
      {a && b && (
        <div className="studio-tools">
          <h3>比较两个事件</h3>
          {[{value:left, select:setLeft},{value:right, select:setRight}].map(({value,select}, k) => (
            <select
              key={k}
              aria-label={"事件 " + (k + 1)}
              value={Math.min(value, trace.length - 1)}
              onChange={(e) => select(+e.target.value)}
            >
              {trace.map((n, i) => (
                <option key={i} value={i}>
                  {i + 1} · {names[n.node]} {n.label}
                </option>
              ))}
            </select>
          ))}
          <output>{clockRelation(a.vector, b.vector)}</output>
        </div>
      )}
      <ol className="event-list">
        {trace.map((e, i) => (
          <li key={i}>
            <b>{names[e.node]}</b> {e.label}{" "}
            <code>
              {e.time} · [{e.vector.join(", ")}]
            </code>
          </li>
        ))}
      </ol>
      <TrialNotebook initial={initial} trial={trial} onResult={onResult} />
    </section>
  );
}
