import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteIcon } from "@/components/SiteIcon";
import { CinemaScene } from "@/components/home/CinemaScene";
import { HomeLabShowcase } from "@/components/home/HomeLabShowcase";
import { HomeInquiry } from "@/components/home/HomeInquiry";
import { labHref } from "@/lib/experimentCatalog";
import { getKnowledgeTopic } from "@/lib/knowledge";
import { courseTopicHref } from "@/lib/learningCatalog";
import { labSpaces } from "@/lib/labSpaces";
import { huffmanCodingLab } from "@/lib/experiments/curriculumAlgorithms";
import { xorTask } from "@/lib/labTasks/learning";
import { secondGraphics } from "@/lib/experiments/secondRoundGraphics";
import { agentWorkbenchLink } from "@/lib/navigation";
import { getWorkbenchResume } from "@/lib/server/experimentRecords";
import "./home-laboratory.css";

export const metadata: Metadata = {title:"智算万象 · 探索首页"};
const teapot=secondGraphics.teapot;
const readings=[
  {name:"前缀编码",course:"数据结构与算法",topic:huffmanCodingLab.curriculum.topics[0],task:huffmanCodingLab.id},
  {name:"非线性激活",course:"人工智能基础",topic:xorTask.topicIds[0],task:xorTask.id},
  {name:"索引与绘制",course:"计算机图形学",topic:teapot.topicIds[0],task:teapot.id},
];
async function ResumeExperiment(){
  const resume=await getWorkbenchResume().catch(()=>null);
  if(!resume?.item&&!resume?.partial)return null;
  return <a className="av-inline" href={resume.partial?agentWorkbenchLink():resume.item?.href??agentWorkbenchLink()}>继续上次实验 <SiteIcon name="arrow-up-right" size={15}/></a>;
}
function HomeKnowledge(){
  const run=huffmanCodingLab.run({...huffmanCodingLab.preset(0),huffmanWeights:[8,4,2,1]});
  const rows=run.steps.filter(r=>r[0]==="码表");
  return <section id="knowledge" className="av-knowledge" aria-labelledby="home-knowledge-title"><div className="av-wrap">
    <header className="av-section-bar"><h2 id="home-knowledge-title">知识中心</h2><a href="/knowledge">浏览课程 <SiteIcon name="arrow-up-right" size={15}/></a></header>
    <div className="av-reading-grid"><figure className="av-codebook">
      <figcaption><span>哈夫曼码表</span><small>频次 → 编码</small></figcaption>
      <div className="av-code-rows">{rows.map((r,i)=><div className="av-code-row" key={i}>
        <span>{String.fromCharCode(65+i)}</span><span className="av-frequency"><i style={{width:Number(r[2])*11+"%"}}/>{r[2]}</span><strong>{String(r[3])}</strong>
      </div>)}</div>
      <p>定长 {run.metrics.huffmanFixedBits} 位 <span>→</span> 前缀编码 {run.metrics.huffmanBits} 位</p>
    </figure><div className="av-reading-links">{readings.map(r=>{
      const topic=getKnowledgeTopic(r.topic);
      return <article key={r.topic}><p>{r.course}</p><h3><a href={topic?courseTopicHref(topic):"/knowledge"}>{r.name}<SiteIcon name="arrow-up-right" size={18}/></a></h3>
        <a className="av-related" href={labHref(r.task,r.topic)}>对应实验 <SiteIcon name="chevron-right" size={13}/></a></article>;
    })}</div></div>
  </div></section>;
}
export default function Home(){
  return <div className="av-home" data-homepage="laboratory"><a className="av-skip" href="#content">跳至正文</a>
    <main id="content" tabIndex={-1}><CinemaScene/>
      <HomeLabShowcase count={labSpaces.length} links={[labHref(teapot.id),labHref(xorTask.id)]}/>
      <HomeKnowledge/><HomeInquiry><Suspense fallback={null}><ResumeExperiment/></Suspense></HomeInquiry>
    </main><footer className="av-home-footer"><div className="av-wrap"><a href="/" className="av-footer-brand">AlgoVerse <span>智算万象</span></a><a href="/homepage-credits">素材与授权 <SiteIcon name="arrow-up-right" size={13}/></a></div></footer>
  </div>;
}

