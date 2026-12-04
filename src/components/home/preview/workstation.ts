// Shared by the offline LCD texture and the on-page display. The Sobel pass
// operates on a raster of the actual MNT I/O board from the assembly.
export const lcdWidth = 960,
  lcdHeight = 576;
export function workstation(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
) {
  canvas.width = lcdWidth;
  canvas.height = lcdHeight;
  const ctx = canvas.getContext("2d")!;
  const photo = document.createElement("canvas");
  photo.width = 572;
  photo.height = 260;
  const pc = photo.getContext("2d", { willReadFrequently: true })!;
  pc.fillStyle = "#191b1d";
  pc.fillRect(0, 0, 572, 260);
  pc.drawImage(source, 0, 0, 572, 260);
  const pixels = pc.getImageData(0, 0, 572, 260).data,
    lum = new Uint8Array(572 * 260);
  for (let i = 0; i < lum.length; i++)
    lum[i] = Math.round(
      0.2126 * pixels[4 * i] +
        0.7152 * pixels[4 * i + 1] +
        0.0722 * pixels[4 * i + 2],
    );
  const edges = document.createElement("canvas");
  edges.width = 572;
  edges.height = 260;
  const ec = edges.getContext("2d")!,
    out = ec.createImageData(572, 260),
    counts = new Uint32Array(573);
  for (let x = 0; x < 572; x++) {
    let count = 0;
    for (let y = 0; y < 260; y++) {
      const p = y * 572 + x;
      let mag = 0;
      if (x > 0 && x < 571 && y > 0 && y < 259) {
        const a = p - 572,
          b = p + 572;
        const gx =
          lum[a + 1] +
          2 * lum[p + 1] +
          lum[b + 1] -
          lum[a - 1] -
          2 * lum[p - 1] -
          lum[b - 1];
        const gy =
          lum[b - 1] +
          2 * lum[b] +
          lum[b + 1] -
          lum[a - 1] -
          2 * lum[a] -
          lum[a + 1];
        mag = Math.min(255, Math.hypot(gx, gy) * 0.85);
      }
      if (mag > 45) count++;
      const s = 22 + Math.min(210, mag);
      out.data.set([s, s + 1, s + 2, 255], 4 * p);
    }
    counts[x + 1] = counts[x] + count;
  }
  ec.putImageData(out, 0, 0);
  const mono = 'Consolas, "SFMono-Regular", monospace',
    sans = 'Arial, "Microsoft YaHei", sans-serif';
  function type(
    value: string,
    x: number,
    y: number,
    size: number,
    color = "#b8bfc2",
    face = mono,
    weight = 400,
  ) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${face}`;
    ctx.fillText(value, x, y);
  }
  function line(
    x: number,
    y: number,
    x1: number,
    y1: number,
    color: string,
    weight = 1,
  ) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.moveTo(x, y);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  function sample(channel: number, t: number) {
    const phase = channel * 13;
    return (
      [0.48, 0.63, 0.38][channel] +
      (0.1 * Math.sin(t * 0.49 + phase) +
        0.065 * Math.sin(t * 1.39 + phase) +
        0.028 * Math.cos(t * 2.6 + phase)) *
        (channel === 2 ? 0.25 : 1)
    );
  }
  return function paint(seconds: number) {
    ctx.fillStyle = "#111417";
    ctx.fillRect(0, 0, 960, 576);
    ctx.fillStyle = "#191c1e";
    ctx.fillRect(0, 0, 960, 42);
    type("render@local", 19, 27, 18, "#e2e5e5");
    type("/  board-inspector", 163, 27, 17, "#a7afb2");
    ctx.fillStyle = "#82c6bb";
    ctx.beginPath();
    ctx.arc(872, 20, 4, 0, 2 * Math.PI);
    ctx.fill();
    type("RUN", 887, 27, 17, "#c7d6d6");
    line(316, 42, 316, 576, "#424648");
    type("SYSTEM", 20, 75, 17, "#e4e8e8");
    type("模拟遥测", 220, 74, 16, "#b6bdbd", sans);
    ["CPU", "GPU", "MEM"].forEach((label, j) => {
      const y = 105 + 98 * j,
        v = sample(j, seconds);
      type(label, 20, y + 9, 18, "#c3c9c9");
      type(
        j === 2 ? (v * 16).toFixed(1) + " GiB" : Math.round(v * 100) + "%",
        195,
        y + 9,
        26,
        "#e1e7e7",
        mono,
        500,
      );
      line(20, y + 56, 290, y + 56, "#3d4244");
      ctx.beginPath();
      for (let i = 0; i < 57; i++) {
        const x = 20 + i * 4.8,
          h = y + 55 - sample(j, seconds + (i - 56) * 0.29) * 48;
        if (i === 0) ctx.moveTo(x, h);
        else ctx.lineTo(x, h);
      }
      ctx.strokeStyle = j === 0 ? "#88c8be" : j === 1 ? "#a5b9bc" : "#818b90";
      ctx.lineWidth = 2.6;
      ctx.stroke();
    });
    line(19, 379, 291, 379, "#3d4244");
    type("PID   PROCESS", 20, 409, 17, "#acb4b4");
    type("STATE", 243, 409, 16, "#9aa4a8");
    [
      ["021", "raster", "ready"],
      ["037", "sobel", "run"],
      ["043", "stdout", "wait"],
    ].forEach(([pid, name, state], i) => {
      const y = 443 + i * 38;
      type(pid, 20, y, 17, "#848d91");
      type(name, 86, y, 19, "#cbd0d0");
      type(state, 238, y, 17, state === "run" ? "#8cc5bc" : "#919a9e");
    });
    type("VIEWPORT", 337, 75, 16, "#a3acb0");
    type("port-board.step", 457, 75, 19, "#e1e4e5");
    const columnAt = (t: number) =>
      Math.round(572 * (0.56 + 0.18 * Math.sin(t * 0.27)));
    const cut = columnAt(seconds);
    const x = 345,
      y = 93;
    ctx.drawImage(photo, x, y);
    ctx.drawImage(edges, cut, 0, 572 - cut, 260, x + cut, y, 572 - cut, 260);
    line(x + cut, y + 4, x + cut, y + 256, "#93bfb7", 1);
    type("SHADED", x + 8, y + 22, 14, "#bbc0c0");
    type("EDGES", x + 513, y + 22, 14, "#bec2c3");
    line(318, 372, 960, 372, "#434749");
    type("edge_pass.py", 338, 403, 20, "#dbe0df");
    type("gx, gy", 339, 440, 20, "#a6c5be");
    type("= sobel(luma)", 427, 440, 20, "#c0c6c6");
    type("edges", 339, 469, 20, "#a6c5be");
    type("= hypot(gx, gy)", 412, 469, 20, "#c0c6c6");
    line(338, 488, 935, 488, "#32373a");
    type("$", 339, 523, 19, "#86c6b9");
    type("scan  " + cut + "/572 columns", 367, 523, 19, "#d2d7d7");
    const tick = Math.floor(seconds / 3) * 3,
      loggedCut = columnAt(tick);
    type(
      "[" +
        String(tick).padStart(3, "0") +
        "s]  " +
        counts[loggedCut] +
        " edge pixels",
      339,
      554,
      17,
      "#9da7aa",
    );
    if (seconds % 2.8 < 1.7) {
      ctx.fillStyle = "#b2c0bd";
      ctx.fillRect(591, 453, 2, 18);
    }
  };
}
