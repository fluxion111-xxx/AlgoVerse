import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { arloLegacyCookie, getArloIntegration, isArloAvailable } from "@/lib/arloIntegration";
import LegacyTutorPage from "./LegacyTutorPage";
import "./native-entry.css";

type Params = { runId?: string; from?: string; topic?: string; agentId?: string; new?: string };
export default async function NativeTutorPage({ searchParams }: { searchParams: Promise<Params> }) {
  const config = getArloIntegration();
  const jar = await cookies();
  const params = await searchParams;
  const old = new URLSearchParams();
  for (const key of ["topic", "runId", "agentId", "from"] as const) if (params[key]) old.set(key, params[key]);
  if (config.backend === "legacy" || jar.get(arloLegacyCookie)?.value === "1") {
    return <><aside className="arlo-legacy-notice">旧版阿洛 {config.backend === "librechat" && <a href={`/ai-tutor/native?${old}`}>进入新版阿洛</a>}</aside>
      <LegacyTutorPage searchParams={searchParams} /></>;
  }
  const available = await isArloAvailable(config.origin);
  const hasContext = Boolean(params.topic || params.runId || params.agentId);
  if (available && !hasContext && config.chatUrl) redirect(config.chatUrl);
  const context = new URLSearchParams();
  if (params.topic) context.set("topic", params.topic);
  if (params.runId) context.set("runId", params.runId);
  return <main className="arlo-entry">
    <nav aria-label="返回站内"><a href="/">智算万象</a><a href="/experiments">实验中心</a></nav>
    <section aria-labelledby="arlo-heading">
      <p className="arlo-kicker">ARLO / 计算机助教</p>
      <h1 id="arlo-heading">{available ? "阿洛，换了新底座。" : "阿洛还没连上。"}</h1>
      <p>{available ? "用原生账号登录。" : "请先启动本地服务。"}</p>
      {params.agentId && <p>旧会话留在旧版。</p>}
      {(params.topic || params.runId) && <div className="arlo-handoff">
        <h2>带上这份资料</h2><p>先下载，再上传给阿洛。</p><p>仅导出你选择的内容。</p>
        <a href={`/api/ai/arlo/context?${context}`}>下载上下文</a>
        {params.runId && <p>包含本次实验结果。</p>}
      </div>}
      <div className="arlo-actions">
        {available && config.chatUrl ? <a className="arlo-primary" href={config.chatUrl}>进入阿洛</a> : <a className="arlo-primary" href={`/ai-tutor/native?${old}`}>重新连接</a>}
        <a href={`/ai-tutor/legacy?${old}`}>回到旧版</a>
      </div>
      <p className="arlo-note">历史、附件由新底座保存。</p><p className="arlo-note">旧记录不会自动搬家。</p>
    </section>
    <aside><span>01 / 原生登录</span><span>02 / 上传资料</span><span>03 / 开始讨论</span></aside>
  </main>;
}
