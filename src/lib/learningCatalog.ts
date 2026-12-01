import courseCatalog from "../../integration/resources/courses.json" with { type: "json" };
import { textbookTopics } from "@/content/curriculum/textbookTopics";
import { courseReadings } from "./courseReadings";
import { courseStudyHref } from "./courseRoutes";
import { curriculumChapters } from "./curriculum";
import { getKnowledgeTopic, knowledgeTopicRoute, type KnowledgeEntry } from "./knowledge";

type Reading = { source: string; path: string };
type Chapter = (typeof curriculumChapters)[number];
const chaptersByKey = new Map(curriculumChapters.map(chapter => [chapter.key, chapter]));
const selectedChapterOwners = new Map(courseCatalog.courses.flatMap(course =>
  (course.selectedChapters ?? []).map(key => [key, course.id] as const)));

export const learningCourses = courseCatalog.courses.map(course => {
  const selected = (course.selectedChapters ?? []).map(key => {
    const chapter = chaptersByKey.get(key);
    if (!chapter) throw new Error(`Unknown chapter: ${course.id}/${key}`);
    return chapter;
  });
  const sections = course.syllabus.map(key => {
    const chapters = curriculumChapters.filter(chapter => chapter.key.startsWith(key + "/") && !selectedChapterOwners.has(chapter.key));
    if (!chapters.length) throw new Error(`Unknown syllabus: ${course.id}/${key}`);
    return { key, title: chapters[0].course.title, chapters };
  });
  if (selected.length) sections.push({ key: course.id, title: "课程章节", chapters: selected });
  return { ...course, sections };
});

export const courseSubjects = [
  { id: "programming", title: "程序设计" },
  { id: "algorithms", title: "数据结构与算法" },
  { id: "operating-systems", title: "操作系统与组成原理" },
  { id: "networks", title: "计算机网络" },
  { id: "databases", title: "数据库原理" },
  { id: "compilers", title: "编译原理" },
  { id: "artificial-intelligence", title: "人工智能与机器学习" },
  { id: "software-engineering", title: "软件工程" },
  { id: "web-development", title: "Web 开发" },
  { id: "linux-systems", title: "Linux 系统" },
  { id: "computer-security", title: "计算机安全" },
  { id: "distributed-systems", title: "分布式系统" },
  { id: "computer-graphics", title: "计算机图形学" },
  { id: "cloud-computing", title: "云计算与虚拟化" },
] as const;

const previousSubjects: Record<string, string> = {
  linux: "linux-systems", "data-structures": "algorithms", sql: "databases", virtualization: "cloud-computing",
  python: "python-programming", java: "java-programming", rust: "operating-systems", containers: "cloud-computing",
  "computer-architecture": "computer-organization",
};

export function catalogSubject(id: string) {
  const canonical = Object.hasOwn(previousSubjects, id) ? previousSubjects[id] : id;
  if (courseSubjects.some(subject => subject.id === canonical)) {
    return { id: canonical, courses: learningCourses.filter(course => course.subject === canonical).map(course => course.id) };
  }
  const course = getLearningCourse(canonical);
  return course ? { id: course.subject, courses: [course.id] } : null;
}

const programsBySection = new Map<string, typeof learningCourses[number]>();
const programsByChapter = new Map<string, typeof learningCourses[number]>();
for (const course of learningCourses) {
  for (const { key, chapters } of course.sections) {
    if (programsBySection.has(key)) throw new Error(`Repeated course section: ${key}`);
    programsBySection.set(key, course);
    for (const chapter of chapters) {
      if (programsByChapter.has(chapter.key)) throw new Error(`Repeated chapter: ${chapter.key}`);
      programsByChapter.set(chapter.key, course);
    }
  }
}

export function getLearningCourse(id: unknown) {
  return learningCourses.find(course => course.id === id);
}

export function courseForSource(source: string, preferred?: string) {
  const aliases: Record<string, string> = courseCatalog.aliases;
  const canonical = Object.hasOwn(aliases, source) ? aliases[source] : source;
  const preferredCourse = getLearningCourse(preferred);
  return preferredCourse?.materials.includes(canonical) ? preferredCourse
    : learningCourses.find(course => course.materials.includes(canonical));
}

export function courseForSection(domain: string, course: string) {
  return programsBySection.get(`${domain}/${course}`);
}

export function courseForChapter(key: string) {
  return programsByChapter.get(key);
}

export function courseForTopic({ domain, course, chapter }: KnowledgeEntry) {
  return courseForChapter(`${domain.id}/${course.id}/${chapter.id}`);
}

export function courseTopicHref(entry: KnowledgeEntry, runId?: string) {
  const { domain, course, chapter, topic } = entry;
  const program = courseForTopic(entry);
  return program ? courseStudyHref(program.id, `${domain.id}/${course.id}/${chapter.id}`, topic.id, runId)
    : knowledgeTopicRoute(entry, runId);
}

export function linkedChapterHref(chapter: Chapter) {
  const program = courseForChapter(chapter.key);
  return program ? courseStudyHref(program.id, chapter.key)
    : `/knowledge/study?${new URLSearchParams({ module: chapter.group.id, course: chapter.course.id, chapter: chapter.id })}#study-chapter-title`;
}

export const textbookKey = ({ source, path }: Reading) => `${source}:${path}`;
const knownSources = new Set(learningCourses.flatMap(course => course.materials));
const byTopic = new Map<string, Reading[]>();
const byTextbook = new Map<string, KnowledgeEntry[]>();
const readingsByChapter = new Map<string, Reading[]>();
const chaptersByTextbook = new Map<string, Chapter[]>();

function append<K, V>(index: Map<K, V[]>, key: K, value: V) {
  const values = index.get(key) ?? [];
  values.push(value);
  index.set(key, values);
}

function linkChapter(chapter: Chapter, reading: Reading) {
  const key = textbookKey(reading);
  if (readingsByChapter.get(chapter.key)?.some(item => textbookKey(item) === key)) return;
  append(readingsByChapter, chapter.key, reading);
  append(chaptersByTextbook, key, chapter);
}

for (const { unit, source, path } of courseReadings) {
  const chapter = chaptersByKey.get(unit);
  if (!chapter || !knownSources.has(source)) throw new Error(`Invalid chapter reading: ${unit}/${source}`);
  linkChapter(chapter, { source, path });
}

for (const [source, path, ids] of textbookTopics) {
  if (!knownSources.has(source)) throw new Error(`Unknown textbook: ${source}`);
  const reading = { source, path };
  const key = textbookKey(reading);
  for (const id of ids.split(" ")) {
    const entry = getKnowledgeTopic(id);
    if (!entry || byTopic.get(id)?.some(item => textbookKey(item) === key)) {
      throw new Error(`Invalid textbook topic: ${key}/${id}`);
    }
    append(byTopic, id, reading);
    append(byTextbook, key, entry);
    const chapter = chaptersByKey.get(`${entry.domain.id}/${entry.course.id}/${entry.chapter.id}`);
    if (chapter) linkChapter(chapter, reading);
  }
}

export const readingsForTopic = (id: string): readonly Reading[] => byTopic.get(id) ?? [];
export const topicsForReading = (reading: Reading): readonly KnowledgeEntry[] => byTextbook.get(textbookKey(reading)) ?? [];
export const readingsForChapter = (key: string): readonly Reading[] => readingsByChapter.get(key) ?? [];
export const chaptersForReading = (reading: Reading): readonly Chapter[] => chaptersByTextbook.get(textbookKey(reading)) ?? [];
