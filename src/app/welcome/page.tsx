import type { Metadata } from "next";
import Link from "next/link";
import "./welcome.css";

export const metadata: Metadata = { title: "欢迎来到智算万象" };

// Preview only until the isolated identity acceptance passes. No fake login,
// account creation or automatic first-visit interception is introduced here.
export default function WelcomePage() {
  return <main className="welcome-entry">
    <nav><Link href="/">智算万象</Link><Link href="/">返回主站</Link></nav>
    <section aria-labelledby="welcome-title">
      <p className="welcome-eyebrow">AlgoVerse / 从这里开始</p>
      <h1 id="welcome-title">动手之前，选个入口。</h1>
      <p>先逛逛，也可以。</p>
      <div className="welcome-account-actions" aria-describedby="welcome-auth-status">
        <button type="button" disabled>登录</button><button type="button" disabled>注册</button>
      </div>
      <p id="welcome-auth-status" role="status">统一登录暂未开放。</p>
      <Link className="welcome-guest" href="/">游客体验</Link>
      <p className="welcome-note">游客记录跟随浏览器。</p>
    </section>
    <aside><span>学一个概念</span><span>跑一次实验</span><span>把问题问清楚</span></aside>
  </main>;
}
