"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Icon } from "@iconify/react";
import { courseUnits, studyUnitHref } from "@/lib/courseReadings";
import { kindLabels, knowledgeHref, languageLabel, type Catalog, type ResourceDetail, type ResourceFilters, type ResourceSummary } from "./resources";

const ResourceReader = dynamic(() => import("./ResourceReader"), {
  loading: () => <p className="knowledge-notice" role="status">正在打开阅读页…</p>,
});
const pageSize = 12;
const initialFilters: ResourceFilters = { q: "", subject: "", kind: "", page: 1 };

type RequestState = { key: string } & ({ payload: Catalog | ResourceDetail } | { error: string });

export function ResourceLibrary() {
  const params = useSearchParams();
  const q = params.get("q")?.trim().slice(0, 160) ?? "";
  const subject = params.get("subject") ?? "";
  const kind = params.get("kind") ?? "";
  const course = params.get("course") ?? "";
  const requestedPage = params.get("page") ?? "1";
  const page = /^[1-9]\d{0,6}$/.test(requestedPage) ? Number(requestedPage) : 1;
  const source = params.get("source") ?? "";
  const chapter = params.get("chapter") ?? "";
  const filters = { q, subject, kind, page, course };
  const request = source
    ? new URLSearchParams(chapter ? { source, chapter } : { source })
    : new URLSearchParams({ q, subject, kind, course, page: String(page), size: String(pageSize) });
  const url = `/api/resources?${request}`;
  const [attempt, setAttempt] = useState(0);
  const key = `${url}:${attempt}`;
  const [result, setResult] = useState<RequestState>();

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (!response.ok) {
          const error = response.status === 404 ? "当前目录没有这条资源。" :
            response.status === 400 ? "资源链接有误。" : "资源库暂不可用。";
          if (!controller.signal.aborted) setResult({ key, error });
          return;
        }
        const payload = await response.json();
        if (!controller.signal.aborted) setResult({ key, payload });
      } catch {
        if (!controller.signal.aborted) setResult({ key, error: "资源库暂不可用。" });
      }
    }
    void load();
    return () => controller.abort();
  }, [url, key]);

  const state = result?.key === key ? result : undefined;
  const catalog = state && "payload" in state && "resources" in state.payload ? state.payload : undefined;
  const failure = state && "error" in state ? <div className="knowledge-notice" role="alert">
    <p>{state.error}</p>
    {source && <Link href={knowledgeHref(filters)}>返回目录</Link>}
    <button type="button" onClick={() => setAttempt(value => value + 1)}>重新加载</button>
  </div> : null;

  if (source) {
    if (failure) return failure;
    if (!state || !("payload" in state) || !("chapters" in state.payload)) {
      return <p className="knowledge-notice" role="status">正在载入资源…</p>;
    }
    return <ResourceReader key={`${source}:${chapter}`} resource={state.payload} filters={filters} />;
  }

  return <>
    <section className="knowledge-cover" aria-labelledby="knowledge-title">
      <div className="knowledge-cover-film" aria-hidden="true">
        <Image src="/knowledge/cover.webp" alt="" fill sizes="(max-width: 640px) 76vw, 62vw" preload />
      </div>
      <div className="knowledge-frame knowledge-cover-copy">
        <h1 id="knowledge-title">知识中心</h1>
        <p>找教材、读原文、看出处。</p>
        <nav className="av-reading" aria-label="学习入口"><Link href="/knowledge/study#knowledge-map">按课程学习 →</Link><Link href="/knowledge/study#study-progress">学习记录</Link></nav>
        {catalog && <p className="knowledge-inventory"><strong>{catalog.course_total}</strong> 门课程 <span aria-hidden="true">/</span> <strong>{catalog.textbook_total}</strong> 套教材</p>}
      </div>
      <a className="knowledge-photo-credit" href="https://www.pexels.com/photo/disassembled-hard-drive-components-on-black-background-37454689/"
        target="_blank" rel="noopener noreferrer">摄影 · Star Zhang</a>
    </section>
    <section className="knowledge-frame knowledge-catalog" aria-label="资源目录">
      <Form key={q} action="/knowledge" className="knowledge-search" role="search">
        <div className="knowledge-search-label">
          <label htmlFor="knowledge-query">搜教材或章节</label>
          <Link className="knowledge-mobile-history" href="/knowledge/study#study-progress">学习记录</Link>
        </div>
        <div className="knowledge-search-field">
          <Icon icon="lucide:search" width={20} aria-hidden="true" />
          <input id="knowledge-query" type="search" name="q" maxLength={160} defaultValue={q} placeholder="例如：指针、热迁移" />
          {subject && <input type="hidden" name="subject" value={subject} />}
          {kind && <input type="hidden" name="kind" value={kind} />}
          {course && <input type="hidden" name="course" value={course} />}
          <button type="submit">搜索</button>
        </div>
      </Form>
      {failure ?? (catalog ? <CatalogResults catalog={catalog} filters={filters} /> :
        <p className="knowledge-notice" role="status">正在载入资源…</p>)}
    </section>
  </>;
}

