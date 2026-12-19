"use client";

import { isProgramResult, type ProgramRequest, type ProgramResult } from "./programRunner";

let sharedWorker: Worker | null = null;
let workerBooted = false;
let reqSeq = 0;

function resetWorker() {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
  workerBooted = false;
}

function getWorker(): Worker {
  if (!sharedWorker) {
    sharedWorker = new Worker("/workers/pyodide-program-worker.js", { type: "module" });
  }
  return sharedWorker;
}

const limitResult = (elapsedMs: number): ProgramResult => ({
  state: "limit",
  engine: "CPython (WebAssembly)",
  steps: [],
  stdout: "",
  stderr: "",
  diagnostics: "",
  elapsedMs,
});

export function runBrowserPython(input: ProgramRequest, signal?: AbortSignal): Promise<ProgramResult> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const worker = getWorker();
    const id = ++reqSeq;
    const timeoutMs = workerBooted ? 9500 : 30000;
    const started = performance.now();

    const cleanup = () => {
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      cleanup();
      resetWorker();
      reject(new DOMException("Aborted", "AbortError"));
    };

    const onError = (err: ErrorEvent) => {
      cleanup();
      resetWorker();
      reject(new Error(err.message || "Python WebAssembly worker error"));
    };

    const onMessage = (event: MessageEvent) => {
      const payload = event.data as { id?: number; ok?: boolean; result?: unknown; error?: string } | null;
      if (!payload || payload.id !== id) return;
      cleanup();
      workerBooted = true;
      if (payload.ok && isProgramResult(payload.result)) {
        resolve(payload.result);
      } else {
        reject(new Error(payload.error || "Invalid Python runner result"));
      }
    };

    const timer = setTimeout(() => {
      cleanup();
      resetWorker();
      resolve(limitResult(Math.round(performance.now() - started)));
    }, timeoutMs);

    signal?.addEventListener("abort", onAbort, { once: true });
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.postMessage({
      id,
      mode: input.mode,
      source: input.source,
      stdin: input.stdin,
    });
  });
}
