"use client";

import { useEffect } from "react";

export default function EmbeddedAuthComplete() {
  useEffect(() => {
    const params = new URL(location.href).searchParams;
    const attempt = params.get("attempt");
    if (window.parent === window || !attempt || !/^[a-f0-9-]{36}$/i.test(attempt)) return;
    // Never send authorization codes, credentials, tokens or a claimed user.
    window.parent.postMessage({ type: "algoverse-auth-complete", attempt, success: !params.has("error") }, location.origin);
  }, []);
  return <p role="status">正在返回…</p>;
}
