"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { laptopSequence, OPENING_STILL } from "./laptopSequence";
import { QuickQuestion } from "./QuickQuestion";
import { lcdDisplay } from "./lcdDisplay";
import { TracePrint } from "./TracePrint";
import { probeLabels } from "./probeLabels";
import { wheelScroll } from "./wheelScroll";

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const teardownEnd = 0.7;
const teardownTravel = teardownEnd * 1.1 * 1.05;
const teardownScrollEnd = teardownTravel / (teardownTravel + 1 - teardownEnd);
const teardownStretch = 1.05;
const teardownExtra = teardownScrollEnd * (teardownStretch - 1);
const experimentStart = 0.854;
const experimentEnd = 0.923;
const experimentStretch = 1.1 * 1.15;
const afterTeardownScale = (1 - teardownScrollEnd) / (1 - teardownEnd);
const experimentScrollStart = teardownScrollEnd + (experimentStart - teardownEnd) * afterTeardownScale;
const experimentScrollSpan = (experimentEnd - experimentStart) * afterTeardownScale;
const experimentExtra = experimentScrollSpan * (experimentStretch - 1);
const extraScroll = teardownExtra + experimentExtra;

function sceneProgress(travel: number) {
  const afterTeardown = Math.max(travel / teardownStretch, travel - teardownExtra);
  const experimentTravel = Math.max(0, afterTeardown - experimentScrollStart);
  const scroll = clamp(afterTeardown - Math.min(experimentExtra, experimentTravel * (1 - 1 / experimentStretch)));
  return scroll <= teardownScrollEnd
    ? scroll / teardownScrollEnd * teardownEnd
    : teardownEnd + (scroll - teardownScrollEnd) / (1 - teardownScrollEnd) * (1 - teardownEnd);
}
function ease(from: number, to: number, v: number) {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
}
function experimentReveal(progress: number) {
  const t = clamp((progress - experimentStart) / (experimentEnd - experimentStart));
  const entry = 0.24, exit = 0.34;
  const distance = 1 - (entry + exit) / 2;
  const ramp = (edge: number, width: number) =>
    (edge - width / Math.PI * Math.sin(Math.PI * edge / width)) / 2;
  // An even middle connects a short entrance to a more gradual stop.
  if (t < entry) return ramp(t, entry) / distance;
  if (t > 1 - exit) return 1 - ramp(1 - t, exit) / distance;
  return (t - entry / 2) / distance;
}
function teardownPose(progress: number) {
  // Both offsets taper to zero with zero velocity and acceleration at either
  // edge. One releases the case, the other gives the fast board turn room.
  const release = clamp((progress - 0.24) / 0.4);
  const board = clamp((progress - 0.61) / 0.31);
  const releaseOffset = 0.017 * (4 * release * (1 - release)) ** 3;
  const boardOffset = 0.022 * (4 * board * (1 - board)) ** 3 * (1 - 2 * board);
  return progress + releaseOffset + boardOffset;
}

