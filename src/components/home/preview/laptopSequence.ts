import refinement from "./refinement-plan.json";
import { poseMixer } from "./poseMixer";
import { fetchExploreAsset } from "./exploreAssets";
import { navigationPendingSince, subscribeNavigationFeedback } from "@/lib/navigationFeedback";

const LAST = 240;
export const OPENING_STILL = 3;
const { ticksPerFrame, bands, extraBands, continuityBands } = refinement;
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
const continuityTicks = fractionalTicks(continuityBands)
  .filter((tick) => !slots.has(tick) && !denseSlots.has(tick));
const continuitySlots = new Map(continuityTicks.map((tick, index) => [tick, index]));
const poses = [
  ...Array.from({ length: LAST + 1 }, (_, i) => i * ticksPerFrame),
  ...detailTicks,
  ...denseTicks,
  ...continuityTicks,
].sort((a, b) => a - b);

function ceilingPose(tick: number) {
  let left = 0;
  let right = poses.length - 1;
  while (left < right) {
    const middle = (left + right) >> 1;
    if (poses[middle] < tick) left = middle + 1;
    else right = middle;
  }
  return left;
}

export function laptopSequence(
  canvas: HTMLCanvasElement,
  onDraw: (index: number) => void,
  onReady: () => void,
) {
  const art = canvas.closest(".v41-art");
  const ctx = canvas.getContext("2d");
  const mobile = matchMedia("(max-width:759px)").matches;
  const folder = mobile ? "mobile" : "desktop";
  const base = "/" + folder + "/";
  const detail = "/refinement/" + folder + "/";
  const width = mobile ? 720 : 1600;
  const height = mobile ? 656 : 1458;
  const cellWidth = mobile ? 544 : 896;
  const cellHeight = Math.round((cellWidth * 1458) / 1600);
  const mixer = ctx ? poseMixer(width, height, onReady) : undefined;
  if (mixer) {
    mixer.canvas.setAttribute("aria-hidden", "true");
    canvas.after(mixer.canvas);
  }
  // A bounded working set covers fractional/base boundaries and rapid
  // direction reversals without evicting or re-decoding neighboring sheets.
  const pixelBudget = (mobile ? 56 : 240) * 1024 * 1024;
  const maxPlannedSheets = mobile ? 6 : 12;
  const cache = new Map<string, ImageBitmap>();
  const loading = new Map<string, { controller: AbortController; startedAt: number }>();
  const failed = new Map<string, number>();
  const warmedDisk = new Set<string>();
  const warmingDisk = new Map<string, AbortController>();
  let ewmaLoadMs = 0;
  const isRemoteHost = typeof window !== "undefined" && !["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
  const slowNet = () => {
    const rtt = (navigator as Navigator & { connection?: { rtt?: number } }).connection?.rtt ?? 0;
    if (ewmaLoadMs > 0) return ewmaLoadMs >= 250 || rtt >= 200;
    return isRemoteHost || rtt >= 200;
  };
  const unsubNav = subscribeNavigationFeedback(() => {
    if (navigationPendingSince() !== null) {
      for (const entry of loading.values()) entry.controller.abort();
      for (const c of warmingDisk.values()) c.abort();
      warmingDisk.clear();
      stillController?.abort();
    } else if (!dead && active && !quiet) {
      pump();
    }
  });
  let bytes = 0;
  let dead = false;
  let active = false;
  let quiet = false;
  let current = 0;
  let goal = 0;
  let lower = 0;
  let upper = 0;
  let target = 0;
  let shown = -1;
  let shownLower = -1;
  let shownUpper = -1;
  let shownFirst: ImageBitmap | undefined;
  let shownSecond: ImageBitmap | undefined;
  let coarseInterval = -1;
  let shownWarped = false;
  let shownOnGpu = false;
  let feather = 0;
  let shownFeather = 0;
  let artWidth = 0;
  let shownArtWidth = 0;
  let direction = 1;
  let velocity = 0;
  let recentSpeed = 0;
  let movedAt = 0;
  let settleTimer = 0;
  let stillTimer = 0;
  let idleWarmHandle: number | undefined;
  let stillController: AbortController | null = null;
  let still = new Map<number, ImageBitmap>();
  let stillRequested = "";
  let quality = "";

  function sheet(tick: number) {
    const denseSlot = denseSlots.get(tick);
    if (denseSlot !== undefined) return "dense/" + Math.floor(denseSlot / 4);
    const continuitySlot = continuitySlots.get(tick);
    if (continuitySlot !== undefined) return "continuity/" + Math.floor(continuitySlot / 4);
    const slot = slots.get(tick);
    return slot === undefined ? "base/" + Math.floor(tick / ticksPerFrame / 6)
      : "detail/" + Math.floor(slot / 4);
  }
  function url(key: string) {
    if (key.startsWith("dense/")) return detail + "strips-dense/" + key.slice(6) + ".webp";
    if (key.startsWith("continuity/")) return detail + "strips-continuity/" + key.slice(11) + ".webp";
    return key.startsWith("base/")
      ? base + "strips/" + key.slice(5) + ".webp?v=mnt-copper-2"
      : detail + "strips/" + key.slice(7) + ".webp?v=playback-365";
  }
  async function decode(address: string, controller: AbortController, priority: RequestPriority) {
    const response = await fetchExploreAsset(address, { signal: controller.signal, cache: "force-cache", priority });
    if (!response.ok) throw new Error("Image unavailable");
    const blob = await response.blob();
    if (controller.signal.aborted) throw controller.signal.reason;
    return createImageBitmap(blob, { premultiplyAlpha: "none" });
  }

  function fastScrub() {
    return recentSpeed >= 0.16 && Math.abs(velocity) > 0.12;
  }

  function priorities() {
    const wanted = poses[target];
    const baseIndex = Math.floor(current / 6);
    const order = new Set<string>();
    const addBase = (index: number) => {
      if (index >= 0 && index <= Math.floor(LAST / 6)) order.add("base/" + index);
    };
    const speed = Math.abs(velocity);
    const goalIndex = Math.floor(goal / 6);
    function addDetail(kind: "dense/" | "detail/" | "continuity/", sign: number, distance: number) {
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
    if (fastScrub()) {
      addBase(baseIndex);
      addBase(baseIndex + direction);
      addBase(baseIndex + 2 * direction);
      addBase(goalIndex);
      addBase(baseIndex + 4 * direction);
      addBase(baseIndex - direction);
      for (let step = 3; step <= 6; step++) addBase(baseIndex + step * direction);
    } else {
      if (speed >= 0.065) {
        addBase(baseIndex);
        addBase(baseIndex + direction);
        addBase(baseIndex + 2 * direction);
      }
      order.add(sheet(poses[lower]));
      order.add(sheet(poses[upper]));
      // Keep base sheets on both sides of this boundary. Dense close-up
      // strips otherwise fill the cache and a sign change has to re-decode
      // the shot it was displaying just a moment earlier.
      addBase(baseIndex);
      if (Math.abs(goalIndex - baseIndex) <= 3) addBase(goalIndex);
      addBase(baseIndex - direction);
      addBase(baseIndex + direction);
    }
    if (speed <= 0.045 || speed < 0.12 && exact.startsWith("continuity/")) order.add(exact);
    addBase(baseIndex);
    if (speed < 0.12) addDetail("continuity/", direction, Math.max(4, speed * 60));
    if (speed > 0.045) addBase(baseIndex + direction);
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
      addDetail("continuity/", -direction, 4);
    }
    if (order.size < maxPlannedSheets) addBase(baseIndex + 2 * direction);
    if (!mobile && order.size < maxPlannedSheets) addBase(baseIndex + 3 * direction);
    let planned = 0;
    return [...order].filter((key) => {
      const size = sheetBytes(key);
      if (planned + size > pixelBudget) return false;
      planned += size;
      return true;
    }).slice(0, maxPlannedSheets);
  }
  function sheetBytes(key: string) {
    return cellWidth * cellHeight * 4 * (key.startsWith("base/") ? 6 : 4);
  }
  function nearby(key: string) {
    const index = Number(key.split("/")[1]);
    if (key.startsWith("base/")) {
      // Keep an in-flight decode within the fast-scroll and reversal runway.
      const distance = (index * 6 + 2.5 - current) * direction;
      return slowNet() ? distance >= -18 && distance <= 36 : distance >= -30 && distance <= 48;
    }
    if (key.startsWith("dense/")) return Math.abs(denseTicks[index * 4] / ticksPerFrame - current) <= 4;
    if (key.startsWith("continuity/")) return Math.abs(continuityTicks[index * 4] / ticksPerFrame - current) <= 10;
    return Math.abs(detailTicks[index * 4] / ticksPerFrame - current) <= 30;
  }
  function prepareNextAtlas() {
    const here = Math.floor(current / 6);
    const ahead = Math.floor((current + direction * 1.25) / 6);
    mixer?.prepareAtlas(active && !quiet && ahead !== here
      ? cache.get("base/" + ahead) : undefined, fastScrub());
  }
  function trim() {
    const order = priorities();
    const baseIndex = Math.floor(current / 6);
    // Keep the decoded runway protected while incoming fine strips finish.
    const protectedKeys = ["base/" + baseIndex, "base/" + (baseIndex + direction),
      "base/" + (baseIndex - direction)];
    if (!mobile) protectedKeys.push("base/" + (baseIndex + 2 * direction));
    if (!fastScrub()) protectedKeys.push(sheet(poses[lower]), sheet(poses[upper]));
    for (const key of [...cache.keys()].sort((a, b) =>
      (order.includes(b) ? order.indexOf(b) : 100) -
      (order.includes(a) ? order.indexOf(a) : 100))) {
      if (bytes <= pixelBudget) break;
      if (protectedKeys.includes(key)) continue;
      const image = cache.get(key)!;
      bytes -= image.width * image.height * 4;
      mixer?.release(image);
      image.close();
      cache.delete(key);
    }
  }
  async function load(key: string, controller: AbortController, urgent: boolean) {
    const startedAt = performance.now();
    try {
      const image = await decode(url(key), controller, urgent ? "high" : "low");
      const elapsed = performance.now() - startedAt;
      ewmaLoadMs = ewmaLoadMs ? ewmaLoadMs * 0.65 + elapsed * 0.35 : elapsed;
      // Once createImageBitmap starts it cannot be cancelled. Keep its result
      // if the strip is back in range by the time the decode completes.
      if (dead || controller.signal.aborted && !(active && nearby(key))) {
        image.close();
        return;
      }
      cache.set(key, image);
      bytes += image.width * image.height * 4;
      trim();
      if (cache.has(key)) {
        if (key.startsWith("base/")) prepareNextAtlas();
        else if (active && !quiet) mixer?.prepareAtlas(image, fastScrub());
      }
      if (shown !== current * ticksPerFrame || quality === "atlas" &&
          (key === sheet(poses[lower]) || key === sheet(poses[upper]))) onReady();
    } catch {
      if (!controller.signal.aborted) failed.set(key, performance.now());
    } finally {
      if (loading.get(key)?.controller === controller) loading.delete(key);
      pump();
      scheduleIdleWarm();
    }
  }
  function baseRunwayReady() {
    const baseIndex = Math.floor(current / 6);
    const maxBase = Math.floor(LAST / 6);
    for (let step = 0; step <= 3; step++) {
      const idx = baseIndex + step * direction;
      if (idx >= 0 && idx <= maxBase && !cache.has("base/" + idx)) return false;
    }
    return true;
  }
  function scheduleDiskPreload() {
    if (dead || !active || quiet || document.hidden || navigationPendingSince() !== null) return;
    if (loading.size > 0 || warmingDisk.size >= 2 || Math.abs(velocity) > 0.01) return;
    const maxBase = Math.floor(LAST / 6);
    const startIdx = Math.max(0, Math.floor(current / 6));
    // Pre-warm all 41 base strips (13.36 MB total) in directional order into HTTP disk cache.
    const candidates: number[] = [];
    for (let step = 0; step <= maxBase; step++) {
      const fwd = startIdx + step * direction;
      if (fwd >= 0 && fwd <= maxBase) candidates.push(fwd);
    }
    for (let step = 1; step <= maxBase; step++) {
      const bwd = startIdx - step * direction;
      if (bwd >= 0 && bwd <= maxBase) candidates.push(bwd);
    }
    for (const idx of candidates) {
      const key = "base/" + idx;
      if (cache.has(key) || loading.has(key) || warmedDisk.has(key) || warmingDisk.has(key)) continue;
      if (performance.now() - (failed.get(key) ?? -Infinity) < 5000) continue;
      const controller = new AbortController();
      warmingDisk.set(key, controller);
      void fetchExploreAsset(url(key), { signal: controller.signal, cache: "force-cache", priority: "low" })
        .then(async (res) => {
          if (res.ok) {
            await res.arrayBuffer();
            warmedDisk.add(key);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (warmingDisk.get(key) === controller) warmingDisk.delete(key);
          if (!dead && active && !quiet && !document.hidden && navigationPendingSince() === null) {
            scheduleIdleWarm();
          }
        });
      if (warmingDisk.size >= 2) break;
    }
  }
  function scheduleIdleWarm() {
    if (dead || !active || quiet || !ctx || !window.createImageBitmap ||
        navigationPendingSince() !== null ||
        idleWarmHandle !== undefined || typeof window.requestIdleCallback !== "function") return;
    idleWarmHandle = window.requestIdleCallback((deadline) => {
      idleWarmHandle = undefined;
      if (dead || !active || quiet || document.hidden || navigationPendingSince() !== null || deadline.timeRemaining() < 6) return;
      if (!mobile && loading.size < 2 && bytes < pixelBudget - sheetBytes("base/0")) {
        const baseIndex = Math.floor(current / 6);
        const maxBase = Math.floor(LAST / 6);
        for (let step = 1; step <= 10; step++) {
          const idx = baseIndex + step * direction;
          if (idx < 0 || idx > maxBase) continue;
          const key = "base/" + idx;
          if (cache.has(key) || loading.has(key)) continue;
          if (performance.now() - (failed.get(key) ?? -Infinity) < 2500) continue;
          const controller = new AbortController();
          loading.set(key, { controller, startedAt: performance.now() });
          void load(key, controller, false);
          return;
        }
      }
      // Once immediate decode window is satisfied, gently pre-warm remaining base sheets into HTTP disk cache.
      scheduleDiskPreload();
    }, { timeout: 900 });
  }
  function pump() {
    if (dead || !active || quiet || !ctx || !window.createImageBitmap) return;
    if (navigationPendingSince() !== null) {
      // Yield network bandwidth immediately so route transitions are never starved.
      for (const [, entry] of loading) entry.controller.abort();
      for (const c of warmingDisk.values()) c.abort();
      warmingDisk.clear();
      return;
    }
    const order = priorities();
    const highLatency = slowNet();
    const baseIndex = Math.floor(current / 6);
    const maxBase = Math.floor(LAST / 6);
    const currentBaseKey = "base/" + baseIndex;
    const currentBaseCached = cache.has(currentBaseKey);
    const runwayReady = !highLatency || baseRunwayReady();
    // On high-latency links, focus exclusively on base strips until scroll settles AND directional base runway is ready.
    const baseOnly = fastScrub() || (highLatency && (Math.abs(velocity) > 0.015 || !runwayReady));
    if (highLatency && !currentBaseCached && warmingDisk.size > 0) {
      // Yield background disk-warming streams immediately when the visible strip is missing.
      for (const c of warmingDisk.values()) c.abort();
      warmingDisk.clear();
    }
    const now = performance.now();
    for (const [key, entry] of [...loading]) {
      const isBase = key.startsWith("base/");
      if (highLatency && isBase) {
        // Keep nearby in-flight base strips to avoid wasted aborts during continuous scrolling,
        // but abort stale strips far behind/ahead after a fast jump so they never choke the pipe.
        const stripIdx = Number(key.slice(5));
        if (!order.includes(key) && Math.abs(stripIdx - baseIndex) > 5) {
          entry.controller.abort();
          loading.delete(key);
        }
        continue;
      }
      if (!order.includes(key) && (!nearby(key) || baseOnly && !isBase)) {
        entry.controller.abort();
        loading.delete(key);
      }
    }
    // Allocate the cache budget before decoding. Keep concurrency tight on high-latency links
    // so HTTP/2 streams do not starve the visible strip.
    const maxConcurrent = highLatency ? 3 : (baseOnly ? 6 : 4);
    if (highLatency && !currentBaseCached && !loading.has(currentBaseKey) &&
        performance.now() - (failed.get(currentBaseKey) ?? -Infinity) >= 2500) {
      if (loading.size >= maxConcurrent) {
        let victimKey: string | undefined;
        let victimDist = 2;
        for (const key of loading.keys()) {
          const dist = key.startsWith("base/") ? Math.abs(Number(key.slice(5)) - baseIndex) : 100;
          if (dist > victimDist) {
            victimDist = dist;
            victimKey = key;
          }
        }
        if (victimKey) {
          loading.get(victimKey)?.controller.abort();
          loading.delete(victimKey);
        }
      }
      const controller = new AbortController();
      loading.set(currentBaseKey, { controller, startedAt: now });
      void load(currentBaseKey, controller, true);
    }
    const queue = highLatency && baseOnly
      ? (() => {
          const list: string[] = [];
          for (let step = 0; step <= 4; step++) {
            const idx = baseIndex + step * direction;
            if (idx >= 0 && idx <= maxBase) list.push("base/" + idx);
          }
          const back = baseIndex - direction;
          if (back >= 0 && back <= maxBase) list.push("base/" + back);
          return list;
        })()
      : order;
    for (const [index, key] of queue.entries()) {
      if (loading.size >= maxConcurrent) break;
      if (baseOnly && !key.startsWith("base/")) continue;
      if (loading.size >= (highLatency ? 2 : 3) && !key.startsWith("base/")) continue;
      if (cache.has(key) || loading.has(key)) continue;
      if (performance.now() - (failed.get(key) ?? -Infinity) < 2500) continue;
      const controller = new AbortController();
      loading.set(key, { controller, startedAt: now });
      void load(key, controller, index === 0);
    }
  }

  function region(image: ImageBitmap, tick: number, full: boolean): [number, number, number, number] {
    if (full) return [0, 0, image.width, image.height];
    const slot = denseSlots.get(tick) ?? slots.get(tick) ?? continuitySlots.get(tick);
    const cell = slot === undefined ? tick / ticksPerFrame % 6 : slot % 4;
    const columns = slot === undefined ? 3 : 2;
    return [(cell % columns) * cellWidth, Math.floor(cell / columns) * cellHeight, cellWidth, cellHeight];
  }

  function output(first: ImageBitmap, a: number, second: ImageBitmap, b: number, tick: number,
    fullFirst: boolean, fullSecond = fullFirst) {
    if (!ctx) return;
    const detail = fullFirst && fullSecond ? "print" : fullFirst || fullSecond ? "mixed" : "atlas";
    const useGpu = mixer?.available === true;
    const canWarp = a !== b && mixer?.ready(a, b) === true;
    if (shownLower === a && shownUpper === b && shownFirst === first && shownSecond === second &&
        shownWarped === canWarp && shownOnGpu === useGpu && shownFeather === feather &&
        (!feather || shownArtWidth === artWidth) &&
        Math.abs(shown - tick) < 0.002 * ticksPerFrame) return;
    const firstRect = region(first, a, fullFirst);
    const secondRect = region(second, b, fullSecond);
    const mix = a === b ? 0 : (tick - a) / (b - a);
    // Keep the same composited surface while a motion field is loading.
    const gpuDraw = useGpu &&
      mixer?.render(first, firstRect, second, secondRect, a, b, mix,
        fullFirst, fullSecond, canWarp, feather, artWidth) === true;
    const warped = gpuDraw && canWarp;
    if (gpuDraw !== shownOnGpu) {
      canvas.style.visibility = gpuDraw ? "hidden" : "";
      if (mixer) mixer.canvas.style.opacity = gpuDraw ? "1" : "";
      art?.toggleAttribute("data-gpu-plate", gpuDraw);
      shownOnGpu = gpuDraw;
    }
    // The output surface stays at native still resolution throughout a visit.
    // Switching from an atlas to a still never resets its backing store.
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
    }
    if (!gpuDraw) {
      ctx.clearRect(0, 0, width, height);
      if (a === b) ctx.drawImage(first, ...firstRect, 0, 0, width, height);
      else {
        // Keep drawing while the local field arrives or WebGL is unavailable.
        ctx.globalAlpha = 1 - mix;
        ctx.drawImage(first, ...firstRect, 0, 0, width, height);
        ctx.globalAlpha = mix;
        ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(second, ...secondRect, 0, 0, width, height);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
    }
    const changed = shown !== tick;
    shown = tick;
    shownLower = a;
    shownUpper = b;
    shownFirst = first;
    shownSecond = second;
    shownWarped = warped;
    shownFeather = feather;
    shownArtWidth = artWidth;
    if (warped) canvas.dataset.interpolation = "motion";
    else if (canvas.dataset.interpolation) delete canvas.dataset.interpolation;
    if (quality !== detail) canvas.dataset.quality = quality = detail;
    if (changed) onDraw(tick / ticksPerFrame);
  }

  function source(pose: number) {
    return still.get(pose) ?? cache.get(sheet(pose));
  }

  function paint() {
    if (!active || !ctx || dead) return;
    const wanted = poses[target];
    const tick = current * ticksPerFrame;
    const a = poses[quiet ? target : lower];
    const b = poses[quiet ? target : upper];
    const stillA = still.get(a);
    const stillB = still.get(b);
    const baseA = Math.floor(current) * ticksPerFrame;
    if (coarseInterval !== baseA) coarseInterval = -1;
    if (stillA && stillB && (coarseInterval === -1 || velocity === 0 || quiet)) {
      output(stillA, a, stillB, b, quiet ? wanted : tick, true);
      return;
    }
    if (quiet) return;
    // If the closest atlas is still decoding, use the closest already
    // decoded neighbors. This bridges a strip boundary without waiting on I/O.
    let lo = lower;
    let hi = upper;
    while (lo >= 0 && tick - poses[lo] <= ticksPerFrame && !source(poses[lo])) lo--;
    while (hi < poses.length && poses[hi] - tick <= ticksPerFrame && !source(poses[hi])) hi++;
    const bracketed = lo >= 0 && hi < poses.length && poses[hi] - poses[lo] <= ticksPerFrame;
    const aPose = poses[lo];
    const bPose = poses[hi];
    const first = bracketed ? source(aPose) : undefined;
    const second = bracketed ? source(bPose) : undefined;
    if (coarseInterval === baseA || (lo !== hi && !mixer?.ready(aPose, bPose))) {
      const baseB = Math.ceil(current) * ticksPerFrame;
      const baseFirst = source(baseA);
      const baseSecond = source(baseB);
      if (baseA !== baseB && baseFirst && baseSecond && mixer?.ready(baseA, baseB)) {
        // A late fine strip can describe a different path through this same
        // pose. Change paths at the next shared authored frame.
        coarseInterval = baseA;
        output(baseFirst, baseA, baseSecond, baseB, tick, still.has(baseA), still.has(baseB));
        return;
      }
    }
    if (first && second) {
      if (aPose === baseA && bPose === baseA + ticksPerFrame &&
          (poses[lower] !== aPose || poses[upper] !== bPose)) coarseInterval = baseA;
      // Keep a decoded still at the shared endpoint as its weight fades out.
      output(first, aPose, second, bPose, tick, still.has(aPose), still.has(bPose));
      return;
    }
    if (shown < 0) {
      const exact = cache.get(sheet(wanted));
      if (exact) {
        output(exact, wanted, exact, wanted, wanted, false);
        return;
      }
    }
    // Only advance toward the current target. A completed old decode cannot
    // reverse the animation or overtake the requested fractional pose.
    const towardTarget = shown < 0 ? direction : Math.sign(tick - shown);
    if (!towardTarget) return;
    let nearest = -1;
    for (let i = towardTarget > 0 ? lower : upper; i >= 0 && i < poses.length; i -= towardTarget) {
      const candidate = poses[i];
      if (shown >= 0 && (candidate - shown) * towardTarget <= 0) break;
      if (cache.has(sheet(candidate))) { nearest = candidate; break; }
    }
    if (nearest >= 0) {
      const image = cache.get(sheet(nearest))!;
      output(image, nearest, image, nearest, nearest, false);
    }
  }

  function stillPair() {
    return quiet || lower === upper ? [poses[target]] : [poses[lower], poses[upper]];
  }

  async function prepareStill(ticks: number[]) {
    const key = ticks.join("/");
    if (dead || !active || !ctx || !window.createImageBitmap || ticks.every(tick => still.has(tick)) ||
        (stillRequested === key && stillController && !stillController.signal.aborted)) return;
    // On high-latency links, do not let heavy full-res stills compete before the current base atlas is cached.
    if (slowNet() && !quiet && !cache.has("base/" + Math.floor(current / 6))) return;
    const controller = new AbortController();
    stillController = controller;
    stillRequested = key;
    const decoded = new Map<number, ImageBitmap>();
    try {
      // A still pair uses the same mix as the atlas, including at rest between
      // two authored poses. Upgrade one decode at a time to avoid a burst.
      for (const tick of ticks) {
        if (still.has(tick)) continue;
        const address = tick % ticksPerFrame !== 0 ? detail + tick + ".webp"
          : base + String(tick / ticksPerFrame).padStart(3, "0") + ".webp";
        decoded.set(tick, await decode(address, controller, quiet ? "high" : "low"));
        if (dead || controller.signal.aborted || stillPair().join("/") !== key || !active) return;
      }
      for (const [tick, image] of still) {
        if (ticks.includes(tick)) continue;
        mixer?.release(image);
        image.close();
      }
      still = new Map(ticks.map(tick => [tick, (decoded.get(tick) ?? still.get(tick))!]));
      decoded.clear();
      onReady();
    } catch {
      // The existing canvas or HTML poster remains available.
    } finally {
      for (const image of decoded.values()) image.close();
      if (stillController === controller) stillController = null;
    }
  }

  return {
    set(frame: number, visible: boolean, reduced: boolean, goalFrame: number, edgeFeather: number, displayWidth: number) {
      frame = Math.max(0, Math.min(LAST, frame));
      const tick = frame * ticksPerFrame;
      upper = ceilingPose(tick);
      lower = upper > 0 && poses[upper] !== tick ? upper - 1 : upper;
      const next = tick - poses[lower] < poses[upper] - tick ? lower : upper;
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
      goal = goalFrame;
      target = next;
      active = visible;
      quiet = reduced;
      feather = edgeFeather;
      artWidth = displayWidth;
      const stillTicks = stillPair();
      if (changed) {
        clearTimeout(settleTimer);
        clearTimeout(stillTimer);
        if (stillRequested !== stillTicks.join("/") || !active) stillController?.abort();
      }
      if (!active) {
        mixer?.prepareAtlas(undefined);
        for (const entry of loading.values()) entry.controller.abort();
        return;
      }
      if (!quiet && (!slowNet() || (cache.has("base/" + Math.floor(current / 6)) && !fastScrub()))) {
        const a = Math.min(lower, poses.length - 2);
        mixer?.warm(poses[a], poses[lower === upper ? a + 1 : upper]);
      }
      paint();
      // Prime only the adjacent strip at a boundary. The decoded cache owns
      // the bitmap and cancels the upload if it evicts the strip.
      prepareNextAtlas();
      pump();
      if (changed && !quiet && velocity !== 0) {
        // A gesture can end on a fractional pose. Stop planning for the old
        // velocity even when no further scroll event arrives.
        settleTimer = window.setTimeout(() => {
          velocity = recentSpeed = 0;
          pump();
        }, slowNet() ? 220 : 48);
      }
      if (changed && !stillTicks.every(tick => still.has(tick))) {
        stillTimer = window.setTimeout(() => void prepareStill(stillTicks),
          quiet || shown < 0 && current <= OPENING_STILL ? 0 : slowNet() ? 900 : 450);
      }
      scheduleIdleWarm();
    },
    dispose() {
      dead = true;
      clearTimeout(settleTimer);
      clearTimeout(stillTimer);
      if (idleWarmHandle !== undefined && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleWarmHandle);
      }
      stillController?.abort();
      mixer?.dispose();
      art?.removeAttribute("data-gpu-plate");
      canvas.style.visibility = "";
      unsubNav();
      for (const entry of loading.values()) entry.controller.abort();
      for (const c of warmingDisk.values()) c.abort();
      warmingDisk.clear();
      for (const image of cache.values()) image.close();
      cache.clear();
      for (const image of still.values()) image.close();
      still.clear();
      canvas.width = canvas.height = 1;
    },
  };
}
