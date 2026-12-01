import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { Client } from "pg";
import { unified } from "unified";
import { VFile } from "vfile";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import rehypeKatex from "rehype-katex";
import { applyReadingEdition, canAdaptReading, chapterReuseLicense, manualReadingReview, reviewChapter, teachingReferences } from "../src/lib/readingEdition.ts";
import { isYouTubeUrl, normalizeReaderMarkdown, readerFragment, readerSchema, rehypeReaderAnchors, rehypeWithoutYouTube,
  remarkReaderContent, odsMathMacros, reviewedMarkdownBlock } from "../src/app/knowledge/readerMarkdown.ts";
import { remarkReviewedReading } from "../src/app/knowledge/reviewedReading.ts";
import { textbookStructure } from "../src/lib/textbookStructure.mjs";
import figures from "../integration/resources/reading-figures.json" with { type: "json" };

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) return nextResolve(new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    if (specifier.startsWith("./") && !/\.[cm]?[jt]s$/.test(specifier) && context.parentURL?.includes("/src/")) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});
const { courseSubjects, learningCourses } = await import("../src/lib/learningCatalog.ts");
const { knowledgeEntries } = await import("../src/lib/knowledge.ts");
const { deepLessons } = await import("../src/content/lessons/index.ts");
const { markBindMarkdown } = await import("../src/app/knowledge/markBindMarkdown.ts");
hooks.deregister();

const url = process.env.ALGOVERSE_RESOURCE_READ_URL;
assert.ok(url && new URL(url).username === "algoverse_resources_reader", "Use the resource reader account");
const db = new Client({ connectionString: url, connectionTimeoutMillis: 4000 });
await db.connect();
const blocks = new Set(["p", "li", "td", "th", "figcaption", "caption", "summary", "dt", "dd"]);
const literal = new Set(["code", "pre", "kbd", "samp", "svg", "math", "script", "style"]);
const syntax = /[\uFFFD\uE000-\uF8FF]|⁇|\[\s*XQ\s*\d+\s*\]|\{\{[^{}\n]+\}\}|\{%[^{}\n]*%\}|\bicon_(?:outcome|resource|prereq|example)\b|\\(?:myeqref|(?:fig|sec|chap|thm|exc|lem)(?:ref|label)|qedhere|cppimport|index|lang|includegraphics)\b|\\(?:Half)?ScaleIfNeeded\b|^:{3,}\s+\S/mu;
const leakedLayout = /\\(?:frametitle|inlineslide|rowcolors|arraystretch|resizebox|setlength|addtolength|pagenumbering)\b|\\(?:begin|end)\{(?:frame|tabular|center|columns?|stdout|exercise)\}|\{(?:width|height)="[^"\r\n]+"\}|\bfig\.(?:align|cap)\s*=\s*['"]/;
const terminology = /国家空间|爪哇|跳过列表|翻转二进制|图普值|财务报表|财务报告|自己喷雾|条件独立声明|科技堆积/;
const promotion = /请(?!求).{0,5}(?:打赏|点赞|转发|扫码)|(?:加入|添加|加入我们的).{0,8}(?:微信|Q\s*Q\s*群)|求\s*star|给.{0,16}(?:项目|仓库).{0,12}(?:点\s*star|点个星)|支持本项目|感谢.{0,8}(?:关注|支持|打赏|赞助)|欢迎.{0,20}(?:关注|加群|加我|加入.{0,12}(?:群|频道|社群))|借由.{0,6}(?:广告|赞助)|订阅(?:我|频道)|为什么写这本书|subscribe to (?:my|our)|help maintain the course|buy me a coffee|(?:give|leave)\s+(?:it|the (?:repo|repository|project)|us|me)\s+a\s+star|star (?:this|the) (?:repo|repository|project)|support this project|follow me on|share (?:this|the) (?:book|course|video) with|(?:thanks|thank you) for (?:your support|supporting)|consider (?:donating|sponsoring)|why I (?:wrote|created) (?:this|the) (?:book|course)/i;
const promotionTarget = /^https?:\/\/(?:[^/.]+\.)?(?:buymeacoffee\.com|patreon\.com|ko-fi\.com|afdian\.(?:net|com)|discord\.gg|t\.me)(?:\/|$)|^https?:\/\/github\.com\/sponsors\//i;
const counters = () => ({ paragraphs: 0, chineseCandidate: 0, englishCandidate: 0, mixedCandidate: 0, other: 0,
  bilingual: 0, headings: 0, images: 0, tables: 0, formulas: 0, codeBlocks: 0, links: 0, videoLinks: 0 });
