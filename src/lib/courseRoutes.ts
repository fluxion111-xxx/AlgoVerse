export function courseStudyHref(program: string, chapter?: string, topic?: string, runId?: string) {
  const params = new URLSearchParams({ program });
  if (chapter) params.set("unit", chapter);
  if (topic) params.set("topic", topic);
  if (runId) params.set("runId", runId);
  return `/knowledge/study?${params}#${topic ? "knowledge-topic" : chapter ? "study-chapter-title" : "knowledge-map"}`;
}

export function courseMaterialsHref(program: string, source?: string, chapter?: string) {
  const params = new URLSearchParams({ program, view: "materials" });
  if (source) params.set("source", source);
  if (source && chapter) params.set("chapter", chapter);
  return `/knowledge/study?${params}`;
}

export function textbookHref({ source, path }: { source: string; path?: string }, course?: string) {
  return course ? courseMaterialsHref(course, source, path)
    : `/knowledge?${new URLSearchParams({ source, ...(path && { chapter: path }) })}`;
}

export function topicLabHref(route: string, topic: string) {
  return `${route}?${new URLSearchParams({ topic })}#knowledge-lab`;
}
