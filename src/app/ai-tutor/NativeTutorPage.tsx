import { redirect } from "next/navigation";
import { arloChatLink, arloIdentityLink, getArloIntegration, isArloAvailable } from "@/lib/arloIntegration";
import { identityEnabled } from "@/lib/auth/config";
import { currentIdentity } from "@/lib/auth/server";
import { currentLocalUser, localArloRequest, localIdentityEnabled, localSiteOrigin } from "@/lib/auth/local";
import { getKnowledgeTopic } from "@/lib/knowledge";
import { buildComparisonRows } from "@/lib/experiments/reportBuilder";
import { visibleSnapshotFields } from "@/lib/experiments/snapshotTypes";
import { getExperimentSnapshot } from "@/lib/server/experimentRecords";
import { resourceDetails, resourcePool } from "@/lib/server/resourceCatalog";
import { AccountEntry } from "@/components/AccountEntry";
import "../home-editorial.css";
import "./native-entry.css";

type Params = {
  runId?: string;
  from?: string;
  topic?: string;
  agentId?: string;
  new?: string;
  source?: string;
  chapter?: string;
  snapshotId?: string;
  compareWith?: string;
  settings?: string;
};

async function buildEntryPrompt(params: Params): Promise<string | undefined> {
  if (params.snapshotId) {
    const [primary, second] = await Promise.all([
      getExperimentSnapshot(params.snapshotId).catch(() => null),
      params.compareWith ? getExperimentSnapshot(params.compareWith).catch(() => null) : Promise.resolve(null),
    ]);
    if (primary && second) {
      const changed = buildComparisonRows(primary, second)
        .filter((r) => r.changed)
        .slice(0, 6)
        .map((r) => `${r.key}: ${r.left.slice(0, 80)} → ${r.right.slice(0, 80)}`)
        .join("；");
      return `请结合我刚刚完成的双轮实验对比快照进行分析（快照1：${primary.title} [${primary.id}]；快照2：${second.title} [${second.id}]）。主要差异：${changed || "请调用 algoverse_compare_snapshots 读取完整指标"}。请解释原因并告诉我下一步可以如何改参验证？`;
    }
    if (primary) {
      const topFields = visibleSnapshotFields(primary.fields)
        .slice(0, 5)
        .map(([k, v]) => `${k}=${v.slice(0, 80)}`)
        .join("；");
      return `请结合我的实验快照「${primary.title}」（ID: ${primary.id}，模块: ${primary.space}）帮我分析当前实测现象：${topFields || primary.summary || "请读取该快照数据"}。`;
    }
  }
  if (params.source) {
    try {
      const db = resourcePool();
      if (db) {
        const detail = await resourceDetails(db, params.source, params.chapter ?? "", true);
        if (detail) {
          const snippet = (detail.chapter.chinese_reading ?? detail.chapter.chinese_body ?? detail.chapter.teaching_reading ?? detail.chapter.body ?? "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 220);
          return `我正在阅读教材《${detail.metadata.title}》的章节「${detail.chapter.title}」（${detail.chapter.path}）。节选：${snippet}。请帮我梳理这一章的核心要点，并推荐一个可以动手验证的实验。`;
        }
      }
    } catch {
      // Fallback to basic source/chapter prompt below.
    }
    return `我正在阅读教材（source=${params.source}${params.chapter ? `, chapter=${params.chapter}` : ""}），请结合智算万象教材库帮我讲解这一章的核心概念。`;
  }
  if (params.topic) {
    const entry = getKnowledgeTopic(params.topic);
    if (entry) {
      return `我正在学习「${entry.course.title} · ${entry.topic.title}」（${entry.topic.summary}），请帮我用短例子讲清楚核心直觉，并给出可验证的实验建议。`;
    }
  }
  return undefined;
}

export default async function NativeTutorPage({ searchParams }: { searchParams: Promise<Params> }) {
  const config = getArloIntegration();
  const params = await searchParams;
  const local = localIdentityEnabled();
  const [localUser, available] = await Promise.all([
    local && config.chatUrl ? currentLocalUser() : Promise.resolve(null),
    config.chatUrl ? isArloAvailable(config.origin) : Promise.resolve(false),
  ]);
  if (local && config.chatUrl && !localUser) {
    return <div className="editorial-home arlo-offline">
      <main><p>AI 助教</p><h1>和阿洛聊聊</h1>
        <p>登录后，阿洛会保存聊天。</p>
        <AccountEntry label="登录后聊天" />
      </main>
    </div>;
  }
  if (!local && identityEnabled() && !await currentIdentity()) {
    const context = new URLSearchParams();
    for (const key of ["topic", "runId", "snapshotId", "compareWith", "source", "chapter"] as const) {
      if (typeof params[key] === "string") context.set(key, params[key]);
    }
    const returnTo = "/ai-tutor" + (context.size ? "?" + context : "");
    redirect("/login?" + new URLSearchParams({ returnTo }));
  }
  if (available && config.chatUrl) {
    const prompt = await buildEntryPrompt(params);
    const settingsSection = params.settings && ["profile", "security", "general"].includes(params.settings)
      ? params.settings : undefined;
    let target = arloChatLink(config.chatUrl, { ...params, prompt });
    if (settingsSection) {
      const targetWithSettings = new URL(target);
      targetWithSettings.searchParams.set("av_settings", settingsSection);
      target = targetWithSettings.href;
    }
    if (local && localUser && target.startsWith("https://")) {
      const targetUrl = new URL(target);
      if (targetUrl.origin !== localSiteOrigin) {
        try {
          const handoff = await localArloRequest({ action: "issue-handoff" });
          if (handoff.ok) {
            const { code } = (await handoff.json()) as { code?: unknown };
            if (typeof code === "string" && /^[a-f0-9]{64}$/.test(code)) {
              const nextPath = targetUrl.pathname + targetUrl.search + targetUrl.hash;
              const ssoUrl = new URL("/api/auth/sso-handoff", targetUrl.origin);
              ssoUrl.searchParams.set("code", code);
              ssoUrl.searchParams.set("next", nextPath);
              redirect(ssoUrl.href);
            }
          }
        } catch (error) {
          if (error && typeof error === "object" && "digest" in error) throw error;
          // Fall back to direct Arlo link if handoff could not be issued.
        }
      }
    }
    redirect(!local && identityEnabled() && process.env.ALGOVERSE_ARLO_OIDC_HANDOFF === "true" ? arloIdentityLink(target) : target);
  }
  return <div className="editorial-home arlo-offline">
    <main><p>AI 助教</p><h1>连接暂时中断。</h1>
      <p>请稍后再试。</p><a href="/ai-tutor">重新连接</a></main>
  </div>;
}
