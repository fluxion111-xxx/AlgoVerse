"use client";

import { useEffect, useId, useMemo, useState, type RefObject } from "react";
import { clockRelation, simulateEvents, type EventAction } from "@/lib/studios/events";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import {timelines} from "@/lib/experiments/finalEvents";
import {capstoneClocks} from "@/lib/experiments/capstoneEvents";
import "./clock-workbench.css";

const nodeNames = ["A", "B", "C", "D", "E", "F"];
const example: EventAction[] = [["send", 0, 1], ["local", 1], ["deliver", 1]];
const compare: EventAction[] = [["local", 0], ["local", 1], ["send", 0, 1], ["deliver", 1]];
const copy = {
  zh: { title: "逻辑时钟", vector: "向量时钟", simulation: "教学仿真 · 手动控制投递延迟", nodes: "节点数", participating: "已参与事件的节点会保留。",
    guide: "先播放示例。再发一条消息，试着改变投递顺序。", local: "本地事件", from: "发送节点", to: "接收节点", send: "发信",
    deliver: "投递", pending: "待投递", none: "暂时没有待投递消息。", play: "自动播放", pause: "暂停", reset: "重置示例",
    prev: "上一步", next: "下一步", position: "事件进度", step: "步骤", comparison: "选两个事件看因果关系。", limit: "最多记录 60 个事件。", localShort: "本地", sent: "发信", received: "收信" },
  en: { title: "Logical clocks", vector: "Vector clocks", simulation: "Teaching simulation · Manual delivery", nodes: "Node count", participating: "Nodes used in the timeline stay available.",
    guide: "Play the sample, then send a message and change its delivery order.", local: "Local event", from: "Sender", to: "Receiver", send: "Send",
    deliver: "Deliver", pending: "In transit", none: "No messages in transit.", play: "Auto play", pause: "Pause", reset: "Reset sample",
    prev: "Previous", next: "Next", position: "Event timeline", step: "Step", comparison: "Select two events to compare causality.", limit: "There can be up to 60 events.", localShort: "Local", sent: "Send", received: "Receive" },
};
const relationNames = { 并发: "Concurrent", 先发生: "Happens before", 后发生: "Happens after", 同一时间戳: "Same timestamp" };

