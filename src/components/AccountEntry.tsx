"use client";

import { useAccountEntry } from "./AuthEntryProvider";
import { learningRecordsHref } from "@/lib/learningRecords";
import "./account-entry.css";

export function AccountEntry({ label = "登录 / 注册", highlightLogin = false, embedded = false, showLogout = false }: { label?: string; highlightLogin?: boolean; embedded?: boolean; showLogout?: boolean }) {
  const { user, open, logout, busy, error } = useAccountEntry();
  return <span className="account-entry">
    {user ? <><a target={embedded ? "_top" : undefined} className="account-entry-profile" href={learningRecordsHref} aria-label={user.name + "的个人中心"}><span aria-hidden="true">{Array.from(user.name)[0] || "我"}</span>个人中心</a>{showLogout && <button type="button" disabled={busy} onClick={logout}>{busy ? "正在退出…" : "退出登录"}</button>}</>
      : embedded ? <a className="account-entry-login" target="_top" href="/login?returnTo=%2Fai-tutor">{label}</a> : <button className={highlightLogin ? "account-entry-login" : undefined} type="button" aria-haspopup="dialog" onClick={() => open()}>{label}</button>}
    {user && error && <span role="alert">{error}</span>}
  </span>;
}
