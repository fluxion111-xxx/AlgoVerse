// One signed destination for every wheel delta, including a direction reversal.
export function wheelScroll(
  container: HTMLElement,
  reduced: () => boolean,
  onMove: () => void,
) {
  let frame = 0;
  let from = 0;
  let target = 0;
  let started = 0;
  let duration = 0;
  let written = scrollY;

  function cancel() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function step(now: number) {
    frame = 0;
    if (document.hidden || reduced() || Math.abs(scrollY - written) > 2) return;
    const progress = Math.max(0, Math.min(1, (now - started) / duration));
    written = Math.round(from + (target - from) * progress * (2 - progress));
    window.scrollTo({ top: written, behavior: "instant" });
    onMove();
    if (progress < 1) frame = requestAnimationFrame(step);
  }
  function wheel(event: WheelEvent) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || reduced() ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        event.target instanceof Element &&
        event.target.closest("input,textarea,select,[contenteditable],.v41-ask")) return;
    const bounds = container.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= innerHeight) return;
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? innerHeight : 1;
    const delta = event.deltaY * unit;
    if (!delta) return;
    const limit = document.documentElement.scrollHeight - innerHeight;
    const position = scrollY;
    const continuing = frame && Math.abs(position - written) <= 2;
    if (!frame && (position <= 0 && delta < 0 || position >= limit && delta > 0)) return;
    event.preventDefault();
    // Keep all unfinished signed displacement. Smaller deltas and reversals
    // update the same destination, so switching devices cannot discard input.
    const destination = continuing || !frame && Math.round(target) === position ? target : position;
    target = Math.max(0, Math.min(limit, destination + delta));
    cancel();
    from = position;
    written = position;
    duration = Math.max(1, Math.min(70, Math.abs(target - from) * 0.3));
    started = performance.now();
    frame = requestAnimationFrame(step);
  }
  window.addEventListener("wheel", wheel, { passive: false });
  window.addEventListener("keydown", cancel);
  window.addEventListener("pointerdown", cancel, { passive: true });
  window.addEventListener("touchstart", cancel, { passive: true });
  document.addEventListener("visibilitychange", cancel);
  return () => {
    cancel();
    window.removeEventListener("wheel", wheel);
    window.removeEventListener("keydown", cancel);
    window.removeEventListener("pointerdown", cancel);
    window.removeEventListener("touchstart", cancel);
    document.removeEventListener("visibilitychange", cancel);
  };
}
