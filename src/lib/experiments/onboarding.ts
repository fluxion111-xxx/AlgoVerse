import { guidePlan, guideSelect } from "../../../public/lab-runtime/sql-studio.mjs";

export type GuidedRoom = "circuits" | "database" | "networks";
export type GuideLanguage = "zh" | "en";

export const guideSteps = {
  circuits: ["input", "output", "wire", "signal", "verify"],
  database: ["browse", "query", "baseline", "index", "compare"],
  networks: ["device", "link", "address", "send", "receive"],
} as const;

export type GuideStep = (typeof guideSteps)[GuidedRoom][number];
export type GuideContext = { step: GuideStep; canExecute: boolean; issue?: string };
export function isGuideStep(room: string, step: unknown): step is GuideStep {
  return typeof step === "string" && Object.hasOwn(guideSteps, room) && (guideSteps[room as GuidedRoom] as readonly string[]).includes(step);
}
export type GuideTarget = { step: GuideStep | "clear"; highlight?: GuideStep | "clear"; input?: number; output?: number; node?: number };
export type GuideRect = { left: number; top: number; width: number; height: number };

type CircuitPart = { id: number; value?: number };
export type CircuitGuideSample = {
  room: "circuits"; ready: boolean; inputs: CircuitPart[]; outputs: CircuitPart[];
  connected: boolean; error?: string;
};
export type GuidePlan = { id: string; nodes: string[]; milliseconds: number | null; indexedBeforeRun: boolean };
export type DatabaseGuideSample = {
  room: "database"; ready: boolean; sample: boolean; view: string; browsing: boolean;
  queryRows?: number; bucketIndex: boolean; plan?: GuidePlan; error?: string;
};
export type NetworkGuideSample = {
  room: "networks"; ready: boolean; nodes: number[]; linked: boolean; addressed: boolean;
  pending: boolean; viewing: boolean; suggestedIp?: string; invalidAddress?: boolean; error?: string;
  probe?: { sent: number; received: number; averageRttMs: number | null };
};
export type NativeGuideSample = (CircuitGuideSample | NetworkGuideSample) & { anchors?: GuideRect[] };
export type GuideSample = NativeGuideSample | DatabaseGuideSample;
export type DatabaseGuideTools = {
  read: () => DatabaseGuideSample;
  loadExample: (kind: "query" | "plan") => void;
  execute: (step: GuideStep) => Promise<void>;
};

export const beginnerSelect = guideSelect;
export const beginnerExplain = "EXPLAIN ANALYZE " + beginnerSelect;
export const beginnerPlanSql = guidePlan;
export const beginnerProbe = "ping -c 2 192.168.1.20";

export function isBeginnerSelect(sql: string) {
  return /^\s*SELECT\s+id\s+FROM\s+orders\s+WHERE\s+bucket\s*=\s*3\s*;?\s*$/i.test(sql);
}

export function isBeginnerExplain(sql: string) {
  const select = sql.replace(/^\s*EXPLAIN\s*(?:ANALYZE\s+|\([^)]*\)\s*)/i, "");
  return select !== sql && isBeginnerSelect(select);
}

export function readBeginnerPlan(sql: string, value: unknown, indexedBeforeRun: boolean): GuidePlan | undefined {
  if (!isBeginnerExplain(sql) || !Array.isArray(value)) return;
  const result: unknown = value[0];
  if (!result || typeof result !== "object") return;
  const root = result as { Plan?: unknown; "Execution Time"?: number };
  const nodes: string[] = [];
  function visit(node: unknown) {
    if (!node || typeof node !== "object" || nodes.length >= 20) return;
    const value = node as { "Node Type"?: string; Plans?: unknown[] };
    if (typeof value["Node Type"] === "string") nodes.push(value["Node Type"]);
    if (Array.isArray(value.Plans)) for (const child of value.Plans) visit(child);
  }
  visit(root.Plan);
  if (!nodes.length) return;
  return { id: crypto.randomUUID(), nodes, milliseconds: typeof root["Execution Time"] === "number" ? root["Execution Time"] : null, indexedBeforeRun };
}

