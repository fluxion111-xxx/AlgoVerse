"use client";

import { useEffect, useRef, useState } from "react";
import { createAuthClient } from "better-auth/react";
import { LocalIcon as Icon } from "@/components/LocalIcon";

const client = createAuthClient();
export function SameOriginAuthFrame({ intent, dismiss, complete }: {
  intent: "login" | "register"; dismiss: () => void; complete: () => Promise<void>;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const attempt = useRef("");
  const [src, setSrc] = useState("");
  const [height, setHeight] = useState(640);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    const id = crypto.randomUUID(); attempt.current = id;
    setSrc(""); setLoaded(false); setError("");
    const callback = `/auth/embedded-complete?attempt=${id}`;
    void client.signIn.social({ provider: "keycloak-p2a", disableRedirect: true,
      callbackURL: callback, errorCallbackURL: callback + "&error=1",
      ...(intent === "register" ? { additionalParams: { prompt: "create" }, requestSignUp: true } : {}),
    }).then(result => {
      if (!active) return;
      if (result.error || !result.data?.url) throw new Error("Native sign-in unavailable");
      const url = new URL(result.data.url, location.origin);
      if (url.origin !== location.origin || !/^\/sso\/realms\/[^/]+\/protocol\/openid-connect\/auth$/.test(url.pathname)) {
        throw new Error("Unexpected authentication origin");
      }
      setSrc(url.href);
    }).catch(() => { if (active) setError("登录服务暂未连上。"); });
    return () => { active = false; attempt.current = ""; };
  }, [intent, retry]);

  useEffect(() => {
    const message = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow ||
          !event.data || typeof event.data !== "object") return;
      if (event.data.type === "algoverse-auth-dismiss") { dismiss(); return; }
      if (event.data.type === "algoverse-auth-size" && Number.isFinite(event.data.height)) {
        setHeight(Math.max(260, Math.min(1000, Math.ceil(event.data.height)))); return;
      }
      if (event.data.type !== "algoverse-auth-complete" || event.data.attempt !== attempt.current) return;
      if (!event.data.success) { setError("登录未完成，请重试。"); return; }
      void complete().catch(() => setError("登录状态尚未确认。"));
    };
    window.addEventListener("message", message);
    return () => window.removeEventListener("message", message);
  }, [complete, dismiss]);

  return <div className="auth-frame-wrap">
    {(!loaded || error) && <button className="auth-close" type="button" aria-label="关闭登录窗口" onClick={dismiss}><Icon icon="lucide:x" width={20} /></button>}
    {error ? <div className="auth-frame-state"><p role="alert">{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>重新加载</button></div>
      : src ? <iframe ref={frame} src={src} title="Keycloak 账号登录与注册" className="auth-provider-frame"
        style={{ height }} onLoad={() => setLoaded(true)} referrerPolicy="same-origin" />
      : <p className="auth-frame-state" role="status">正在加载登录…</p>}
  </div>;
}
