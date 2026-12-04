const LAST = 180;
const PER_SHEET = 6;
const REVISION = "?v=mnt-graphite-lcd-2";

export function laptopSequence(
  canvas: HTMLCanvasElement,
  onDraw: (index: number) => void,
) {
  const ctx = canvas.getContext("2d");
  const mobile = matchMedia("(max-width:759px)").matches;
  const folder = "/explore-v41/" + (mobile ? "mobile" : "desktop") + "/";
  const cellWidth = mobile ? 544 : 896,
    cellHeight = Math.round((cellWidth * 1458) / 1600);
  // RGBA costs about 17 MiB per desktop sheet, 6.2 MiB per mobile sheet.
  const maxSheets = mobile ? 3 : 4;
  const cache = new Map<number, ImageBitmap>(),
    pending = new Map<number, AbortController>(),
    failed = new Set<number>();
  let target = 0,
    shown = -1,
    quality: "print" | "sheet" | null = null,
    direction = 1,
    active = false,
    quiet = false,
    dead = false,
    raf = 0;
  let print: ImageBitmap | null = null,
    printIndex = -1,
    printRequest: AbortController | null = null,
    settle = 0;
  const sheet = (i: number) => Math.floor(i / PER_SHEET);
  async function bitmap(url: string, signal: AbortSignal) {
    const response = await fetch(url, { signal, cache: "force-cache" });
    if (!response.ok) throw new Error("Image unavailable");
    return createImageBitmap(await response.blob());
  }
  function output(image: ImageBitmap, index: number, full: boolean) {
    const w = full ? image.width : cellWidth,
      h = full ? image.height : cellHeight,
      cell = index % PER_SHEET;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx!.clearRect(0, 0, w, h);
    ctx!.drawImage(
      image,
      full ? 0 : (cell % 3) * w,
      full ? 0 : Math.floor(cell / 3) * h,
      w,
      h,
      0,
      0,
      w,
      h,
    );
    shown = index;
    quality = full ? "print" : "sheet";
    onDraw(index);
  }
  function paint() {
    raf = 0;
    if (dead || !ctx || !active) return;
    if (print && printIndex === target) {
      if (shown !== target || quality !== "print") output(print, target, true);
      return;
    }
    if (quiet || !cache.size) return;
    let nearest = -1;
    for (const s of cache.keys()) {
      const candidate = Math.min(
        LAST,
        s * PER_SHEET + PER_SHEET - 1,
        Math.max(s * PER_SHEET, target),
      );
      if (
        nearest < 0 ||
        Math.abs(candidate - target) < Math.abs(nearest - target)
      )
        nearest = candidate;
    }
    if (nearest >= 0 && nearest !== shown)
      output(cache.get(sheet(nearest))!, nearest, false);
  }
  function schedule() {
    if (!raf && !dead && active) raf = requestAnimationFrame(paint);
  }
  function ordered() {
    const s = sheet(target);
    return [s, s + direction, s - direction, s + 2 * direction].filter(
      (n) => n >= 0 && n <= sheet(LAST),
    );
  }
  function trim() {
    const order = ordered();
    const score = (s: number) =>
      order.includes(s) ? order.indexOf(s) : 10 + Math.abs(s - sheet(target));
    for (const s of [...cache.keys()].sort((a, b) => score(b) - score(a))) {
      if (cache.size <= maxSheets) break;
      cache.get(s)!.close();
      cache.delete(s);
    }
  }
  async function getSheet(n: number, controller: AbortController) {
    try {
      const image = await bitmap(
        folder + "strips/" + n + ".webp" + REVISION,
        controller.signal,
      );
      if (dead || controller.signal.aborted) {
        image.close();
        return;
      }
      cache.set(n, image);
      trim();
      schedule();
    } catch {
      if (!controller.signal.aborted) failed.add(n);
    } finally {
      if (pending.get(n) === controller) pending.delete(n);
      pump();
    }
  }
  function pump() {
    if (dead || quiet || !active || !ctx || !window.createImageBitmap) return;
    for (const n of ordered().slice(0, maxSheets)) {
      if (pending.size >= 3) break;
      if (cache.has(n) || pending.has(n) || failed.has(n)) continue;
      const controller = new AbortController();
      pending.set(n, controller);
      void getSheet(n, controller);
    }
  }
  async function full(index: number) {
    if (dead || !active || !ctx || !window.createImageBitmap) return;
    const controller = new AbortController();
    printRequest = controller;
    try {
      const image = await bitmap(
        folder + String(index).padStart(3, "0") + ".webp" + REVISION,
        controller.signal,
      );
      if (dead || controller.signal.aborted || target !== index) {
        image.close();
        return;
      }
      print?.close();
      print = image;
      printIndex = index;
      schedule();
    } catch {
      /* Keep the nearest decoded image or the HTML poster. */
    } finally {
      if (printRequest === controller) printRequest = null;
    }
  }
  return {
    set(progress: number, visible: boolean, reduced: boolean) {
      const next = reduced
        ? progress < 0.51
          ? 0
          : LAST
        : Math.round(Math.max(0, Math.min(1, progress)) * LAST);
      if (next === target && active === visible && quiet === reduced) return;
      if (next !== target) direction = Math.sign(next - target);
      target = next;
      active = visible;
      quiet = reduced;
      clearTimeout(settle);
      printRequest?.abort();
      for (const [n, request] of pending)
        if (!active || quiet || Math.abs(n - sheet(target)) > 3)
          request.abort();
      if (!active) return;
      schedule();
      pump();
      if (!print || printIndex !== target)
        settle = window.setTimeout(() => void full(target), quiet ? 0 : 140);
    },
    dispose() {
      dead = true;
      clearTimeout(settle);
      cancelAnimationFrame(raf);
      pending.forEach((p) => p.abort());
      printRequest?.abort();
      cache.forEach((im) => im.close());
      cache.clear();
      print?.close();
      canvas.width = canvas.height = 1;
    },
  };
}