function merge(target, from) { for (const [key, value] of Object.entries(from)) target[key] += value; }

function language(text) {
  const normalized = text.replace(/https?:\/\/\S+|\b[\w.-]+\.(?:java|py|c|cpp|md|html|org|com|net|js|ts)\b/gi, "")
    .replace(/\b\w+[A-Z]\w+\b|\b[A-Z\d]{2,}\b/g, "");
  const english = normalized.split(/[。！？；\n]+/).some(sentence =>
    (sentence.match(/\b[A-Za-z]{2,}\b/g)?.length ?? 0) >= 5 &&
    /\b(?:the|and|with|from|when|where|which|this|that|each|into|are|for|is|of|to|by|in)\b/i.test(sentence) &&
    !/^(?:©|copyright|all rights reserved)/i.test(sentence.trim()));
  const chinese = /\p{Script=Han}/u.test(normalized);
  return english ? chinese ? "mixedCandidate" : "englishCandidate" : chinese ? "chineseCandidate" : "other";
}

function prose(node) {
  if (node.type === "text") return node.value;
  if (node.type !== "element" || literal.has(node.tagName) || node.properties.className?.includes("katex")) return "";
  if (node.tagName === "img") return node.properties.alt ?? "";
  return node.children.filter(child => !blocks.has(child.tagName)).map(prose).join("");
}

