"use client";

import { Suspense, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  beginPageContentFeedback,
  beginRouteFeedback,
  clearRouteFeedback,
  commitRouteFeedback,
  navigationPendingSince,
  subscribeNavigationFeedback,
} from "@/lib/navigationFeedback";

const displayDelay = 110;

type BrowserNavigationEvent = Event & {
  destination: { url: string; sameDocument: boolean };
  signal: AbortSignal;
  downloadRequest: string | null;
};

function RouteCommit() {
  const pathname = usePathname();
  const search = useSearchParams();
  useLayoutEffect(() => {
    if (pathname !== null) commitRouteFeedback(location.href);
  }, [pathname, search]);
  return null;
}

export function PageContentLoading({ pending = true }: { pending?: boolean }) {
  useLayoutEffect(() => {
    if (pending) return beginPageContentFeedback();
  }, [pending]);
  return null;
}

export function NavigationFeedback() {
  const since = useSyncExternalStore(subscribeNavigationFeedback, navigationPendingSince, () => null);
  const [visibleSince, setVisibleSince] = useState<number | null>(null);

  useEffect(() => {
    if (since === null) return;
    const timer = window.setTimeout(() => {
      if (navigationPendingSince() === since) setVisibleSince(since);
    }, Math.max(0, displayDelay - (performance.now() - since)));
    return () => window.clearTimeout(timer);
  }, [since]);

  useEffect(() => {
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    function onNavigate(event: Event) {
      const { destination, downloadRequest, signal } = event as BrowserNavigationEvent;
      if (destination.sameDocument || downloadRequest !== null) return;
      const stop = beginRouteFeedback(destination.url);
      if (stop) signal.addEventListener("abort", stop, { once: true });
    }
    function onEntryChange(event: Event) {
      const { from, navigationType } = event as Event & {
        from: { url: string | null };
        navigationType: string | null;
      };
      // A redirect can commit a replace to the very URL it started from.
      if (navigationType === "replace" && from.url === location.href) clearRouteFeedback();
    }
    function onRestore() {
      clearRouteFeedback();
      commitRouteFeedback(location.href);
    }
    navigation?.addEventListener("navigate", onNavigate);
    navigation?.addEventListener("currententrychange", onEntryChange);
    window.addEventListener("pagehide", clearRouteFeedback);
    window.addEventListener("pageshow", onRestore);
    return () => {
      navigation?.removeEventListener("navigate", onNavigate);
      navigation?.removeEventListener("currententrychange", onEntryChange);
      window.removeEventListener("pagehide", clearRouteFeedback);
      window.removeEventListener("pageshow", onRestore);
    };
  }, []);

  const show = since !== null && visibleSince === since;
  return (
    <>
      <Suspense fallback={null}><RouteCommit /></Suspense>
      <div className="route-feedback" data-visible={show || undefined} aria-hidden="true">
        <span className="route-feedback-dots"><i /><i /><i /></span>
        加载中
      </div>
      <span className="sr-only" role="status">{show ? "加载中" : ""}</span>
    </>
  );
}
