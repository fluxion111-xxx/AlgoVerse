const { chromium } = require("playwright-core"),
  fs = require("node:fs/promises"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const chrome = process.argv[2],
  dir = path.resolve(process.env.HOME_QA_DIR || "docs/deployment/home"),
  url = process.env.HOME_QA_URL || "http://localhost:3000/";
const launch = {
  headless: true,
  executablePath: chrome,
  args: ["--use-angle=d3d11", "--enable-gpu"],
};
const summary = {};
async function opticalState(page) {
  await page.waitForFunction(
    () =>
      document.querySelector(".v41-art canvas").dataset.quality === "print",
  );
  const pose = await page.evaluate(() => {
    const frame = document.querySelector(".v41-art canvas");
    const caption = document.querySelector(".copper-caption");
    const captionBox = caption.getBoundingClientRect();
    return {
      frame: frame.dataset.frame,
      camera: document.querySelector(".v41-art").style.transform,
      contacts: [...document.querySelectorAll(".copper-probes circle")].map(
        (n) => [n.getAttribute("cx"), n.getAttribute("cy")],
      ),
      caption: { text: caption.textContent, x: captionBox.x, y: captionBox.y },
    };
  });
  const rect = await page.locator(".v41-art").boundingBox();
  const clip = {
    x: Math.ceil(rect.x),
    y: Math.ceil(rect.y),
    width: Math.floor(rect.width) - 2,
    // Verify the plate and its probe positions without caption glyphs, which
    // can rasterize on a different pixel row after a compositor layer change.
    height: Math.floor(pose.caption.y) - Math.ceil(rect.y),
  };
  const pixels = await require("sharp")(await page.screenshot({ clip }))
    .removeAlpha()
    .raw()
    .toBuffer();
  return { pose, pixels };
}
function rasterDelta(a, b) {
  assert.equal(a.length, b.length);
  let total = 0,
    peak = 0,
    changed = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    total += d;
    peak = Math.max(peak, d);
    changed += Number(d > 0);
  }
  return { mean: total / a.length, peak, changedChannels: changed };
}
const projections = require("../../public/explore-v41/lcd-projection.json");
const refinement = require("../../src/components/home/preview/refinement-plan.json");
async function lcdCornerError(page) {
  const lcd = page.locator(".v41-live-lcd");
  await lcd.waitFor({ state: "visible" });
  return lcd.evaluate((element, quads) => {
    const physical = element.parentElement.querySelector("canvas[data-frame]");
    const q = quads[Number(physical.dataset.frame)];
    const style = getComputedStyle(element);
    const width = parseFloat(style.width),
      height = parseFloat(style.height);
    const transform = new DOMMatrix(style.transform);
    return Math.max(
      ...[
        [0, 0],
        [width, 0],
        [width, height],
        [0, height],
      ].map(([x, y], i) => {
        const pt = new DOMPoint(x, y).matrixTransform(transform);
        return Math.hypot(
          pt.x / pt.w - q[i * 2] * width,
          pt.y / pt.w - q[i * 2 + 1] * height,
        );
      }),
    );
  }, projections);
}
async function scrollToProgress(page, progress) {
  await page.evaluate(
    (p) => {
      const stage = document.querySelector(".v41-stage");
      const home = stage.closest("main");
      const nav = document.querySelector("header.av-header");
      const origin = scrollY + home.getBoundingClientRect().top - nav.getBoundingClientRect().height;
      const length = home.offsetHeight - stage.offsetHeight;
      const split = Number(stage.dataset.teardownScrollEnd || 0.7);
      const position = p <= 0.7 ? p / 0.7 * split : split + (p - 0.7) / 0.3 * (1 - split);
      window.scrollTo({
        top: Math.round(origin + length * position),
        behavior: "instant",
      });
    },
    progress,
  );
}
async function seek(page, progress) {
  await scrollToProgress(page, progress);
  await page.waitForFunction(
    (p) =>
      Math.abs(
        Number(document.querySelector(".v41-stage").dataset.progress) - p,
      ) < 0.002,
    progress,
  );
  if (progress <= 0.87)
    await page.waitForFunction(
      ({ ticksPerFrame, bands, extraBands }) => {
        const el = document.querySelector(".v41-stage");
        const p = Number(el.dataset.progress);
        const pose = Number(el.dataset.targetFrame ??
          (p <= 0.7 ? (p / 0.7) * 180 : 180 + 60 * Math.min(1, (p - 0.7) / 0.17)));
        const band = [...extraBands, ...bands].find(({start, end}) => pose >= start && pose < end);
        const step = band?.step ?? ticksPerFrame;
        const wanted = Math.round((pose * ticksPerFrame) / step) * step / ticksPerFrame;
        return Number(el.querySelector("canvas").dataset.frame) === wanted;
      },
      refinement,
      { timeout: 6000 },
    );
}
(async () => {
  await fs.mkdir(dir, { recursive: true });
  const browser = await chromium.launch(launch);
  try {
    for (const [w, h] of [
      [1440, 900],
      [1920, 1080],
      [1366, 768],
      [390, 844],
    ]) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: h },
        deviceScaleFactor: 1,
        permissions: ["clipboard-read", "clipboard-write"],
      });
      const p = await ctx.newPage(),
        errors = [];
      await ctx.addCookies([{ name: "algoverse_entry", value: "guest", url }]);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
      await p.waitForSelector('[data-ready="true"]', { timeout: 90000 });
      await seek(p, 0);
      await p.evaluate(() => document.fonts.ready);
      const device = await p.evaluate(() => {
        const e = performance.getEntriesByType("navigation")[0],
          canvas = document.createElement("canvas"),
          g = canvas.getContext("webgl2"),
          ext = g?.getExtension("WEBGL_debug_renderer_info");
        return {
          renderer: ext && g.getParameter(ext.UNMASKED_RENDERER_WEBGL),
          DOMContentLoaded: Math.round(e.domContentLoadedEventEnd),
          firstFrameObserved: Math.round(performance.now()),
          header: document.querySelector(".av-header").getBoundingClientRect()
            .height,
          viewport: [innerWidth, innerHeight],
        };
      });
      summary[w] = { ...device, errors, roundTrips: 0 };
      let knowledgeState;
      console.log("viewport", w, device);
      let experimentRegion;
      for (const [name, x] of [
        ["initial", 0],
        ["quarter", 0.175],
        ["half", 0.35],
        ["exploded", 0.477],
        ["wireframe", 0.525],
        ["macro", 0.68],
        ["source", 0.762],
        ["knowledge", 0.812],
        ["destination", 0.852],
        ["experiment", 1],
      ]) {
        await seek(p, x);
        if (x <= 0.87)
          await p.waitForFunction(
            () =>
              document.querySelector(".v41-art canvas").dataset.quality === "print",
          );
        if (name === "knowledge") {
          await p.locator(".copper-probes").waitFor({ state: "visible" });
          const coordinates = await p
            .locator(".copper-probes circle")
            .evaluateAll((nodes) =>
              nodes.map(
                (n) => n.getAttribute("cx") + "," + n.getAttribute("cy"),
              ),
            );
          summary[w].knowledgeContacts = coordinates;
          knowledgeState = await opticalState(p);
        }
        if (name === "initial" && w === 1440) {
          const lcd = p.locator(".v41-live-lcd");
          await lcd.waitFor({ state: "visible" });
          const read = () => lcd.evaluate((el) => el.toDataURL());
          const first = await read();
          await p.waitForTimeout(900);
          assert.notEqual(await read(), first);
          assert.equal(
            await p
              .locator(".v41-art canvas")
              .first()
              .getAttribute("data-frame"),
            "0",
          );
          await lcd.screenshot({ path: path.join(dir, "lcd-on-machine.png") });
          const pixels = (await read()).split(",")[1];
          await fs.writeFile(
            path.join(dir, "lcd-native.png"),
            Buffer.from(pixels, "base64"),
          );
        }
        if (name === "half")
          assert.equal(await p.locator(".v41-live-lcd").isVisible(), false);
        if (name === "initial" || name === "quarter") {
          const error = await lcdCornerError(p);
          assert.ok(error < 0.5, "LCD corner registration: " + error);
          summary[w].maxLcdCornerErrorPx = Math.max(
            error,
            summary[w].maxLcdCornerErrorPx || 0,
          );
        }
        if (x === 1) {
          await p.locator(".trace-reference").evaluate((img) => img.decode());
          if (w === 1440) {
            await p.waitForFunction(
              () =>
                document
                  .querySelector(".trace-reading code")
                  ?.textContent?.trim() === "4 SPP",
              null,
              { timeout: 10000 },
            );
            await p.screenshot({ path: path.join(dir, "sampling-4.png") });
          }
          await p
            .locator(".trace-print[data-settled=true]")
            .waitFor({ timeout: 12000 });
          await p.waitForTimeout(300);
          // Measure the rendered light buffer separately from OS glyph antialiasing.
          if (w === 1440) experimentRegion = await p.locator(".trace-film").boundingBox();
        }
        await p.waitForTimeout(120);
        const box = await p.evaluate(() => {
          const b = document
            .querySelector(".v41-stage")
            .getBoundingClientRect();
          return {
            y: b.y,
            bottom: b.bottom,
            h: innerHeight,
            scroll: document.documentElement.scrollWidth - innerWidth,
          };
        });
        assert.equal(box.scroll, 0);
        assert.ok(Math.abs(box.y - device.header) < 2);
        assert.ok(Math.abs(box.bottom - box.h) < 2);
        if (
          w === 1440 ||
          ["initial", "exploded", "experiment", "knowledge"].includes(name)
        )
          await p.screenshot({ path: path.join(dir, w + "-" + name + ".png") });
      }
      if (w === 1440 || w === 390) {
        const trigger = p.getByRole("button", { name: "去提问" });
        await trigger.click();
        const field = p.getByRole("textbox", { name: "输入你的计算机问题" });
        await field.fill("差分信号为什么要成对布线？");
        await seek(p, 0.81);
        assert.equal(await field.inputValue(), "差分信号为什么要成对布线？");
        await p.waitForFunction(
          () => {
            const form = document.querySelector("#v41-question");
            return (
              Number(getComputedStyle(form).opacity) === 1 &&
              Math.abs(form.clientWidth - form.parentElement.clientWidth) < 1.5
            );
          },
          null,
          { timeout: 5000 },
        );
        const beforeWheel = await p.evaluate(() => scrollY);
        await field.hover();
        await p.mouse.wheel(0, 280);
        await p.waitForTimeout(150);
        assert.equal(await p.evaluate(() => scrollY), beforeWheel);
        await p.screenshot({ path: path.join(dir, w + "-question.png") });
        await seek(p, 0.42);
        assert.equal(await p.locator(".v41-ask").getAttribute("inert"), "");
        await seek(p, 0.8);
        await trigger.click();
        assert.equal(await field.inputValue(), "差分信号为什么要成对布线？");
        await field.press("Escape");
        assert.equal(await trigger.getAttribute("aria-expanded"), "false");
        for (let n = 0; n < 3; n++) {
          for (const x of [
            1, 0.812, 0.77, 0.84, 0.7, 0.42, 0.54, 0.28, 0.33, 0,
          ]) {
            await seek(p, x);
            if (x === 0.812) {
              const revisited = await opticalState(p);
              assert.deepEqual(revisited.pose, knowledgeState.pose);
              const diff = rasterDelta(revisited.pixels, knowledgeState.pixels);
              (summary[w].revisitDifferences ??= []).push(diff);
              assert.ok(
                diff.mean < 0.08,
                "Revisited copper scene: " + JSON.stringify(diff),
              );
            }
          }
          summary[w].roundTrips++;
        }
        await p.mouse.move(w * 0.7, h * 0.7);
        await p.mouse.wheel(0, 380);
        await p.waitForFunction(() => scrollY > 0, null, { timeout: 2000 });
        await p.keyboard.press("End");
        await seek(p, 1);
        await p.locator('.av-links a[href="/"]').click();
        await p.waitForFunction(() => scrollY === 0);
        await seek(p, 0);
        assert.equal(new URL(p.url()).pathname, "/");
        const nav = await p
          .locator(".av-header a")
          .evaluateAll((els) => els.map((a) => a.getAttribute("href")));
        for (const href of [
          "/",
          "/knowledge",
          "/experiments",
          "/ai-tutor",
        ])
          assert.ok(nav.includes(href), "Missing navigation link: " + href);
        summary[w].nav = nav;
        if (!process.env.HOME_QA_VISUAL_ONLY) {
          await seek(p, 0.8);
          await trigger.click();
          await Promise.all([
            p.waitForURL(
              (u) =>
                u.pathname === "/ai-tutor" ||
                u.port === "3088" ||
                u.pathname === "/login",
              { timeout: 60000 },
            ),
            p.getByRole("button", { name: "复制并前往" }).click(),
          ]);
          summary[w].ai = p.url();
          assert.equal(
            await p.evaluate(() => navigator.clipboard.readText()),
            "差分信号为什么要成对布线？",
          );
        }
      }
      assert.deepEqual(errors, []);
      if (w === 1440) {
        const sharp = require("sharp");
        const baseline = path.resolve(
          ".algoverse-dev/home-qa/locked-experiment.png",
        );
        const reference = await fs.access(baseline).then(
          () => baseline,
          () =>
            path.resolve("docs/explore-preview/refinement/1440-experiment.png"),
        );
        const [before, after] = await Promise.all(
          [reference, path.join(dir, "1440-experiment.png")].map((file) =>
            sharp(file).removeAlpha().raw().toBuffer(),
          ),
        );
        const diff = rasterDelta(before, after);
        summary.archivedExperiment = diff;
        // Compare preview and root under the same browser, OS compositor and build.
        const approved = await ctx.newPage();
        await approved.goto(new URL("/explore-preview", url).href);
        await approved.waitForSelector("[data-ready=true]");
        await seek(approved, 1);
        await approved.locator(".trace-print[data-settled=true]").waitFor();
        await approved.waitForTimeout(420);
        await approved.locator(".trace-reference").evaluate(img => img.decode());
        const crop = {
          left: Math.ceil(experimentRegion.x), top: Math.ceil(experimentRegion.y),
          width: Math.floor(experimentRegion.width) - 1, height: Math.floor(experimentRegion.height) - 1,
        };
        const pixels = file => sharp(file).extract(crop).removeAlpha().raw().toBuffer();
        const sameBuild = rasterDelta(await pixels(await approved.screenshot()), await pixels(path.join(dir,"1440-experiment.png")));
        assert.ok(sameBuild.mean < 0.02, "Root / preview difference: " + JSON.stringify(sameBuild));
        summary.lockedExperiment = sameBuild;
        await approved.close();
      }
      await ctx.close();
    }
    const fallback = await browser.newPage({
      viewport: { width: 1366, height: 768 },
      reducedMotion: "reduce",
    });
    await fallback.goto(url);
    await fallback.waitForSelector("[data-ready=true]");
    await scrollToProgress(fallback, 0.46);
    await fallback.waitForFunction(
      () => document.querySelector(".v41-art canvas").dataset.frame === "121",
    );
    const requests = await fallback.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((e) => e.name.includes("/explore-v41/desktop/"))
        .map((e) => new URL(e.name).pathname.split("/").pop()),
    );
    assert.ok(
      requests.every((x) => ["000.webp", "121.webp", "214.webp"].includes(x)),
    );
    summary.reduced = requests;
    await fallback.close();
    const broken = await browser.newPage();
    await broken.context().addCookies([{ name: "algoverse_entry", value: "guest", url }]);
    await broken.route(/\/explore-v41\/(?:refinement\/)?(?:desktop|mobile)\//, (route) =>
      route.request().resourceType() === "fetch" ? route.abort() : route.continue(),
    );
    await broken.goto(url);
    await broken.waitForSelector(".v41-stage[data-ready=true]");
    await broken
      .locator(".v41-poster img")
      .first()
      .evaluate((im) => im.decode());
    await scrollToProgress(broken, 0.812);
    const staticKnowledge = broken.locator(
      '.v41-poster[data-pose="214"] picture[data-poster="214"] img',
    );
    await staticKnowledge.waitFor({ state: "visible" });
    await staticKnowledge.evaluate((im) => im.decode());
    await broken.getByRole("link", { name: "进入知识中心" }).waitFor();
    await broken.mouse.wheel(0, await broken.evaluate(() => document.documentElement.scrollHeight));
    await broken.getByRole("link", { name: "进入实验中心" }).waitFor();
    summary.failedSequence =
      "laptop and copper stills decoded; knowledge and final lab entries available";
    await broken.close();
  } finally {
    await browser.close();
    await fs.writeFile(
      path.join(dir, "browser-checks.json"),
      JSON.stringify(summary, null, 2),
    );
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
