import Link from "next/link";
import { readingForUnit } from "@/lib/courseReadings";
import type { EngineId } from "@/lib/experimentEngines";
import { experimentReviewTopics, knowledgeTopicRoute } from "@/lib/knowledge";

export function LabReading({ engineId, topicId }: { engineId: EngineId; topicId?: string }) {
  const topics = experimentReviewTopics(engineId, topicId);
  const entry = topics[0];
  if (!entry) return null;
  const reading = readingForUnit(entry.domain.id, entry.course.id, entry.chapter.id);
  return <nav className="av-reading" aria-label="实验学习资料">
    <Link href={knowledgeTopicRoute(entry)}>知识点 · {entry.topic.title}</Link>
    {reading && <Link href={reading.href}>{reading.label}</Link>}
  </nav>;
}
