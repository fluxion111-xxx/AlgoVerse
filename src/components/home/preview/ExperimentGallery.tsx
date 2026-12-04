"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ExperimentPlate, type Plate } from "./ExperimentPlate";
import { SiteIcon } from "@/components/SiteIcon";

export function ExperimentGallery({
  items,
  count,
}: {
  items: Plate[];
  count: number;
}) {
  const runway = useRef<HTMLElement>(null),
    stage = useRef<HTMLDivElement>(null),
    windowRef = useRef<HTMLDivElement>(null);
  const jump = useRef<(i: number) => void>(() => {});
  const [active, setActive] = useState(0);
  useEffect(() => {
    const section = runway.current!,
      pin = stage.current!,
      view = windowRef.current!;
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    function offsets() {
      const list = Array.from(view.querySelectorAll<HTMLElement>(".xp-plate"));
      const max = view.scrollWidth - view.clientWidth;
      return list.map((el) =>
        Math.min(max, el.offsetLeft - list[0].offsetLeft),
      );
    }
    function sync() {
      const xs = offsets(),
        x = view.scrollLeft;
      setActive(
        xs.reduce(
          (nearest, offset, i) =>
            Math.abs(x - offset) < Math.abs(x - xs[nearest]) ? i : nearest,
          0,
        ),
      );
      view.querySelectorAll<HTMLElement>(".xp-plate").forEach((plate, i) => {
        const distance = Math.abs(xs[i] - x) / Math.max(1, plate.offsetWidth);
        plate.style.setProperty("--focus", String(Math.max(0, 1 - distance)));
      });
    }
    view.addEventListener("scroll", sync, { passive: true });
    const nativeJump = (i: number) =>
      view.scrollTo({
        left: offsets()[i],
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    jump.current = nativeJump;
    media.add(
      "(min-width: 800px) and (min-height: 590px) and (prefers-reduced-motion: no-preference)",
      () => {
        const resize = () =>
          section.style.setProperty(
            "--gallery-travel",
            Math.round((view.scrollWidth - view.clientWidth) * 0.74) + "px",
          );
        resize();
        const scroll = ScrollTrigger.create({
          trigger: section,
          start: () => "top top+=" + parseFloat(getComputedStyle(pin).top),
          end: () =>
            "+=" + Math.max(1, section.offsetHeight - pin.offsetHeight),
          invalidateOnRefresh: true,
          onUpdate: (e) => {
            view.scrollLeft =
              e.progress * (view.scrollWidth - view.clientWidth);
          },
        });
        jump.current = (i) => {
          const max = view.scrollWidth - view.clientWidth;
          if (max > 0)
            window.scrollTo({
              top:
                scroll.start +
                ((scroll.end - scroll.start) * offsets()[i]) / max,
              behavior: "smooth",
            });
        };
        const ro = new ResizeObserver(() => {
          resize();
          scroll.refresh();
        });
        ro.observe(view);
        return () => {
          ro.disconnect();
          scroll.kill();
          jump.current = nativeJump;
          section.style.removeProperty("--gallery-travel");
        };
      },
    );
    sync();
    return () => {
      media.revert();
      view.removeEventListener("scroll", sync);
    };
  }, []);
  return (
    <section
      id="exhibit-gallery"
      className="xp-gallery"
      ref={runway}
      aria-labelledby="xp-gallery-title"
    >
      <div className="xp-gallery-stage" ref={stage}>
        <header className="xp-gallery-head">
          <div>
            <h2 id="xp-gallery-title">实验展廊</h2>
            <a href="/experiments">
              全部 {count} 个实验室 <SiteIcon name="arrow-up-right" size={14} />
            </a>
          </div>
          <nav aria-label="选择实验">
            <button
              aria-label="上一个实验"
              disabled={active === 0}
              onClick={() => jump.current(active - 1)}
            >
              <SiteIcon name="chevron-right" size={16} />
            </button>
            <span>
              {String(active + 1).padStart(2, "0")} <em>/ 04</em>
            </span>
            <button
              aria-label="下一个实验"
              disabled={active === items.length - 1}
              onClick={() => jump.current(active + 1)}
            >
              <SiteIcon name="chevron-right" size={16} />
            </button>
          </nav>
        </header>
        <div
          className="xp-gallery-window"
          ref={windowRef}
          aria-label="横向实验展廊"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            const dir =
              e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (dir) {
              e.preventDefault();
              jump.current(
                Math.max(0, Math.min(items.length - 1, active + dir)),
              );
            }
          }}
        >
          <div className="xp-gallery-track">
            {items.map((item, i) => (
              <ExperimentPlate key={item.href} item={item} index={i} />
            ))}
          </div>
        </div>
        <div className="xp-gallery-rule" aria-hidden="true">
          {items.map((item, i) => (
            <i key={item.href} data-current={active === i} />
          ))}
        </div>
      </div>
    </section>
  );
}
