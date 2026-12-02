"use client";
import { roomCopy } from "./roomCopy";
import Link from "next/link";
import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  type MouseEvent,
  type ReactNode,
} from "react";
import { DatabaseTerminal } from "./DatabaseTerminal";
import type { RoomObservation } from "@/lib/experiments/roomObservation";
import { clearNativeGuide, observeNativeRoom, readNativeGuide, runLiveRoom, runNativeGuide } from "@/lib/experiments/roomChannel";
import { isLiveRoom, type DatabaseCommand, type LiveRoomCommand } from "@/lib/experiments/liveRoom";
import { RoomTutor } from "./RoomTutor";
import { RoomGuide } from "./RoomGuide";
import { RoomSidePanel, type SideView } from "./RoomSidePanel";
import { RoomToolbar, type WorkspaceKind } from "./RoomToolbar";
import { guideCopy } from "./guideCopy";
import type { DatabaseGuideTools, GuideContext, GuideTarget, GuidedRoom } from "@/lib/experiments/onboarding";
import {
  readRoomLanguage,
  saveRoomLanguage,
  type RoomLanguage,
} from "@/lib/experiments/roomLanguage";
import { TaskObservation } from "@/lib/experiments/taskObservation";
import { CourseLanguage } from "../../lab/[id]/CourseLanguage";
import { englishTasks } from "./taskNames";
export type Language = RoomLanguage;
type RoomOverlay = { workspace: string; view: SideView | "tutor" };
export type RoomShellProps = {
  room: string;
  name: string;
  kind: WorkspaceKind;
  path?: string;
  reading?: string;
  task?: string;
  selectedTask?: string;
  topic?: string;
  nativeName: string;
  native: boolean;
  sql?: string;
  databaseOwner?: string;
  databaseSupplement?: { href: string; tree: boolean };
  lesson?: { id: string; title: string; description: string; steps?: readonly string[]; limited?: boolean };
  exploreHref?: string;
  guidedHref?: string;
  legacyHref?: string;
  children?: ReactNode;
  tasks: { id: string; title: string; href: string }[];
  initialLanguage: Language;
  openGuideOnMount?: boolean;
  workspaceActive?: boolean;
  workspaceId?: string;
  navigateWorkspace?: (href: string) => void;
  previousWorkspace?: () => void;
};
export function RoomShell({
  room,
  name,
  kind,
  path,
  reading,
  task,
  selectedTask,
  topic,
  nativeName,
  native,
  sql: starterSql,
  databaseOwner,
  databaseSupplement,
  lesson,
  exploreHref,
  guidedHref,
  legacyHref,
  children,
  tasks,
  initialLanguage,
  openGuideOnMount,
  workspaceActive = true,
  workspaceId,
  navigateWorkspace,
  previousWorkspace,
}: RoomShellProps) {
  const [hydrated, ready] = useState(false);
  const [language, setLanguage] = useState(initialLanguage),
    [open, setOpen] = useState(false),
    [visited, setVisited] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [panel, setPanel] = useState<SideView>();
  const shell = useRef<HTMLElement>(null);
  const overlayChange = useRef(0);
  const lastPanelTrigger = useRef<HTMLElement | null>(null);
  const [guidePrompt, setGuidePrompt] = useState<{ question: string; context: GuideContext }>();
  const currentGuide = useRef<(() => GuideTarget | undefined) | undefined>(undefined);
  const registerGuide = useCallback((read: (() => GuideTarget | undefined) | undefined) => { currentGuide.current = read; }, []);
  const frame = useRef<HTMLIFrameElement>(null),
    sqlRun = useRef<((command: DatabaseCommand) => Promise<void>) | null>(null),
    sqlGuide = useRef<DatabaseGuideTools | null>(null),
    sql = useRef<Record<string, string>>({}),
    observation = useRef<Record<string, string>>({});
  const [src] = useState(() => {
    if (!path) return "";
    const url = new URL(path, "http://localhost/professional/");
    url.searchParams.set("avlang", initialLanguage);
    if (room === "git")
      url.searchParams.set(
        "locale",
        initialLanguage === "en" ? "en_US" : "zh_CN",
      );
    if (room === "database") url.searchParams.set("avroom", "database");
    return url.pathname + url.search + url.hash;
  });
  useEffect(() => {
    ready(true);
    if (workspaceActive) setLanguage(readRoomLanguage());
  }, [workspaceActive]);
  useLayoutEffect(() => {
    const main = shell.current;
    const toolbar = main?.querySelector("[data-room-toolbar]");
    if (!workspaceActive || !main || !toolbar) return;
    const header = document.querySelector(".av-header");
    function measure() {
      main?.style.setProperty("--room-site-top", `${header?.getBoundingClientRect().height ?? 0}px`);
      main?.style.setProperty("--room-toolbar-height", `${toolbar?.getBoundingClientRect().height ?? 48}px`);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(toolbar);
    if (header) observer.observe(header);
    return () => observer.disconnect();
  }, [workspaceActive]);
  const copy = roomCopy[language];
  const en = language === "en";
  function change(l: Language) {
    saveRoomLanguage(l);
    setLanguage(l);
  }
  const sync = useCallback(() => {
    frame.current?.contentWindow?.postMessage(
      {
        channel: "algoverse-room/1",
        op: "language",
        language,
      },
      "*",
    );
  }, [language]);
  useEffect(() => {
    sync();
  }, [sync]);
  const observe = useCallback(async (): Promise<RoomObservation> => {
    if (task)
      return { room, fields: { status: "ready", ...observation.current } };
    if (room === "database" && !path) {
      const { draft = "", revision = "", ...fields } = sql.current;
      return {
        room,
        fields: {
          ...fields,
          draft,
          revision: `${revision}:${draft}`,
        },
      };
    }
    const target = frame.current?.contentWindow;
    if (!target) throw Error();
    return observeNativeRoom(target, room);
  }, [room, path, task]);
  const execute = useCallback(async (command: LiveRoomCommand, revision: string) => {
    if (command.kind === "guide-step") {
      const target = currentGuide.current?.();
      if (!target || target.step !== command.step) throw Error("The guide moved to another step");
      if (room === "database" && !path && sqlGuide.current) {
        const current = await observe();
        if (current.fields.revision !== revision) throw Error("Database changed");
        await sqlGuide.current.execute(command.step);
        return observe();
      }
      if ((room === "circuits" || room === "networks") && frame.current?.contentWindow) return runNativeGuide(frame.current.contentWindow, room, target, revision);
      throw Error("The workspace is not ready");
    }
    if ((command.kind === "database-run" || command.kind === "database-seed") && room === "database" && !path) {
      const current = await observe();
      if (!sqlRun.current || current.fields.revision !== revision || current.fields.state === "running") throw Error("Database changed or is busy");
      await sqlRun.current(command);
      return observe();
    }
    const target = frame.current?.contentWindow;
    if (!target) throw Error("Experiment environment unavailable");
    return runLiveRoom(target, room, command, revision);
  }, [observe, path, room]);
  const live = native && !task && isLiveRoom(room) && !(room === "database" && path);
  const guideRoom: GuidedRoom | undefined = live && (room === "circuits" || room === "database" || room === "networks") ? room : undefined;
  const compatible = guideRoom && (room === "circuits" || (room === "database" && selectedTask !== "transaction-concurrency") || (room === "networks" && selectedTask === "network-transmission"));
  const hasGuide = Boolean(guideRoom || databaseSupplement);
  const guideKey = `av-beginner-guide/1/${room}`;
  const beginnerHref = `/experiments/room/${room}/${room === "networks" ? "network-transmission" : "postgres-query-plan"}?guide=1`;
  useEffect(() => {
    if (!hasGuide) return;
    try { setGuideOpen(Boolean(openGuideOnMount) || localStorage.getItem(guideKey) !== "dismissed"); }
    catch { setGuideOpen(true); }
  }, [hasGuide, guideKey, openGuideOnMount]);
  const readGuide = useCallback(async (target: GuideTarget) => {
    if (guideRoom === "database") return sqlGuide.current?.read();
    const content = frame.current?.contentWindow;
    if (guideRoom && content) return readNativeGuide(content, guideRoom, target);
  }, [guideRoom]);
  const clearGuide = useCallback(() => {
    const content = frame.current?.contentWindow;
    if (content) clearNativeGuide(content);
  }, []);
  const rememberGuide = useCallback(() => {
    try { localStorage.setItem(guideKey, "dismissed"); } catch { /* The current session still works. */ }
  }, [guideKey]);
  const guideLabels = guideCopy[language];
  const showOverlay = useCallback((view: SideView | "tutor") => {
    overlayChange.current++;
    setPanel(view === "tutor" ? undefined : view);
    if (view === "tutor") setVisited(true);
    setOpen(view === "tutor");
    if (!workspaceId) return;
    const state = { ...history.state, avRoomOverlay: { workspace: workspaceId, view } satisfies RoomOverlay };
    if (history.state?.avRoomOverlay?.workspace === workspaceId) history.replaceState(state, "");
    else history.pushState(state, "");
  }, [workspaceId]);
  const closeOverlay = useCallback((goBack = true) => {
    const change = ++overlayChange.current;
    const hasOverlayEntry = workspaceId && history.state?.avRoomOverlay?.workspace === workspaceId;
    if (hasOverlayEntry && !goBack) {
      history.replaceState({ ...history.state, avRoomOverlay: undefined }, "");
    }
    setPanel(undefined);
    setOpen(false);
    const trigger = lastPanelTrigger.current;
    requestAnimationFrame(() => {
      if (change !== overlayChange.current) return;
      // Remove the sidebar iframe before traversing the joint session history.
      if (hasOverlayEntry && goBack && history.state?.avRoomOverlay?.workspace === workspaceId) history.back();
      trigger?.focus({ preventScroll: true });
    });
  }, [workspaceId]);
  useEffect(() => {
    if (!workspaceId) return;
    function restore(event: PopStateEvent) {
      if (event.state?.avWorkspace?.id !== workspaceId) return;
      const overlay = event.state?.avRoomOverlay as RoomOverlay | undefined;
      const view = overlay && overlay.workspace === workspaceId ? overlay.view : undefined;
      if (view === "tutor") { setVisited(true); setOpen(true); setPanel(undefined); }
      else {
        setOpen(false); setPanel(view);
        if (!view) requestAnimationFrame(() => lastPanelTrigger.current?.focus({ preventScroll: true }));
      }
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [workspaceId]);
  function followInternal(event: MouseEvent<HTMLElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
    if (!link || link.hasAttribute("download") || link.target === "_blank") return;
    const url = new URL(link.href);
    if (url.origin !== location.origin) return;
    const href = url.pathname + url.search + url.hash;
    if (navigateWorkspace && url.pathname.startsWith("/experiments/room/")) {
      event.preventDefault();
      if (link.matches(".room-toolbar-menu a[aria-current='page']")) return;
      if (link.closest("details")) link.closest("details")!.open = false;
      navigateWorkspace(href);
    } else if (/^\/knowledge(\/|$)/.test(url.pathname) || /^\/experiments\/(compare|runs)(\/|$)/.test(url.pathname)) {
      event.preventDefault();
      lastPanelTrigger.current = link;
      showOverlay({ href, label: /^\/knowledge(\/|$)/.test(url.pathname) ? "reading" : "records" });
    }
  }
  const overview = lesson && !task ? <>
    <h3>{en ? englishTasks[lesson.id] ?? lesson.title : lesson.title}</h3>
    <p>{en ? nativeName : lesson.description}</p>
    {!en && lesson.steps && <ol>{lesson.steps.map((step) => <li key={step}>{step}</li>)}</ol>}
    {lesson.limited && <p role="status">{room === "database"
      ? en ? "The workspace has one connection. Multi-connection experiments are pending." : "当前仅有单连接。多连接实验待接入。"
      : en ? "Build your topology on the canvas. This task has no preset yet." : "请在画布上搭建拓扑。此任务暂无预设。"}</p>}
  </> : undefined;
  return (
    <main ref={shell} className="professional-room" lang={en ? "en" : "zh-CN"} onClickCapture={followInternal}>
      <RoomToolbar room={room} name={name} path={path} language={language} hydrated={hydrated} kind={kind}
        tasks={tasks} selectedTask={selectedTask} exploreHref={exploreHref} guidedHref={guidedHref} databaseSupplement={databaseSupplement}
        change={change} previous={previousWorkspace} detailsOpen={Boolean(panel)} details={(event) => {
          if (panel) closeOverlay();
          else {
            lastPanelTrigger.current = event.currentTarget;
            showOverlay(overview ? { label: "overview" } : reading ? { label: "reading", href: reading } : { label: "records", href: "/experiments/compare" });
          }
        }}
        guide={hasGuide ? { label: guideOpen ? (en ? "Hide beginner guide" : "收起新手引导") : guideLabels.open, open: guideOpen, toggle: () => {
          if (guideOpen) rememberGuide();
          setGuideOpen(!guideOpen);
        } } : undefined}
        tutorOpen={open} tutor={native || task ? (event) => {
          if (open) closeOverlay();
          else { lastPanelTrigger.current = event.currentTarget; showOverlay("tutor"); }
        } : undefined} />
      <div className="room-surface" data-lesson={lesson?.id} data-migration={lesson ? lesson.limited ? "workspace" : native ? "native" : "pending" : undefined}>
        {compatible && guideRoom && <RoomGuide active={guideOpen} visible={workspaceActive && !panel} frame={frame} room={guideRoom} language={language} read={readGuide} clear={clearGuide}
          close={() => { setGuideOpen(false); rememberGuide(); }} complete={rememberGuide}
          help={(question, context) => { setGuidePrompt({ question, context }); showOverlay("tutor"); }}
          register={registerGuide}
          load={(kind) => sqlGuide.current?.loadExample(kind)} />}
        {!compatible && hasGuide && guideOpen && <section id="beginner-guide" className="room-guide" aria-label={guideLabels.title}>
          <div className="room-guide-content"><h2>{guideLabels.title}</h2><p>{guideLabels.starterHint}</p></div>
          <div className="room-guide-actions"><Link href={beginnerHref}>{guideLabels.starter}</Link>
            <button type="button" onClick={() => { setGuideOpen(false); rememberGuide(); }}>{guideLabels.skip}</button>
          </div>
        </section>}
        {task ? (
          <TaskObservation.Provider value={observation}>
            <CourseLanguage language={language} />
            {children}
          </TaskObservation.Provider>
        ) : path ? (
          <iframe
            title={nativeName}
            src={src}
            ref={frame}
            onLoad={sync}
            sandbox={
              ["circuits", "graphics", "networks", "programming"].includes(room)
                ? "allow-scripts allow-downloads"
                : "allow-scripts"
            }
            referrerPolicy="no-referrer"
          />
        ) : native && room === "database" ? (
          <DatabaseTerminal language={language} observationRef={sql} starterSql={starterSql} runRef={sqlRun} lessonId={selectedTask} owner={databaseOwner} guideTools={compatible ? sqlGuide : undefined} />
        ) : (
          <section className="room-migration-pending">
            <p>{en ? "The matching teaching environment is still pending." : "对应的专业实验尚未迁入。"}</p>
            {legacyHref && <Link href={legacyHref}>{en ? "Open legacy experiment" : "打开原版实验"}</Link>}
          </section>
        )}
        {visited && (
          <div hidden={!open}>
            <RoomTutor
              language={language}
              room={room}
              task={selectedTask ?? task}
              native={!task}
              topic={topic}
              observe={observe}
              execute={live ? execute : undefined}
              guidePrompt={guidePrompt}
              close={() => closeOverlay()}
            />
          </div>
        )}
        {panel && <RoomSidePanel view={panel} reading={reading} overview={overview} select={showOverlay}
          language={language} close={() => closeOverlay()} navigate={navigateWorkspace && ((href) => { closeOverlay(false); navigateWorkspace(href); })} />}
      </div>
    </main>
  );
}
