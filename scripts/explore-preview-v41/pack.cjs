const path = require("node:path"),
  fs = require("node:fs/promises"),
  sharp = require("sharp");
const refinement = require("../../src/components/home/preview/refinement-plan.json");
const dense = process.argv.includes("--dense");
const continuity = process.argv.includes("--continuity");
const extra = dense || continuity || process.argv.includes("--refinement");
const root = path.resolve("public/explore-v41", extra ? "refinement" : "");
const columns = extra ? 2 : 3;
const perSheet = 2 * columns;
const ticks = (bands) => bands.flatMap(({ start, end, step }) =>
  Array.from(
    { length: ((end - start) * refinement.ticksPerFrame) / step },
    (_, i) => start * refinement.ticksPerFrame + i * step,
  ).filter((tick) => tick % refinement.ticksPerFrame !== 0),
);
const regular = new Set(ticks(refinement.bands));
const denseTicks = ticks(refinement.extraBands).filter((tick) => !regular.has(tick));
const original = new Set([...regular, ...denseTicks]);
const names = extra
  ? (continuity ? ticks(refinement.continuityBands).filter((tick) => !original.has(tick)) :
    dense ? denseTicks : [...regular]).map(String)
  : Array.from({ length: 241 }, (_, i) => String(i).padStart(3, "0"));
(async () => {
  for (const [folder, width] of [
    ["desktop", 896],
    ["mobile", 544],
  ]) {
    const dir = path.join(root, folder, continuity ? "strips-continuity" : dense ? "strips-dense" : "strips");
    await fs.mkdir(dir, { recursive: true });
    const height = Math.round((width * 1458) / 1600);
    for (let start = 0; start < names.length; start += perSheet) {
      const cells = await Promise.all(
        names.slice(start, start + perSheet).map(async (name, i) => ({
          input: await sharp(
            path.join(root, folder, name + ".webp"),
          )
            .resize(width, height)
            .png()
            .toBuffer(),
          left: (i % columns) * width,
          top: Math.floor(i / columns) * height,
        })),
      );
      await sharp({
        create: {
          width: width * columns,
          height: height * 2,
          channels: 4,
          background: "#00000000",
        },
      })
        .composite(cells)
        .webp({
          quality: folder === "desktop" ? 84 : 80,
          effort: 4,
          alphaQuality: 94,
        })
        .toFile(path.join(dir, String(start / perSheet) + ".webp"));
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
