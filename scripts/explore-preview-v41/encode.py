"""Encode Chrome's native timestamped captures to an ordinary 30 fps MP4.
Usage: python encode.py capture-directory output.mp4 (requires PyAV and Pillow).
"""
from pathlib import Path
import bisect
import json
import sys
from PIL import Image
import av

frames = Path(sys.argv[1])
times = json.loads((frames / "timestamps.json").read_text(encoding="utf-8"))
with av.open(sys.argv[2], "w") as container:
    stream = container.add_stream("libx264", rate=30)
    stream.width, stream.height = Image.open(frames / "0.jpg").size
    stream.pix_fmt = "yuv420p"
    stream.options = {"crf": "19", "preset": "fast"}
    last, image = -1, None
    for tick in range(round((times[-1] + 0.45) * 30)):
        i = max(0, bisect.bisect_right(times, tick / 30) - 1)
        if i != last:
            with Image.open(frames / f"{i}.jpg") as file:
                image = file.convert("RGB")
            last = i
        sample = av.VideoFrame.from_image(image)
        sample.pts = tick
        for packet in stream.encode(sample):
            container.mux(packet)
    for packet in stream.encode():
        container.mux(packet)

