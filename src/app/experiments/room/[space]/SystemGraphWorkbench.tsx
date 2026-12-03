"use client";

import { useEffect, useId, useMemo, useState, type RefObject } from "react";
import { diskSchedulingLab, waitCycleLab } from "@/lib/experiments/curriculumSystems";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import "./resource-workbench.css";

type Props = { language: RoomLanguage; observation: RefObject<Record<string,string>> };
const disk = diskSchedulingLab.preset(0);
const waits = waitCycleLab.preset(0);

function Seek({language, observation}:Props) {
  const en = language === "en";
  const [head, setHead] = useState(disk.diskHead);
  const [requests, setRequests] = useState(disk.diskRequests);
  const [step, setStep] = useState(1);
  const [track, setTrack] = useState(95);
  const [play, setPlay] = useState(false);
  const run = useMemo(() => diskSchedulingLab.run({...disk, diskHead:head, diskRequests:requests}), [head, requests]);
  useEffect(() => {
    if (!play) return;
    if (step >= requests.length) { setPlay(false); return; }
    const timer = setTimeout(() => setStep(step + 1), 550);
    return () => clearTimeout(timer);
  }, [play, step, requests.length]);
  useEffect(() => {
    observation.current = {algorithm:"FCFS / SSTF", processes:JSON.stringify({head,requests}), playback:String(step), lastRun:JSON.stringify({metrics:run.metrics,frame:run.steps[step-1]})};
  }, [head, requests, step, run, observation]);
  function add(value:number) {
    if (requests.length >= 24) return;
    setPlay(false); setTrack(value); setRequests([...requests,value]);
  }
  function seek(value:number) {setPlay(false);setStep(value);}
  const axis = Math.max(50, Math.ceil(Math.max(head, ...requests)/50)*50);
  const height = 70 + 18 * requests.length;
  const x = (value:number) => 40 + 530*value/axis;
  const y = (index:number) => 25 + index*18;
  return <section className="resource-workbench" data-disk-graph>
    <section className="resource-stage">
      <p>{en?"Teaching simulation · Seek distance in tracks":"教学仿真 · 按磁道数计移动距离"}</p>
      <h2>{en?"Disk head travel":"磁头寻道"}</h2>
      <p>{en?"Each row is a serviced request. Compare FCFS (solid) with SSTF (dashed).":"每行服务一个请求。实线是 FCFS，虚线是 SSTF。"}</p>
      <svg viewBox={`0 0 615 ${height}`} className="system-seek-chart" role="img" aria-label={en?"Track position by service order":"按服务顺序显示磁头位置"}>
        {[0,1,2,3,4].map(i => <g key={i}><line x1={x(axis*i/4)} x2={x(axis*i/4)} y1={18} y2={height-25} stroke="#535b57"/><text x={x(axis*i/4)} y={height-7} textAnchor="middle">{Math.round(axis*i/4)}</text></g>)}
        {[1,3].map(column => {
          const path = [head,...run.steps.slice(0,step).map(row=>Number(row[column]))];
          return <g key={column} data-seek-path={column===1?"FCFS":"SSTF"}>
            <polyline fill="none" stroke={column===1?"#a6cbb8":"#ebcca0"} strokeWidth="2.5" strokeDasharray={column===3?"7 3":undefined}
              points={path.map((value,i) => x(value)+","+y(i)).join(" ")}/>
            {path.map((value,i)=><circle key={i} cx={x(value)} cy={y(i)} r={column===1?5:3} fill={column===1?"#8bc1a6":"#eed4ae"}><title>{value}</title></circle>)}
          </g>;
        })}
      </svg>
      <div className="resource-progress">
        <button disabled={!step} onClick={()=>seek(step-1)}>{en?"Previous":"上一步"}</button><button disabled={step===requests.length} onClick={()=>seek(step+1)}>{en?"Next":"下一步"}</button>
        <button onClick={()=>{if (!play && step===requests.length) setStep(0);setPlay(!play);}}>{play?(en?"Pause":"暂停"):(en?"Play":"播放")}</button>
        <input type="range" aria-label={en?"Service progress":"服务进度"} min={0} max={requests.length} value={step} onChange={event=>seek(Number(event.target.value))}/>
      </div>
      <p><output data-seek-metrics>FCFS {run.metrics.fcfsSeek} · SSTF {run.metrics.sstfSeek}</output> {en?"tracks in the whole queue":"磁道（整串请求）"}</p>
    </section>
    <aside className="resource-controls">
      <label>{en?"Initial head":"磁头起点"} · {head}<input type="range" min={0} max={499} value={head} onChange={event=>{setHead(Number(event.target.value));setPlay(false);}}/></label>
      <label>{en?"Request track":"请求磁道"} · {track}<input type="range" min={0} max={499} value={track} onChange={event=>setTrack(Number(event.target.value))}/></label>
      <button disabled={requests.length>=24} onClick={()=>add(track)}>{en?"Append request":"追加请求"}</button>
      <p>{en?"Select a queued track to remove it.":"选择队列中的磁道可移除请求。"}</p>
      <div className="resource-progress">{requests.map((value,i)=><button key={i} disabled={requests.length===1} aria-label={(en?"Remove request ":"移除请求 ")+(i+1)+" · "+value} onClick={()=>{
        setRequests(requests.filter((_,n)=>n!==i));seek(Math.min(step,requests.length-1));}}>{value}</button>)}</div>
      <button onClick={()=>{setHead(disk.diskHead);setRequests(disk.diskRequests);seek(1);}}>{en?"Reset sample":"恢复示例"}</button>
    </aside>
  </section>;
}

