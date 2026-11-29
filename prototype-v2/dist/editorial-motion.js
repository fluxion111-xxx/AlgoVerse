export function mountEditorialMotion(root) {
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const story = root.querySelector(".home-selection");
  const end = root.querySelector(".dark-section");
  const canvas = document.createElement("canvas");
  canvas.className = "fluid-ink";
  canvas.setAttribute("aria-hidden", "true");
  end.prepend(canvas);
  const ctx = canvas.getContext("2d");
  let visible = false,
    frame = 0,
    last = 0,
    time = 0;
  let targetY = 0,
    offsetY = 0;
  function pointerMove(event) {
    if (media.matches || event.pointerType === "touch") return;
    const box = end.getBoundingClientRect();
    targetY = (event.clientY - box.top) / box.height - 0.5;
  }
  function pointerLeave() {
    targetY = 0;
  }
  function draw() {
    if (!ctx) return;
    const w = canvas.width,
      h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    // Closely spaced curves fold over one another like a ribbon of ink.
    for (let strand = 0; strand < 50; strand++) {
      const s = strand / 49;
      ctx.beginPath();
      for (let j = 0; j <= 75; j++) {
        const x = j / 75;
        const bend = Math.sin(x * 6.4 - time * 0.25) * Math.sin(x * 2.7 + 0.4);
        const spread = 0.09 + 0.15 * Math.sin(x * 5.7 + time * 0.13);
        const y =
          0.47 +
          0.2 * bend +
          (s - 0.5) * spread +
          0.08 * Math.sin(x * 7 + s * 3.8 + time * 0.23) +
          offsetY * x * 0.18;
        if (j === 0) ctx.moveTo(x * w, y * h);
        else ctx.lineTo(x * w, y * h);
      }
      ctx.strokeStyle = `rgba(198,184,156,${0.027 + 0.1 * Math.pow(Math.sin(s * Math.PI), 3)})`;
      ctx.lineWidth = Math.max(0.7, w / 1250);
      ctx.stroke();
    }
  }
  function tick(now) {
    frame = 0;
    if (!visible || media.matches || document.hidden) return;
    if (now - last >= 42) {
      time += Math.min((now - last) / 1000, 0.08);
      offsetY += (targetY - offsetY) * 0.13;
      last = now;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    draw();
    if (visible && !media.matches && !document.hidden)
      frame = requestAnimationFrame(tick);
  }
  const resize = new ResizeObserver(() => {
    canvas.width = Math.max(1, Math.min(1200, Math.round(canvas.clientWidth)));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight));
    sync();
  });
  resize.observe(canvas);
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.target === end) {
        visible = entry.isIntersecting;
        sync();
      } else if (entry.isIntersecting) {
        entry.target.classList.add("section-reveal");
        observer.unobserve(entry.target);
      }
    }
  });
  observer.observe(end);
  root
    .querySelectorAll(".feature-info,.home-index,.dark-section .section-top")
    .forEach((el) => observer.observe(el));
  let scrollFrame = 0;
  function scroll() {
    if (scrollFrame || media.matches) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      const top = story.getBoundingClientRect().top;
      story.style.setProperty(
        "--story-drift",
        Math.max(-9, Math.min(9, (innerHeight * 0.6 - top) * 0.045)) + "px",
      );
    });
  }
  media.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("scroll", scroll, { passive: true });
  end.addEventListener("pointermove", pointerMove, { passive: true });
  end.addEventListener("pointerleave", pointerLeave);
  return () => {
    cancelAnimationFrame(frame);
    cancelAnimationFrame(scrollFrame);
    resize.disconnect();
    observer.disconnect();
    media.removeEventListener("change", sync);
    document.removeEventListener("visibilitychange", sync);
    window.removeEventListener("scroll", scroll);
    end.removeEventListener("pointermove", pointerMove);
    end.removeEventListener("pointerleave", pointerLeave);
  };
}
