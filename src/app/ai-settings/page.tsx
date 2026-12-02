import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buildRoute, creatorRoute, diagnosisRoute } from "@/lib/navigation";
import { learningRecordsHref } from "@/lib/learningRecords";
import { platformAIConfigured } from "@/lib/server/aiProvider";
import { AISettingsForm } from "./AISettingsForm";
import "../home-editorial.css";
import "../story-editorial.css";
import "./settings.css";

export const metadata: Metadata = { title: "AI 服务设置｜AlgoVerse" };

export default async function AISettingsPage({ searchParams }: { searchParams: Promise<{ returnTo?: string | string[] }> }) {
  const { returnTo } = await searchParams;
  const workflow = typeof returnTo === "string" ? returnTo.split("?")[0] : "";
  const experimentReturn = [buildRoute, creatorRoute, diagnosisRoute].includes(workflow);
  if (workflow === "/knowledge" || workflow === "/knowledge/study") redirect(learningRecordsHref);
  const returnLink = typeof returnTo === "string" && (experimentReturn || workflow === "/ai-tutor") ? returnTo : null;
  const returnLabel = experimentReturn ? "返回实验流程" : "返回 AI 助教";
  return (
    <div className="editorial-home ai-settings">
      <a className="editorial-skip" href="#ai-settings-main">跳到设置</a>
      <main id="ai-settings-main" className="ai-settings-frame" tabIndex={-1}>
        <Link className="ai-settings-back" href={returnLink ?? "/ai-tutor"}>← {returnLabel}</Link>
        <AISettingsForm configured={platformAIConfigured()} />
      </main>
    </div>
  );
}
