"use client";
import { useState } from "react";
import type { CurriculumLab } from "@/lib/experiments/curriculumLabs";
import type { CurriculumTrace } from "@/lib/experiments/curriculumLab";

export function TraceReader({lab,parameters,result}:{lab:CurriculumLab["curriculum"];parameters:Record<string,unknown>;result?:CurriculumTrace}) {
  const [index,setIndex]=useState(0);
  if (!result) return <section className="trace-reader"><h3>输入预览</h3>
    {lab.fields.map(([key,field])=>{
      const value=parameters[key];
      const numbers=Array.isArray(value)&&value.length && value.every(n=>typeof n==="number" && Number.isFinite(n)) ? value as number[] : null;
      const scale=numbers?Math.max(1,...numbers.map(Math.abs)):1;
      return <div className="trace-input" key={key}><small>{field.label}</small>{numbers ?
        <div className="trace-values">{numbers.map((n,i)=><div key={i}><i style={{height:Math.max(2,Math.abs(n)/scale*55)}}/><b>{n}</b></div>)}</div>
        : <pre>{Array.isArray(value)?value.map(row=>Array.isArray(row)?row.join("   "):String(row)).join("\n"):String(value??"")}</pre>}</div>;
    })}</section>;
  const last=result.steps.length-1;
  const step=Math.min(index,last);
  return <section className="trace-reader"><div className="lab-section-head"><h3>运行轨迹</h3><span>{step+1} / {last+1}</span></div>
    {step>=0 ? <><dl className="trace-cells">{result.steps[step].map((v,i)=><div key={i}><dt>{lab.columns[i]}</dt><dd>{v}</dd></div>)}</dl>
      <div className="trace-slider"><button type="button" disabled={step===0} onClick={()=>setIndex(step-1)}>上一步</button>
        <input type="range" aria-label="运行步骤" min={0} max={last} value={step} onChange={e=>setIndex(+e.target.value)}/>
        <button type="button" disabled={step===last} onClick={()=>setIndex(step+1)}>下一步</button></div>
      <details><summary>完整轨迹</summary><div className="lab-table-scroll"><table><thead><tr>{lab.columns.map((c,i)=><th key={i}>{c}</th>)}</tr></thead>
        <tbody>{result.steps.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></details></> : <p>本轮没有执行步骤。</p>}
  </section>;
}
