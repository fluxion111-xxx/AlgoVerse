type Pulse = { start: number; distance: number; duration: number; ramp: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function rampSpeed(time: number, width: number) {
  const t = clamp(time / width, 0, 1);
  return t * t * (3 - 2 * t);
}

function rampArea(time: number, width: number) {
  const t = clamp(time / width, 0, 1);
  return width * t ** 3 * (1 - t / 2) + Math.max(0, time - width);
}

// A short rise and fall around a constant-speed portion. Identical pulses
// spaced one duration apart share their rise and fall without changing pace.
function remaining(pulse: Pulse, now: number) {
  const elapsed = now - pulse.start;
  const covered = rampArea(elapsed, pulse.ramp) -
    rampArea(elapsed - pulse.duration, pulse.ramp);
  return pulse.distance * (1 - covered / pulse.duration);
}

function speed(pulse: Pulse, now: number) {
  const elapsed = now - pulse.start;
  return pulse.distance / pulse.duration *
    (rampSpeed(elapsed, pulse.ramp) - rampSpeed(elapsed - pulse.duration, pulse.ramp));
}

export function wheelScroll(
  container: HTMLElement,
  reduced: () => boolean,
  onMove: () => void,
) {
  let frame = 0;
  let written = scrollY;
  let requested = Math.round(written);
  let target = written;
  let pulses: Pulse[] = [];
  let lastInput = 0;
  let cadence = 0;
  let direction = 0;

  function cancel() {
    cancelAnimationFrame(frame);
    frame = 0;
    written = target = scrollY;
    requested = Math.round(written);
    pulses = [];
    cadence = 0;
    direction = 0;
  }
  function step() {
    frame = 0;
    if (document.hidden || reduced() || Math.abs(scrollY - written) > 2) {
      cancel();
      return;
    }
    const now = performance.now();
    pulses = pulses.filter(p => now - p.start < p.duration + p.ramp);
    const position = target - pulses.reduce((pending, pulse) => pending + remaining(pulse, now), 0);
    const next = Math.round(position);
    if (requested !== next) {
      requested = next;
      window.scrollTo({ top: next, behavior: "instant" });
      if (written !== scrollY) {
        written = scrollY;
        onMove();
      }
    }
    if (pulses.length) frame = requestAnimationFrame(step);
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
    if (!event.cancelable) return;
    if (Math.abs(scrollY - written) > 2 || (!frame && scrollY !== written)) cancel();
    if (!frame && (scrollY <= 0 && delta < 0 || scrollY >= limit && delta > 0)) return;
    event.preventDefault();
    const nextTarget = clamp(target + delta, 0, limit);
    const amount = nextTarget - target;
    if (!amount) return;
    const now = performance.now();
    const sign = Math.sign(delta);
    const gap = now - lastInput;
    if (sign === direction && gap < 145) {
      cadence = cadence ? 0.3 * cadence + 0.7 * gap : gap;
    } else if (gap >= 145) {
      cadence = 0;
    }
    const shallow = Math.abs(delta) < 32;
    const burstNotches = cadence > 0 && cadence < 58 ? Math.max(2, Math.round(105 / cadence)) : 1;
    // Use whole notch intervals so rapid inputs overlap across a similar
    // window to a single notch instead of stacking abrupt, short pulses.
    let duration = shallow
      ? clamp(cadence || 14 + Math.abs(delta), 14, 46)
      : clamp(cadence * burstNotches || 104, 78, 121);
    let travel = amount;
    if (direction && direction !== sign && pulses.length) {
      // Keep the current position and briefly taper its velocity. Fold the
      // remaining signed displacement into this gesture so it cannot rebound.
      const pending = pulses.reduce((sum, pulse) => sum + remaining(pulse, now), 0);
      const velocity = pulses.reduce((sum, pulse) => sum + speed(pulse, now), 0);
      const brake = Math.min(12, 8 / Math.max(Math.abs(velocity), 0.001));
      pulses = velocity ? [{ start: now - brake, distance: velocity * brake, duration: brake, ramp: brake }] : [];
      travel += pending - velocity * brake / 2;
      duration = Math.max(22, duration * Math.min(1, Math.abs(travel / amount)));
    }
    if (travel) pulses.push({
      start: now,
      distance: travel,
      duration,
      ramp: shallow ? 12 : !cadence ? 14 : clamp(duration * 0.18, 14, 22),
    });
    target = nextTarget;
    direction = sign;
    lastInput = now;
    if (!frame) frame = requestAnimationFrame(step);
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
