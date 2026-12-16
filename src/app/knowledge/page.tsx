import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { courseMaterialsHref, courseStudyHref } from "@/lib/courseRoutes";
import { catalogSubject, courseForSource, courseSubjects, getLearningCourse, learningCourses } from "@/lib/learningCatalog";
import { CourseGallery } from "./CourseGallery";
import { approvedPhotos } from "./coursePhotography";
import { ResourceLibrary } from "./ResourceLibrary";
import { PageContentLoading } from "@/components/NavigationFeedback";
import "katex/dist/katex.min.css";
import "../home-editorial.css";
import "./knowledge.css";
import "./course-gallery.css";
import "./learning-drawer.css";

export const metadata: Metadata = { title: "知识中心｜AlgoVerse" };

type Params = Partial<Record<"source" | "course" | "chapter" | "q" | "kind" | "subject" | "page" | "coverProof" | "panel", string | string[]>>;

const galleryCourses = learningCourses.map(course => ({
  id: course.id,
  title: course.title,
  subject: course.subject,
  description: course.description,
  chapters: course.sections.reduce((count, section) => count + section.chapters.length, 0),
  href: courseStudyHref(course.id),
  photo: approvedPhotos[course.id],
}));

export default async function KnowledgeCenterPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { source, course, chapter, q, kind, subject, page, coverProof, panel } = await searchParams;
  if (typeof source === "string" && !Array.isArray(chapter)) {
    const owner = courseForSource(source, typeof course === "string" ? course : undefined);
    if (owner) redirect(courseMaterialsHref(owner.id, source, chapter));
  }
  if (source === undefined && typeof course === "string" && getLearningCourse(course) && !q && !kind) {
    redirect(courseMaterialsHref(course));
  }
  if (!source) {
    // Existing review bookmarks may still request a particular starting card.
    const initialFocus = typeof coverProof === "string" && Object.hasOwn(approvedPhotos, coverProof)
      ? coverProof : undefined;
    const selection = typeof subject === "string" ? catalogSubject(subject) : null;
    const selectedCourse = typeof course === "string" && getLearningCourse(course) ? course :
      selection && selection.courses.length === 1 && !courseSubjects.some(item => item.id === subject) ? selection.courses[0] : "";
    return <>
      <a className="orbit-skip" href="#resource-results">跳到课程展厅</a>
      <main id="knowledge-content">
        <CourseGallery key={initialFocus ?? "published"} initialFocus={initialFocus} subjects={courseSubjects}
          courses={galleryCourses} initialLearningRecords={panel === "learning"}
          initialQuery={typeof q === "string" ? q.trim().slice(0, 160) : ""}
          initialSubject={selection?.id ?? ""} initialCourse={selectedCourse}
          initialKind={typeof kind === "string" ? kind : ""}
          initialPage={typeof page === "string" && /^[1-9]\d{0,6}$/.test(page) ? Number(page) : 1} />
      </main>
    </>;
  }
  return <div className="editorial-home knowledge-center">
    <a className="editorial-skip" href="#knowledge-content">跳到正文</a>
    <main id="knowledge-content" tabIndex={-1}>
      <Suspense fallback={<PageContentLoading />}>
        <ResourceLibrary />
      </Suspense>
    </main>
  </div>;
}
