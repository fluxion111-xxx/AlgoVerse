"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createAuthClient } from "better-auth/react";
import { LocalIcon as Icon } from "@/components/LocalIcon";
import { safeReturnPath } from "@/lib/auth/return-path";
import "./auth-modal.css";
import { SameOriginAuthFrame } from "./SameOriginAuthFrame";

type Intent = "login" | "register";
type User = { id: string; name: string; email?: string; avatar?: string };
type AccountContext = { user: User | null; nativeOrigin: string | null; arloOrigin: string | null; cloudAuth: boolean; open: (intent?: Intent) => void; logout: () => Promise<void>; busy: boolean; error: string };
const Account = createContext<AccountContext | null>(null);
const client = createAuthClient();
const preferenceKey = "algoverse.auth.entry-dismissed.v1";
const positionKey = "algoverse.auth.return-position.v1";

function isNativeOrigin(value: unknown): value is string {
  return location.hostname === "localhost" && typeof value === "string" &&
    /^http:\/\/localhost:[1-9]\d{0,4}$/.test(value) && Number(value.split(":").pop()) <= 65535;
}

function localPreference() {
  try { return localStorage.getItem(preferenceKey) === "yes"; } catch { return false; }
}
function pagePath() {
  return safeReturnPath(location.pathname + location.search + location.hash);
}
function storePosition(path: string) {
  try { sessionStorage.setItem(positionKey, JSON.stringify({ path, y: window.scrollY, at: Date.now() })); } catch { /* Storage is optional. */ }
}
function restorePosition() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(positionKey) ?? "null");
    sessionStorage.removeItem(positionKey);
    if (saved && saved.path === pagePath() && Date.now() - saved.at < 30 * 60_000 &&
        Number.isFinite(saved.y) && saved.y >= 0) {
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top: saved.y, behavior: "instant" })));
    }
  } catch { /* Neither position nor preference grants an identity. */ }
}

function finishNativeLogin(target: string | null) {
  const here = pagePath();
  if (target && target !== here) {
    window.location.replace(target);
    return;
  }
  storePosition(here);
  window.location.reload();
}

export function useAccountEntry() {
  const context = useContext(Account);
  if (!context) throw new Error("Account entry requires its provider");
  return context;
}

