import { createHash } from "node:crypto";
import edits from "../../integration/resources/reading-edits.json" with { type: "json" };
import catalog from "../../integration/resources/teaching-catalog.json" with { type: "json" };
import references from "../../integration/resources/teaching-references.json" with { type: "json" };
import fallbacks from "../../integration/resources/teaching-fallbacks.json" with { type: "json" };
import glossary from "../../integration/resources/computer-terms.json" with { type: "json" };
import progress from "../../integration/resources/reading-review-progress.json" with { type: "json" };
import figures from "../../integration/resources/reading-figures.json" with { type: "json" };
import type { ChapterBody, ResourceDetail, ReviewedParagraph } from "../app/knowledge/resources";

const reviewedChapters = new Map(edits.map(entry => [entry.source + ":" + entry.path, entry]));
const reviewedCatalog = new Map(catalog.map(entry => [entry.source, entry]));
const reviewedReferences = new Map(references.map(entry => [entry.source, entry]));
const reviewedFallbacks = new Map(fallbacks.map(entry => [entry.source + ":" + entry.path, entry]));
const reviewProgress = new Map(progress.chapters.map(entry => [entry.source + ":" + entry.path, entry]));
type VerifiedOriginal = { sourceHash: string; chineseHash: string };

// The published appendix declares different terms in cppToJava/about/text.md.
export const javaAppendixReuse = {
  source: "se-edu-software-engineering", prefix: "cppToJava/",
  license: "CC-BY-NC-SA-3.0", url: "https://creativecommons.org/licenses/by-nc-sa/3.0/",
};

export function chapterReuseLicense(source: string, path: string) {
  return source === javaAppendixReuse.source && path.startsWith(javaAppendixReuse.prefix) ? javaAppendixReuse : undefined;
}

export function canAdaptReading(license: string) {
  return /^(?:MIT|Apache-2\.0|GPL-3\.0|CC0-1\.0|CC-BY(?:-NC)?(?:-SA)?-\d+\.\d+(?:-CA)?)$/i.test(license);
}

export function correctChineseTerms(body: string, source: string, license: string) {
  const rules: Record<string, Record<string, string> | undefined> = glossary.corrections;
  const terms = Object.hasOwn(rules, source) ? rules[source] : undefined;
  if (!terms || !canAdaptReading(license) || /-NC-/i.test(license)) return body;
  const escaped = Object.keys(terms).sort((a, b) => b.length - a.length).map(term => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const textPattern = new RegExp(escaped.join("|"), "g");
  let fence = "";
  let verbatim = "";
  let displayMath = false;
  return body.split("\n").map(line => {
    const marker = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (!marker[2].trim() && marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = "";
      return line;
    }
    if (fence) return line;
    const trimmed = line.trim();
    if (/^\$\$$/.test(trimmed)) { displayMath = !displayMath; return line; }
    if (displayMath) return line;
    if (verbatim || /^<(?:pre|code)\b/i.test(trimmed)) {
      verbatim ||= /^<(pre|code)\b/i.exec(trimmed)?.[1].toLowerCase() ?? "";
      if (line.toLowerCase().includes("</" + verbatim + ">")) verbatim = "";
      return line;
    }
    if (/^(?: {4}|\t)/.test(line) || /^\s*\[[^\]]+\]:/.test(line)) return line;
    return line.split(/(`+[^\r\n]*?`+|\$\$[^$\r\n]+\$\$|\$[^$\r\n]+\$|<[^<>]+>|\]\(<?[^)]+\)|https?:\/\/[^\s)]+)/g)
      .map((part, index) => {
        if (index % 2) return part;
        const corrected = part.replace(textPattern, term => terms[term]);
        return source === "aima-python-lessons" ? corrected.replace(/\bA\s*⁇\s*-?\s*(?:搜索|Search\b)/gi, "`A*` 搜索") : corrected;
      }).join("");
  }).join("\n");
}

export function reviewChapter(source: string, revision: string, license: string, path: string) {
  const entry = reviewedCatalog.get(source);
  if (!entry || entry.revision !== revision || entry.license !== license || !canAdaptReading(license)) return;
  const chapters: Record<string, { title?: string; supplementary?: boolean; mergeInto?: string; latexLabels?: string[];
    notice?: { message: string; path?: string; label?: string } } | undefined> = entry.chapters;
  return chapters[path];
}

export function teachingReferences(source: string, revision: string, license: string) {
  const entry = reviewedReferences.get(source);
  return entry?.revision === revision && entry.license === license && canAdaptReading(license) ? entry.fragments : [];
}

export function manualReadingReview(source: string, revision: string, path: string, sha256: string, original: string) {
  const record = reviewProgress.get(source + ":" + path);
  if (record?.revision === revision && record.sha256 === sha256 &&
    record.sourceHash === createHash("sha256").update(original.replace(/\r\n/g, "\n")).digest("hex")) return record;
}

