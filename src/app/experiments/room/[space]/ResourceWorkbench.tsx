"use client";

import { useEffect, useMemo, useState, type ReactNode, type RefObject } from "react";
import { memoryAllocationEngine } from "@/lib/experiments/memoryAllocation";
import { deadlockAvoidanceEngine } from "@/lib/experiments/deadlockAvoidance";
import { heapPreset } from "@/lib/experiments/systemReuseCases";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import "./resource-workbench.css";

type Props = { language: RoomLanguage; observation: RefObject<Record<string, string>> };
const copy = {
  en: { heap:"Contiguous allocation", heapHint:"Give both policies the same sequence.", bank:"Banker’s algorithm", bankHint:"Try lending resources. Watch who can still finish.",
    model:"Teaching simulation", first:"First fit", best:"Best fit", free:"Free", total:"Total free", largest:"Largest free block", object:"Allocation ID", count:"Size",
    allocate:"Allocate", release:"Release", reset:"Reset sample", previous:"Previous step", next:"Next step", frame:"Step",
    process:"Requesting process", request:"Request resources", available:"Available", blocked:"Blocked", safe:"Can finish", pending:"Pending", invalid:"Check the input and operation limit.",
    allocated:"Allocated", freed:"Released", duplicate:"ID occupied", unknown:"ID missing", capacity:"Not enough free memory", fragmented:"Free memory is fragmented",
    grant:"Request can be granted", wait:"Not enough available resources", "exceeds-need":"Request exceeds need", unsafe:"Unsafe: roll back the tentative allocation" },
  zh: { heap:"连续内存分配", heapHint:"用同一串操作比较两种策略。", bank:"银行家算法", bankHint:"试分配资源，看看谁能完成。", model:"教学仿真",
    first:"首次适配", best:"最佳适配", free:"空闲", total:"空闲总量", largest:"最大连续空块", object:"分配编号", count:"大小",
    allocate:"申请", release:"释放", reset:"恢复示例", previous:"上一步", next:"下一步", frame:"步骤",
    process:"请求进程", request:"资源请求", available:"可用量", blocked:"阻塞", safe:"可完成", pending:"未完成", invalid:"请检查输入或操作上限。",
    allocated:"已分配", freed:"已释放", duplicate:"编号已占用", unknown:"找不到编号", capacity:"空闲容量不足", fragmented:"空闲块不连续",
    grant:"可以批准请求", wait:"可用资源不足", "exceeds-need":"请求超出所需量", unsafe:"试分配不安全，撤销" },
};
type Words = typeof copy.zh | typeof copy.en;

function Layout({ title, hint, panels, controls, words }: { title:string; hint:string; panels:ReactNode; controls:ReactNode; words:Words }) {
  return <section className="resource-workbench" data-resource-workbench aria-label={title}>
    <section className="resource-stage"><p>{words.model}</p><h2>{title}</h2><p>{hint}</p>{panels}</section>
    <aside className="resource-controls">{controls}</aside>
  </section>;
}
function Progress({ cursor, count, setCursor, words }: {cursor:number; count:number; setCursor:(next:number)=>void; words:Words}) {
  return <div className="resource-progress">
    <button type="button" disabled={cursor === 0} onClick={() => setCursor(cursor-1)}>{words.previous}</button>
    <button type="button" disabled={cursor === count} onClick={() => setCursor(cursor+1)}>{words.next}</button>
    <input type="range" aria-label={words.frame} min={0} max={count} value={cursor} onChange={event => setCursor(Number(event.target.value))} />
    <output>{cursor} / {count}</output>
  </div>;
}

