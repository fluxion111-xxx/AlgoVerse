'use client';
import { createAuthClient } from 'better-auth/react';
import { useState } from 'react';
const client = createAuthClient();

export function AuthButtons({ signedIn }: { signedIn: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function act() {
    setBusy(true); setError('');
    try {
      const result = signedIn
        ? await client.signOut({ callbackURL: '/', disableRedirect: true })
        : await client.signIn.social({ provider: 'keycloak-p2a', callbackURL: '/' });
      if (result.error) { setError('登录服务暂未连上。'); setBusy(false); }
      else if (signedIn) {
        // Follow Better Auth's verified provider logout URL before returning here.
        window.location.assign(result.data?.url ?? '/');
      }
    } catch { setError('连接失败，请重试。'); setBusy(false); }
  }
  return <div className="auth-actions">
    <button disabled={busy} onClick={act}>{busy ? '正在跳转…' : signedIn ? '退出验证' : '统一登录'}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
