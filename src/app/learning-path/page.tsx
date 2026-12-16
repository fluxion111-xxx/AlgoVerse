import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { courseStudyHref } from "@/lib/courseRoutes";
import { curriculumChapters, resolveCurriculumScope } from "@/lib/curriculum";
import { getKnowledgeTopic } from "@/lib/knowledge";
import { courseForChapter, courseForTopic, courseTopicHref, getLearningCourse, linkedChapterHref } from "@/lib/learningCatalog";
import { learningRecordsHref } from "@/lib/learningRecords";
import { topicTouched } from "@/lib/learningPath";
import { getLearningProgress } from "@/lib/server/experimentRecords";
import { CourseStudy } from "./CourseStudy";
import { StudyChapter } from "./StudyChapter";
import { StudyTopicReader } from "./StudyTopicReader";
import { PageContentLoading } from "@/components/NavigationFeedback";
import "katex/dist/katex.min.css";
import "../home-editorial.css";
import "../story-editorial.css";
import "../knowledge/knowledge.css";
import "./study-editorial.css";

export const metadata: Metadata = { title: "课程学习｜AlgoVerse" };

type StudyParams = { [key in "module" | "course" | "chapter" | "q" | "topic" |
  "runId" | "program" | "unit" | "map" | "view" | "source"]?: string | string[] };

export default async function LearningPathPage({ searchParams }: { searchParams: Promise<StudyParams> }) {
  const params = await searchParams;
  const { program: programId, unit, topic, runId, view, source, chapter, module, course, q } = params;
  const program = getLearningCourse(programId);
  if ((programId !== undefined && !program) || Array.isArray(unit) || Array.isArray(topic) ||
    Array.isArray(runId) || Array.isArray(view) || Array.isArray(source) || Array.isArray(chapter)) notFound();
  if (program) {
    if (view !== undefined && view !== "materials") notFound();
    return <Suspense fallback={<div className="course-loading"><PageContentLoading /></div>}>
      <CourseStudy course={program} unit={unit} topic={topic} runId={runId}
        materialsView={view === "materials"} source={source} textbookChapter={chapter} />
    </Suspense>;
  }

  const entry = topic ? getKnowledgeTopic(topic) : undefined;
  if (topic && !entry) notFound();
  if (entry && courseForTopic(entry)) redirect(courseTopicHref(entry, runId));

  // Keep individual teaching materials reachable through their old deep links.
  const scope = resolveCurriculumScope({
    module: entry?.domain.id ?? (typeof module === "string" ? module : undefined),
    course: entry?.course.id ?? (typeof course === "string" ? course : undefined),
    chapter: entry?.chapter.id ?? chapter,
  });
  const chapters = scope.course ? curriculumChapters.filter(item => item.course === scope.course && item.group === scope.group) : [];
  const selected = scope.chapter ?? (chapter === undefined ? chapters.find(item => item.lessons.length > 0) ?? chapters[0] : undefined);
  if (selected) {
    const owner = courseForChapter(selected.key);
    if (owner) redirect(courseStudyHref(owner.id, selected.key));
    const progress = await getLearningProgress();
    const lesson = entry ?? selected.lessons[0];
    const index = chapters.indexOf(selected);
    const previous = chapters[index - 1];
    const next = chapters[index + 1];
    return <main className="editorial-home editorial-study">
      <div className="editorial-frame study-edition" id="knowledge-map">
        <Link className="catalog-direct" href="/knowledge">← 返回知识中心</Link>
        <StudyChapter chapter={selected} studied={selected.lessons.filter(({ topic }) => topicTouched(topic.id, progress)).length}
          previous={previous && { title: previous.title, href: linkedChapterHref(previous) }}
          next={next && { title: next.title, href: linkedChapterHref(next) }} />
        {selected.lessons.length > 1 && <nav aria-label="本章小节" className="study-prerequisites">
          {selected.lessons.map(item => <Link key={item.topic.id} className="catalog-direct" href={courseTopicHref(item)}
            aria-current={item === lesson ? "location" : undefined}>{item.topic.title}</Link>)}
        </nav>}
        {lesson && <StudyTopicReader entry={lesson} progress={progress} runId={runId} toTopic={courseTopicHref} inCourse />}
      </div>
    </main>;
  }
  if (typeof q === "string" && q.trim()) redirect("/knowledge?" + new URLSearchParams({ q: q.trim().slice(0, 160) }));
  if (params.map === "1" || module || course) redirect("/knowledge");
  redirect(learningRecordsHref);
}
