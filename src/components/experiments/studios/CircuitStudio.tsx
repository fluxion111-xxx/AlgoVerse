"use client";
import { useTaskObservation } from "@/lib/experiments/taskObservation";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { StudioProps } from "@/lib/labTasks/types";
import { gateTypes, inputCount, parseNetlist, type Netlist, type GateType, type GateNode } from "@/lib/labTasks/netlist";
import type { RuntimeTrial } from "@/lib/runtimeTrial";
import { RuntimeEvidence } from "../runtime/RuntimeEvidence";
import styles from "./editable.module.css";

const names:Record<GateType,string> = {Input:"输入",Output:"输出",And:"与门",Or:"或门",Not:"非门",Xor:"异或门"};
const bounded = (x:number,min:number,max:number)=>Math.max(min,Math.min(max,Math.round(x)));
const cloneSource = (props:StudioProps)=>typeof props.initial?.parameters.source==="string" ? props.initial.parameters.source : props.task.starter;
function inputY(node:GateNode,port:number) { return node.y*3.6+(inputCount(node.type)===2 ? (port===0?-10:10) : 0); }

export function CircuitStudio(props:StudioProps) {
  const {task,initial,onResult,onSourceChange}=props;
  const [source,setSource]=useState(()=>cloneSource(props));
  const [net,setNet]=useState<Netlist>(()=>parseNetlist(cloneSource(props),false));
  const [selected,setSelected]=useState("");
  const [gate,setGate]=useState<GateType>("And");
  const [from,setFrom]=useState("");
  const [target,setTarget]=useState("");
  const [values,setValues]=useState<Record<string,boolean>>(()=>{
    const inputs=net.nodes.filter(n=>n.type==="Input");
    const storedBits=initial?.parameters.bits;
    const legacy=initial && task.id==="digital-full-adder" && !initial.parameters.source;
    return Object.fromEntries(inputs.map((n,i)=>[n.id,
      typeof storedBits==="string" ? storedBits[i]==="1" : legacy ? Number(initial.parameters[["A","B","Cin"][i]])===1 : i<2]));
  });
  const [hypothesis,setHypothesis]=useState(initial?.hypothesis ?? "");
  const [trials,setTrials]=useState<RuntimeTrial[]>([]);
  const [round,setRound]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [validDraft,setValidDraft]=useState(true);
  const canvas=useRef<SVGSVGElement>(null);
  const active=useRef<AbortController|null>(null);
  const finishDrag=useRef<(()=>void)|null>(null);
  useEffect(()=>()=>{active.current?.abort();finishDrag.current?.();},[]);
  function publish(text:string) {
    setSource(text); onSourceChange?.(text);
    try { setNet(parseNetlist(text,false)); setError(""); setValidDraft(true); return true; }
    catch(e) { setError(e instanceof Error?e.message:"电路格式有误。"); setValidDraft(false); return false; }
  }
  function commit(next:Netlist) {
    const text=JSON.stringify(next);
    try { parseNetlist(text,false); } catch(e) { setError(e instanceof Error?e.message:"接线有误。");return false; }
    return publish(text);
  }
  const node = net.nodes.find(n=>n.id===selected);
  const inputs=net.nodes.filter(n=>n.type==="Input");
  function add() {
    let i=1;
    while (net.nodes.some(n=>n.id==="g"+i)) i++;
    const id="g"+i;
    const next={...net,nodes:[...net.nodes,{id,type:gate,x:40+(i%4)*7,y:28+(i%5)*9}]};
    if(commit(next)) setSelected(id);
  }
  function remove() {
    if(!node) return;
    commit({nodes:net.nodes.filter(n=>n.id!==node.id),wires:net.wires.filter(([a,b])=>a!==node.id && b!==node.id)});
    setSelected("");setFrom("");setTarget("");
  }
  function connect(to:string,port:number,unplug=false) {
    if(!to || (!from && !unplug)) { setError("先选起点和终点。");return; }
    const wires=net.wires.filter(([,b,p])=>b!==to || p!==port);
    if(!unplug) wires.push([from,to,port]);
    if(commit({...net,wires})) { setFrom("");setTarget(""); }
  }
  function boardPoint(e:{clientX:number;clientY:number}) {
    const svg=canvas.current;
    const transform=svg?.getScreenCTM();
    if(!svg || !transform) return null;
    const p=svg.createSVGPoint(); p.x=e.clientX; p.y=e.clientY;
    const pos=p.matrixTransform(transform.inverse());
    return {x:pos.x/8,y:pos.y/3.6};
  }
  function startDrag(e:ReactPointerEvent<SVGGElement>,item:GateNode) {
    if(busy||!validDraft || e.button!==0 || finishDrag.current) return;
    const point=boardPoint(e); if(!point) return;
    e.preventDefault();
    setSelected(item.id);
    const pointerId=e.pointerId, dx=item.x-point.x, dy=item.y-point.y;
    function move(event:PointerEvent) {
      if(event.pointerId!==pointerId) return;
      const p=boardPoint(event);
      if(p) commit({...net,nodes:net.nodes.map(n=>n.id===item.id ? {...n,x:bounded(p.x+dx,5,95),y:bounded(p.y+dy,7,93)}:n)});
    }
    function finish(event?:PointerEvent) {
      if(event && event.pointerId!==pointerId) return;
      window.removeEventListener("pointermove",move);
      window.removeEventListener("pointerup",finish);
      window.removeEventListener("pointercancel",finish);
      window.removeEventListener("blur",cancel);
      finishDrag.current=null;
    }
    function cancel() {finish();}
    finishDrag.current=cancel;
    window.addEventListener("pointermove",move);
    window.addEventListener("pointerup",finish);
    window.addEventListener("pointercancel",finish);
    window.addEventListener("blur",cancel);
  }
  function run() {
    if(active.current) return;
    try { parseNetlist(source); } catch(e) { setError(e instanceof Error?e.message:"请检查接线。");return; }
    const controller=new AbortController();
    active.current=controller; setBusy(true);setError("");
    const bits=inputs.map(n=>values[n.id]?"1":"0").join("");
    void (async()=>{
      try {
        const response=await fetch("/api/experiments/circuit",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({source,bits,taskId:task.id}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
        const data=await response.json();
        if(!response.ok || !Array.isArray(data.steps)) throw Error(data.error || "仿真失败。");
        const trial:RuntimeTrial={...data,hypothesis:hypothesis.trim()};
        setTrials(old=>[...old.slice(-1),trial]);setRound(n=>n+1);
      } catch(e) {
        if(!controller.signal.aborted) setError(e instanceof Error?e.message:"仿真失败。");
      } finally { active.current=null;setBusy(false); }
    })();
  }
  const trial=trials.at(-1);
  const measured=trial ?? initial;
  const currentBits=inputs.map(n=>values[n.id]?"1":"0").join("");
  useEffect(()=>{props.onControlsChange?.({bits:currentBits,hypothesis});},[props.onControlsChange,currentBits,hypothesis]);
  useTaskObservation({source,parameters:{bits:currentBits,selected,hypothesis},status:busy?"running":error?"error":trial?"completed":"ready",error:error||undefined,trial});
  const state=measured?.parameters.source===source ? measured.steps.find(row=>row.slice(0,inputs.length).join("")===currentBits) : undefined;
  const level=(id:string)=>state?.[measured?.columns.indexOf(id) ?? -1];
  return <section className={styles.studio} aria-label="数字电路工作台">
    <fieldset disabled={busy} className={styles.form}><legend>电路画布</legend>
      <div className={styles.row}><label>元件 <select value={gate} onChange={e=>setGate(e.target.value as GateType)}>{gateTypes.map(g=><option key={g} value={g}>{names[g]}</option>)}</select></label>
        <button type="button" onClick={add} disabled={!validDraft}>添加元件</button>
        <button type="button" onClick={remove} disabled={!node || !validDraft}>删除所选</button>
        <button type="button" onClick={()=>{publish(task.starter);setSelected("");setFrom("");setTarget("");}}>还原接线</button>
      </div>
      <svg className={styles.board} ref={canvas} viewBox="0 0 800 360" role="group" aria-label="可拖动电路图">
        {net.wires.map(([a,b,p])=>{
          const left=net.nodes.find(n=>n.id===a)!,right=net.nodes.find(n=>n.id===b)!;
          const x1=left.x*8+31,y1=left.y*3.6,x2=right.x*8-31,y2=inputY(right,p),bend=Math.max(24,Math.abs(x2-x1)*.4);
          return <path key={b+"/"+p} className={styles.wire} data-level={level(a)} d={`M${x1},${y1} C${x1+bend},${y1} ${x2-bend},${y2} ${x2},${y2}`}><title>{a+" → "+b+" / "+(p+1)}</title></path>;
        })}
        {net.nodes.map(n=><g key={n.id}>
          <g className={styles.gate} data-selected={n.id===selected} role="button" tabIndex={0} aria-label={"选择 "+n.id+" "+names[n.type]}
            onPointerDown={e=>startDrag(e,n)} onKeyDown={e=>{
              if(busy||!validDraft) return;
              if(e.key==="Enter" || e.key===" ") {e.preventDefault();setSelected(n.id);}
              if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) return;
              e.preventDefault();setSelected(n.id);
              commit({...net,nodes:net.nodes.map(g=>g.id===n.id?{...g,x:bounded(g.x+(e.key==="ArrowRight"?2:e.key==="ArrowLeft"?-2:0),5,95),y:bounded(g.y+(e.key==="ArrowDown"?2:e.key==="ArrowUp"?-2:0),7,93)}:g)});
            }}>
            <rect x={n.x*8-31} y={n.y*3.6-21} width={62} height={42} rx={n.type==="Input"||n.type==="Output"?13:3}/>
            <text x={n.x*8} y={n.y*3.6-1} textAnchor="middle">{n.type==="Input"?(values[n.id]?"1":"0"):n.type==="Output"?(level(n.id)??"OUT"):n.type.toUpperCase()}</text>
            <text className={styles.name} x={n.x*8} y={n.y*3.6+13} textAnchor="middle">{n.id}{level(n.id)&&n.type!=="Input"&&n.type!=="Output"?" · "+level(n.id):""}</text>
          </g>
          {n.type!=="Output" && <circle cx={n.x*8+31} cy={n.y*3.6} r={5} className={styles.port} data-armed={from===n.id}
            onClick={()=>{if(!busy&&validDraft)setFrom(n.id);}}><title>{"从 "+n.id+" 接线"}</title></circle>}
          {Array.from({length:inputCount(n.type)},(_,i)=><circle key={i} cx={n.x*8-31} cy={inputY(n,i)} r={5} className={styles.port}
            onClick={()=>{if(!busy&&validDraft){setTarget(n.id+"/"+i);if(from)connect(n.id,i);}}}><title>{n.id+" 输入 "+(i+1)}</title></circle>)}
        </g>)}
      </svg>
      <p className={styles.wiringHint}>{state?"粗线为 1，虚线为 0。":"拖动可换位。点端口接线。"}</p>
      <div className={styles.wireControls}>
        <label>起点<select aria-label="连线起点" value={from} onChange={e=>setFrom(e.target.value)}><option value="">选输出端</option>
          {net.nodes.filter(n=>n.type!=="Output").map(n=><option key={n.id}>{n.id}</option>)}</select></label>
        <label>终点<select aria-label="连线终点" value={target} onChange={e=>setTarget(e.target.value)}><option value="">选输入端</option>
          {net.nodes.flatMap(n=>Array.from({length:inputCount(n.type)},(_,i)=><option key={n.id+"/"+i} value={n.id+"/"+i}>{n.id+" / "+(i+1)}</option>))}</select></label>
        <button type="button" disabled={!from||!target||!validDraft} onClick={()=>connect(target.split("/")[0],Number(target.split("/")[1]))}>接线</button>
        <button type="button" disabled={!target||!validDraft} onClick={()=>connect(target.split("/")[0],Number(target.split("/")[1]),true)}>断开</button>
      </div>
      <details className={styles.help}><summary>编辑电路 JSON</summary>
        <textarea aria-label="电路 JSON" maxLength={2048} className={styles.code} rows={5} spellCheck={false} value={source} onChange={e=>publish(e.target.value)}/>
      </details>
      <div className={styles.row}><span>输入开关</span>{inputs.map(n=><button type="button" key={n.id} aria-pressed={!!values[n.id]} onClick={()=>setValues(v=>({...v,[n.id]:!v[n.id]}))}>{n.id+" "+(values[n.id]?"1":"0")}</button>)}</div>
      <label className={styles.guess}>我的猜想<input maxLength={300} value={hypothesis} onChange={e=>setHypothesis(e.target.value)} placeholder="这组输入会得到几？"/></label>
    </fieldset>
    <div className={styles.actions}><button type="button" onClick={run} disabled={busy || !validDraft}>{busy?"仿真中…":"运行电路"}</button>
      <a href="/lab-runtime/licenses/digitaljs.txt">开源许可</a></div>
    {error && <p role="alert">{error}</p>}
    {trial && <RuntimeEvidence key={round} trial={trial} previous={trials.length>1?trials[0]:initial}
      onResult={!busy && trial.parameters.source===source && trial.parameters.bits===currentBits ? onResult : undefined}/>}
  </section>;
}
