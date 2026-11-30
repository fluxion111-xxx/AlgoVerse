"use client";

import { courseReadings, studyUnitHref } from "@/lib/courseReadings";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Form from "next/form";
import Markdown, { type Components, type Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeSlug from "rehype-slug";
import { Icon } from "@iconify/react";
import type { Element, Root } from "hast";
import { LessonCode, lessonLanguage } from "./LessonCode";
import { LessonPdf } from "./LessonPdf";
import { externalHref, kindLabels, knowledgeHref, languageLabel, resourceFileHref,
  type Attachment, type ImageReference, type ResourceDetail, type ResourceFilters } from "./resources";

const markup = new Set(["markdown", "bookdown", "jekyll", "d2lbook", "jupyterbook", "fullstackopen", "linuxjourney", "markbind"]);
const inlineImages = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml"]);
const codeFile = (file: Attachment) => file.kind === "code" || /\.(json|ya?ml|toml|md|rst|tex|txt|csv|cells)$/i.test(file.path);

export default function ResourceReader({ resource, filters }: { resource: ResourceDetail; filters: ResourceFilters }) {
  const { id, chapter, chapters, files, metadata, kind } = resource;
  const units = courseReadings.filter(item => item.source === id && item.path === chapter.path);
  const course = resource.courses.find(item => item.id === filters.course) ?? resource.courses[0];
  const position = chapters.findIndex(item => item.path === chapter.path);
  const chapterLink = (path: string) => knowledgeHref(filters, id, path);
  const [original, setOriginal] = useState(false);
  const [selectedFile, setSelectedFile] = useState<Attachment>();
  const [outline, setOutline] = useState<{ id: string; title: string; exercise: boolean }[]>([]);
  const [chapterQuery, setChapterQuery] = useState("");
  const [chapterListOpen, setChapterListOpen] = useState(() => typeof window === "undefined" || !window.matchMedia("(max-width: 760px)").matches);
  const bodyRef = useRef<HTMLDivElement>(null);
  const pdf = metadata.format === "pdf" && files.some(file => file.path === chapter.path) ? chapter.path : undefined;
  const translated = Boolean(chapter.chinese_body);
  const readingChinese = translated && !original;
  const sourceBody = chapter.presentation ?? ((!metadata.format || markup.has(metadata.format)) && !chapter.path.endsWith(".py") ? chapter.body : undefined);
  const body = readingChinese ? chapter.chinese_body : sourceBody;
  const structure = readingChinese ? chapter.chinese_structure ?? chapter.structure : chapter.structure;
  const headingIds = readingChinese ? chapter.chinese_heading_ids : undefined;
  const hasReading = Boolean(body || structure || pdf);
  const exerciseFolder = chapter.path.includes("/.docs/") ? chapter.path.split("/.docs/")[0] + "/" : "";
  const practiceFiles = exerciseFolder ? files.filter(file => file.kind === "code" && file.path.startsWith(exerciseFolder)) : [];
  const courseBack = knowledgeHref({ q: "", subject: "", kind: "", page: 1, course: course?.id });
  const chapterSearch = chapterQuery.trim().toLowerCase();

  useEffect(() => {
    const headings = bodyRef.current?.querySelectorAll<HTMLElement>(".knowledge-markdown :is(h1,h2,h3,h4)[id]");
    setOutline(headings ? Array.from(headings, heading => ({ id: heading.id, title: heading.textContent.trim(),
      exercise: /练习|习题|作业|\bexercises?\b|\bassignments?\b/i.test(heading.textContent) })).filter(item => item.title) : []);
  }, [original, chapter.path]);

  return <div className="knowledge-frame knowledge-detail lesson-reader">
    <nav className="knowledge-trail" aria-label="阅读导航">
      <Link href={knowledgeHref(filters)}><Icon icon="lucide:arrow-left" width={16} aria-hidden="true" /> 返回目录</Link>
      {course && <Link href={courseBack}>{course.title}</Link>}
    </nav>
    <div className="knowledge-reader-grid">
      <aside className="knowledge-reader-outline" aria-label="课程与章节导航">
        {resource.courses.length > 1 && <nav className="lesson-associated-courses" aria-label="关联课程">
          {resource.courses.map(item => <Link key={item.id} href={knowledgeHref({ q: "", subject: "", kind: "", page: 1, course: item.id })}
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
      </aside>
      <div className="knowledge-reader-main">
        <article aria-labelledby="knowledge-chapter-title" className="knowledge-chapter">
          <header className="knowledge-chapter-head">
            <p className="knowledge-resource-kind">{metadata.title}{metadata.nonCommercial && <span>本机非商业预览</span>}</p>
            <h1 id="knowledge-chapter-title">{original && translated ? chapter.original_title ?? chapter.title : chapter.title}</h1>
            <div className="lesson-toolbar">
              <Link href="/ai-tutor">向阿洛提问 <Icon icon="lucide:arrow-up-right" width={15} aria-hidden="true" /></Link>
              {hasReading && <button type="button" aria-pressed={original} onClick={() => setOriginal(value => !value)}>{translated ? original ? "阅读中文" : "阅读英文原文" : original ? "返回阅读" : "查看原稿"}</button>}
              <a href="#lesson-sources">来源与版权</a>
            </div>
          </header>
          {outline.length > 0 && !original && <details className="lesson-points">
            <summary>本章知识点 · {outline.length}</summary>
            <ol>{outline.map(heading => <li key={heading.id}><a href={`#${heading.id}`}>{heading.title}</a></li>)}</ol>
          </details>}
          <div ref={bodyRef} className="lesson-body">
            {original && !translated ? <pre className="knowledge-raw" tabIndex={0} aria-label="章节原稿">{chapter.body}</pre> :
              structure ? <div className="lesson-notebook">
                <p className="lesson-note">{structure.cells.length} 个单元 · 阅读与复制</p>
                {structure.cells.map((cell, index) => cell.type === "markdown"
                  ? <ChapterMarkdown key={index} text={cell.body} resource={resource} filters={filters} onFile={setSelectedFile} prefix={`cell-${index}-`} headingIds={headingIds?.[index]} />
                  : cell.body.trim() ? <details open className="lesson-cell" key={index}>
                    <summary>单元 {index + 1} · {cell.type === "code" ? "代码" : "原始文本"}</summary>
                    <LessonCode body={cell.body} language={cell.type === "code" ? structure.language : "text"} />
                  </details> : null)}
              </div> : pdf ? <LessonPdf url={resourceFileHref(id, pdf)} title={chapter.title} /> :
                body ? <ChapterMarkdown text={body} resource={resource} filters={filters} onFile={setSelectedFile} headingIds={headingIds?.[0]} /> :
                kind === "code" || metadata.format === "json" ? <LessonCode body={chapter.body} language={lessonLanguage(chapter.path)} /> :
                  <pre className="knowledge-raw" tabIndex={0} aria-label="章节原稿">{chapter.body}</pre>}
          </div>
          {chapter.images.some(image => image.path) && <details className="knowledge-extra">
            <summary>本章配图</summary>
            <ul>{chapter.images.filter(image => image.path).map((image, index) => <li key={`${image.reference}:${index}`}>
              <a href={resourceFileHref(id, image.path!)}>{image.alt || image.path?.split("/").at(-1)}</a>
            </li>)}</ul>
          </details>}
          {practiceFiles.length > 0 && <section className="lesson-related"><h2>练习文件</h2>
            <ul>{practiceFiles.map(file => <li key={file.path}><button type="button" onClick={() => setSelectedFile(file)}>{file.path.split("/").at(-1)}</button></li>)}</ul>
          </section>}
          {outline.some(point => point.exercise) && !original && <section className="lesson-related"><h2>原书练习</h2>
            <ul>{outline.filter(point => point.exercise).map(point => <li key={point.id}><a href={`#${point.id}`}>{point.title}</a></li>)}</ul>
          </section>}
          {chapters.length > 1 && <nav className="knowledge-chapter-steps" aria-label="章节翻页">
            {position > 0 && <Link prefetch={false} href={chapterLink(chapters[position - 1].path)}>上一章</Link>}
            {position >= 0 && position < chapters.length - 1 && <Link prefetch={false} href={chapterLink(chapters[position + 1].path)}>下一章</Link>}
          </nav>}
        </article>
        {resource.lessons.length > 0 && <section className="lesson-related"><h2>本章知识点</h2>
          <ul>{resource.lessons.map(lesson => <li key={lesson.href}><Link href={lesson.href}>{lesson.title}</Link></li>)}</ul>
          {resource.chapterExperiments.length > 0 && <><h3>动手验证</h3><ul>{resource.chapterExperiments.map(lab =>
            <li key={lab.id}><Link href={lab.route}>{lab.title}</Link></li>)}</ul></>}
        </section>}
        {units.length > 0 && <section className="lesson-related"><h2>对应的课程章节</h2><ul>{units.map(unit =>
          <li key={unit.unit}><Link href={studyUnitHref(unit.unit)}>{unit.title}</Link></li>)}</ul></section>}
        {(resource.related.length > 0 || resource.experiments.length > 0) && <section className="lesson-related" aria-label="课程练习与实验">
          <h2>同课程学习</h2>
          <ul>{resource.related.map(item => <li key={item.id}>
            <Link prefetch={false} href={knowledgeHref(filters, item.id)}>{item.title} <small>{kindLabels[item.kind]}</small></Link>
          </li>)}</ul>
          {resource.experiments.length > 0 && <><h3>站内实验</h3><ul>{resource.experiments.map(engine =>
            <li key={engine.id}><Link prefetch={false} href={engine.route}>运行{engine.title}</Link></li>)}</ul></>}
        </section>}
        <ResourceNotes resource={resource} onFile={setSelectedFile} />
      </div>
    </div>
    {selectedFile && <FileReader key={selectedFile.path} source={id} file={selectedFile} close={() => setSelectedFile(undefined)} />}
  </div>;
}

function FileReader({ source, file, close }: { source: string; file: Attachment; close: () => void }) {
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
  return <div className="knowledge-resource-notes" id="lesson-sources">
    {files.length > 0 && <details className="knowledge-extra"><summary>代码与附件 · {files.length}</summary>
      <ul>{files.map(file => <li key={file.path}>
        {codeFile(file) ? <button type="button" onClick={() => onFile(file)}>{file.path}</button> : <a href={resourceFileHref(id, file.path)}>{file.path}</a>}
        <span> · {file.license}</span>
      </li>)}</ul>
    </details>}
    <details className="knowledge-extra"><summary>来源与版权</summary>
      <h2>{metadata.title}</h2>
      {metadata.originalTitle && <p>{metadata.originalTitle}</p>}
      <p>{metadata.credits.join(" · ")}</p>
      <p>{languageLabel(metadata.language)} · {metadata.edition ?? revision.slice(0, 12)}</p>
      {chapter.chinese_processor ? <p>本站离线机译 · {chapter.chinese_processor} · 译文沿用原许可</p> :
        metadata.language === "en" && resource.kind !== "code" ? <p>本章暂提供英文原文。</p> : null}
      <p>正文 <SourceLink href={metadata.licenseUrl}>{metadata.license}</SourceLink>
        {metadata.codeLicense && <> · 代码 <SourceLink href={metadata.codeLicenseUrl}>{metadata.codeLicense}</SourceLink></>}</p>
      {metadata.licenseText && <details><summary>许可原文</summary>
        <pre className="knowledge-raw" tabIndex={0}>{metadata.licenseText}</pre>
      </details>}
      <ul>
        <li><SourceLink href={metadata.originalUrl}>上游出处</SourceLink></li>
        <li><SourceLink href={metadata.sourceUrl}>固定版本 {revision}</SourceLink></li>
        <li><SourceLink href={chapter.source_url}>本章上游原稿</SourceLink></li>
        {metadata.originalPdf && <li><a href={resourceFileHref(id, metadata.originalPdf)}>下载全书 PDF</a></li>}
        {metadata.rightsNotes?.map(note => <li key={note}>{note}</li>)}
        {chapter.images.filter(image => !image.path && image.externalUrl).map((image, index) =>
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
  const url = externalHref(href);
  return url ? <a href={url} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>;
}

function findImage(images: ImageReference[], value?: string | Blob) {
  if (typeof value !== "string") return;
  const normalized = (text: string) => {
    try { return decodeURIComponent(text).replace(/^\.\//, ""); }
    catch { return text; }
  };
  return images.find(image => normalized(image.reference) === normalized(value) || image.path === normalized(value));
}

function originalHeadingIds({ ids, prefix }: { ids: string[]; prefix: string }) {
  return (root: Root) => {
    let index = 0;
    function assign(node: Root | Element) {
      if (node.type === "element" && /^h[1-6]$/.test(node.tagName)) {
        const id = ids[index++];
        if (id) node.properties.id = prefix + id;
      }
      for (const child of node.children) if (child.type === "element") assign(child);
    }
    assign(root);
  };
}

function ChapterMarkdown({ text, resource, filters, onFile, prefix = "lesson-", headingIds }: {
  text: string; resource: ResourceDetail; filters: ResourceFilters; onFile: (file: Attachment) => void; prefix?: string;
  headingIds?: string[];
}) {
  const { id, chapter, chapters, files, metadata, revision } = resource;
  const attachments = new Map(files.map(file => [file.path, file]));
  const paths = new Set(chapters.map(entry => entry.path));
  const repo = new URL(metadata.sourceUrl);
  const repoPath = repo.pathname.replace(`/tree/${revision}`, `/blob/${revision}`) + "/";
  const components: Components = {
    a({ children, href }) {
      if (!href) return <span>{children}</span>;
      if (href.startsWith("#")) return <a href={`#${prefix}${href.slice(1)}`}>{children}</a>;
      try {
        const target = new URL(href, chapter.source_url);
        if (target.origin === repo.origin && target.pathname.startsWith(repoPath)) {
          const path = decodeURIComponent(target.pathname.slice(repoPath.length));
          const hash = target.hash ? "#lesson-" + target.hash.slice(1) : "";
          if (paths.has(path)) return <Link prefetch={false} href={knowledgeHref(filters, id, path) + hash}>{children}</Link>;
          const file = attachments.get(path);
          if (file && codeFile(file)) return <button className="lesson-inline-link" type="button" onClick={() => onFile(file)}>{children}</button>;
          if (file) return <a href={resourceFileHref(id, path)}>{children}</a>;
        }
        return <SourceLink href={target.href}>{children}</SourceLink>;
      } catch { return <span>{children}</span>; }
    },
    img({ src, alt, title }) {
      const ref = findImage(chapter.images, src);
      const file = ref?.path && attachments.get(ref.path);
      if (!file) return <span>{alt || ""}</span>;
      const href = resourceFileHref(id, file.path);
      if (!inlineImages.has(file.media_type)) return <a href={file.media_type === "application/pdf" ? href + "&view=pdf" : href}>{alt || "查看配图"}</a>;
      // Images have no script or remote resource access in this context.
      // eslint-disable-next-line @next/next/no-img-element
      return <img src={href} alt={alt ?? ref?.alt ?? ""} title={title} loading="lazy" />;
    },
    pre({ node, children }) {
      const code = node?.children.find((item): item is Element => item.type === "element" && item.tagName === "code");
      if (!code || code.children.some(item => item.type !== "text")) return <pre tabIndex={0}>{children}</pre>;
      const classes = code.properties.className;
      const language = Array.isArray(classes) ? String(classes.find(name => String(name).startsWith("language-")) ?? "").slice(9) : "";
      const body = code.children.map(item => item.type === "text" ? item.value : "").join("").replace(/\n$/, "");
      return <LessonCode body={body} language={language} />;
    },
    table({ children }) { return <div className="knowledge-table" tabIndex={0} role="region" aria-label="教材表格"><table>{children}</table></div>; },
  };
  const plugins: Options["rehypePlugins"] = [[rehypeSlug, { prefix }]];
  if (headingIds) plugins.push([originalHeadingIds, { ids: headingIds, prefix }]);
  plugins.push([rehypeKatex, { trust: false, maxSize: 12 }]);
  const displayText = text.replace(/^！(\[[^\]\n]*\]\(([^)\n]+)\))(?:\{\.[\w-]+\})?$/gm,
    (original, image: string, url: string) => findImage(chapter.images, url)?.path ? "!" + image : original);
  return <div className="knowledge-markdown"><Markdown skipHtml remarkPlugins={[remarkGfm, remarkMath]}
    rehypePlugins={plugins} components={components}>{displayText}</Markdown></div>;
}
