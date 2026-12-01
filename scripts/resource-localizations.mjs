import { readFile, writeFile } from "node:fs/promises";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import GithubSlugger from "github-slugger";
import { toString } from "mdast-util-to-string";
import { sha256 } from "./resource-source.mjs";

const editions = JSON.parse(await readFile(new URL("../integration/resources/chinese-editions.json", import.meta.url), "utf8"));
const reviewed = JSON.parse(await readFile(new URL("../integration/resources/chinese-review.json", import.meta.url), "utf8"));
const adaptationLicenses = new Set(["MIT", "CC0-1.0", "CC-BY-2.5-CA", "CC-BY-4.0", "CC-BY-SA-4.0", "CC-BY-NC-SA-4.0"]);
const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
const processor = "OPUS-MT en→zh 2020-07-17";
const han = /\p{Script=Han}/u;
const unrelatedFinance = /财务报告|财务报表|财政报表|资产负债表|报表四\(续\)/;
const financeContext = /\b(?:financial|fiscal|finance|accounting|audited|balance sheet|annual report|income statement)s?\b/i;
const protectedNodes = new Set(["code", "inlineCode", "math", "inlineMath", "html", "definition", "link", "image", "footnoteReference"]);

function protectedMarkdown(markdown) {
  const content = [];
  function visit(node) {
    if (protectedNodes.has(node.type)) content.push([node.type, node.value, node.lang, node.meta, node.url, node.title, node.identifier]);
    node.children?.forEach(visit);
  }
  visit(parser.parse(markdown));
  return content.map(node => JSON.stringify(node));
}

function englishProse(text) {
  return /\b[A-Za-z]*[a-z]{2,}[A-Za-z]*\b/.test(text) && !/^\s*(?:©|copyright\b|https?:\/\/\S+$)/i.test(text);
}

function textSpans(body) {
  const spans = [];
  const headingIds = [];
  const bareLinkEnds = new Set();
  const slugger = new GithubSlugger();
  const templates = [...body.matchAll(/\{\{[^{}\r\n]*\}\}|\{%[^{}\r\n]*%\}/g)]
    .map(match => [match.index, match.index + match[0].length]);
  function inspect(node, parent) {
    if (node.type === "heading") headingIds.push(slugger.slug(toString(node, { includeImageAlt: false })));
    if (node.type === "link" && node.position && /^(https?:\/\/|www\.)/i.test(body.slice(node.position.start.offset, node.position.end.offset))) {
      bareLinkEnds.add(node.position.end.offset);
    }
    if (node.type === "text" && node.position && parent?.type !== "definition" &&
        !(parent?.type === "linkReference" && parent.referenceType !== "full")) {
      let start = node.position.start.offset;
      const end = node.position.end.offset;
      function keepProse(to) {
        if (to <= start) return;
        const raw = body.slice(start, to);
        if (englishProse(raw)) spans.push([start, to, raw]);
      }
      for (const [from, to] of templates) {
        if (from >= end) break;
        if (to <= start) continue;
        keepProse(from);
        start = to;
      }
      keepProse(end);
    }
    node.children?.forEach(child => inspect(child, node));
  }
  inspect(parser.parse(body));
  return { spans, headingIds, bareLinkEnds };
}

async function publishedSource(client, manifest, id) {
  const entry = Object.hasOwn(manifest, id) && manifest[id];
  if (!Object.hasOwn(editions, id) || !entry || entry.language !== "en" || !adaptationLicenses.has(entry.license) || entry.linkOnly) {
    throw new Error("No approved Chinese adaptation for " + id);
  }
  const { rows: [publication] } = await client.query(
    "SELECT p.revision, v.metadata->>'license' AS license FROM resources.publications p JOIN resources.versions v USING (source_id, revision) WHERE p.source_id=$1",
    [id],
  );
  if (publication?.revision !== entry.revision || publication?.license !== entry.license) throw new Error("Published version or rights changed for " + id);
  return publication.revision;
}

