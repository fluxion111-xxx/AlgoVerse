"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useAccountEntry } from "@/components/AuthEntryProvider";
import { WorkbenchIcon as PanelIcon } from "@/components/experiments/WorkbenchIcon";
import { StudyAdvice } from "@/components/StudyAdvice";
import { counterexampleHref, matchCounterexample } from "@/lib/experiments/counterexamples";
import type { LearningRecords } from "@/lib/learningRecords";
import type { GalleryCourse } from "./courseGalleryData";
import { approvedPhotos } from "./coursePhotography";

const dateFormat = new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

function RecordTime({ at }: { at?: string }) {
  if (!at || !Number.isFinite(Date.parse(at))) return null;
  return <time dateTime={at}>{dateFormat.format(new Date(at))}</time>;
}

function LearningBody({ course }: { course?: GalleryCourse }) {
  const { user } = useAccountEntry();
  const accountId = user?.id ?? "guest";
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ accountId: string; attempt: number; records?: LearningRecords }>();
  const current = result?.accountId === accountId && result.attempt === attempt ? result : undefined;
  const records = current?.records;

  useEffect(() => {
    const request = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/knowledge/learning-records", { signal: request.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Learning records unavailable");
        const records: LearningRecords = await response.json();
        if (!request.signal.aborted) setResult({ accountId, attempt, records });
      } catch {
        if (!request.signal.aborted) setResult({ accountId, attempt });
      }
    }
    void load();
    return () => request.abort();
  }, [accountId, attempt]);

  const resume = records?.resume;
  const resumeHref = resume?.href ?? course?.href;
  const photo = resume ? approvedPhotos[resume.program] : course?.photo;
  return <div className="orbit-learning-scroll" aria-busy={!current}>
    {!current ? <p role="status">正在读取学习记录…</p> : !records ? <div role="alert" className="orbit-learning-error">
      <p>暂时读不到学习记录。</p><button type="button" onClick={() => setAttempt(attempt + 1)}>重新读取</button>
    </div> : <>
      <section className="orbit-learning-resume" aria-labelledby="orbit-resume-title">
        <h3 id="orbit-resume-title">{resume ? "继续学习" : "开始学习"}</h3>
        {resumeHref ? <Link href={resumeHref} prefetch={false} className="orbit-learning-resume-link">
          {photo && <img src={photo.src} width={72} height={90} alt="" decoding="async"
            style={{ objectPosition: photo.crop.map(value => value * 100 + "%").join(" ") }} />}
          <span className="orbit-learning-resume-copy">
            <small>{resume ? resume.course : "选中的课程"}</small>
            <strong>{resume?.title ?? course?.title}</strong>
            <span>{resume ? resume.review ? "复习本节" : "继续本节" : "打开课程概览"}<PanelIcon icon="arrow-right" width={15} /></span>
          </span>
        </Link> : <p>从课程索引选择一门课。</p>}
      </section>

      <section aria-labelledby="orbit-recent-title">
        <h3 id="orbit-recent-title">最近学习</h3>
        {records.recent.length ? <ol className="orbit-learning-timeline">{records.recent.map(item => <li key={item.href}>
          <Link href={item.href} prefetch={false}>
            <span className="orbit-learning-time"><RecordTime at={item.at} /><small>{item.activity}</small></span>
            <strong>{item.title}</strong><span className="orbit-learning-meta">{item.course} · {item.chapter}</span>
          </Link>
        </li>)}</ol> : <p>读完一节或答题后可查看。</p>}
      </section>

      <section aria-labelledby="orbit-progress-title">
        <div className="orbit-learning-section-head">
          <h3 id="orbit-progress-title">课程进度</h3><small>{records.progress.length} / {records.courseCount} 门已开始</small>
        </div>
        {records.progress.length ? <ul className="orbit-learning-list">{records.progress.map(item => <li key={item.id}>
          <Link href={item.href} prefetch={false} className="orbit-learning-meter">
            <strong>{item.title}</strong><span>{Math.round(item.studied / item.total * 100)}<small>%</small></span>
            <progress value={item.studied} max={item.total} aria-label={item.title + "进度"} />
            <small>{item.studied} / {item.total} 节</small>
          </Link>
        </li>)}</ul> : <p>按已读或已答题的小节统计。</p>}
      </section>

      <section aria-labelledby="orbit-mistakes-title" className="orbit-learning-review">
        <div className="orbit-learning-section-head">
          <h3 id="orbit-mistakes-title"><PanelIcon icon="notebook-pen" width={16} />错题记录</h3>
          {records.mistakes.length > 0 && <small>{records.mistakeCount} 道待复习</small>}
        </div>
        {records.mistakes.length ? <details className="orbit-learning-mistakes">
          <summary>{records.mistakeCount > records.mistakes.length ? `查看最近 ${records.mistakes.length} 道` : "查看错题"}
            <PanelIcon icon="chevron-down" width={15} /></summary>
          <ol className="orbit-learning-list">{records.mistakes.map((item, index) => {
            const ce = matchCounterexample({ topicId: item.id, prompt: `${item.course} ${item.title} ${item.prompt}` });
            return <li key={item.id}>
              <Link href={item.href} prefetch={false}>
                <span className="orbit-question-number">{String(index + 1).padStart(2, "0")}</span>
                <span><strong>{item.prompt}</strong><small>{item.course} · {item.title}</small><RecordTime at={item.at} /></span>
                <PanelIcon icon="arrow-up-right" width={14} />
              </Link>
              <Link href={counterexampleHref(ce, { prompt: item.prompt })} prefetch={false}
                style={{ display: "inline-flex", marginLeft: 28, marginBottom: 6, fontSize: 12, color: "#d6d7d2", textDecoration: "underline", textUnderlineOffset: 3 }}>
                反例实验验证 ↗
              </Link>
            </li>;
          })}</ol>
        </details> : <p>暂无待复习的错题。</p>}
      </section>
      <div className="orbit-learning-advice">
        <PanelIcon icon="sparkles" width={16} />
        <StudyAdvice key={accountId} program={records.progress.length ? undefined : course?.id} />
      </div>
    </>}
  </div>;
}