export function ClockWorkbench({ language, concurrent, reordered, relay, observation, lesson }: {
  lesson?:string; language: RoomLanguage; concurrent: boolean; reordered: boolean; relay?: boolean; observation: RefObject<Record<string, string>>;
}) {
  const course=[...timelines,...capstoneClocks].find(c=>c.id===lesson);
  const initialCursor=course?course.actions.length:concurrent||reordered?2:1;
  const initial: EventAction[] = course?course.actions:relay ? [["send",0,1],["deliver",1],["send",1,2],["deliver",2]]
    : reordered ? [["send",0,2],["send",1,2]] : concurrent ? compare : example;
  const [actions, setActions] = useState(initial);
  const [cursor, setCursor] = useState(initialCursor);
  const [playing, setPlaying] = useState(false);
  const [resetNote, setResetNote] = useState("");
  const [first, setFirst] = useState(course?.pair[0] ?? 0);
  const [last, setLast] = useState(course?.pair[1] ?? 1);
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(1);
  const [nodeCount, setNodeCount] = useState(course?.nodes??3);
  const nodes = nodeNames.slice(0, nodeCount);
  const minCount = actions.reduce((count, action) => {
    if (action[0] === "send") return Math.max(count, action[1] + 1, action[2] + 1);
    if (action[0] === "local") return Math.max(count, action[1] + 1);
    return count;
  }, 2);
  const labels = copy[language];
  const markerId = useId().replace(/[^\w-]/g, "");
  const model = useMemo(() => simulateEvents(actions.slice(0, cursor), nodeCount), [actions, cursor, nodeCount]);
  const transfers = useMemo(() => {
    const pending: {index:number; sender:number; receiver:number}[] = [];
    return actions.slice(0,cursor).flatMap((action,index) => {
      if (action[0] === "send") pending.push({index,sender:action[1],receiver:action[2]});
      if (action[0] !== "deliver") return [];
      return [{...pending[action[1]-1], received:index, id:action[1]}];
    });
  }, [actions,cursor]);
  const a = model.trace[first], b = model.trace[last];
  const relation = a && b ? clockRelation(a.vector, b.vector) : undefined;
  const relationLabel = language === "en" ? relationNames[relation as keyof typeof relationNames] : relation;
  const bounded = cursor >= 60;

  useEffect(() => {
    observation.current = { status: "ready", time: String(cursor), servers: JSON.stringify(model.clocks),
      messages: JSON.stringify({ pending: model.pending, lastSteps: model.trace.slice(-8), relation }) };
  }, [cursor, model, observation, relation]);
  useEffect(() => {
    if (!playing) return;
    if (cursor >= actions.length) { setPlaying(false); return; }
    const timer = setTimeout(() => setCursor(cursor + 1), 690);
    return () => clearTimeout(timer);
  }, [cursor, actions.length, playing]);

  function add(action: EventAction) {
    if (bounded) return;
    setPlaying(false);
    setActions([...actions.slice(0, cursor), action]);
    setCursor(cursor + 1);
  }
  function seek(step: number) { setPlaying(false); setCursor(step); }
  function label(index: number) {
    const event = actions[index];
    const parts = model.trace[index].label.split(" ");
    return event[0] === "local" ? labels.localShort : (event[0] === "send" ? labels.sent : labels.received) + " " + parts.slice(1).join(" ");
  }
  return <section className="clock-workspace" aria-label={concurrent ? labels.vector : labels.title} data-clock-workbench>
    <section className="clock-stage">
      <p>{labels.simulation}</p>
      <h2>{concurrent ? labels.vector : labels.title}</h2>
      <p>{course?course.task[language==="en"?1:0]:labels.guide}</p>
      <div className="clock-scroll"><div className="clock-lanes" style={{minWidth: 184 + Math.max(cursor, 1) * 114}}>
        <svg className="clock-transfers" aria-hidden="true">
          <defs><marker id={markerId} viewBox="0 0 10 10" refX={9} refY={5} markerWidth={6} markerHeight={6} orient="auto"><path d="M0 0L10 5L0 10z" fill="#b2c7bd"/></marker></defs>
          {transfers.map(link => {
            const sourceX=180+114*link.index+90, destX=180+114*link.received+8;
            const direction=link.receiver>link.sender?1:-1;
            return <line key={link.id} x1={sourceX} y1={38+86*link.sender+18*direction} x2={destX} y2={38+86*link.receiver-18*direction}
              stroke="#b2c7bd" strokeWidth={1.6} markerEnd={`url(#${markerId})`}/>;
          })}
        </svg>
        {nodes.map((node, id) => <div className="clock-lane" key={node}>
          <header><strong>{node}</strong><code>{model.clocks[id].time} · [{model.clocks[id].vector.join(", ")}]</code></header>
          <div className="clock-events">{model.trace.map((event, index) => event.node === id && <button key={index} style={{gridColumn: index + 1}}
            data-clock-event={index + 1} data-active={index === cursor - 1} aria-pressed={index === first || index === last}
            type="button" title={event.label} onClick={() => {setFirst(last); setLast(index);}}>
            <small>{index + 1} · {event.time}</small><span>{label(index)}</span>
          </button>)}</div>
        </div>)}
      </div></div>
      <div className="clock-playback">
        <button type="button" disabled={!cursor} onClick={() => seek(cursor - 1)}>{labels.prev}</button>
        <button type="button" disabled={cursor >= actions.length} onClick={() => seek(cursor + 1)}>{labels.next}</button>
        <button type="button" onClick={() => { if (!playing && cursor >= actions.length) setCursor(0); setPlaying(!playing); }}>{playing ? labels.pause : labels.play}</button>
        <button type="button" onClick={() => {setActions(initial); seek(initialCursor); setFirst(course?.pair[0] ?? 0); setLast(course?.pair[1] ?? 1);
          if(course){setNodeCount(course.nodes);setFrom(0);setTo(1);} setResetNote(language === "en" ? "Reset to initial trace." : "已重置为初始事件序列。");}}>{labels.reset}</button>
        <input aria-label={labels.position} type="range" min={0} max={actions.length} value={cursor} onChange={event => { setResetNote(""); seek(Number(event.target.value)); }} />
        <output aria-live="polite">{cursor} / {actions.length}</output>
      </div>
      {resetNote && <small role="status">{resetNote}</small>}
      <p>{labels.comparison} {relationLabel && <output data-clock-relation>{first + 1} → {last + 1} · {relationLabel}</output>}</p>
    </section>
    <aside className="clock-controls">
      <label>{labels.nodes}<select value={nodeCount} onChange={event => {
        const count = Number(event.target.value);
        if (count < minCount) return;
        setNodeCount(count); setFrom(Math.min(from, count - 1)); setTo(Math.min(to, count - 1));
      }}>{[2,3,4,5,6].map(count => <option value={count} key={count} disabled={count < minCount}>{count}</option>)}</select></label>
      {minCount > 2 && <p>{labels.participating}</p>}
      <label>{labels.from}<select value={from} onChange={event => setFrom(Number(event.target.value))}>{nodes.map((node, index) => <option key={node} value={index}>{node}</option>)}</select></label>
      <label>{labels.to}<select value={to} onChange={event => setTo(Number(event.target.value))}>{nodes.map((node, index) => <option key={node} value={index}>{node}</option>)}</select></label>
      <button type="button" disabled={bounded} onClick={() => add(["local", from])}>{labels.local}</button>
      <button type="button" disabled={bounded || from === to} onClick={() => add(["send", from, to])}>{labels.send}</button>
      <h3>{labels.pending}</h3>
      {!model.pending.length && <p>{labels.none}</p>}
      {model.pending.map(({ id, from, to }) => <div className="clock-packet" key={id}>
        <code>#{id} · {nodes[from]} ⇢ {nodes[to]}</code>
        <button type="button" disabled={bounded} onClick={() => add(["deliver", id])}>{labels.deliver}</button>
      </div>)}
      {bounded && <p role="status">{labels.limit}</p>}
    </aside>
  </section>;
}
