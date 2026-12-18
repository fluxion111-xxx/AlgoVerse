export type SnapshotSource = "room" | "research" | "counterexample";

export type ExperimentSnapshot = {
  id: string;
  createdAt: string;
  title: string;
  source: SnapshotSource;
  space: string;
  task?: string;
  topicId?: string;
  runId?: string;
  language?: "zh" | "en";
  environment: {
    runtime: string;
    engineId?: string;
    engineVersion?: number;
  };
  summary: string;
  fields: Record<string, string>;
  restoreHref: string;
};

export type ReportSection = {
  heading: string;
  body: string;
};

export type ExperimentReport = {
  id: string;
  createdAt: string;
  title: string;
  model?: string;
  mode: "ai" | "deterministic";
  snapshots: ExperimentSnapshot[];
  purpose: string;
  analysis: string;
  conclusion: string;
  followUpQuestions: string[];
  markdown: string;
};

export const MAX_SNAPSHOT_BYTES = 128 * 1024;

export function sanitizeFieldMap(raw: unknown, maxEntries = 48, maxValueLen = 2000): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= maxEntries) break;
    const key = String(k).trim().slice(0, 80);
    if (!key) continue;
    const val = typeof v === "string" ? v : JSON.stringify(v);
    if (val === undefined) continue;
    const limit = key.startsWith("__") ? 32000 : maxValueLen;
    out[key] = val.slice(0, limit);
    count++;
  }
  return out;
}

export function visibleSnapshotFields(fields: Record<string, string>): [string, string][] {
  return Object.entries(fields).filter(([k]) => !k.startsWith("__"));
}