function inspect(text, entry, chapter, { cell, pairs, issues, markBind, headingIds, chapterFragments } = {}) {
  const counts = counters();
  const references = new Set(), anchors = [], ids = new Set();
  const mathWarnings = new Set();
  const prefix = cell === undefined ? "lesson-" : "cell-" + cell + "-";
  const anchorsForFigures = new Map((chapter.images ?? []).flatMap(image => {
    const fig = entry.figures?.[image.repositoryPath ?? image.reference];
    return fig?.anchor && (!fig.originalSha256 || fig.originalSha256 === image.sha256) ? [[image.reference, fig.anchor]] : [];
  }));
  const normalize = value => normalizeReaderMarkdown(value, label => entry.labels.get(label), [],
    cell === undefined ? entry.metadata.format : undefined,
    ["open-data-structures-java", "think-java-2e"].includes(entry.id) ? "Java" : undefined,
    text, anchorsForFigures, chapter.bookdown_tables);
  const pipeline = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
  if (pairs) pipeline.use(remarkReviewedReading, { compare: true, pairs: pairs.map(pair => ({
    ...pair, original: normalize(reviewedMarkdownBlock(pair.original)).trim(), chinese: normalize(reviewedMarkdownBlock(pair.chinese)).trim(),
  })) });
  pipeline.use(remarkReaderContent).use(remarkRehype, { allowDangerousHtml: true, footnoteLabel: "脚注", footnoteBackLabel: "返回正文" }).use(rehypeRaw)
    .use(rehypeWithoutYouTube).use(rehypeSanitize, readerSchema).use(rehypeReaderAnchors, { prefix, headingIds })
    .use(rehypeKatex, { trust: false, maxSize: 12,
      strict: (code, message) => { if (issues) mathWarnings.add(code + " · " + message); return "ignore"; },
      macros: entry.id === "open-data-structures-java" ? { ...odsMathMacros } : undefined });
  const file = new VFile({ value: normalize(markBind ? markBindMarkdown(text ?? "", markBind) : text ?? "") });
  const html = pipeline.runSync(pipeline.parse(file), file);
  const note = (kind, value, line) => issues?.push({ kind, cell, line, sample: String(value).replace(/\s+/g, " ").slice(0, 160) });
  function walk(node, group) {
    if (node.type !== "element" && node.type !== "root") return;
    const props = node.properties ?? {};
    const line = node.position?.start.line;
    if (node.tagName === "pre" && !node.children.some(child => child.properties?.className?.includes("math-display"))) counts.codeBlocks++;
    if (props.id) {
      if (ids.has(props.id)) note("duplicate-anchor-candidate", props.id, line);
      ids.add(props.id);
    }
    if (props.href?.startsWith("#")) anchors.push([props.href, line]);
    if (props.href && node.tagName === "a") counts.links++;
    if (typeof props.href === "string" && promotionTarget.test(props.href)) note("promotion-link-candidate", props.href, line);
    for (const value of [props.href, props.src]) if (typeof value === "string") references.add(value);
    if (isYouTubeUrl(props.href, false) || isYouTubeUrl(props.src, true)) counts.videoLinks++;
    if (props.className?.includes("katex")) { counts.formulas++; return; }
    if (props.className?.includes("katex-error")) { note("formula", props.title ?? prose(node), line); return; }
    if (entry.metadata.format === "latex" && node.tagName === "code") {
      const command = node.children.map(child => child.value ?? "").join("");
      if (/^\\(?:java|cpp|pcode)import\{[^}]+\}$/.test(command)) note("syntax", command, line);
    }
    if (literal.has(node.tagName)) return;
    group = props.dataReaderBlock ?? group;
    if (props.dataReaderBlock === "bilingual-paragraph") counts.bilingual++;
    if (node.tagName === "img") counts.images++;
    if (node.tagName === "table") counts.tables++;
    const heading = /^h[1-6]$/.test(node.tagName ?? "");
    if (heading) counts.headings++;
    if (heading || blocks.has(node.tagName) || node.tagName === "img") {
      const body = prose(node).trim();
      if (body && body !== "本段待校译" && !(group === "bilingual-paragraph" && props.lang === "en")) {
        const state = language(body);
        if (!heading && node.tagName !== "img") { counts.paragraphs++; counts[state]++; }
        if (state === "englishCandidate" || state === "mixedCandidate" || (heading && /^[A-Z][a-z]+(?:[ /:-]+[A-Za-z]+){1,}/.test(body))) {
          note(heading ? "heading-language" : state, body, line);
        }
        if (syntax.test(body)) note(entry.metadata.chapterText === "extracted-search-text" ? "pdf-extraction-candidate" : "syntax", body, line);
        if (leakedLayout.test(body)) note("layout-marker-candidate", body, line);
        if (terminology.test(body)) note("terminology", body, line);
        if (promotion.test(body)) note("promotion-candidate", body, line);
      }
    }
    node.children.forEach(child => walk(child, group));
  }
  walk(html);
  for (const warning of mathWarnings) note("formula-warning", warning);
  for (const [href, line] of anchors) {
    if (href === "#") continue;
    const id = readerFragment(href.slice(1), prefix).slice(1);
    if (ids.has(id)) continue;
    if (chapterFragments) chapterFragments.links.push({ cell, line, href, id });
    else note("anchor-candidate", href, line);
  }
  if (chapterFragments) ids.forEach(id => chapterFragments.ids.add(id));
  return { counts, references };
}

