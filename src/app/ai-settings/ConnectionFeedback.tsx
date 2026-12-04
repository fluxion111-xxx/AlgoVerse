"use client";

import { LocalIcon as Icon } from "@/components/LocalIcon";
import { useEffect, useRef, useState } from "react";
import { canUseAITransport, type AIConfiguration, type ConnectionVerification, type TokenUsage } from "@/lib/aiSettings";
import { AIResponseError, fetchAI, readAIResponse } from "@/lib/aiHttp";
import { formatAIRetryTime } from "@/lib/aiRateLimit";
import { withCredentialMutation } from "@/lib/temporaryAI";

type ResponseBody = { status: "connected"; model: string; usage: TokenUsage; configuration?: AIConfiguration };
type Attempt = { kind: "pending" } | { kind: "error" | "unverified"; message: string };
type Result = { provider: string; model: string };
export const httpsHint = "请通过 HTTPS 打开此页。";
const invalidResponse = "验证结果有误。请重试。";

export function useConnectionTest() {
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [canTest, setCanTest] = useState<boolean | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const [clock, setClock] = useState(0);
  const pending = useRef<AbortController | null>(null);

  function cancel() {
    pending.current?.abort();
    pending.current = null;
  }

  function reset() {
    cancel();
    setAttempt(null);
    setResult(null);
    setRetryAt(0);
  }

  useEffect(() => {
    setCanTest(canUseAITransport(window.location));
    window.addEventListener("pagehide", reset);
    return () => {
      cancel();
      window.removeEventListener("pagehide", reset);
    };
  }, []);

  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setClock(now);
      if (now >= retryAt) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);

  async function run({ headers, provider, model, onVerified, onAuthFailure, onConfigurationChanged }: {
    headers: Record<string, string>;
    provider: string;
    model?: string;
    onVerified: (verification: ConnectionVerification, configuration?: AIConfiguration) => void;
    onAuthFailure?: () => void;
    onConfigurationChanged?: () => void;
  }) {
    if (pending.current || !canTest || retryAt > Date.now()) return;
    const controller = new AbortController();
    pending.current = controller;
    setAttempt({ kind: "pending" });
    setResult(null);
    setRetryAt(0);

    function fail(message: string) {
      setAttempt({ kind: "error", message });
    }

    try {
      const saving = headers["X-AI-Save-Credential"] === "1";
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(75_000)]);
      const send = () => fetchAI("/api/ai/connection", {
        method: "POST", cache: "no-store", redirect: "error", signal,
        headers: { "Content-Type": "application/json", ...headers }, body: "{}",
      });
      const response = await (saving ? withCredentialMutation(send, signal) : send());
      const body = await readAIResponse<ResponseBody>(response);
      if (pending.current !== controller) return;

      if (body.status === "connected" && typeof body.model === "string" && body.model
        && (!model || body.model === model) && Number.isSafeInteger(body.usage?.totalTokens)) {
        if (saving && !body.configuration) {
          fail("Key 未保存。请重试。");
          return;
        }
        onVerified({ model: body.model, usage: body.usage }, body.configuration);
        setAttempt(null);
        setResult({ provider, model: body.model });
      } else {
        fail(invalidResponse);
      }
    } catch (error) {
      if (pending.current !== controller) return;
      if (error instanceof AIResponseError) {
        if (error.status === 401) onAuthFailure?.();
        if (error.code === "credential_changed") onConfigurationChanged?.();
        if (error.retryAfter) {
          const now = Date.now();
          setClock(now);
          setRetryAt(now + error.retryAfter * 1000);
        }
        if (error.unverified) {
          setAttempt({ kind: "unverified", message: error.message });
          return;
        }
        fail(error.message);
      } else {
        fail("验证请求失败。请重试。");
      }
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }

  const remaining = Math.max(0, Math.ceil((retryAt - clock) / 1000));
  const wait = remaining ? ` ${formatAIRetryTime(remaining)}` : "";
  return {
    attempt, result,
    canTest, cooling: remaining > 0, run, reset,
    isPending: () => !!pending.current,
    message: attempt && "message" in attempt ? attempt.message + wait : canTest === false ? httpsHint : "",
    unverified: (message: string) => setAttempt({ kind: "unverified", message }),
    dismiss: () => setResult(null),
  };
}

export type ConnectionTest = ReturnType<typeof useConnectionTest>;

export function ConnectionResult({ result, dismiss }: { result: Result; dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  return <dialog className="ai-settings-result" ref={dialog} onClose={dismiss}
    aria-labelledby="ai-result-title" aria-describedby="ai-result-detail">
    <header>
      <span className="ai-settings-result-mark">
        <Icon icon={{ width: 24, height: 24, body: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m20 6-11 11-5-5"/>' }}
          width={20} aria-hidden="true" />
      </span>
      <h2 id="ai-result-title">连接成功</h2>
    </header>
    <dl className="ai-settings-result-model">
      <div><dt>服务商</dt><dd>{result.provider}</dd></div>
      <div><dt>模型</dt><dd><code lang="en">{result.model}</code></dd></div>
    </dl>
    <p id="ai-result-detail">当前模型已通过验证，可以开始使用<span className="ai-settings-result-name">阿洛</span></p>
    <div className="ai-settings-actions">
      <button className="ai-settings-clear" type="button" autoFocus onClick={() => dialog.current?.close()}>关闭</button>
    </div>
  </dialog>;
}