export function AuthEntryProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [embeddedLogin, setEmbeddedLogin] = useState(false);
  const [nativeOrigin, setNativeOrigin] = useState<string | null>(null);
  const [arloOrigin, setArloOrigin] = useState<string | null>(null);
  const [cloudAuth, setCloudAuth] = useState(false);
  const [isOpen, setOpen] = useState(false);
  const [intent, setIntent] = useState<Intent>("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dismissed = useRef(false);
  const returnTo = useRef<string | null>(null);
  const previousUser = useRef<string | null | undefined>(undefined);
  const attempt = useRef(0);
  const lastIdentitySync = useRef(0);
  const inflightIdentity = useRef(false);

  const rememberPreference = useCallback(async () => {
    dismissed.current = true;
    try { localStorage.setItem(preferenceKey, "yes"); } catch { /* The server also remembers this preference. */ }
    try {
      await fetch("/api/identity/guest", { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, body: "returnTo=%2F" });
    } catch { /* Dismissing the entry must never trap the visitor. */ }
  }, []);

  useEffect(() => {
    let active = true;
    let request: AbortController | undefined;
    const refresh = async (force = false) => {
      const url = new URL(location.href);
      const requestedIntent = url.searchParams.get("auth");
      const hasAuthParam = requestedIntent === "login" || requestedIntent === "register" || requestedIntent === "guest";
      const now = Date.now();
      if (!force && !hasAuthParam && lastIdentitySync.current > 0 && now - lastIdentitySync.current < 15_000) {
        return;
      }
      if (inflightIdentity.current && !force && !hasAuthParam) return;
      request?.abort();
      const controller = new AbortController();
      request = controller;
      inflightIdentity.current = true;
      try {
        const response = await fetch("/api/identity", { cache: "no-store", signal: controller.signal });
        if (![200, 401].includes(response.status)) throw new Error("Identity unavailable");
        const data = await response.json();
        if (!active || controller.signal.aborted) return;
        lastIdentitySync.current = Date.now();
        const nextUser: User | null = data.user ?? null;
        const changed = previousUser.current !== undefined && previousUser.current !== (nextUser?.id ?? null);
        previousUser.current = nextUser?.id ?? null;
        if (changed && nextUser && isNativeOrigin(data.nativeOrigin)) {
          // The native form changed the session outside the Next router.
          finishNativeLogin(returnTo.current);
          return;
        }
        setUser(nextUser); setEnabled(data.enabled === true); setEmbeddedLogin(data.embeddedLogin === true);
        const isLocalNative = isNativeOrigin(data.nativeOrigin);
        setNativeOrigin(isLocalNative ? data.nativeOrigin : null);
        setArloOrigin(typeof data.nativeOrigin === "string" && /^https?:\/\/[^/\s]+$/.test(data.nativeOrigin) ? data.nativeOrigin : null);
        setCloudAuth(!isLocalNative && typeof data.nativeOrigin === "string" && data.nativeOrigin.startsWith("https://"));
        if (changed) router.refresh();
        const requested = requestedIntent === "login" || requestedIntent === "register";
        const guestReturn = requestedIntent === "guest";
        if (guestReturn) {
          setOpen(false); void rememberPreference();
          url.searchParams.delete("auth");
          history.replaceState(history.state, "", url.pathname + url.search + url.hash);
        }
        if (requested) {
          returnTo.current = safeReturnPath(url.searchParams.get("returnTo"), "/");
          setIntent(requestedIntent);
          setError(url.searchParams.has("authError") ? "登录未完成，请重试。" : "");
          for (const key of ["auth", "authError", "returnTo"]) url.searchParams.delete(key);
          history.replaceState(history.state, "", url.pathname + url.search + url.hash);
        }
        if (nextUser) {
          setOpen(false); setBusy(false); dismissed.current = true;
          const target = returnTo.current; returnTo.current = null;
          if (data.nativeOrigin && target && target !== pagePath()) router.replace(target);
          else restorePosition();
        } else if (requested || (!guestReturn && pathname === "/" && data.enabled && !data.entryDismissed && !dismissed.current && !localPreference())) {
          setOpen(true);
        }
      } catch {
        if (!active || controller.signal.aborted) return;
        if (lastIdentitySync.current === 0) setUser(null);
        // A transient outage must not display a stale account or force a popup.
      } finally {
        inflightIdentity.current = false;
      }
    };
    const visible = () => { if (document.visibilityState === "visible") void refresh(false); };
    const restored = () => { setBusy(false); void refresh(true); };
    const onFocus = () => { void refresh(false); };
    void refresh(false);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", restored);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false; request?.abort();
      window.removeEventListener("focus", onFocus); window.removeEventListener("pageshow", restored);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [pathname, router, rememberPreference]);

  const open = (mode: Intent = "login") => {
    returnTo.current = null;
    setIntent(mode); setError(""); setOpen(true);
  };
  const dismiss = useCallback(() => {
    attempt.current++; setBusy(false);
    setOpen(false); returnTo.current = null; setError("");
    void rememberPreference();
  }, [rememberPreference]);
  async function start() {
    const currentAttempt = ++attempt.current;
    setBusy(true); setError("");
    const callbackURL = returnTo.current ?? pagePath();
    storePosition(pagePath());
    // This is only an entry preference. Native OIDC still establishes identity.
    void rememberPreference();
    try {
      const failure = new URL(pagePath(), location.origin);
      failure.searchParams.set("auth", intent); failure.searchParams.set("authError", "1");
      failure.searchParams.set("returnTo", callbackURL);
      const result = await client.signIn.social({
        provider: "keycloak-p2a", callbackURL, errorCallbackURL: failure.pathname + failure.search + failure.hash, disableRedirect: true,
        ...(intent === "register" ? { additionalParams: { prompt: "create" }, requestSignUp: true } : {}),
      });
      if (attempt.current !== currentAttempt) return;
      if (result.error || !result.data?.url) throw new Error("Sign in failed");
      window.location.assign(result.data.url);
    } catch { if (attempt.current === currentAttempt) { setError("登录服务暂未连上。"); setBusy(false); } }
  }
  async function logout() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/identity/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error("Sign out failed");
      setUser(null); setOpen(false); void rememberPreference();
      if (pathname === "/navigation/account" && parent !== window && nativeOrigin &&
          document.referrer && new URL(document.referrer).origin === nativeOrigin) {
        parent.postMessage({ type: "av-account-logout" }, nativeOrigin);
      } else window.location.assign(result.url);
    } catch { setError("退出未完成，请重试。"); setBusy(false); }
  }
  const embeddedComplete = useCallback(async () => {
    // A frame message only notifies; the native server session grants identity.
    const response = await fetch("/api/identity", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok || !data.user?.id) throw new Error("Native session not established");
    if (isNativeOrigin(data.nativeOrigin)) {
      finishNativeLogin(returnTo.current);
      return;
    }
    setUser(data.user); previousUser.current = data.user.id;
    setOpen(false); setBusy(false); dismissed.current = true;
    const target = returnTo.current; returnTo.current = null;
    if (target && target !== pagePath()) router.replace(target);
    else { restorePosition(); router.refresh(); }
  }, [router]);
  useEffect(() => {
    if (!isOpen || !nativeOrigin) return;
    let pending = false;
    const check = async () => {
      // The native hint only prompts a check. The server verifies the session.
      if (pending || !document.cookie.split("; ").some(cookie => cookie.startsWith("session_hint="))) return;
      pending = true;
      try { await embeddedComplete(); } catch { /* Native sign-in may still be in progress. */ }
      finally { pending = false; }
    };
    const timer = window.setInterval(check, 800);
    return () => window.clearInterval(timer);
  }, [isOpen, nativeOrigin, embeddedComplete]);
  async function submitCredentials(payload: { name: string; email: string; password: string }) {
    const currentAttempt = ++attempt.current;
    setBusy(true); setError("");
    storePosition(pagePath());
    try {
      const response = await fetch("/api/identity/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ intent, ...payload }),
      });
      const result = await response.json().catch(() => ({})) as { success?: boolean; error?: string };
      if (attempt.current !== currentAttempt) return;
      if (!response.ok || !result.success) {
        setError(result.error || "登录服务暂未连上。");
        setBusy(false);
        return;
      }
      await embeddedComplete();
    } catch {
      if (attempt.current === currentAttempt) {
        setError("登录服务暂未连上。");
        setBusy(false);
      }
    }
  }
  return <Account.Provider value={{ user, nativeOrigin, arloOrigin, cloudAuth, open, logout, busy, error }}>
    {children}
    <AuthModal open={isOpen} intent={intent} setIntent={mode => { setIntent(mode); setError(""); }}
      enabled={enabled} busy={busy} error={error} dismiss={dismiss} start={start}
      cloudAuth={cloudAuth} submitCredentials={submitCredentials}
      embeddedLogin={embeddedLogin} embeddedComplete={embeddedComplete} nativeOrigin={nativeOrigin} />
  </Account.Provider>;
}