try {
  await db.query("BEGIN READ ONLY");
  const { rows: sources } = await db.query("SELECT id,kind,revision,repository,metadata FROM resources.public_catalog ORDER BY id");
  const { rows: originals } = await db.query(`SELECT source_id AS source, revision, path, position, title, sha256, body,
    images, presentation, structure, chinese_title, chinese_body, chinese_structure, chinese_heading_ids, chinese_processor
    FROM resources.public_chapters ORDER BY source_id,position`);
  const { rows: attachments } = await db.query(`SELECT source_id AS source, revision, path, kind, media_type, license, sha256,
    CASE WHEN kind <> 'code' AND path ~* '[.](md|markdown|rst|txt|ipynb)$' AND octet_length(content) <= 1048576
      THEN encode(content,'base64') END AS text FROM resources.public_files ORDER BY source_id,path`);
  const { rows: courses } = await db.query("SELECT id,title FROM resources.courses ORDER BY position");
  const { rows: csvTables } = await db.query(
    "SELECT source_id,revision,path,content FROM resources.public_files WHERE kind='companion' AND path LIKE '%.csv' AND octet_length(content) <= 65536",
  );
  assert.deepEqual(courses, learningCourses.map(({ id, title }) => ({ id, title })));
  const chapters = [], sourceReports = [], attachmentReports = [];
  const totals = { original: counters(), reading: counters(), notebookTextCells: 0 };
  for (const entry of sources) {
    const rows = originals.filter(row => row.source === entry.id && row.revision === entry.revision);
    const files = attachments.filter(file => file.source === entry.id && file.revision === entry.revision);
    const chapterPaths = new Set(rows.map(row => row.path));
    const attachmentPaths = new Set(files.map(file => file.path));
    const format = canAdaptReading(entry.metadata.license) ? entry.metadata.format : undefined;
    const { root, parts } = textbookStructure(format, rows);
    const review = path => reviewChapter(entry.id, entry.revision, entry.metadata.license, path);
    const upstreamUrl = path => entry.repository + "/blob/" + entry.revision + "/" + path;
    const outlines = rows.map(row => ({ path: row.path, source_url: upstreamUrl(row.path), title: row.chinese_title ?? row.title }));
    const rowByPath = new Map(rows.map(row => [row.path, row]));
    const alias = Object.fromEntries(root);
    const extras = format === "markbind" ? teachingReferences(entry.id, entry.revision, entry.metadata.license) : [];
    const seenBodies = new Map();
    entry.labels = new Map(rows.flatMap(row => (review(row.path)?.latexLabels ?? []).map(label =>
      [label, entry.repository + "/blob/" + entry.revision + "/" + row.path + "#" + label])));
    entry.figures = figures.find(group => group.source === entry.id && group.revision === entry.revision)?.figures;
    for (const row of rows) {
      const original = row.presentation ?? row.body;
      const { path, revision, sha256 } = row;
      const license = chapterReuseLicense(entry.id, path)?.license ?? entry.metadata.license;
      const evidence = manualReadingReview(entry.id, revision, path, sha256, original);
      const plan = review(path);
      const chapter = { ...row, source_url: upstreamUrl(path), original_title: row.title, title: row.chinese_title ?? row.title };
      if (format === "bookdown") chapter.bookdown_tables = Object.fromEntries(csvTables
        .filter(file => file.source_id === entry.id && file.revision === entry.revision).map(file => [file.path, file.content.toString("utf8")]));
      applyReadingEdition(entry, chapter);
      const issues = [], originalCounts = counters(), readingCounts = counters();
      const visible = !entry.metadata.nonCommercial && !chapterReuseLicense(entry.id, path);
      const display = chapter.bilingual_reading ? chapter.teaching_reading ?? original :
        chapter.chinese_reading ?? row.chinese_body ?? chapter.teaching_reading ?? original;
      const cells = row.structure?.cells.flatMap((cell, index) => cell.type === "markdown" ? [index] : []) ?? [];
      const rendered = chapter.chinese_reading_structure ?? row.chinese_structure ?? chapter.teaching_reading_structure ?? row.structure;
      const localized = !chapter.bilingual_reading && Boolean(chapter.chinese_reading ?? row.chinese_body ??
        chapter.chinese_reading_structure ?? row.chinese_structure);
      const chapterFragments = row.structure ? { ids: new Set(), links: [] } : undefined;
      const referenced = new Set();
      const memberPaths = parts.get(root.get(path) ?? path) ?? [];
      const owners = new Set([root.get(path) ?? path, ...memberPaths]);
      const markBind = format === "markbind" ? {
        id: entry.id, chapter, chapters: outlines, chapter_aliases: alias,
        chapter_parts: [...memberPaths.map(path => rowByPath.get(path)),
          ...extras.filter(file => owners.has(file.chapter)).map(file => ({ ...file, inline_template: file.inline, source_url: upstreamUrl(file.path) }))],
      } : undefined;
      function examine(originalText, displayText, cell) {
        merge(originalCounts, inspect(originalText, entry, chapter, { cell, markBind }).counts);
        const result = inspect(displayText, entry, chapter, { cell, pairs: cell === undefined ? chapter.bilingual_reading : undefined,
          issues, markBind, headingIds: localized ? row.chinese_heading_ids?.[cell ?? 0] : undefined, chapterFragments });
        merge(readingCounts, result.counts);
        result.references.forEach(ref => referenced.add(ref));
      }
      try {
        if (row.structure) {
          for (const cell of cells) examine(row.structure.cells[cell].body, rendered?.cells[cell]?.body ?? row.structure.cells[cell].body, cell);
        } else if (plan?.notice) merge(originalCounts, inspect(original, entry, chapter, { markBind }).counts);
        else examine(original, display);
      } catch (error) { issues.push({ kind: "scan-error", sample: String(error.message).slice(0, 160) }); }
      if (chapterFragments) for (const { cell, line, href, id } of chapterFragments.links) {
        if (!chapterFragments.ids.has(id)) issues.push({ kind: "anchor-candidate", cell, line, sample: href });
      }
      for (const image of row.images ?? []) {
        if (!image.path && !image.externalUrl) issues.push({ kind: "missing-image-candidate", sample: image.reference });
      }
      for (const ref of referenced) {
        if (!/^(?:\.{1,2}\/|[\w-]+\/)[^#?]+\.(?:md|rst|tex|ipynb|png|jpe?g|svg|zip|pdf|java|py)(?:#|$)/i.test(ref)) continue;
        const target = new URL(ref, new URL(path, "https://source.invalid/"));
        let file = target.pathname.slice(1);
        try { file = decodeURIComponent(file); } catch { /* Preserve malformed input for the report. */ }
        if (!chapterPaths.has(file) && !attachmentPaths.has(file) && !(chapter.images ?? []).some(image => image.reference === ref)) {
          issues.push({ kind: "resource-link-candidate", sample: ref });
        }
      }
      merge(totals.original, originalCounts);
      merge(totals.reading, readingCounts);
      totals.notebookTextCells += cells.length;
      const { paragraphs, codeBlocks, images, formulas, tables, links } = readingCounts;
      const standalone = !root.has(path) && !plan?.mergeInto && !plan?.notice && !plan?.supplementary;
      if (visible && standalone && !memberPaths.length && !row.structure?.cells.some(cell => cell.type === "code" && cell.body?.trim()) &&
        !paragraphs && !codeBlocks && !images && !formulas && !tables && !links) {
        issues.push({ kind: "blank-reading-candidate", sample: chapter.title });
      }
      if (visible && standalone && original.trim().length >= 180 && paragraphs >= 2) {
        const earlier = seenBodies.get(original.trim());
        if (earlier) issues.push({ kind: "duplicate-reading-candidate", sample: earlier });
        else seenBodies.set(original.trim(), path);
      }
      const unfinished = readingCounts.englishCandidate + readingCounts.mixedCandidate;
      chapters.push({ source: entry.id, path, revision, sha256, title: chapter.title, originalTitle: row.title, license, publicReading: visible,
        placement: plan?.mergeInto ?? root.get(path) ?? (plan?.supplementary ? "supplement" : "chapter"),
        scan: issues.some(item => item.kind === "scan-error") ? "failed" : "scanned", humanReview: evidence?.state ?? "pending",
        translation: !canAdaptReading(license) ? "adaptation-unavailable" : !visible ? "restricted-preview" :
          unfinished ? (readingCounts.bilingual ? "partial-bilingual" : "pending-review") : "language-scanned",
        repairs: evidence?.repairs ?? [], original: originalCounts, reading: readingCounts, notebookTextCells: cells, issues });
    }
    for (const { text, ...file } of files) {
      const report = { ...file, review: "pending", scan: chapterPaths.has(file.path) ? "chapter" : text ? "attached-text" : "inventory" };
      if (text && !chapterPaths.has(file.path)) {
        const body = Buffer.from(text, "base64").toString("utf8");
        const issues = [];
        report.issues = issues;
        try {
          if (file.path.endsWith(".ipynb")) {
            for (const [cell, record] of JSON.parse(body).cells.entries()) if (record.cell_type === "markdown") {
              inspect(Array.isArray(record.source) ? record.source.join("") : record.source, entry, {}, { cell, issues });
            }
          } else inspect(body, entry, {}, { issues });
        } catch (error) { report.scan = "failed"; issues.push({ kind: "scan-error", sample: String(error.message).slice(0, 160) }); }
      }
      attachmentReports.push(report);
    }
    sourceReports.push({ id: entry.id, title: entry.metadata.title, license: entry.metadata.license,
      chapters: rows.length, attachments: files.length, restricted: Boolean(entry.metadata.nonCommercial) });
  }
  assert.equal(chapters.length, originals.length);
  assert.equal(attachments.length, attachmentReports.length);
  const topics = knowledgeEntries.map(({ topic }) => {
    const lesson = deepLessons.get(topic.id);
    const texts = [topic.title, topic.summary, ...topic.sections.flatMap(section => [section.title, ...section.paragraphs]),
      ...lesson ? [lesson.title, lesson.intro, ...lesson.goals, ...lesson.recap, lesson.extension,
        ...lesson.blocks.flatMap(block => [block.title, ...(block.kind === "explain" ? block.paragraphs : block.kind === "steps" ?
          block.steps.flatMap(step => [step.label, step.text]) : block.notes.map(note => note.text))]),
        ...lesson.exercises.flatMap(item => [item.prompt, item.explanation, item.wrong,
          ...item.options ?? [], ...(item.kind === "text" ? item.answer : [])]),
      ] : []].filter(value => typeof value === "string");
    return { id: topic.id, title: topic.title, review: "pending", scannedFields: texts.length,
      issues: texts.filter(value => syntax.test(value) || terminology.test(value) || language(value) === "englishCandidate") };
  });
  const publicChapters = chapters.filter(chapter => chapter.publicReading);
  const publicCounts = counters();
  for (const chapter of publicChapters) merge(publicCounts, chapter.reading);
  const summary = { disciplines: courseSubjects.length, courses: courses.length, sources: sources.length,
    sourcesWithChapters: sourceReports.filter(item => item.chapters).length, chapters: chapters.length, attachments: attachments.length,
    scannedTextAttachments: attachmentReports.filter(item => item.scan === "attached-text").length,
    scannedChapters: chapters.filter(item => item.scan === "scanned").length, chapterScanFailures: chapters.filter(item => item.scan === "failed").length,
    publicReadingChapters: publicChapters.length, publicReadingCounts: publicCounts,
    humanReviewedChapters: chapters.filter(item => item.humanReview === "source-checked").length,
    partlyReviewedChapters: chapters.filter(item => item.humanReview === "partial-source-checked").length,
    humanReviewPending: chapters.filter(item => item.humanReview !== "source-checked").length,
    humanReviewNotStarted: chapters.filter(item => item.humanReview === "pending").length, topics: topics.length, totals };
  const issueCounts = {};
  const resumeBySource = sourceReports.map(({ id }) => {
    const rows = chapters.filter(chapter => chapter.source === id);
    const pending = rows.filter(chapter => chapter.humanReview !== "source-checked");
    const issueKinds = {};
    for (const chapter of rows) for (const issue of chapter.issues) {
      issueCounts[issue.kind] = (issueCounts[issue.kind] ?? 0) + 1;
      issueKinds[issue.kind] = (issueKinds[issue.kind] ?? 0) + 1;
    }
    const open = pending.filter(chapter => chapter.publicReading && canAdaptReading(chapter.license));
    return { source: id, checked: rows.length - pending.length, open: open.length, restrictedOrOriginalOnly: pending.length - open.length,
      next: (open.find(chapter => chapter.humanReview === "partial-source-checked") ?? open[0])?.path, issueKinds };
  });
  const path = resolve(process.argv[2] ?? ".algoverse-dev/knowledge-review/reading-progress.json");
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify({ summary, issueCounts, resumeBySource,
    disciplines: courseSubjects, courses, sources: sourceReports, chapters, attachments: attachmentReports, topics }, null, 2) + "\n");
  console.log(JSON.stringify(summary, null, 2));
  console.log(path);
} finally {
  await db.end();
}
