const fs = require("node:fs/promises"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const [chrome] = process.argv.slice(2);
const { chromium } = require("playwright-core");
const out = path.resolve("docs/explore-preview/copper");
async function pass(page, progress, duration) {
  return page.evaluate(
    async ({ progress, duration }) => {
      const total = document.documentElement.scrollHeight - innerHeight;
      const from = scrollY / total,
        stage = document.querySelector(".v41-stage"),
        canvas = stage.querySelector("canvas");
      const frames = new Set(),
        intervals = [],
        lag = [];
      let start, last;
      await new Promise((done) => {
        function step(now) {
          start ??= now;
          if (last !== undefined) {
            intervals.push(now - last);
            const p = Number(stage.dataset.progress);
            if (p < 0.87) {
              const intended =
                p <= 0.7 ? (p / 0.7) * 180 : 180 + (60 * (p - 0.7)) / 0.17;
              lag.push(
                Math.abs(Math.round(intended) - Number(canvas.dataset.frame)),
              );
              frames.add(canvas.dataset.frame);
            }
          }
          last = now;
          const t = Math.min(1, (now - start) / duration);
          const ease = t * t * (3 - 2 * t);
          scrollTo({
            top: total * (from + (progress - from) * ease),
            behavior: "instant",
          });
          if (t < 1) requestAnimationFrame(step);
          else done();
        }
        requestAnimationFrame(step);
      });
      const sorted = [...intervals].sort((a, b) => a - b),
        lags = lag.sort((a, b) => a - b);
      return {
        progress,
        milliseconds: Math.round(last - start),
        fps: +((1000 * intervals.length) / (last - start)).toFixed(1),
        medianMs: sorted[Math.floor(sorted.length * 0.5)],
        p95Ms: sorted[Math.floor(sorted.length * 0.95)],
        over33ms: intervals.filter((t) => t > 33.4).length,
        frames: frames.size,
        p95FrameDistance: lags[Math.floor(lags.length * 0.95)],
      };
    },
    { progress, duration },
  );
}
(async () => {
  const b = await chromium.launch({
    executablePath: chrome,
    headless: true,
    args: ["--enable-gpu", "--use-angle=d3d11"],
  });
  try {
    const url = "http://localhost:3000/explore-preview";
    if (!process.argv.includes("--record-only")) {
      const context = await b.newContext({
          viewport: { width: 1440, height: 900 },
        }),
        p = await context.newPage();
      p.setDefaultTimeout(18000);
      await p.goto(url, { waitUntil: "domcontentloaded" });
      await p.waitForFunction(
        () => document.querySelector(".v41-art canvas")?.dataset.frame === "0",
      );
      const metrics = [];
      for (const x of [0.7, 0, 0.4, 0.27, 0.7, 0.868, 0.706, 1, 0]) {
        metrics.push(await pass(p, x, x === 1 || x === 0 ? 3200 : 2700));
        await p.waitForTimeout(180);
      }
      console.log(JSON.stringify(metrics));
      await fs.writeFile(
        path.join(out, "motion-profile.json"),
        JSON.stringify(metrics, null, 2),
      );
      await p.getByRole("link", { name: "开始学习", exact: true }).click();
      await p.waitForURL("**/knowledge", { timeout: 60000 });
      assert.equal(
        (await p.locator("body").innerText()).includes("知识"),
        true,
      );
      await p.goto(url);
      await p.getByRole("link", { name: "探索实验", exact: true }).click();
      await p.waitForURL("**/experiments", { timeout: 60000 });
      assert.equal(
        (await p.locator("body").innerText()).includes("实验"),
        true,
      );
      await p.goto(url);
      await p.locator("#open-search").click();
      await p.locator("dialog[open] input[type=search]").waitFor();
      await p.keyboard.press("Escape");
      await p.locator(".av-header button[aria-haspopup=dialog]").click();
      await p.locator("[role=dialog],dialog[open]").first().waitFor();
      await p.keyboard.press("Escape");
      await context.close();
      console.log(
        "Verified knowledge, experiments, search and the original login dialog.",
      );
    }
    const recording = await b.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const r = await recording.newPage();
    r.setDefaultTimeout(18000);
    r.on("pageerror", (e) => console.log("Recording page error:", e.message));
    await r.goto(url, { waitUntil: "domcontentloaded" });
    console.log("Recording navigation", r.url());
    await r.waitForFunction(
      () => document.querySelector(".v41-art canvas")?.dataset.frame === "0",
    );
    await r.mouse.move(2, 899);
    const cdp = await recording.newCDPSession(r);
    const frames = [];
    let last = -Infinity;
    cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
      void cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
      if (metadata.timestamp - last < 1 / 30) return;
      last = metadata.timestamp;
      frames.push({ time: last, pixels: Buffer.from(data, "base64") });
    });
    await cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: 91,
      maxWidth: 1440,
      maxHeight: 900,
      everyNthFrame: 1,
    });
    await r.waitForTimeout(600);
    for (const [x, t] of [
      [0.49, 3900],
      [0.696, 3400],
      [0.854, 3500],
      [0.76, 1500],
      [0.854, 1800],
      [1, 1200],
      [0.8, 1800],
      [0.46, 3500],
      [0.53, 950],
      [0, 4300],
    ]) {
      await pass(r, x, t);
      console.log("Recorded scroll position", x);
      await r.waitForTimeout(x === 0.7 || x === 1 ? 900 : 380);
    }
    await cdp.send("Page.stopScreencast");
    await recording.close();
    const videoDir = path.resolve(".algoverse-dev/home-qa/recording/copper");
    await fs.mkdir(videoDir, { recursive: true });
    for (let i = 0; i < frames.length; i++)
      await fs.writeFile(path.join(videoDir, i + ".jpg"), frames[i].pixels);
    await fs.writeFile(
      path.join(videoDir, "timestamps.json"),
      JSON.stringify(frames.map((f) => f.time - frames[0].time)),
    );
    console.log(
      "Captured browser frames",
      frames.length,
      "seconds",
      last - frames[0].time,
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
