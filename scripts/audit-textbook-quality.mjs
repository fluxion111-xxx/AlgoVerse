import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { Client } from "pg";
import catalog from "../integration/resources/teaching-catalog.json" with { type: "json" };
import edits from "../integration/resources/reading-edits.json" with { type: "json" };
import references from "../integration/resources/teaching-references.json" with { type: "json" };
import fallbacks from "../integration/resources/teaching-fallbacks.json" with { type: "json" };
import figures from "../integration/resources/reading-figures.json" with { type: "json" };
import { chapterReuseLicense, readingEdition, restoreVerifiedSource } from "../src/lib/readingEdition.ts";
import { textbookStructure } from "../src/lib/textbookStructure.mjs";

const key = (source, path) => source + ":" + path;
const connection = process.env.ALGOVERSE_RESOURCE_READ_URL;
assert.ok(connection && new URL(connection).username === "algoverse_resources_reader", "Use the resource reader account");
const db = new Client({ connectionString: connection, connectionTimeoutMillis: 4000 });
await db.connect();
try {
  await db.query("BEGIN READ ONLY");
  const { rows: sources } = await db.query(
    "SELECT id,revision,kind,metadata->>'license' AS license, metadata->>'format' AS format, metadata->>'nonCommercial'='true' AS restricted FROM resources.public_catalog ORDER BY id",
  );
  const { rows: chapters } = await db.query(`SELECT source_id AS source, revision, path, sha256, title, chinese_title, body,
    presentation, chinese_body, structure, chinese_structure FROM resources.public_chapters ORDER BY source_id, position`);
  const { rows: [course] } = await db.query("SELECT count(*)::int AS count FROM resources.courses");
  const sourceIndex = new Map(sources.map(source => [source.id, source]));
  const originals = new Map(chapters.map(row => [key(row.source, row.path), row]));
  for (const row of chapters) {
    assert.ok(row.body.trim(), key(row.source, row.path));
    assert.equal(row.revision, sourceIndex.get(row.source).revision, key(row.source, row.path));
  }
  const copyright = ({ source, revision, license, path }) => {
    const metadata = sourceIndex.get(source);
    const declared = chapterReuseLicense(source, path ?? "")?.license ?? metadata?.license;
    assert.ok(metadata && declared === license && metadata.revision === revision, source);
    assert.doesNotMatch(license, /(?:^|-)ND(?:-|$)/i);
  };
  const reports = sources.map(source => {
    const published = chapters.filter(row => row.source === source.id);
    const { root } = textbookStructure(source.format, published);
    const corrections = catalog.find(record => record.source === source.id);
    if (corrections) copyright(corrections);
    let retitled = 0;
    let supplementary = 0;
    let merged = root.size;
    for (const [path, review] of Object.entries(corrections?.chapters ?? {})) {
      const original = originals.get(key(source.id, path));
      assert.ok(original, path);
      if (review.notice) {
        assert.ok(review.supplementary && review.notice.message.trim());
        if (review.notice.path) {
          assert.ok(review.notice.path !== path && review.notice.label?.trim());
          assert.ok(originals.has(key(source.id, review.notice.path)), review.notice.path);
          assert.ok(!corrections.chapters[review.notice.path]?.notice, review.notice.path);
        }
      }
      if (review.title && review.title !== (original.chinese_title ?? original.title)) retitled++;
      if (review.supplementary && !root.has(path)) supplementary++;
      if (review.mergeInto) {
        assert.ok(originals.has(key(source.id, review.mergeInto)) && review.mergeInto !== path, path);
        assert.ok(!corrections.chapters[review.mergeInto]?.mergeInto && !root.has(review.mergeInto), path);
        merged++;
      }
    }
    return { source: source.id, format: source.format ?? "markdown", license: source.license, restricted: !!source.restricted,
      originals: published.length, retitled, supplementary, merged, hasNotebook: published.some(row => row.structure),
      independentlyReadable: published.length - supplementary - merged };
  });
  const linkChanges = [];
  let editsApplied = 0;
  let nonTeachingBlocks = 0;
  let nonTeachingParagraphs = 0;
  let translationCorrections = 0;
  const urls = value => [...new Set(value.match(/https?:\/\/[^\s"'<>)\]]+/g) ?? [])];
  for (const record of edits) {
    copyright(record);
    const row = originals.get(key(record.source, record.path));
    assert.equal(row?.sha256, record.sha256);
    for (const edit of record.edits) {
      const matchCell = /^(source|chinese)-cell:(\d+)$/.exec(edit.version);
      const content = matchCell ? (matchCell[1] === "chinese" ? row.chinese_structure : row.structure)?.cells[Number(matchCell[2])]?.body :
        edit.version === "chinese" ? row.chinese_body : row.presentation ?? row.body;
      const normalized = content?.replace(/\r\n/g, "\n");
      assert.ok(normalized, key(record.source, record.path));
      const line = edit.from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      assert.equal([...normalized.matchAll(new RegExp("^" + line + "$", "gm"))].length, 1, key(record.source, record.path));
      const removed = urls(edit.from).filter(url => !edit.to.includes(url));
      if (removed.length) linkChanges.push({ source: record.source, path: record.path, version: edit.version, reason: edit.reason, removed });
      editsApplied++;
      if (edit.reason.startsWith("非教学 ·")) {
        nonTeachingBlocks++;
        nonTeachingParagraphs += edit.removedNonTeachingPassages ?? edit.from.split(/\n[ \t]*\n/).filter(part =>
          part.trim().length > 0 && !/^#{1,6}[^\n]+$/.test(part.trim())).length;
      }
      if (edit.reason.startsWith("译文 ·")) translationCorrections++;
    }
  }
  for (const record of references) {
    copyright(record);
    for (const file of record.fragments) {
      assert.ok(originals.has(key(record.source, file.chapter)), file.chapter);
      assert.equal(createHash("sha256").update(file.body).digest("hex"), file.sha256, file.path);
    }
  }
  let originalParagraphs = 0;
  let originalNotebookCells = 0;
  let reviewedParagraphTranslations = 0;
  let reviewedCellTranslations = 0;
  for (const record of fallbacks) {
    copyright(record);
    const row = originals.get(key(record.source, record.path));
    assert.equal(row?.sha256, record.sha256);
    const fingerprint = [record.source, record.revision, record.path, record.sha256, record.license];
    if (record.paragraphs) {
      const original = row.presentation ?? row.body;
      const edited = readingEdition(...fingerprint, original, row.chinese_body)?.chinese?.body;
      const validated = restoreVerifiedSource(...fingerprint, original, row.chinese_body, edited);
      assert.equal(validated?.count, record.paragraphs.indexes.length, record.path);
      originalParagraphs += validated.count - validated.translated;
      reviewedParagraphTranslations += validated.translated;
    }
    for (const cell of record.cells ?? []) {
      const original = row.structure?.cells[cell.index];
      const chinese = row.chinese_structure?.cells[cell.index];
      assert.ok(original?.type === "markdown" && chinese?.type === "markdown", record.path);
      const validated = restoreVerifiedSource(...fingerprint, original.body, chinese.body, undefined, cell.index);
      assert.equal(validated?.count, 1, record.path);
      originalNotebookCells += 1 - validated.translated;
      reviewedCellTranslations += validated.translated;
    }
  }
  const reviewedFigures = figures.flatMap(record => Object.values(record.figures).map(file => ({ ...record, ...file })));
  for (const file of reviewedFigures) {
    copyright({ ...file, license: file.sourceLicense });
    const bytes = await readFile(new URL(`../public/teaching-assets/${file.source}/${file.revision}/${file.name}`, import.meta.url));
    if (file.name.endsWith(".webp")) {
      assert.equal(bytes.subarray(0, 4).toString(), "RIFF", file.name);
      assert.equal(bytes.subarray(8, 12).toString(), "WEBP", file.name);
      assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, file.name);
    } else assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", file.name);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256, file.name);
    assert.ok(file.credit && file.license && file.licenseUrl && file.sourceUrl, file.name);
  }
  const sum = metric => reports.reduce((total, report) => total + report[metric], 0);
  const allFragments = references.flatMap(record => record.fragments);
  const summary = {
    courses: course.count, sourceRecords: reports.length, originalSources: reports.filter(x => x.originals).length,
    originals: chapters.length, editsApplied, nonTeachingBlocks, nonTeachingParagraphs, translationCorrections,
    originalParagraphs, originalNotebookCells, reviewedParagraphTranslations, reviewedCellTranslations,
    reviewedFigures: reviewedFigures.length,
    retitled: sum("retitled"), merged: sum("merged"), supplementary: sum("supplementary"),
    recoveredReferences: allFragments.filter(file => !file.inline).length,
    recoveredCodeTabs: allFragments.filter(file => file.inline).length,
    restrictedSources: reports.filter(source => source.restricted && source.originals).map(source => source.source),
    noDerivatives: reports.filter(source => /(?:^|-)ND(?:-|$)/i.test(source.license) && source.originals),
  };
  console.log(JSON.stringify(summary, null, 2));
  if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify({ summary, reports, linkChanges }, null, 2) + "\n");
} finally {
  await db.end();
}
