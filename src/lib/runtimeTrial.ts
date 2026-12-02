export {studioTasks as runtimeLabs} from "./labTasks/index";

export type RuntimeTrial = {
  parameters: Record<string, string | number | boolean>;
  metrics: Record<string, string | number>;
  steps: string[][];
  columns: string[];
  runtimeVersion: string;
  hypothesis?: string;
};
export type RuntimeRun = {
  format: "runtime-trial-v1";
  verified?: true;
  id: string;
  experimentId: string;
  completedAt: string;
  topicId?: string;
  trial: RuntimeTrial;
};
function smallRecord(value: unknown, booleans: boolean) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  return entries.length > 0 && entries.length <= 32 && entries.every(([key, v]) =>
    key.length > 0 && key.length <= 96 && !["__proto__", "constructor", "prototype"].includes(key) &&
    ((typeof v === "string" && v.length <= 2048) || Number.isFinite(v) || (booleans && typeof v === "boolean")));
}
export function isRuntimeTrial(value: unknown): value is RuntimeTrial {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<RuntimeTrial>;
  return Object.keys(v).every(k => ["runtimeVersion", "columns", "steps", "metrics", "parameters", "hypothesis"].includes(k)) &&
    typeof v.runtimeVersion === "string" && v.runtimeVersion.length > 0 && v.runtimeVersion.length <= 160 &&
    (v.hypothesis === undefined || (typeof v.hypothesis === "string" && v.hypothesis.length <= 300)) &&
    smallRecord(v.parameters, true) && smallRecord(v.metrics, false) &&
    Array.isArray(v.columns) && v.columns.length > 0 && v.columns.length <= 24 && v.columns.every(x => typeof x === "string" && x.length <= 96) &&
    Array.isArray(v.steps) && v.steps.length <= 500 && v.steps.every(row => Array.isArray(row) && row.length === v.columns!.length &&
      row.every(x => typeof x === "string" && x.length <= 2048));
}
