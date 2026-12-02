/* Main-site integration of the cinema homepage approved in c1e319f. */
import type { Metadata } from "next";
import { Suspense } from "react";
import { CinemaIdea, CinemaMerge } from "@/components/home/CinemaExperiments";
import { CinemaScene } from "@/components/home/CinemaScene";
import { cinemaRoot, cinemaVisuals } from "@/lib/cinemaHome";
import { agentWorkbenchLink } from "@/lib/navigation";
import { getWorkbenchResume } from "@/lib/server/experimentRecords";
import { labDirectory } from "@/lib/experimentCatalog";
import { getStudioTask } from "@/lib/labTasks/index";

export const metadata: Metadata = { title: "智算万象 · 探索首页" };

const sortingChapter = `/knowledge?${new URLSearchParams({ source: "open-data-structures-java", chapter: "latex/sorting.tex" })}`;
const sqlChapter = `/knowledge?${new URLSearchParams({ source: "practical-databases-zh", chapter: "cn_docs/PART1_SQL/04-multiple-tables/multiple-tables.rst" })}`;
const ideas = labDirectory.flatMap(lab => {
  const task = getStudioTask(lab.id);
  return task ? [task.title + "：" + task.challenge] : [];
});

async function ResumeExperiment() {
  const resume = await getWorkbenchResume().catch(() => null);
  if (!resume?.item && !resume?.partial) return null;
  return <a className="quiet-link" href={resume.partial ? agentWorkbenchLink() : resume.item?.href ?? agentWorkbenchLink()}>继续上次实验</a>;
}

export default function Home() {
  return <div className="cinema-home" data-homepage="cinema">
    <link rel="stylesheet" href={`${cinemaRoot}/cinema.css`} precedence="cinema-home" />
    <a className="skip" href="#content">跳至正文</a>
    <main id="content" tabIndex={-1}>
      <CinemaScene>
        <div className="hero-type">
          <p className="cinema-eyebrow">计算机科学 · AI 学习与实验</p>
          <h1><span><b>让想法，</b></span><span><b>经得起运行。</b></span></h1>
          <p className="hero-lead">从真实知识出发。<br />用实验，回答自己的问题。</p>
          <div className="actions">
            <a className="button pale" href="/experiments">开始一次探究</a>
            <a className="quiet-link" href="/knowledge">打开知识中心</a>
          </div>
        </div>
      </CinemaScene>
      <section className="knowledge-stage" id="knowledge">
        <div className="opening-light" aria-hidden="true"><i /><b /></div>
        <div className="wrap stage-heading">
          <div><p className="cinema-eyebrow">知识中心 / 开源资源</p><h2>理解，从出处开始。</h2></div>
          <a className="quiet-link" href="/knowledge">浏览真实资源</a>
        </div>
        <div className="knowledge-scroll">
          <div className="knowledge-grid wrap">
            <a className="course-feature transform-panel" href="/knowledge?course=data-structures-algorithms">
              <span className="course-frame"><span className="course-depth">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${cinemaVisuals}/cs-study.webp`} alt="技术工作坊里，小组围绕设备和电脑动手实践" loading="lazy" decoding="async" />
              </span></span>
              <div className="feature-copy"><small>开源教材 · 数据结构</small><h3>数据结构与算法</h3><span>打开课程选读</span></div>
            </a>
            <a className="course-reading transform-panel" href={sortingChapter}>
              <div><small>Open Data Structures · 排序</small><h3>归并排序的两半</h3><p>看两段有序记录怎样合并。</p></div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${cinemaVisuals}/merge-runs.svg`} alt="" loading="lazy" decoding="async" />
            </a>
            <a className="course-reading transform-panel" href={sqlChapter}>
              <div><small>数据库实用入门 · SQL</small><h3>查询怎样连接多张表</h3><p>跟着查询，找到返回的行。</p></div>
            </a>
          </div>
        </div>
      </section>
      <div className="fold-interlude" aria-hidden="true"><canvas id="fold-grid" /></div>
      <section className="experiment-section" id="experiment">
        <div className="experiment-layout wrap">
          <div className="experiment-heading">
            <p className="cinema-eyebrow">实验中心 / 轻量体验</p>
            <h2><span className="reveal-line"><span>相同的键，</span></span><br /><span className="reveal-line"><span>会记得来路吗？</span></span></h2>
            <p>每个数字带着原序号。<br />只换同键规则，观察输出。</p>
          </div>
          <CinemaMerge />
        </div>
      </section>
      <div className="edge-interlude" aria-hidden="true"><i /><b /></div>
      <section className="idea-section" id="home-ask">
        <figure className="lab-image">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${cinemaRoot}/media/collaboration.webp`} alt="计算设备旁的工作场景" loading="lazy" />
        </figure>
        <div className="idea-copy">
          <p className="cinema-eyebrow">自由探索</p>
          <h2><span className="reveal-line"><span>你的问题，</span></span><br /><span className="reveal-line"><span>从这里开始。</span></span></h2>
          <CinemaIdea ideas={ideas} />
          <a href="/experiments/lab/sql-join-workshop" className="idea-sql">
            <span>也可直接开始</span><strong>左连接，谁留下？</strong><small>SQL / 查看真实对照</small>
          </a>
          <Suspense fallback={null}><ResumeExperiment /></Suspense>
        </div>
      </section>
      <section className="arlo-band wrap">
        <canvas id="silver-surface" aria-hidden="true" />
        <div><p className="cinema-eyebrow">AI 助教 Arlo</p><h2>带着证据，继续追问。</h2><p>打开助教，讨论你的问题。</p></div>
        <a className="button" href="/ai-tutor" target="_blank" rel="noopener">与 Arlo 讨论</a>
      </section>
    </main>
    <footer className="footer wrap">
      <a className="cinema-brand" href="/">AlgoVerse<small>智算万象</small></a>
      <div><a href="/knowledge">知识中心</a><a href="/experiments">实验中心</a><a href="/ai-tutor" target="_blank" rel="noopener">Arlo 助教</a></div>
      <div className="footer-info"><a href="/homepage-credits">素材来源与授权</a></div>
    </footer>
  </div>;
}
