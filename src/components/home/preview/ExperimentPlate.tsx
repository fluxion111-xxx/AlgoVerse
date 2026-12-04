"use client";

import { useEffect, useRef, useState } from "react";
import { SiteIcon } from "@/components/SiteIcon";
import { useHomeReducedMotion } from "../useHomeReducedMotion";

export type Plate = {
  title: string;
  domain: string;
  explanation: string;
  href: string;
  settings: readonly [string, string];
};
export function ExperimentPlate({
  item,
  index,
}: {
  item: Plate;
  index: number;
}) {
  const viewport = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const pointer = useRef(0),
    redraw = useRef<() => void>(() => {});
  const [alternate, setAlternate] = useState(false),
    [reading, setReading] = useState("");
  const quiet = useHomeReducedMotion();
  useEffect(() => {
    const host = viewport.current!,
      surface = canvas.current!,
      ctx = surface.getContext("2d");
    if (!ctx) return;
    const context = ctx;
    let disposed = false,
      visible = false,
      pending = false,
      frame = 0,
      last = 0,
      elapsed = 0;
    let figure:
      | ReturnType<
          (typeof import("./experimentFigures"))["makeFigures"][number]
        >
      | undefined;
    function paint() {
      if (!figure || !visible || document.hidden) return;
      const w = host.clientWidth,
        h = host.clientHeight,
        ratio = Math.min(devicePixelRatio || 1, 1.6);
      if (w === 0 || h === 0) return;
      if (
        surface.width !== Math.round(w * ratio) ||
        surface.height !== Math.round(h * ratio)
      ) {
        surface.width = Math.round(w * ratio);
        surface.height = Math.round(h * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, w, h);
      figure.paint(context, w, h, pointer.current, elapsed);
    }
    function tick(now: number) {
      frame = 0;
      if (!visible || document.hidden || disposed) return;
      if (now - last > 48) {
        elapsed += Math.min(0.14, (now - last) / 1000);
        last = now;
        paint();
      }
      if (figure?.animate && !quiet) frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (!visible || document.hidden) return;
      paint();
      if (figure?.animate && !quiet) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }
    async function load() {
      if (figure || pending) return;
      pending = true;
      const { makeFigures } = await import("./experimentFigures");
      if (disposed) return;
      figure = makeFigures[index](alternate);
      setReading(figure.reading);
      sync();
    }
    redraw.current = paint;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) void load();
      sync();
    });
    observer.observe(host);
    const resize = new ResizeObserver(paint);
    resize.observe(host);
    document.addEventListener("visibilitychange", sync);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      document.removeEventListener("visibilitychange", sync);
      figure?.dispose?.();
      redraw.current = () => {};
    };
  }, [alternate, index, quiet]);
  return (
    <article
      className="xp-plate"
      aria-label={item.title}
      data-experiment={index}
    >
      <header>
        <div className="xp-domain">
          <span>{String(index + 1).padStart(2, "0")}</span>
          {item.domain}
        </div>
        <h3>{item.title}</h3>
      </header>
      <div
        className="xp-figure"
        ref={viewport}
        onPointerMove={(e) => {
          if (quiet || e.pointerType !== "mouse" || index !== 0) return;
          const r = e.currentTarget.getBoundingClientRect();
          pointer.current = (e.clientX - r.left) / r.width - 0.5;
          redraw.current();
        }}
      >
        <canvas ref={canvas} role="img" aria-label={item.explanation} />
      </div>
      <div className="xp-data-line">
        <span>{item.explanation}</span>
        <output aria-live="polite">{reading}</output>
      </div>
      <div className="xp-plate-actions">
        <div role="group" aria-label={item.title + "参数"}>
          {item.settings.map((s, i) => (
            <button
              key={s}
              type="button"
              aria-pressed={Boolean(i) === alternate}
              onClick={() => setAlternate(Boolean(i))}
            >
              {s}
            </button>
          ))}
        </div>
        <a href={item.href}>
          进工作台 <SiteIcon name="arrow-up-right" size={15} />
        </a>
      </div>
    </article>
  );
}
