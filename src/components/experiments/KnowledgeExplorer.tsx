import Link from "next/link";
import { curriculumRoute } from "@/lib/curriculum";
import type { KnowledgeEntry } from "@/lib/knowledge";
import { courseTopicHref } from "@/lib/learningCatalog";

export function KnowledgeOutline({ entry, runId }: { entry: KnowledgeEntry; runId?: string }) {
  const { domain, course, chapter, topic } = entry;
  return <nav className="course-topics knowledge-outline" id="knowledge-outline" tabIndex={-1} aria-label="知识目录">
    <h2>知识目录</h2>
    <Link className="catalog-direct" href={curriculumRoute({ module: domain.id })}>浏览领域讲义</Link>
    <details open>
      <summary>{course.title}</summary>
      {course.chapters.map((unit) => <details key={unit.id} open={unit.id === chapter.id}>
        <summary>{unit.title}</summary>
        <ul>{unit.topics.map((node) => <li key={node.id}>
          <Link href={courseTopicHref({ domain, course, chapter: unit, topic: node }, node.id === topic.id ? runId : undefined)}
            aria-current={node.id === topic.id ? "location" : undefined}>{node.title}</Link>
        </li>)}</ul>
      </details>)}
    </details>
  </nav>;
}
