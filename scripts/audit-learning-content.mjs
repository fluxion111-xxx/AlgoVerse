import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { Client } from "pg";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    if (specifier.startsWith("./") && !/\.[cm]?[jt]s$/.test(specifier) && context.parentURL?.includes("/src/")) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const { learningCourses, courseTopicHref, readingsForChapter, readingsForTopic, textbookKey, topicsForReading } =
  await import("../src/lib/learningCatalog.ts");
const { curriculumGroups, curriculumChapters, validateCurriculum } = await import("../src/lib/curriculum.ts");
const { knowledgeEntries, experimentReviewTopics } = await import("../src/lib/knowledge.ts");
const { registeredEngines } = await import("../src/lib/experimentEngines.ts");
const { getCourse } = await import("../src/lib/courses.ts");
const release = process.argv.includes("--release");
const output = process.argv.slice(2).find(arg => arg !== "--release");
const sourceDefinitions = JSON.parse(await readFile(new URL("../integration/resources/sources.json", import.meta.url), "utf8"));
const excludedByLicense = new Set(Object.entries(sourceDefinitions)
  .filter(([, source]) => /-NC|-ND/.test(source.license))
  .map(([id]) => id));

assert.deepEqual(validateCurriculum(), []);
assert.ok(process.env.ALGOVERSE_RESOURCE_READ_URL, "Set the resource reader connection");
const db = new Client({ connectionString: process.env.ALGOVERSE_RESOURCE_READ_URL, connectionTimeoutMillis: 3000 });
await db.connect();
try {
  await db.query("BEGIN READ ONLY");
  const { rows: courses } = await db.query(`SELECT c.id, c.title, jsonb_agg(cs.source_id ORDER BY cs.position) AS materials
    FROM resources.courses c JOIN resources.course_sources cs ON c.id=cs.course_id
    GROUP BY c.id ORDER BY c.position`);
  assert.deepEqual(courses, learningCourses.map(({ id, title, materials }) => ({ id, title, materials })));
  const { rows: sources } = await db.query(`SELECT c.id, c.kind, c.revision, c.metadata->>'license' AS license,
    c.metadata->'credits' AS credits, c.metadata->>'nonCommercial'='true' AS restricted,
    count(ch.path)::int AS chapters, count(ch.path) FILTER (WHERE length(trim(ch.body))>0)::int AS readable,
    coalesce(sum(octet_length(ch.body)),0)::int AS bytes
    FROM resources.public_catalog c LEFT JOIN resources.public_chapters ch ON ch.source_id=c.id AND ch.revision=c.revision
    GROUP BY c.id,c.kind,c.revision,c.metadata ORDER BY c.id`);
  const { rows: published } = await db.query(`SELECT source_id AS source, path, sha256
    FROM resources.public_chapters WHERE length(trim(body))>0`);
  const { rows: identicalBodies } = await db.query(`SELECT jsonb_agg(jsonb_build_object('source',source_id,'path',path)
    ORDER BY source_id,path) AS locations FROM resources.public_chapters
    WHERE length(trim(body))>0 GROUP BY sha256 HAVING count(*)>1 ORDER BY sha256`);
  const bySource = new Map(sources.map(source => [source.id, source]));
  const byChapter = new Set(published.map(textbookKey));
  if (release) for (const { source } of published) {
    assert.ok(!excludedByLicense.has(source), `License-restricted text in release: ${source}`);
  }
  const omittedReadings = new Set();
  function checkReading(reading) {
    const key = textbookKey(reading);
    if (byChapter.has(key)) return;
    assert.ok(release && excludedByLicense.has(reading.source), `Unpublished reading: ${key}`);
    omittedReadings.add(key);
  }
  const materials = new Set(courses.flatMap(course => course.materials));
  const summaries = new Set();
  const titles = new Set();
  const topics = knowledgeEntries.map(entry => {
    const { domain, course, chapter, topic } = entry;
    const normalizedTitle = topic.title.normalize("NFKC").trim().toLowerCase();
    assert.ok(!titles.has(normalizedTitle), `Repeated title: ${topic.title}`);
    assert.ok(!summaries.has(topic.summary), `Repeated summary: ${topic.id}`);
    titles.add(normalizedTitle);
    summaries.add(topic.summary);
    const readings = readingsForTopic(topic.id);
    for (const reading of readings) {
      assert.ok(topicsForReading(reading).some(item => item.topic.id === topic.id));
      checkReading(reading);
    }
    return { id: topic.id, title: topic.title, domain: domain.id, section: course.id, chapter: chapter.id,
      route: courseTopicHref(entry), readings, publicReadings: readings.filter(item => byChapter.has(textbookKey(item)) && !bySource.get(item.source)?.restricted),
      experiments: [...new Set(topic.experiments.map(item => item.engineId))] };
  });
  const chapterLinks = curriculumChapters.flatMap(chapter => readingsForChapter(chapter.key).map(reading => ({ chapter: chapter.key, ...reading })));
  for (const link of chapterLinks) checkReading(link);
  const engines = registeredEngines.map(engine => {
    const module = getCourse(engine.domain);
    assert.ok(module?.experiments.some(item => item.href === engine.route), engine.id);
    const linked = experimentReviewTopics(engine.id);
    assert.ok(linked.length, `Missing topic: ${engine.id}`);
    const preset = engine.preset(73);
    const result = engine.execute(preset);
    assert.ok(result, `Preset failed: ${engine.id}`);
    const replay = engine.execute(preset);
    if (engine.id === "pathfinding") {
      const trace = ({ path, visited, pathLength }) => ({ path, visited, pathLength });
      assert.deepEqual(trace(replay.dijkstra), trace(result.dijkstra));
      assert.deepEqual(trace(replay.astar), trace(result.astar));
    } else {
      assert.deepEqual(replay, result, `Unstable preset: ${engine.id}`);
    }
    assert.equal(engine.execute(null), null, `Invalid input accepted: ${engine.id}`);
    if ("curriculum" in engine) {
      assert.ok(result.steps.length, `Missing trace: ${engine.id}`);
      assert.ok(Object.hasOwn(result.metrics, engine.curriculum.focusMetric), `Missing metric: ${engine.id}`);
    }
    return { id: engine.id, route: engine.route, domain: engine.domain, topics: linked.map(item => item.topic.id) };
  });
  const byId = new Map(topics.map(topic => [topic.id, topic]));
  const report = {
    summary: {
      courses: courses.length,
      originalSections: curriculumGroups.reduce((total, group) => total + group.courses.length, 0),
      syllabusChapters: curriculumChapters.length,
      chaptersWithReadings: new Set(chapterLinks.map(item => item.chapter)).size,
      sourceRecords: sources.length, metadataOnly: sources.filter(source => !source.readable).length,
      readableSources: sources.filter(source => source.readable && materials.has(source.id)).length,
      publicTextbooks: sources.filter(source => source.kind === "textbook" && source.readable && !source.restricted && materials.has(source.id)).length,
      restrictedSources: sources.filter(source => source.restricted && source.readable).length,
      omittedReadings: omittedReadings.size,
      originalUnits: published.length,
      exactTopicLinks: topics.reduce((total, topic) => total + topic.readings.length, 0),
      directlyLinkedTopics: topics.filter(topic => topic.readings.length).length,
      publiclyLinkedTopics: topics.filter(topic => topic.publicReadings.length).length,
      topicsWithoutReading: topics.filter(topic => !topic.readings.length).length,
      engines: engines.length,
      experimentTopicLinks: engines.reduce((total, engine) => total + engine.topics.length, 0),
      enginesWithPublicReading: engines.filter(engine => engine.topics.some(id => byId.get(id).publicReadings.length)).length,
      identicalResourceBodyGroups: identicalBodies.length,
    },
    courses: learningCourses.map(({ id, title, independent, sections, materials: sources }) => ({
      id, title, independent: !!independent, sectionCount: sections.length,
      topics: sections.reduce((total, section) => total + section.chapters.reduce((count, chapter) => count + chapter.lessons.length, 0), 0),
      materials: sources,
    })),
    sources, identicalBodies, chapterLinks, topics, engines, omittedReadings: [...omittedReadings].sort(),
  };
  console.log(JSON.stringify(report.summary, null, 2));
  if (output) await writeFile(output, JSON.stringify(report, null, 2) + "\n");
} finally {
  await db.end();
}
