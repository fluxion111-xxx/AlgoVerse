"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { WorkbenchIcon } from "@/components/experiments/WorkbenchIcon";
import { roomCopy } from "./roomCopy";

export type SideView = { href: string; label: "reading" | "records" } | { label: "overview" };

const readerCss = `
  .av-header,.av-footer,.lab-crumb { display:none !important; }
  .lab-frame { width:100%;max-width:none; padding:1.25rem !important; margin:0 !important; }
  body { overflow-x:hidden; }
`;

function embeddedHref(url: URL) {
  if (url.pathname.startsWith("/experiments/runs/")) url.searchParams.set("roomBody", "1");
  return url.pathname + url.search + url.hash;
}

export function RoomSidePanel({ view, reading, overview, select, language, close, navigate }: {
  view: SideView; reading?: string; overview?: ReactNode; select: (view: SideView) => void;
  language: "zh" | "en"; close: () => void; navigate?: (href: string) => void;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const id = useId();
  const copy = roomCopy[language];
  const tabs: SideView[] = [
    ...(overview ? [{ label: "overview" } as const] : []),
    ...(reading || view.label === "reading" ? [{ label: "reading", href: reading ?? (view.label === "reading" ? view.href : "/knowledge") } as const] : []),
    { label: "records", href: "/experiments/compare" },
  ];
  const labels = { overview: copy.overview, reading: copy.relatedTopic, records: copy.records };
  const closeLabel = language === "en" ? "Close side panel" : "关闭侧栏";
  useLayoutEffect(() => { closeButton.current?.focus({ preventScroll: true }); }, []);
  return <aside className="workbench-panel" aria-label={copy.experimentDetails} onKeyDown={(event) => { if (event.key === "Escape") close(); }}>
    <header><h2>{copy.experimentDetails}</h2><button ref={closeButton} type="button" className="room-icon-control" onClick={close} aria-label={closeLabel} title={closeLabel}><WorkbenchIcon icon="x" width={17} /></button></header>
    <div className="workbench-panel-tabs" role="tablist" aria-label={copy.experimentDetails}>
      {tabs.map((tab, index) => <button key={tab.label} type="button" role="tab" id={`${id}-${tab.label}`}
        aria-controls={`${id}-body`} aria-selected={tab.label === view.label} tabIndex={tab.label === view.label ? 0 : -1}
        onClick={() => { if (tab.label !== view.label) select(tab); }} onKeyDown={(event) => {
          const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
          if (!direction) return;
          event.preventDefault();
          const next = tabs[(index + direction + tabs.length) % tabs.length];
          select(next);
          document.getElementById(`${id}-${next.label}`)?.focus();
        }}>{labels[tab.label]}</button>)}
    </div>
    <div className="workbench-panel-body" id={`${id}-body`} role="tabpanel" aria-labelledby={`${id}-${view.label}`}>
      {view.label === "overview" ? <div className="workbench-overview">{overview}</div>
        : <PanelFrame key={view.href} href={view.href} title={labels[view.label]} language={language} close={close} navigate={navigate} />}
    </div>
  </aside>;
}

function PanelFrame({ href, title, language, close, navigate }: {
  href: string; title: string; language: "zh" | "en"; close: () => void; navigate?: (href: string) => void;
}) {
  const [ready, setReady] = useState(false);
  const iframe = useRef<HTMLIFrameElement>(null);
  const initialized = useRef(new WeakSet<Document>());
  const actions = useRef({ close, navigate, language });
  actions.current = { close, navigate, language };
  const en = language === "en";

  function initialize() {
    const frame = iframe.current;
    if (!frame) return;
    const doc = frame.contentDocument;
    if (!doc || doc.URL === "about:blank" || doc.readyState === "loading" || initialized.current.has(doc)) return;
    initialized.current.add(doc);
    const style = doc.createElement("style");
    style.textContent = readerCss;
    doc.head.append(style);
    doc.documentElement.lang = actions.current.language === "en" ? "en" : "zh-CN";
    doc.addEventListener("keydown", (event) => { if (event.key === "Escape") actions.current.close(); });
    doc.addEventListener("click", (event) => {
      const target = (event.target as Element | null)?.closest<HTMLAnchorElement>("a[href]");
      if (!target || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || target.download) return;
      const url = new URL(target.href, doc.URL);
      if (url.origin === location.origin && (url.pathname === "/experiments" || url.pathname.startsWith("/experiments/room/"))) {
        event.preventDefault(); event.stopImmediatePropagation();
        const actionsNow = actions.current;
        if (actionsNow.navigate && url.pathname !== "/experiments") actionsNow.navigate(url.pathname + url.search);
        else actionsNow.close();
      } else if (url.origin === location.origin && (/^\/knowledge(\/|$)/.test(url.pathname) || /^\/experiments\/(compare|runs)(\/|$)/.test(url.pathname))) {
        event.preventDefault(); event.stopImmediatePropagation();
        frame.contentWindow?.location.replace(embeddedHref(url));
      } else {
        target.target = "_blank";
        target.rel = "noopener noreferrer";
      }
    }, true);
    setReady(true);
  }
  useEffect(() => {
    if (ready) return;
    const timer = setInterval(initialize, 150);
    return () => clearInterval(timer);
  }, [ready]);
  return <>
    {!ready && <p className="workbench-panel-loading" role="status">{en ? "Loading…" : "正在加载…"}</p>}
    <iframe ref={iframe} title={title} src={embeddedHref(new URL(href, "http://localhost"))} onLoad={initialize} />
  </>;
}
