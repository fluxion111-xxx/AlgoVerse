import { workstation } from "./workstation";

// Homography of the four LCD corners, exported through the CAD camera and the
// exact same crop as the image sequence. Use the displayed frame (including cache misses).
function projection(q: number[], width: number) {
  const h = (width * 1458) / 1600;
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  const dx1 = x1 - x2,
    dx2 = x3 - x2,
    dy1 = y1 - y2,
    dy2 = y3 - y2;
  const dx = x0 - x1 + x2 - x3,
    dy = y0 - y1 + y2 - y3,
    den = dx1 * dy2 - dx2 * dy1;
  const g = (dx * dy2 - dx2 * dy) / den,
    k = (dx1 * dy - dx * dy1) / den;
  return (
    "matrix3d(" +
    [
      x1 - x0 + g * x1,
      ((y1 - y0 + g * y1) * h) / width,
      0,
      g / width,
      ((x3 - x0 + k * x3) * width) / h,
      y3 - y0 + k * y3,
      0,
      k / h,
      0,
      0,
      1,
      0,
      x0 * width,
      y0 * h,
      0,
      1,
    ].join(",") +
    ")"
  );
}
export function lcdDisplay(canvas: HTMLCanvasElement) {
  const abort = new AbortController();
  let quads: number[][] = [],
    draw: ReturnType<typeof workstation> | undefined;
  let enabled = false,
    frame = -1,
    width = 0,
    timer = 0,
    start = 0,
    elapsed = 0,
    requested = false;
  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = 0;
      elapsed += (performance.now() - start) / 1000;
    }
    canvas.style.visibility = "hidden";
  }
  function sync() {
    if (!enabled || frame < 0 || frame >= 56 || !width) {
      stop();
      return;
    }
    if (!requested) {
      requested = true;
      void prepare();
    }
    const lower = Math.floor(frame);
    const quad = quads[lower];
    if (!draw || !quad) return;
    const upper = quads[lower + 1];
    const fraction = frame - lower;
    const corners = fraction && upper
      ? quad.map((coordinate, i) => coordinate + fraction * (upper[i] - coordinate))
      : quad;
    canvas.style.transform = projection(corners, width);
    canvas.style.opacity = String(Math.min(1, (56 - frame) / 9) * 0.96);
    canvas.style.visibility = "visible";
    if (!timer) {
      start = performance.now();
      const paint = () => {
        draw!(elapsed + (performance.now() - start) / 1000);
      };
      paint();
      timer = window.setInterval(paint, 400);
    }
  }
  async function prepare() {
    try {
      const [coords, img] = await Promise.all(
        ["lcd-projection.json", "port-board.webp"].map((file) =>
          fetch("/explore-v41/" + file, { signal: abort.signal }),
        ),
      );
      if (!coords.ok || !img.ok) return;
      const [q, blob] = await Promise.all([
        coords.json() as Promise<number[][]>,
        img.blob(),
      ]);
      const plate = await createImageBitmap(blob);
      try {
        if (abort.signal.aborted) return;
        draw = workstation(canvas, plate);
        quads = q;
      } finally {
        plate.close();
      }
      sync();
    } catch {
      /* The physically rendered workbench remains on the LCD. */
    }
  }
  return {
    frame(value: number) {
      frame = value;
      sync();
    },
    set(size: number, visible: boolean) {
      if (width === size && visible === enabled) return;
      width = size;
      enabled = visible;
      sync();
    },
    dispose() {
      stop();
      abort.abort();
    },
  };
}
