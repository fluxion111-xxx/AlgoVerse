"""Measure presentation frames of the original recording. No external services."""
import argparse
import csv
import hashlib
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont


OUT = Path(__file__).resolve().parent
ROOT = OUT.parents[2]
sys.path.insert(0, str(ROOT / ".algoverse-study" / "cv"))
import cv2

BIN = next((ROOT / ".algoverse-study" / "ff").glob("*/bin"))
W, H = 640, 360
REGIONS = {
    "nav": (36, 57, 447, 70),
    "heading": (38, 82, 252, 227),
    "media": (280, 85, 474, 224),
    "lower": (60, 232, 473, 297),
    "room": (581, 50, 639, 340),
}
FONT = ImageFont.load_default()
SEQUENCES = {
    "scroll-in": list(range(75, 95, 2)),
    "surface-form": [90, 96, 102, 108, 114, 120, 132, 144, 156, 168],
    "fluid-footer": list(range(432, 492, 6)),
    "footer-to-hero": list(range(535, 555, 2)),
    "gallery-to-hero": list(range(674, 689)),
    "text-crop": list(range(725, 750, 2)),
    "closing-scroll": list(range(800, 860, 4)),
}


def camera_motion(before, after, mask):
    points = cv2.goodFeaturesToTrack(before, 120, .009, 4, mask=mask)
    if points is None or len(points) < 5:
        return None, 0
    tracked, status, _ = cv2.calcOpticalFlowPyrLK(
        before, after, points, None, winSize=(15, 15), maxLevel=2
    )
    valid = status.reshape(-1).astype(bool)
    if valid.sum() < 5:
        return None, 0
    matrix, inliers = cv2.estimateAffinePartial2D(
        points[valid], tracked[valid], method=cv2.RANSAC, ransacReprojThreshold=1.8
    )
    if matrix is None or inliers.sum() < 5:
        return None, 0
    return matrix, int(inliers.sum())


def place(sheet, image, slot, cols, w, h, label):
    thumb = Image.fromarray(cv2.cvtColor(cv2.resize(image, (w, h), interpolation=cv2.INTER_AREA),
                                         cv2.COLOR_BGR2RGB))
    x, y = (slot % cols) * w, (slot // cols) * (h + 16)
    sheet.paste(thumb, (x, y))
    ImageDraw.Draw(sheet).text((x + 3, y + h + 1), label, font=FONT, fill="#eeeeee")


def run(video):
    probe = subprocess.check_output([
        str(BIN / "ffprobe.exe"), "-v", "error", "-select_streams", "v:0", "-show_entries",
        "frame=best_effort_timestamp_time,key_frame", "-of", "json", str(video)
    ])
    frames = json.loads(probe)["frames"]
    source_hash = hashlib.sha256(video.read_bytes()).hexdigest()
    ff = subprocess.Popen([
        str(BIN / "ffmpeg.exe"), "-v", "error", "-i", str(video), "-map", "0:v:0",
        "-vf", f"scale={W}:{H}:flags=area", "-fps_mode", "passthrough",
        "-pix_fmt", "bgr24", "-f", "rawvideo", "-"
    ], stdout=subprocess.PIPE)
    # Track features on top bezel, persistent browser chrome, and the room outside the screen.
    mask = np.zeros((H, W), dtype=np.uint8)
    mask[:27, 22:466] = 255
    mask[20:350, 580:] = 255
    overview = Image.new("RGB", (216 * 7, (122 + 16) * 9))
    samples = {k: Image.new("RGB", (318 * 5, 193 * ((len(v) + 4) // 5)))
               for k, v in SEQUENCES.items()}
    rows = []
    before = None
    for i, metadata in enumerate(frames):
        raw = ff.stdout.read(W * H * 3)
        if len(raw) != W * H * 3:
            raise ValueError(f"Decode stopped at {i}")
        image = np.frombuffer(raw, np.uint8).reshape((H, W, 3))
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        stamp = metadata["best_effort_timestamp_time"]
        row = dict(frame=i, pts_s=stamp, keyframe=metadata["key_frame"],
                   full_luma=round(float(gray.mean()), 3))
        aligned = None
        if before is not None:
            transform, confidence = camera_motion(before, gray, mask)
            row["camera_inliers"] = confidence
            if transform is not None:
                p = transform @ np.array([W / 2, H / 2, 1.])
                row["camera_dx"], row["camera_dy"] = np.round(p - [W / 2, H / 2], 3)
                aligned = cv2.warpAffine(before, transform, (W, H), flags=cv2.INTER_LINEAR,
                                         borderMode=cv2.BORDER_REPLICATE)
        for name, (x, y, right, bottom) in REGIONS.items():
            region = gray[y:bottom, x:right]
            row[name + "_luma"] = round(float(region.mean()), 3)
            if before is not None:
                d = cv2.absdiff(before[y:bottom, x:right], region)
                row[name + "_mad"] = round(float(d.mean()), 3)
            if aligned is not None:
                d = cv2.absdiff(aligned[y:bottom, x:right], region)
                row[name + "_aligned_mad"] = round(float(d.mean()), 3)
                row[name + "_changed_pct"] = round(float((d > 14).mean() * 100), 2)
        before = gray
        rows.append(row)
        slot = i % 180
        if slot == 0:
            strip = Image.new("RGB", (144 * 12, (81 + 16) * 15))
        place(strip, image, slot, 12, 144, 81, f"f{i:03}  {float(stamp):05.2f}s")
        if slot == 179 or i + 1 == len(frames):
            strip.save(OUT / f"frames-{i-slot:03}-{i:03}.jpg", quality=86, optimize=True)
        if i % 15 == 0:
            place(overview, image, i // 15, 7, 216, 122, f"f{i:03}  {float(stamp):05.2f}s")
        for name, indices in SEQUENCES.items():
            if i in indices:
                place(samples[name], image[38:318, 10:513], indices.index(i), 5, 318, 177,
                      f"f{i:03}  {float(stamp):05.2f}s")
    if ff.stdout.read(1) or ff.wait() != 0:
        raise ValueError("Frame metadata and decode mismatched")
    overview.save(OUT / "half-seconds.jpg", quality=89, optimize=True)
    for name, sample in samples.items():
        sample.save(OUT / f"detail-{name}.jpg", quality=92, optimize=True)
    with (OUT / "frames.csv").open("w", encoding="utf8", newline="") as csvfile:
        fields = list(dict.fromkeys(k for row in rows for k in row))
        writer = csv.DictWriter(csvfile, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)
    print(source_hash, len(rows), rows[-1]["pts_s"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("video", type=Path)
    run(parser.parse_args().video)
