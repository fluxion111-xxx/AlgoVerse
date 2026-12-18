const listeners = new Set<() => void>();
const content = new Set<symbol>();

let committed: string | undefined;
let route: { from: string; to: string } | undefined;
let pendingSince: number | null = null;
let routeSafetyTimer: ReturnType<typeof setTimeout> | undefined;

function address(url: URL) {
  return url.pathname + url.search;
}

function publish() {
  if (route || content.size) {
    if (pendingSince !== null) return;
    pendingSince = performance.now();
    for (const listener of listeners) listener();
  } else if (pendingSince !== null) {
    // A Suspense fallback may take over during the same commit as navigation.
    queueMicrotask(() => {
      if (route || content.size || pendingSince === null) return;
      pendingSince = null;
      for (const listener of listeners) listener();
    });
  }
}

export function subscribeNavigationFeedback(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function navigationPendingSince() {
  return pendingSince;
}

export function beginRouteFeedback(href: string, traverse = false) {
  const url = new URL(href, location.href);
  if (url.origin !== location.origin) return;
  const current = address(new URL(location.href));
  const from = traverse ? committed ?? current : current;
  const to = address(url);
  if (route?.to !== to) route = to !== from ? { from, to } : undefined;
  const entry = route;
  if (routeSafetyTimer) clearTimeout(routeSafetyTimer);
  if (entry) {
    routeSafetyTimer = setTimeout(() => {
      if (route === entry) clearRouteFeedback();
    }, 8000);
  }
  publish();
  return () => {
    if (entry && route === entry) clearRouteFeedback();
  };
}

export function commitRouteFeedback(href: string) {
  const next = address(new URL(href, location.href));
  committed = next;
  if (route && (next === route.to || next !== route.from)) clearRouteFeedback();
}

export function clearRouteFeedback() {
  if (routeSafetyTimer) {
    clearTimeout(routeSafetyTimer);
    routeSafetyTimer = undefined;
  }
  route = undefined;
  publish();
}

export function beginPageContentFeedback() {
  const task = Symbol();
  content.add(task);
  publish();
  return () => {
    content.delete(task);
    publish();
  };
}
