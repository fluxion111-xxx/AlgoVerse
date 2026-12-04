import refinement from "./refinement-plan.json";

const LAST = 240;
const { ticksPerFrame, bands } = refinement;
const detailTicks = bands.flatMap(({ start, end, step }) =>
  Array.from(
    { length: ((end - start) * ticksPerFrame) / step },
    (_, i) => start * ticksPerFrame + i * step,
  ).filter((tick) => tick % ticksPerFrame !== 0),
);
const slots = new Map(detailTicks.map((tick, index) => [tick, index]));
const poses = [
  ...Array.from({ length: LAST + 1 }, (_, i) => i * ticksPerFrame),
  ...detailTicks,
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
  let movedAt = 0;
  let stillTimer = 0;
  let stillController: AbortController | null = null;
  let still: ImageBitmap | null = null;
  let stillTick = -1;
  let stillRequested = -1;
  let quality = "";

  function sheet(tick: number) {
    const slot = slots.get(tick);
    return slot === undefined ? "base/" + Math.floor(tick / ticksPerFrame / 6)
      : "detail/" + Math.floor(slot / 4);
  }
  function url(key: string) {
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
    const crossingFrames = Math.abs(velocity) * 40 > 1;
    if (!crossingFrames) {
      order.add(sheet(wanted));
      addBase(baseIndex);
      for (const directionOffset of [direction, -direction]) {
        for (let i = target; i >= 0 && i < poses.length; i += directionOffset) {
          const key = sheet(poses[i]);
          if (key.startsWith("detail/") && !order.has(key)) {
            order.add(key);
            break;
          }
          if (Math.abs(poses[i] - wanted) > 3) break;
        }
      }
    }
    addBase(baseIndex);
    addBase(baseIndex + direction);
    if (crossingFrames) {
      addBase(baseIndex + 2 * direction);
      addBase(baseIndex + 3 * direction);
    }
    order.add(sheet(wanted));
    addBase(baseIndex - direction);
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
      onReady();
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
      const slot = slots.get(tick);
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
    let nearest = -1;
    for (let i = target; i >= 0 && i < poses.length; i -= direction) {
      const candidate = poses[i];
      if (shown >= 0 && (candidate - shown) * direction <= 0) break;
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
      const address = slots.has(tick) ? detail + tick + ".webp"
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
        direction = Math.sign(delta);
        velocity = movedAt ? delta / Math.max(8, now - movedAt) : 0;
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
