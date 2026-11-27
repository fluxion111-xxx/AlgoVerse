import { currentIdentity } from '../lib/identity';
import { AuthButtons } from './AuthButtons';
export const dynamic = 'force-dynamic';

export default async function Home() {
  const identity = await currentIdentity();
  const chat = process.env.P2A_CHAT_URL ?? 'https://chat.p2a.localhost:3443';
  return <main>
    <nav><span>AlgoVerse</span><span>P2-A / 隔离验证</span></nav>
    <section>
      <p className="eyebrow">01 / 统一身份</p>
      <h1>{identity ? '身份接上了。' : '同一账号，两端通行。'}</h1>
      <p>这里只用合成数据。</p><p>现有阿洛保持原样。</p>
      {identity && <dl><dt>当前测试账号</dt><dd>{identity.user.email}</dd>
        <dt>身份编号</dt><dd data-testid="oidc-subject">{identity.principal.subject}</dd>
        <dt>身份来源</dt><dd>{identity.principal.issuer}</dd></dl>}
      <AuthButtons signedIn={Boolean(identity)} />
      {identity && <a className="chat-link" href={`${chat}/oauth/openid`}>进入隔离阿洛</a>}
    </section>
    <aside><span>单一身份源</span><span>两端独立会话</span><span>本轮不调用模型</span></aside>
  </main>;
}
