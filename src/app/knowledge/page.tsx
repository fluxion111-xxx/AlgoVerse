import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { courseMaterialsHref } from "@/lib/courseRoutes";
import { courseForSource, getLearningCourse } from "@/lib/learningCatalog";
import { ResourceLibrary } from "./ResourceLibrary";
import "katex/dist/katex.min.css";
import "../home-editorial.css";
import "./knowledge.css";

export const metadata: Metadata = { title: "知识中心｜AlgoVerse" };

type Params = Partial<Record<"source" | "course" | "chapter" | "q" | "kind", string | string[]>>;

export default async function KnowledgeCenterPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { source, course, chapter, q, kind } = await searchParams;
  if (typeof source === "string" && !Array.isArray(chapter)) {
    const owner = courseForSource(source, typeof course === "string" ? course : undefined);
    if (owner) redirect(courseMaterialsHref(owner.id, source, chapter));
  }
  if (source === undefined && typeof course === "string" && getLearningCourse(course) && !q && !kind) {
    redirect(courseMaterialsHref(course));
  }
  return <div className="editorial-home knowledge-center">
    <a className="editorial-skip" href="#knowledge-content">跳到正文</a>
    <main id="knowledge-content" tabIndex={-1}>
      <Suspense fallback={<p className="knowledge-notice" role="status">正在载入知识中心…</p>}>
        <ResourceLibrary />
      </Suspense>
    </main>
  </div>;
}
