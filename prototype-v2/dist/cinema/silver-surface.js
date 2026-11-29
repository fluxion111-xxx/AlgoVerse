export function silverSurface(canvas) {
  const ctx = canvas.getContext("2d"),
    reduce = matchMedia("(prefers-reduced-motion:reduce)");
  if (!ctx) return () => {};
  let width = 0,
    height = 0,
    frame = 0,
    shown = false,
    last = 0,
    time = 0,
    mouse = 0.3;
  function paint() {
    ctx.clearRect(0, 0, width, height);
    for (let j = 0; j < 46; j++) {
      const v = j / 45;
      ctx.beginPath();
      for (let k = 0; k <= 75; k++) {
        const u = k / 75,
          x = u * width;
        const center = 0.5 + Math.sin(u * 6.2 + time * 0.27) * 0.19;
        const span =
          (v - 0.5) * (0.15 + Math.sin(u * 8.5 + time * 0.23) * 0.4) +
          0.025 * Math.sin(u * 17 + v * 3 + time * 0.3 + mouse);
        const y = (center + span) * height;
        k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      const energy = (Math.cos(v * 5.5 + time * 0.18) + 1) / 2;
      ctx.strokeStyle =
        "rgba(192,211,221," + (0.025 + 0.21 * energy ** 6) + ")";
      ctx.lineWidth = 0.7 + energy;
      ctx.stroke();
    }
  }
  function tick(now) {
    frame = 0;
    if (!shown || document.hidden || reduce.matches) return;
    if (now - last > 33) {
      time += Math.min(100, now - last) / 1000;
      last = now;
      paint();
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (shown && !document.hidden && !reduce.matches) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else paint();
  }
  const ro = new ResizeObserver(() => {
    const r = canvas.getBoundingClientRect();
    width = r.width;
    height = r.height;
    const d = Math.min(devicePixelRatio || 1, 1.3);
    canvas.width = width * d;
    canvas.height = height * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    paint();
  });
  const io = new IntersectionObserver(([e]) => {
    shown = e.isIntersecting;
    sync();
  });
  ro.observe(canvas);
  io.observe(canvas);
  const move = (e) => {
    mouse = e.clientX / Math.max(1, innerWidth);
  };
  canvas.parentElement.addEventListener("pointermove", move);
  document.addEventListener("visibilitychange", sync);
  reduce.addEventListener("change", sync);
  return () => {
    cancelAnimationFrame(frame);
    ro.disconnect();
    io.disconnect();
    canvas.parentElement.removeEventListener("pointermove", move);
    document.removeEventListener("visibilitychange", sync);
    reduce.removeEventListener("change", sync);
  };
}
