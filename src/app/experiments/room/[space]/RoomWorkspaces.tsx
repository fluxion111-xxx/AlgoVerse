"use client";

import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { RoomShell, type RoomShellProps } from "./RoomShell";
import type { RoomShortcut } from "./workspace";
import { readRoomLanguage } from "@/lib/experiments/roomLanguage";
import { PageContentLoading } from "@/components/NavigationFeedback";

type Workspace = { id: string; href: string; props: RoomShellProps; body?: ReactNode };
type Entry = { roomSession: string; id: string; previous?: string };
const browserPath = () => location.pathname + location.search;
const RetainedRoomShell = memo(RoomShell);

// A workspace owns a mounted engine, editor, tutor, and guide. Each engine
// stays connected to the document when another workspace becomes visible.
export function RoomWorkspaces({ initial, shortcuts, children }: {
  initial: RoomShellProps;
  shortcuts?: Readonly<Record<string, RoomShortcut>>;
  children?: ReactNode;
}) {
  const [spaces, setSpaces] = useState<Workspace[]>(() => [{ id: "initial", href: "", props: initial, body: children }]);
  const [view, setView] = useState<Entry>({ roomSession: "", id: "initial" });
  const [status, setStatus] = useState<"loading" | "error">();
  const saved = useRef(spaces);
  const aliases = useRef(new Map<string, string>());
  const lastInquiry = useRef(new Map<string, string>());
  const lastCourse = useRef(new Map<string, string>());
  const entry = useRef(view);
  const session = useRef("");
  const pending = useRef<AbortController | null>(null);
  const [language, setLanguage] = useState(initial.initialLanguage);

  const select = useCallback((next: Entry, href?: string) => {
    const selected = saved.current.find(space => space.id === next.id);
    if (selected?.props.inquiry) lastInquiry.current.set(selected.props.room, href ?? selected.href);
    if (selected?.props.kind === "course") lastCourse.current.set(selected.props.room, href ?? selected.href);
    entry.current = next;
    setView(next);
    setStatus(undefined);
    setLanguage(readRoomLanguage());
    // The mounted room owns these entries, including its sidebar history.
    // Keep the parent router's state when changing the displayed room URL.
    if (href) history.pushState({ ...history.state, avRoomOverlay: undefined, avWorkspace: next }, "", href);
  }, []);

  const navigate = useCallback(async (href: string) => {
    const url = new URL(href, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith("/experiments/room/")) return;
    const address = url.pathname + url.search;
    const forceGuide = url.searchParams.get("guide") === "1";
    url.searchParams.delete("guide");
    const key = url.pathname + url.search;
    const reopenGuide = () => {
      if (forceGuide) requestAnimationFrame(() => document.querySelector<HTMLButtonElement>("[data-workbench-active] [data-guide-launch][aria-expanded=false]")?.click());
    };
    pending.current?.abort();
    pending.current = null;
    const previous = entry.current.id;
    const cached = saved.current.find((space) => space.href === key || space.id === aliases.current.get(key));
    if (cached) {
      if (cached.id !== previous) select({ roomSession: session.current, id: cached.id, previous }, key);
      else setStatus(undefined);
      reopenGuide();
      return;
    }
    function open(props: RoomShellProps) {
      // A room landing route and its default task can identify the same live workspace.
      const existing = props.kind !== "archive" && saved.current.find(({ props: open }) =>
        props.room === open.room && props.kind === open.kind && props.inquiry === open.inquiry && props.selectedTask === open.selectedTask && props.topic === open.topic);
      if (existing) {
        aliases.current.set(key, existing.id);
        if (existing.id !== previous) select({ roomSession: session.current, id: existing.id, previous }, key);
        else setStatus(undefined);
        reopenGuide();
        return;
      }
      const id = crypto.randomUUID();
      const separator = key.includes("?") ? "&" : "?";
      const body = props.task ? <iframe className="workbench-archive" title={props.name}
        src={`${key}${separator}roomBody=1`} onLoad={(event) => event.currentTarget.contentDocument?.documentElement.classList.add("workbench-embedded")} /> : undefined;
      saved.current = [...saved.current, { id, href: key, props: { ...props, openGuideOnMount: forceGuide }, body }];
      setSpaces(saved.current);
      select({ roomSession: session.current, id, previous }, key);
    }
    const shortcut = shortcuts?.[key];
    if (shortcut) {
      open({ ...shortcut, room: initial.room, name: initial.name, tasks: initial.tasks,
        exploreHref: initial.exploreHref, databaseOwner: initial.databaseOwner, initialLanguage: readRoomLanguage() });
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setStatus("loading");
    try {
      const response = await fetch("/api/experiments/workspace?" + new URLSearchParams({ href: address }), { signal: controller.signal });
      if (!response.ok) throw new Error("Workspace unavailable");
      const props: RoomShellProps = await response.json();
      if (!controller.signal.aborted) open(props);
    } catch {
      if (!controller.signal.aborted) setStatus("error");
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, [initial, select, shortcuts]);

  useEffect(() => {
    session.current = crypto.randomUUID();
    const url = new URL(location.href);
    url.searchParams.delete("guide");
    const landing = saved.current[0];
    landing.href = url.pathname + url.search;
    if (landing.props.inquiry) lastInquiry.current.set(landing.props.room, landing.href);
    if (landing.props.kind === "course") lastCourse.current.set(landing.props.room, landing.href);
    const first = { roomSession: session.current, id: "initial" };
    entry.current = first;
    history.replaceState({ ...history.state, avWorkspace: first }, "", url);
    setLanguage(readRoomLanguage());
    const pop = (event: PopStateEvent) => {
      const historyEntry = event.state?.avWorkspace as Entry | undefined;
      let next: Entry | undefined;
      if (historyEntry?.roomSession === session.current && saved.current.some((space) => space.id === historyEntry.id)) next = historyEntry;
      else if (location.pathname.startsWith("/experiments/room/")) {
        const href = browserPath();
        const cached = saved.current.find((space) => space.href === href || space.id === aliases.current.get(href));
        if (cached) next = { roomSession: session.current, id: cached.id };
      }
      // Closing a panel moves through history without leaving its workspace.
      if (next?.id === entry.current.id && next.previous === entry.current.previous) return;
      pending.current?.abort();
      if (next) select(next);
    };
    window.addEventListener("popstate", pop);
    return () => { pending.current?.abort(); window.removeEventListener("popstate", pop); };
  }, [select]);

  const back = useCallback(() => {
    const previous = saved.current.find((space) => space.id === entry.current.previous);
    if (previous) void navigate(previous.href);
  }, [navigate]);

  return <>
    <PageContentLoading pending={status === "loading"} />
    {status === "error" && <p className="workbench-loading" role="alert">
      {language === "en" ? "Could not open this workbench. Try again." : "工作台加载失败。可再次尝试。"}
    </p>}
    {spaces.map(({ id, props, body }) => <div key={id} hidden={view.id !== id} data-workbench-active={view.id === id ? "" : undefined}>
      <RetainedRoomShell {...props} exploreHref={lastInquiry.current.get(props.room) ?? props.exploreHref}
        guidedHref={props.kind === "free" ? lastCourse.current.get(props.room) ?? props.guidedHref : props.guidedHref}
        workspaceId={id} workspaceActive={view.id === id} navigateWorkspace={navigate}
        previousWorkspace={view.id === id && view.previous ? back : undefined}>{body}</RetainedRoomShell>
    </div>)}
  </>;
}
