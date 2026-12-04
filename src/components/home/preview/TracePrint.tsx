"use client";
import { useEffect, useRef, useState } from "react";
const sequence = [1, 4, 16, 32, 256] as const;
function canPlay(motion: MediaQueryList) {
  const net = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  return !motion.matches && !document.hidden && !net.connection?.saveData &&
    (net.deviceMemory ?? 8) > 2;
}
function decodeSamples(images: (HTMLImageElement | null)[]) {
  return Promise.all(images.map(async (image, i) => {
    if (!image) return;
    if (!image.getAttribute("src")) image.src = "/explore-v41/path-" + sequence[i] + ".webp";
    await image.decode();
  })).then(() => true, () => false);
}
export function TracePrint({
  active,
  near,
}: {
  active: boolean;
  near: boolean;
}) {
  const [step, setStep] = useState<number>(4);
  const [ready, setReady] = useState(false),
    [armed, setArmed] = useState(false);
  const buffers = useRef<(HTMLImageElement | null)[]>([]);
  const prepared = useRef<Promise<boolean> | null>(null);
  useEffect(() => {
    if (!near) return;
    setArmed(true);
    if (!prepared.current && canPlay(matchMedia("(prefers-reduced-motion: reduce)"))) {
      // Decode while the knowledge scene is visible. Playback still starts
      // on entry to the experiment and uses the same plates and timing.
      prepared.current = decodeSamples(buffers.current);
    }
  }, [near]);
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
      const decoded = await (prepared.current ??= decodeSamples(buffers.current));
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
  }, [active]);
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
          className="trace-reference"
          src={armed ? "/explore-v41/path-comparison.webp" : undefined}
          loading="lazy"
          decoding="async"
          alt="室内间接光与抛光金属反射，五次反弹的路径追踪结果"
        />
        {sequence.slice(0, 4).map((n, i) => (
          <img
            key={n}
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
