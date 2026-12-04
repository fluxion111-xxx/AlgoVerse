// Usage: node scripts/explore-preview-v41/render.cjs <converted-glb> <chrome.exe> [proof]
const { chromium } = require("playwright-core");
const path = require("node:path"),
  fs = require("node:fs/promises"),
  sharp = require("sharp");
const [cad, chrome, mode] = process.argv.slice(2);
const base = path.resolve("public/explore-v41");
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
    const total = 181;
    const quads = [];
    const plate = await page.evaluate(() => window.boardPlate.split(",")[1]);
    await sharp(Buffer.from(plate, "base64"))
      .webp({ quality: 92 })
      .toFile(path.join(base, "port-board.webp"));
    for (const i of mode === "proof"
      ? [0, 45, 90, 135, 180]
      : Array.from({ length: total }, (_, i) => i)) {
      const png = await page.evaluate((index) => {
        window.frameAt(index / 180);
        return document
          .querySelector("canvas")
          .toDataURL("image/png")
          .split(",")[1];
      }, i);
      const source = Buffer.from(png, "base64"),
        name = String(i).padStart(3, "0") + ".webp";
      await Promise.all(
        [
          [1600, "desktop", 89],
          [720, "mobile", 84],
        ].map(([w, folder, quality]) =>
          sharp(source)
            .extract({ left: 400, top: 96, width: 1600, height: 1458 })
            .resize({ width: w })
            .modulate({ saturation: 0.5 })
            .webp({ quality, alphaQuality: 96, effort: 4 })
            .toFile(path.join(base, folder, name)),
        ),
      );
      quads[i] = await page.evaluate(() => window.lcdQuad);
      if (i % 30 === 0) console.log("rendered", i);
    }
    if (mode !== "proof")
      await fs.writeFile(
        path.join(base, "lcd-projection.json"),
        JSON.stringify(quads),
      );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
