export function beginSilk(root) {
  const canvas = root.querySelector(".field-silk"),
    stage = root.querySelector(".cover-stage");
  const ctx = canvas.getContext("2d"),
    reduce = matchMedia("(prefers-reduced-motion: reduce)");
  if (!ctx) return () => {};
  let w = 0,
    h = 0,
    frame = 0,
    visible = true,
    elapsed = 0,
    then = 0,
    scroll = 0,
    until = 0;
  function paint() {
    ctx.clearRect(0, 0, w, h);
    const t = elapsed * 0.00016 + scroll * 0.48;
    // A folded surface behind the headline. Spacing and opacity follow its curvature.
    for (let j = 0; j < 66; j++) {
      const v = j / 65;
      ctx.beginPath();
      const shade = Math.sin(v * Math.PI);
      ctx.strokeStyle = `rgba(176,191,202,${0.035 + 0.2 * shade ** 3})`;
      ctx.lineWidth = 0.7 + (1 - v) * 0.65;
      for (let k = 0; k <= 84; k++) {
        const u = k / 84,
          xx = (u * 1.48 - 0.3) * w;
        const base =
          0.77 -
          0.34 * Math.sin(u * 5.7 + t * 0.22) +
          0.11 * Math.sin(u * 8 + t * 0.3);
        const fold =
          (v - 0.5) * (0.1 + 0.38 * Math.sin(u * 5.9 + v * 2.5 + t * 0.32)) +
          0.024 * Math.cos(u * 17 + v * 4 + t * 0.3);
        const yy = (base + fold) * h;
        if (k) ctx.lineTo(xx, yy);
        else ctx.moveTo(xx, yy);
      }
      ctx.stroke();
    }
  }
  function resize() {
    const rect = canvas.getBoundingClientRect(),
      ratio = Math.min(devicePixelRatio || 1, 1.4);
    w = rect.width;
    h = rect.height;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint();
  }
  function tick(now) {
    frame = 0;
    if (!visible || document.hidden || reduce.matches || now > until) return;
    if (now - then >= 40) {
      elapsed += Math.min(now - then, 100);
      then = now;
      paint();
    }
    frame = requestAnimationFrame(tick);
  }
  function wake() {
    until = performance.now() + 2300;
    if (!frame && visible && !document.hidden && !reduce.matches) {
      then = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    then = performance.now();
    if (visible && !document.hidden && !reduce.matches) wake();
    else paint();
  }
  function move() {
    if (!visible) return;
    scroll = reduce.matches
      ? 0
      : Math.max(
          0,
          Math.min(1, -stage.getBoundingClientRect().top / stage.offsetHeight),
        );
    stage.style.setProperty("--travel", String(scroll));
    wake();
  }
  const observe = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    move();
    sync();
  });
  const size = new ResizeObserver(resize);
  size.observe(canvas);
  observe.observe(stage);
  stage.parentElement.addEventListener("pointerdown", wake);
  stage.addEventListener("pointerenter", wake);
  window.addEventListener("scroll", move, { passive: true });
  reduce.addEventListener("change", move);
  reduce.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  return () => {
    stage.parentElement?.removeEventListener("pointerdown", wake);
    stage.removeEventListener("pointerenter", wake);
    size.disconnect();
    observe.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", move);
    reduce.removeEventListener("change", move);
    reduce.removeEventListener("change", sync);
    document.removeEventListener("visibilitychange", sync);
  };
}
