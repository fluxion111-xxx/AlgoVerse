"use client";

import dynamic from "next/dynamic";
import { useEffect,useRef,useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SiteIcon } from "@/components/SiteIcon";
import { useHomeReducedMotion } from "./useHomeReducedMotion";

const LabViewport=dynamic(()=>import("./LabViewport").then(m=>m.LabViewport),{ssr:false});
const exhibits=[
  {name:"曲面细分",title:"一把壶，多少个面？",detail:"左侧看高光，右侧读网格。",control:"曲面分段",min:2,max:16,initial:7,unit:"段"},
  {name:"模型训练",title:"看见异或的分界",detail:"曲面高度表示网络输出。",control:"训练轮数",min:1,max:180,initial:70,unit:"轮"},
] as const;
export function HomeLabShowcase({links,count}:{links:string[];count:number}){
  const track=useRef<HTMLElement>(null),stage=useRef<HTMLDivElement>(null);
  const [scene,setScene]=useState(0),[samples,setSamples]=useState<number[]>(exhibits.map(s=>s.initial));
  const [read,setRead]=useState(""),reduced=useHomeReducedMotion();
  useEffect(()=>{
    if(reduced)return;
    gsap.registerPlugin(ScrollTrigger);
    let lastHalf=0;
    const trigger=ScrollTrigger.create({trigger:track.current,start:()=>"top top+="+parseFloat(getComputedStyle(stage.current!).top),
      end:()=>"+="+Math.max(1,track.current!.offsetHeight-stage.current!.offsetHeight),invalidateOnRefresh:true,
      onUpdate:self=>{const half=Number(self.progress>=.52);if(half!==lastHalf){lastHalf=half;setScene(half);}}});
    return ()=>trigger.kill();
  },[reduced]);
  const item=exhibits[scene];
  return <section ref={track} id="experiment" className="av-lab-track" aria-labelledby="home-lab-title">
    <div ref={stage} className="av-lab-stage"><div className="av-wrap av-lab-inner">
      <header className="av-section-bar"><h2 id="home-lab-title">实验中心</h2><a href="/experiments">全部 {count} 个实验室 <SiteIcon name="arrow-up-right" size={15}/></a></header>
      <div className="av-lab-body">
        <div className="av-lab-description" key={scene}><div className="av-lab-marker">{scene===0?"01":"02"} <span>/ 02</span></div>
          <h3>{item.title}</h3><p>{item.detail}</p><a className="av-inline" href={links[scene]}>进入工作台 <SiteIcon name="arrow-up-right" size={16}/></a>
        </div>
        <LabViewport scene={scene} value={samples[scene]} onRead={setRead}/>
      </div>
      <div className="av-lab-console">
        <nav aria-label="切换实验">{exhibits.map((s,i)=><button key={s.name} aria-pressed={scene===i} onClick={()=>setScene(i)}>{s.name}</button>)}</nav>
        <label className="av-range"><span>{item.control}</span><input aria-label={item.control} type="range" min={item.min} max={item.max} value={samples[scene]} onChange={e=>{const n=Number(e.target.value);setSamples(values=>values.map((v,i)=>i===scene?n:v));}}/><output>{samples[scene]} {item.unit}</output></label>
        <span className="av-measure">{read}</span>
      </div>
    </div></div>
  </section>;
}

