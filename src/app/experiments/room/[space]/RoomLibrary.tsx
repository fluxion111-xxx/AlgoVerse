"use client";

import { useEffect, useRef, useState } from "react";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";

export type RoomCatalogTask = {
  id: string;
  title: string;
  englishTitle?: string;
  href: string;
  description: string;
  englishDescription?: string;
  topics: { id: string; title: string; difficulty?: "基础" | "进阶" | "拓展" }[];
  language?: string;
  level?: "入门" | "基础" | "进阶";
  status: "execution" | "calculation" | "simulation" | "replay" | "limited" | "pending";
};

const copy = {
  zh: { title: "课例库", search: "搜索课例或知识点", levels: "难度", languages: "适用语言", all: "全部", empty: "没有符合条件的课例。",
    execution: "真实执行", calculation: "算法计算", simulation: "教学仿真", replay: "执行回放", limited: "部分可操作", pending: "待适配" },
  en: { title: "Case library", search: "Search cases or topics", levels: "Difficulty", languages: "Applicable language", all: "All", empty: "No matching cases.",
    execution: "Live execution", calculation: "Algorithm computation", simulation: "Teaching simulation", replay: "Recorded execution", limited: "Limited", pending: "Pending adaptation" },
};
const levels = { 基础: "Foundational", 进阶: "Intermediate", 拓展: "Extension" };
const programLevels = { 入门: "Beginner", 基础: "Foundational", 进阶: "Advanced" };
const normalize = (value: string) => value.normalize("NFKC").toLowerCase();
export const libraryTitle = (language: RoomLanguage) => copy[language].title;

export function RoomLibrary({ tasks, language, current, id, close }: {
  tasks: RoomCatalogTask[]; language: RoomLanguage; current?: string; id: string; close: () => void;
}) {
  const labels = copy[language];
  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [applicable, setApplicable] = useState("");
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { field.current?.focus(); }, []);
  const choices = [...new Set(tasks.flatMap(task => task.language ? [task.language] : []))];
  const terms = normalize(search).trim().split(/\s+/).filter(Boolean);
  const organized = tasks.some(task => task.level);
  const results = tasks.filter(task =>
    (!difficulty || (task.level ? task.level === difficulty : task.topics.some(topic => topic.difficulty === difficulty))) &&
    (!applicable || task.language === applicable) &&
    terms.every(term => normalize([task.id, task.title, task.englishTitle, task.description, task.englishDescription,
      ...task.topics.flatMap(topic => [topic.id, topic.title])].join(" ")).includes(term)),
  );

  return <section id={id} className="room-toolbar-menu room-library" aria-label={labels.title}>
    <div className="room-library-title"><strong>{labels.title}</strong><output aria-live="polite">{results.length} / {tasks.length}</output></div>
    <input ref={field} aria-label={labels.search} placeholder={labels.search} type="search" value={search} onChange={event => setSearch(event.target.value)} />
    <div className="room-library-filters">
      <label>{labels.levels}<select value={difficulty} onChange={event => setDifficulty(event.target.value)}><option value="">{labels.all}</option>
        {Object.entries(organized ? programLevels : levels).map(([key, name]) => <option key={key} value={key}>{language === "en" ? name : key}</option>)}</select></label>
      {choices.length > 0 && <label>{labels.languages}<select value={applicable} onChange={event => setApplicable(event.target.value)}><option value="">{labels.all}</option>
        {choices.map(value => <option key={value}>{value}</option>)}</select></label>}
    </div>
    {results.length ? <ul>{(organized ? [...results].sort((first, second) =>
      Object.keys(programLevels).indexOf(first.level ?? "进阶") - Object.keys(programLevels).indexOf(second.level ?? "进阶")) : results).map(task => <li key={task.id}>
      <a data-task={task.id} href={task.href} aria-current={current === task.id ? "page" : undefined} onClick={close}>
        <span><strong>{(language === "en" && task.englishTitle) || task.title}</strong>
          {language === "zh" && <small>{task.topics.slice(0, 2).map(topic => topic.title).join(" · ")}</small>}</span>
        <small>{task.level && ((language === "en" ? programLevels[task.level] : task.level) + " · ")}{labels[task.status]}</small>
      </a>
    </li>)}</ul> : <p>{labels.empty}</p>}
  </section>;
}