export function bilingualReading(source: string, revision: string, path: string, sha256: string, license: string, original: string) {
  const record = reviewedFallbacks.get(source + ":" + path);
  if (!record || !("bilingual" in record) || record.bilingual !== true || record.revision !== revision ||
    record.sha256 !== sha256 || record.license !== license || !canAdaptReading(license)) return;
  const normalized = original.replace(/\r\n/g, "\n");
  const verified = record.paragraphs;
  if (!verified || createHash("sha256").update(normalized).digest("hex") !== verified.sourceHash) return;
  const parts = normalized.split(/(\n[ \t]*\n(?:[ \t]*\n)*)/);
  const translations: Partial<Record<number, string>> = verified.translations ?? {};
  const counts = new Map<string, number>();
  const seen = new Map<string, number>();
  for (const part of parts) {
    const value = part.trim();
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const pairs: ReviewedParagraph[] = [];
  for (const [index, part] of parts.entries()) {
    const original = part.trim();
    const occurrence = seen.get(original) ?? 0;
    seen.set(original, occurrence + 1);
    const chinese = translations[index]?.trim();
    if (original && chinese) pairs.push({ original, chinese: correctChineseTerms(chinese, source, license), occurrence, total: counts.get(original)! });
  }
  return pairs;
}

export function restoreVerifiedSource(source: string, revision: string, path: string, sha256: string, license: string,
  original: string, chinese: string, edited?: string, cell?: number) {
  const record = reviewedFallbacks.get(source + ":" + path);
  if (!record || record.revision !== revision || record.sha256 !== sha256 || record.license !== license ||
    !canAdaptReading(license)) return null;
  const reference: (VerifiedOriginal & { translation?: string }) | undefined =
    cell === undefined ? record.paragraphs : record.cells?.find(item => item.index === cell);
  if (!reference) return null;
  const src = original.replace(/\r\n/g, "\n");
  const zh = chinese.replace(/\r\n/g, "\n");
  const digest = (value: string) => createHash("sha256").update(value).digest("hex");
  if (digest(src) !== reference.sourceHash || digest(zh) !== reference.chineseHash) return null;
  if (cell !== undefined) return !edited ? {
    body: reference.translation ?? src, count: 1, translated: reference.translation ? 1 : 0,
  } : null;

  const split = (value: string) => value.split(/(\n[ \t]*\n(?:[ \t]*\n)*)/);
  const originals = split(src);
  const translations = split(zh);
  if (originals.length !== translations.length) return null;
  const selected = new Set(record.paragraphs?.indexes);
  const localized: Record<number, string> = (record.paragraphs as typeof record.paragraphs & { translations?: Record<number, string> })?.translations ?? {};
  if (!edited) return { body: translations.map((part, i) => selected.has(i) ? localized[i] ?? originals[i] : part).join(""),
    count: selected.size, translated: [...selected].filter(index => Object.hasOwn(localized, index)).length };
  const changed = split(edited);
  let count = 0;
  const reviewed = new Map([...selected].filter(i => translations.indexOf(translations[i]) === translations.lastIndexOf(translations[i]))
    .map(i => [translations[i], i]));
  let translated = 0;
  const body = changed.map(part => {
    const replacement = reviewed.get(part);
    if (replacement === undefined) return part;
    count++;
    if (Object.hasOwn(localized, replacement)) translated++;
    return localized[replacement] ?? originals[replacement];
  }).join("");
  return { body, count, translated };
}

export function readingEdition(source: string, revision: string, path: string, sha256: string, license: string,
  original: string, chinese?: string, cell?: number) {
  const record = reviewedChapters.get(source + ":" + path);
  if (!record || record.revision !== revision || record.sha256 !== sha256 || record.license !== license ||
    !canAdaptReading(license)) return null;
  const { edits: changes } = record;

  function project(body: string | undefined, version: string) {
    if (!body) return null;
    let result = body.replace(/\r\n/g, "\n");
    let count = 0;
    for (const { from, to, version: target } of changes) {
      if (target !== version) continue;
      const line = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = new RegExp("^" + line + "$", "gm");
      if ([...result.matchAll(match)].length !== 1) continue;
      result = result.replace(match, () => to);
      count++;
    }
    return count ? { body: result, count } : null;
  }

  const sourceReading = project(original, cell === undefined ? "source" : `source-cell:${cell}`);
  const chineseReading = project(chinese, cell === undefined ? "chinese" : `chinese-cell:${cell}`);
  return sourceReading || chineseReading ? { source: sourceReading, chinese: chineseReading } : null;
}

export function applyReadingEdition(entry: Pick<ResourceDetail, "id" | "revision" | "metadata">, chapter: ChapterBody) {
  const { path, sha256, body, presentation, chinese_body } = chapter;
  const reuse = chapterReuseLicense(entry.id, path);
  const license = reuse?.license ?? entry.metadata.license;
  chapter.source_reviewed = manualReadingReview(entry.id, entry.revision, path, sha256, presentation ?? body)?.state === "source-checked";
  if (reuse) chapter.reading_license = { license, url: reuse.url };
  const review = reviewChapter(entry.id, entry.revision, entry.metadata.license, path);
  if (review?.notice) chapter.lesson_notice = review.notice;
  const originalTitle = chapter.title;
  if (!chapter.structure && !chapter.lesson_notice) {
    chapter.bilingual_reading = bilingualReading(entry.id, entry.revision, path, sha256, license, presentation ?? body);
  }
  const edition = readingEdition(entry.id, entry.revision, path, sha256, license, presentation ?? body, chinese_body);
  if (edition) {
    chapter.teaching_reading = edition.source?.body;
    chapter.chinese_reading = edition.chinese?.body;
    chapter.reading_edits = "段落整理与译文校订";
  }
  if (chapter.teaching_reading) {
    const sourceFigures = figures.find(item => item.source === entry.id && item.revision === entry.revision && item.sourceLicense === license);
    // TeX can draw a figure without an image reference in the imported chapter.
    // Register these figures only after their version-checked reading edit has applied.
    const restored = Object.entries(sourceFigures?.figures ?? {}).flatMap(([reference, figure]) =>
      "chapterPath" in figure && figure.chapterPath === path && chapter.teaching_reading?.includes("](" + reference + ")") &&
        !chapter.images.some(image => image.reference === reference) ? [{ reference, alt: figure.alt }] : []);
    if (restored.length) chapter.images = [...chapter.images, ...restored];
  }
  if (chinese_body && !chapter.structure) {
    const verified = restoreVerifiedSource(entry.id, entry.revision, path, sha256, license,
      presentation ?? body, chinese_body, chapter.chinese_reading);
    if (verified?.count) {
      chapter.chinese_reading = verified.body;
      chapter.translation_fallbacks = verified.count - verified.translated;
      if (verified.translated) chapter.reading_edits ??= "已对照原文校译";
    }
  }
  if (review?.title && review.title !== originalTitle) {
    chapter.title = review.title;
    const chinese = Boolean(chinese_body);
    const reading = chinese ? chapter.chinese_reading ?? chinese_body! : chapter.teaching_reading ?? presentation ?? body;
    const heading = /^(?:(?:\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*\r?\n)\s*)?(# +)(.+)$/m.exec(reading);
    const headingTitle = heading?.[2].trim() ?? "";
    const anchor = /\s+\{#[^}\s]+(?:\s+[^}]*)?\}$/.exec(headingTitle)?.[0] ?? "";
    const sameTitle = headingTitle === originalTitle || Boolean(anchor && headingTitle.slice(0, -anchor.length) === originalTitle);
    if (heading && sameTitle && reading.slice(0, heading.index).trim() === "") {
      const start = heading.index + heading[0].length - heading[2].length;
      const displayTitle = /\{#[^}]+\}\s*$/.test(review.title) ? review.title : review.title + anchor;
      const edited = reading.slice(0, start) + displayTitle + reading.slice(start + heading[2].length);
      chapter[chinese ? "chinese_reading" : "teaching_reading"] = edited;
    }
    chapter.reading_edits ??= "章节译名校订";
  }
  const chinese = chapter.chinese_reading ?? chinese_body;
  if (chinese) {
    const corrected = correctChineseTerms(chinese, entry.id, license);
    if (corrected !== chinese) {
      chapter.chinese_reading = corrected;
      chapter.reading_edits ??= "专业术语校订";
    }
  }
  if (chapter.structure) {
    for (const key of ["source", "chinese"] as const) {
      const structure = key === "source" ? chapter.structure : chapter.chinese_structure;
      if (!structure) continue;
      let revised = false;
      const cells = structure.cells.map((cell, index) => {
        if (cell.type !== "markdown") return cell;
        const projected = readingEdition(entry.id, entry.revision, path, sha256, license,
          chapter.structure?.cells[index]?.body ?? "", key === "chinese" ? cell.body : undefined, index)?.[key];
        const fallback = key === "chinese" && !projected ? restoreVerifiedSource(entry.id, entry.revision, path, sha256,
          license, chapter.structure?.cells[index]?.body ?? "", cell.body, undefined, index) : null;
        const patch = projected ?? fallback;
        const text = patch?.body ?? cell.body;
        const corrected = key === "chinese" ? correctChineseTerms(text, entry.id, license) : text;
        if (!patch && corrected === cell.body) return cell;
        if (fallback) chapter.translation_fallbacks = (chapter.translation_fallbacks ?? 0) + fallback.count - fallback.translated;
        revised = true;
        return { ...cell, body: corrected };
      });
      if (revised) {
        chapter[key === "source" ? "teaching_reading_structure" : "chinese_reading_structure"] = { ...structure, cells };
        chapter.reading_edits = "段落整理与译文校订";
      }
    }
  }
}
