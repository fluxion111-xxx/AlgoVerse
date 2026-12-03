// Checks published tasks and old bookmarks against the normal local npm service.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
registerHooks({
  resolve(id, ctx, next) {
    if (id.startsWith("@/")) return next(pathToFileURL(resolve("src", id.slice(2) + ".ts")).href, ctx);
    if (id.startsWith(".") && !/\.\w+$/.test(id)) return next(id + ".ts", ctx);
    return next(id, ctx);
  },
});
const { knowledgeEntries } = await import("../src/lib/knowledge.ts");
const { labDirectory, labHref, labsForTopic, findLabs, unitOf } = await import(
  "../src/lib/experimentCatalog.ts"
);
const { studioTasks } = await import("../src/lib/labTasks/index.ts");
const { englishTasks } = await import("../src/lib/experiments/taskNames.ts");
const { nativeCaseLibrary } = await import("../src/lib/experiments/nativeCaseLibrary.ts");
const { labSpaces } = await import("../src/lib/labSpaces.ts");
const { registeredEngines } = await import("../src/lib/experimentEngines.ts");
const { courseForTopic, courseTopicHref } = await import("../src/lib/learningCatalog.ts");
const base = "http://localhost:3000";
const ids = new Set(labDirectory.map((l) => l.id)),
  topics = new Set(),
  courses = new Set(),
  chapters = new Set();
assert.equal(ids.size, labDirectory.length);
for (const task of studioTasks) assert.ok(ids.has(task.id), task.id);
for (const entry of nativeCaseLibrary) {
  assert.ok(ids.has(entry.id), "Unlisted native case: " + entry.id);
  assert.ok(entry.englishDescription?.trim(), "Missing English introduction: " + entry.id);
  assert.equal(entry.stepsEn?.length, entry.steps.length, "Missing bilingual instructions: " + entry.id);
  for (const id of entry.topicIds) assert.ok(labsForTopic(id).some(lab => lab.id === entry.id), `${entry.id} → ${id}`);
}
let links = 0;
for (const lab of labDirectory) {
  assert.ok(labSpaces.some((s) => s.id === lab.space));
  assert.ok(englishTasks[lab.id], "Missing English title: " + lab.id);
  for (const query of [lab.title, englishTasks[lab.id]]) assert.ok(findLabs({q:query,space:lab.space}).some(item=>item.id===lab.id), "Unsearchable title: " + query);
  for (const entry of lab.topics) {
    assert.ok(labsForTopic(entry.topic.id).some((l) => l.id === lab.id));
    assert.ok(findLabs({ unit: unitOf(entry), space: lab.space }).some((l) => l.id === lab.id));
    assert.ok(courseTopicHref(entry).includes(entry.topic.id));
    topics.add(entry.topic.id);
    const course = courseForTopic(entry);
    if (course) courses.add(course.id);
    chapters.add(unitOf(entry));
    links++;
  }
}
console.log("知识点关联", {
  links,
  topics: topics.size,
  chapters: chapters.size,
  courses: courses.size,
  corpus: knowledgeEntries.length,
});
async function checkBatches(values, check) {
  for (let i = 0; i < values.length; i += 4) await Promise.all(values.slice(i, i + 4).map(check));
}
await checkBatches(registeredEngines, async (e) => {
  const url = new URL(e.route, base);
  url.searchParams.set("runId", "bookmark-regression");
  const r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(45000) });
  assert.ok([307, 308].includes(r.status), e.route + " " + r.status);
  const target = new URL(r.headers.get("location"), base);
  assert.equal(target.pathname, labHref(e.id));
  assert.equal(target.searchParams.get("runId"), "bookmark-regression", e.route);
  await r.body?.cancel();
});
await checkBatches(labDirectory, async (l) => {
  const r = await fetch(base + l.route, { signal: AbortSignal.timeout(45000) });
  assert.equal(r.status, 200, l.id);
  assert.ok(
    (await r.text()).includes(
      `data-lesson="${l.id}"`,
    ),
    l.id,
  );
});
console.log("普通 npm 服务通过", labDirectory.length, "个公开工作台、", registeredEngines.length, "个旧书签。");
