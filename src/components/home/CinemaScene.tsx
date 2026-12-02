"use client";

import { useEffect, useRef } from "react";
import { cinemaRoot, cinemaScenes } from "@/lib/cinemaHome";

function visualModule<T>(file: string): Promise<T> {
  const url = `${cinemaRoot}/${file}`;
  return import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url);
}

type Liquid = { go: (scene: number) => void; ready: Promise<unknown>; dispose: () => void };

export function CinemaScene({ children }: { children: React.ReactNode }) {
  const hero = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = hero.current!;
    const media = section.querySelector<HTMLElement>("#hero-media")!;
    const progress = section.querySelector<HTMLProgressElement>("#scene-progress")!;
    const counter = section.querySelector<HTMLElement>("#scene-counter")!;
    const buttons = [...section.querySelectorAll<HTMLButtonElement>("[data-scene]")];
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const events = new AbortController();
    const options = { signal: events.signal };
    const cleanups: (() => void)[] = [];
    let liquid: Liquid | undefined;
    let index = 0;
    let elapsed = 0;
    let previousTime: number | undefined;
    let frame = 0;
    let visible = true;
    let ready = false;
    const interval = 3000;

    function selectScene(next: number) {
      const scene = cinemaScenes[next];
      index = next;
      elapsed = 0;
      previousTime = undefined;
      progress.value = 0;
      if (liquid) liquid.go(next);
      else {
        media.style.backgroundImage = `url(${scene.url})`;
        media.style.backgroundPosition = `50% ${scene.focalY * 100}%`;
      }
      media.setAttribute("aria-label", scene.alt);
      counter.textContent = `${String(next + 1).padStart(2, "0")} / 04`;
      buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === next)));
    }
    function tick(now: number) {
      if (previousTime !== undefined) elapsed += now - previousTime;
      previousTime = now;
      if (elapsed >= interval) selectScene((index + 1) % cinemaScenes.length);
      else progress.value = elapsed / interval;
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      previousTime = undefined;
      if (ready && visible && !reduced.matches && !document.hidden && !document.querySelector("dialog[open]")) {
        frame = requestAnimationFrame(tick);
      }
    }
    buttons.forEach((button, i) => {
      button.addEventListener("click", () => selectScene(i), options);
      button.addEventListener("keydown", event => {
        const step = ({ ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 } as Record<string, number>)[event.key];
        if (!step) return;
        event.preventDefault();
        const next = (i + step + buttons.length) % buttons.length;
        buttons[next].focus({ preventScroll: true });
        selectScene(next);
      }, options);
    });

    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    observer.observe(media);
    const dialogs = new MutationObserver(sync);
    document.querySelectorAll("dialog").forEach(dialog => dialogs.observe(dialog, { attributes: true, attributeFilter: ["open"] }));
    document.addEventListener("visibilitychange", sync, options);
    window.addEventListener("pageshow", sync, options);
    reduced.addEventListener("change", sync, options);

    void visualModule<{ mountLiquid: (element: HTMLElement, urls: string[], focal: number[]) => Liquid }>("liquid.js")
      .then(({ mountLiquid }) => {
        if (events.signal.aborted) return;
        liquid = mountLiquid(media, cinemaScenes.map(scene => scene.url), cinemaScenes.map(scene => scene.focalY));
        liquid.go(index);
        media.style.removeProperty("background-image");
        return liquid.ready;
      }).catch(() => { /* The original still photos are available without WebGL. */ })
      .then(() => { if (!events.signal.aborted) { ready = true; sync(); } });

    const mountEffects = async () => {
      const [{ mountScrollMotion }, { silverSurface }, { mountFoldGrid }] = await Promise.all([
        visualModule<{ mountScrollMotion: () => () => void }>("scroll-motion.js"),
        visualModule<{ silverSurface: (canvas: HTMLCanvasElement) => () => void }>("silver-surface.js"),
        visualModule<{ mountFoldGrid: (canvas: HTMLCanvasElement) => () => void }>("fold-grid.js"),
      ]);
      if (events.signal.aborted) return;
      const page = section.closest(".cinema-home")!;
      cleanups.push(mountScrollMotion());
      cleanups.push(silverSurface(page.querySelector<HTMLCanvasElement>("#silver-surface")!));
      cleanups.push(mountFoldGrid(page.querySelector<HTMLCanvasElement>("#fold-grid")!));
    };
    void mountEffects().catch(() => { /* Motion is optional when the browser cannot load an effect. */ });

    return () => {
      ready = false;
      events.abort();
      cancelAnimationFrame(frame);
      observer.disconnect();
      dialogs.disconnect();
      liquid?.dispose();
      cleanups.forEach(stop => stop());
    };
  }, []);

  return <section ref={hero} className="cinema-hero" aria-label="探索计算机科学">
    <div id="hero-media" className="hero-media" role="img" aria-label={cinemaScenes[0].alt}
      style={{ backgroundImage: `url(${cinemaScenes[0].url})`, backgroundPosition: "50% 53%", backgroundSize: "cover" }} />
    <div className="hero-shade" /><div className="hero-noise" />
    {children}
    <section className="scene-player" aria-label="计算现场轮播" aria-roledescription="轮播">
      <div className="scene-dock" role="group" aria-label="选择计算现场">
        {cinemaScenes.map(({ url, name }, i) => <button key={url} type="button" data-scene={i} aria-label={`查看${name}`} aria-pressed={i === 0}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" />
        </button>)}
      </div>
      <div className="playback"><span id="scene-counter">01 / 04</span><progress id="scene-progress" max="1" value="0" aria-label="当前画面播放进度" /></div>
    </section>
  </section>;
}
