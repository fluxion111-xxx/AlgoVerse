const path = require("node:path"),
  fs = require("node:fs/promises"),
  sharp = require("sharp");
const root = path.resolve("public/explore-v41");
(async () => {
  for (const [folder, width] of [
    ["desktop", 896],
    ["mobile", 544],
  ]) {
    const dir = path.join(root, folder, "strips");
    await fs.mkdir(dir, { recursive: true });
    const height = Math.round((width * 1458) / 1600);
    for (let start = 0; start <= 180; start += 6) {
      const cells = await Promise.all(
        Array.from({ length: Math.min(6, 181 - start) }, async (_, i) => ({
          input: await sharp(
            path.join(
              root,
              folder,
              String(start + i).padStart(3, "0") + ".webp",
            ),
          )
            .resize(width, height)
            .png()
            .toBuffer(),
          left: (i % 3) * width,
          top: Math.floor(i / 3) * height,
        })),
      );
      await sharp({
        create: {
          width: width * 3,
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
        .toFile(path.join(dir, String(start / 6) + ".webp"));
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
