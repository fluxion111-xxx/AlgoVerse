import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { Client } from "pg";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { canAdaptReading, chapterReuseLicense, correctChineseTerms, manualReadingReview } from "../src/lib/readingEdition.ts";

const root = new URL("../integration/resources/", import.meta.url);
const fallbackPath = new URL("teaching-fallbacks.json", root);
const read = async file => JSON.parse(await readFile(file, "utf8"));
const manifest = await read(fallbackPath);
const edits = await read(new URL("reading-edits.json", root));
const key = (source, path) => source + ":" + path;
const records = new Map(manifest.map(row => [key(row.source, row.path), row]));
const editorial = new Map(edits.map(row => [key(row.source, row.path), row.edits]));
const normalize = text => text.replace(/\r\n/g, "\n");
const hash = value => createHash("sha256").update(value).digest("hex");
const split = value => value.split(/(\n[ \t]*\n(?:[ \t]*\n)*)/);
const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
const corrupt = /[\uFFFD\uE000-\uF8FF]|⁇|\[\s*XQ\s*\d+\s*\]|(?:\\?\{){3}(?:latex|乳胶|例外|反构)(?:\\?\}){2}|\\(?:fn黑体|fs22\\bord)/u;
const knownDistortions = [
  [/后勤(?:倒退|回归)|物流回归/, /\blogistic regression\b/i],
  [/决策树退缩者|平均目标基线和实际决策树退缩者/, /\b(?:regressor|regression)\b/i],
  [/反寄生虫/, /\banti-entropy\b/i],
  [/(?:国家|态势)空间/, /\bstate[ -]spaces?\b/i],
  [/PaxosCongrest|两阶段承诺算法/, /\b(?:Paxos|two-phase commit)\b/i],
  [/原子承诺/, /\batomic commit\b/i],
  [/国际原子时钟|(?:单位[：:]?\s*)?千美元\)SI/, /\b(?:atomic clocks?|atomic time|SI)\b/i],
  [/基于队列的列表/, /\barray-based lists?\b/i],
  [/每个顶部|所有顶部|任何顶部/, /\b(?:vertex|vertices)\b/i, /\btop\b/i],
  [/堆积属性/, /\bheap property\b/i],
  [/目标回归者|假冒回归者/, /\bregressor\b/i],
  [/爪哇/, /\bJava\b/],
  [/相邻国家/, /\b(?:neighbou?r(?:ing)?\s+state)\b/i],
  [/财务(?:报表|报告)/, /\b(?:statement|report)\b/i, /\b(?:financial|accounting|finance|quarterly|fiscal|income)\b/i],
  [/财务报告和已审计财务报表/, /\b(?:for completeness|following code|initializ(?:e|es|ation))\b/i,
    /\b(?:financial|accounting|finance|quarterly|fiscal|income)\b/i],
  [/财务报告和已审计财务报表/, /\bmerge\b/i, /\b(?:financial|accounting|finance|quarterly|fiscal|income)\b/i],
];
const damagedCaption = /:图:中心|\.caption shortcut\s*=|\.\s*标题短\s*[=＝]|数字的乳胶放置\s*=|^(?:\\?\*)\s*:\s*(?:\\?\*)?\s*(?:中间|中心|居中)[。.]?[ \t]*$/mu;

function proseAndLiterals(markdown) {
  const prose = [];
  const literals = [];
  function walk(node) {
    if (node.type === "text") prose.push(node.value);
    if (["code", "inlineCode", "math", "inlineMath"].includes(node.type)) {
      literals.push(JSON.stringify([node.type, node.lang, node.value]));
      return;
    }
    if (["link", "image", "definition"].includes(node.type)) literals.push(node.type + ":" + node.url);
    if (node.type === "html") {
      for (const [, url] of node.value.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) literals.push("html:" + url);
    }
    node.children?.forEach(walk);
  }
  walk(parser.parse(markdown));
  return { prose: prose.join(" "), literals };
}

function mistranslated(chinese, source) {
  return knownDistortions.some(([bad, literal, exception]) =>
    bad.test(chinese) && literal.test(source) && !exception?.test(source));
}