function sequenceFrame(progress: number, pose: number) {
  if (progress <= teardownEnd) {
    const frame = 180 * pose;
    // Frames 0–3 have identical photography and LCD geometry. Start at the
    // last duplicate and rejoin the authored timeline in the opening shot.
    return frame + OPENING_STILL * (1 - ease(0, 12, frame));
  }
  const inspection = progress - teardownEnd;
  const join = 0.022;
  const t = clamp(inspection / join);
  // Match the incoming scroll-to-pose velocity at the handoff, then rejoin
  // the authored inspection progress with the same position and velocity.
  const incomingRate = 180 * afterTeardownScale / (teardownScrollEnd * teardownStretch);
  const inspectionRate = 60 / 0.17;
  // Keep the original ending position while easing the last few poses to
  // zero velocity before the experiment wipe finishes.
  const endLead = 0.012;
  const end = clamp((inspection - (0.17 - endLead)) / endLead);
  const easeOut = end ** 3 * (1 - end) * (4 - 3 * end);
  return 180 + 60 * clamp(inspection / 0.17) + inspectionRate * endLead * easeOut -
    (inspectionRate - incomingRate) * join * t * (1 - t) ** 2;
}
export function ExploreStage() {
  const root = useRef<HTMLElement>(null),
    stage = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    screen = useRef<HTMLCanvasElement>(null);
  const [section, setSection] = useState(0),
    [showAsk, setShowAsk] = useState(false),
    [playTrace, setPlayTrace] = useState(false);
  useEffect(() => {
    const container = root.current!,
      host = stage.current!,
      surface = canvas.current!;
    const header = document.querySelector<HTMLElement>("header.av-header");
    const home = header?.querySelector<HTMLAnchorElement>(
      '.av-links a[href="/"]',
    );
    const addedCurrent = Boolean(home && !home.hasAttribute("aria-current"));
    if (addedCurrent) home?.setAttribute("aria-current", "page");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const economy = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    const prefersQuiet = () =>
      motion.matches || economy.connection?.saveData === true || (economy.deviceMemory ?? 8) <= 2;
    const lcd = lcdDisplay(screen.current!);
    const probes = probeLabels(
      host.querySelector<SVGSVGElement>(".copper-probes")!,
    );
    const newSequence = () =>
      laptopSequence(surface, (index) => {
        surface.dataset.frame = String(index);
        if (surface.style.opacity !== "1") surface.style.opacity = "1";
        lcd.frame(index);
        probes.draw(index);
      }, schedule);
    let sequence = newSequence(),
      small = innerWidth < 760;
    let scheduled = 0,
      viewportW = 0,
      viewportH = 0,
      range = 1,
      start = 0,
      lastScroll = NaN,
      wipeSkew = 0;
    const el = (s: string) => host.querySelector<HTMLElement>(s)!;
    const intro = el(".v41-intro"),
      art = el(".v41-art"),
      knowledge = el(".v41-knowledge"),
      lab = el(".v41-experiment");
    const plate = el(".v41-plate"),
      curtain = el(".v41-curtain"),
      poster = el(".v41-poster");
    const knowledgeWipe = el(".v41-knowledge-wipe"),
      experimentWipe = el(".v41-experiment-wipe");
    const knowledgeCaption = el(".v41-knowledge .v41-caption"),
      labCaption = el(".v41-experiment .v41-caption");
    let knowledgeCut = 0, labClear = 1, tracePlaying = false;
    let lastPoster = 0,
      lastSize = -1,
      lastPlateWidth = 0,
      lastCopy = -1,
      lastX = NaN,
      lastY = NaN,
      lastK = -1,
      lastE = -1,
      lastCurtain = -1,
      lastAperture = -1,
      lastScene = 0,
      lastAsk = false,
      glassTimer = 0;
    function slideReveal(view: HTMLElement, x: number) {
      // Counter-transform the content so only the diagonal edge moves.
      view.style.transform = `translateX(${x}px) skewX(${wipeSkew}rad)`;
      (view.firstElementChild as HTMLElement).style.transform =
        `skewX(${-wipeSkew}rad) translateX(${-x}px)`;
    }
    function draw() {
      cancelAnimationFrame(scheduled);
      scheduled = 0;
      lastScroll = scrollY;
      const p = sceneProgress((wheel.position - start) / range),
        h = clamp(p / teardownEnd);
      const quiet = prefersQuiet();
      const pose = quiet ? h : teardownPose(h);
      const k = ease(teardownEnd, 0.758, p),
        e = quiet ? ease(experimentStart, experimentEnd, p) : experimentReveal(p);
      const center = ease(0, 0.31, h),
        copy = 1 - ease(0.006, 0.265, h);
      host.dataset.progress = p.toFixed(5);
      const mobile = viewportW < 760,
        wide = viewportW / viewportH > 2.15;
      const x = mobile
        ? 0
        : viewportW * ((wide ? 0.209 : 0.207) * (1 - center) + 0.19 * k);
      const y =
        (mobile
          ? viewportH * (0.12 * (1 - center) - 0.008 * center)
          : viewportH * (0.002 - 0.012 * center)) +
        viewportH * (mobile ? 0.048 : -0.024) * k;
      const initial = mobile
        ? Math.min(viewportW * 1.025, viewportH * 0.64)
        : Math.min(viewportW * 0.613, viewportH * 0.823);
      const full = mobile
        ? Math.min(viewportW * 1.12, viewportH * 1.02)
        : Math.min(viewportW * 0.96, viewportH * 1.035);
      const inspectionSize = mobile
        ? Math.min(viewportW * 0.975, viewportH * 0.63)
        : Math.min(viewportW * 0.55, viewportH * 0.91);
      // The camera moves past the casing. Feather only the departing edges of
      // this shot so the bounds of its transparent photographic plate disappear.
      const aperture = quiet
        ? 0
        : ease(0.661, 0.736, pose) * (1 - ease(0.842, 0.939, pose));
      const size =
        initial +
        (full - initial) * center +
        (inspectionSize - full) * k +
        full * 0.095 * aperture;
      if (lastAperture !== aperture) {
        art.toggleAttribute("data-closeup", aperture > 0.002);
        art.style.setProperty("--edge-feather", aperture * 18 + "%");
        lastAperture = aperture;
      }
      const probeOpacity = String(ease(0.736, 0.765, p));
      if (art.style.getPropertyValue("--probe-reveal") !== probeOpacity) {
        art.style.setProperty("--probe-reveal", probeOpacity);
      }
      // Keep the photographic layers at a stable CSS size during a gesture.
      // The shadow and annotations still follow the original layout width.
      const plateWidth = full * 1.095;
      const plateResized = plateWidth !== lastPlateWidth;
      if (plateResized) {
        art.style.width = plateWidth + "px";
        art.style.setProperty("--inspection-scale", String(inspectionSize / plateWidth));
        plate.style.setProperty("--plate-width", plateWidth + "px");
        lastPlateWidth = plateWidth;
      }
      lcd.set(plateWidth, k === 0 && !document.hidden && !quiet);
      if (size !== lastSize || plateResized) {
        art.style.setProperty("--plate-scale", String(size / plateWidth));
        lastSize = size;
      }
      if (x !== lastX || y !== lastY) {
        art.style.transform =
          "translate3d(calc(-50% + " + x + "px),calc(-50% + " + y + "px),0)";
        lastX = x;
        lastY = y;
      }
      if (copy !== lastCopy) {
        intro.style.opacity = String(copy);
        const hideCopy = copy < 0.15;
        if (intro.inert !== hideCopy || !intro.hasAttribute("aria-hidden")) {
          intro.inert = hideCopy;
          intro.setAttribute("aria-hidden", String(hideCopy));
        }
        lastCopy = copy;
      }
      const introOffset = (quiet ? 0 : -42 * (1 - copy)) + "px 0";
      if (intro.style.translate !== introOffset) intro.style.translate = introOffset;
      if (k !== lastK) {
        knowledge.style.setProperty("--reveal", String(k));
        slideReveal(knowledgeWipe, (k * 1.18 - 1.36) * viewportW);
        lastK = k;
      }
      if (e !== lastE) {
        lab.style.setProperty("--reveal", String(e));
        experimentWipe.style.setProperty("--wipe-x", (1 - e * 1.18) * viewportW + "px");
        lastE = e;
      }
      const knowledgeOpacity = quiet ? 1 : 1 - ease(knowledgeCut - 0.19, knowledgeCut, e);
      const labOpacity = quiet ? 1 : ease(Math.max(0, labClear - 0.14), Math.min(1, labClear + 0.08), e);
      if (knowledgeCaption.style.opacity !== String(knowledgeOpacity))
        knowledgeCaption.style.opacity = String(knowledgeOpacity);
      if (labCaption.style.opacity !== String(labOpacity)) {
        labCaption.style.opacity = String(labOpacity);
        labCaption.style.setProperty("--caption-reveal", String(labOpacity));
      }
      const wipe = k > 0 && k < 1 ? k : e > 0 && e < 1 ? e : 0;
      const curtainOpacity = quiet ? 0 : Math.sin(wipe * Math.PI) * (k < 1 ? 0.1 : 0.12);
      if (curtainOpacity !== lastCurtain) {
        curtain.style.setProperty("--curtain-alpha", String(curtainOpacity));
        lastCurtain = curtainOpacity;
      }
      const scene = e >= 0.5 ? 2 : k >= 0.5 ? 1 : 0;
      const ask = k >= 0.98;
      if (scene !== lastScene) {
        lastScene = scene;
        setSection(scene);
      }
      // Hold the reference plate through entry. Small reverse movements can
      // expose the same image without restarting its sampling demonstration.
      if (e === 1 && !tracePlaying || e === 0 && tracePlaying) {
        tracePlaying = e === 1;
        setPlayTrace(tracePlaying);
      }
      if (ask !== lastAsk) {
        lastAsk = ask;
        setShowAsk(ask);
      }
      if (!container.hasAttribute("data-glass-ready")) {
        clearTimeout(glassTimer);
        // The first backdrop-filter pass can compile GPU shaders. Give it a
        // stationary scene and keep the existing glass material for revisits.
        if (ask && !document.hidden) {
          glassTimer = window.setTimeout(() => { container.dataset.glassReady = "true"; }, 420);
        }
      }
      const fallback = p >= 0.71 ? 214 : h < 0.51 ? 0 : 121;
      if (lastPoster !== fallback) {
        lastPoster = fallback;
        poster.dataset.pose = String(fallback);
      }
      const frame = quiet ? fallback : sequenceFrame(p, pose);
      const goal = sceneProgress((wheel.targetPosition - start) / range);
      const goalFrame = quiet || goal === p ? frame : sequenceFrame(goal, teardownPose(clamp(goal / teardownEnd)));
      const frameTarget = String(frame);
      if (host.dataset.targetFrame !== frameTarget) host.dataset.targetFrame = frameTarget;
      sequence.set(frame, e < 1 && !document.hidden, quiet, goalFrame,
        aperture > 0.002 ? aperture * 0.18 : 0, size);
      if (!host.dataset.ready) host.dataset.ready = "true";
    }
    function schedule() {
      if (!scheduled) {
        scheduled = requestAnimationFrame(() => {
          scheduled = 0;
          // The wheel step paints with this refresh's new position.
          if (!wheel.requestRepaint()) draw();
        });
      }
    }
    function scrollChanged() {
      if (scrollY !== lastScroll) schedule();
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
      wipeSkew = Math.atan((0.18 * viewportW) / viewportH);
      experimentWipe.style.setProperty("--wipe-skew", wipeSkew + "rad");
      const text = document.createRange();
      let knowledgeWidth = 0;
      for (const line of knowledgeCaption.children) {
        text.selectNodeContents(line);
        knowledgeWidth = Math.max(knowledgeWidth, text.getBoundingClientRect().width);
      }
      const slope = Math.tan(wipeSkew);
      knowledgeCut = clamp((viewportW + slope * knowledgeCaption.offsetTop -
        knowledgeCaption.offsetLeft - knowledgeWidth) / (1.18 * viewportW));
      labClear = clamp((viewportW + slope * (labCaption.offsetTop + labCaption.offsetHeight * 0.42) -
        labCaption.offsetLeft) / (1.18 * viewportW));
      lastK = lastE = -1;
      const box = container.getBoundingClientRect();
      start = scrollY + box.top - head;
      const stageHeight = host.getBoundingClientRect().height;
      const originalHeight = stageHeight + (box.height - stageHeight) / (1 + extraScroll);
      range = Math.max(1, Math.round(originalHeight) - host.offsetHeight);
      wheel.measure();
      const fullRange = container.offsetHeight - host.offsetHeight;
      host.dataset.teardownScrollEnd = String(teardownScrollEnd * teardownStretch * range / Math.max(1, fullRange));
      draw();
    }
    const wheel = wheelScroll(container, prefersQuiet, draw);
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
        location.pathname === "/" &&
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
    resize.observe(document.body);
    document.addEventListener("click", homeClick, true);
    window.addEventListener("scroll", scrollChanged, { passive: true });
    window.addEventListener("resize", measure);
    window.addEventListener("pageshow", measure);
    document.addEventListener("visibilitychange", draw);
    motion.addEventListener("change", schedule);
    // Do the first raster during the initial paint. Rescheduling it from
    // draw() can land the cold GPU work on the visitor's next wheel notch.
    const primeQuestion = !document.hidden && !prefersQuiet();
    if (primeQuestion) container.dataset.questionPrepaint = "true";
    const questionTimer = primeQuestion ? window.setTimeout(() => {
      delete container.dataset.questionPrepaint;
    }, 180) : 0;
    measure();
    return () => {
      wheel.dispose();
      sequence.dispose();
      lcd.dispose();
      probes.dispose();
      resize.disconnect();
      clearTimeout(glassTimer);
      clearTimeout(questionTimer);
      delete container.dataset.questionPrepaint;
      cancelAnimationFrame(observed);
      cancelAnimationFrame(scheduled);
      document.removeEventListener("click", homeClick, true);
      window.removeEventListener("scroll", scrollChanged);
      window.removeEventListener("resize", measure);
      window.removeEventListener("pageshow", measure);
      document.removeEventListener("visibilitychange", draw);
      motion.removeEventListener("change", schedule);
      if (addedCurrent && location.pathname !== "/") home?.removeAttribute("aria-current");
    };
  }, []);
  return (
    <main className="v41" data-homepage="copper" ref={root}
      style={{ "--extra-scene-scroll": extraScroll } as CSSProperties}>
      <div className="v41-stage" ref={stage}>
        <div className="v41-opening" aria-hidden={section !== 0}>
          <div
            className="v41-art"
            role="img"
            aria-label="MNT Reform Next，随滚动逐层展示屏幕、机械键盘、主板、电池与铝制散热底壳"
          >
            <div className="v41-art-shadow" aria-hidden="true" />
            <div className="v41-plate">
              <div className="v41-poster" data-pose="0">
                {[0, 121, 214].map((i) => (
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
            <svg
              className="copper-probes"
              aria-hidden="true"
              viewBox="0 0 1000 911.25"
            >
              {["U1 · 处理器模块", "J4 · M.2 接口"].map((label) => (
                <g key={label}>
                  <path />
                  <circle r="3.4" />
                  <text>{label}</text>
                </g>
              ))}
            </svg>
            <div className="copper-caption" aria-hidden="true">
              <span>PCIe 差分传输</span>
              <code>TX+ / TX−</code>
            </div>
          </div>
          <div className="v41-intro">
            <h1>
              <span>让学习，</span>
              <span>从实验开始。</span>
            </h1>
            <p>用 AI 理解知识，用实验验证想法。</p>
            <div className="v41-actions">
              <Link className="v41-primary" href="/knowledge">
                开始学习
              </Link>
              <Link className="v41-secondary" href="/experiments">
                探索实验
              </Link>
            </div>
          </div>
        </div>
        <div className="v41-wipe v41-knowledge-wipe">
          <div className="v41-wipe-content">
            <section className="v41-scene v41-knowledge" aria-hidden={section !== 1} inert={section !== 1}>
              <div className="v41-caption">
                <h2>从知识出发。</h2>
                <p>构建你的计算机知识体系。</p>
                <Link className="v41-entry" href="/knowledge">
                  进入知识中心 <span aria-hidden>↗</span>
                </Link>
              </div>
              <span
                className="copper-description"
                role="img"
                aria-label="主板铜层的空间剖面。发送端的两条 PCIe 差分线从处理器模块 U1 出发，经镀铜过孔进入内层，再到达 M.2 接口 J4。滚动可往返观察。"
              />
            </section>
          </div>
        </div>
        <div className="v41-wipe v41-experiment-wipe">
          <div className="v41-wipe-content">
            <section className="v41-scene v41-experiment" aria-hidden={section !== 2} inert={section !== 2}>
              <TracePrint active={playTrace} near={section > 0} />
              <div className="v41-caption">
                <h2>
                  让想法
                  <br />
                  成为实验。
                </h2>
                <p>在探索与验证中理解计算机。</p>
                <Link className="v41-entry" href="/experiments">
                  进入实验中心 <span aria-hidden>↗</span>
                </Link>
              </div>
            </section>
          </div>
        </div>
        <div className="v41-curtain" aria-hidden />
      </div>
      <QuickQuestion visible={showAsk} />
    </main>
  );
}
