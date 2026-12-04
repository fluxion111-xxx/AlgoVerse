import refinement from "./refinement-plan.json";

const LAST = 240;
const { ticksPerFrame, bands, extraBands } = refinement;
const fractionalTicks = (ranges: typeof bands) => ranges.flatMap(({ start, end, step }) =>
  Array.from(
    { length: ((end - start) * ticksPerFrame) / step },
    (_, i) => start * ticksPerFrame + i * step,
  ).filter((tick) => tick % ticksPerFrame !== 0),
);
const detailTicks = fractionalTicks(bands);
const slots = new Map(detailTicks.map((tick, index) => [tick, index]));
const denseTicks = fractionalTicks(extraBands).filter((tick) => !slots.has(tick));
const denseSlots = new Map(denseTicks.map((tick, index) => [tick, index]));
const poses = [
  ...Array.from({ length: LAST + 1 }, (_, i) => i * ticksPerFrame),
  ...detailTicks,
  ...denseTicks,
].sort((a, b) => a - b);

function nearestPose(frame: number) {
  const tick = Math.max(0, Math.min(LAST, frame)) * ticksPerFrame;
  let left = 0;
  let right = poses.length - 1;
  while (left < right) {
    const middle = (left + right) >> 1;
    if (poses[middle] < tick) left = middle + 1;
    else right = middle;
  }
  return left > 0 && tick - poses[left - 1] < poses[left] - tick ? left - 1 : left;
}

