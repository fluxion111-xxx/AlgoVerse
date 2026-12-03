export const programLanguages = ["python", "c", "cpp"] as const;
export const programModes = ["compile", "run", "debug"] as const;
export const programStates = ["ok", "compile-error", "runtime-error", "limit", "runner-error"] as const;
export const programSourceLimit = 8192;
export const programStdinLimit = 2048;

export type ProgramLanguage = typeof programLanguages[number];
export type ProgramMode = typeof programModes[number];
export type ProgramState = typeof programStates[number];
export type ProgramRequest = { language: ProgramLanguage; mode: ProgramMode; source: string; stdin: string };
export type ProgramVariable = { name: string; type: string; value: string; address?: string; target?: string; items?: string[] };
export type ProgramFrame = { name: string; line: number; variables: ProgramVariable[] };
export type ProgramStep = { line: number; frames: ProgramFrame[] };
export type ProgramResult = { state: ProgramState; engine: string; steps: ProgramStep[]; stdout: string; stderr: string; diagnostics: string; elapsedMs: number; exitCode?: number | null };

export function isProgramLanguage(value: unknown): value is ProgramLanguage {
  return programLanguages.some((language) => language === value);
}
export function isProgramMode(value: unknown): value is ProgramMode {
  return programModes.some((mode) => mode === value);
}

export function parseProgramRequest(value: unknown): ProgramRequest | undefined {
  if (!value || typeof value !== "object") return;
  const { language, mode, source, stdin } = value as Record<string, unknown>;
  if (!isProgramLanguage(language) || !isProgramMode(mode) || typeof source !== "string" || !source.trim() || source.length > programSourceLimit || source.includes("\0") || typeof stdin !== "string" || stdin.length > programStdinLimit) return;
  return { language, mode, source, stdin };
}

const short = (value: unknown, limit: number) => typeof value === "string" && [...value].length <= limit;

function validVariable(variable: ProgramVariable) {
  return Boolean(variable && short(variable.name, 48) && short(variable.type, 64) && short(variable.value, 192) &&
    (variable.address === undefined || short(variable.address, 40)) && (variable.target === undefined || short(variable.target, 40)) &&
    (variable.items === undefined || (Array.isArray(variable.items) && variable.items.length <= 8 && variable.items.every((item) => short(item, 400)))));
}

function validFrame(frame: ProgramFrame) {
  return Boolean(frame && short(frame.name, 80) && Number.isSafeInteger(frame.line) &&
    Array.isArray(frame.variables) && frame.variables.length <= 10 && frame.variables.every(validVariable));
}

function validStep(step: ProgramStep) {
  return Boolean(step && Number.isSafeInteger(step.line) && Array.isArray(step.frames) && step.frames.length <= 10 && step.frames.every(validFrame));
}

export function isProgramResult(value: unknown): value is ProgramResult {
  if (!value || typeof value !== "object") return false;
  const answer = value as Partial<ProgramResult>;
  return programStates.some((state) => state === answer.state) &&
    short(answer.engine, 64) && short(answer.stdout, 8192) && short(answer.stderr, 4096) && short(answer.diagnostics, 6000) &&
    typeof answer.elapsedMs === "number" && Number.isFinite(answer.elapsedMs) && answer.elapsedMs >= 0 &&
    Array.isArray(answer.steps) && answer.steps.length <= 180 && answer.steps.every(validStep);
}
