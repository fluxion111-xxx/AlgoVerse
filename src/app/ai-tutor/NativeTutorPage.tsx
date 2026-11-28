import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { arloChatLink, getArloIntegration, isArloAvailable } from "@/lib/arloIntegration";
import LegacyTutorPage from "./LegacyTutorPage";
import { identityEnabled } from "@/lib/auth/config";
import { currentIdentity } from "@/lib/auth/server";
import "../home-editorial.css";
import "./native-entry.css";

type Params = { runId?: string; from?: string; topic?: string; agentId?: string; new?: string };
export default async function NativeTutorPage({ searchParams }: { searchParams: Promise<Params> }) {
  const config = getArloIntegration();
  const params = await searchParams;
  if (identityEnabled() && !await currentIdentity()) redirect("/login?returnTo=%2Fai-tutor");
  // Only an operator's server-side rollback can select the retained implementation.
  // Old browser preference cookies and old conversation IDs cannot select it.
  if (config.backend === "legacy") return <LegacyTutorPage searchParams={searchParams} />;
  const available = await isArloAvailable(config.origin);
  if (available && config.chatUrl) redirect(arloChatLink(config.chatUrl, params));
  return <div className="editorial-home arlo-offline">
    <Header action={{ href: "/", label: "返回首页" }} />
    <main><p>AI 助教</p><h1>连接暂时中断。</h1>
      <p>请稍后再试。</p><a href="/ai-tutor">重新连接</a></main>
  </div>;
}
