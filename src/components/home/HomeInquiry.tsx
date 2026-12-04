"use client";

import { useActionState,useRef,useState,type ReactNode } from "react";
import { openExperimentQuestion } from "@/app/experiments/actions";
import { SiteIcon } from "@/components/SiteIcon";
import { maxQuestionLength } from "@/lib/experimentCreator";

const questions=["曲面细分怎样改变高光？","异或为什么需要非线性？","怎样缩短常用字符的编码？"];
export function HomeInquiry({children}:{children:ReactNode}){
  const [error,submit,saving]=useActionState(openExperimentQuestion,"");
  const [question,setQuestion]=useState("");
  const field=useRef<HTMLTextAreaElement>(null);
  return <section id="home-ask" className="av-inquiry" aria-labelledby="home-inquiry-title"><div className="av-wrap">
    <header className="av-section-bar"><h2 id="home-inquiry-title">自由探索</h2><a href="/ai-tutor">打开 AI 助教 <SiteIcon name="arrow-up-right" size={15}/></a></header>
    <div className="av-inquiry-grid"><div><h3>还有什么想验证？</h3>
      <div className="av-ideas" aria-label="选择探究问题">{questions.map(q=><button type="button" key={q} onClick={()=>{setQuestion(q);field.current?.focus();}}>{q}<SiteIcon name="chevron-right" size={14}/></button>)}</div>
      {children}
    </div>
    <form action={submit} className="av-question" aria-busy={saving}>
      <label htmlFor="home-question">我的探究问题</label>
      <textarea ref={field} id="home-question" name="question" maxLength={maxQuestionLength} required readOnly={saving} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="写下你观察到的现象…" aria-describedby={error?"question-error":undefined}/>
      {error&&<p role="alert" id="question-error">{error}</p>}
      <div><a href="/ai-tutor" className="av-inline">先问阿洛 <SiteIcon name="arrow-up-right" size={15}/></a><button type="submit" className="av-submit" disabled={saving}>{saving?"正在创建…":"创建探究"}<SiteIcon name="arrow-up-right" size={15}/></button></div>
    </form></div>
  </div></section>;
}

