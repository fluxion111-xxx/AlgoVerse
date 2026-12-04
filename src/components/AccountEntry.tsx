"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@iconify/react";
import { useAccountEntry } from "./AuthEntryProvider";
import "./account-entry.css";

const sections = [
  { id: "security", label: "账号与安全", icon: "shield" },
  { id: "general", label: "个人设置", icon: "sliders-horizontal" },
] as const;
type Section = (typeof sections)[number];

export function AccountEntry({ label = "登录 / 注册", highlightLogin = false, embedded = false }: {
  label?: string; highlightLogin?: boolean; embedded?: boolean;
}) {
  const { user, nativeOrigin, open, logout, busy, error } = useAccountEntry();
  const [expanded, setExpanded] = useState(false);
  const [section, setSection] = useState<Section | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const links = useId();
  const root = useRef<HTMLSpanElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const settings = useRef<HTMLIFrameElement>(null);
  const parentOrigin = useRef("");
  const sitePage = !embedded && section && nativeOrigin;

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setExpanded(false);
    }
    function closeFromParent(event: MessageEvent) {
      if (event.source === parent && event.origin === parentOrigin.current && event.data?.type === "av-account-dismiss") setExpanded(false);
    }
    function escape(event: KeyboardEvent) {
      if (expanded && event.key === "Escape") {
        event.preventDefault();
        setExpanded(false);
        opener.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", escape);
    window.addEventListener("message", closeFromParent);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("message", closeFromParent);
    };
  }, [expanded]);
  useEffect(() => {
    if (!embedded || parent === window) return;
    if (!parentOrigin.current && document.referrer) {
      const origin = new URL(document.referrer).origin;
      if (/^http:\/\/localhost:\d+$/.test(origin)) parentOrigin.current = origin;
    }
    if (parentOrigin.current) parent.postMessage({type:"av-account-layout", expanded}, parentOrigin.current);
  }, [embedded, expanded]);
  useLayoutEffect(() => {
    if (!sitePage) return;
    const surface = host.current;
    if (!surface) return;
    const timer = window.setTimeout(() => setFailed(true), 15000);
    function receive(event: MessageEvent) {
      if (event.origin !== nativeOrigin || event.source !== settings.current?.contentWindow) return;
      if (event.data?.type === "av-account-ready") { clearTimeout(timer); setReady(true); setFailed(false); }
      if (event.data?.type === "av-account-close") setSection(null);
    }
    window.addEventListener("message", receive);
    surface.showPopover();
    surface.focus({ preventScroll: true });
    const background = Array.from(document.body.children).filter((element): element is HTMLElement =>
      element instanceof HTMLElement && element !== surface && !element.inert);
    for (const element of background) element.inert = true;
    return () => {
      clearTimeout(timer);
      window.removeEventListener("message", receive);
      for (const element of background) element.inert = false;
      surface.hidePopover();
      opener.current?.focus({ preventScroll: true });
    };
  }, [sitePage, nativeOrigin]);

  function show(item: Section) {
    setExpanded(false);
    if (embedded && parentOrigin.current) {
      parent.postMessage({type:"av-account-settings", section:item.id}, parentOrigin.current);
      return;
    }
    setReady(false);
    setFailed(false);
    setSection(item);
  }
  function avatar() {
    return <span className="account-entry-avatar" aria-hidden="true">
      {user?.avatar && nativeOrigin ? <img src={nativeOrigin + user.avatar} alt=""
        onError={event => {event.currentTarget.hidden = true}} /> : null}
      {Array.from(user?.name || "我")[0]}
    </span>;
  }

  return (
    <span className="account-entry" ref={root}>
      {user || embedded ? <button ref={opener} type="button" className={user ? "account-entry-profile" : "account-entry-login"}
        aria-expanded={expanded} aria-controls={links} onClick={() => setExpanded(value => !value)}>
        {user ? <>{avatar()}个人中心</> : label}
      </button> : <button className={highlightLogin ? "account-entry-login" : undefined}
        type="button" aria-haspopup="dialog" onClick={() => open()}>{label}</button>}
      {(user || embedded) && <div id={links} className="account-entry-dropdown" hidden={!expanded}>
        {user ? <>
          <div className="account-entry-info">{avatar()}<div><strong>{user.name}</strong>{user.email && <small>{user.email}</small>}</div></div>
          {nativeOrigin && sections.map(item => <button type="button" key={item.id} onClick={() => show(item)}>
            <Icon icon={"lucide:" + item.icon} width={16} aria-hidden="true" />{item.label}
          </button>)}
          <button type="button" className="account-entry-logout" onClick={logout} disabled={busy}>
            <Icon icon="lucide:log-out" width={16} aria-hidden="true" />{busy ? "正在退出…" : "退出登录"}
          </button>
          {error && <span role="alert">{error}</span>}
        </> : <>
          <a href="/login?returnTo=%2Fai-tutor" target="_top">登录</a>
          <a href="/register?returnTo=%2Fai-tutor" target="_top">注册账号</a>
        </>}
      </div>}
      {sitePage && createPortal(
        <div ref={host} className="account-settings-host" popover="manual" tabIndex={-1} data-ready={ready}
          onKeyDown={event => { if (event.key === "Escape") setSection(null); }}>
          {!ready && <div className="account-settings-status">
            <p role="status">{failed ? "设置加载失败。请关闭后重试。" : "正在打开账号管理…"}</p>
            <button type="button" onClick={() => setSection(null)}>关闭</button>
          </div>}
          <iframe ref={settings} title="账号管理" className="account-settings-frame" data-ready={ready}
            src={nativeOrigin + "/c/new?av_settings=" + section.id} allow="publickey-credentials-get; publickey-credentials-create" />
        </div>, document.body)}
    </span>
  );
}
