import { registeredEngines } from "./experimentEngines";
import { knowledgeEntries, type KnowledgeEntry } from "./knowledge";
import { courseForTopic, courseSubjects } from "./learningCatalog";

const topicsByEngine = new Map<string, KnowledgeEntry[]>();
for (const entry of knowledgeEntries) {
  for (const id of new Set(entry.topic.experiments.map(({ engineId }) => engineId))) {
    const topics = topicsByEngine.get(id) ?? [];
    topics.push(entry);
    topicsByEngine.set(id, topics);
  }
}

const normalize = (text: string) => text.normalize("NFKC").toLowerCase();
const entries = registeredEngines.map(engine => {
  const topics = topicsByEngine.get(engine.id) ?? [];
  const programs = [...new Set(topics.flatMap(topic => {
    const course = courseForTopic(topic);
    return course ? [course] : [];
  }))];
  const tags = courseSubjects.filter(subject => programs.some(program => program.subject === subject.id));
  const search = normalize([engine.id, engine.creator.title, engine.creator.description, ...topics.map(({ topic }) => topic.title),
    ...programs.map(({ title }) => title), ...tags.map(({ title }) => title)].join(" "));
  return { id: engine.id, title: engine.creator.title, route: engine.route, tags, topic: topics[0], search };
});

export function experimentCatalogHref({ query = "", subject = "", page = 1 }: {
  query?: string; subject?: string; page?: number;
} = {}) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (subject) params.set("subject", subject);
  if (page > 1) params.set("page", String(page));
  return "/experiments/catalog" + (params.size ? "?" + params : "");
}

export function searchExperimentCatalog(query: string, subject: string, requestedPage: number) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const results = entries.filter(entry => words.every(word => entry.search.includes(word)));
  const tags = courseSubjects.flatMap(tag => {
    const count = results.filter(entry => entry.tags.some(({ id }) => id === tag.id)).length;
    return count || !words.length || tag.id === subject ? [{ ...tag, count }] : [];
  });
  const group = tags.some(({ id }) => id === subject) ? subject : "";
  const matches = group ? results.filter(entry => entry.tags.some(({ id }) => id === group)) : results;
  const pageSize = 12;
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const page = Math.max(1, Math.min(requestedPage, pages));
  return { entries: matches.slice((page - 1) * pageSize, page * pageSize), tags, group, total: matches.length, page, pages };
}
