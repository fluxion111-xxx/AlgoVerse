import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {registerHooks} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright-core";
import sharp from "sharp";

registerHooks({resolve(id, context, next) {
  if (id.startsWith("@/")) return next(pathToFileURL(resolve("src", id.slice(2) + ".ts")).href, context);
  if (id.startsWith(".") && !/\.\w+$/.test(id)) return next(id + ".ts", context);
  return next(id, context);
}});
const {labDirectory} = await import("../src/lib/experimentCatalog.ts");
const {nativeLessons} = await import("../src/app/experiments/professional.ts");
const origin = "http://localhost:3000";
const browser = await chromium.launch({channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]});
const context = await browser.newContext({viewport: {width: 1200, height: 820}, deviceScaleFactor: 1});
await context.addCookies([{name: "av-room-language", value: "en", url: origin}]);
const failures = [], seen = new Map(), selected = process.argv.slice(2);
try {
  for (const lesson of labDirectory.filter(c => c.space === "graphics" && (!selected.length || selected.includes(c.id)))) {
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    try {
      const response = await page.goto(origin + lesson.route, {waitUntil: "domcontentloaded", timeout: 90000});
      assert.equal(response.status(), 200);
      const active = page.locator("[data-workbench-active]");
      await active.locator("[data-workspace-switch]:enabled").waitFor();
      const native = Boolean(nativeLessons[lesson.id]?.path);
      const view = native ? active.frameLocator(".room-surface iframe") : active;
      const readout = native ? view.locator("#render-reading") : view.locator("[data-render-reading] dd").first();
      await readout.filter({hasText: /\S/}).waitFor();
      if (lesson.id==="render-path-convergence") await view.locator('[data-render-reading="actualSamples"] dd').filter({hasText:/^8$/}).waitFor({timeout:90000});
      if (lesson.id==="render-fluid-projection") await view.locator('[data-render-reading="gpuSteps"] dd').filter({hasText:/^24$/}).waitFor({timeout:90000});
      const canvas = native ? view.locator("canvas#canvas") : view.locator(".render-studio canvas").first();
      const clip = await canvas.evaluate(node => {
        const r = node.getBoundingClientRect();
        return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height};
      });
      const frame = await page.screenshot({clip,timeout: 90000});
      const pixels = await sharp(frame).resize(64, 40, {fit: "fill"}).removeAlpha().raw().toBuffer();
      const colors = new Set();
      for (let i = 0; i < pixels.length; i += 3) colors.add(pixels.readUIntBE(i, 3));
      assert.ok(colors.size > 4, `Blank frame (${colors.size} colors)`);
      const hash = createHash("sha256").update(pixels).digest("hex");
      assert.ok(!seen.has(hash), `Same pixels as ${seen.get(hash)}`);
      seen.set(hash, lesson.id);
      console.log("PASS", lesson.id, hash, colors.size);
    } catch (error) {
      failures.push(lesson.id);
      console.error("FAIL", lesson.id, error.message);
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
assert.deepEqual(failures, []);
