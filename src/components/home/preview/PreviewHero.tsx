"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SiteIcon } from "@/components/SiteIcon";
import { useHomeReducedMotion } from "../useHomeReducedMotion";
import type { FieldMotion } from "./FieldCanvas";

const FieldCanvas = dynamic(
  () => import("./FieldCanvas").then((m) => m.FieldCanvas),
  { ssr: false },
);

export function PreviewHero() {
  const holder = useRef<HTMLElement>(null);
  const motion = useRef<FieldMotion>({ progress: 0, x: 0, y: 0 });
  const quiet = useHomeReducedMotion();
  const [visible, setVisible] = useState(true);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const onLost = useCallback(() => {
    setReady(false);
    setActive(false);
  }, []);

  useEffect(() => {
    const n = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData: boolean };
    };
    if (
      n.connection?.saveData ||
      (n.deviceMemory ?? 8) < 4 ||
      navigator.hardwareConcurrency < 4
    )
      return;
    const probe = document.createElement("canvas").getContext("webgl2");
    if (!probe) return;
    const ext = probe.getExtension("WEBGL_debug_renderer_info");
    const name = ext
      ? String(probe.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : "";
    probe.getExtension("WEBGL_lose_context")?.loseContext();
    if (!/swiftshader|llvmpipe/i.test(name)) setActive(true);
  }, []);
  useEffect(() => {
    const section = holder.current!;
    const header = document.querySelector(".av-header");
    const resize = new ResizeObserver(() => {
      if (header)
        section.parentElement?.style.setProperty(
          "--header",
          header.getBoundingClientRect().height + "px",
        );
    });
    if (header) resize.observe(header);
    let entered = true;
    const sync = () => setVisible(entered && !document.hidden);
    const observer = new IntersectionObserver(([e]) => {
      entered = e.isIntersecting;
      sync();
    });
    observer.observe(section);
    document.addEventListener("visibilitychange", sync);
    gsap.registerPlugin(ScrollTrigger);
    const scroll = ScrollTrigger.create({
      trigger: section,
      start: "top top",
      end: "bottom top",
      onUpdate: (t) => {
        motion.current.progress = t.progress;
        section.style.setProperty("--travel", String(quiet ? 0 : t.progress));
      },
    });
    return () => {
      observer.disconnect();
      resize.disconnect();
      document.removeEventListener("visibilitychange", sync);
      scroll.kill();
    };
  }, [quiet]);
  return (
    <section
      className="xp-hero"
      ref={holder}
      data-rendered={ready}
      aria-labelledby="xp-title"
      onPointerMove={(e) => {
        if (e.pointerType === "mouse" && !quiet) {
          const r = e.currentTarget.getBoundingClientRect();
          motion.current.x = (e.clientX - r.left) / r.width - 0.5;
          motion.current.y = (e.clientY - r.top) / r.height - 0.5;
        }
      }}
      onPointerLeave={() => {
        motion.current.x = 0;
        motion.current.y = 0;
      }}
    >
      <div className="xp-world" aria-hidden="true">
        <picture className="xp-poster">
          <source
            media="(max-width:720px)"
            srcSet="/home-preview/field-portrait.webp"
          />
          <img
            src="/home-preview/field-landscape.webp"
            alt=""
            fetchPriority="high"
          />
        </picture>
        {active && (
          <div className="xp-live">
            <FieldCanvas
              motion={motion}
              quiet={quiet}
              visible={visible && !paused}
              onReady={onReady}
              onLost={onLost}
            />
          </div>
        )}
      </div>
      <div className="xp-light-mask" aria-hidden="true" />
      <div className="xp-hero-copy">
        <h1 id="xp-title">
          <span>
            <i>让学习，</i>
          </span>
          <span>
            <i>从实验开始。</i>
          </span>
        </h1>
        <p>用 AI 理解知识，用实验验证想法。</p>
        <nav aria-label="探索入口">
          <a className="xp-primary" href="/knowledge">
            开始学习 <SiteIcon name="arrow-up-right" size={16} />
          </a>
          <a className="xp-secondary" href="/experiments">
            探索实验 <SiteIcon name="arrow-up-right" size={16} />
          </a>
        </nav>
      </div>
      <div className="xp-hero-caption">
        <span>周期等值面</span>
        <span lang="en">Gyroid</span>
      </div>
      <div className="xp-hero-bottom">
        <a href="#exhibit-gallery">
          <SiteIcon name="arrow-down" size={16} /> 实验展廊
        </a>
        {ready && !quiet && (
          <button
            type="button"
            aria-label={paused ? "播放空间动效" : "暂停空间动效"}
            aria-pressed={paused}
            onClick={() => setPaused(!paused)}
          >
            <SiteIcon name={paused ? "play" : "pause"} size={13} />
          </button>
        )}
      </div>
    </section>
  );
}
