"use client";
import { roomCopy } from "./roomCopy";
import Link from "next/link";
import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { DatabaseTerminal } from "./DatabaseTerminal";
import type { RoomObservation } from "@/lib/experiments/roomObservation";
import { observeNativeRoom } from "@/lib/experiments/roomChannel";
import { RoomTutor } from "./RoomTutor";
import {
  readRoomLanguage,
  saveRoomLanguage,
  type RoomLanguage,
} from "@/lib/experiments/roomLanguage";
import { TaskObservation } from "@/lib/experiments/taskObservation";
import { CourseLanguage } from "../../lab/[id]/CourseLanguage";
import { englishTasks } from "./taskNames";
export type Language = RoomLanguage;
type Props = {
  room: string;
  name: string;
  path?: string;
  reading?: string;
  task?: string;
  selectedTask?: string;
  topic?: string;
  nativeName: string;
  exploreHref?: string;
  guidedHref?: string;
  children?: ReactNode;
  tasks: { id: string; title: string; href: string }[];
  initialLanguage: Language;
};
export function RoomShell({
  room,
  name,
  path,
  reading,
  task,
  selectedTask,
  topic,
  nativeName,
  exploreHref,
  guidedHref,
  children,
  tasks,
  initialLanguage,
}: Props) {
  const [hydrated, ready] = useState(false);
  const [language, setLanguage] = useState(initialLanguage),
    [open, setOpen] = useState(false),
    [visited, setVisited] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null),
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
    return url.pathname + url.search;
  });
  useEffect(() => {
    ready(true);
    setLanguage(readRoomLanguage());
  }, []);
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
    if (room === "database") {
      const editable = document.querySelector(".classroom-repl .cm-content");
      return {
        room,
        fields: {
          ...sql.current,
          draft: Array.from(
            editable?.querySelectorAll(".cm-line") ?? [],
            (line) => line.textContent,
          )
            .join("\n")
            .slice(0, 2048),
        },
      };
    }
    const target = frame.current?.contentWindow;
    if (!target) throw Error();
    return observeNativeRoom(target, room);
  }, [room, task]);
  return (
    <main className="professional-room" lang={en ? "en" : "zh-CN"}>
      <nav className="room-tools" aria-label={copy.laboratoryTools}>
        <Link href="/experiments">{copy.experimentCenter}</Link>
        <strong>{en ? (roomCopy.en.rooms[room] ?? name) : name}</strong>
        {reading && <Link href={reading}>{copy.relatedTopic}</Link>}
        <Link href="/experiments/compare">{copy.records}</Link>
        {exploreHref && <Link href={exploreHref}>{copy.freePractice}</Link>}
        {guidedHref && <Link href={guidedHref}>{copy.backToCourseTask}</Link>}
        <details>
          <summary>{copy.courseTasks}</summary>
          <div>
            {tasks.map((t) => (
              <Link
                key={t.id}
                data-task={t.id}
                href={t.href}
                aria-current={t.id === selectedTask ? "page" : undefined}
              >
                {en ? (englishTasks[t.id] ?? t.title) : t.title}
              </Link>
            ))}
            {path && (
              <a href={"/professional/" + path.split("/")[0] + "/SOURCE.txt"}>
                {copy.sourceAndVersion}
              </a>
            )}
            {room === "networks" && (
              <a
                href="/professional/networks/corresponding-source.zip"
                download
              >
                {copy.downloadSource}
              </a>
            )}
          </div>
        </details>
        <select
          disabled={!hydrated}
          aria-label="Language / 语言"
          value={language}
          onChange={(e) => change(e.target.value as Language)}
        >
          <option value="zh">简体中文</option>
          <option value="en">English</option>
        </select>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="room-tutor"
          onClick={() => {
            setVisited(true);
            setOpen(!open);
          }}
        >
          {copy.aiTutor}
        </button>
      </nav>
      <div className="room-surface">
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
        ) : (
          <DatabaseTerminal language={language} observationRef={sql} />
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
              close={() => setOpen(false)}
            />
          </div>
        )}
      </div>
    </main>
  );
}
