import type { Metadata } from "next";
import { Suspense } from "react";
import { ResourceLibrary } from "./ResourceLibrary";
import "katex/dist/katex.min.css";
import "../home-editorial.css";
import "./knowledge.css";

export const metadata: Metadata = { title: "知识中心｜AlgoVerse" };

export default function KnowledgeCenterPage() {
  return <div className="editorial-home knowledge-center">
    <a className="editorial-skip" href="#knowledge-content">跳到正文</a>
    <main id="knowledge-content">
      <Suspense fallback={<p className="knowledge-notice" role="status">正在载入知识中心…</p>}>
        <ResourceLibrary />
      </Suspense>
    </main>
  </div>;
}