export const LearningDrawer = memo(function LearningDrawer({ getSelectedCourse, initialOpen }: {
  getSelectedCourse: () => GalleryCourse | undefined;
  initialOpen: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [view, setView] = useState<{ open: boolean; course?: GalleryCourse; session: number } | null>(null);
  const open = !!view?.open;

  const expand = useCallback(() => {
    const course = getSelectedCourse();
    setView(previous => previous?.open ? previous : { open: true, course, session: (previous?.session ?? 0) + 1 });
  }, [getSelectedCourse]);

  const collapse = useCallback(() => {
    trigger.current?.focus({ preventScroll: true });
    setView(previous => previous && { ...previous, open: false });
    const url = new URL(location.href);
    if (url.searchParams.get("panel") === "learning") {
      url.searchParams.delete("panel");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  }, []);

  useEffect(() => {
    if (!initialOpen) return;
    const frame = requestAnimationFrame(expand);
    return () => cancelAnimationFrame(frame);
  }, [initialOpen, expand]);

  useEffect(() => {
    if (!open) return;
    heading.current?.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector(":modal")) collapse();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [open, collapse]);

  // Keep the contents visible through the exit transition, then release the session.
  useEffect(() => {
    if (!view || view.open) return;
    const timeout = window.setTimeout(() => setView(null), 340);
    return () => window.clearTimeout(timeout);
  }, [view]);

  return <div className="orbit-learning-dock" data-open={open}>
    <button ref={trigger} type="button" className="orbit-learning-trigger" onClick={open ? collapse : expand}
      aria-label={open ? "收起学习记录" : "打开学习记录"} aria-controls="orbit-learning-records" aria-expanded={open}>
      <PanelIcon icon={open ? "panel-right-close" : "history"} width={17} />
      <span>学习记录</span>
    </button>
    <aside id="orbit-learning-records" className="orbit-learning-panel" inert={!open} aria-hidden={!open}
      aria-labelledby="orbit-learning-title">
      <header className="orbit-learning-head">
        <h2 id="orbit-learning-title" ref={heading} tabIndex={-1}>学习记录</h2>
        <button type="button" onClick={collapse} aria-label="关闭学习记录"><PanelIcon icon="x" width={18} /></button>
      </header>
      {view && <LearningBody key={view.session} course={view.course} />}
    </aside>
  </div>;
});
