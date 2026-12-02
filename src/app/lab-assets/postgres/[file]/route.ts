import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Pinned package resources required by the browser ESM distribution.
const runtimeFiles = new Set([
  "index.js", "pglite.js", "initdb.js", "pglite.wasm", "initdb.wasm", "pglite.data",
  "chunk-5PTOP5DE.js", "chunk-AU4IILKL.js", "chunk-BMPCZ74R.js", "chunk-DFZEZSL3.js",
  "chunk-E2W3BUCC.js", "chunk-GE4YWJAD.js", "chunk-HBCPSGEM.js", "chunk-OANWZUZO.js", "chunk-TJQEADO5.js",
]);

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!runtimeFiles.has(file)) return new Response(null, { status: 404 });
  const bytes = await readFile(join(process.cwd(), "node_modules", "@electric-sql", "pglite", "dist", file));
  const type = file.endsWith(".js") ? "text/javascript" : file.endsWith(".wasm") ? "application/wasm" : "application/octet-stream";
  return new Response(bytes, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=0, must-revalidate", "X-Content-Type-Options": "nosniff" } });
}
