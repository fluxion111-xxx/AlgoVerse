import type { Metadata } from "next";
import { ExploreStage } from "@/components/home/preview/ExploreStage";
import "./explore-preview/v41.css";
import "./explore-preview/engineering.css";
import "./explore-preview/optical.css";

export const metadata: Metadata = { title: "智算万象 · 探索首页" };

export default function Home() {
  return <><link rel="license" href="/explore-v41/sources.txt" /><ExploreStage /></>;
}
