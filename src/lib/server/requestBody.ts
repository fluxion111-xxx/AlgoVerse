export class RequestBodyError extends Error {
  readonly status: 400 | 408 | 413;

  constructor(status: 400 | 408 | 413) {
    super(status === 413 ? "请求内容过长。" : status === 408 ? "读取请求超时。" : "请求格式有误。");
    this.status = status;
  }
}

export async function readRequestJSON(request: Request, maxBytes: number, timeoutMs = 5000): Promise<unknown> {
  if (Number(request.headers.get("content-length")) > maxBytes) throw new RequestBodyError(413);
  const reader = request.body?.getReader();
  if (!reader) throw new RequestBodyError(400);

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let bytes = 0;
  let timedOut = false;
  const stop = () => { void reader.cancel().catch(() => {}); };
  const deadline = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
  request.signal.addEventListener("abort", stop, { once: true });
  if (request.signal.aborted) stop();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (timedOut) throw new RequestBodyError(408);
      if (request.signal.aborted) throw new RequestBodyError(400);
      if (done) return JSON.parse(text + decoder.decode());
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new RequestBodyError(413);
      text += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    stop();
    throw error instanceof RequestBodyError ? error : new RequestBodyError(400);
  } finally {
    clearTimeout(deadline);
    request.signal.removeEventListener("abort", stop);
    reader.releaseLock();
  }
}
