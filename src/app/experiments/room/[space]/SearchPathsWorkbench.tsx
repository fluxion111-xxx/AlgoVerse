"use client";

import { useEffect, useMemo, useState, type RefObject } from "react";
import { PathfindingMapEditor, PathfindingMapView } from "@/components/PathfindingWorkbench";
import { START, GOAL, initialWalls, comparePathfinding } from "@/lib/pathfinding";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import "../../experiments.css";
import "./search-paths.css";

const starter = { start: START, goal: GOAL, walls: initialWalls as readonly number[] };
const named = { dijkstra: "Dijkstra", astar: "A*" } as const;
const methods = ["dijkstra", "astar"] as const;
const copy = {
  zh: { title: "Dijkstra 与 A* 寻路", detail: "在同一张图上比较访问顺序。", costs: "直走成本 1。斜走成本 √2。", rule: "不能斜穿障碍拐角。", run: "运行双算法", edit: "编辑地图", compare: "观察搜索", reset: "重置地图",
    next: "下一步", prev: "上一步", auto: "自动播放", pause: "暂停", cursor: "搜索进度", visits: "已访问", distance: "路径成本", blocked: "无通路", model: "真实算法计算" },
  en: { title: "Dijkstra and A* search", detail: "Compare visit order on the same map.", costs: "Straight moves cost 1. Diagonal moves cost √2.", rule: "Diagonal moves cannot cut blocked corners.", run: "Run both algorithms", edit: "Edit the map", compare: "Inspect both searches", reset: "Reset map",
    next: "Next", prev: "Previous", auto: "Auto play", pause: "Pause", cursor: "Search progress", visits: "Visited", distance: "Path cost", blocked: "No path", model: "Algorithm computation" },
};

export function SearchPathsWorkbench({ language, observation }: {
  language: RoomLanguage; observation: RefObject<Record<string, string>>;
}) {
  const labels = copy[language];
  const [map, setMap] = useState(starter);
  const [ran, setRan] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [cursor, setCursor] = useState(0);
  const results = useMemo(() => ran ? comparePathfinding(map) : undefined, [map, ran]);
  const maxFrame = results ? Math.max(...methods.map(id => results[id].visited.length)) : 0;
  useEffect(() => {
    observation.current = { algorithm: "Dijkstra / A*", inputs: JSON.stringify(map),
      animation: `${cursor}/${maxFrame}`,
      ...(results && { commands: JSON.stringify(methods.map(id => {
        const result = results[id];
        const done = cursor >= result.visited.length;
        return { algorithm: named[id], visited: Math.min(cursor, result.visited.length), lastCell: result.visited[Math.min(cursor, result.visited.length) - 1],
          ...(done && { cost: result.pathLength, path: result.path }) };
      })) }) };
  }, [results, cursor, maxFrame, map, observation]);
  useEffect(() => {
    if (!playing) return;
    if (cursor >= maxFrame) { setPlaying(false); return; }
    const timer = setTimeout(() => setCursor(Math.min(maxFrame, cursor + Math.max(1, Math.floor(maxFrame / 140)))), 130);
    return () => clearTimeout(timer);
  }, [cursor, playing, maxFrame]);
  function reset(replacement: typeof starter) { setMap(replacement); setRan(false); setPlaying(false); setCursor(0); }
  function seek(step: number) { setPlaying(false); setCursor(step); }
  return <section className="search-paths" aria-label={labels.title} data-path-workbench>
    <section className="search-paths-stage">
      <p>{labels.model}</p><h2>{labels.title}</h2><p>{labels.detail}</p>
      {!results ? <PathfindingMapEditor map={map} en={language === "en"} onChange={setMap} /> :
        <div className="search-paths-results">{methods.map(id => {
          const result = results[id];
          const visits = result.visited.slice(0, cursor);
          const done = cursor >= result.visited.length;
          return <section key={id}><h3>{named[id]}</h3>
            <PathfindingMapView map={map} visits={visits} current={done ? undefined : visits.at(-1)} label={named[id]} path={done ? result.path : []} />
            <p>{labels.visits} <strong>{visits.length}</strong>{done && <> · {labels.distance} <strong>{result.pathLength?.toFixed(2) ?? labels.blocked}</strong></>}</p>
          </section>;
        })}</div>}
      {results && <div className="search-paths-playback">
        <button type="button" disabled={cursor === 0} onClick={() => seek(cursor - 1)}>{labels.prev}</button>
        <button type="button" disabled={cursor === maxFrame} onClick={() => seek(cursor + 1)}>{labels.next}</button>
        <button type="button" onClick={() => {if (!playing && cursor === maxFrame) setCursor(0); setPlaying(!playing);}}>{playing ? labels.pause : labels.auto}</button>
        <input type="range" min={0} max={maxFrame} value={cursor} aria-label={labels.cursor} onChange={event => seek(Number(event.target.value))} />
        <output>{cursor} / {maxFrame}</output>
      </div>}
    </section>
    <aside className="search-paths-controls">
      <p>{labels.costs}</p><p>{labels.rule}</p>
      <button type="button" onClick={() => { if (ran) reset(map); else { setRan(true); setCursor(1); } }}>{ran ? labels.edit : labels.run}</button>
      <button type="button" onClick={() => reset(starter)}>{labels.reset}</button>
    </aside>
  </section>;
}
