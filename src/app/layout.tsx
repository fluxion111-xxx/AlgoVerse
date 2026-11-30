import type { Metadata } from "next";
import "./globals.css";
import "./collage.css";
import "./theme.css";
import { Header } from "@/components/Header";
import { registeredEngines } from "@/lib/experimentEngines";
import { courses, courseRoute } from "@/lib/courses";
import { AuthEntryProvider } from "@/components/AuthEntryProvider";

const searchEntries = [
  ...registeredEngines.map(({ creator, route }) => ({ title: creator.title, href: route, type: "实验" })),
  ...courses.map(course => ({ title: course.title, href: courseRoute(course), type: "模块" })),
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
