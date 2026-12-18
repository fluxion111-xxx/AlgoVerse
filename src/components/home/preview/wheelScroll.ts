const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function wheelScroll(
  container: HTMLElement,
  reduced: () => boolean,
  onMove: () => void,
) {
  let frame = 0;
  let repaintPending = false;
  let written = scrollY;
  let requested = Math.round(written);
  let visual: number | undefined;
  let target = written;
  let position = written;
  let velocity = 0;
  let updated = 0;
  let response = 0.027;
  let top = 0;
  let bottom = 0;
  let limit = 0;

  function cancel(redraw = true) {
    cancelAnimationFrame(frame);
    frame = 0;
    const resync = visual !== undefined || repaintPending;
    repaintPending = false;
    visual = undefined;
    written = target = position = scrollY;
    requested = Math.round(written);
    velocity = 0;
    if (resync && redraw) onMove();
  }
  function advance(timestamp: number) {
    // Drive the spring strictly from the monotonic rAF VSYNC clock so
    // wheel events arriving just before rAF never cause zero-delta/double-jump frames.
    const rawElapsed = updated ? Math.max(0, timestamp - updated) : 16.67;
    const elapsed = Math.min(20, rawElapsed);
    updated = timestamp;
    const offset = position - target;
    // Keep damping smooth into rest without a harsh brake cliff.
    const close = clamp(1 - Math.abs(offset) / 10, 0, 1);
    const damping = response + 0.006 * close * close * (3 - 2 * close);
    const slope = velocity + damping * offset;
    const decay = Math.exp(-damping * elapsed);
    const next = target + (offset + slope * elapsed) * decay;
    position = clamp(next, 0, limit);
    velocity = position === next ? (velocity - damping * slope * elapsed) * decay : 0;
  }
  function step(timestamp: number) {
    frame = 0;
    if (document.hidden || reduced() || Math.abs(scrollY - written) > 2) {
      cancel();
      return;
    }
    const previous = visual ?? written;
    advance(timestamp);
    const moving = Math.abs(target - position) > 0.08 || Math.abs(velocity) > 0.014;
    const next = Math.round(moving ? position : target);
    if (requested !== next) {
      requested = next;
      window.scrollTo({ top: next, behavior: "instant" });
      written = scrollY;
    }
    // Preserve subpixel input at rest as well as during motion. The next
    // gesture starts at this same pose even when the document rounded it.
    visual = moving ? position : target;
    const repaint = repaintPending || visual !== previous;
    repaintPending = false;
    if (repaint) onMove();
    if (moving) frame = requestAnimationFrame(step);
    else {
      position = target;
      velocity = 0;
      updated = 0;
    }
  }
  function wheel(event: WheelEvent) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || reduced() ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        event.target instanceof Element &&
        event.target.closest("input,textarea,select,[contenteditable],.v41-ask")) return;
    if (bottom <= scrollY || top >= scrollY + innerHeight) return;
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? innerHeight : 1;
    const delta = event.deltaY * unit;
    if (!delta) return;
    if (!event.cancelable) return;
    if (Math.abs(scrollY - written) > 2 || (!frame && Math.abs(scrollY - written) > 1.2)) cancel();
    if (!frame && (scrollY <= 0 && delta < 0 || scrollY >= limit && delta > 0)) return;
    event.preventDefault();
    const nextTarget = clamp(target + delta, 0, limit);
    if (nextTarget === target) return;
    if (!frame) updated = 0;
    // Keep small and medium wheel clicks on a consistent, smooth response curve
    // so consecutive notches blend continuously without lurch-and-brake steps.
    const braking = velocity * (nextTarget - position) < 0;
    const notch = clamp((Math.abs(delta) - 24) / 60, 0, 1);
    response = braking ? 0.042 : 0.028 - (0.005 * notch * notch * (3 - 2 * notch));
    target = nextTarget;
    if (!frame) frame = requestAnimationFrame(step);
  }
  const cancelInput = () => cancel();
  window.addEventListener("wheel", wheel, { passive: false });
  window.addEventListener("keydown", cancelInput);
  window.addEventListener("pointerdown", cancelInput, { passive: true });
  window.addEventListener("touchstart", cancelInput, { passive: true });
  document.addEventListener("visibilitychange", cancelInput);
  function dispose() {
    cancel(false);
    window.removeEventListener("wheel", wheel);
    window.removeEventListener("keydown", cancelInput);
    window.removeEventListener("pointerdown", cancelInput);
    window.removeEventListener("touchstart", cancelInput);
    document.removeEventListener("visibilitychange", cancelInput);
  }
  function measure() {
    const bounds = container.getBoundingClientRect();
    top = bounds.top + scrollY;
    bottom = bounds.bottom + scrollY;
    limit = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    if (frame && target > limit) cancel();
  }
  return {
    get position() { return Math.abs(scrollY - written) <= 1.2 ? visual ?? written : scrollY; },
    get targetPosition() { return Math.abs(scrollY - written) <= 1.2 && visual !== undefined ? target : scrollY; },
    requestRepaint() {
      if (!frame) return false;
      repaintPending = true;
      return true;
    },
    measure,
    dispose,
  };
}
