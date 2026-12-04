import { readdir } from "node:fs/promises";
import { createConnection } from "node:net";
import { join } from "node:path";
import { addAbortSignal } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
import { isProgramResult, type ProgramRequest, type ProgramResult } from "../experiments/programRunner";

async function tryWorker(path: string, input: ProgramRequest, signal: AbortSignal): Promise<ProgramResult | null> {
  const socket = createConnection({ path });
  addAbortSignal(signal, socket);
  socket.setTimeout(1200, () => socket.destroy(new Error("Compiler socket timeout")));
  let accepted = false;
  let size = 0;
  const chunks: Buffer[] = [];
  try {
    for await (const part of socket) {
      let chunk = Buffer.from(part);
      if (!accepted) {
        if (chunk[0] !== 33) throw new Error("Invalid compiler greeting");
        accepted = true;
        socket.setTimeout(14000);
        socket.end(JSON.stringify(input));
        chunk = chunk.subarray(1);
      }
      size += chunk.length;
      if (size > 2100000) throw new Error("Compiler output exceeds limit");
      chunks.push(chunk);
    }
    if (!accepted) return null;
    const result: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!isProgramResult(result)) throw new Error("Invalid compiler result");
    return result;
  } catch (error) {
    // A busy worker may disappear after readdir. Retry only before sending user code.
    if (!accepted && !signal.aborted) return null;
    throw error;
  } finally { socket.destroy(); }
}

export async function composeProgram(input: ProgramRequest, signal: AbortSignal) {
  const dir = "/run/compiler";
  const deadline = Date.now() + 16000;
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    for (const name of await readdir(dir)) {
      if (!/^[a-f0-9]{12,64}\.sock$/.test(name)) continue;
      const result = await tryWorker(join(dir, name), input, signal);
      if (result) return result;
    }
    await delay(150, undefined, {signal});
  }
  throw new Error("Compiler unavailable");
}
