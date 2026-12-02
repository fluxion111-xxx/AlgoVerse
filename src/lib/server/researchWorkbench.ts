import "server-only";
import { labDirectory, labHref } from "@/lib/experimentCatalog";
import { evidenceLabels, experimentEvidence } from "@/lib/experiments/evidence";
import type { AgentTask } from "@/lib/experimentAgent";
import { getExperimentRun } from "./experimentRecords";

export const researchBrowserLabs = new Set([
  "digital-full-adder", "digital-mux", "train-xor-activation", "train-fit-residual",
  "syntax-cyk-membership", "syntax-operator-tree", "code-recursive-stack",
]);

const resultLabel = (key: string) => Object.hasOwn(evidenceLabels, key) ? evidenceLabels[key] : key;

export function researchWorkspace(task: AgentTask) {
  const runPlan = labDirectory.find(lab => lab.id === (task.pending[0]?.tool ?? task.runs.at(-1)?.tool));
  return {
    id: task.id,
    title: runPlan?.title,
    revision: task.revision,
    phase: task.phase,
    goal: task.experimentGoal ?? task.goal,
    idea: task.plan[0],
    model: task.decisions.at(-1)?.model,
    plans: task.pending.map(call => ({
      id: call.id,
      config: call.config,
      href: labHref(call.tool) + "?" + new URLSearchParams({ research: task.id, proposal: call.id }),
    })),
    runs: task.runs.map(run => ({
      id: run.id,
      href: labHref(run.tool) + "?" + new URLSearchParams({ runId: run.id }) + "#run-results",
      config: run.config,
      metrics: Object.entries(run.metrics).map(([key, value]) => ({ label: resultLabel(key), value })),
    })),
  };
}

export type ResearchWorkspace = ReturnType<typeof researchWorkspace>;

// Recompute metrics from the owner-scoped persisted runs instead of trusting text or client samples.
export async function collectResearchEvidence(task: AgentTask) {
  const recent = task.runs.slice(-4);
  const snapshots = await Promise.all(recent.map(async (summary, index) => {
    const run = await getExperimentRun(summary.id);
    if (!run || run.session.source?.type !== "agent" || run.session.source.taskId !== task.id ||
      run.session.id !== summary.sessionId || run.session.engineId !== summary.tool ||
      run.session.engineVersion !== summary.version) throw new Error("Research evidence is missing");
    const round = task.runs.length - recent.length + index + 1;
    return {
      round,
      parameters: run.session.config,
      evidence: Object.entries(experimentEvidence(run.results)).map(([key, value]) => ({
        id: round + "." + key, label: resultLabel(key), value, round,
      })),
    };
  }));
  return snapshots;
}
