"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LocalIcon as Icon } from "@/components/LocalIcon";
import { NavigationLink } from "@/components/NavigationLink";
import { courseMaterialsHref, courseStudyHref } from "@/lib/courseRoutes";
import { learningRecordsHref } from "@/lib/learningRecords";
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
  const previousCatalog = result && "payload" in result && "resources" in result.payload ? result.payload : undefined;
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
    <section className="knowledge-cover" data-filtered={Boolean(q || subject || kind || course)} aria-labelledby="knowledge-title">
      <div className="knowledge-cover-film" aria-hidden="true">
        <Image src="/knowledge/cover.webp" alt="" fill sizes="(max-width: 640px) 76vw, 62vw" preload />
      </div>
      <div className="knowledge-frame knowledge-cover-copy">
        <h1 id="knowledge-title">知识中心</h1>
        <p>找教材、读原文、看出处。</p>
        <nav className="av-reading" aria-label="学习入口"><a href="#resource-results">按课程学习 →</a><Link href={learningRecordsHref}>学习记录</Link></nav>
        {catalog && <p className="knowledge-inventory"><strong>{catalog.course_total}</strong> 门课程 <span aria-hidden="true">/</span> <strong>{catalog.textbook_total}</strong> 套教材</p>}
      </div>
      <a className="knowledge-photo-credit" href="https://www.pexels.com/photo/disassembled-hard-drive-components-on-black-background-37454689/"
        target="_blank" rel="noopener noreferrer">摄影 · Star Zhang</a>
    </section>
    <section className="knowledge-frame knowledge-catalog" aria-label="资源目录">
      <Form key={q} action="/knowledge#resource-results" className="knowledge-search" role="search">
        <div className="knowledge-search-label">
          <label htmlFor="knowledge-query">搜课程、教材或章节</label>
          <Link className="knowledge-mobile-history" href={learningRecordsHref}>学习记录</Link>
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
      {failure ?? (previousCatalog ? <CatalogResults catalog={previousCatalog} filters={filters} busy={!catalog} /> :
        <p id="resource-results" className="knowledge-notice" role="status">正在载入资源…</p>)}
    </section>
  </>;
}

