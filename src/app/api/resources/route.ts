import { resourceDetails, resourceFile, resourcePool, searchResources } from "@/lib/server/resourceCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const resourceKinds = new Set(["textbook", "code", "lab", "index", "notebook", "project"]);
const loopbackAuthority = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const safePath = (value: string) => /^[\p{L}\p{M}\p{N}._=/ ()（）、-]{1,240}$/u.test(value) &&
  !value.split("/").some(part => !part || part === "." || part === "..");

function error(message: string, status: number) {
  return Response.json({ error: message }, { status, headers });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const params = url.searchParams;
  const forwardedHost = request.headers.get("x-forwarded-host");
  const nonCommercial = process.env.NODE_ENV === "development" &&
    process.env.ALGOVERSE_RESOURCE_NONCOMMERCIAL_PREVIEW === "true" &&
    loopbackAuthority.test(url.host) && loopbackAuthority.test(request.headers.get("host") ?? "") &&
    (!forwardedHost || loopbackAuthority.test(forwardedHost));
  const source = params.get("source") ?? "";
  const chapter = params.get("chapter") ?? "";
  const file = params.get("file") ?? "";
  const subject = params.get("subject") ?? "";
  const kind = params.get("kind") ?? "";
  const course = params.get("course") ?? "";
  const query = params.get("q")?.trim() ?? "";
  const page = params.get("page") ?? "1";
  const size = params.get("size") ?? "100";
  if ((source && !idPattern.test(source)) || (subject && !idPattern.test(subject)) ||
    (kind && !resourceKinds.has(kind)) || (course && !idPattern.test(course)) || query.length > 160 || query.includes("\0") ||
    !/^[1-9]\d{0,6}$/.test(page) || !/^(?:[1-9]\d?|100)$/.test(size) ||
    (chapter && (!source || !safePath(chapter))) || (file && (!source || chapter || !safePath(file)))) {
    return error("查询参数有误", 400);
  }
  try {
    const db = resourcePool();
    if (!db) return error("资源库尚未启用", 503);
    if (file) {
      const entry = await resourceFile(db, source, file, nonCommercial);
      if (!entry) return error("找不到文件", 404);
      const inline = entry.kind === "image" && ["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml"].includes(entry.media_type);
      const inlinePdf = entry.media_type === "application/pdf" && params.get("view") === "pdf";
      return new Response(new Uint8Array(entry.content), {
        headers: {
          ...headers,
          "Content-Type": inline || entry.media_type === "application/pdf" ? entry.media_type :
            entry.kind === "image" ? "application/octet-stream" : "text/plain; charset=utf-8",
          "Content-Disposition": inline || inlinePdf ? "inline" : "attachment",
          "Content-Security-Policy": "default-src 'none'; sandbox",
          "X-Content-License": entry.license,
          ETag: '"' + entry.sha256 + '"',
        },
      });
    }
    if (source) {
      const entry = await resourceDetails(db, source, chapter, nonCommercial);
      return entry ? Response.json(entry, { headers }) : error("找不到资源", 404);
    }
    return Response.json(await searchResources(db, { query, subject, kind, course, nonCommercial, page: Number(page), size: Number(size) }), { headers });
  } catch {
    return error("资源库暂不可用", 503);
  }
}
