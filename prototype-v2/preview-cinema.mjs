import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("./dist", import.meta.url));
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".wasm": "application/wasm",
};

const server = createServer(async (req, res) => {
  try {
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405).end();
      return;
    }
    let pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    if (pathname === "/") pathname = "/cinema/";
    if (pathname.endsWith("/")) pathname += "index.html";
    const file = resolve(root, "." + pathname);
    if (!file.startsWith(root + sep)) {
      res.writeHead(403).end();
      return;
    }
    const info = await stat(file);
    if (!info.isFile()) {
      res.writeHead(404).end();
      return;
    }
    const headers = {
      "Content-Type": types[extname(file)] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Accept-Ranges": "bytes",
    };
    let start = 0, end = info.size - 1, status = 200;
    if (req.headers.range) {
      const parts = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if (!parts || (!parts[1] && !parts[2])) {
        res.writeHead(416, { "Content-Range": "bytes */" + info.size }).end();
        return;
      }
      start = parts[1] ? Number(parts[1]) : Math.max(0, info.size - Number(parts[2]));
      end = parts[1] && parts[2] ? Math.min(end, Number(parts[2])) : end;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= info.size) {
        res.writeHead(416, { "Content-Range": "bytes */" + info.size }).end();
        return;
      }
      status = 206;
      headers["Content-Range"] = "bytes " + start + "-" + end + "/" + info.size;
    }
    headers["Content-Length"] = info.size ? end - start + 1 : 0;
    res.writeHead(status, headers);
    if (req.method === "HEAD" || !info.size) res.end();
    else {
      const stream = createReadStream(file, { start, end });
      stream.on("error", () => res.destroy());
      res.on("close", () => stream.destroy());
      stream.pipe(res);
    }
  } catch {
    if (!res.headersSent) res.writeHead(404).end();
    else res.destroy();
  }
});
server.listen(4378, "127.0.0.1", () => console.log("http://127.0.0.1:4378/cinema/"));