async function inputRows(client, id, revision) {
  const { rows } = await client.query(
    `SELECT path, sha256, title, structure, COALESCE(presentation,body) AS body, presentation IS NOT NULL AS formatted
     FROM resources.public_chapters WHERE source_id=$1 AND revision=$2 ORDER BY position`, [id, revision],
  );
  return rows.map(row => {
    const videoOnly = /<iframe\b/i.test(row.body) &&
      !row.body.replace(/^#{1,6} [^\r\n]*$/gm, "").replace(/<iframe\b[\s\S]*?<\/iframe>/gi, "").trim();
    const documents = row.structure ? row.structure.cells.flatMap((cell, index) =>
      cell.type === "markdown" ? [{ index, markdown: cell.body }] : []) :
      !videoOnly && (row.formatted || /\.(?:md|markdown)$/i.test(row.path)) ? [{ index: 0, markdown: row.body }] : [];
    return { ...row, documents: documents.map(document => ({ ...document, ...textSpans(document.markdown) })) };
  });
}

function fingerprint(row) {
  return sha256(JSON.stringify([row.sha256, row.title, row.documents.map(({ index, markdown, spans }) => [index, markdown, spans])]));
}

export async function exportChineseInput(client, manifest, id, file) {
  const revision = await publishedSource(client, manifest, id);
  const chapters = (await inputRows(client, id, revision)).map(row => ({
    path: row.path, fingerprint: fingerprint(row), title: row.title,
    documents: row.documents.map(({ index, spans }) => ({ index, text: spans.map(span => span[2]) })),
  }));
  await writeFile(file, JSON.stringify({ id, revision, processor, chapters }), "utf8");
  return { id, chapters: chapters.length, proseUnits: chapters.reduce((sum, row) => sum + row.documents.reduce((n, d) => n + d.text.length, 0), 0) };
}

function reconstruct(document, translated, corrections) {
  if (!Array.isArray(translated) || translated.length !== document.spans.length) throw new Error("Missing prose units");
  let cursor = 0;
  let body = "";
  let units = 0;
  let fallback = 0;
  for (const [index, [start, end, original]] of document.spans.entries()) {
    const reviewed = Object.hasOwn(corrections, original);
    const rawTex = /\\(?:[A-Za-z]+\b|[\\[\]()])/.test(original);
    const touchesBareLink = document.bareLinkEnds.has(start) && /^\S/.test(original);
    const candidate = translated[index];
    const unrelated = typeof candidate === "string" && unrelatedFinance.test(candidate) && !financeContext.test(original);
    const text = reviewed ? corrections[original] : rawTex || touchesBareLink || unrelated ? null : candidate;
    if (text === null) {
      body += document.markdown.slice(cursor, end);
      if (!reviewed) fallback++;
    } else {
      if (typeof text !== "string" || !han.test(text) || /[\r\n\0]/.test(text)) throw new Error("Invalid Chinese prose");
      const boundary = !reviewed && original.match(/^(\s*[)\]]\s+)/)?.[0];
      const translatedText = boundary ? text.replace(/^[)）\]］]\s*/, "") : text;
      const escaped = translatedText.replace(/[\\`*_{}\[\]<>~$|#]/g, "\\$&").replace(/^(\s*)([+-])(?=\s)/, "$1\\$2");
      body += document.markdown.slice(cursor, start) + (boundary || original.match(/^\s*/)?.[0] || "") + escaped + (original.match(/\s*$/)?.[0] ?? "");
      units++;
    }
    cursor = end;
  }
  body += document.markdown.slice(cursor);
  const sourceSyntax = protectedMarkdown(document.markdown);
  const translatedSyntax = protectedMarkdown(body);
  const difference = sourceSyntax.findIndex((node, index) => node !== translatedSyntax[index]);
  if (difference >= 0 || sourceSyntax.length !== translatedSyntax.length) {
    throw new Error(`Translation changes protected markup at item ${difference + 1}: ${sourceSyntax[difference]?.slice(0, 160)} → ${translatedSyntax[difference]?.slice(0, 160)}`);
  }
  return { body, units, fallback };
}

export async function importChineseOutput(client, manifest, id, file) {
  const revision = await publishedSource(client, manifest, id);
  const result = JSON.parse(await readFile(file, "utf8"));
  if (result.id !== id || result.revision !== revision || result.processor !== processor) throw new Error("Translation provenance mismatch");
  const rows = new Map((await inputRows(client, id, revision)).map(row => [row.path, row]));
  if (result.chapters.length !== rows.size) throw new Error("Wait for all chapter outputs before import");
  await client.query("INSERT INTO resources.chinese_editions VALUES ($1,$2,$3) ON CONFLICT (source_id,revision) DO UPDATE SET title=excluded.title",
    [id, revision, editions[id]]);
  let chapters = 0;
  let proseUnits = 0;
  let fallbackUnits = 0;
  const corrections = { ...reviewed[id]?.titles, ...reviewed[id]?.prose };
  for (const translation of result.chapters) {
    const row = rows.get(translation.path);
    if (!row || translation.fingerprint !== fingerprint(row) || translation.documents.length !== row.documents.length) throw new Error("Translation input changed at " + translation.path);
    rows.delete(row.path);
    const bodyParts = [];
    const headingIds = {};
    let units = 0;
    for (const [index, document] of row.documents.entries()) {
      let rendered;
      try {
        rendered = reconstruct(document, translation.documents[index], corrections);
      } catch (error) {
        throw new Error(`${id}/${row.path} unit ${document.index}: ${error.message}`, { cause: error });
      }
      const { body, units: count, fallback } = rendered;
      bodyParts.push(body);
      units += count;
      fallbackUnits += fallback;
      headingIds[document.index] = document.headingIds;
      if (row.structure) row.structure.cells[document.index].body = body;
    }
    if (units === 0) {
      await client.query("DELETE FROM resources.chinese_chapters WHERE source_id=$1 AND revision=$2 AND path=$3", [id, revision, row.path]);
      continue;
    }
    const candidate = reviewed[id]?.titles?.[row.title] ?? translation.title;
    const title = typeof candidate === "string" && han.test(candidate) && !/[\r\n\0]/.test(candidate) ? candidate : row.title;
    await client.query(`INSERT INTO resources.chinese_chapters VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      ON CONFLICT (source_id,revision,path) DO UPDATE SET title=excluded.title, body=excluded.body, structure=excluded.structure,
        heading_ids=excluded.heading_ids, original_sha256=excluded.original_sha256, processor=excluded.processor, prose_units=excluded.prose_units`,
    [id, revision, row.path, title, bodyParts.join("\n\n"), row.structure, headingIds, row.sha256, processor, units]);
    chapters++;
    proseUnits += units;
  }
  if (!chapters) throw new Error("No actual Chinese body to import");
  return { id, chapters, proseUnits, fallbackUnits };
}
