"use client";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
const sequence = [1, 4, 16, 32, 256] as const;
function canPlay(motion: MediaQueryList) {
  const net = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  return !motion.matches && !document.hidden && !net.connection?.saveData &&
    (net.deviceMemory ?? 8) > 2;
}
async function loadPlate(
  image: HTMLImageElement | null | undefined,
  canvas: HTMLCanvasElement | null | undefined,
  source: string,
  signal: AbortSignal,
) {
  if (!image || !canvas || signal.aborted) return false;
  if (image.hasAttribute("data-painted")) return true;
  const ctx = typeof window.createImageBitmap === "function"
    ? canvas.getContext("bitmaprenderer") : null;
  if (ctx) {
    try {
      const response = await fetch(source, { signal, cache: "force-cache", priority: "low" });
      if (response.ok) {
        const bitmap = await createImageBitmap(await response.blob());
        try {
          if (signal.aborted) return false;
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          ctx.transferFromImageBitmap(bitmap);
          image.dataset.painted = "true";
          if (image.alt) {
            canvas.removeAttribute("aria-hidden");
            canvas.setAttribute("role", "img");
            canvas.setAttribute("aria-label", image.alt);
            image.setAttribute("aria-hidden", "true");
          }
          return true;
        } finally {
          bitmap.close();
        }
      }
    } catch {
      // The source image can still display if bitmap transfer is unavailable.
    }
  }
  if (signal.aborted) return false;
  try {
    if (!image.getAttribute("src")) image.src = source;
    await image.decode();
    return !signal.aborted;
  } catch {
    return false;
  }
}
export function TracePrint({
  active,
  near,
}: {
  active: boolean;
  near: boolean;
}) {
  const [step, setStep] = useState<number>(4);
  const [ready, setReady] = useState(false);
  const buffers = useRef<(HTMLImageElement | null)[]>([]);
  const reference = useRef<HTMLImageElement>(null);
  const referencePlate = useRef<HTMLCanvasElement>(null);
  const samplePlates = useRef<(HTMLCanvasElement | null)[]>([]);
  const controller = useRef<AbortController | null>(null);
  const referenceReady = useRef<Promise<boolean> | null>(null);
  const prepared = useRef<Promise<boolean> | null>(null);
  useEffect(() => {
    const load = new AbortController();
    controller.current = load;
    return () => {
      load.abort();
      referenceReady.current = null;
      prepared.current = null;
    };
  }, []);
  const prepare = useCallback((samples: boolean) => {
    const signal = controller.current?.signal;
    if (!signal) return Promise.resolve(false);
    referenceReady.current ??= loadPlate(reference.current, referencePlate.current,
      "/explore-v41/path-comparison.webp", signal);
    if (!samples) return referenceReady.current;
    prepared.current ??= referenceReady.current.then(async () => {
      // The next scene prepares one backing store at a time during idle slices
      // while the laptop is still drawing so scrolling never drops a frame.
      const yieldIdle = () => new Promise<void>((resolve) => {
        if (typeof window.requestIdleCallback === "function") {
          window.requestIdleCallback(() => resolve(), { timeout: 260 });
        } else {
          window.setTimeout(resolve, 16);
        }
      });
      for (let i = 0; i < sequence.length - 1; i++) {
        await yieldIdle();
        if (signal.aborted) return false;
        if (!await loadPlate(buffers.current[i], samplePlates.current[i],
          "/explore-v41/path-" + sequence[i] + ".webp", signal)) return false;
      }
      return true;
    });
    return prepared.current;
  }, []);
  useEffect(() => {
    if (!near) return;
    void prepare(canPlay(matchMedia("(prefers-reduced-motion: reduce)")));
  }, [near, prepare]);
  useEffect(() => {
    if (!active) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let cancelled = false,
      timer = 0,
      run = 0;
    async function play() {
      const generation = ++run;
      clearTimeout(timer);
      setReady(false);
      setStep(4);
      if (!canPlay(motion)) {
        setReady(true);
        return;
      }
      const decoded = await prepare(true);
      if (!decoded) {
        prepared.current = null;
        if (!cancelled && generation === run) setReady(true);
        return;
      }
      if (cancelled || generation !== run) return;
      function sample(index: number) {
        setStep(index);
        setReady(index === 4);
        if (index < 4)
          timer = window.setTimeout(
            () => sample(index + 1),
            [750, 680, 820, 900][index],
          );
      }
      sample(0);
    }
    void play();
    motion.addEventListener("change", play);
    document.addEventListener("visibilitychange", play);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      motion.removeEventListener("change", play);
      document.removeEventListener("visibilitychange", play);
    };
  }, [active, prepare]);
  const shown = active ? step : 4;
  return (
    <figure
      className="trace-print"
      data-settled={active && ready}
      aria-label="原有路径追踪实验的真实采样记录，从 1 到 256 个样本逐步收敛"
    >
      <header>
        <span>光传输 / 路径追踪</span>
        <code>5 次反弹</code>
      </header>
      <div className="trace-film">
        <img
          ref={reference}
          className="trace-reference"
          decoding="async"
          fetchPriority="low"
          alt="室内间接光与抛光金属反射，五次反弹的路径追踪结果"
        />
        <canvas className="trace-reference" ref={referencePlate} aria-hidden="true" />
        {sequence.slice(0, 4).map((n, i) => (
          <Fragment key={n}>
            <img
              ref={(el) => {
                buffers.current[i] = el;
              }}
              aria-hidden="true"
              fetchPriority="low"
              decoding="async"
              alt=""
              className="trace-buffer"
              style={{ opacity: shown === i ? 1 : 0 }}
            />
            <canvas
              ref={(el) => {
                samplePlates.current[i] = el;
              }}
              aria-hidden="true"
              className="trace-buffer"
              style={{ opacity: shown === i ? 1 : 0 }}
            />
          </Fragment>
        ))}
        <div className="trace-split" aria-hidden>
          <span>1 SPP</span>
        </div>
      </div>
      <figcaption>
        <div>
          <small>图形渲染实验</small>
          <b>路径追踪与间接光</b>
        </div>
        <div className="trace-reading">
          <code>
            {sequence[shown]} <small>SPP</small>
          </code>
          <span>{shown === 4 ? "参考帧" : "累积采样"}</span>
        </div>
      </figcaption>
      <div className="trace-scale" aria-hidden>
        {sequence.map((n, i) => (
          <i key={n} data-on={i <= shown} />
        ))}
      </div>
    </figure>
  );
}