function defect(original, chinese) {
  if (!/[\u3400-\u9fff⁇\uFFFD\uE000-\uF8FF]/u.test(chinese) || original === chinese) return;
  const caption = damagedCaption.test(chinese) && /^:{3,}\s+(?:figure|center|\{\.caption\b)/m.test(original);
  const rawMatch = corrupt.test(chinese) || mistranslated(chinese, original) || caption;
  if (!rawMatch) return;
  const prior = proseAndLiterals(original);
  const translated = proseAndLiterals(chinese);
  const visibleCorruption = corrupt.test(translated.prose) && !corrupt.test(prior.prose);
  const semantic = mistranslated(translated.prose, prior.prose);
  if (!visibleCorruption && !semantic && !caption) return;
  const protectedCode = new Set(prior.literals);
  // The matching source unit must contain anything the translation still exposes,
  // such as inline code, formulas and downloadable resources.
  if (translated.literals.some(value => !protectedCode.has(value))) return "literal-mismatch";
  return caption ? "corrupted-figure-markup" : visibleCorruption ? "corrupted-prose" : "source-confirmed-mistranslation";
}

const connectionString = process.env.ALGOVERSE_RESOURCE_READ_URL;
assert.ok(connectionString && new URL(connectionString).username === "algoverse_resources_reader");
const db = new Client({ connectionString, connectionTimeoutMillis: 4000 });
await db.connect();
try {
  await db.query("BEGIN READ ONLY");
  const { rows } = await db.query(`
    SELECT c.source_id AS source,c.revision,c.path,c.sha256,c.body,c.presentation,c.structure,
           c.chinese_body,c.chinese_structure,c.chinese_processor,p.metadata->>'license' AS license
      FROM resources.public_chapters c JOIN resources.public_catalog p
        ON p.id=c.source_id AND p.revision=c.revision
      ORDER BY c.source_id,c.position
  `);
  const changes = [];
  const skipped = [];
  for (const row of rows) {
    if (!row.chinese_processor?.startsWith("OPUS-MT ")) continue;
    const license = chapterReuseLicense(row.source, row.path)?.license ?? row.license;
    if (!canAdaptReading(license)) continue;
    const original = normalize(row.presentation ?? row.body);
    if (manualReadingReview(row.source, row.revision, row.path, row.sha256, original)?.state === "source-checked") continue;
    const id = key(row.source, row.path);
    const existing = records.get(id);
    if (existing?.bilingual || (existing && (existing.revision !== row.revision || existing.sha256 !== row.sha256 || existing.license !== license))) continue;
    const planned = existing ? structuredClone(existing) :
      { source: row.source, path: row.path, revision: row.revision, sha256: row.sha256, license };
    const change = { source: row.source, path: row.path, paragraphs: [], cells: [] };
    const overrides = editorial.get(id) ?? [];
    if (row.chinese_body && !row.structure) {
      const chinese = normalize(row.chinese_body);
      const rawParts = split(original);
      const localizedParts = split(chinese);
      const hashes = { sourceHash: hash(original), chineseHash: hash(chinese) };
      if (rawParts.length !== localizedParts.length || rawParts.some((part, i) => i % 2 && part !== localizedParts[i])) continue;
      const list = planned.paragraphs ?? { ...hashes, indexes: [] };
      if (list.sourceHash !== hashes.sourceHash || list.chineseHash !== hashes.chineseHash) continue;
      const selected = new Set(list.indexes);
      // The original Markdown projection preserves blank lines. Avoid partial
      // overrides of blocks already reviewed or of ambiguous repeated blocks.
      const occurrences = new Map();
      for (const part of localizedParts) occurrences.set(part, (occurrences.get(part) ?? 0) + 1);
      for (let i = 0; i < localizedParts.length; i += 2) {
        const body = localizedParts[i];
        if (selected.has(i) || occurrences.get(body) !== 1 || !body.trim() ||
          overrides.some(edit => (edit.version === "source" && (edit.from.includes(rawParts[i]) || rawParts[i].includes(edit.from))) ||
            (edit.version === "chinese" && (edit.from.includes(body) || body.includes(edit.from))))) continue;
        const reason = defect(rawParts[i], correctChineseTerms(body, row.source, license));
        if (!reason) continue;
        if (reason === "literal-mismatch") {
          skipped.push({ id, index: i, reason, sample: body.slice(0, 180) });
          continue;
        }
        selected.add(i);
        change.paragraphs.push({ index: i, reason, sample: body.slice(0, 140) });
      }
      if (change.paragraphs.length) planned.paragraphs = { ...list, indexes: [...selected].sort((a, b) => a - b) };
    }
    if (row.chinese_structure && row.structure?.cells.length === row.chinese_structure.cells.length) {
      const list = planned.cells ?? [];
      for (const [index, source] of row.structure.cells.entries()) {
        const localized = row.chinese_structure.cells[index];
        if (source.type !== "markdown" || localized?.type !== "markdown" || list.some(cell => cell.index === index) ||
          overrides.some(edit => edit.version.endsWith("-cell:" + index))) continue;
        const original = normalize(source.body);
        const chinese = normalize(localized.body);
        const reason = defect(original, correctChineseTerms(chinese, row.source, license));
        if (!reason) continue;
        if (reason === "literal-mismatch") {
          skipped.push({ id, cell: index, reason, sample: chinese.slice(0, 180) });
          continue;
        }
        list.push({ index, sourceHash: hash(original), chineseHash: hash(chinese) });
        change.cells.push({ index, reason, sample: chinese.slice(0, 140) });
      }
      if (change.cells.length) planned.cells = list;
    }
    if (change.paragraphs.length || change.cells.length) {
      if (existing) Object.assign(existing, planned);
      else manifest.push(planned);
      changes.push(change);
    }
  }
  const summary = {
    chaptersScanned: rows.length,
    chaptersWithChanges: changes.length,
    paragraphs: changes.reduce((total, page) => total + page.paragraphs.length, 0),
    notebookCells: changes.reduce((total, page) => total + page.cells.length, 0),
    protectedMismatches: skipped.length,
  };
  if (process.argv.includes("--apply")) await writeFile(fallbackPath, JSON.stringify(manifest, null, 2) + "\n");
  const report = process.argv.find(arg => arg.startsWith("--report="));
  if (report) await writeFile(report.slice("--report=".length), JSON.stringify({ summary, changes, skipped }, null, 2) + "\n");
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await db.end();
}