export function laptopSequence(
  canvas: HTMLCanvasElement,
  onDraw: (index: number) => void,
  onReady: () => void,
) {
  const ctx = canvas.getContext("2d");
  const mobile = matchMedia("(max-width:759px)").matches;
  const folder = mobile ? "mobile" : "desktop";
  const base = "/explore-v41/" + folder + "/";
  const detail = "/explore-v41/refinement/" + folder + "/";
  const width = mobile ? 720 : 1600;
  const height = mobile ? 656 : 1458;
  const cellWidth = mobile ? 544 : 896;
  const cellHeight = Math.round((cellWidth * 1458) / 1600);
  // A bounded six-sheet working set covers the fractional/base boundaries
  // and one reverse gesture without re-decoding those same sheets.
  const pixelBudget = (mobile ? 32 : 112) * 1024 * 1024;
  const cache = new Map<string, ImageBitmap>();
  const loading = new Map<string, AbortController>();
  const failed = new Map<string, number>();
  let bytes = 0;
  let dead = false;
  let active = false;
  let quiet = false;
  let current = 0;
  let target = 0;
  let shown = -1;
  let direction = 1;
  let velocity = 0;
  let recentSpeed = 0;
  let movedAt = 0;
  let stillTimer = 0;
  let stillController: AbortController | null = null;
  let still: ImageBitmap | null = null;
  let stillTick = -1;
  let stillRequested = -1;
  let quality = "";

  function sheet(tick: number) {
    const denseSlot = denseSlots.get(tick);
    if (denseSlot !== undefined) return "dense/" + Math.floor(denseSlot / 4);
    const slot = slots.get(tick);
    return slot === undefined ? "base/" + Math.floor(tick / ticksPerFrame / 6)
      : "detail/" + Math.floor(slot / 4);
  }
  function url(key: string) {
    if (key.startsWith("dense/")) return detail + "strips-dense/" + key.slice(6) + ".webp";
    return key.startsWith("base/")
      ? base + "strips/" + key.slice(5) + ".webp?v=mnt-copper-2"
      : detail + "strips/" + key.slice(7) + ".webp?v=playback-365";
  }
  async function decode(address: string, controller: AbortController, priority: RequestPriority) {
    const response = await fetch(address, { signal: controller.signal, cache: "force-cache", priority });
    if (!response.ok) throw new Error("Image unavailable");
    const blob = await response.blob();
    if (controller.signal.aborted) throw controller.signal.reason;
    return createImageBitmap(blob);
  }

  function priorities() {
    const wanted = poses[target];
    const baseIndex = Math.floor(wanted / ticksPerFrame / 6);
    const order = new Set<string>();
    const addBase = (index: number) => {
      if (index >= 0 && index <= Math.floor(LAST / 6)) order.add("base/" + index);
    };
    const speed = Math.abs(velocity);
    function addDetail(kind: "dense/" | "detail/", sign: number, distance: number) {
      for (let i = target; i >= 0 && i < poses.length; i += sign) {
        if (Math.abs(poses[i] - wanted) > distance * ticksPerFrame) break;
        const key = sheet(poses[i]);
        if (!order.has(key) && key.startsWith(kind)) {
          order.add(key);
          return;
        }
      }
    }
    // A dense sheet covers less than one original frame in the quickest shot.
    // Prepare those sheets for fine movement, and keep base frames ahead of a
    // fast gesture instead of decoding dense sheets it will already have passed.
    const exact = sheet(wanted);
    // Integer scroll positions can briefly make a fast gesture look slow.
    // Keep the longer base-sheet runway until that burst has actually eased.
    if (recentSpeed >= 0.22 && speed > 0.045) {
      for (let step = 0; step <= 4; step++) addBase(baseIndex + step * direction);
      addBase(baseIndex - direction);
    }
    if (speed <= 0.045) order.add(exact);
    addBase(baseIndex);
    if (speed <= 0.045) {
      addDetail("dense/", direction, 1);
      addDetail("detail/", direction, 2);
    } else if (speed < 0.12) {
      addDetail("detail/", direction, speed * 45);
    }
    addBase(baseIndex + direction);
    // In the close-up, a regular detail sheet can span just over one source
    // frame. Prime the next sheet before the playhead crosses that boundary.
    const ahead = current + direction * speed * 45;
    if (speed > 0.045 && speed < 0.12 &&
        extraBands.some(({ start, end }) => ahead >= start && ahead < end)) {
      addDetail("detail/", direction, speed * 55);
    }
    if (speed >= 0.045) {
      addBase(baseIndex + 2 * direction);
      if (speed >= 0.12) {
        addBase(baseIndex + 3 * direction);
        addDetail("detail/", direction, 3);
      }
    }
    addBase(baseIndex - direction);
    if (speed <= 0.045) {
      addDetail("dense/", -direction, 1);
      addDetail("detail/", -direction, 2);
    }
    if (order.size < 6) addBase(baseIndex + 2 * direction);
    let planned = 0;
    return [...order].filter((key) => {
      const size = sheetBytes(key);
      if (planned + size > pixelBudget) return false;
      planned += size;
      return true;
    }).slice(0, 6);
  }
  function sheetBytes(key: string) {
    return cellWidth * cellHeight * 4 * (key.startsWith("base/") ? 6 : 4);
  }
  function nearby(key: string) {
    const index = Number(key.split("/")[1]);
    if (key.startsWith("dense/")) return Math.abs(denseTicks[index * 4] / ticksPerFrame - current) <= 2;
    const pose = key.startsWith("base/") ? index * 6 + 2.5
      : detailTicks[index * 4] / ticksPerFrame;
    return Math.abs(pose - current) <= 24;
  }
  function trim() {
    const order = priorities();
    const protectedKeys = new Set([sheet(poses[target])]);
    for (const key of [...cache.keys()].sort((a, b) =>
      (order.includes(b) ? order.indexOf(b) : 100) -
      (order.includes(a) ? order.indexOf(a) : 100))) {
      if (bytes <= pixelBudget) break;
      if (protectedKeys.has(key)) continue;
      const image = cache.get(key)!;
      bytes -= image.width * image.height * 4;
      image.close();
      cache.delete(key);
    }
  }
  async function load(key: string, controller: AbortController, urgent: boolean) {
    try {
      const image = await decode(url(key), controller, urgent ? "high" : "low");
      if (dead || controller.signal.aborted) {
        image.close();
        return;
      }
      cache.set(key, image);
      bytes += image.width * image.height * 4;
      trim();
      // Future sheets already in cache need no re-paint of the current pose.
      if (shown !== poses[target]) onReady();
    } catch {
      if (!controller.signal.aborted) failed.set(key, performance.now());
    } finally {
      if (loading.get(key) === controller) loading.delete(key);
      pump();
    }
  }
  function pump() {
    if (dead || !active || quiet || !ctx || !window.createImageBitmap) return;
    const order = priorities();
    for (const [key, controller] of loading) {
      if (!order.includes(key) && !nearby(key)) controller.abort();
    }
    // Allocate the cache budget before decoding. Never decode sheets which
    // would immediately be evicted and requested again.
    for (const [index, key] of order.entries()) {
      if (loading.size >= 4) break;
      if (cache.has(key) || loading.has(key)) continue;
      if (performance.now() - (failed.get(key) ?? -Infinity) < 2500) continue;
      const controller = new AbortController();
      loading.set(key, controller);
      void load(key, controller, index === 0);
    }
  }

  function output(image: ImageBitmap, tick: number, full: boolean) {
    if (!ctx) return;
    // The output surface stays at native still resolution throughout a visit.
    // Switching from an atlas to a still never resets its backing store.
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
    }
    ctx.clearRect(0, 0, width, height);
    if (full) ctx.drawImage(image, 0, 0, width, height);
    else {
      const slot = denseSlots.get(tick) ?? slots.get(tick);
      const cell = slot === undefined ? tick / ticksPerFrame % 6 : slot % 4;
      const columns = slot === undefined ? 3 : 2;
      ctx.drawImage(image, (cell % columns) * cellWidth, Math.floor(cell / columns) * cellHeight,
        cellWidth, cellHeight, 0, 0, width, height);
    }
    const changed = shown !== tick;
    shown = tick;
    quality = full ? "print" : "atlas";
    canvas.dataset.quality = quality;
    if (changed) onDraw(tick / ticksPerFrame);
  }

  function paint() {
    if (!active || !ctx || dead) return;
    const wanted = poses[target];
    if (still && stillTick === wanted) {
      if (shown !== wanted || quality !== "print") output(still, wanted, true);
      return;
    }
    if (quiet) return;
    const exact = cache.get(sheet(wanted));
    if (exact) {
      if (shown !== wanted) output(exact, wanted, false);
      return;
    }
    // Only advance toward the current target. A completed old decode cannot
    // reverse the animation or overtake the requested fractional pose.
    const towardTarget = shown < 0 ? direction : Math.sign(wanted - shown);
    if (!towardTarget) return;
    let nearest = -1;
    for (let i = target; i >= 0 && i < poses.length; i -= towardTarget) {
      const candidate = poses[i];
      if (shown >= 0 && (candidate - shown) * towardTarget <= 0) break;
      if (cache.has(sheet(candidate))) { nearest = candidate; break; }
    }
    if (nearest >= 0) output(cache.get(sheet(nearest))!, nearest, false);
  }

  async function prepareStill(tick: number) {
    if (dead || !active || !ctx || !window.createImageBitmap || stillTick === tick ||
        (stillRequested === tick && stillController && !stillController.signal.aborted)) return;
    const controller = new AbortController();
    stillController = controller;
    stillRequested = tick;
    try {
      const address = slots.has(tick) || denseSlots.has(tick) ? detail + tick + ".webp"
        : base + String(tick / ticksPerFrame).padStart(3, "0") + ".webp";
      const image = await decode(address, controller, quiet ? "high" : "low");
      if (dead || controller.signal.aborted || poses[target] !== tick || !active) {
        image.close();
        return;
      }
      still?.close();
      still = image;
      stillTick = tick;
      onReady();
    } catch {
      // The existing canvas or HTML poster remains available.
    } finally {
      if (stillController === controller) stillController = null;
    }
  }

  return {
    set(frame: number, visible: boolean, reduced: boolean) {
      const next = nearestPose(frame);
      const changed = frame !== current || active !== visible || quiet !== reduced;
      if (frame !== current) {
        const now = performance.now();
        const delta = frame - current;
        const elapsed = now - movedAt;
        const sign = Math.sign(delta);
        velocity = movedAt ? delta / Math.max(8, elapsed) : 0;
        recentSpeed = Math.max(
          movedAt ? Math.abs(delta) / Math.max(5, elapsed) : 0,
          sign === direction ? recentSpeed * Math.exp(-elapsed / 90) : 0,
        );
        direction = sign;
        movedAt = now;
      }
      current = frame;
      target = next;
      active = visible;
      quiet = reduced;
      if (changed) {
        clearTimeout(stillTimer);
        if (stillRequested !== poses[target] || !active) stillController?.abort();
      }
      if (!active) {
        for (const controller of loading.values()) controller.abort();
        return;
      }
      paint();
      pump();
      if (changed && stillTick !== poses[target]) {
        stillTimer = window.setTimeout(() => void prepareStill(poses[target]),
          quiet || shown < 0 && target === 0 ? 0 : 240);
      }
    },
    dispose() {
      dead = true;
      clearTimeout(stillTimer);
      stillController?.abort();
      for (const controller of loading.values()) controller.abort();
      for (const image of cache.values()) image.close();
      cache.clear();
      still?.close();
      canvas.width = canvas.height = 1;
    },
  };
}
