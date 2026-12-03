import { registeredEngines } from "./experimentEngines";
import { knowledgeEntries, getKnowledgeTopic, type KnowledgeEntry } from "./knowledge";
import { courseForTopic, catalogSubject } from "./learningCatalog";
import { getLabSpace } from "./labSpaces";
import { isLabPublished, nativeSpaces } from "./labQuality";
import { runtimeLabs } from "./runtimeTrial";
import { nativeCaseLibrary } from "./experiments/nativeCaseLibrary";
import { englishTasks } from "./experiments/taskNames";

export function labHref(id: string, topic?: string) {
  const space = runtimeLabs.find(lab => lab.id === id)?.space ?? nativeSpaces[id];
  const path = space && isLabPublished(id)
    ? "/experiments/room/" + encodeURIComponent(space) + "/" + encodeURIComponent(id)
    : "/experiments/lab/" + encodeURIComponent(id);
  return path + (topic ? "?" + new URLSearchParams({ topic }) : "");
}
export const unitOf = ({ domain, course, chapter }: KnowledgeEntry) => [domain.id, course.id, chapter.id].join("/");
const topicsByEngine = new Map<string, KnowledgeEntry[]>();
for (const entry of knowledgeEntries) {
  for (const id of new Set(entry.topic.experiments.map(link => link.engineId))) {
    const topics = topicsByEngine.get(id) ?? [];
    topics.push(entry);
    topicsByEngine.set(id, topics);
  }
}
export type LabListing = { id: string; title: string; description: string; englishDescription?: string; topics: KnowledgeEntry[]; route: string; runtime?: string; space:string };
export const labDirectory: LabListing[] = [
  ...[...runtimeLabs.filter(lab => !nativeCaseLibrary.some(item => item.id === lab.id)), ...nativeCaseLibrary].map(lab => ({ ...lab, route: labHref(lab.id), topics: lab.topicIds.map(id => {
    const entry = getKnowledgeTopic(id);
    if (!entry) throw new Error("Unknown lab topic " + id);
    return entry;
  }) })),
  ...registeredEngines.filter(engine => !nativeCaseLibrary.some(item => item.id === engine.id)).map(engine => ({
    id: engine.id, ...engine.creator, space: nativeSpaces[engine.id], route: labHref(engine.id), topics: topicsByEngine.get(engine.id) ?? [],
    ...(engine.id === "network-transmission" && {
      title: "局域网接线与连通性",
      description: "把电脑接入交换机，配置同网段 IPv4 地址，再发送 ICMP 请求验证连通性。",
    }),
  })),
].filter(lab => lab.topics.length && isLabPublished(lab.id));
const labsByTopic = new Map<string, LabListing[]>();
for (const lab of labDirectory) for (const { topic } of lab.topics) {
  const list = labsByTopic.get(topic.id) ?? [];
  list.push(lab);
  labsByTopic.set(topic.id, list);
}
export const labsForTopic = (id: string) => labsByTopic.get(id) ?? [];
export type DirectoryFilter = { q?: string; space?:string; program?: string; unit?: string; subject?: string; page?: string };
export function directoryHref(filter: DirectoryFilter = {}) {
  const p = new URLSearchParams();
  for (const [key, value] of Object.entries(filter)) if (value) p.set(key, value);
  return "/experiments" + (p.size ? "?" + p : "");
}
const normalize = (s: string) => s.normalize("NFKC").toLowerCase();
export function findLabs({ q, space, program, unit, subject }: DirectoryFilter) {
  const words = normalize(q?.trim().slice(0, 160) ?? "").split(/\s+/).filter(Boolean);
  const allowed = subject ? catalogSubject(subject)?.courses : undefined;
  return labDirectory.flatMap(lab => {
    if (space && lab.space!==space) return [];
    const topics = lab.topics.filter(entry => {
      const owner = courseForTopic(entry)?.id;
      return (!program || program === (owner ?? "outline")) && (!allowed || (owner && allowed.includes(owner))) && (!unit || unitOf(entry) === unit);
    });
    if (!topics.length) return [];
    const searchable = normalize([lab.id, lab.title, englishTasks[lab.id], lab.description, lab.englishDescription, lab.runtime, getLabSpace(lab.space)?.name, ...topics.flatMap(e =>
      [e.topic.id, e.topic.title, e.chapter.title, e.course.title, courseForTopic(e)?.title])].join(" "));
    return words.every(word => searchable.includes(word)) ? [{ ...lab, topics }] : [];
  });
}