function CatalogResults({ catalog, filters }: { catalog: Catalog; filters: ResourceFilters }) {
  const pages = Math.ceil(catalog.total / catalog.size);
  const hasFilters = Boolean(filters.q || filters.subject || filters.kind || filters.course);
  const showCourses = !filters.q && !filters.kind && !filters.course;
  const currentCourse = catalog.courses.find(course => course.id === filters.course);
  const subjectHref = (subject: string) => knowledgeHref({ ...filters, subject, course: undefined, page: 1 });
  const kindHref = (kind: string) => knowledgeHref({ ...filters, kind, page: 1 });

  return <div className="knowledge-browser">
    <aside className="knowledge-subjects">
      <h2>学科</h2>
      <nav aria-label="学科筛选">
        <ul>
          <li><Link prefetch={false} href={subjectHref("")} aria-current={filters.subject === "" || undefined}>
            全部学科 <span>{catalog.catalog_total}</span>
          </Link></li>
          {catalog.subjects.map(subject => <li key={subject.id}>
            <Link prefetch={false} href={subjectHref(subject.id)} aria-current={filters.subject === subject.id || undefined}>
              {subject.title} <span>{subject.count}</span>
            </Link>
          </li>)}
        </ul>
      </nav>
    </aside>
    <div className="knowledge-results" id="resource-results">
      <nav className="knowledge-types" aria-label="资源类型">
        <ul>
          <li><Link prefetch={false} href={kindHref("")} aria-current={filters.kind === "" || undefined}>全部类型</Link></li>
          {catalog.kinds.map(kind => <li key={kind.id}>
            <Link prefetch={false} href={kindHref(kind.id)} aria-current={filters.kind === kind.id || undefined}>
              {kindLabels[kind.id] ?? kind.id} <span>{kind.count}</span>
            </Link>
          </li>)}
        </ul>
      </nav>
      <header className="knowledge-results-head">
        <h2>{filters.q ? "搜索结果" : currentCourse?.title ?? (showCourses ? "课程目录" : "站内学习资料")}</h2>
        <p role="status">{showCourses ? `${catalog.courses.length} 门课程` : `${catalog.total} 条结果`}{hasFilters && <> <Link href={knowledgeHref(initialFilters)}>清除筛选</Link></>}</p>
      </header>
      {showCourses && catalog.courses.length > 0 ? <ul className="knowledge-course-list">
        {catalog.courses.map(course => {
          const courseFilters = { ...filters, course: course.id, page: 1 };
          return <li key={course.id}>
            <div><h3><Link prefetch={false} href={courseUnits[course.id] ? studyUnitHref(courseUnits[course.id]) : knowledgeHref(courseFilters)}>{course.title}</Link></h3>
              <p>{course.textbook_count > 0 ? `${course.textbook_count} 套教材` : "站内示例与练习"}</p></div>
            <Link prefetch={false} className="knowledge-course-materials" href={knowledgeHref(courseFilters)}>{course.material_count} 份课程资料 <Icon icon="lucide:arrow-up-right" width={16} aria-hidden="true" /></Link>
          </li>;
        })}
      </ul> : catalog.resources.length ? <ul className="knowledge-resource-list">
        {catalog.resources.map(resource => <li key={resource.id}><ResourceRow resource={resource} filters={filters} /></li>)}
      </ul> : <div className="knowledge-empty">
        <p>{catalog.total ? "这一页没有资源。" : hasFilters ? "没找到匹配资源。" : "资源库还没有内容。"}</p>
        {catalog.page > 1 && <Link href={knowledgeHref({ ...filters, page: 1 })}>返回第一页</Link>}
      </div>}
      {!showCourses && pages > 1 && <nav className="knowledge-pagination" aria-label="结果分页">
        {catalog.page > 1 && <Link prefetch={false} href={knowledgeHref({ ...filters, page: catalog.page - 1 })}>上一页</Link>}
        <span>第 {catalog.page} / {pages} 页</span>
        {catalog.page < pages && <Link prefetch={false} href={knowledgeHref({ ...filters, page: catalog.page + 1 })}>下一页</Link>}
      </nav>}
    </div>
  </div>;
}

function ResourceRow({ resource, filters }: { resource: ResourceSummary; filters: ResourceFilters }) {
  const { id, metadata, kind, subjects, chapter_count: chapterCount, matches } = resource;
  return <article className="knowledge-resource">
    <p className="knowledge-resource-kind">{kindLabels[kind]}{metadata.nonCommercial && <span>本机预览</span>}</p>
    <div>
      <h3><Link prefetch={false} href={knowledgeHref(filters, id)}>{metadata.title}
        <Icon icon="lucide:arrow-up-right" width={21} aria-hidden="true" />
      </Link></h3>
      <p className="knowledge-resource-meta">
        <span>{languageLabel(metadata.language)}</span><span>{metadata.license}</span>
        {chapterCount > 0 && <span>{chapterCount} 份原文</span>}
      </p>
      <ul className="knowledge-resource-tags" aria-label="学科标签">
        {subjects.map(subject => <li key={subject.id}>
          <Link prefetch={false} href={knowledgeHref({ ...filters, subject: subject.id, page: 1 })}>{subject.title}</Link>
        </li>)}
      </ul>
      {matches.length > 0 && <ul className="knowledge-matches" aria-label="匹配章节">
        {matches.map(match => <li key={match.path}>
          <Link prefetch={false} href={knowledgeHref(filters, id, match.path)}>{match.title}</Link>
        </li>)}
      </ul>}
    </div>
  </article>;
}
