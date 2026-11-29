import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { arloChatLink, arloIdentityLink, getArloIntegration, isArloAvailable } from "@/lib/arloIntegration";
import LegacyTutorPage from "./LegacyTutorPage";
import { identityEnabled } from "@/lib/auth/config";
import { currentIdentity } from "@/lib/auth/server";
import { currentLocalUser, localIdentityEnabled } from "@/lib/auth/local";
import { AccountEntry } from "@/components/AccountEntry";
import "../home-editorial.css";
import "./native-entry.css";

type Params = { runId?: string; from?: string; topic?: string; agentId?: string; new?: string };
export default async function NativeTutorPage({ searchParams }: { searchParams: Promise<Params> }) {
  const config = getArloIntegration();
  const params = await searchParams;
  if (localIdentityEnabled()) {
    if (config.backend === "librechat" && config.chatUrl && await currentLocalUser()) {
      redirect(arloChatLink(config.chatUrl, params));
    }
    return <div className="editorial-home arlo-offline">
      <Header action={{ href: "/learning-path", label: "去学习" }} />
      <main><p>AI 助教</p><h1>和阿洛聊聊</h1>
        <p>登录后，阿洛会保存聊天。</p>
        <AccountEntry label="登录后聊天" />
      </main>
    </div>;
  }
  if (identityEnabled() && !await currentIdentity()) redirect("/login?returnTo=%2Fai-tutor");
  // Only an operator's server-side rollback can select the retained implementation.
  // Old browser preference cookies and old conversation IDs cannot select it.
  if (config.backend === "legacy") return <LegacyTutorPage searchParams={searchParams} />;
  const available = await isArloAvailable(config.origin);
  if (available && config.chatUrl) {
    const target = arloChatLink(config.chatUrl, params);
    redirect(identityEnabled() && process.env.ALGOVERSE_ARLO_OIDC_HANDOFF === "true" ? arloIdentityLink(target) : target);
  }
  return <div className="editorial-home arlo-offline">
    <Header action={{ href: "/", label: "返回首页" }} />
    <main><p>AI 助教</p><h1>连接暂时中断。</h1>
      <p>请稍后再试。</p><a href="/ai-tutor">重新连接</a></main>
  </div>;
}
