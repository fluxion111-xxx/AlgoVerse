"use client";

import { courseStudyHref } from "@/lib/courseRoutes";
import { NavigationLink } from "@/components/NavigationLink";
import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Form from "next/form";
import Markdown, { type Components, type Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import { LocalIcon as Icon } from "@/components/LocalIcon";
import { CounterexampleComposer } from "@/components/CounterexampleComposer";
import reviewedFigures from "../../../integration/resources/reading-figures.json";
import type { Element } from "hast";
import { LessonCode, codeLanguageLabel, lessonLanguage } from "./LessonCode";
import { LessonPdf } from "./LessonPdf";
import { ReaderQuiz, ReaderTabs } from "./ReaderBlocks";
import { markBindMarkdown, markBindPartId } from "./markBindMarkdown";
import { remarkReviewedReading } from "./reviewedReading";
import { chapterContributors, isYouTubeUrl, normalizeReaderMarkdown, odsMathMacros, readerAnchor, readerCodeInfo, readerFragment, readerSchema, readerText, reviewedMarkdownBlock,
  rehypeReaderAnchors, rehypeWithoutYouTube, remarkReaderContent } from "./readerMarkdown";
import { externalHref, kindLabels, knowledgeHref, languageLabel, resourceFileHref,
  type Attachment, type ImageReference, type ResourceDetail, type ResourceFilters } from "./resources";

const markup = new Set(["markdown", "bookdown", "jekyll", "d2lbook", "jupyterbook", "fullstackopen", "linuxjourney", "markbind"]);
const inlineImages = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml"]);
export const isReadableAttachment = (file: Attachment) => file.kind === "code" || /\.(json|ya?ml|toml|md|rst|tex|txt|csv|bib|cells)$/i.test(file.path);
const ReaderLinkContent = createContext(false);

type ReadingMode = "reading" | "source" | "parallel" | "raw";
const reviewedModes = [["reading", "中文阅读"], ["source", "英文原文"], ["parallel", "中英对照"]] as const;

function teachingImages(chapter: ResourceDetail["chapter"]) {
  const source = chapter.presentation ?? chapter.body;
  return chapter.images.filter(({ reference }) => {
    if (chapter.teaching_reading && source.includes(reference) && !chapter.teaching_reading.includes(reference) &&
      (!chapter.chinese_body || !chapter.chinese_reading?.includes(reference))) return false;
    return !(chapter.chinese_reading && chapter.chinese_body?.includes(reference) &&
      !chapter.chinese_reading.includes(reference) && !source.includes(reference));
  });
}

type TeachingFigure = { name: string; credit: string; license: string; licenseUrl: string; sourceUrl: string;
  alt: string; originalSha256?: string; anchor?: string };

function teachingFigure(resource: ResourceDetail, reference: ImageReference) {
  const figures: Record<string, TeachingFigure | undefined> | undefined = reviewedFigures.find(item =>
    item.source === resource.id && item.revision === resource.revision && item.sourceLicense === resource.metadata.license)?.figures;
  if (!figures) return;
  const key = reference.repositoryPath ?? reference.reference;
  const figure = Object.hasOwn(figures, key) ? figures[key] : undefined;
  if (figure && (!figure.originalSha256 || figure.originalSha256 === reference.sha256)) {
    return { ...figure, href: `/teaching-assets/${resource.id}/${resource.revision}/${figure.name}` };
  }
}

function readingPresentation({ chapter, metadata, files }: ResourceDetail, mode: ReadingMode) {
  const pdf = metadata.format === "pdf" && files.some(file => file.path === chapter.path) ? chapter.path : undefined;
  const translated = Boolean(chapter.chinese_reading || chapter.chinese_body || chapter.chinese_reading_structure || chapter.chinese_structure);
  const readingChinese = translated && mode === "reading" && !chapter.bilingual_reading;
  const markdown = (!metadata.format || markup.has(metadata.format)) && !/\.(?:py|ipynb)$/i.test(chapter.path);
  const sourceBody = metadata.format === "jupyterbook" && chapter.path.endsWith(".md") ? chapter.body
    : chapter.presentation ?? (markdown ? chapter.body : undefined);
  const body = mode === "raw" ? undefined : readingChinese ? chapter.chinese_reading ?? chapter.chinese_body : chapter.teaching_reading ?? sourceBody;
  const structure = readingChinese ? chapter.chinese_reading_structure ?? chapter.chinese_structure ?? chapter.structure
    : chapter.teaching_reading_structure ?? chapter.structure;
  return { pdf, translated, body, structure, headingIds: readingChinese ? chapter.chinese_heading_ids : undefined };
}

function ChapterContent({ resource, filters, mode = "reading", headingOffset = 0, onFile }: {
  resource: ResourceDetail; filters: ResourceFilters; mode?: ReadingMode; headingOffset?: number; onFile: (file: Attachment) => void;
}) {
  const { id, chapter, metadata, kind } = resource;
  const { pdf, body, structure, headingIds } = readingPresentation(resource, mode);
  if (pdf) return <LessonPdf url={resourceFileHref(id, pdf)} title={chapter.title} />;
  if (mode === "raw") {
    const original = resource.chapter_parts?.find(part => part.path === resource.requested_part) ?? chapter;
    return <LessonCode body={original.body} language="text" title="章节原稿" />;
  }
  if (chapter.lesson_notice) {
    const { message, path, label } = chapter.lesson_notice;
    return <div className="knowledge-markdown"><p>{message}</p>
      {path && label && <p><NavigationLink prefetch={false} href={knowledgeHref(filters, id, path)}>{label}</NavigationLink></p>}
    </div>;
  }
  if (resource.chapter_parts?.length) {
    const seen = new Set<string>();
    return <>{[chapter, ...resource.chapter_parts].map((part, index) => {
      if (part.inline_template) return null;
      const context = { ...resource, chapter: part };
      const reading = readingPresentation(context, mode);
      const markdown = reading.body ?? part.body;
      const text = (metadata.format === "markbind" ? markBindMarkdown(markdown, context) : markdown).trim();
      if (!text || seen.has(text) && !/\]\(|\bsrc=/.test(text)) return null;
      seen.add(text);
      const rendered = <ChapterMarkdown text={text} preparedMarkBind resource={context} filters={filters} onFile={onFile}
        prefix={index ? markBindPartId(part.path) + "-" : undefined} headingIds={reading.headingIds?.[0]} headingOffset={headingOffset} />;
      return index ? <section id={markBindPartId(part.path)} key={part.path}>
        <h3>{part.title}</h3>{rendered}
      </section> : <div key={part.path}>{rendered}</div>;
    })}</>;
  }
  if (structure) return <div className="lesson-notebook">
    <p className="lesson-note">{structure.cells.length} 个单元 · 阅读与复制</p>
    {structure.cells.map((cell, index) => cell.type === "markdown"
      ? <ChapterMarkdown key={index} text={cell.body} resource={resource} filters={filters} onFile={onFile} prefix={`cell-${index}-`}
        headingIds={headingIds?.[index]} headingOffset={headingOffset} />
      : cell.body.trim() ? <details open className="lesson-cell" key={index}>
        <summary>单元 {index + 1} · {cell.type === "code" ? "代码" : "原始文本"}</summary>
        <LessonCode body={cell.body} language={cell.type === "code" ? structure.language : "text"} />
      </details> : null)}
  </div>;
  if (body) return <ChapterMarkdown text={body} resource={resource} filters={filters} onFile={onFile}
    reviewedMode={chapter.bilingual_reading && mode !== "source" ? mode : undefined}
    headingIds={headingIds?.[0]} headingOffset={headingOffset} />;
  if (kind === "code" || metadata.format === "json") return <LessonCode body={chapter.body} language={lessonLanguage(chapter.path)} />;
  return <LessonCode body={chapter.body} language="text" title="章节原稿" />;
}

export function TopicTextbook({ resource, course }: { resource: ResourceDetail; course?: string }) {
  const [selectedFile, setSelectedFile] = useState<Attachment>();
  const filters = { q: "", subject: "", kind: "", page: 1, course };
  const { chapter, metadata, id } = resource;
  return <section className="knowledge-copy lesson-reader" aria-label="教材正文">
    <h6>教材正文</h6>
    <p>{metadata.title} · {chapter.title}</p>
    <p>{metadata.credits.join(" · ")} · {metadata.license}</p>
    {chapter.chinese_processor && <p>本站离线机译</p>}
    {chapter.reading_edits && <p>本站整理版 · {chapter.reading_edits}</p>}
    <p className="av-reading"><Link href={knowledgeHref(filters, id, chapter.path)}>打开教材阅读器</Link></p>
    <div className="lesson-body"><ChapterContent resource={resource} filters={filters} headingOffset={3} onFile={setSelectedFile} /></div>
    <ResourceNotes resource={resource} onFile={setSelectedFile} />
    {selectedFile && <FileReader key={selectedFile.path} source={id} file={selectedFile} close={() => setSelectedFile(undefined)} />}
  </section>;
}

export default function ResourceReader({ resource, filters, embedded = false }: {
  resource: ResourceDetail; filters: ResourceFilters; embedded?: boolean;
}) {
  const { id, chapter, chapters, files, metadata } = resource;
  const figures = [...new Map([chapter, ...resource.chapter_parts ?? []].flatMap(part => teachingImages(part))
    .flatMap(image => {
      const figure = teachingFigure(resource, image);
      const href = figure?.href ?? (image.path && resourceFileHref(id, image.path));
      return href ? [[href, { label: image.alt || figure?.alt || image.path?.split("/").at(-1), figure }] as const] : [];
    })).entries()];
  const course = resource.courses.find(item => item.id === filters.course) ?? resource.courses[0];
  const position = chapters.findIndex(item => item.path === chapter.path);
  const chapterLink = (path: string) => knowledgeHref(filters, id, path);
  const [mode, setMode] = useState<ReadingMode>(chapter.bilingual_reading ? "parallel" : "reading");
  const [ready, setReady] = useState(false);
  const [selectedFile, setSelectedFile] = useState<Attachment>();
  const [outline, setOutline] = useState<{ id: string; title: string; exercise: boolean }[]>([]);
  const [chapterQuery, setChapterQuery] = useState("");
  const [chapterListOpen, setChapterListOpen] = useState(true);
  const [ceOpen, setCeOpen] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const { pdf, translated: hasTranslation } = readingPresentation(resource, mode);
  const translated = hasTranslation || resource.chapter_parts?.some(part => part.chinese_body);
  const exerciseFolder = chapter.path.includes("/.docs/") ? chapter.path.split("/.docs/")[0] + "/" : "";
  const practiceFiles = exerciseFolder ? files.filter(file => file.kind === "code" && file.path.startsWith(exerciseFolder)) : [];
  const chapterSearch = chapterQuery.trim().toLowerCase();
  const ChapterTitle = embedded ? "h2" : "h1";
  useEffect(() => {
    setReady(true);
    setChapterListOpen(!window.matchMedia("(max-width: 760px)").matches);
  }, []);

  useEffect(() => {
    const headings = bodyRef.current?.querySelectorAll<HTMLElement>(".knowledge-markdown :is(h1,h2,h3,h4,h5,h6)[id]:not(.sr-only)");
    setOutline(headings ? Array.from(headings, heading => ({ id: heading.id, title: heading.textContent.trim(),
      exercise: /练习|习题|作业|\bexercises?\b|\bassignments?\b/i.test(heading.textContent) })).filter(item => item.title) : []);
    function positionFragment() {
      const hash = window.location.hash.slice(1);
      const requested = resource.requested_part;
      const part = requested && markBindPartId(requested);
      let target = hash ? document.getElementById(readerAnchor(hash, "")) ?? document.getElementById(readerAnchor(hash))
        : part && document.getElementById(part);
      if (!target && requested?.endsWith("/exercises.md") && (!hash || hash === part)) {
        const directory = requested.slice(0, -"/exercises.md".length);
        const exercise = resource.chapter_parts?.find(item => item.path.startsWith(directory + "/q-"));
        if (exercise) target = document.getElementById(markBindPartId(exercise.path));
      }
      if (!target || !bodyRef.current?.contains(target)) return;
      for (let parent = target.parentElement; parent && bodyRef.current.contains(parent); parent = parent.parentElement) {
        if (parent instanceof HTMLDetailsElement) parent.open = true;
      }
      target.scrollIntoView({ block: "start" });
    }
    const animation = window.requestAnimationFrame(positionFragment);
    window.addEventListener("hashchange", positionFragment);
    return () => { window.cancelAnimationFrame(animation); window.removeEventListener("hashchange", positionFragment); };
  }, [mode, chapter.path, resource.requested_part, resource.chapter_parts]);

  return <div className={embedded ? "lesson-reader course-book-reader" : "knowledge-frame knowledge-detail lesson-reader"}>
    {!embedded && <nav className="knowledge-trail" aria-label="阅读导航">
      <Link href={knowledgeHref(filters)}><Icon icon="lucide:arrow-left" width={16} aria-hidden="true" /> 返回目录</Link>
      {course && <Link href={courseStudyHref(course.id)}>{course.title}</Link>}
    </nav>}
    <div className="knowledge-reader-grid">
      {!embedded && <aside className="knowledge-reader-outline" aria-label="课程与章节导航">
        {resource.courses.length > 1 && <nav className="lesson-associated-courses" aria-label="关联课程">
          {resource.courses.map(item => <Link key={item.id} href={courseStudyHref(item.id)}
            aria-current={item.id === course?.id ? "location" : undefined}>{item.title}</Link>)}
        </nav>}
        <Form action="/knowledge" role="search" className="lesson-search">
          <label htmlFor="lesson-search">全文搜索</label>
          <div><input id="lesson-search" name="q" type="search" maxLength={160} placeholder="搜教材正文" /><button type="submit">搜索</button></div>
        </Form>
        <details open={chapterListOpen} onToggle={event => setChapterListOpen(event.currentTarget.open)}>
          <summary>章节目录 · {chapters.length}</summary>
          {chapters.length > 12 && <input className="lesson-outline-search" value={chapterQuery} type="search" aria-label="筛选章节"
            placeholder="筛选章节" onChange={event => setChapterQuery(event.target.value)} />}
          <ol>{chapters.filter(item => !chapterSearch || `${item.title} ${item.original_title ?? ""}`.toLowerCase().includes(chapterSearch)).map(item =>
            <li key={item.path}><Link href={chapterLink(item.path)} prefetch={false} aria-current={item.path === chapter.path ? "location" : undefined}>
              {item.title}
            </Link></li>)}</ol>
        </details>
      </aside>}
      <div className="knowledge-reader-main">
        <article aria-labelledby="knowledge-chapter-title" className="knowledge-chapter">
          <header className="knowledge-chapter-head">
            <p className="knowledge-resource-kind">{metadata.title}{(metadata.nonCommercial || chapter.reading_license) && <span>本机非商业预览</span>}</p>
            <ChapterTitle id="knowledge-chapter-title">{(mode === "source" || mode === "raw") && translated ? chapter.original_title ?? chapter.title : chapter.title}</ChapterTitle>
            <div className="lesson-toolbar">
              <Link href={`/ai-tutor?${new URLSearchParams({ source: resource.id, chapter: chapter.path }).toString()}`}>向阿洛提问 <Icon icon="lucide:arrow-up-right" width={15} aria-hidden="true" /></Link>
              <button type="button" data-reader-counterexample-toggle aria-expanded={ceOpen} onClick={() => setCeOpen(v => !v)}>
                {ceOpen ? "收起反例实验" : "构造反例实验"}
              </button>
              {mode !== "raw" && (chapter.bilingual_reading ? <div className="lesson-reading-modes" role="group" aria-label="教材语言">
                {reviewedModes.map(([value, label]) => <button key={value} type="button" disabled={!ready} aria-pressed={mode === value}
                  onClick={() => setMode(value)}>{label}</button>)}
              </div> : translated && <button type="button" disabled={!ready} aria-pressed={mode === "source"}
                onClick={() => setMode(mode === "source" ? "reading" : "source")}>{mode === "source" ? "阅读中文" : "阅读原文版"}</button>)}
              {!pdf && <button type="button" disabled={!ready} aria-pressed={mode === "raw"}
                onClick={() => setMode(mode === "raw" ? chapter.bilingual_reading ? "parallel" : "reading" : "raw")}>{mode === "raw" ? "返回阅读" : "查看原稿"}</button>}
              <a href="#lesson-sources">来源与版权</a>
            </div>
            {mode !== "raw" && chapter.reading_edits && <p className="lesson-note">本站整理版 · {chapter.reading_edits}</p>}
            {chapter.bilingual_reading && (mode === "parallel" || mode === "reading") &&
              <p className="lesson-note">仅显示已校译中文。待校译段保留原文。</p>}
            {ceOpen && (
              <div style={{ marginTop: 12 }}>
                <CounterexampleComposer
                  topicId={course?.id}
                  initialPrompt={`${metadata.title} · ${chapter.title}`}
                  compact
                />
              </div>
            )}
          </header>
          {outline.length > 0 && mode !== "raw" && <details className="lesson-points">
            <summary>本章知识点 · {outline.length}</summary>
            <ol>{outline.map(heading => <li key={heading.id}><a href={`#${heading.id}`}>{heading.title}</a></li>)}</ol>
          </details>}
          <div ref={bodyRef} className="lesson-body">
            <ChapterContent resource={resource} filters={filters} mode={mode} headingOffset={embedded ? 2 : 0} onFile={setSelectedFile} />
          </div>
          {figures.length > 0 && <details className="knowledge-extra">
            <summary>本章配图</summary>
            <ul>{figures.map(([href, { label, figure }]) => <li key={href}>
              <a href={href}>{label}</a>
              {figure && <> · <SourceLink href={figure.sourceUrl}>{figure.credit}</SourceLink> · <SourceLink href={figure.licenseUrl}>{figure.license}</SourceLink></>}
            </li>)}</ul>
          </details>}
          {practiceFiles.length > 0 && <section className="lesson-related"><h2>练习文件</h2>
            <ul>{practiceFiles.map(file => <li key={file.path}><button type="button" onClick={() => setSelectedFile(file)}>{file.path.split("/").at(-1)}</button></li>)}</ul>
          </section>}
          {outline.some(point => point.exercise) && mode !== "raw" && <section className="lesson-related"><h2>原书练习</h2>
            <ul>{outline.filter(point => point.exercise).map(point => <li key={point.id}><a href={`#${point.id}`}>{point.title}</a></li>)}</ul>
          </section>}
          {chapters.length > 1 && <nav className="knowledge-chapter-steps" aria-label="章节翻页">
            {position > 0 && <NavigationLink prefetch={false} href={chapterLink(chapters[position - 1].path)}>上一章</NavigationLink>}
            {position >= 0 && position < chapters.length - 1 && <NavigationLink prefetch={false} href={chapterLink(chapters[position + 1].path)}>下一章</NavigationLink>}
          </nav>}
        </article>
        {resource.lessons.length > 0 && <section className="lesson-related"><h2>本章知识点</h2>
          <ul>{resource.lessons.map(lesson => <li key={lesson.href}><Link href={lesson.href}>{lesson.title}</Link></li>)}</ul>
          {resource.chapterExperiments.length > 0 && <><h3>动手验证</h3><ul>{resource.chapterExperiments.map(lab =>
            <li key={lab.route}><Link href={lab.route}>{lab.title}</Link></li>)}</ul></>}
        </section>}
        {resource.studyChapters.length > 0 && <section className="lesson-related"><h2>配套课程章节</h2><ul>{resource.studyChapters.map(chapter =>
          <li key={chapter.href}><Link href={chapter.href}>{chapter.title}</Link></li>)}</ul></section>}
        {!embedded && resource.related.length > 0 && <section className="lesson-related" aria-label="课程资料">
          <h2>同课程学习</h2>
          <ul>{resource.related.map(item => <li key={item.id}>
            <Link prefetch={false} href={knowledgeHref(filters, item.id)}>{item.title} <small>{kindLabels[item.kind]}</small></Link>
          </li>)}</ul>
        </section>}
        <ResourceNotes resource={resource} onFile={setSelectedFile} />
      </div>
    </div>
    {selectedFile && <FileReader key={selectedFile.path} source={id} file={selectedFile} close={() => setSelectedFile(undefined)} />}
  </div>;
}

export function FileReader({ source, file, close }: { source: string; file: Attachment; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [body, setBody] = useState<string>();
  const [error, setError] = useState(false);
  const url = resourceFileHref(source, file.path);
  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    const controller = new AbortController();
    void fetch(url, { signal: controller.signal, cache: "no-store" }).then(response => {
      if (!response.ok) throw new Error("File unavailable");
      return response.text();
    }).then(text => { if (!controller.signal.aborted) setBody(text); }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => { controller.abort(); modal?.close(); };
  }, [url]);
  return <dialog className="lesson-file-dialog" ref={dialog} onCancel={close} aria-label="站内文件阅读">
    <header><p>{file.path}</p><button type="button" onClick={close}>关闭</button></header>
    <p>{file.license} · <a href={url}>下载原文件</a></p>
    {error ? <p role="alert">文件暂不可用。</p> : body === undefined ? <p role="status">正在读取文件…</p> :
      <LessonCode body={body} language={lessonLanguage(file.path)} />}
  </dialog>;
}

function ResourceNotes({ resource, onFile }: { resource: ResourceDetail; onFile: (file: Attachment) => void }) {
  const { id, metadata, files, revision, chapter } = resource;
  const contributors = [...new Set([chapter, ...resource.chapter_parts ?? []].flatMap(part => chapterContributors(part.body)))];
  const fallbackCount = [chapter, ...resource.chapter_parts ?? []].reduce((count, part) => count + (part.translation_fallbacks ?? 0), 0);
  return <div className="knowledge-resource-notes" id="lesson-sources">
    {files.length > 0 && <details className="knowledge-extra"><summary>代码与附件 · {files.length}</summary>
      <ul>{files.map(file => <li key={file.path}>
        {isReadableAttachment(file) ? <button type="button" onClick={() => onFile(file)}>{file.path}</button> : <a href={resourceFileHref(id, file.path)}>{file.path}</a>}
        <span> · {file.license}</span>
      </li>)}</ul>
    </details>}
    <details className="knowledge-extra"><summary>来源与版权</summary>
      <h2>{metadata.title}</h2>
      {metadata.originalTitle && <p>{metadata.originalTitle}</p>}
      <p>{metadata.credits.join(" · ")}{chapter.reading_license && " · 改编自《Think Java》，作者 Allen B. Downey、Chris Mayfield"}</p>
      {contributors.length > 0 && <p>本章署名 · {contributors.join(" · ")}</p>}
      <p>{languageLabel(metadata.language)} · {metadata.edition ?? revision.slice(0, 12)}</p>
      {chapter.bilingual_reading ? <p>本站分段校译 · 译文沿用原许可</p> :
        chapter.source_reviewed ? <p>已对照原文校订 · 译文沿用原许可</p> :
        chapter.chinese_processor ? <p>离线初译 · 待逐段复核 · 译文沿用原许可</p> :
        metadata.language === "en" && resource.kind !== "code" ? <p>本章暂提供英文原文。</p> : null}
      {!chapter.bilingual_reading && fallbackCount > 0 && <p>{fallbackCount} 处译文有语义错误，展示原文。</p>}
      <p>正文 <SourceLink href={chapter.reading_license?.url ?? metadata.licenseUrl}>{chapter.reading_license?.license ?? metadata.license}</SourceLink>
        {!chapter.reading_license && metadata.codeLicense && <> · 代码 <SourceLink href={metadata.codeLicenseUrl}>{metadata.codeLicense}</SourceLink></>}</p>
      {metadata.licenseText && <details><summary>{chapter.reading_license ? "教材仓库许可原文" : "许可原文"}</summary>
        <pre className="knowledge-raw" tabIndex={0}>{metadata.licenseText}</pre>
      </details>}
      <ul>
        <li><SourceLink href={metadata.originalUrl}>上游出处</SourceLink></li>
        <li><SourceLink href={metadata.sourceUrl}>固定版本 {revision}</SourceLink></li>
        <li><SourceLink href={chapter.source_url}>本章上游原稿</SourceLink></li>
        {resource.chapter_parts?.map(part => <li key={part.path}>
          <SourceLink href={part.source_url}>原稿 · {part.title} · {part.path}</SourceLink>
        </li>)}
        {metadata.originalPdf && <li><a href={resourceFileHref(id, metadata.originalPdf)}>下载全书 PDF</a></li>}
        {metadata.rightsNotes?.map(note => <li key={note}>{note}</li>)}
        {teachingImages(chapter).filter(image => !image.path && image.externalUrl).map((image, index) =>
          <li key={`${image.reference}:${index}`}><SourceLink href={image.externalUrl}>{image.alt || image.reference}</SourceLink></li>)}
      </ul>
    </details>
    {metadata.datasets && metadata.datasets.length > 0 && <details className="knowledge-extra"><summary>数据来源</summary>
      <ul>{metadata.datasets.map((data, index) => <li key={`${data.url}:${index}`}>
        <SourceLink href={data.url}>{data.name}</SourceLink>{data.license && <span> · {data.license}</span>}
        {data.credits && <p>{data.credits}</p>}{data.note && <p>{data.note}</p>}
      </li>)}</ul>
    </details>}
  </div>;
}

function SourceLink({ href, children }: { href?: string; children: ReactNode }) {
  if (isYouTubeUrl(href)) return null;
  const url = externalHref(href);
  return url ? <a href={url} target="_blank" rel="noopener noreferrer">
    <ReaderLinkContent value={true}>{children}</ReaderLinkContent>
  </a> : <span>{children}</span>;
}

function ImageFallback({ href, external = false, id, title, children }: {
  href?: string; external?: boolean; id?: string; title?: string; children: ReactNode;
}) {
  const insideLink = useContext(ReaderLinkContent);
  const label = <span id={id} title={title}>{children}</span>;
  if (insideLink || !href) return label;
  return external ? <SourceLink href={href}>{label}</SourceLink> : <a href={href}>{label}</a>;
}

function findImage(images: ImageReference[], value?: string | Blob) {
  if (typeof value !== "string") return;
  const normalized = (text: string) => {
    let path = text;
    try { path = decodeURIComponent(text); } catch { /* Preserve literal filenames. */ }
    return path.replace(/^\.\//, "").replace(/^\{\{\s*(?:baseUrl|site\.baseurl)\s*\}\}\//, "");
  };
  const reference = normalized(value);
  return images.find(image => normalized(image.reference) === reference || image.path === reference);
}

function codeElement(node?: Element) {
  return node?.children.find((item): item is Element => item.type === "element" && item.tagName === "code");
}

function codeProperties(code: Element) {
  const classes = code.properties.className;
  const formatted = Array.isArray(classes) ? classes.find(name => String(name).startsWith("language-")) : undefined;
  const info = readerCodeInfo(String(formatted ?? "").slice(9));
  return {
    language: typeof code.properties.dataReaderLanguage === "string" ? code.properties.dataReaderLanguage : info.language,
    title: typeof code.properties.dataReaderTitle === "string" ? code.properties.dataReaderTitle : undefined,
  };
}

function ChapterDiv({ node, children, id }: { node?: Element; children?: ReactNode; id?: string }) {
  const type = node?.properties.dataReaderBlock;
  const title = typeof node?.properties.dataReaderTitle === "string" ? node.properties.dataReaderTitle : "";
  if (type === "bilingual-paragraph" || type === "untranslated-paragraph") {
    return <div className={type === "bilingual-paragraph" ? "lesson-parallel" : "lesson-parallel lesson-parallel-pending"}>{children}</div>;
  }
  if (type === "toc") return <nav className="reader-inline-toc" aria-label="本章目录">{children}</nav>;
  if (typeof type === "string" && type.startsWith("callout-")) {
    return <aside id={id} className={"reader-callout reader-" + type.replace(/[^a-z-]/g, "")}>
      {title && <div className="reader-callout-title">{title}</div>}{children}
    </aside>;
  }
  if (type === "tabs" || type === "single-choice" || type === "multiple-choice") {
    const childNodes = node?.children.filter((child): child is Element => child.type === "element") ?? [];
    const rendered = Children.toArray(children).filter(isValidElement);
    if (childNodes.length !== rendered.length) return <div id={id}>{children}</div>;
    if (type === "tabs") {
      const tabs = childNodes.flatMap((child, index) => {
        if (child.properties.dataReaderBlock === "tab") {
          return [{ label: String(child.properties.dataReaderTitle || "选项 " + (index + 1)), content: rendered[index] }];
        }
        const code = child.tagName === "pre" ? codeElement(child) : undefined;
        if (!code) return [];
        const { language, title } = codeProperties(code);
        return [{ label: title || codeLanguageLabel(language), content: rendered[index] }];
      });
      if (tabs.length) return <div id={id}><ReaderTabs title={title} tabs={tabs} />
        {rendered.filter(item => !tabs.some(tab => tab.content === item))}</div>;
    } else {
      const choices = childNodes.flatMap((child, index) => child.properties.dataReaderBlock === "option" ? [{
        content: rendered[index], correct: child.properties.dataReaderCorrect === "yes",
        explanation: String(child.properties.dataReaderExplanation ?? ""),
      }] : []);
      if (choices.length === childNodes.length && choices.length) {
        return <ReaderQuiz id={id} title={title} choices={choices} multiple={type === "multiple-choice"} />;
      }
    }
  }
  return <div id={id}>{children}</div>;
}

function ChapterMarkdown({ text, resource, filters, onFile, prefix = "lesson-", headingIds, headingOffset, preparedMarkBind, reviewedMode }: {
  text: string; resource: ResourceDetail; filters: ResourceFilters; onFile: (file: Attachment) => void; prefix?: string;
  headingIds?: string[]; headingOffset: number; preparedMarkBind?: boolean; reviewedMode?: "reading" | "parallel";
}) {
  const { id, chapter, chapters, files, metadata } = resource;
  const attachments = new Map(files.map(file => [file.path, file]));
  const aliases = resource.chapter_aliases ?? {};
  const paths = new Set([...chapters.map(entry => entry.path), ...Object.keys(aliases)]);
  const base = new URL(chapter.source_url);
  const root = new URL("./" + chapter.path.split("/").slice(0, -1).map(() => "../").join(""), base);
  const upstream = new URL(metadata.originalUrl);

  function reference(href: string) {
    const rootRelative = href.startsWith("/") && !href.startsWith("//");
    const target = new URL(href, rootRelative ? upstream : base);
    let path = "";
    if (target.origin === root.origin && target.pathname.startsWith(root.pathname)) {
      path = decodeURIComponent(target.pathname.slice(root.pathname.length));
    } else if (rootRelative) {
      path = decodeURIComponent(target.pathname.slice(1));
    } else if (target.origin === upstream.origin && href.startsWith(upstream.origin + "/")) {
      const coursePath = upstream.pathname.replace(/(?:\/index\.html)?\/?$/, "/");
      if (target.pathname.startsWith(coursePath)) path = decodeURIComponent(target.pathname.slice(coursePath.length));
    }
    if (!path) return { target };
    const stem = path.replace(/\.html?$/i, "").replace(/\/$/, "");
    const local = [path, stem + ".md", stem + ".rst", stem + "/index.md", stem + "/README.md", stem + "/index.rst", stem + "/text.md"]
      .find(item => paths.has(item) || attachments.has(item));
    return { path: local, target };
  }
  const components: Components = {
    span({ node, children, ...props }) {
      const symbol = node?.properties.dataReaderSymbol;
      return <span {...props}>
        {(symbol === "goal" || symbol === "prerequisite") &&
          <Icon icon={symbol === "goal" ? "lucide:target" : "lucide:book-open"} width={14} aria-hidden="true" />}
        {children}
      </span>;
    },
    a({ children, href, id: anchor, node, ...props }) {
      const footnote = { "aria-describedby": props["aria-describedby"], "aria-label": props["aria-label"],
        "data-footnote-ref": node?.properties.dataFootnoteRef, "data-footnote-backref": node?.properties.dataFootnoteBackref };
      if (!href && anchor) return <span id={anchor}>{children}</span>;
      if (!href) return <span>{children}</span>;
      const linked = <ReaderLinkContent value={true}>{children}</ReaderLinkContent>;
      if (href.startsWith("#")) return <a id={anchor} href={readerFragment(href.slice(1), prefix)} {...footnote}>{linked}</a>;
      try {
        const { target, path } = reference(href);
        if (path) {
          const parent = Object.hasOwn(aliases, path) ? aliases[path] : path;
          const hash = target.hash ? "#" + readerAnchor(target.hash.slice(1), parent === path ? undefined : markBindPartId(path) + "-") : "";
          if (paths.has(path)) return <NavigationLink prefetch={false} href={knowledgeHref(filters, id, path) + hash}>{linked}</NavigationLink>;
          const file = attachments.get(path);
          if (file && isReadableAttachment(file)) return <button className="lesson-inline-link" type="button" onClick={() => onFile(file)}>{linked}</button>;
          if (file) return <a href={resourceFileHref(id, path)}>{linked}</a>;
        }
        return <SourceLink href={target.href}>{children}</SourceLink>;
      } catch { return <span>{children}</span>; }
    },
    img({ src, alt, title, id: anchor }) {
      const ref = findImage(chapter.images, src);
      const figure = ref && teachingFigure(resource, ref);
      const file = ref?.path ? attachments.get(ref.path) : undefined;
      if (figure) {
        // Locally bundled, version-pinned textbook figure.
        // eslint-disable-next-line @next/next/no-img-element
        return <img id={anchor} src={figure.href} alt={figure.alt || alt} title={title} loading="lazy" />;
      }
      if (!file) {
        let upstream = ref?.externalUrl;
        const rightsPending = ref?.repositoryPath && reviewedFigures.find(item =>
          item.source === resource.id && item.revision === resource.revision)?.unmirrored?.includes(ref.repositoryPath);
        if (!upstream && chapter.inline_template && typeof src === "string" && !src.startsWith("//")) {
          try { upstream = externalHref(new URL(src, base).href); } catch { /* The original reference could not be resolved. */ }
        }
        return <ImageFallback id={anchor} title={title} href={upstream} external>
          {rightsPending ? "转载授权未核实 · 查看站外原图" : ref?.reason === "missing-in-revision" ? "原稿未随附此图" :
            upstream ? (alt || ref?.alt || "查看原图") + "（站外）" : alt || ref?.alt || "配图暂不可用"}
        </ImageFallback>;
      }
      const href = resourceFileHref(id, file.path);
      if (!inlineImages.has(file.media_type)) return <ImageFallback id={anchor} title={title}
        href={file.media_type === "application/pdf" ? href + "&view=pdf" : href}>{alt || "查看配图"}</ImageFallback>;
      // Images have no script or remote resource access in this context.
      // eslint-disable-next-line @next/next/no-img-element
      return <img id={anchor} src={href} alt={alt ?? ref?.alt ?? ""} title={title} loading="lazy" />;
    },
    pre({ node, children, id: anchor }) {
      if (!node) return <pre tabIndex={0}>{children}</pre>;
      const code = codeElement(node);
      const props = code ? codeProperties(code) : { language: "text" };
      const body = readerText(code ?? node);
      return <LessonCode id={anchor} body={code?.properties.dataReaderCode === "yes" ? body.replace(/\n$/, "") : body} {...props} />;
    },
    div: ChapterDiv,
    table({ children, id }) { return <div id={id} className="knowledge-table" tabIndex={0} role="region" aria-label="教材表格"><table>{children}</table></div>; },
  };
  const outerTitle = chapter.structure ? undefined : chapter.bilingual_reading ? chapter.original_title ?? chapter.title : chapter.title;
  const plugins: Options["rehypePlugins"] = [rehypeRaw, rehypeWithoutYouTube, [rehypeSanitize, readerSchema],
    [rehypeReaderAnchors, { prefix, headingIds, headingOffset, outerTitle }],
    [rehypeKatex, { trust: false, maxSize: 12, macros: id === "open-data-structures-java" ? { ...odsMathMacros } : undefined }]];
  const readingText = resource.metadata.format === "markbind" && !preparedMarkBind ? markBindMarkdown(text, resource) : text;
  const labels = new Map(chapters.flatMap(item => [...item.reader_labels ?? [], ...item.reader_label ? [item.reader_label] : []]
    .map(label => [label, item] as const)));
  const localLabels = new Set([...readingText.matchAll(/^:label:`([\w.-]+)`[ \t]*$/gm)].map(match => match[1]));
  const resolveLabel = (label: string) => {
    if (localLabels.has(label)) return "#" + label;
    const match = labels.get(label);
    return match ? match.source_url + "#" + label : undefined;
  };
  const figureAnchors = new Map(chapter.images.flatMap(image => {
    const anchor = teachingFigure(resource, image)?.anchor;
    return anchor ? [[image.reference, anchor] as const] : [];
  }));
  const normalize = (markdown: string) => normalizeReaderMarkdown(markdown, resolveLabel, resource.chapter_contents,
    metadata.format, id === "open-data-structures-java" || id === "think-java-2e" ? "Java" : undefined,
    readingText, figureAnchors, chapter.bookdown_tables);
  const displayText = normalize(readingText)
    .replace(/^！(\[[^\]\n]*\]\(([^)\n]+)\))(?:\{\.[\w-]+\})?$/gm,
    (original, image: string, url: string) => findImage(chapter.images, url)?.path ? "!" + image : original);
  const remarkPlugins: Options["remarkPlugins"] = [remarkGfm, remarkMath];
  if (reviewedMode && chapter.bilingual_reading) {
    const pairs = chapter.bilingual_reading.map(pair => ({ ...pair, original: normalize(reviewedMarkdownBlock(pair.original)).trim(),
      chinese: normalize(reviewedMarkdownBlock(pair.chinese)).trim() }));
    remarkPlugins.push([remarkReviewedReading, { pairs, compare: reviewedMode === "parallel" }]);
  }
  remarkPlugins.push(remarkReaderContent);
  return <div className="knowledge-markdown"><Markdown remarkPlugins={remarkPlugins}
    remarkRehypeOptions={{ footnoteLabel: "脚注", footnoteBackLabel: "返回正文" }}
    rehypePlugins={plugins} components={components}>{displayText}</Markdown></div>;
}
