import type { ExperimentRun } from "../server/experimentRecords";
import type { RuntimeRun } from "../runtimeTrial";
import { adaptEvidenceRun } from "./runEvidence";
import { evidencePositionToken } from "./evidencePosition";
import { keyframeCandidates, evidenceSnapshot } from "./keyframeEvidence";

// Both the assistant and the workbench resolve frame IDs from the owner's saved run.
export function labFrames(run: ExperimentRun | RuntimeRun) {
  if ("trial" in run) {
    return run.trial.steps.map((current, i) => ({
      id: "step:runtime:" + (i + 1), label: "第 " + (i + 1) + " 步",
      data: { columns: run.trial.columns, previous: run.trial.steps[i - 1], current },
    }));
  }
  const data = { id: run.id, sessionId: run.session.id, tool: run.session.engineId,
    version: run.session.engineVersion, config: run.session.config, results: run.results };
  const adapted = adaptEvidenceRun(run.session.id, { ...data, metrics: {}, completedAt: run.completedAt }, data);
  if (!adapted) return [];
  return keyframeCandidates(adapted).flatMap(({ reference, label }) => {
    const data = evidenceSnapshot(adapted, reference);
    return data ? [{ id: evidencePositionToken(reference.position), label, data }] : [];
  });
}