function AuthModal({ open, intent, setIntent, enabled, busy, error, dismiss, start, cloudAuth, submitCredentials, embeddedLogin, embeddedComplete, nativeOrigin }: {
  open: boolean; intent: Intent; setIntent: (mode: Intent) => void; enabled: boolean;
  busy: boolean; error: string; dismiss: () => void; start: () => Promise<void>;
  cloudAuth: boolean; submitCredentials: (payload: { name: string; email: string; password: string }) => Promise<void>;
  embeddedLogin: boolean; embeddedComplete: () => Promise<void>;
  nativeOrigin: string | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [visible, setVisible] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open) {
      setVisible(true);
      element.dataset.phase = "enter";
      if (!element.open) element.showModal();
      if (!embeddedLogin) element.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
      const overflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
      return () => { document.documentElement.style.overflow = overflow; };
    }
    if (element.open) {
      element.dataset.phase = "leave";
      const delay = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 160;
      const timer = window.setTimeout(() => { element.close(); setVisible(false); }, delay);
      return () => clearTimeout(timer);
    }
  }, [open, embeddedLogin]);
  return <dialog ref={dialog} className={nativeOrigin ? "auth-modal auth-modal-native" : "auth-modal"}
    aria-labelledby={embeddedLogin || nativeOrigin ? undefined : "auth-title"} aria-describedby={embeddedLogin || nativeOrigin ? undefined : "auth-description"}
    aria-label={embeddedLogin || nativeOrigin ? "智算万象登录与注册" : undefined}
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
    }}>
    {nativeOrigin ? (open || visible) && <NativeAuthContent key={intent} origin={nativeOrigin} intent={intent} dismiss={dismiss} />
      : embeddedLogin && (open || visible) ? <SameOriginAuthFrame intent={intent} dismiss={dismiss} complete={embeddedComplete} /> : <div className="auth-card">
      <button className="auth-close" type="button" aria-label="关闭登录窗口" onClick={dismiss}><Icon icon="lucide:x" width={20} aria-hidden="true" /></button>
      <div className="auth-brand" lang="en">ALGOVERSE</div>
      <div id="auth-panel">
        <h2 id="auth-title" tabIndex={-1}>欢迎来到智算万象</h2>
        <p id="auth-description">开启你的计算机科学探索之旅</p>
        {cloudAuth ? (
          <form className="auth-form" onSubmit={event => {
            event.preventDefault();
            if (!busy && enabled) void submitCredentials({ name, email, password });
          }}>
            {intent === "register" && (
              <label className="auth-field">
                <span>昵称</span>
                <input type="text" name="name" autoComplete="name" required maxLength={80}
                  placeholder="请输入昵称" value={name} onChange={event => setName(event.target.value)} disabled={busy} />
              </label>
            )}
            <label className="auth-field">
              <span>邮箱</span>
              <input type="email" name="email" autoComplete="email" required maxLength={160}
                placeholder="name@example.com" value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
            </label>
            <label className="auth-field">
              <span>密码</span>
              <input type="password" name="password" autoComplete={intent === "register" ? "new-password" : "current-password"}
                required minLength={8} maxLength={128} placeholder={intent === "register" ? "至少 8 位密码" : "请输入密码"}
                value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
            </label>
            <button className="auth-primary" type="submit" disabled={busy || !enabled}>
              {busy ? (intent === "login" ? "正在登录…" : "正在注册…") : intent === "login" ? "登录" : "注册账号"}
            </button>
          </form>
        ) : (
          <button className="auth-primary" type="button" disabled={busy || !enabled} onClick={start}>
            {busy ? "正在跳转…" : intent === "login" ? "登录" : "注册账号"}
          </button>
        )}
        {!enabled && <p className="auth-handoff">请先启动本地认证。</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}
      </div>
      <p className="auth-switch">{intent === "login" ? "还没有账号？" : "已有账号？"}<button type="button" disabled={busy} onClick={() => setIntent(intent === "login" ? "register" : "login")}>{intent === "login" ? "立即注册" : "返回登录"}</button></p>
      <div className="auth-guest-row">
        <button className="auth-guest" type="button" onClick={dismiss}>暂不登录，游客体验 <Icon icon="lucide:arrow-right" width={16} aria-hidden="true" /></button>
      </div>
    </div>}
  </dialog>;
}

