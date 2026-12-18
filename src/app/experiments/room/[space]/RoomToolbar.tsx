"use client";

import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { WorkbenchIcon } from "@/components/experiments/WorkbenchIcon";
import { roomCopy } from "./roomCopy";
import { practiceName } from "@/lib/experiments/inquiryThemes";
import { RoomLibrary, libraryTitle, type RoomCatalogTask } from "./RoomLibrary";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";

export type WorkspaceKind = "course" | "free" | "notebook" | "tree" | "archive";

export function RoomToolbar({ room, name, path, language, hydrated, kind, tasks, selectedTask,
  exploreHref, guidedHref, databaseSupplement, change, previous, detailsOpen, details, guide, snapshot, tutorOpen, tutor, practiceFiles,
}: {
  room: string; name: string; path?: string; language: RoomLanguage; hydrated: boolean; kind: WorkspaceKind;
  tasks: RoomCatalogTask[]; selectedTask?: string;
  exploreHref?: string; guidedHref?: string; databaseSupplement?: { href: string; tree: boolean };
  change: (value: RoomLanguage) => void; previous?: () => void;
  detailsOpen: boolean; details: (event: MouseEvent<HTMLButtonElement>) => void;
  guide?: { label: string; open: boolean; toggle: () => void };
  snapshot?: { saving: boolean; onSave: () => void };
  tutorOpen: boolean; tutor?: (event: MouseEvent<HTMLButtonElement>) => void;
  practiceFiles?: ReactNode;
}) {
  const copy = roomCopy[language];
  const en = language === "en";
  const [menu, setMenu] = useState<"experiments" | "settings" | "library">();
  const pickerOpen = menu === "experiments" || menu === "library";
  const nav = useRef<HTMLElement>(null);
  const picker = useRef<HTMLButtonElement>(null);
  const settings = useRef<HTMLButtonElement>(null);
  const id = useId();
  const title = en ? roomCopy.en.rooms[room] ?? name : name;
  const activeTask = tasks.find((item) => item.id === selectedTask);
  const currentCourse = (en ? activeTask?.englishTitle : undefined) ?? activeTask?.title;
  const practiceTitle = practiceName(room, en);
  const current = kind === "free" ? practiceTitle : kind === "notebook" ? "Python Notebook"
    : kind === "archive" ? `${currentCourse ?? title} · ${en ? "Archive" : "历史实验"}`
    : kind === "tree" ? (en ? "B+ tree visualizer" : "B+ 树可视化") : currentCourse ?? title;
  const close = () => setMenu(undefined);

  useEffect(() => {
    if (!menu) return;
    function outside(event: PointerEvent) {
      const trigger = (event.target as Element).closest(".room-toolbar-disclosure");
      if (!trigger || !nav.current?.contains(trigger)) setMenu(undefined);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setMenu(undefined);
      (menu === "settings" ? settings : picker).current?.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);

  return <nav ref={nav} className="room-tools" aria-label={copy.laboratoryTools} data-room-toolbar>
    <div className="room-toolbar-left">
      <Link className="room-icon-control" href="/experiments" aria-label={copy.returnCenter} title={copy.returnCenter} onClick={close}>
        <WorkbenchIcon icon="layout-grid" width={17} />
      </Link>
      {previous && <button type="button" className="room-icon-control" title={copy.previousExperiment} aria-label={copy.previousExperiment}
        onClick={() => { close(); previous(); }}><WorkbenchIcon icon="arrow-left" width={17} /></button>}
      <div className="room-toolbar-disclosure room-toolbar-picker">
        <button type="button" ref={picker} data-workspace-switch className="room-picker-trigger" disabled={!hydrated} aria-label={`${copy.switchExperiment} · ${current}`}
          title={copy.switchExperiment} aria-expanded={pickerOpen} aria-controls={`${id}-${menu === "library" ? "library" : "experiments"}`}
          onClick={() => setMenu(pickerOpen ? undefined : "experiments")}>
          <span className="room-picker-context">{title}</span>
          <span className="room-picker-current">{current}</span>
          <WorkbenchIcon icon="chevron-down" width={15} />
        </button>
        {menu === "experiments" && <div className="room-toolbar-menu" id={`${id}-experiments`}>
          {(exploreHref || kind === "free" || room === "programming" || databaseSupplement || guidedHref) && <section aria-label={copy.workspace}>
            <h2>{copy.workspace}</h2>
            {(exploreHref || kind === "free") && <a href={exploreHref ?? `/experiments/room/${room}?mode=explore`} aria-current={kind === "free" ? "page" : undefined} onClick={close}>
              <span>{practiceTitle}</span>{kind === "free" && <WorkbenchIcon icon="check" width={15} />}</a>}
            {guidedHref && <a href={guidedHref} onClick={close}><span>{copy.backToCourseTask}</span></a>}
            {room === "programming" && <a href="/experiments/room/programming?mode=notebook" aria-current={kind === "notebook" ? "page" : undefined} onClick={close}>
              <span>Python Notebook</span>{kind === "notebook" && <WorkbenchIcon icon="check" width={15} />}</a>}
            {databaseSupplement && <a href={databaseSupplement.href} onClick={close}><span>{databaseSupplement.tree ? (en ? "B+ tree visualizer" : "B+ 树可视化") : (en ? "Database workbench" : "数据库工作台")}</span></a>}
          </section>}
          <button type="button" data-room-library className="room-library-trigger" aria-controls={`${id}-library`} onClick={() => setMenu("library")}>
            {libraryTitle(language)} <span>{tasks.length}</span>
          </button>
        </div>}
        {menu === "library" && <RoomLibrary tasks={tasks} language={language} current={kind === "course" ? selectedTask : undefined} id={`${id}-library`} close={close} />}
      </div>
    </div>
    <div className="room-toolbar-right">
      <button type="button" className="room-icon-control" data-room-details disabled={!hydrated} title={copy.experimentDetails} aria-label={copy.experimentDetails} aria-expanded={detailsOpen} onClick={(event) => { close(); details(event); }}>
        <WorkbenchIcon icon={detailsOpen ? "panel-right-close" : "panel-right-open"} width={17} />
      </button>
      <div className="room-toolbar-disclosure">
        <button type="button" ref={settings} className="room-icon-control" data-room-settings disabled={!hydrated} title={copy.settings} aria-label={copy.settings}
          aria-expanded={menu === "settings"} aria-controls={`${id}-settings`} onClick={() => setMenu(menu === "settings" ? undefined : "settings")}>
          <WorkbenchIcon icon="settings-2" width={17} />
        </button>
        {menu === "settings" && <div className="room-toolbar-menu room-settings-menu" id={`${id}-settings`}>
          <label><span>{copy.languageLabel}</span><select disabled={!hydrated} aria-label="Language / 语言" value={language} onChange={(event) => change(event.target.value as RoomLanguage)}>
            <option value="zh">简体中文</option><option value="en">English</option>
          </select></label>
          {path && <a href={path.startsWith("structures/") ? "/professional/structures/credits.html" : `/professional/${path.split("/")[0]}/SOURCE.txt`} target="_blank" rel="noreferrer" onClick={close}>{copy.sourceAndVersion}</a>}
          {room === "database" && !path && <a href="/professional/database-plan/SOURCE.txt" target="_blank" rel="noreferrer" onClick={close}>{copy.sourceAndVersion}</a>}
          {room === "graphics" && !path && <a href="/professional/camera-lab/SOURCE.txt" target="_blank" rel="noreferrer" onClick={close}>{copy.sourceAndVersion}</a>}
          {room === "networks" && <a href="/professional/networks/corresponding-source.zip" download onClick={close}>{copy.downloadSource}</a>}
          {practiceFiles}
        </div>}
      </div>
      {snapshot && <button type="button" className="room-icon-control" data-room-snapshot disabled={!hydrated || snapshot.saving}
        title={en ? "Save reproducible snapshot" : "保存可复现快照"} aria-label={en ? "Save reproducible snapshot" : "保存可复现快照"}
        onClick={() => { close(); snapshot.onSave(); }} style={{ width: "auto", paddingInline: 9, gap: 5, fontSize: 12 }}>
        <WorkbenchIcon icon="clipboard-list" width={15} /><span>{snapshot.saving ? (en ? "Saving…" : "保存中…") : (en ? "Snapshot" : "保存快照")}</span>
      </button>}
      {guide && <button type="button" className="room-icon-control" data-guide-launch disabled={!hydrated} title={guide.label} aria-label={guide.label} aria-expanded={guide.open}
        onClick={() => { close(); guide.toggle(); }}><WorkbenchIcon icon="circle-help" width={17} /></button>}
      {tutor && <button type="button" className="room-tutor-trigger" data-room-ai disabled={!hydrated} title={copy.aiTutor} aria-expanded={tutorOpen} aria-controls="room-tutor" onClick={(event) => { close(); tutor(event); }}>
        <WorkbenchIcon icon="sparkles" width={15} /><span>{copy.aiTutor}</span>
      </button>}
    </div>
  </nav>;
}