function CatalogResults({ catalog, filters, busy }: { catalog: Catalog; filters: ResourceFilters; busy: boolean }) {
  const pages = Math.ceil(catalog.total / catalog.size);
  const hasFilters = Boolean(filters.q || filters.subject || filters.kind || filters.course);
  const showCourses = !filters.kind && !filters.course;
  const showResources = Boolean(filters.q || filters.kind || filters.course);
  const activeSubject = busy ? filters.subject : catalog.selectedSubject ?? filters.subject;
  const subjectList = useRef<HTMLUListElement>(null);
  const directoryHref = (selection: ResourceFilters) => knowledgeHref(selection) + "#resource-results";
  const subjectHref = (subject: string) => directoryHref({ ...filters, subject, course: undefined, page: 1 });
  const empty = (!showCourses || catalog.courses.length === 0) && (!showResources || catalog.resources.length === 0);

  useEffect(() => {
    const list = subjectList.current;
    const active = list?.querySelector<HTMLElement>("li:has([aria-current])");
    if (!list || !active || list.scrollWidth <= list.clientWidth) return;
    const left = active.offsetLeft;
    const right = left + active.offsetWidth;
    if (left < list.scrollLeft) list.scrollLeft = left;
    else if (right > list.scrollLeft + list.clientWidth) list.scrollLeft = right - list.clientWidth;
  }, [activeSubject]);

  return <div className="knowledge-browser" id="resource-results">
    <aside className="knowledge-subjects">
      <h2>学科</h2>
      <nav aria-label="学科筛选">
        <ul ref={subjectList}>
          <li><NavigationLink prefetch={false} href={subjectHref("")} aria-current={!activeSubject ? "page" : undefined}>
            全部学科 <span>{catalog.course_total}</span>
          </NavigationLink></li>
          {catalog.subjects.map(subject => <li key={subject.id}>
            <NavigationLink prefetch={false} href={subjectHref(subject.id)} aria-current={activeSubject === subject.id ? "page" : undefined}>
              {subject.title} <span>{subject.count}</span>
            </NavigationLink>
          </li>)}
        </ul>
      </nav>
    </aside>
    <div className="knowledge-results" aria-busy={busy}>
      <header className="knowledge-results-head">
        <h2>{filters.q ? "搜索结果" : showCourses ? "课程目录" : "站内学习资料"}</h2>
        <p role="status">{busy ? "正在加载…" : showCourses
          ? `${catalog.courses.length} 门课程${showResources ? ` · ${catalog.total} 条资料` : ""}`
          : `${catalog.total} 条结果`}{hasFilters && <> <Link href={directoryHref(initialFilters)}>清除筛选</Link></>}</p>
      </header>
      {!busy && showCourses && catalog.courses.length > 0 && <ul className="knowledge-course-list">
        {catalog.courses.map(course => <li key={course.id}>
          <div>
            <h3><NavigationLink prefetch={false} href={courseStudyHref(course.id)}>{course.title}</NavigationLink></h3>
            {course.description && <p className="knowledge-course-description">{course.description}</p>}
            <p>{course.chapter_count ? `${course.chapter_count} 章 · ` : ""}{course.material_count} 份站内资料</p>
            {catalog.courses.length === 1 && Boolean(course.preview_chapters?.length) && <ol className="knowledge-course-preview" aria-label="课程章节预览">
              {course.preview_chapters?.map(({ key, title }) => <li key={key}>
                <NavigationLink prefetch={false} href={courseStudyHref(course.id, key)}>{title}</NavigationLink>
              </li>)}
            </ol>}
          </div>
          <NavigationLink prefetch={false} className="knowledge-course-materials" href={courseMaterialsHref(course.id)}>
            教材与练习 <Icon icon="lucide:arrow-up-right" width={16} aria-hidden="true" />
          </NavigationLink>
        </li>)}
      </ul>}
      {!busy && showResources && catalog.resources.length > 0 && <>{showCourses && catalog.courses.length > 0 && <h3 className="knowledge-search-resources">匹配的教材与章节</h3>}
        <ul className="knowledge-resource-list">
        {catalog.resources.map(resource => <li key={resource.id}><ResourceRow resource={resource} filters={filters} /></li>)}
      </ul></>}
      {!busy && empty && <div className="knowledge-empty">
        <p>{catalog.total ? "这一页没有资源。" : hasFilters ? "没找到匹配资源。" : "资源库还没有内容。"}</p>
        {catalog.page > 1 && <Link href={knowledgeHref({ ...filters, page: 1 })}>返回第一页</Link>}
      </div>}
      {!busy && showResources && pages > 1 && <nav className="knowledge-pagination" aria-label="结果分页">
        {catalog.page > 1 && <Link prefetch={false} href={directoryHref({ ...filters, page: catalog.page - 1 })}>上一页</Link>}
        <span>第 {catalog.page} / {pages} 页</span>
        {catalog.page < pages && <Link prefetch={false} href={directoryHref({ ...filters, page: catalog.page + 1 })}>下一页</Link>}
      </nav>}
    </div>
  </div>;
}

function ResourceRow({ resource, filters }: { resource: ResourceSummary; filters: ResourceFilters }) {
  const { id, metadata, kind, subjects, chapter_count: chapterCount, matches } = resource;
  return <article className="knowledge-resource">
    <p className="knowledge-resource-kind">{kindLabels[kind]}{metadata.nonCommercial && <span>本机预览</span>}</p>
    <div>
      <h3><NavigationLink prefetch={false} href={knowledgeHref(filters, id)}>{metadata.title}
        <Icon icon="lucide:arrow-up-right" width={21} aria-hidden="true" />
      </NavigationLink></h3>
      <p className="knowledge-resource-meta">
        <span>{languageLabel(metadata.language)}</span><span>{metadata.license}</span>
        {chapterCount > 0 && <span>{chapterCount} 份原文</span>}
      </p>
      <ul className="knowledge-resource-tags" aria-label="学科标签">
        {(resource.catalog_subjects ?? subjects).map(subject => <li key={subject.id}>
          <Link prefetch={false} href={knowledgeHref({ ...filters, subject: subject.id, page: 1 }) + "#resource-results"}>{subject.title}</Link>
        </li>)}
      </ul>
      {matches.length > 0 && <ul className="knowledge-matches" aria-label="匹配章节">
        {matches.map(match => <li key={match.path}>
          <NavigationLink prefetch={false} href={knowledgeHref(filters, id, match.path)}>{match.title}</NavigationLink>
        </li>)}
      </ul>}
    </div>
  </article>;
}
