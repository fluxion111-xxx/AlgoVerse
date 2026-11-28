"use client";

import { useAccountEntry } from "./AuthEntryProvider";
import "./account-entry.css";

export function AccountEntry() {
  const { user, open, logout, busy, error } = useAccountEntry();
  return <span className="account-entry">
    {user ? <><span className="account-entry-name">{user.name}</span><button type="button" disabled={busy} onClick={logout}>{busy ? "正在退出…" : "退出登录"}</button></>
      : <button type="button" aria-haspopup="dialog" onClick={() => open()}>登录 / 注册</button>}
    {user && error && <span role="alert">{error}</span>}
  </span>;
}
