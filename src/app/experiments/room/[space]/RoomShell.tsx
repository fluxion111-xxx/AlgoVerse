"use client";
import { roomCopy } from "./roomCopy";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  type MouseEvent,
  type ReactNode,
} from "react";
import type { RoomObservation } from "@/lib/experiments/roomObservation";
import { clearNativeGuide, nativePracticeFile, observeNativeRoom, readNativeGuide, runLiveRoom, runNativeGuide } from "@/lib/experiments/roomChannel";
import { isLiveRoom, type DatabaseCommand, type LiveRoomCommand } from "@/lib/experiments/liveRoom";
import { RoomTutor } from "./RoomTutor";
import { RoomGuide } from "./RoomGuide";
import { observationSteps } from "./observationSteps";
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
import type { ProgramAdapter } from "./ProgramWorkbench";
import type { PageControlPayload } from "./PageWorkbench";
import type { NativeLesson } from "../../professional";
import type { PracticeAdapter } from "@/lib/experiments/practiceFiles";
import { inquiryHref, inquiryThemes } from "@/lib/experiments/inquiryThemes";
import { PracticeFiles } from "./PracticeFiles";
import { CounterexampleBanner } from "@/components/CounterexampleBanner";
import type { CounterexamplePayload } from "@/lib/experiments/counterexamples";
import type { ExperimentSnapshot } from "@/lib/experiments/snapshotTypes";
const ProgramWorkbench = dynamic(() => import("./ProgramWorkbench"), { ssr: false });
const DatabaseTerminal = dynamic(() => import("./DatabaseTerminal").then(module => module.DatabaseTerminal), { ssr: false });
const RenderStudio = dynamic(() => import("./RenderStudio"), { ssr: false });
const AdvancedRenderStudio = dynamic(() => import("./AdvancedRenderStudio"), { ssr: false });
const FreeRenderStudio = dynamic(() => import("./FreeRenderStudio"), { ssr: false });
const ClockWorkbench = dynamic(() => import("./ClockWorkbench").then(module => module.ClockWorkbench));
const CykWorkbench = dynamic(() => import("./CykWorkbench").then(module => module.CykWorkbench));
const PageWorkbench = dynamic(() => import("./PageWorkbench").then(module => module.PageWorkbench));
const SearchPathsWorkbench = dynamic(() => import("./SearchPathsWorkbench").then(module => module.SearchPathsWorkbench));
const GitIndexWorkbench = dynamic(() => import("./GitIndexWorkbench").then(module => module.GitIndexWorkbench));
const RegressionWorkbench = dynamic(() => import("./RegressionWorkbench").then(module => module.RegressionWorkbench));
const ModelWorkbench = dynamic(() => import("./ModelWorkbench").then(module => module.ModelWorkbench));
const ResourceWorkbench = dynamic(() => import("./ResourceWorkbench").then(module => module.ResourceWorkbench));
const SystemGraphWorkbench = dynamic(() => import("./SystemGraphWorkbench").then(module => module.SystemGraphWorkbench));
const ModelInspectionWorkbench = dynamic(() => import("./ModelInspectionWorkbench").then(module => module.ModelInspectionWorkbench));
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
  inquiry?: string;
  topic?: string;
  nativeName: string;
  native: boolean;
  caseView?: NativeLesson["view"];
  sql?: string;
  databaseOwner?: string;
  databaseSupplement?: { href: string; tree: boolean };
  lesson?: { id: string; title: string; description: string; englishDescription?: string; steps?: readonly string[]; stepsEn?: readonly string[]; limited?: boolean; reference?: string };
  exploreHref?: string;
  guidedHref?: string;
  legacyHref?: string;
  children?: ReactNode;
  tasks: import("./RoomLibrary").RoomCatalogTask[];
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
  inquiry,
  topic,
  nativeName,
  native,
  caseView,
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
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<{ reportHref: string; compareHref: string } | null>(null);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);
  const [restoredSnapshot, setRestoredSnapshot] = useState<{ id: string; title: string; status: "restoring" | "restored" | "partial" } | null>(null);
  const shell = useRef<HTMLElement>(null);
  const overlayChange = useRef(0);
  const lastPanelTrigger = useRef<HTMLElement | null>(null);
  const [guidePrompt, setGuidePrompt] = useState<{ question: string; context?: GuideContext }>();
  const [readingStep, setReadingStep] = useState(0);
  const currentGuide = useRef<(() => GuideTarget | undefined) | undefined>(undefined);
  const registerGuide = useCallback((read: (() => GuideTarget | undefined) | undefined) => { currentGuide.current = read; }, []);
  const frame = useRef<HTMLIFrameElement>(null),
    practice = useRef<PracticeAdapter | null>(null),
    program = useRef<ProgramAdapter | null>(null),
    sqlRun = useRef<((command: DatabaseCommand) => Promise<void>) | null>(null),
    sqlRestore = useRef<((sql: string, autoRun?: boolean) => Promise<void>) | null>(null),
    pageControl = useRef<((next: PageControlPayload) => void) | null>(null),
    sqlGuide = useRef<DatabaseGuideTools | null>(null),
    sql = useRef<Record<string, string>>({}),
    observation = useRef<Record<string, string>>({});
  const restoredSnapshotIdRef = useRef("");
  const [src] = useState(() => {
    if (!path) return "";
    const url = new URL(path, "http://localhost/professional/");
    url.searchParams.set("avlang", initialLanguage);
    if (kind === "free") url.searchParams.set("practice", "1");
    if (room === "git")
      url.searchParams.set(
        "locale",
        initialLanguage === "en" ? "en_US" : "zh_CN",
      );
    if (room === "database") url.searchParams.set("avroom", "database");
    // Learn Git Branching decodes its startup commands with unescape().
    const query = room === "git" ? url.search.replaceAll("+", "%20") : url.search;
    return url.pathname + query + url.hash;
  });
  useEffect(() => {
    ready(true);
    if (workspaceActive) setLanguage(readRoomLanguage());
  }, [workspaceActive]);
  useLayoutEffect(() => {
    const engine = frame.current;
    const tutor = shell.current?.querySelector("#room-tutor");
    if (!workspaceActive || !open || !engine || !tutor) return;
    const measure = () => {
      const canvas = engine.getBoundingClientRect();
      const panel = tutor.getBoundingClientRect();
      const left = Math.max(0, Math.min(canvas.width, panel.left - canvas.left));
      const top = Math.max(0, Math.min(canvas.height, panel.top - canvas.top));
      const bottom = Math.max(0, Math.min(canvas.height, panel.bottom - canvas.top));
      engine.style.clipPath = `polygon(0 0,100% 0,100% ${top}px,${left}px ${top}px,${left}px ${bottom}px,100% ${bottom}px,100% 100%,0 100%)`;
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(tutor);
    resize.observe(engine);
    window.addEventListener("scroll", measure, { passive: true });
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", measure);
      engine.style.removeProperty("clip-path");
    };
  }, [workspaceActive, open]);
  useLayoutEffect(() => {
    const main = shell.current;
    const toolbar = main?.querySelector("[data-room-toolbar]");
    if (!workspaceActive || !main || !toolbar) return;
    const header = document.querySelector(".av-header");
    const themeBar = main.querySelector(".room-inquiry");
    function measure() {
      main?.style.setProperty("--room-site-top", `${header?.getBoundingClientRect().height ?? 0}px`);
      main?.style.setProperty("--room-toolbar-height", `${toolbar?.getBoundingClientRect().height ?? 48}px`);
      if (themeBar) main?.style.setProperty("--room-inquiry-height", `${themeBar.getBoundingClientRect().height}px`);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(toolbar);
    if (themeBar) observer.observe(themeBar);
    if (header) observer.observe(header);
    return () => observer.disconnect();
  }, [workspaceActive]);
  const copy = roomCopy[language];
  const en = language === "en";
  const themes = inquiryThemes(room);
  const theme = themes.find(item => item.id === inquiry);
  const programWorkspace = room === "programming" && (kind === "free" || caseView === "program") && !path && !task;

  const waitUntil = useCallback(async (check: () => Promise<boolean> | boolean, maxMs = 6000) => {
    const start = Date.now();
    while (Date.now() - start < maxMs) {
      try {
        if (await check()) return true;
      } catch {
        // Retry while worker/editor/iframe finishes mounting.
      }
      await new Promise((r) => setTimeout(r, 220));
    }
    return false;
  }, []);

  const applyCounterexamplePayload = useCallback(async (payload: CounterexamplePayload): Promise<boolean> => {
    if (payload.kind === "database" && room === "database" && !path) {
      return waitUntil(async () => {
        if (!sqlRestore.current) return false;
        await sqlRestore.current(payload.sql, false);
        return true;
      });
    }
    if (payload.kind === "program" && programWorkspace) {
      return waitUntil(() => {
        if (!program.current?.restoreState) return false;
        program.current.restoreState({ language: payload.language, code: payload.code, stdin: payload.stdin });
        return true;
      });
    }
    if (payload.kind === "paging" && caseView === "paging") {
      return waitUntil(() => {
        if (!pageControl.current) return false;
        pageControl.current({ references: payload.references, frameCount: payload.frameCount, cursor: payload.references.length });
        return true;
      });
    }
    return false;
  }, [caseView, path, programWorkspace, room, waitUntil]);

  function practiceAdapter(): PracticeAdapter | null {
    if (practice.current) return practice.current;
    const iframe = frame.current;
    const target = iframe?.contentWindow;
    if (!iframe || !target) return null;
    return {
      read: () => nativePracticeFile(target, "read"),
      async restore(data) { await nativePracticeFile(target, "restore", data); },
      reset() {
        return new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => {
            iframe.removeEventListener("load", loaded);
            reject(Error("Practice workspace reloading timed out"));
          }, 15000);
          function loaded() { clearTimeout(timeout); resolve(); }
          iframe.addEventListener("load", loaded, { once: true });
          // Playground edits its hash in place. Alternate the document URL so a
          // reset reconstructs the model as well as the visible parameters.
          const restart = new URL(src, location.origin);
          if (restart.hash && !new URL(iframe.src).searchParams.has("avreset")) restart.searchParams.set("avreset", "1");
          iframe.src = restart.href;
        });
      },
    };
  }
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
    if (programWorkspace && program.current) return program.current.read();
    if (caseView) return { room, fields: observation.current };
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
  }, [room, path, task, programWorkspace, caseView]);
  const execute = useCallback(async (command: LiveRoomCommand, revision: string) => {
    if (command.kind === "program") {
      if (!programWorkspace || !program.current) throw Error("The program editor is not ready");
      return program.current.execute(command, revision);
    }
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
  }, [observe, path, room, programWorkspace]);
  const live = native && !task && isLiveRoom(room) && !(room === "database" && path) && (room !== "programming" || programWorkspace);
  const guideRoom: GuidedRoom | undefined = live && (room === "circuits" || room === "database" || room === "networks") ? room : undefined;
  const orderGuide = room === "database" && (!selectedTask || ["postgres-query-plan","sql-group-workshop","sql-join-workshop","sql-null-workshop","b-plus-tree"].includes(selectedTask));
  const circuitGuide = room === "circuits" && (!selectedTask || ["digital-full-adder","digital-mux","digital-demorgan"].includes(selectedTask));
  const compatible = guideRoom && (circuitGuide || orderGuide || (room === "networks" && new URLSearchParams(path?.split("?")[1]).get("activity") === "gs-first-ping"));
  const courseSteps = lesson?.stepsEn?.length && lesson.stepsEn.length === lesson.steps?.length
    ? lesson.steps.map((step, i) => [step, lesson.stepsEn![i]] as const) : undefined;
  const hasGuide = Boolean(compatible || databaseSupplement || programWorkspace || (guideRoom && !courseSteps));
  const steps = !hasGuide && native ? courseSteps ?? observationSteps(room, selectedTask, caseView, kind === "free", kind === "notebook") : undefined;
  const guideKey = `av-beginner-guide/1/${room}`;
  const starterTask = (room === "circuits" || room === "database" || room === "networks") && {
    circuits: "digital-full-adder", database: "postgres-query-plan", networks: "network-transmission",
  }[room];
  const beginnerHref = starterTask ? `/experiments/room/${room}/${starterTask}?guide=1` : undefined;
  useEffect(() => {
    if (!hasGuide) return;
    if (kind === "free") {
      setGuideOpen(Boolean(openGuideOnMount));
      return;
    }
    try { setGuideOpen(Boolean(openGuideOnMount) || localStorage.getItem(guideKey) !== "dismissed"); }
    catch { setGuideOpen(true); }
  }, [hasGuide, guideKey, kind, openGuideOnMount]);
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
  useEffect(() => {
    if (!workspaceActive) return;
    const params = new URLSearchParams(window.location.search);
    const snapshotId = params.get("snapshot");
    if (!snapshotId || restoredSnapshotIdRef.current === snapshotId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/experiments/snapshots?id=${encodeURIComponent(snapshotId)}`, { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { snapshot?: ExperimentSnapshot };
        const snap = data.snapshot;
        if (!snap || cancelled) return;
        restoredSnapshotIdRef.current = snapshotId;
        setRestoredSnapshot({ id: snap.id, title: snap.title, status: "restoring" });
        const fields = snap.fields ?? {};
        let applied = false;

        if (room === "database" && !path) {
          const targetSql = (fields.draft || fields.lastSql || "").trim();
          if (targetSql) {
            const shouldRun = Boolean(fields.lastSql && /^\s*(?:SELECT|EXPLAIN)\b/i.test(targetSql));
            applied = await waitUntil(async () => {
              if (!sqlRestore.current) return false;
              await sqlRestore.current(targetSql, shouldRun);
              return true;
            });
          }
        } else if (programWorkspace) {
          let parsedPractice: { language?: "python" | "c" | "cpp"; drafts?: Record<"python" | "c" | "cpp", string>; stdin?: string } | null = null;
          if (fields.__practiceState) {
            try { parsedPractice = JSON.parse(fields.__practiceState); } catch { /* ignore */ }
          }
          const lang = (parsedPractice?.language ?? fields.language) as "python" | "c" | "cpp" | undefined;
          const code = fields.source;
          if (parsedPractice?.drafts || code) {
            applied = await waitUntil(() => {
              if (!program.current?.restoreState) return false;
              program.current.restoreState({
                language: lang,
                drafts: parsedPractice?.drafts,
                code: parsedPractice?.drafts ? undefined : code,
                stdin: parsedPractice?.stdin,
              });
              return true;
            });
          }
        } else if (caseView === "paging" && fields.processes) {
          try {
            const parsed = JSON.parse(fields.processes) as { references?: number[]; frameCount?: number };
            const cursorMatch = /^(\d+)\//.exec(fields.playback ?? "");
            applied = await waitUntil(() => {
              if (!pageControl.current) return false;
              pageControl.current({
                references: parsed.references,
                frameCount: parsed.frameCount,
                cursor: cursorMatch ? Number(cursorMatch[1]) : undefined,
              });
              return true;
            });
          } catch { /* ignore */ }
        } else if (fields.__practiceState && path) {
          try {
            const practiceData = JSON.parse(fields.__practiceState);
            applied = await waitUntil(async () => {
              const adapter = practiceAdapter();
              if (!adapter) return false;
              await adapter.restore(practiceData);
              return true;
            }, 7000);
          } catch { /* ignore */ }
        }

        if (!cancelled) {
          setRestoredSnapshot({ id: snap.id, title: snap.title, status: applied ? "restored" : "partial" });
        }
      } catch {
        // Leave workspace usable even if snapshot fetch fails.
      }
    })();
    return () => { cancelled = true; };
  }, [caseView, path, programWorkspace, room, waitUntil, workspaceActive]);

  const saveCurrentSnapshot = useCallback(async (source: "room" | "counterexample") => {
    if (savingSnapshot) return;
    setSavingSnapshot(true);
    setSavedSnapshot(null);
    setSnapshotError(null);
    try {
      const obs = await observe().catch(() => ({ summary: "", fields: {} as Record<string, string> }));
      const fields: Record<string, string> = { ...(obs.fields ?? {}) };
      const adapter = practiceAdapter();
      if (adapter) {
        try {
          const state = await adapter.read();
          const serialized = JSON.stringify(state);
          if (serialized && serialized.length <= 30000) {
            fields.__practiceState = serialized;
          }
        } catch {
          // Non-practice workspaces still persist observation fields.
        }
      }
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("snapshot");
      const restoreHref = cleanUrl.pathname + cleanUrl.search;
      const baseTitle = lesson?.title ? `${name} · ${lesson.title}` : `${name}实验快照`;
      const res = await fetch("/api/experiments/snapshots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source,
          space: room,
          task: selectedTask ?? task,
          topicId: topic,
          language,
          title: source === "counterexample" ? `反例验证 · ${baseTitle}` : baseTitle,
          summary: "summary" in obs ? obs.summary : "",
          fields,
          environment: { runtime: nativeName || `${name}工作台` },
          restoreHref,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSavedSnapshot({ reportHref: data.reportHref, compareHref: data.compareHref });
      } else {
        setSnapshotError(language === "en" ? "Could not save snapshot. Please try again." : "快照保存失败，请稍后重试。");
      }
    } catch {
      setSnapshotError(language === "en" ? "Network error while saving snapshot." : "网络异常，快照未能保存。");
    } finally {
      setSavingSnapshot(false);
    }
  }, [language, lesson?.title, name, nativeName, observe, room, savingSnapshot, selectedTask, task, topic]);

  const overview = (lesson && !task) || steps ? <div className="workbench-overview-stack">
    <div className="workbench-overview-head">
      <h3>{lesson ? (en ? tasks.find(item => item.id === lesson.id)?.englishTitle : undefined) ?? lesson.title : nativeName}</h3>
      {lesson && <p className="workbench-overview-desc">{en ? lesson.englishDescription ?? nativeName : lesson.description}</p>}
      {(lesson?.reference || (lesson?.reference && src)) && (
        <div className="workbench-overview-links">
          {lesson?.reference && <a className="av-pill-btn av-pill-secondary" href={lesson.reference} target="_blank" rel="noreferrer">{en ? "Reference source ↗" : "参考源码 ↗"}</a>}
          {lesson?.reference && src && <button type="button" className="av-pill-btn av-pill-ghost" onClick={() => frame.current?.contentWindow?.location.replace(src)}>
            {en ? "Reset exercise" : "重置课例"}
          </button>}
        </div>
      )}
    </div>
    {((lesson && !courseSteps && !en && lesson.steps) || (courseSteps && hasGuide)) && (
      <section className="workbench-overview-card" aria-label={en ? "Procedure" : "操作步骤"}>
        <h4>{en ? "Recommended Steps" : "建议操作步骤"}</h4>
        {lesson && !courseSteps && !en && lesson.steps && <ol className="workbench-step-list">{lesson.steps.map((step) => <li key={step}>{step}</li>)}</ol>}
        {courseSteps && hasGuide && <ol className="workbench-step-list">{courseSteps.map(step => <li key={step[0]}>{step[en ? 1 : 0]}</li>)}</ol>}
      </section>
    )}
    {steps && <section className="workbench-observe-guide" aria-label={en ? "Observation guide" : "观察引导"}>
      <div className="workbench-observe-head">
        <h4>{en ? "Observation Guide" : "观察引导"}</h4>
        <span className="workbench-observe-badge">{readingStep + 1} / {steps.length}</span>
      </div>
      <div className="workbench-observe-progress" aria-hidden="true">
        <span style={{ width: `${((readingStep + 1) / steps.length) * 100}%` }} />
      </div>
      <p className="workbench-observe-text" aria-live="polite">{steps[readingStep][en ? 1 : 0]}</p>
      <div className="workbench-observe-actions">
        <button type="button" className="av-pill-btn av-pill-secondary" disabled={!readingStep} onClick={() => setReadingStep(readingStep - 1)}>{en ? "Previous" : "上一步"}</button>
        <button type="button" className="av-pill-btn av-pill-primary" disabled={readingStep === steps.length - 1} onClick={() => setReadingStep(readingStep + 1)}>{en ? "Next" : "下一步"}</button>
        <button type="button" className="av-pill-btn av-pill-ghost" onClick={() => setReadingStep(0)}>{en ? "Restart" : "重新开始"}</button>
        <button type="button" className="av-pill-btn av-pill-secondary" onClick={() => closeOverlay()}>{en ? "Return to lab" : "回到实验"}</button>
      </div>
      <div className="workbench-observe-ask">
        <button type="button" className="av-pill-btn av-pill-secondary" onClick={() => {
          const instruction = steps[readingStep][en ? 1 : 0];
          setGuidePrompt({question: (en ? "Based on my current experiment, help me with this step: " : "结合我当前的实验状态，解释这一步。") + instruction});
          showOverlay("tutor");
        }}>{en ? "Ask Arlo about this step" : "向助教问这一步"}</button>
      </div>
    </section>}
    {lesson?.limited && <p className="workbench-overview-note" role="status">{room === "database"
      ? en ? "The workspace has one connection. Multi-connection experiments are pending." : "当前仅有单连接。多连接实验待接入。"
      : en ? "Build your topology on the canvas. This task has no preset yet." : "请在画布上搭建拓扑。此任务暂无预设。"}</p>}
  </div> : undefined;
  return (
    <main ref={shell} className="professional-room" lang={en ? "en" : "zh-CN"} onClickCapture={followInternal}>
      <RoomToolbar room={room} name={name} path={path} language={language} hydrated={hydrated} kind={kind}
        practiceFiles={kind === "free" && room !== "database" && room !== "networks"
          ? <PracticeFiles room={room} inquiry={inquiry} language={language} adapter={practiceAdapter} /> : undefined}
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
        } } : steps ? {label: guideLabels.open, open: panel?.label === "overview", toggle: () => {
          if (panel?.label === "overview") closeOverlay(); else showOverlay({label:"overview"});
        }} : undefined}
        snapshot={{
          saving: savingSnapshot,
          onSave: () => void saveCurrentSnapshot("room"),
        }}
        tutorOpen={open} tutor={native || task ? (event) => {
          if (open) closeOverlay();
          else { lastPanelTrigger.current = event.currentTarget; showOverlay("tutor"); }
        } : undefined} />
      <CounterexampleBanner
        room={room}
        onDiagnose={(question) => {
          setGuidePrompt({ question });
          showOverlay("tutor");
        }}
        onSaveSnapshot={() => void saveCurrentSnapshot("counterexample")}
        onApplyPayload={applyCounterexamplePayload}
      />
      {restoredSnapshot && (
        <div
          role="status"
          data-restored-snapshot-banner={restoredSnapshot.id}
          data-restore-status={restoredSnapshot.status}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            padding: "8px 18px",
            borderBottom: "1px solid #2f4b3c",
            background: "#131a16",
            color: "#e6f4ec",
            fontSize: 13,
          }}
        >
          <span>
            {restoredSnapshot.status === "restoring"
              ? (en ? `Restoring: ${restoredSnapshot.title}...` : `正在恢复快照：${restoredSnapshot.title}…`)
              : restoredSnapshot.status === "restored"
                ? (en ? `Restored: ${restoredSnapshot.title}` : `已恢复快照：${restoredSnapshot.title}`)
                : (en ? `Opened snapshot workspace: ${restoredSnapshot.title}` : `已定位至快照环境：${restoredSnapshot.title}`)}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 14 }}>
            <Link href={`/experiments/snapshots/${restoredSnapshot.id}`} style={{ textDecoration: "underline", textUnderlineOffset: 4 }}>
              {en ? "Snapshot Report ↗" : "查看快照报告 ↗"}
            </Link>
            <button
              type="button"
              onClick={() => setRestoredSnapshot(null)}
              style={{ background: "none", border: 0, color: "#9eb8a9", cursor: "pointer", padding: 0 }}
            >
              ×
            </button>
          </span>
        </div>
      )}
      {savedSnapshot && (
        <div
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            padding: "8px 18px",
            borderBottom: "1px solid #2b2b2b",
            background: "#161616",
            color: "#ededed",
            fontSize: 13,
          }}
        >
          <span>{en ? "Snapshot saved." : "快照已保存。"}</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 14 }}>
            <Link href={savedSnapshot.reportHref} style={{ textDecoration: "underline", textUnderlineOffset: 4 }}>
              {en ? "View Report ↗" : "查看报告 ↗"}
            </Link>
            <Link href={savedSnapshot.compareHref} style={{ textDecoration: "underline", textUnderlineOffset: 4 }}>
              {en ? "Compare ↗" : "去对比 ↗"}
            </Link>
            <button
              type="button"
              onClick={() => setSavedSnapshot(null)}
              style={{ background: "none", border: 0, color: "#a3a3a3", cursor: "pointer", padding: 0 }}
            >
              ×
            </button>
          </span>
        </div>
      )}
      {snapshotError && (
        <div
          role="alert"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            padding: "8px 16px",
            borderBottom: "1px solid #3f1d1d",
            background: "#221212",
            color: "#fca5a5",
            fontSize: 13,
          }}
        >
          <span>{snapshotError}</span>
          <button
            type="button"
            onClick={() => setSnapshotError(null)}
            style={{ background: "none", border: 0, color: "#fca5a5", cursor: "pointer", padding: 0 }}
          >
            ×
          </button>
        </div>
      )}
      {theme && <section className="room-inquiry" data-inquiry={theme.id}>
        <label>{en ? "Inquiry topic" : "探究主题"}
          <select value={theme.id} onChange={event => {
            const href = inquiryHref(room, event.target.value);
            if (navigateWorkspace) navigateWorkspace(href); else window.location.assign(href);
          }}>
            {themes.map(item => <option key={item.id} value={item.id}>{item.title[en ? 1 : 0]}</option>)}
          </select>
        </label>
        <span>{theme.prompt[en ? 1 : 0]}</span>
        {room === "compiler" && <small>{en ? "Esprima JavaScript · static analysis only" : "仅解析 Esprima 支持的 JS。图中展示静态关系。"}</small>}
      </section>}
      <div className="room-surface" data-lesson={lesson?.id} data-migration={lesson ? lesson.limited ? "workspace" : native ? "native" : "pending" : undefined}>
        {compatible && guideRoom && <RoomGuide active={guideOpen} visible={workspaceActive && !panel} frame={frame} room={guideRoom} language={language} read={readGuide} clear={clearGuide}
          close={() => { setGuideOpen(false); rememberGuide(); }} complete={rememberGuide}
          help={(question, context) => { setGuidePrompt({ question, context }); showOverlay("tutor"); }}
          register={registerGuide}
          load={(kind) => sqlGuide.current?.loadExample(kind)} />}
        {!programWorkspace && !compatible && hasGuide && guideOpen && beginnerHref && <section id="beginner-guide" className="room-guide" aria-label={guideLabels.title}>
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
        ) : programWorkspace ? (
          <ProgramWorkbench active={workspaceActive} language={language} lesson={selectedTask ?? theme?.program} guide={guideOpen} closeGuide={() => { setGuideOpen(false); rememberGuide(); }} adapter={program} practice={kind === "free" ? practice : undefined} />
        ) : kind === "free" && room === "graphics" ? (
          <FreeRenderStudio language={language} active={workspaceActive} observation={observation} practice={practice} />
        ) : caseView === "render-studio" ? (
          <RenderStudio lesson={selectedTask} language={language} observation={observation} active={workspaceActive} />
        ) : caseView === "render-advanced" ? (
          <AdvancedRenderStudio lesson={selectedTask} language={language} observation={observation} active={workspaceActive} />
        ) : caseView === "clocks" ? (
          <ClockWorkbench key={selectedTask} lesson={selectedTask} language={language} concurrent={selectedTask === "message-concurrency"} reordered={selectedTask === "message-delivery-order"} relay={selectedTask === "message-relay-causality"} observation={observation} />
        ) : caseView === "cyk" ? (
          <CykWorkbench language={language} observation={observation} />
        ) : caseView === "paging" ? (
          <PageWorkbench key={selectedTask} lesson={selectedTask} language={language} observation={observation} controlRef={pageControl} />
        ) : caseView === "pathfinding" ? (
          <SearchPathsWorkbench language={language} observation={observation} />
        ) : caseView === "git-index" ? (
          <GitIndexWorkbench key={selectedTask} lesson={selectedTask} language={language} observation={observation} />
        ) : caseView === "regression" ? (
          <RegressionWorkbench language={language} lesson={selectedTask} observation={observation} />
        ) : caseView === "model" ? (
          <ModelWorkbench language={language} lesson={selectedTask} observation={observation} />
        ) : caseView === "model-inspect" ? (
          <ModelInspectionWorkbench language={language} lesson={selectedTask} observation={observation} />
        ) : caseView === "system-graph" ? (
          <SystemGraphWorkbench language={language} lesson={selectedTask} observation={observation} />
        ) : caseView === "resources" ? (
          <ResourceWorkbench key={selectedTask} lesson={selectedTask} language={language} observation={observation} />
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
          <DatabaseTerminal language={language} observationRef={sql} starterSql={starterSql} runRef={sqlRun} restoreRef={sqlRestore} lessonId={selectedTask} owner={databaseOwner} guideTools={compatible ? sqlGuide : undefined} free={kind === "free"} />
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
              inquiry={inquiry}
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
