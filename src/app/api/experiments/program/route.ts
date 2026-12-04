import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { composeProgram } from "@/lib/server/composeProgram";
import { isProgramResult, parseProgramRequest, type ProgramRequest, type ProgramResult } from "@/lib/experiments/programRunner";

export const runtime = "nodejs";
const image = "algoverse-program-runner:local";
let active = 0;

function localRequest(request: Request) {
  if (process.env.NODE_ENV !== "development" && process.env.ALGOVERSE_UNIFIED_LOCAL !== "true") return false;
  const host = request.headers.get("host");
  const port = new URL(process.env.ALGOVERSE_SITE_ORIGIN || "http://localhost:3000").port;
  return (host === `localhost:${port}` || host === `127.0.0.1:${port}`) && request.headers.get("origin") === `http://${host}`;
}

async function limitedBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const deadline = setTimeout(() => { void reader.cancel().catch(() => {}); }, 2500);
  let source = "";
  let total = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return parseProgramRequest(JSON.parse(source + decoder.decode()));
      total += value.byteLength;
      if (total > 64_000) { await reader.cancel(); return; }
      source += decoder.decode(value, { stream: true });
    }
  } catch { return undefined; }
  finally { clearTimeout(deadline); reader.releaseLock(); }
}

class RunnerUnavailable extends Error {}
const limitResult = (): ProgramResult => ({ state: "limit", engine: "", steps: [], stdout: "", stderr: "", diagnostics: "", elapsedMs: 9000 });

function runProgram(input: ProgramRequest, signal: AbortSignal): Promise<ProgramResult> {
  const engine = process.env.ALGOVERSE_CONTAINER_ENGINE === "podman" ? "podman" : "docker";
  const name = `algoverse-program-${randomUUID()}`;
  return new Promise((resolve, reject) => {
    const args = ["run", "--rm", "-i", "--name", name, "--pull=never", "--network=none", "--read-only", "--init",
      "--user=65532:65532", "--cap-drop=ALL", "--security-opt=no-new-privileges", "--memory=256m", "--memory-swap=256m",
      "--cpus=0.8", "--pids-limit=32", "--ulimit=nofile=128:128", "--tmpfs=/tmp:rw,exec,nosuid,nodev,size=16m,mode=1777", "--log-driver=none", image];
    function remove() {
      // Only clean up the specifically named disposable container for this request.
      execFile(engine, ["rm", "-f", name], { windowsHide: true, timeout: 3000 }, () => {});
    }
    const process = execFile(engine, args, { timeout: 13_000, maxBuffer: 2_100_000, windowsHide: true }, (error, stdout) => {
      signal.removeEventListener("abort", abort);
      if (error) {
        remove();
        if (error.code === 124 || error.code === 137 || error.killed || error.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") return resolve(limitResult());
        return reject(new RunnerUnavailable());
      }
      try {
        const result: unknown = JSON.parse(stdout);
        if (!isProgramResult(result)) throw Error();
        resolve(result);
      } catch { reject(new RunnerUnavailable()); }
    });
    function abort() { remove(); process.kill(); }
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    process.stdin?.on("error", () => {});
    process.stdin?.end(JSON.stringify(input));
  });
}

export async function POST(request: Request) {
  if (!localRequest(request)) return Response.json({ error: "local-only" }, { status: 403 });
  if (request.headers.get("content-type")?.split(";", 1)[0] !== "application/json") return Response.json({ error: "invalid" }, { status: 415 });
  if (active >= 2) return Response.json({ error: "busy" }, { status: 429 });
  active++;
  try {
    const input = await limitedBody(request);
    if (!input) return Response.json({ error: "invalid" }, { status: 400 });
    const result = process.env.ALGOVERSE_COMPOSE_COMPILER === "1"
      ? await composeProgram(input, request.signal).catch(() => { throw new RunnerUnavailable(); })
      : await runProgram(input, request.signal);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503 });
  } finally { active--; }
}
