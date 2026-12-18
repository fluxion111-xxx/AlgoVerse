import { redirect } from "next/navigation";
import { arloChatLink, arloIdentityLink, getArloIntegration, isArloAvailable } from "@/lib/arloIntegration";
import { identityEnabled } from "@/lib/auth/config";
import { currentIdentity } from "@/lib/auth/server";
import { currentLocalUser, localIdentityEnabled } from "@/lib/auth/local";
import { AccountEntry } from "@/components/AccountEntry";
import "../home-editorial.css";
import "./native-entry.css";

type Params = { runId?: string; from?: string; topic?: string; agentId?: string; new?: string; source?: string; chapter?: string; snapshotId?: string };
export default async function NativeTutorPage({ searchParams }: { searchParams: Promise<Params> }) {
  const config = getArloIntegration();
  const params = await searchParams;
  const local = localIdentityEnabled();
  if (local && config.chatUrl && !await currentLocalUser()) {
    return <div className="editorial-home arlo-offline">
      <main><p>AI 助教</p><h1>和阿洛聊聊</h1>
        <p>登录后，阿洛会保存聊天。</p>
        <AccountEntry label="登录后聊天" />
      </main>
    </div>;
  }
  if (!local && identityEnabled() && !await currentIdentity()) {
    const context = new URLSearchParams();
    for (const key of ["topic", "runId"] as const) if (typeof params[key] === "string") context.set(key, params[key]);
    const returnTo = "/ai-tutor" + (context.size ? "?" + context : "");
    redirect("/login?" + new URLSearchParams({ returnTo }));
  }
  const available = await isArloAvailable(config.origin);
  if (available && config.chatUrl) {
    const target = arloChatLink(config.chatUrl, params);
    redirect(!local && identityEnabled() && process.env.ALGOVERSE_ARLO_OIDC_HANDOFF === "true" ? arloIdentityLink(target) : target);
  }
  return <div className="editorial-home arlo-offline">
    <main><p>AI 助教</p><h1>连接暂时中断。</h1>
      <p>请稍后再试。</p><a href="/ai-tutor">重新连接</a></main>
  </div>;
}
