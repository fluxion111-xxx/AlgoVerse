"use client";

import { useEffect, useId, useState } from "react";
import { NavigationLink } from "@/components/NavigationLink";
import { courseMaterialsHref } from "@/lib/courseRoutes";
import { resourceFileHref, type Attachment, type Chapter } from "@/app/knowledge/resources";
import { FileReader, isReadableAttachment } from "@/app/knowledge/ResourceReader";

const pageSize = 24;

export function MaterialOutline({ course, source, chapters, active }: {
  course: string; source: string; chapters: Pick<Chapter, "path" | "title" | "original_title">[]; active?: string;
}) {
  const field = useId();
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(() => Math.floor(Math.max(0, chapters.findIndex(chapter => chapter.path === active)) / pageSize));
  useEffect(() => { setReady(true); }, []);
  const needle = query.trim().toLowerCase();
  const matches = chapters.map((chapter, index) => ({ ...chapter, number: index + 1 })).filter(chapter =>
    !needle || `${chapter.title} ${chapter.original_title ?? ""} ${chapter.path}`.toLowerCase().includes(needle));
  const pages = Math.ceil(matches.length / pageSize);
  const visible = matches.slice(page * pageSize, (page + 1) * pageSize);
  // Keep native disclosure changes made before hydration.
  return <details className="course-material-outline" open={active ? true : undefined} suppressHydrationWarning>
    <summary>章节目录 <span>{chapters.length} 篇</span></summary>
    {chapters.length > pageSize && <div className="course-outline-search">
      <label htmlFor={field}>筛选本书章节</label>
      <input id={field} type="search" value={query} disabled={!ready}
        onChange={event => { setQuery(event.target.value); setPage(0); }} />
    </div>}
    {visible.length ? <ol className="course-numbered">{visible.map(({ path, title, number }) => <li key={path} value={number}>
      <NavigationLink href={courseMaterialsHref(course, source, path)} prefetch={false} data-study-chapter
        aria-current={path === active ? "page" : undefined}>{title}</NavigationLink>
    </li>)}</ol> : <p role="status">没找到匹配章节。</p>}
    {pages > 1 && <div className="course-outline-pagination">
      <button type="button" disabled={!ready || page === 0} onClick={() => setPage(value => value - 1)}>上一组</button>
      <span role="status">{ready ? `第 ${page + 1} / ${pages} 组` : "正在载入…"}</span>
      <button type="button" disabled={!ready || page >= pages - 1} onClick={() => setPage(value => value + 1)}>下一组</button>
    </div>}
  </details>;
}

export function MaterialAttachments({ source, files }: { source: string; files: Attachment[] }) {
  const [ready, setReady] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const [selected, setSelected] = useState<Attachment>();
  useEffect(() => { setReady(true); }, []);
  if (!files.length) return null;
  return <details className="course-material-outline" suppressHydrationWarning>
    <summary>代码与附件 <span>{files.length} 份</span></summary>
    <ol className="course-numbered">{files.slice(0, limit).map(file => <li key={file.path}>
      {isReadableAttachment(file) ? <button type="button" disabled={!ready} onClick={() => setSelected(file)}>{file.path}</button>
        : <a href={resourceFileHref(source, file.path)}>{file.path}</a>}
    </li>)}</ol>
    {limit < files.length && <button type="button" className="course-outline-more" disabled={!ready}
      onClick={() => setLimit(value => value + pageSize)}>查看更多附件</button>}
    {selected && <FileReader key={selected.path} source={source} file={selected} close={() => setSelected(undefined)} />}
  </details>;
}
