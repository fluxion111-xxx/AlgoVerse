import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const bundle = new URL(request.url).searchParams.get("bundle");
  if (bundle !== "viewer" && bundle !== "worker") return new Response(null, { status: 404 });
  const name = bundle === "viewer" ? "pdf.min.mjs" : "pdf.worker.min.mjs";
  try {
    const bytes = await readFile(join(process.cwd(), "node_modules", "pdfjs-dist", "build", name));
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