function Heap({language, observation, lesson}:Props & {lesson?: string}) {
  const words = copy[language];
  const heapSample = useMemo(() => heapPreset(lesson) ?? memoryAllocationEngine.preset(0), [lesson]);
  const [config, setConfig] = useState(heapSample);
  const [cursor, setCursor] = useState(1);
  const [id, setId] = useState("G");
  const [size, setSize] = useState("4");
  const [invalid,setInvalid] = useState(false);
  const result = useMemo(() => memoryAllocationEngine.run(config), [config]);
  const policies = ["first", "best"] as const;
  useEffect(() => {
    observation.current = { algorithm:"First fit / Best fit", processes:JSON.stringify(config).slice(0,2800), playback:String(cursor),
      lastRun: JSON.stringify(policies.map(policy => ({ policy, step: result[policy].steps[cursor-1] }))).slice(0,2800) };
  }, [config, cursor, result, observation]);
  function append(action:"alloc"|"free") {
    const name = id.trim().toUpperCase();
    const commands = [...config.commands.slice(0,cursor), action === "alloc" ? {action,id:name,size:Number(size)} : {action,id:name}];
    const next = { ...config, commands };
    if (!memoryAllocationEngine.validate(next)) {setInvalid(true);return;}
    setInvalid(false);setConfig(next);setCursor(commands.length);
  }
  const command = config.commands[cursor-1];
  return <Layout words={words} title={words.heap} hint={words.heapHint} panels={<>
    <p>{command && (command.action === "alloc" ? `${words.allocate} ${command.id} · ${command.size}` : `${words.release} ${command.id}`)}</p>
    {policies.map(policy => {
      const step = result[policy].steps[cursor-1];
      const blocks = step?.blocks ?? [{ start:0, size:config.heapSize, owner:null }];
      return <section key={policy} className="resource-lane" data-resource-policy={policy}>
        <h3>{words[policy]}</h3>
        <div className="resource-blocks" aria-label={words[policy]}>{blocks.map(block => <div key={block.start}
          style={{ width:`${100 * block.size / config.heapSize}%` }} data-occupied={Boolean(block.owner)} title={`[${block.start}, ${block.start+block.size})`}>
          <span>{block.owner ?? words.free}</span><small>{block.size}</small></div>)}</div>
        <p className="resource-summary">
          <span>{words.total} {step?.freeUnits ?? config.heapSize} · {words.largest} {step?.largest ?? config.heapSize}</span>
          {step && <span className="resource-badge" data-resource-result>{words[step.outcome]}</span>}
        </p>
      </section>;
    })}
    <Progress words={words} cursor={cursor} count={config.commands.length} setCursor={setCursor}/>
  </>} controls={<>
    <label>{words.object}<input maxLength={6} value={id} onChange={event => setId(event.target.value)} /></label>
    <label>{words.count}<input type="number" min={1} max={256} value={size} onChange={event => setSize(event.target.value)} /></label>
    <button type="button" onClick={() => append("alloc")}>{words.allocate}</button>
    <button type="button" onClick={() => append("free")}>{words.release}</button>
    <button type="button" onClick={() => {setConfig(heapSample);setCursor(1);setInvalid(false);}}>{words.reset}</button>
    {invalid && <p role="alert">{words.invalid}</p>}
  </>} />;
}

const bankerSample = deadlockAvoidanceEngine.preset(0);
function Banker({language, observation}:Props) {
  const words = copy[language];
  const [config, setConfig] = useState(bankerSample);
  const [cursor, setCursor] = useState(0);
  const result = useMemo(() => deadlockAvoidanceEngine.run(config), [config]);
  const audit = result.trial ?? result.initial;
  const after = audit.steps[cursor-1]?.after;
  const available = after ?? config.available.map((value,index) => result.trial ? value-config.request[index] : value);
  useEffect(() => {
    observation.current = { algorithm:"Banker's algorithm", processes:JSON.stringify(config), playback:String(cursor), lastRun:JSON.stringify({
      available, decision:result.decision, finished:audit.sequence.slice(0,cursor), blocked:cursor === audit.steps.length ? audit.blocked : [],
    }) };
  }, [config, result, audit, cursor, available, observation]);
  function update(next: typeof bankerSample) { if (deadlockAvoidanceEngine.validate(next)) {setConfig(next);setCursor(0);} }
  return <Layout words={words} title={words.bank} hint={words.bankHint} panels={<>
    <div className="resource-pool"><strong>{words.available}</strong>{available.map((units,index) => <div key={index}>
      <code>R{index+1} · {units}</code><meter aria-label={`R${index+1}`} max={Math.max(...available,1)} value={units}/></div>)}</div>
    <div className="resource-processes">{config.allocation.map((_,index) => {
      const finished = audit.sequence.indexOf(index) >= 0 && audit.sequence.indexOf(index) < cursor;
      const blocked = cursor === audit.steps.length && audit.blocked.includes(index);
      const needVec = result.need[index].map((units, col) => index === config.process && result.trial ? units - config.request[col] : units);
      const allocVec = config.allocation[index].map((units, col) => index === config.process && result.trial ? units + config.request[col] : units);
      return <div data-finished={finished} key={index}>
        <strong>P{index}</strong>
        <span className="resource-meta">{language === "en" ? "Need" : "剩余需求"}</span>
        <code>[{needVec.join(", ")}]</code>
        <span className="resource-meta">{language === "en" ? "Alloc" : "已分配"} [{allocVec.join(", ")}]</span>
        <small>{finished ? words.safe : blocked ? words.blocked : words.pending}</small>
      </div>;
    })}</div>
    <Progress words={words} cursor={cursor} count={audit.steps.length} setCursor={setCursor}/>
    {cursor === audit.steps.length && <strong data-resource-result>{words[result.decision]}</strong>}
  </>} controls={<>
    <label>{words.process}<select value={config.process} onChange={event => update({...config,process:Number(event.target.value)})}>
      {config.allocation.map((_, index) => <option key={index} value={index}>P{index}</option>)}
    </select></label>
    <p>{words.request}</p>
    {config.request.map((units,index) => <label key={index}>R{index+1}<select value={units}
      onChange={event => update({...config,request:config.request.map((value,col) => col === index ? Number(event.target.value) : value)})}>
      {Array.from({length:Math.max(units,config.available[index]+1)+1},(_, value) => <option key={value}>{value}</option>)}
    </select></label>)}
    <button type="button" onClick={() => update(bankerSample)}>{words.reset}</button>
  </>} />;
}

export function ResourceWorkbench(props: Props & { lesson?: string }) {
  return props.lesson === "memory-allocation" || heapPreset(props.lesson) ? <Heap {...props}/> : <Banker {...props}/>;
}
