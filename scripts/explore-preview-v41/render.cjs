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
      if (p === "/workbench.js") {
        const ts = require("typescript");
        const source = await fs.readFile(
          "src/app/experiments/room/[space]/secondGeometryScenes.ts",
          "utf8",
        );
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
        p === "/machine.glb"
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
      const result = await page.evaluate(() => ({
        pixels: document.querySelector("canvas").toDataURL().split(",")[1],
        reading: window.reading,
      }));
      await sharp(Buffer.from(result.pixels, "base64"))
        .grayscale()
        .webp({ quality: 91 })
        .toFile(path.join(base, "klein.webp"));
      console.log(result.reading);
      return;
    }
    const total = 181;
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
            .grayscale()
            .webp({ quality, alphaQuality: 96, effort: 4 })
            .toFile(path.join(base, folder, name)),
        ),
      );
      if (i % 30 === 0) console.log("rendered", i);
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