function Waiting({language,observation}:Props) {
  const en = language === "en";
  const marker = useId().replace(/[^\w-]/g,"");
  const [edges, setEdges] = useState(waits.waitGraphEdges);
  const [first,setFirst] = useState<number>();
  const run = useMemo(()=>waitCycleLab.run({...waits,waitGraphEdges:edges}),[edges]);
  const points = run.steps.map((_,i)=>{const angle=i*Math.PI/3-Math.PI/2;return {x:240+157*Math.cos(angle),y:182+125*Math.sin(angle)};});
  function pick(target:number) {
    if (first===undefined) {setFirst(target);return;}
    const exists=edges.some(([a,b])=>a===first && b===target);
    if (exists) setEdges(edges.filter(([a,b])=>a!==first||b!==target));
    else if (edges.length<24) setEdges([...edges,[first,target]]);
    setFirst(undefined);
  }
  useEffect(()=>{
    observation.current={algorithm:"Wait-for graph",processes:JSON.stringify(edges),playback:first===undefined?"":String(first),lastRun:JSON.stringify(run.metrics)};
  },[observation,edges,first,run]);
  return <section className="resource-workbench" data-wait-graph>
    <section className="resource-stage">
      <p>{en?"Teaching simulation · One instance per resource":"教学仿真 · 每种资源一个实例"}</p>
      <h2>{en?"Wait-for graph":"进程等待图"}</h2>
      <p>{en?"Choose the waiting process, then the holder, to toggle an arrow.":"依次选择等待者与持有者，即可切换等待边。"}</p>
      <svg viewBox="0 0 480 365" className="system-wait-chart" aria-label={en?"Editable wait-for graph":"可编辑等待图"}>
        <defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#b8c3bc"/></marker></defs>
        {edges.map(([a,b])=>{
          const p=points[a], q=points[b], len=Math.hypot(q.x-p.x,q.y-p.y)||1;
          const dx=(q.x-p.x)/len,dy=(q.y-p.y)/len;
          const d=a===b?`M${p.x+15} ${p.y-17} c45 -55 62 35 8 29`:
            `M${p.x+dx*28-dy*4} ${p.y+dy*28+dx*4} L${q.x-dx*28-dy*4} ${q.y-dy*28+dx*4}`;
          return <path key={a+"-"+b} d={d} fill="none" stroke="#acb9b2" strokeWidth={2} markerEnd={`url(#${marker})`}/>;
        })}
        {points.map((point,i)=>{
          const status=String(run.steps[i][3]);
          const caption=status==="在环上"?(en?"in cycle":"在环上"):status==="受环牵连"?(en?"dependent":"受牵连"):(en?"clear":"畅通");
          return <g transform={`translate(${point.x} ${point.y})`} key={i} data-wait-node={i} role="button" tabIndex={0} aria-label={"P"+i+" · "+caption} aria-pressed={first===i}
            onClick={()=>pick(i)} onKeyDown={event=>{if(event.key==="Enter" || event.key===" "){event.preventDefault();pick(i);}}}>
            <circle r={25} stroke={first===i?"#fff":"#aebcb2"} strokeWidth={first===i?4:1.5} fill={status==="在环上"?"#775448":status==="受环牵连"?"#665f42":"#3a534a"}/>
            <text textAnchor="middle" y={3}>P{i}</text><text textAnchor="middle" y={42}>{caption}</text>
          </g>;
        })}
      </svg>
      <output data-wait-metrics>{en?"In cycle":"环上"} {run.metrics.waitCycleCount} · {en?"Dependent":"受牵连"} {run.metrics.waitCycleDependent}</output>
    </section>
    <aside className="resource-controls"><h3>{en?"Waiting edges":"等待边"}</h3>
      <p aria-live="polite">{first===undefined?(en?"Select a waiter.":"选择等待者。"):(en?"Now select who P":"接下来选 P")+first+(en?" is waiting for.":" 正在等谁。")}</p>
      <div className="resource-progress">{edges.map(([a,b])=><button key={a+"-"+b} onClick={()=>{setEdges(edges.filter(([x,y])=>x!==a||y!==b));setFirst(undefined);}} title={en?"Remove this edge":"移除此边"}>P{a} → P{b}</button>)}</div>
      <button onClick={()=>{setEdges(waits.waitGraphEdges);setFirst(undefined);}}>{en?"Reset sample":"恢复示例"}</button>
    </aside>
  </section>;
}
export function SystemGraphWorkbench({lesson,...props}:Props & {lesson?:string}) {
  return lesson==="wait-cycle"?<Waiting {...props}/>:<Seek {...props}/>;
}
