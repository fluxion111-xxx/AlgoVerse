"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { LocalIcon as Icon } from "@/components/LocalIcon";
import { useAccountEntry } from "./AuthEntryProvider";
import "./account-entry.css";

const sections = [
  { id: "security", label: "账号与安全", icon: "shield" },
  { id: "general", label: "个人设置", icon: "sliders-horizontal" },
] as const;
type Section = (typeof sections)[number];
type SettingsAttempt = { id: number; section: Section; path: string };

export function AccountEntry({ label = "登录 / 注册", highlightLogin = false, embedded = false }: {
  label?: string; highlightLogin?: boolean; embedded?: boolean;
}) {
  const { user, nativeOrigin, arloOrigin, cloudAuth, open, logout, busy, error } = useAccountEntry();
  const [syncedUser, setSyncedUser] = useState<{ id: string; name: string; email?: string; avatar?: string } | null>(null);
  const syncReceived = useRef(false);
  const displayUser = user ?? (embedded ? syncedUser : null);
  const path = usePathname();
  const [expanded, setExpanded] = useState(false);
  const [attempt, setAttempt] = useState<SettingsAttempt | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<Section | null>(null);
  const active = useRef<SettingsAttempt | null>(null);
  const sequence = useRef(0);
  const links = useId();
  const root = useRef<HTMLSpanElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const settings = useRef<HTMLIFrameElement>(null);
  const parentOrigin = useRef("");
  const sitePage = !embedded && attempt?.path === path && nativeOrigin;
  const loading = !!attempt && !ready;
  const showError = !!failed && !expanded;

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
      try {
        const origin = new URL(document.referrer).origin;
        if (/^http:\/\/localhost:\d+$/.test(origin) || (arloOrigin && origin === arloOrigin)) {
          parentOrigin.current = origin;
        }
      } catch {
        // Ignore invalid referrer.
      }
    }
    if (!parentOrigin.current && arloOrigin && arloOrigin.startsWith("https://")) {
      parentOrigin.current = arloOrigin;
    }
    if (parentOrigin.current) {
      parent.postMessage({ type: "av-account-layout", expanded, settingsError: showError }, parentOrigin.current);
      if (!syncReceived.current) {
        parent.postMessage({ type: "av-account-sync-request" }, parentOrigin.current);
      }
    }
  }, [embedded, expanded, showError, arloOrigin]);
  useEffect(() => {
    if (!embedded || parent === window) return;
    const timers: number[] = [];
    if (arloOrigin) {
      const target = parentOrigin.current || arloOrigin;
      for (const delay of [250, 900, 2000]) {
        timers.push(window.setTimeout(() => {
          if (!syncReceived.current) {
            parent.postMessage({ type: "av-account-sync-request" }, target);
          }
        }, delay));
      }
    }
    function receiveSync(event: MessageEvent) {
      if (event.source !== parent) return;
      const expected = parentOrigin.current || arloOrigin;
      if (!expected || event.origin !== expected) return;
      if (event.data?.type !== "av-account-sync") return;
      if (!parentOrigin.current) parentOrigin.current = event.origin;
      syncReceived.current = true;
      for (const t of timers) window.clearTimeout(t);
      const incoming = event.data.user;
      if (incoming && typeof incoming === "object" && typeof incoming.id === "string" && typeof incoming.name === "string") {
        setSyncedUser({
          id: incoming.id,
          name: incoming.name,
          email: typeof incoming.email === "string" ? incoming.email : undefined,
          avatar: typeof incoming.avatar === "string" ? incoming.avatar : undefined,
        });
      } else {
        setSyncedUser(null);
      }
    }
    window.addEventListener("message", receiveSync);
    return () => {
      for (const t of timers) window.clearTimeout(t);
      window.removeEventListener("message", receiveSync);
    };
  }, [embedded, arloOrigin]);
  useLayoutEffect(() => {
    if (!attempt) return;
    if (attempt.path !== path || (!nativeOrigin && !embedded) || (embedded && !parentOrigin.current)) {
      active.current = null;
      setAttempt(null);
      setReady(false);
      return;
    }
    function finish(failed: boolean) {
      if (active.current !== attempt) return;
      active.current = null;
      if (failed) setFailed(attempt!.section);
      setReady(false);
      setAttempt(null);
    }
    const timer = window.setTimeout(() => finish(true), 15000);
    function receive(event: MessageEvent) {
      if (active.current !== attempt) return;
      if (embedded) {
        if (event.origin === parentOrigin.current && event.source === parent &&
            event.data?.type === "av-account-settings-result" && event.data.requestId === attempt!.id) {
          finish(event.data.ok !== true);
        }
      } else if (event.origin === nativeOrigin && event.source === settings.current?.contentWindow) {
        if (event.data?.type === "av-account-ready") { clearTimeout(timer); setReady(true); }
        if (event.data?.type === "av-account-failed") finish(true);
        if (event.data?.type === "av-account-close") finish(false);
      }
    }
    window.addEventListener("message", receive);
    if (embedded) parent.postMessage({type:"av-account-settings", section:attempt.section.id, requestId:attempt.id}, parentOrigin.current);
    return () => { clearTimeout(timer); window.removeEventListener("message", receive); };
  }, [attempt, embedded, nativeOrigin, path]);
  useLayoutEffect(() => {
    if (!sitePage || !ready) return;
    const surface = host.current;
    if (!surface) return;
    surface.showPopover();
    surface.focus({ preventScroll: true });
    const background = Array.from(document.body.children).filter((element): element is HTMLElement =>
      element instanceof HTMLElement && element !== surface && !element.inert);
    for (const element of background) element.inert = true;
    return () => {
      for (const element of background) element.inert = false;
      surface.hidePopover();
      opener.current?.focus({ preventScroll: true });
    };
  }, [sitePage, ready]);

  function show(item: Section) {
    if (!embedded && !nativeOrigin && cloudAuth) {
      setExpanded(false);
      window.location.assign(`/ai-tutor?settings=${encodeURIComponent(item.id)}`);
      return;
    }
    if (active.current) return;
    const next = { id: ++sequence.current, section: item, path };
    active.current = next;
    setExpanded(false);
    setReady(false);
    setFailed(null);
    setAttempt(next);
  }
  function handleLogout() {
    if (embedded && !user && syncedUser && parent !== window && parentOrigin.current) {
      setExpanded(false);
      parent.postMessage({ type: "av-account-logout-request" }, parentOrigin.current);
      return;
    }
    void logout();
  }
  function avatar() {
    const originForAvatar = nativeOrigin ?? (embedded ? parentOrigin.current || null : null);
    return <span className="account-entry-avatar" aria-hidden="true">
      {displayUser?.avatar && originForAvatar ? <img src={originForAvatar + displayUser.avatar} alt=""
        onError={event => {event.currentTarget.hidden = true}} /> : null}
      {Array.from(displayUser?.name || "我")[0]}
    </span>;
  }

  return (
    <span className="account-entry" ref={root}>
      {displayUser || embedded ? <button ref={opener} type="button" className={displayUser ? "account-entry-profile" : "account-entry-login"}
        aria-expanded={expanded} aria-controls={links} aria-label={displayUser ? "个人中心" : undefined}
        aria-busy={loading || undefined} aria-disabled={loading || undefined}
        onClick={() => { if (!active.current) setExpanded(value => !value); }}>
        {displayUser ? <>{avatar()}<b className="account-entry-label">
          <i data-loading={loading}>个人中心</i>
          {loading && <b className="account-entry-dots" aria-hidden="true"><i /><i /><i /></b>}
        </b></> : label}
      </button> : <button className={highlightLogin ? "account-entry-login" : undefined}
        type="button" aria-haspopup="dialog" onClick={() => open()}>{label}</button>}
      {(displayUser || embedded) && <div id={links} className="account-entry-dropdown" hidden={!expanded}>
        {displayUser ? <>
          <div className="account-entry-info">{avatar()}<div><strong>{displayUser.name}</strong>{displayUser.email && <small>{displayUser.email}</small>}</div></div>
          {(nativeOrigin || cloudAuth || (embedded && parentOrigin.current)) && sections.map(item => <button type="button" key={item.id} onClick={() => show(item)}>
            <Icon icon={"lucide:" + item.icon} width={16} aria-hidden="true" />{item.label}
          </button>)}
          <button type="button" className="account-entry-logout" onClick={handleLogout} disabled={busy}>
            <Icon icon="lucide:log-out" width={16} aria-hidden="true" />{busy ? "正在退出…" : "退出登录"}
          </button>
          {error && <span role="alert">{error}</span>}
        </> : <>
          <a href="/login?returnTo=%2Fai-tutor" target="_top">登录</a>
          <a href="/register?returnTo=%2Fai-tutor" target="_top">注册账号</a>
        </>}
      </div>}
      {loading && <span className="sr-only" role="status">正在加载账号管理</span>}
      {failed && showError && <div className="account-entry-settings-error">
        <span role="alert">设置加载失败</span>
        <button type="button" onClick={() => show(failed)}>重试</button>
      </div>}
      {sitePage && attempt && createPortal(
        <div ref={host} className="account-settings-host" popover={ready ? "manual" : undefined} tabIndex={-1} data-ready={ready}
          onKeyDown={event => {
            if (event.key === "Escape") { active.current = null; setAttempt(null); setReady(false); }
          }}>
          <iframe ref={settings} title="账号管理" className="account-settings-frame" data-ready={ready}
            src={nativeOrigin + "/c/new?av_settings=" + attempt.section.id} allow="publickey-credentials-get; publickey-credentials-create" />
        </div>, document.body)}
    </span>
  );
}
