import { isRuntimeTrial } from "@/lib/runtimeTrial";
import { getStudioTask } from "@/lib/labTasks/index";
import { parseNetlist } from "@/lib/labTasks/netlist";
import { canDraftStudioTask } from "@/lib/labDraft";
import { canExecuteStudioDraft } from "@/lib/experiments/studioExecution";
import { AIRequestError, aiErrorResponse, aiJson, asObject, assertAIRequestOrigin } from "@/lib/server/aiProvider";
import { getRuntimeRun, saveRuntimeRun } from "@/lib/server/experimentRecords";
import { validatedLabSource } from "@/lib/server/labDraft";
import { requireLibreChatTaskUser } from "@/lib/server/libreChatAI";
import { verifyStudioSource } from "@/lib/server/verifyStudioTrial";
import { containsPossibleAIKey } from "@/lib/aiSettings";

async function readDraftRequest(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new AIRequestError("请求格式有误。", 400);
  const decoder = new TextDecoder();
  let raw = "", bytes = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    bytes += part.value.length;
    if (bytes > 12000) {
      await reader.cancel();
      throw new AIRequestError("配置过长。", 413);
    }
    raw += decoder.decode(part.value, { stream: true });
  }
  const body = asObject(JSON.parse(raw + decoder.decode()));
  if (!body) throw new AIRequestError("请求格式有误。", 400);
  return body;
}

export async function POST(request: Request) {
  try {
    assertAIRequestOrigin(request);
    if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
      throw new AIRequestError("请求格式有误。", 415);
    }
    const body = await readDraftRequest(request);
    const task = typeof body.experimentId === "string" ? getStudioTask(body.experimentId) : undefined;
    if (!task || !canExecuteStudioDraft(task.space) || !canDraftStudioTask(task)) throw new AIRequestError("请在编辑器中运行。", 404);
    const { topicId, runId, hypothesis, controls } = body;
    if (body.confirmed !== true || typeof runId !== "string" || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(runId)
      || (topicId !== undefined && (typeof topicId !== "string" || !task.topicIds.includes(topicId)))
      || (hypothesis !== undefined && (typeof hypothesis !== "string" || hypothesis.length > 300 || containsPossibleAIKey(hypothesis)))) {
      throw new AIRequestError("请确认实验输入。", 400);
    }
    await requireLibreChatTaskUser();
    const source = validatedLabSource(task, body.source, true);
    if (!source) throw new AIRequestError("草稿未通过实验校验。", 422);
    let bits: string | undefined;
    if (task.space === "circuits") {
      const count = parseNetlist(source).nodes.filter(node => node.type === "Input").length;
      const input = asObject(controls)?.bits;
      if (typeof input !== "string" || !/^[01]{1,3}$/.test(input) || input.length !== count) {
        throw new AIRequestError("请核对输入开关数量。", 422);
      }
      bits = input;
    }
    const existing = await getRuntimeRun(runId);
    if (existing) {
      if (existing.experimentId !== task.id || existing.topicId !== topicId || !existing.verified
        || existing.trial.parameters.source !== source || existing.trial.parameters.bits !== bits || existing.trial.hypothesis !== hypothesis) {
        throw new AIRequestError("运行编号已经使用。", 409);
      }
      return aiJson({ runId: existing.id });
    }
    // The verifier reconstructs the trial solely from validated inputs for these three engines.
    let trial;
    try {
      trial = await verifyStudioSource(task, source, bits);
    } catch {
      throw new AIRequestError("引擎无法运行这组配置。", 422);
    }
    if (!trial || !isRuntimeTrial(trial)) throw new AIRequestError("引擎结果不完整。", 422);
    if (typeof hypothesis === "string") trial.hypothesis = hypothesis;
    const saved = await saveRuntimeRun(runId, task.id, topicId, trial, true);
    return aiJson({ runId: saved.id });
  } catch (error) {
    if (error instanceof SyntaxError) return aiJson({ message: "请求格式有误。" }, 400);
    return aiErrorResponse(error);
  }
}
