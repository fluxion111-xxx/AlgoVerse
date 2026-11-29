export function mountFoldGrid(canvas) {
  const context = canvas.getContext("2d");
  if (!context) return () => {};

  const band = canvas.parentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let frame = 0;
  let visible = false;
  let pointer = null;

  function draw() {
    frame = 0;
    if (!width || !height || document.hidden) return;
    const bounds = band.getBoundingClientRect();
    const progress = reduced.matches ? 0.5
      : Math.max(0, Math.min(1, (innerHeight - bounds.top) / (innerHeight + height)));
    const compact = width < 650;
    const center = width * (compact ? 0.57 : 0.64);
    const extent = width * (compact ? 0.56 : 0.40);
    const phase = progress * 4.6;

    function point(u, v) {
      const taper = 1 - 0.65 * u * u;
      const distance = pointer === null ? 9 : u - pointer;
      const dip = pointer === null ? 0 : 0.27 * Math.exp(-5.5 * distance * distance);
      const fold = taper * (
        0.17 * Math.sin(4.1 * u + 2.1 * v + phase) +
        0.075 * Math.sin(7 * u - 1.2 * v + phase * 0.45) +
        dip * (0.65 + 0.35 * Math.cos(v * 1.6))
      );
      return [
        center + extent * (u * (0.91 + 0.12 * v) + 0.035 * v),
        height * (0.48 + 0.16 * v + fold),
      ];
    }

    const ink = context.createLinearGradient(center - extent, 0, center + extent, 0);
    ink.addColorStop(0, "#adbcb800");
    ink.addColorStop(0.30, "#adbcb866");
    ink.addColorStop(0.69, "#b6c4bc99");
    ink.addColorStop(1, "#adbcb800");
    context.clearRect(0, 0, width, height);
    context.strokeStyle = ink;
    context.lineWidth = 0.85;

    function curve(value, steps, alongSurface) {
      context.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = 2 * i / steps - 1;
        const [x, y] = alongSurface ? point(t, value) : point(value, t);
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    }

    const rows = compact ? 9 : 15;
    const columns = compact ? 11 : 22;
    for (let row = 0; row <= rows; row++) {
      context.globalAlpha = 0.22 + 0.44 * Math.sin(Math.PI * row / rows);
      curve(2 * row / rows - 1, compact ? 38 : 66, true);
    }
    context.globalAlpha = 0.30;
    for (let column = 0; column <= columns; column++)
      curve(2 * column / columns - 1, 15, false);
    context.globalAlpha = 1;
  }

  function requestPaint() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function onScroll() {
    if (!reduced.matches) requestPaint();
  }
  function onPointer(event) {
    if (reduced.matches || event.pointerType !== "mouse") return;
    const { left } = band.getBoundingClientRect();
    const compact = width < 650;
    pointer = ((event.clientX - left) / Math.max(width, 1) - (compact ? 0.57 : 0.64)) /
      (compact ? 0.56 : 0.40);
    requestPaint();
  }
  function resetPointer() {
    pointer = null;
    requestPaint();
  }

  const resize = new ResizeObserver(([entry]) => {
    ({ width, height } = entry.contentRect);
    const density = Math.min(devicePixelRatio || 1, 1.25);
    canvas.width = Math.max(1, Math.round(width * density));
    canvas.height = Math.max(1, Math.round(height * density));
    context.setTransform(density, 0, 0, density, 0, 0);
    requestPaint();
  });
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) requestPaint();
    else {
      cancelAnimationFrame(frame);
      frame = 0;
      pointer = null;
    }
  });
  resize.observe(canvas);
  observer.observe(band);
  window.addEventListener("scroll", onScroll, { passive: true });
  band.addEventListener("pointermove", onPointer, { passive: true });
  band.addEventListener("pointerleave", resetPointer);
  reduced.addEventListener("change", resetPointer);
  document.addEventListener("visibilitychange", requestPaint);
  return () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    observer.disconnect();
    window.removeEventListener("scroll", onScroll);
    band.removeEventListener("pointermove", onPointer);
    band.removeEventListener("pointerleave", resetPointer);
    reduced.removeEventListener("change", resetPointer);
    document.removeEventListener("visibilitychange", requestPaint);
  };
}
