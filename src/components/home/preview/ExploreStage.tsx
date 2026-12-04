"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { learningRecordsHref } from "@/lib/learningRecords";
import { laptopSequence } from "./laptopSequence";
import { QuickQuestion } from "./QuickQuestion";
import { lcdDisplay } from "./lcdDisplay";
import { TracePrint } from "./TracePrint";

const clamp = (v: number) => Math.max(0, Math.min(1, v));
function ease(from: number, to: number, v: number) {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
}
export function ExploreStage({ diagram }: { diagram: ReactNode }) {
  const root = useRef<HTMLElement>(null),
    stage = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    screen = useRef<HTMLCanvasElement>(null);
  const [section, setSection] = useState(0),
    [showAsk, setShowAsk] = useState(false),
    [tools, setTools] = useState<Element | null>(null);
  useEffect(() => {
    const container = root.current!,
      host = stage.current!,
      surface = canvas.current!;
    const header = document.querySelector<HTMLElement>("header.av-header");
    setTools(header?.querySelector(".av-tools") ?? null);
    const home = header?.querySelector<HTMLAnchorElement>(
      '.av-links a[href="/"]',
    );
    const original = home?.getAttribute("aria-current");
    home?.setAttribute("aria-current", "page");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const economy = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    const lcd = lcdDisplay(screen.current!);
    const newSequence = () =>
      laptopSequence(surface, (index) => {
        surface.dataset.frame = String(index);
        surface.style.opacity = "1";
        lcd.frame(index);
      });
    let sequence = newSequence(),
      small = innerWidth < 760;
    let scheduled = 0,
      viewportW = 0,
      viewportH = 0,
      range = 1,
      start = 0;
    const el = (s: string) => host.querySelector<HTMLElement>(s)!;
    const intro = el(".v41-intro"),
      art = el(".v41-art"),
      knowledge = el(".v41-knowledge"),
      lab = el(".v41-experiment");
    const curtain = el(".v41-curtain"),
      poster = el(".v41-poster");
    function tilt(event: PointerEvent) {
      if (motion.matches || event.pointerType !== "mouse") return;
      knowledge.style.setProperty(
        "--pointer-x",
        String(event.clientX / viewportW - 0.5),
      );
      knowledge.style.setProperty(
        "--pointer-y",
        String(event.clientY / innerHeight - 0.5),
      );
    }
    function resetTilt() {
      knowledge.style.removeProperty("--pointer-x");
      knowledge.style.removeProperty("--pointer-y");
    }
    knowledge.addEventListener("pointermove", tilt);
    knowledge.addEventListener("pointerleave", resetTilt);
    let lastPoster = 0;
    function draw() {
      scheduled = 0;
      const p = clamp((window.scrollY - start) / range),
        h = clamp(p / 0.7);
      const quiet =
        motion.matches ||
        economy.connection?.saveData === true ||
        (economy.deviceMemory ?? 8) <= 2;
      const k = ease(0.7, 0.758, p),
        e = ease(0.854, 0.923, p);
      const center = ease(0, 0.31, h),
        copy = 1 - ease(0.006, 0.265, h);
      host.dataset.progress = p.toFixed(5);
      const mobile = viewportW < 760,
        wide = viewportW / viewportH > 2.15;
      const x = mobile ? 0 : viewportW * (wide ? 0.209 : 0.207) * (1 - center);
      const y = mobile
        ? viewportH * (0.12 * (1 - center) - 0.008 * center)
        : viewportH * (0.002 - 0.012 * center);
      const initial = mobile
        ? Math.min(viewportW * 1.025, viewportH * 0.64)
        : Math.min(viewportW * 0.613, viewportH * 0.823);
      const full = mobile
        ? Math.min(viewportW * 1.12, viewportH * 1.02)
        : Math.min(viewportW * 0.96, viewportH * 1.035);
      const size = initial + (full - initial) * center;
      lcd.set(size, k === 0 && !document.hidden && !quiet);
      art.style.width = size + "px";
      art.style.transform =
        "translate(-50%,-50%) translate(" + x + "px," + y + "px)";
      intro.style.opacity = String(copy);
      intro.style.translate = (quiet ? 0 : -42 * (1 - copy)) + "px 0";
      intro.inert = copy < 0.15;
      intro.setAttribute("aria-hidden", String(copy < 0.15));
      knowledge.style.setProperty("--reveal", String(k));
      lab.style.setProperty("--reveal", String(e));
      knowledge.style.clipPath =
        k === 1
          ? "none"
          : `polygon(0 0,${(k * 1.18 - 0.18) * 100}% 0,${k * 118}% 100%,0 100%)`;
      lab.style.clipPath =
        e === 1
          ? "none"
          : `polygon(${100 - e * 118}% 0,100% 0,100% 100%,${118 - e * 118}% 100%)`;
      const wipe = k > 0 && k < 1 ? k : e > 0 && e < 1 ? e : 0;
      curtain.style.opacity = String(
        quiet ? 0 : Math.sin(wipe * Math.PI) * 0.49,
      );
      const scene = e >= 0.5 ? 2 : k >= 0.5 ? 1 : 0;
      setSection(scene);
      setShowAsk(k >= 0.98);
      const fallback = h < 0.51 ? 0 : 180;
      if (lastPoster !== fallback) {
        lastPoster = fallback;
        poster.dataset.exploded = String(fallback === 180);
      }
      sequence.set(h, k < 1 && !document.hidden, quiet);
      host.dataset.ready = "true";
    }
    function schedule() {
      if (!scheduled) scheduled = requestAnimationFrame(draw);
    }
    function measure() {
      if (small !== innerWidth < 760) {
        sequence.dispose();
        lcd.frame(-1);
        surface.style.opacity = "0";
        sequence = newSequence();
        small = innerWidth < 760;
      }
      const head = header?.getBoundingClientRect().height ?? 68;
      container.style.setProperty("--nav", head + "px");
      viewportW = host.clientWidth;
      viewportH = host.clientHeight;
      const box = container.getBoundingClientRect();
      start = scrollY + box.top - head;
      range = Math.max(1, container.offsetHeight - host.offsetHeight);
      draw();
    }
    function homeClick(event: MouseEvent) {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        event.button !== 0
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest("a") === home
      ) {
        event.preventDefault();
        event.stopPropagation();
        window.scrollTo({
          top: 0,
          behavior: motion.matches ? "instant" : "smooth",
        });
      }
    }
    let observed = 0;
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(observed);
      observed = requestAnimationFrame(measure);
    });
    if (header) resize.observe(header);
    resize.observe(host);
    document.addEventListener("click", homeClick, true);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", measure);
    window.addEventListener("pageshow", measure);
    document.addEventListener("visibilitychange", draw);
    motion.addEventListener("change", schedule);
    measure();
    return () => {
      sequence.dispose();
      lcd.dispose();
      knowledge.removeEventListener("pointermove", tilt);
      knowledge.removeEventListener("pointerleave", resetTilt);
      resize.disconnect();
      cancelAnimationFrame(observed);
      cancelAnimationFrame(scheduled);
      document.removeEventListener("click", homeClick, true);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
      window.removeEventListener("pageshow", measure);
      document.removeEventListener("visibilitychange", draw);
      motion.removeEventListener("change", schedule);
      if (original) home?.setAttribute("aria-current", original);
      else home?.removeAttribute("aria-current");
    };
  }, []);
  return (
    <main className="v41" ref={root}>
      {tools &&
        createPortal(
          <a className="v41-records" href={learningRecordsHref}>
            学习记录
          </a>,
          tools,
        )}
      <div className="v41-stage" ref={stage}>
        <div className="v41-opening" aria-hidden={section !== 0}>
          <div
            className="v41-art"
            role="img"
            aria-label="MNT Reform Next，随滚动逐层展示屏幕、机械键盘、主板、电池与铝制散热底壳"
          >
            <div className="v41-poster">
              {[0, 180].map((i) => (
                <picture key={i} data-poster={i}>
                  <source
                    media="(max-width:700px)"
                    srcSet={
                      "/explore-v41/mobile/" +
                      String(i).padStart(3, "0") +
                      ".webp"
                    }
                  />
                  <img
                    alt=""
                    decoding="async"
                    loading={i ? "lazy" : "eager"}
                    fetchPriority={i ? "low" : "high"}
                    src={
                      "/explore-v41/desktop/" +
                      String(i).padStart(3, "0") +
                      ".webp"
                    }
                  />
                </picture>
              ))}
            </div>
            <canvas aria-hidden ref={canvas} />
            <canvas className="v41-live-lcd" ref={screen} aria-hidden="true" />
          </div>
          <div className="v41-intro">
            <h1>
              <span>让学习，</span>
              <span>从实验开始。</span>
            </h1>
            <p>用 AI 理解知识，用实验验证想法。</p>
            <div className="v41-actions">
              <a className="v41-primary" href="/knowledge">
                开始学习
              </a>
              <a className="v41-secondary" href="/experiments">
                探索实验
              </a>
            </div>
          </div>
        </div>
        <section
          className="v41-scene v41-knowledge"
          aria-hidden={section !== 1}
          inert={section !== 1}
        >
          <div className="v41-caption">
            <h2>从知识出发。</h2>
            <p>构建你的计算机知识体系。</p>
            <a className="v41-entry" href="/knowledge">
              进入知识中心 <span aria-hidden>↗</span>
            </a>
          </div>
          {diagram}
        </section>
        <section
          className="v41-scene v41-experiment"
          aria-hidden={section !== 2}
          inert={section !== 2}
        >
          <TracePrint active={section === 2} near={section > 0} />
          <div className="v41-caption">
            <h2>
              让想法
              <br />
              成为实验。
            </h2>
            <p>在探索与验证中理解计算机。</p>
            <a className="v41-entry" href="/experiments">
              进入实验中心 <span aria-hidden>↗</span>
            </a>
          </div>
        </section>
        <div className="v41-curtain" aria-hidden />
      </div>
      <QuickQuestion visible={showAsk} />
    </main>
  );
}
