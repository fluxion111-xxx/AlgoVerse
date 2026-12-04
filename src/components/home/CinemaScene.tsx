"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SiteIcon } from "@/components/SiteIcon";
import { useHomeReducedMotion } from "./useHomeReducedMotion";
import type { HardwareMotion } from "./HardwareCanvas";
import "./hardware-hero.css";

const HardwareCanvas=dynamic(()=>import("./HardwareCanvas").then(m=>m.HardwareCanvas),{ssr:false});
const scenes=[
  {name:"芯片架构",title:"走进一枚芯片",detail:"Caravel 裸片与金属互连",tag:"SKY130",action:"分离金属层",back:"合拢金属层"},
  {name:"算法与结构",title:"把空间折进一条路径",detail:"沿三维希尔伯特曲线访问 64 个位置",tag:"Hilbert",action:"推近路径",back:"拉远路径"},
  {name:"系统与网络",title:"一个包，经过哪条路？",detail:"跟随双路由实验的逐跳记录",tag:"A → B → D",action:"推近链路",back:"拉远链路"},
  {name:"人工智能",title:"机器怎样看见边缘？",detail:"从灰度输入到两向卷积响应",tag:"3 × 1",action:"展开特征图",back:"合拢特征图"},
] as const;

export function CinemaScene(){
  const runway=useRef<HTMLElement>(null),stage=useRef<HTMLDivElement>(null);
  const state=useRef<HardwareMotion>({progress:0,opened:null,x:0,y:0,reduced:false});
  const reduced=useHomeReducedMotion();
  const [index,setIndex]=useState(0),[ready,setReady]=useState(false),[paused,setPaused]=useState(false);
  const [open,setOpen]=useState(false),[inView,setInView]=useState(true),[tracking,setTracking]=useState(false);
  const [fade,setFade]=useState(false);
  const pending=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>{state.current.reduced=reduced;},[reduced]);
  useLayoutEffect(()=>{
    const head=document.querySelector(".av-header");
    if(!head)return;
    const sizing=new ResizeObserver(()=>runway.current?.style.setProperty("--hardware-header",head.getBoundingClientRect().height+"px"));
    sizing.observe(head);return ()=>sizing.disconnect();
  },[]);
  useEffect(()=>{
    const observed=stage.current!;
    let intersecting=true;
    const update=()=>setInView(intersecting&&!document.hidden);
    const observer=new IntersectionObserver(([e])=>{intersecting=e.intersectionRatio>.6;update();},{threshold:[0,.6,1]});
    observer.observe(observed);document.addEventListener("visibilitychange",update);
    return ()=>{observer.disconnect();document.removeEventListener("visibilitychange",update);};
  },[]);
  useEffect(()=>{
    if(reduced){state.current.progress=0;return;}
    gsap.registerPlugin(ScrollTrigger);
    const control=ScrollTrigger.create({trigger:runway.current,start:()=> "top top+="+parseFloat(getComputedStyle(stage.current!).top),
      end:()=>"+="+Math.max(1,runway.current!.offsetHeight-stage.current!.offsetHeight),invalidateOnRefresh:true,
      onUpdate:({progress})=>{
        state.current.progress=progress;state.current.opened=null;setOpen(progress>.5);setTracking(progress>.015);
        stage.current?.style.setProperty("--pull",progress.toFixed(3));
      }});
    return ()=>control.kill();
  },[reduced]);
  const select=useCallback((next:number,manual:boolean)=>{
    if(pending.current)clearTimeout(pending.current);
    if(manual)setPaused(true);
    if(next===index){setFade(false);return;}
    setFade(true);
    pending.current=setTimeout(()=>{
      setReady(false);setIndex(next);state.current.opened=null;setOpen(state.current.progress>.5);setFade(false);pending.current=null;
    },reduced?0:270);
  },[index,reduced]);
  useEffect(()=>()=>{if(pending.current)clearTimeout(pending.current);},[]);
  useEffect(()=>{
    if(reduced||paused||!inView||tracking)return;
    const timer=setTimeout(()=>select((index+1)%scenes.length,false),15000);
    return ()=>clearTimeout(timer);
  },[reduced,paused,inView,tracking,index,select]);
  const markReady=useCallback(()=>setReady(true),[]);
  const markLost=useCallback(()=>setReady(false),[]);
  const view=scenes[index];
  return <section ref={runway} className="av-hardware-runway" aria-label="计算机科学场景">
    <div ref={stage} className="av-hardware-stage" data-scene={index} data-fade={fade} data-ready={ready} data-open={open}
      onPointerMove={event=>{if(event.pointerType==="mouse"&&!reduced){const r=event.currentTarget.getBoundingClientRect();state.current.x=(event.clientX-r.left)/r.width-.5;state.current.y=(event.clientY-r.top)/r.height-.5;}}}
      onPointerLeave={()=>{state.current.x=state.current.y=0;}}>
      <div className="av-hardware-media" aria-hidden="true">
        <picture key={index} className="av-exhibit-poster"><source media="(max-width: 720px)" srcSet={`/home-media/exhibit-${index}-mobile${open?"-open":""}.webp`}/>
          <img alt="" fetchPriority={index===0?"high":"auto"} src={`/home-media/exhibit-${index}${open?"-open":""}.webp`}/></picture>
        <HardwareCanvas index={index} state={state} ready={markReady} onLoss={markLost}/>
      </div>
      <div className="av-hero-heading" key={index}><p>{view.name}</p><h1><span>{view.title}</span></h1></div>
      <div className="av-hero-foot av-wrap">
        <div className="av-hero-caption"><div><i aria-hidden="true"/><span>{view.tag}</span></div><p>{view.detail}</p></div>
        <div className="av-scene-ops">
          <button className="av-layer-button" type="button" aria-pressed={open} onClick={()=>{state.current.opened=!open;setOpen(!open);setPaused(true);}}>{open?view.back:view.action}</button>
          <div className="av-carousel" aria-label="首屏场景选择">
            <button aria-label="上一场景" onClick={()=>select((index+3)%4,true)}><SiteIcon name="chevron-right" size={15}/></button>
            <span aria-live={paused?"polite":"off"}>{String(index+1).padStart(2,"0")} <em>/ 04</em></span>
            <button aria-label="下一场景" onClick={()=>select((index+1)%4,true)}><SiteIcon name="chevron-right" size={15}/></button>
            {!reduced&&<button aria-label={paused?"自动播放":"暂停轮播"} onClick={()=>setPaused(!paused)}><SiteIcon name={paused?"play":"pause"} size={13}/></button>}
          </div>
        </div>
      </div>
    </div>
  </section>;
}

