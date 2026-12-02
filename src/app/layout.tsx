import type { Metadata } from "next";
import "./globals.css";
import "./collage.css";
import "./theme.css";
import { Header } from "@/components/Header";
import { labDirectory, directoryHref } from "@/lib/experimentCatalog";
import { learningCourses } from "@/lib/learningCatalog";
import { AuthEntryProvider } from "@/components/AuthEntryProvider";

const searchEntries = [
  ...labDirectory.map(({ title, route }) => ({ title, href: route, type: "实验" })),
  ...learningCourses.map(course => ({ title: course.title, href: directoryHref({program:course.id}), type: "课程实验" })),
];

export const metadata: Metadata = {
  title: "智算万象 AlgoVerse｜动手学算法",
  description: "AI 驱动的计算机科学虚拟仿真实验平台。动手实验，亲眼看见算法。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" data-scroll-behavior="smooth">
      <body><AuthEntryProvider><Header experiments={searchEntries} />{children}</AuthEntryProvider></body>
    </html>
  );
}
