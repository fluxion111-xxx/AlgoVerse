"use client";

import { LocalIcon as Icon } from "@/components/LocalIcon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { courseArt, nearestStop, orbitOrder, wrapIndex, type GalleryCourse } from "./courseGalleryData";
import { createCourseOrbit } from "./courseOrbitRenderer";
import { kindLabels, knowledgeHref, type Catalog } from "./resources";
import { LearningDrawer } from "./LearningDrawer";

type Subject = { id: string; title: string };
type GalleryProps = {
  courses: GalleryCourse[];
  subjects: readonly Subject[];
  initialQuery: string;
  initialSubject: string;
  initialKind: string;
  initialCourse: string;
  initialPage: number;
  initialFocus?: string;
  initialLearningRecords: boolean;
};

const storageKey = "knowledge-orbit-course";
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
const positionState = () => ({ position: 0, target: null as number | null, speed: 0, hold: 0, x: 0, y: 0, px: 0, py: 0 });
const searchable = (value: string) => value.trim().toLocaleLowerCase().normalize("NFKC");
type DragState = { id: number; start: number; last: number; time: number; speed: number; moved: boolean };

export function CourseGallery({ courses, subjects, initialQuery, initialSubject, initialKind, initialCourse, initialPage, initialFocus, initialLearningRecords }: GalleryProps) {
  const router = useRouter();
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const engine = useRef<ReturnType<typeof createCourseOrbit>>(null);
  const drag = useRef<DragState | null>(null);
  const motion = useRef(positionState());
  const pause = useRef(false);
  const leaving = useRef(false);
  const reduced = useRef(false);
  const visible = useRef(true);
  const modalOpen = useRef(false);
  const navTimer = useRef<number | undefined>(undefined);
  const redraw = useRef(false);
  const requestedFocus = useRef<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "fallback">("loading");
  const [active, setActive] = useState(() => initialFocus ?? [...courses].sort(orbitOrder)[0]?.id);
  const activeId = useRef(active);
  const [paused, setPaused] = useState(false);
  const [departing, setDeparting] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [subject, setSubject] = useState(initialSubject);
  const [kind, setKind] = useState(initialKind);
  const [courseFilter, setCourseFilter] = useState(initialCourse);
  const [page, setPage] = useState(initialPage);
  const [results, setResults] = useState<{ key: string; data?: Catalog; failed?: boolean }>();

  const trimmed = query.trim();
  const hasSearch = Boolean(trimmed || kind || courseFilter);
  const requestKey = hasSearch ? new URLSearchParams({ q: trimmed, subject, kind, course: courseFilter, page: String(page), size: "10" }).toString() : "";
  const currentResults = results?.key === requestKey ? results : undefined;
  const catalog = currentResults?.data;
  const ordered = useMemo(() => [...courses].sort(orbitOrder), [courses]);
  const filtered = useMemo(() => {
    const needle = searchable(trimmed);
    const related = new Set(catalog?.courses.map(course => course.id));
    return ordered.filter(course => (!subject || course.subject === subject) && (!courseFilter || course.id === courseFilter) &&
      (!needle || related.has(course.id) || searchable(
        `${course.title} ${courseArt(course.id).label} ${course.description} ${course.id}`,
      ).includes(needle)));
  }, [catalog, courseFilter, ordered, subject, trimmed]);
  const listKey = filtered.map(course => course.id).join(",");
  const filteredRef = useRef(filtered);
  const previousListKey = useRef<string | null>(null);
  const focused = filtered.find(course => course.id === active) ?? filtered[0];
  const focusedPosition = filtered.findIndex(course => course.id === focused?.id);
  const currentSubject = subjects.find(item => item.id === subject);

  useEffect(() => {
    if (!requestKey) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/resources?${requestKey}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Resource search unavailable");
        const data: Catalog = await response.json();
        if (!controller.signal.aborted) setResults({ key: requestKey, data });
      } catch {
        if (!controller.signal.aborted) setResults({ key: requestKey, failed: true });
      }
    }, 180);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [requestKey]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let orbit: ReturnType<typeof createCourseOrbit>;
    try {
      orbit = createCourseOrbit(element, () => { redraw.current = true; });
    } catch (error) {
      console.warn("Knowledge gallery renderer unavailable", error);
      orbit = null;
    }
    if (!orbit) {
      setStatus("fallback");
      return;
    }
    engine.current = orbit;
    orbit.resize();
    orbit.preload(ordered);
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const applyPreference = () => {
      reduced.current = preference.matches;
      if (preference.matches) { pause.current = true; setPaused(true); }
      redraw.current = true;
    };
    applyPreference();
    preference.addEventListener("change", applyPreference);
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      visible.current = false;
      setStatus("fallback");
    };
    element.addEventListener("webglcontextlost", handleContextLost);
    const observer = new ResizeObserver(() => { orbit.resize(); redraw.current = true; });
    observer.observe(element);
    let raf = 0;
    let previous = 0;
    let painted = 0;
    let running = true;
    let resolution = 1;
    let sampleTime = 0;
    let sampleFrames = 0;
    setStatus("ready");
    function frame(now: number) {
      if (!running) return;
      raf = window.requestAnimationFrame(frame);
      if (!orbit || !visible.current || document.hidden || now - painted < (orbit.lowPower ? 24 : 5)) return;
      const dt = previous ? Math.min((now - previous) / 1000, .05) : .016;
      previous = now;
      const list = filteredRef.current;
      const state = motion.current;
      const moving = !reduced.current && !pause.current && !modalOpen.current && !leaving.current;
      const old = state.position;
      if (state.target !== null && !drag.current) {
        const delta = state.target - state.position;
        if (Math.abs(delta) < .003 || reduced.current) { state.position = state.target; state.target = null; }
        else state.position += delta * (1 - Math.exp(-dt * 15));
      } else if (moving && !drag.current && now > state.hold && list.length > 1) {
        state.position += dt * .22;
      }
      const speed = (state.position - old) / dt;
      state.speed += (speed - state.speed) * .16;
      if (!reduced.current) {
        state.px += (state.x - state.px) * .12;
        state.py += (state.y - state.py) * .12;
      }
      const selected = list[wrapIndex(Math.round(state.position), list.length)]?.id;
      if (selected !== activeId.current) { activeId.current = selected; setActive(selected); }
      const movingPointer = Math.abs(state.x - state.px) + Math.abs(state.y - state.py) > .005;
      if (redraw.current || (moving && list.length > 0) || old !== state.position || movingPointer || drag.current) {
        orbit.draw(list, state.position, reduced.current ? 0 : now / 1000, state.px, state.py, state.speed);
        redraw.current = false;
        if (moving && !orbit.lowPower && resolution > .72) {
          sampleTime += dt;
          sampleFrames++;
          if (sampleTime > 1.35) {
            if ((sampleTime / sampleFrames) > .021) {
              resolution = Math.max(.72, resolution * .86);
              orbit.resize(resolution);
              redraw.current = true;
            }
            sampleTime = 0;
            sampleFrames = 0;
          }
        }
      }
      painted = now;
    }
    redraw.current = true;
    raf = window.requestAnimationFrame(frame);
    return () => {
      running = false;
      window.cancelAnimationFrame(raf);
      window.clearTimeout(navTimer.current);
      observer.disconnect();
      preference.removeEventListener("change", applyPreference);
      element.removeEventListener("webglcontextlost", handleContextLost);
      orbit.dispose();
      engine.current = null;
    };
  }, [ordered]);

  useEffect(() => {
    filteredRef.current = filtered;
    if (previousListKey.current === listKey) return;
    const first = previousListKey.current === null;
    previousListKey.current = listKey;
    let restore = activeId.current;
    if (first) {
      try { restore = initialFocus ?? sessionStorage.getItem(storageKey) ?? restore; } catch { /* Storage is optional. */ }
      requestedFocus.current = restore ?? null;
    }
    if (requestedFocus.current && filtered.some(item => item.id === requestedFocus.current)) restore = requestedFocus.current;
    const index = Math.max(0, filtered.findIndex(course => course.id === restore));
    Object.assign(motion.current, { position: index, target: null, speed: 0, hold: performance.now() + (first && index > 0 ? 10000 : 2600) });
    if (filtered[index]?.id === requestedFocus.current) requestedFocus.current = null;
    activeId.current = filtered[index]?.id;
    setActive(activeId.current);
    redraw.current = true;
  }, [filtered, listKey, initialFocus]);

  useEffect(() => {
    if (!initialLearningRecords && (initialQuery || initialSubject || initialKind || initialCourse)) {
      dialog.current?.showModal();
      modalOpen.current = true;
      setOpen(true);
    }
  }, [initialQuery, initialSubject, initialKind, initialCourse, initialLearningRecords]);

  // A new learner's suggested course stays put while the gallery keeps moving.
  const getSelectedCourse = useCallback(() => {
    const list = filteredRef.current;
    return list.find(course => course.id === activeId.current) ?? list[0];
  }, []);

  function snap(index: number, projected = motion.current.position) {
    const count = filteredRef.current.length;
    if (!count) return;
    const state = motion.current;
    const wrapped = wrapIndex(index, count);
    state.target = nearestStop(wrapped, projected, count);
    state.hold = performance.now() + 7200;
    const targetCourse = filteredRef.current[wrapped];
    if (targetCourse && targetCourse.id !== activeId.current) {
      activeId.current = targetCourse.id;
      setActive(targetCourse.id);
    }
    if (reduced.current || status !== "ready") {
      state.position = state.target;
    }
    redraw.current = true;
  }

  function step(direction: number) {
    const state = motion.current;
    snap(Math.round(state.target ?? state.position) + direction);
  }

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let wheel = 0;
    let last = 0;
    const handleWheel = (event: WheelEvent) => {
      if (filteredRef.current.length < 2 || event.ctrlKey || !engine.current || modalOpen.current) return;
      event.preventDefault();
      const now = performance.now();
      if (now - last > 145) wheel = 0;
      last = now;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      wheel += delta * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
      if (Math.abs(wheel) < 38) return;
      const count = filteredRef.current.length;
      const state = motion.current;
      const direction = Math.sign(wheel);
      wheel = 0;
      state.target = nearestStop(wrapIndex(Math.round(state.target ?? state.position) + direction, count), state.position, count);
      state.hold = now + 6500;
      redraw.current = true;
    };
    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
  }, []);

  function openIndex(focusSearch = false) {
    if (!dialog.current?.open) dialog.current?.showModal();
    modalOpen.current = true;
    setOpen(true);
    if (focusSearch) search.current?.focus();
    snap(Math.round(motion.current.position));
  }

  function closeIndex() {
    modalOpen.current = false;
    setOpen(false);
    motion.current.hold = performance.now() + 4200;
  }

  const prefetchedCourses = useRef(new Set<string>());
  function warmCourse(href?: string) {
    if (!href || prefetchedCourses.current.has(href)) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    prefetchedCourses.current.add(href);
    router.prefetch(href);
  }

  function navigate(course: GalleryCourse) {
    if (leaving.current) return;
    try { sessionStorage.setItem(storageKey, course.id); } catch { /* Storage is optional. */ }
    leaving.current = true;
    dialog.current?.close();
    if (!reduced.current && status === "ready") setDeparting(true);
    window.clearTimeout(navTimer.current);
    navTimer.current = window.setTimeout(() => {
      leaving.current = false;
      setDeparting(false);
    }, 3500);
    router.push(course.href);
  }

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top, width: bounds.width, height: bounds.height };
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (!engine.current || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    motion.current.target = null;
    motion.current.hold = performance.now() + 6500;
    drag.current = { id: event.pointerId, start: event.clientX, last: event.clientX, time: performance.now(), speed: 0, moved: false };
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const { x, y, width, height } = point(event);
    const state = motion.current;
    state.x = x / width * 2 - 1;
    state.y = 1 - y / height * 2;
    const pointer = drag.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    if (!pointer.moved && Math.abs(event.clientX - pointer.start) < 5) return;
    const now = performance.now();
    const delta = (pointer.last - event.clientX) / (width < 700 ? 88 : 133);
    pointer.speed = clamp(delta * 1000 / Math.max(12, now - pointer.time), 14);
    pointer.last = event.clientX;
    pointer.time = now;
    pointer.moved = true;
    state.position += delta;
    state.speed = pointer.speed;
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>, cancelled = false) {
    const pointer = drag.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    drag.current = null;
    const state = motion.current;
    if (cancelled || pointer.moved) {
      const glide = !cancelled && performance.now() - pointer.time < 100 ? pointer.speed * .15 : 0;
      snap(Math.round(state.position + glide), state.position + glide);
      return;
    }
    const { x, y } = point(event);
    const index = engine.current?.hit(x, y);
    if (index === undefined) { snap(Math.round(state.position)); return; }
    const course = filteredRef.current[index];
    if (course && wrapIndex(Math.round(state.position), filteredRef.current.length) === index) navigate(course);
    else snap(index);
  }

  function handleKey(event: KeyboardEvent<HTMLElement>) {
    if (event.target !== event.currentTarget) return;
    if (["ArrowLeft", "ArrowRight", "Home", "End", "Enter"].includes(event.key)) event.preventDefault();
    if (event.key === "ArrowLeft") step(-1);
    if (event.key === "ArrowRight") step(1);
    if (event.key === "Home") snap(0);
    if (event.key === "End") snap(filtered.length - 1);
    if (event.key === "Enter" && focused) navigate(focused);
  }

  function togglePause() {
    pause.current = !pause.current;
    setPaused(pause.current);
    if (pause.current) snap(Math.round(motion.current.position));
    else { motion.current.hold = 0; redraw.current = true; }
  }

  function updateFilters(nextQuery: string, nextSubject: string, nextPage = 1, nextKind = kind, nextCourse = courseFilter) {
    setQuery(nextQuery);
    setSubject(nextSubject);
    setPage(nextPage);
    setKind(nextKind);
    setCourseFilter(nextCourse);
    const params = new URLSearchParams();
    if (initialFocus) params.set("coverProof", initialFocus);
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    if (nextSubject) params.set("subject", nextSubject);
    if (nextKind) params.set("kind", nextKind);
    if (nextCourse) params.set("course", nextCourse);
    if (nextPage > 1) params.set("page", String(nextPage));
    const suffix = params.toString();
    window.history.replaceState(null, "", suffix ? `/knowledge?${suffix}` : "/knowledge");
  }

  return <section ref={scene} id="resource-results" aria-labelledby="orbit-title" className="course-orbit"
    data-renderer={status} data-active-course={focused?.id} data-departing={departing || undefined}
    tabIndex={0} onKeyDown={handleKey}>
    <canvas aria-hidden="true" ref={canvas} className="orbit-canvas" onPointerDown={handlePointerDown} onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp} onPointerCancel={event => handlePointerUp(event, true)}
      onPointerLeave={() => { motion.current.x = 0; motion.current.y = 0; redraw.current = true; }} />
    <div className="orbit-vignette" aria-hidden="true" />
    <div className="orbit-toolbar">
      <button type="button" className="orbit-search-btn" onClick={() => openIndex(true)} aria-label="搜索课程" title="搜索课程" aria-controls="orbit-course-index" aria-expanded={open}>
        <Icon icon="lucide:search" width={17} aria-hidden="true" />
      </button>
      <button type="button" className="orbit-index-btn" onClick={() => openIndex()} aria-controls="orbit-course-index" aria-expanded={open}>
        <Icon icon="lucide:panel-top" width={17} aria-hidden="true" /> <span>课程索引</span>
        <span className="orbit-tool-count">{filtered.length}</span>
      </button>
    </div>
    <header className="orbit-copy">
      <h1 id="orbit-title">知识<span>中心</span></h1>
      <div className="orbit-selection">
        {focused ? <>
          <p className="orbit-selection-id">{String(focusedPosition + 1).padStart(2, "0")}<span />{String(filtered.length).padStart(2, "0")}</p>
          <h2>{focused.title}</h2>
          <p className="orbit-description">{focused.description}</p>
          <Link href={focused.href} prefetch={false} className="orbit-enter"
            onPointerEnter={() => warmCourse(focused.href)} onFocus={() => warmCourse(focused.href)}
            onNavigate={event => { event.preventDefault(); navigate(focused); }}>
            进入课程 <Icon icon="lucide:arrow-up-right" width={17} aria-hidden="true" />
          </Link>
        </> : <div className="orbit-empty"><h2>没有匹配的课程</h2><button type="button" onClick={() => updateFilters("", "", 1, "", "")}>清除筛选</button></div>}
      </div>
    </header>
    {status === "fallback" && <div className="orbit-fallback" aria-label="课程备用索引">
      <p>3D 暂不可用</p>
      <ul>{filtered.map(course => <li key={course.id}><Link href={course.href} prefetch={false}
        onClick={() => { try { sessionStorage.setItem(storageKey, course.id); } catch { /* Storage is optional. */ } }}>
        {course.title}<Icon icon="lucide:arrow-up-right" width={15} aria-hidden="true" />
      </Link></li>)}</ul>
    </div>}
    <footer className="orbit-footer">
      {status === "ready" && <div className="orbit-transport" aria-label="卡牌旋转控制">
        <button type="button" aria-label="上一门课程" disabled={filtered.length < 2} onClick={() => step(-1)}><Icon icon="lucide:arrow-left" width={17} /></button>
        <button type="button" className="orbit-play-control" aria-label={paused ? "继续旋转" : "暂停旋转"} aria-pressed={paused} onClick={togglePause}>
          <Icon icon={paused ? "lucide:play" : "lucide:pause"} width={15} />
        </button>
        <button type="button" aria-label="下一门课程" disabled={filtered.length < 2} onClick={() => step(1)}><Icon icon="lucide:arrow-right" width={17} /></button>
        <span>拖动 / 方向键</span>
      </div>}
    </footer>
    <dialog ref={dialog} id="orbit-course-index" className="orbit-index" aria-labelledby="orbit-index-title" onClose={closeIndex}>
      <div className="orbit-index-head">
        <h2 id="orbit-index-title">课程索引</h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="关闭索引"><Icon icon="lucide:x" width={22} /></button>
      </div>
      <div className="orbit-index-filters">
        <label><Icon icon="lucide:search" width={17} aria-hidden="true" /><input ref={search} type="search" aria-label="搜索课程、教材或章节"
          placeholder="搜索课程、教材或章节" maxLength={160} value={query} onChange={event => updateFilters(event.target.value, subject)} /></label>
        <select aria-label="学科筛选" value={subject} onChange={event => updateFilters(query, event.target.value)}>
          <option value="">全部学科</option>
          {subjects.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </div>
      <div className="orbit-index-scroll">
        <p className="orbit-index-status" role="status">
          {filtered.length} 门课程{currentSubject && ` · ${currentSubject.title}`}
          {hasSearch && !currentResults && " · 正在查找资料"}
          {currentResults?.failed && " · 教材搜索暂不可用"}
        </p>
        <ul className="orbit-index-courses">
          {filtered.map(course => <li key={course.id}>
            <button type="button" aria-label={`聚焦${course.title}`} aria-current={course.id === focused?.id ? "true" : undefined}
              onClick={() => {
                snap(filtered.findIndex(item => item.id === course.id));
                dialog.current?.close();
                scene.current?.focus({ preventScroll: true });
              }}>
              <span>{course.title}</span><small>{course.chapters} 章</small>
            </button>
            <Link href={course.href} prefetch={false} aria-label={`进入${course.title}`}
              onNavigate={event => { event.preventDefault(); navigate(course); }}><Icon icon="lucide:arrow-up-right" width={17} /></Link>
          </li>)}
        </ul>
        {catalog && catalog.resources.length > 0 && <div className="orbit-index-resources">
          <h3>匹配的教材与章节</h3>
          <ul>{catalog.resources.map(resource => <li key={resource.id}>
            <Link prefetch={false} href={knowledgeHref({ q: trimmed, subject, kind, page, course: courseFilter }, resource.id)}>
              {resource.metadata.title}<small>{kindLabels[resource.kind]}</small>
            </Link>
            {resource.matches.length > 0 && <ul>{resource.matches.map(match => <li key={match.path}><Link prefetch={false}
              href={knowledgeHref({ q: trimmed, subject, kind, page, course: courseFilter }, resource.id, match.path)}>{match.title}</Link></li>)}</ul>}
          </li>)}</ul>
          {catalog.total > catalog.size && <nav aria-label="教材搜索分页">
            <button type="button" disabled={page === 1} onClick={() => updateFilters(query, subject, page - 1)}>上一页</button>
            <span>{page} / {Math.ceil(catalog.total / catalog.size)}</span>
            <button type="button" disabled={page >= Math.ceil(catalog.total / catalog.size)} onClick={() => updateFilters(query, subject, page + 1)}>下一页</button>
          </nav>}
        </div>}
        {!filtered.length && !catalog?.resources.length && currentResults && !currentResults.failed && <p>没找到相关课程或资料。</p>}
        {(query || subject || kind || courseFilter) && <button className="orbit-clear" type="button"
          onClick={() => updateFilters("", "", 1, "", "")}>清除筛选</button>}
      </div>
    </dialog>
    <LearningDrawer getSelectedCourse={getSelectedCourse} initialOpen={initialLearningRecords} />
    {status === "loading" && focused?.photo && <div className="orbit-loading-art" aria-hidden="true"
      style={{ backgroundImage: `url("${focused.photo.src}")` }} />}
  </section>;
}
