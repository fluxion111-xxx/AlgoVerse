import type { Metadata } from "next";
import { ExploreStage } from "@/components/home/preview/ExploreStage";
import { TraversalDrawing } from "@/components/home/preview/TraversalDrawing";
import "./v41.css";

export const metadata: Metadata = {
  title: "探索首页 · 视觉预览｜智算万象",
  robots: { index: false, follow: false },
};
export default function PreviewPage() {
  return (
    <>
      <link rel="license" href="/explore-v41/sources.txt" />
      <ExploreStage diagram={<TraversalDrawing />} />
    </>
  );
}