function NativeAuthContent({ origin, intent, dismiss }: { origin: string; intent: Intent; dismiss: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(0);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const timeout = window.setTimeout(() => setFailed(true), 12000);
    const receive = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "algoverse-native-auth-dismiss") { dismiss(); return; }
      if (event.data?.type !== "algoverse-native-auth-size" ||
          !Number.isFinite(event.data.height) || event.data.height <= 0) return;
      window.clearTimeout(timeout);
      setFailed(false);
      setHeight(Math.min(4096, Math.ceil(event.data.height)));
    };
    window.addEventListener("message", receive);
    return () => { window.clearTimeout(timeout); window.removeEventListener("message", receive); };
  }, [origin, dismiss, retry]);

  return <div className="auth-native-content">
    <div className="auth-native-header">
      <span className="auth-brand" lang="en">AlgoVerse</span>
      <button className="auth-close" type="button" aria-label="关闭登录窗口" onClick={dismiss}>
        <Icon icon="lucide:x" width={20} aria-hidden="true" />
      </button>
    </div>
    <div className="auth-native-panel">
      {!height && <div className="auth-native-status">
        {failed ? <>
          <p role="alert">登录页没加载。</p>
          <button type="button" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>重试</button>
        </> : <p role="status"><span className="auth-spinner" aria-hidden="true" />正在加载…</p>}
      </div>}
      <iframe key={retry} ref={frame} className="auth-native-frame" title="阿洛账号"
        style={{ height: height || 90, visibility: height ? "visible" : "hidden" }} src={`${origin}/${intent}`}
        onLoad={() => frame.current?.contentWindow?.postMessage({ type: "algoverse-native-auth-measure" }, origin)}
        allow="publickey-credentials-get; publickey-credentials-create" />
    </div>
    <div className="auth-guest-row">
      <button className="auth-guest" type="button" onClick={dismiss}>以游客身份继续 <Icon icon="lucide:arrow-right" width={16} aria-hidden="true" /></button>
    </div>
  </div>;
}
