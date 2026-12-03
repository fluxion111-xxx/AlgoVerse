import type { RoomObservation } from "./roomObservation";
import { isGuideStep, type GuideStep } from "./onboarding";
import { parseTableSeed } from "../../../public/lab-runtime/database-operations.mjs";
import { isProgramLanguage, isProgramMode, type ProgramLanguage, type ProgramMode } from "./programRunner";

export type DatabaseSeed = {
  table: string;
  columns: { name: string; type: string }[];
  rows: (string | number | boolean | null)[][];
};
export type DatabaseCommand = { kind: "database-run"; sql: string } | ({ kind: "database-seed" } & DatabaseSeed);
export type ProgramCommand = { kind: "program"; language: ProgramLanguage; mode: ProgramMode | "edit"; source?: string };

export type LiveRoomCommand =
  | { kind: "guide-step"; step: GuideStep }
  | { kind: "circuit-run"; inputs: { index: number; value: number }[] }
  | DatabaseCommand
  | ProgramCommand
  | { kind: "network-run"; linkId: number; delayMs: number; lossPercent: number; probe?: { from: number; to: number } };

export type LiveRoomPlan = { purpose: string; command: LiveRoomCommand };

export type LiveRoomAdapter = {
  readState: () => Promise<RoomObservation>;
  execute: (command: LiveRoomCommand, expectedRevision: string) => Promise<RoomObservation>;
};

export const liveRoomInstructions = {
  programming: 'Use {"kind":"program","language":"python","mode":"run"} to run the current editor source. Match the observed language exactly (python, c, cpp). Use mode compile to check syntax, debug to take real source-level snapshots, edit to propose a replacement without running it. If changing the code, supply the full source as "source" (up to 2600 characters). Keep the existing input. Propose ordinary programming exercises only. The user reviews and confirms before the isolated local runner can execute.',
  circuits: 'Use {"kind":"circuit-run","inputs":[{"index":0,"value":1}]}. Use only the input indices and bit widths in controls. An empty inputs list reruns the current circuit.',
  database: 'For queries use {"kind":"database-run","sql":"SELECT COUNT(*) FROM orders"}. One read-only SELECT or EXPLAIN (optionally ANALYZE); use observed public tables and columns. To create practice data use {"kind":"database-seed","table":"sample","columns":[{"name":"amount","type":"integer"}],"rows":[[4],[7]]}. This creates a new public table with an automatic id. Never overwrite one. Use lowercase SQL identifiers and up to 12 fields, 50 short rows. Types: integer, numeric, text, boolean, date, timestamp, jsonb. No shell, filesystem or external connections.',
  networks: 'Use {"kind":"network-run","linkId":1,"delayMs":10,"lossPercent":5,"probe":{"from":1,"to":2}}. Both probe numbers must be different virtual hosts in the current topology. Without probe, run the events that are already queued. No external destinations or shell commands.',
} as const;

export type LiveRoom = keyof typeof liveRoomInstructions;
export function isLiveRoom(value: string): value is LiveRoom {
  return Object.hasOwn(liveRoomInstructions, value);
}

const resultFields = {
  programming: ["status", "lastOutput", "diagnostics", "line", "frames"],
  circuits: ["outputs"],
  database: ["lastSql", "rows", "returnedRows", "affectedRows"],
  networks: ["probes", "wireLosses", "counters", "checks", "time"],
} as const;

export function compareLiveResults(before: RoomObservation, after: RoomObservation) {
  if (before.room !== after.room || !isLiveRoom(after.room)) return [];
  return resultFields[after.room].flatMap((field) => {
    const previous = before.fields[field];
    const current = after.fields[field];
    return previous === current ? [] : [{ field, previous, current }];
  });
}

function object(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
}
const integer = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max;
const range = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max;

export function parseLiveRoomCommand(room: string, raw: unknown): LiveRoomCommand | null {
  const cmd = object(raw);
  if (!cmd) return null;
  if (cmd.kind === "guide-step" && isGuideStep(room, cmd.step)) return { kind: cmd.kind, step: cmd.step };
  if (room === "programming" && cmd.kind === "program" && isProgramLanguage(cmd.language) && (isProgramMode(cmd.mode) || cmd.mode === "edit")) {
    if (cmd.source === undefined) return cmd.mode === "edit" ? null : { kind: cmd.kind, language: cmd.language, mode: cmd.mode };
    if (typeof cmd.source !== "string" || !cmd.source.trim() || cmd.source.length > 2600 || cmd.source.includes("\0")) return null;
    return { kind: cmd.kind, language: cmd.language, mode: cmd.mode, source: cmd.source };
  }
  if (room === "circuits" && cmd.kind === "circuit-run" && Array.isArray(cmd.inputs) && cmd.inputs.length <= 16) {
    const inputs = [];
    const seen = new Set<number>();
    for (const item of cmd.inputs) {
      const pin = object(item);
      if (!pin || !integer(pin.index, 39) || !integer(pin.value, 0xffffffff) || seen.has(pin.index)) return null;
      seen.add(pin.index);
      inputs.push({ index: pin.index, value: pin.value });
    }
    return { kind: cmd.kind, inputs };
  }
  if (room === "database" && cmd.kind === "database-run" && typeof cmd.sql === "string" && cmd.sql.trim() && cmd.sql.length <= 2048) {
    return { kind: cmd.kind, sql: cmd.sql.trim() };
  }
  if (room === "database" && cmd.kind === "database-seed") {
    const seed = parseTableSeed(cmd) as DatabaseSeed | null;
    if (seed) return { kind: cmd.kind, ...seed };
  }
  if (room === "networks" && cmd.kind === "network-run" && integer(cmd.linkId, 0x7fffffff) && range(cmd.delayMs, 2000) && range(cmd.lossPercent, 100)) {
    const probe = object(cmd.probe);
    if (cmd.probe !== undefined && (!probe || !integer(probe.from, 0x7fffffff) || !integer(probe.to, 0x7fffffff) || probe.from === probe.to)) return null;
    return { kind: cmd.kind, linkId: cmd.linkId, delayMs: cmd.delayMs, lossPercent: cmd.lossPercent,
      ...(probe && { probe: { from: probe.from as number, to: probe.to as number } }) };
  }
  return null;
}
