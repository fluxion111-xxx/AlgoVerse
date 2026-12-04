import "server-only";
import { currentLocalUser, localArloRequest, localIdentityEnabled } from "@/lib/auth/local";
import { AIRequestError } from "./aiProvider";

type ModelChoice = { endpoint: string; model: string };
type TaskModel = ModelChoice & { label: string };
type Task = "learning_advice" | "experiment_generation" | "experiment_comparison" | "experiment_diagnosis";

export async function requireLibreChatTaskUser() {
  if (!localIdentityEnabled()) throw new AIRequestError("本站还未连接阿洛模型服务。", 503);
  const user = await currentLocalUser();
  if (!user) throw new AIRequestError("请先登录阿洛账号。", 401, undefined, "authentication");
  return user;
}

async function callLibreChat<T>(body: object, signal: AbortSignal, timeoutMs: number): Promise<T> {
  const { id } = await requireLibreChatTaskUser();
  let response: Response;
  try {
    response = await localArloRequest({ ...body, expectedUserId: id }, { signal, timeoutMs });
  } catch (error) {
    if (signal.aborted) throw new AIRequestError("请求已取消。", 499, undefined, "cancelled");
    if (error instanceof Error && error.name === "TimeoutError") throw new AIRequestError("阿洛响应超时，请重试。", 504, undefined, "timeout");
    throw new AIRequestError("阿洛模型服务暂不可用。", 503, undefined, "upstream");
  }
  if (response.ok) return response.json();
  const { code } = await response.json().catch(() => ({}));
  switch (code) {
    case "authentication": throw new AIRequestError("登录已失效，请重新登录阿洛。", 401, undefined, code);
    case "credential_missing": throw new AIRequestError("请在阿洛里配置 Key。", 409, undefined, code);
    case "provider_auth": throw new AIRequestError("服务商拒绝了 Key。请在阿洛里更新。", 424, undefined, "authentication");
    case "policy": throw new AIRequestError("请在阿洛中确认服务条款或检查账户权限。", 403);
    case "model_unavailable": throw new AIRequestError("阿洛暂无可用的任务模型。", response.status, undefined, code);
    case "balance": throw new AIRequestError("服务商余额不足。", 402, undefined, code);
    case "rate_limit": throw new AIRequestError("请求太频繁，请稍后再试。", 429, undefined, "upstream_rate_limit");
    case "timeout": throw new AIRequestError("阿洛响应超时，请重试。", 504, undefined, code);
    case "invalid_output": throw new AIRequestError("模型回复不完整，请重试。", 502);
    default: throw new AIRequestError("阿洛模型服务暂不可用。", 503, undefined, "upstream");
  }
}

export function listLibreChatTaskModels(signal: AbortSignal) {
  return callLibreChat<{ models: (TaskModel & { available: boolean })[]; defaultModel: TaskModel | null }>(
    { action: "ai-models" }, signal, 8000);
}

// Workflow callers provide only their own validated task context. Each invocation is stateless.
export async function requestLibreChatTaskJson<T>(options: {
  task: Task;
  choice?: ModelChoice;
  instructions: string;
  input: unknown;
  maxTokens: number;
  signal: AbortSignal;
  validate: (value: unknown) => T | null;
}) {
  const { signal, validate, ...payload } = options;
  const { text, model } = await callLibreChat<{ text: string; model: TaskModel }>(
    { action: "ai-complete", ...payload }, signal, 32000);
  const content = text.trim();
  const json = content.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? content;
  let value: unknown;
  try { value = JSON.parse(json); }
  catch { throw new AIRequestError("模型回复格式有误，请重试。", 502); }
  const result = validate(value);
  if (result === null) throw new AIRequestError("模型回复格式有误，请重试。", 502);
  return { result, model };
}
