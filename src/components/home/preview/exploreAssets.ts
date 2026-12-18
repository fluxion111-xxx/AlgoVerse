const buildTimeCdnBase = (process.env.NEXT_PUBLIC_EXPLORE_ASSET_BASE ?? "").trim().replace(/\/+$/, "");

let cdnFailures = 0;

function isLocalRuntime(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

function resolveCdnBase(): string {
  if (buildTimeCdnBase) return buildTimeCdnBase;
  if (typeof document !== "undefined") {
    return (document.documentElement.dataset.exploreAssetBase ?? "").trim().replace(/\/+$/, "");
  }
  return "";
}

export function exploreAssetBase(): string {
  const configured = resolveCdnBase();
  if (!configured || isLocalRuntime() || cdnFailures >= 3) {
    return "/explore-v41";
  }
  return configured;
}

export async function fetchExploreAsset(
  relativePath: string,
  init: RequestInit & { priority?: RequestPriority } = {},
): Promise<Response> {
  const normalized = relativePath.startsWith("/") ? relativePath : `/${relativePath}`;
  const base = exploreAssetBase();
  if (base === "/explore-v41") {
    return fetch(`/explore-v41${normalized}`, init);
  }
  try {
    const response = await fetch(`${base}${normalized}`, { ...init, mode: "cors" });
    if (response.ok) return response;
    cdnFailures++;
  } catch (error) {
    if (init.signal?.aborted) throw error;
    cdnFailures++;
  }
  return fetch(`/explore-v41${normalized}`, init);
}
