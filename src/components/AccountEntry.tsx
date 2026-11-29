"use client";

import { useAccountEntry } from "./AuthEntryProvider";
import "./account-entry.css";

export function AccountEntry({ label = "登录 / 注册", highlightLogin = false }: { label?: string; highlightLogin?: boolean }) {
  const { user, open, logout, busy, error } = useAccountEntry();
  return <span className="account-entry">
    {user ? <><span className="account-entry-name">{user.name}</span><button type="button" disabled={busy} onClick={logout}>{busy ? "正在退出…" : "退出登录"}</button></>
      : <button className={highlightLogin ? "account-entry-login" : undefined} type="button" aria-haspopup="dialog" onClick={() => open()}>{label}</button>}
    {user && error && <span role="alert">{error}</span>}
  </span>;
}