export type GuideProgress = {
  position: number;
  initial: number[];
  input?: number;
  output?: number;
  node?: number;
  baselineSignal?: number;
  toggledSignal?: number;
  queryRows?: number;
  baselinePlan?: GuidePlan;
  finalPlan?: GuidePlan;
  probe?: NetworkGuideSample["probe"];
};

export function startGuide(sample: GuideSample): GuideProgress {
  return {
    position: 0,
    initial: sample.room === "circuits" ? [...sample.inputs, ...sample.outputs].map(({ id }) => id) : sample.room === "networks" ? sample.nodes : [],
  };
}

// Progress comes from engine evidence. A control's highlight or click alone never passes a step.
export function advanceGuide(progress: GuideProgress, sample: GuideSample) {
  const step = guideSteps[sample.room][progress.position];
  const next = (patch: Partial<GuideProgress> = {}) => ({ ...progress, ...patch, position: progress.position + 1 });
  if (!sample.ready || !step) return progress;
  if (sample.room === "circuits") {
    const input = sample.inputs.find((pin) => pin.id === progress.input);
    const output = sample.outputs.find((pin) => pin.id === progress.output);
    if (progress.input !== undefined && !input) return { position: 0, initial: progress.initial };
    if (progress.output !== undefined && !output) return { ...progress, position: 1, output: undefined, baselineSignal: undefined, toggledSignal: undefined };
    if (step === "input") {
      const added = sample.inputs.find((pin) => !progress.initial.includes(pin.id));
      if (added) return next({ input: added.id });
    }
    if (step === "output") {
      const added = sample.outputs.find((pin) => !progress.initial.includes(pin.id));
      if (added) return next({ output: added.id });
    }
    if (step === "wire" && sample.connected && input?.value !== undefined) return next({ baselineSignal: input.value });
    if ((step === "signal" || step === "verify") && !sample.connected) return { ...progress, position: 2 };
    if (step === "signal" && input?.value !== undefined && input.value !== progress.baselineSignal && input.value === output?.value) {
      return next({ toggledSignal: input.value });
    }
    if (step === "verify" && input?.value === progress.baselineSignal && input?.value === output?.value) return next();
  } else if (sample.room === "database") {
    if (!sample.sample) return progress.position ? { position: 0, initial: [] } : progress;
    if (step === "browse" && sample.browsing) return next();
    if (step === "query" && sample.queryRows !== undefined) return next({ queryRows: sample.queryRows });
    if (step === "baseline" && sample.view === "plan" && sample.plan?.milliseconds != null && !sample.plan.indexedBeforeRun) return next({ baselinePlan: sample.plan });
    if (step === "index" && sample.bucketIndex) return next();
    if (step === "compare" && sample.view === "plan" && sample.plan?.id !== progress.baselinePlan?.id && sample.plan?.milliseconds != null && sample.plan.indexedBeforeRun && sample.plan.nodes.some((node) => /Index/.test(node))) {
      return next({ finalPlan: sample.plan });
    }
  } else {
    if (progress.node !== undefined && !sample.nodes.includes(progress.node)) return { position: 0, initial: progress.initial };
    if (step === "device") {
      const added = sample.nodes.find((node) => !progress.initial.includes(node));
      if (added !== undefined) return next({ node: added });
    }
    if (step === "link" && sample.linked) return next();
    if (progress.position > 1 && !sample.linked) return { ...progress, position: 1 };
    if (step === "address" && sample.addressed) return next();
    if (progress.position > 2 && !sample.addressed) return { ...progress, position: 2 };
    if (step === "send" && (sample.pending || sample.probe)) return next();
    if (step === "receive" && sample.viewing && sample.probe?.received) return next({ probe: sample.probe });
  }
  return progress;
}
