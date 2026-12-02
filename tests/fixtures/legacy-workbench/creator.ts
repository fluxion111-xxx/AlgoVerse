import { getExperimentEngine } from "@/lib/experimentEngines";
import { experimentEvidence } from "@/lib/experiments/evidence";
import { AIRequestError, type AICredentials } from "@/lib/server/aiProvider";
import { interpretCreatorRequest } from "@/lib/server/creatorAI";
import { createAIExperimentSession, getExperimentRun, getExperimentWorkflow, saveWorkflowRevision } from "@/lib/server/experimentRecords";
import type { CreatorTurn } from "@/lib/experimentCreator";

type Context = { runId?: string; sessionId?: string; revision?: number; history?: CreatorTurn[] };

// Seed the older workflow shape using its original parser and storage primitives.
export async function replayLegacyPlan(question: string, context: Context, credentials: AICredentials) {
  const record = context.sessionId ? await getExperimentWorkflow(context.sessionId) : null;
  if (context.sessionId && !record) throw new AIRequestError("未知会话", 404);
  if (record && context.revision !== undefined && context.revision !== record.revision) throw new AIRequestError("记录已更新", 409);
  const run = context.runId ? await getExperimentRun(context.runId) : null;
  if (context.runId && (!run || run.session.id !== record?.id)) throw new AIRequestError("未知运行", 404);
  const previous = run?.session ?? record?.plan ?? record?.previousPlan;
  const current = previous && { engine: previous.engineId, version: previous.engineVersion, question: previous.question,
    config: previous.config, ...(run && { metrics: experimentEvidence(run.results) }) };
  const { result, model } = await interpretCreatorRequest({ question, history: context.history ?? [] }, current ?? null, credentials);
  if ("answer" in result) {
    const alternative = getExperimentEngine(result.recommend);
    return { status: "answer", httpStatus: 200, intent: result.intent, answer: result.answer,
      ...(alternative && { alternatives: [{ title: alternative.creator.title, href: alternative.route }] }) };
  }
  let id = record?.id;
  if (record) {
    const revision = await saveWorkflowRevision(record.id, record.revision, question, {
      engineId: result.engineId, engineVersion: result.version, config: result.config, source: { type: "creator", model, intent: result.intent },
    });
    if (revision === null) throw new AIRequestError("记录已更新", 409);
  } else {
    id = (await createAIExperimentSession(question, result.engineId, result.version, result.config, model, result.intent)).id;
  }
  return { status: "ready", httpStatus: 201, sessionId: id };
}
