import type { Metadata } from "next";
import "../../integration/arlo/shell/typography.css";
import "./globals.css";
import "./collage.css";
import "./theme.css";
import { Header } from "@/components/Header";
import { AuthEntryProvider } from "@/components/AuthEntryProvider";
import { NavigationFeedback } from "@/components/NavigationFeedback";

export const metadata: Metadata = {
  title: "智算万象 AlgoVerse｜动手学算法",
  description: "AI 驱动的计算机科学虚拟仿真实验平台。动手实验，亲眼看见算法。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const exploreAssetBase = process.env.NEXT_PUBLIC_EXPLORE_ASSET_BASE?.trim() || undefined;
  return (
    <html lang="zh-CN" data-scroll-behavior="smooth" data-explore-asset-base={exploreAssetBase}>
      <body><AuthEntryProvider><Header />{children}</AuthEntryProvider><NavigationFeedback /></body>
    </html>
  );
}
