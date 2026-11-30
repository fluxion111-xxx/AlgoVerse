import { resourceDetails, resourceFile, resourcePool, searchResources } from "@/lib/server/resourceCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const resourceKinds = new Set(["textbook", "code", "lab", "index"]);
const safePath = (value: string) => /^[\p{L}\p{M}\p{N}._/-]{1,240}$/u.test(value) &&
  !value.split("/").some(part => !part || part === "." || part === "..");

function error(message: string, status: number) {
  return Response.json({ error: message }, { status, headers });
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const source = params.get("source") ?? "";
  const chapter = params.get("chapter") ?? "";
  const file = params.get("file") ?? "";
  const subject = params.get("subject") ?? "";
  const kind = params.get("kind") ?? "";
  const query = params.get("q")?.trim() ?? "";
  if ((source && !idPattern.test(source)) || (subject && !idPattern.test(subject)) ||
    (kind && !resourceKinds.has(kind)) || query.length > 160 || query.includes("\0") ||
    (chapter && (!source || !safePath(chapter))) || (file && (!source || chapter || !safePath(file)))) {
    return error("查询参数有误", 400);
  }
  try {
    const db = resourcePool();
    if (!db) return error("资源库尚未启用", 503);
    if (file) {
      const entry = await resourceFile(db, source, file);
      if (!entry) return error("找不到文件", 404);
      const inline = entry.kind === "image" && ["image/png", "image/jpeg", "image/gif"].includes(entry.media_type);
      return new Response(new Uint8Array(entry.content), {
        headers: {
          ...headers,
          "Content-Type": inline ? entry.media_type :
            entry.kind === "image" ? "application/octet-stream" : "text/plain; charset=utf-8",
          "Content-Disposition": inline ? "inline" : "attachment",
          "Content-Security-Policy": "default-src 'none'; sandbox",
          "X-Content-License": entry.license,
          ETag: '"' + entry.sha256 + '"',
        },
      });
    }
    if (source) {
      const entry = await resourceDetails(db, source, chapter);
      return entry ? Response.json(entry, { headers }) : error("找不到资源", 404);
    }
    return Response.json(await searchResources(db, { query, subject, kind }), { headers });
  } catch {
    return error("资源库暂不可用", 503);
  }
}
