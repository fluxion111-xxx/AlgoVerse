import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";

const files = new Set([
  "assets/icons.svg",
  "assets/LICENSE-Lucide.txt",
  "cinema/cinema.css",
  "cinema/liquid.js",
  "cinema/fold-grid.js",
  "cinema/scroll-motion.js",
  "cinema/silver-surface.js",
  "cinema/vendor/pixi-4.5.1.min.js",
  "cinema/vendor/NOTICE.txt",
  "cinema/vendor/PIXI-LICENSE.txt",
  "cinema/media/frontier.webp",
  "cinema/media/developer.webp",
  "cinema/media/processor.webp",
  "cinema/media/collaboration.webp",
  "visual-assets/cs-study.webp",
  "visual-assets/merge-runs.svg",
  "visual-assets/robotics.webp",
  "vendor/motion-gallery/motion.js",
  "vendor/motion-gallery/LICENSE.md",
]);

const contentTypes: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
};

export async function GET(_request: Request, context: { params: Promise<{ file: string[] }> }) {
  const { file } = await context.params;
  const path = file.join("/");
  if (!files.has(path)) return new Response(null, { status: 404 });
  const archive = join(process.cwd(), "prototype-v2/dist");
  const source = await readFile(join(archive, path));
  // Keep the archived stylesheet intact and isolate its page-wide rules from other Next routes.
  let content: BodyInit = new Uint8Array(source);
  if (path === "cinema/cinema.css") {
    const navigation = await readFile(join(archive, "scene-navigation.css"), "utf8");
    const palette = await readFile(join(process.cwd(), "src/app/cinema-assets/palette.css"), "utf8");
    const styles = `${source.toString("utf8")}\n${navigation}\n${palette}`.replaceAll(":root", ":scope").replace(/^body \{/gm, ":scope {")
      .replace(/\.(brand|hero|eyebrow)(?![\w-])/g, ".cinema-$1");
    content = `:root:has(.cinema-home) { color-scheme: dark; }
@scope (.cinema-home) {
${styles}
}`;
  } else if (path === "cinema/scroll-motion.js") {
    content = source.toString("utf8").replace('querySelector(".hero")', 'querySelector(".cinema-hero")');
  }
  return new Response(content, { headers: {
    "Content-Type": contentTypes[extname(path)],
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
  } });
}
