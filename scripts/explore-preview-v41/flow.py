"""Pack bidirectional motion vectors for the existing CAD frames (OpenCV + Pillow)."""

import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
PREVIEW = ROOT / "src/components/home/preview"
ASSETS = ROOT / "public/explore-v41"
SOURCE_WIDTH, SOURCE_HEIGHT = 432, 394
WIDTH, HEIGHT = 96, 88
COLS, ROWS = 6, 6
SCALE = 4


def ticks_for(bands, ticks_per_frame):
    for band in bands:
        start = band["start"] * ticks_per_frame
        length = round((band["end"] * ticks_per_frame - start) / band["step"])
        for offset in range(length):
            yield start + offset * band["step"]


def source(tick, ticks_per_frame):
    if tick % ticks_per_frame == 0:
        return ASSETS / "desktop" / f"{int(tick / ticks_per_frame):03}.webp"
    return ASSETS / "refinement/desktop" / f"{tick:g}.webp"


def main():
    plan = json.loads((PREVIEW / "refinement-plan.json").read_text(encoding="utf-8"))
    ticks_per_frame = plan["ticksPerFrame"]
    base = list(range(0, 241 * ticks_per_frame, ticks_per_frame))
    all_poses = sorted(set(base) | set(ticks_for(
        plan["bands"] + plan["extraBands"] + plan["continuityBands"], ticks_per_frame
    )))
    pairs = sorted(set(zip(all_poses, all_poses[1:])) | set(zip(base, base[1:])))
    manifest = dict(width=WIDTH, height=HEIGHT, columns=COLS, rows=ROWS,
                    sourceWidth=SOURCE_WIDTH, sourceHeight=SOURCE_HEIGHT, scale=SCALE, pairs=pairs)
    cv2.setNumThreads(3)
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    dis.setFinestScale(0)
    images = {}

    def grayscale(tick):
        if tick not in images:
            with Image.open(source(tick, ticks_per_frame)) as image:
                rgba = np.asarray(image.convert("RGBA").resize((SOURCE_WIDTH, SOURCE_HEIGHT), Image.Resampling.LANCZOS))
            g = cv2.cvtColor(rgba, cv2.COLOR_RGBA2GRAY)
            images[tick] = ((g.astype(np.uint16) * rgba[:, :, 3]) // 255).astype(np.uint8)
        return images[tick]

    folder = ASSETS / "flow"
    folder.mkdir(exist_ok=True)
    per_sheet = COLS * ROWS
    for offset in range(0, len(pairs), per_sheet):
        tile = np.full((ROWS * HEIGHT, COLS * WIDTH, 4), 128, dtype=np.uint8)
        for index, (a, b) in enumerate(pairs[offset:offset + per_sheet]):
            first, second = grayscale(a), grayscale(b)
            forward = cv2.resize(dis.calc(first, second, None), (WIDTH, HEIGHT), interpolation=cv2.INTER_AREA)
            backward = cv2.resize(dis.calc(second, first, None), (WIDTH, HEIGHT), interpolation=cv2.INTER_AREA)
            flow = np.concatenate((forward, backward), axis=2)
            x, y = index % COLS * WIDTH, index // COLS * HEIGHT
            tile[y:y + HEIGHT, x:x + WIDTH] = np.clip(np.rint(flow * SCALE) + 128, 0, 255).astype(np.uint8)
            for earlier in list(images):
                if earlier < a:
                    del images[earlier]
        Image.fromarray(tile, "RGBA").save(folder / f"{offset // per_sheet}.png", optimize=True)
        print(f"{min(offset + per_sheet, len(pairs))}/{len(pairs)} paired poses", flush=True)
    (PREVIEW / "flow-plan.json").write_text(json.dumps(manifest, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
