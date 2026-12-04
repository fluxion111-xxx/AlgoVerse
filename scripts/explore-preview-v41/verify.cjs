const { chromium } = require("playwright-core"),
  fs = require("node:fs/promises"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const chrome = process.argv[2],
  dir = path.resolve("docs/explore-preview/refinement"),
  url = "http://localhost:3000/explore-preview";
const launch = {
  headless: true,
  executablePath: chrome,
  args: ["--use-angle=d3d11", "--enable-gpu"],
};
const summary = {};
const projections = require("../../public/explore-v41/lcd-projection.json");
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
async function seek(page, progress) {
  await page.evaluate(
    (p) =>
      window.scrollTo({
        top: (document.documentElement.scrollHeight - innerHeight) * p,
        behavior: "instant",
      }),
    progress,
  );
  await page.waitForFunction(
    (p) =>
      Math.abs(
        Number(document.querySelector(".v41-stage").dataset.progress) - p,
      ) < 0.002,
    progress,
  );
  if (progress <= 0.7)
    await page.waitForFunction(
      () => {
        const el = document.querySelector(".v41-stage");
        const wanted = Math.round(
          Math.min(1, Number(el.dataset.progress) / 0.7) * 180,
        );
        return Number(el.querySelector("canvas").dataset.frame) === wanted;
      },
      null,
      { timeout: 6000 },
    );
}
(async () => {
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
      console.log("viewport", w, device);
      for (const [name, x] of [
        ["initial", 0],
        ["quarter", 0.175],
        ["half", 0.35],
        ["three-quarters", 0.525],
        ["exploded", 0.7],
        ["knowledge", 0.812],
        ["experiment", 1],
      ]) {
        await seek(p, x);
        if (x <= 0.7)
          await p.waitForFunction(
            () =>
              document.querySelector(".v41-art canvas").width ===
              (innerWidth < 760 ? 720 : 1600),
          );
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
        await field.fill("为什么先序遍历先访问根节点？");
        await seek(p, 0.81);
        assert.equal(await field.inputValue(), "为什么先序遍历先访问根节点？");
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
        assert.equal(await field.inputValue(), "为什么先序遍历先访问根节点？");
        await field.press("Escape");
        assert.equal(await trigger.getAttribute("aria-expanded"), "false");
        for (let n = 0; n < 3; n++) {
          for (const x of [1, 0.8, 0.7, 0.42, 0.54, 0.28, 0.33, 0])
            await seek(p, x);
          summary[w].roundTrips++;
        }
        await p.mouse.move(w * 0.7, h * 0.7);
        await p.mouse.wheel(0, 380);
        await p.waitForTimeout(220);
        assert.ok((await p.evaluate(() => scrollY)) > 0);
        await p.keyboard.press("End");
        await seek(p, 1);
        await p.locator('.av-links a[href="/"]').click();
        await p.waitForFunction(() => scrollY === 0);
        await seek(p, 0);
        assert.equal(new URL(p.url()).pathname, "/explore-preview");
        const nav = await p
          .locator(".av-header a")
          .evaluateAll((els) => els.map((a) => a.getAttribute("href")));
        for (const href of [
          "/",
          "/knowledge",
          "/experiments",
          "/ai-tutor",
          "/knowledge?panel=learning",
        ])
          assert.ok(nav.includes(href));
        summary[w].nav = nav;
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
          "为什么先序遍历先访问根节点？",
        );
      }
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    const fallback = await browser.newPage({
      viewport: { width: 1366, height: 768 },
      reducedMotion: "reduce",
    });
    await fallback.goto(url);
    await fallback.waitForSelector("[data-ready=true]");
    await fallback.evaluate(() =>
      scrollTo({
        top: (document.documentElement.scrollHeight - innerHeight) * 0.46,
        behavior: "instant",
      }),
    );
    await fallback.waitForFunction(
      () => document.querySelector(".v41-art canvas").dataset.frame === "180",
    );
    const requests = await fallback.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((e) => e.name.includes("/explore-v41/desktop/"))
        .map((e) => new URL(e.name).pathname.split("/").pop()),
    );
    assert.ok(requests.every((x) => x === "000.webp" || x === "180.webp"));
    summary.reduced = requests;
    await fallback.close();
    const broken = await browser.newPage();
    await broken.route(/\/explore-v41\/(desktop|mobile)\/.+\?v=/, (r) =>
      r.abort(),
    );
    await broken.goto(url);
    await broken.waitForSelector(".v41-stage[data-ready=true]");
    await broken
      .locator(".v41-poster img")
      .first()
      .evaluate((im) => im.decode());
    await broken.keyboard.press("End");
    await broken.getByRole("link", { name: "进入实验中心" }).waitFor();
    summary.failedSequence = "poster and final lab entry available";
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
