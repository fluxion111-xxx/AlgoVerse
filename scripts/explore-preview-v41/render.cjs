// Usage: node scripts/explore-preview-v41/render.cjs <converted-glb> <chrome.exe> [proof]
const { chromium } = require("playwright-core");
const path = require("node:path"),
  fs = require("node:fs/promises"),
  sharp = require("sharp");
const [cad, chrome, mode] = process.argv.slice(2);
const base = path.resolve("public/explore-v41");
const refinement = require("../../src/components/home/preview/refinement-plan.json");
const three = path.resolve("node_modules/three");
const pageSource =
  '<canvas></canvas><script type="importmap">' +
  JSON.stringify({
    imports: {
      three: "/three/build/three.module.js",
      "three/addons/": "/three/examples/jsm/",
      "three/examples/": "/three/examples/",
      "three-gpu-pathtracer": "/pathtracer.js",
      "three-mesh-bvh": "/bvh.js",
    },
  }) +
  '</script><script type="module" src="/studio.js"></script>';
(async () => {
  const browser = await chromium.launch({
    executablePath: chrome,
    headless: true,
    args: ["--enable-gpu", "--use-angle=d3d11"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1600, height: 1040 },
    });
    page.on("pageerror", (e) => console.error(e.stack));
    page.on("console", (m) => {
      if (m.type() === "error") console.error(m.text().slice(0, 250));
    });
    await page.route("http://studio.local/**", async (route) => {
      const p = new URL(route.request().url()).pathname;
      if (p === "/copper.js" || p === "/optics.js")
        return route.fulfill({
          path: path.join(__dirname, p.slice(1)),
          contentType: "application/javascript",
        });
      if (p === "/copper.json")
        return route.fulfill({
          path: path.join(path.dirname(cad), "copper.json"),
          contentType: "application/json",
        });
      if (p === "/")
        return route.fulfill({ contentType: "text/html", body: pageSource });
      const modules = {
        "/workbench.js": "src/app/experiments/room/[space]/pathTracingScene.ts",
        "/workstation.js": "src/components/home/preview/workstation.ts",
      };
      if (modules[p]) {
        const ts = require("typescript");
        const source = await fs.readFile(modules[p], "utf8");
        return route.fulfill({
          contentType: "application/javascript",
          body: ts.transpileModule(source, {
            compilerOptions: {
              module: ts.ModuleKind.ESNext,
              target: ts.ScriptTarget.ES2020,
            },
          }).outputText,
        });
      }
      const file =
        p === "/pathtracer.js"
          ? path.resolve(
              "node_modules/three-gpu-pathtracer/build/index.module.js",
            )
          : p === "/bvh.js"
            ? path.resolve("node_modules/three-mesh-bvh/build/index.module.js")
            : p === "/machine.glb"
              ? cad
              : p === "/studio.js"
                ? path.join(
                    __dirname,
                    mode === "experiment" ? "experiment.js" : "studio.js",
                  )
                : p === "/studio.hdr"
                  ? path.resolve("public/home-media/studio-09.hdr")
                  : p.startsWith("/three/")
                    ? path.resolve(three, p.slice(7))
                    : null;
      if (
        !file ||
        (p.startsWith("/three/") && !file.startsWith(three + path.sep))
      )
        return route.abort();
      return route.fulfill({
        path: file,
        contentType: p.endsWith(".js")
          ? "application/javascript"
          : "application/octet-stream",
      });
    });
    await page.goto("http://studio.local/", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.studioReady, null, {
      timeout: 240000,
    });
    if (mode === "experiment") {
      for (const n of [1, 4, 16, 32, 256]) {
        const pixels = await page.evaluate((s) => window.sampleTo(s), n);
        await sharp(Buffer.from(pixels, "base64"))
          .resize(1100, 730)
          .grayscale()
          .webp({ quality: 90 })
          .toFile(path.join(base, "path-" + n + ".webp"));
        console.log("Captured actual samples per pixel:", n);
      }
      const low = await sharp(path.join(base, "path-1.webp"))
        .extract({ left: 0, top: 0, width: 308, height: 730 })
        .png()
        .toBuffer();
      await sharp(path.join(base, "path-256.webp"))
        .composite([{ input: low, left: 0, top: 0 }])
        .webp({ quality: 92 })
        .toFile(path.join(base, "path-comparison.webp"));
      return;
    }
    if (mode === "refinement" || mode === "refinement-proof" || mode === "continuity") {
      const bandTicks = (bands) => bands.flatMap(({ start, end, step }) =>
        Array.from(
          { length: ((end - start) * refinement.ticksPerFrame) / step },
          (_, i) => start * refinement.ticksPerFrame + i * step,
        ).filter((tick) => tick % refinement.ticksPerFrame !== 0),
      );
      const existing = new Set(bandTicks([...refinement.bands, ...refinement.extraBands]));
      const ticks = mode === "refinement-proof"
        ? [544, 545, 560, 561, 576]
        : (mode === "continuity"
            ? bandTicks(refinement.continuityBands).filter((tick) => !existing.has(tick))
            : [...existing]
          ).sort((a, b) => a - b);
      const output = mode === "refinement-proof"
        ? path.join(path.dirname(cad), "refinement-proof")
        : path.join(base, "refinement");
      for (const folder of ["desktop", "mobile"])
        await fs.mkdir(path.join(output, folder), { recursive: true });
      for (const tick of ticks) {
        const pose = tick / refinement.ticksPerFrame;
        if (process.argv.includes("--missing")) {
          const exists = await Promise.all(["desktop", "mobile"].map((folder) =>
            fs.access(path.join(output, folder, String(tick) + ".webp")).then(() => true, () => false)));
          if (exists.every(Boolean)) continue;
        }
        await writeFrame(page, pose, output, String(tick) + ".webp");
        console.log("Rendered timeline pose:", pose);
      }
      return;
    }
    const total = 241;
    const quads =
      mode === "copper"
        ? JSON.parse(
            await fs.readFile(path.join(base, "lcd-projection.json"), "utf8"),
          )
        : [];
    const contacts = [];
    const firstCopperFrame = Math.round(Number(process.argv[5] ?? 84));
    if (
      mode === "copper" &&
      !(firstCopperFrame >= 0 && firstCopperFrame <= 180)
    )
      throw new Error("Resume from a frame between 0 and 180.");
    const output =
      mode === "proof"
        ? path.join(path.dirname(cad), "inspection-proof")
        : base;
    for (const dir of ["desktop", "mobile"])
      await fs.mkdir(path.join(output, dir), { recursive: true });
    for (const i of mode === "proof"
      ? [0, 26, 75, 121, 138, 153, 170, 180, 193, 211, 227, 240]
      : Array.from({ length: total }, (_, i) => i).filter(
          (i) => mode !== "copper" || i >= firstCopperFrame,
        )) {
      await writeFrame(page, i, output, String(i).padStart(3, "0") + ".webp");
      if (i <= 180) quads[i] = await page.evaluate(() => window.lcdQuad);
      if (i >= 180)
        contacts[i - 180] = await page.evaluate(() => window.probeContacts);
      if (i % 30 === 0) console.log("rendered", i);
    }
    if (mode !== "proof")
      await fs.writeFile(
        path.join(base, "lcd-projection.json"),
        JSON.stringify(quads),
      );
    if (mode !== "proof")
      await fs.writeFile(
        path.join(base, "probe-contacts.json"),
        JSON.stringify(contacts),
      );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

async function writeFrame(page, pose, output, name) {
  const png = await page.evaluate((index) => {
    window.frameAt(index / 180);
    return document.querySelector("canvas").toDataURL("image/png").split(",")[1];
  }, pose);
  const source = Buffer.from(png, "base64");
  await Promise.all([
    [1600, "desktop", 89],
    [720, "mobile", 84],
  ].map(([width, folder, quality]) =>
    sharp(source)
      .extract({ left: 400, top: 96, width: 1600, height: 1458 })
      .resize({ width })
      .modulate({ saturation: 0.5 })
      .webp({ quality, alphaQuality: 96, effort: 4 })
      .toFile(path.join(output, folder, name)),
  ));
}
