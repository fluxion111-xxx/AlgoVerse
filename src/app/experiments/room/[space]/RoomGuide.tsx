"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { advanceGuide, beginnerProbe, guideSteps, startGuide, type GuideContext, type GuideLanguage, type GuideProgress, type GuideRect, type GuideSample, type GuideStep, type GuideTarget, type GuidedRoom } from "@/lib/experiments/onboarding";
import { guideCopy } from "./guideCopy";
import "./room-guide.css";

function markDatabase(step: GuideStep | undefined, sample: GuideSample, scope: Element | null) {
  if (sample.room !== "database" || !scope) return [];
  const find = (key: string) => scope.querySelector<HTMLElement>(`.db-workbench [data-guide-control="${key}"]`);
  let keys: string[] = [];
  if (step && sample.ready) {
    if (!sample.sample) keys = ["database-picker"];
    else if (step === "browse") keys = ["orders"];
    else if (step === "query") keys = [sample.view === "query" ? "run-query" : "tab-query"];
    else if (step === "baseline" || step === "compare") keys = [sample.view === "query" ? "explain-query" : "tab-query"];
    else if (step === "index") keys = sample.view === "indexes" ? ["index-form", "new-index"] : ["tab-indexes"];
  }
  const targets = keys.flatMap((key) => {
    const element = find(key);
    return element?.getClientRects().length ? [element] : [];
  });
  scope.querySelectorAll("[data-guide-mark]").forEach((element) => {
    if (!targets.includes(element as HTMLElement)) element.removeAttribute("data-guide-mark");
  });
  for (const element of targets) if (!element.hasAttribute("data-guide-mark")) element.setAttribute("data-guide-mark", "");
  return targets.map((element) => element.getBoundingClientRect());
}

function placement(anchors: GuideRect[], width: number, height: number) {
  const pad = 12;
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const targets = anchors.filter((box) => box.top + box.height > 0 && box.top < viewport.height && box.left + box.width > 0 && box.left < viewport.width);
  // A highlighted canvas may fill the viewport. Use the concrete control/port first.
  const compact = targets.filter((box) => box.width < viewport.width * .52 && box.height < viewport.height * .55);
  const target = compact[0] ?? targets[0];
  const maxX = Math.max(pad, viewport.width - width - pad);
  const maxY = Math.max(pad, viewport.height - height - pad);
  const clamp = (value: number, upper: number) => Math.min(upper, Math.max(pad, value));
  const candidates = [[maxX, maxY], [pad, maxY]];
  if (target) {
    candidates.push(
      [target.left + target.width + pad, target.top],
      [target.left - width - pad, target.top],
      [target.left, target.top + target.height + pad],
      [target.left, target.top - height - pad],
    );
  }
  candidates.push([maxX, 126], [pad, 126]);
  const tutor = document.querySelector<HTMLElement>("[data-workbench-active] #room-tutor")?.getBoundingClientRect();
  const controls = targets.filter((box) => box.width < viewport.width * .8 || box.height < viewport.height * .6);
  const toolbar = Array.from(document.querySelectorAll<HTMLElement>(".av-header, [data-workbench-active] .room-tools, [data-workbench-active] .PGliteRepl-toolbar, [data-workbench-active] .db-tabs"))
    .map((element) => element.getBoundingClientRect()).filter((box) => box.width && box.height);
  const databaseControls = Array.from(document.querySelectorAll("[data-workbench-active] :is(.db-table-view, .db-plan-toolbar, .db-plan-comparison, [data-guide-avoid])"))
    .map((element) => element.getBoundingClientRect()).filter((box) => box.width && box.height);
  const avoid = [...(controls.length ? controls : targets), ...toolbar, ...databaseControls, ...(tutor?.width && tutor.height ? [tutor] : [])];
  const overlap = (x: number, y: number, box: GuideRect) => Math.max(0, Math.min(x + width, box.left + box.width + 5) - Math.max(x, box.left - 5)) *
    Math.max(0, Math.min(y + height, box.top + box.height + 5) - Math.max(y, box.top - 5));
  let best = { x: maxX, y: maxY, score: Infinity };
  for (const [left, top] of candidates) {
    const x = clamp(left, maxX);
    const y = clamp(top, maxY);
    const score = avoid.reduce((sum, box) => sum + overlap(x, y, box), 0);
    if (score < best.score) best = { x, y, score };
  }
  return best;
}

export function RoomGuide({ active, visible, frame, room, language, read, clear, close, complete, help, load, register }: {
  active: boolean;
  visible: boolean;
  frame: RefObject<HTMLIFrameElement | null>;
  room: GuidedRoom;
  language: GuideLanguage;
  read: (target: GuideTarget) => Promise<GuideSample | undefined>;
  clear: () => void;
  close: (skip: boolean) => void;
  complete: () => void;
  help: (question: string, context: GuideContext) => void;
  load: (kind: "query" | "plan") => void;
  register?: (read: (() => GuideTarget | undefined) | undefined) => void;
}) {
  const copies = guideCopy[language];
  const steps = guideSteps[room] as readonly GuideStep[];
  const current = useRef<GuideProgress | undefined>(undefined);
  const popup = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState<GuideProgress>();
  const [preview, previewStep] = useState<number>();
  const previewRef = useRef<number | undefined>(undefined);
  const [sample, setSample] = useState<GuideSample>();
  const [unavailable, setUnavailable] = useState(false);
  const [settledStep, setSettledStep] = useState<GuideStep>();
  const [copied, setCopied] = useState(false);
  const anchors = useRef<GuideRect[]>([]);
  const [position, setPosition] = useState({ x: -1, y: -1 });
  const verified = progress?.position ?? 0;
  const shown = preview ?? verified;
  const step = steps[shown];
  const done = verified >= steps.length;
  const summary = shown >= steps.length;

  function move(index: number | undefined) {
    previewRef.current = index;
    previewStep(index);
    setCopied(false);
  }
  useEffect(() => {
    register?.(() => {
      const live = current.current;
      const step = live && steps[live.position];
      if (!active || !visible || !live || !step) return;
      return { step, input: live.input, output: live.output, node: live.node };
    });
    return () => register?.(undefined);
  }, [register, steps, active, visible]);

  useEffect(() => {
    if (!active || !visible) return;
    const scope = document.querySelector("[data-workbench-active]");
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    let previousTarget: string | undefined;
    async function tick() {
      if (!document.hidden) {
        const previous = current.current;
        const liveStep = steps[previous?.position ?? 0];
        const displayed = steps[previewRef.current ?? previous?.position ?? 0];
        try {
          const nextSample = await read({ step: liveStep ?? "clear", highlight: displayed ?? "clear", input: previous?.input, output: previous?.output, node: previous?.node });
          if (disposed) return;
          failures = nextSample?.ready ? 0 : failures + 1;
          setUnavailable(failures >= 18);
          if (nextSample) {
            setSample((last) => JSON.stringify(last) === JSON.stringify(nextSample) ? last : nextSample);
            if (nextSample.room === "database") anchors.current = markDatabase(displayed, nextSample, scope);
            else {
              const pane = frame.current?.getBoundingClientRect();
              const rects = ("anchors" in nextSample && Array.isArray(nextSample.anchors)) ? nextSample.anchors : [];
              anchors.current = pane ? rects.map((box) => ({ ...box, left: pane.left + box.left, top: pane.top + box.top })) : [];
            }
            // An embedded canvas can be ready before its new hit regions reach the compositor.
            const target = nextSample.ready && displayed ? JSON.stringify([displayed,
              ...anchors.current.map(box => [box.left, box.top, box.width, box.height].map(Math.round))]) : undefined;
            setSettledStep(target && target === previousTarget ? displayed : undefined);
            previousTarget = target;
            if (nextSample.ready && (liveStep || !previous)) {
              const next = previous ? advanceGuide(previous, nextSample) : startGuide(nextSample);
              if (next !== previous) {
                current.current = next; setProgress(next);
                if (previewRef.current === next.position) move(undefined);
                if (next.position >= steps.length) complete();
              }
            }
          }
        } catch {
          if (!disposed && ++failures >= 18) setUnavailable(true);
        }
        const element = popup.current;
        if (element && !disposed) {
          const result = placement(anchors.current, element.offsetWidth, element.offsetHeight);
          setPosition((current) => current.x === result.x && current.y === result.y ? current : { x: result.x, y: result.y });
        }
      }
      if (!disposed) timer = setTimeout(tick, 240);
    }
    void tick();
    return () => {
      disposed = true;
      clearTimeout(timer);
      clear();
      scope?.querySelectorAll("[data-guide-mark]").forEach((element) => element.removeAttribute("data-guide-mark"));
    };
  }, [active, visible, clear, complete, frame, read, steps]);

  useLayoutEffect(() => {
    const element = popup.current;
    if (!active || !visible || !element) return;
    // Put the interactive guide above the simulator's separately composited frame.
    element.showPopover?.();
    const align = () => {
      const next = placement(anchors.current, element.offsetWidth, element.offsetHeight);
      setPosition((position) => position.x === next.x && position.y === next.y ? position : { x: next.x, y: next.y });
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(element);
    window.addEventListener("resize", align);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", align);
      if (element.isConnected) element.hidePopover?.();
    };
  }, [active, visible]);

  useLayoutEffect(() => {
    const surface = frame.current, guide = popup.current;
    if (room !== "circuits" || !active || !visible || !surface || !guide) return;
    // Keep the native canvas from handling a tap intended for the floating guide.
    const sync = () => {
      const pane = surface.getBoundingClientRect(), box = guide.getBoundingClientRect();
      const left = Math.max(0, box.left - pane.left), right = Math.min(pane.width, box.right - pane.left);
      const top = Math.max(0, box.top - pane.top), bottom = Math.min(pane.height, box.bottom - pane.top);
      const rect = right > left && bottom > top && getComputedStyle(guide).visibility === "visible"
        ? { left, top, right, bottom } : null;
      surface.contentWindow?.postMessage({ type: "av-guide-cover", rect }, "*");
    };
    const tap = (event: MessageEvent) => {
      if (event.source !== surface.contentWindow || event.data?.type !== "av-guide-tap") return;
      const { x, y } = event.data;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const pane = surface.getBoundingClientRect();
      const button = document.elementFromPoint(pane.left + x, pane.top + y)?.closest("button");
      if (button && guide.contains(button) && !button.disabled) button.click();
    };
    sync();
    surface.addEventListener("load", sync);
    window.addEventListener("message", tap);
    const observer = new ResizeObserver(sync);
    observer.observe(surface);
    observer.observe(guide);
    const changes = new MutationObserver(sync);
    changes.observe(guide, { attributes: true, attributeFilter: ["style"] });
    const toolbar = surface.closest("main")?.querySelector("[data-room-toolbar]");
    if (toolbar) changes.observe(toolbar, { subtree: true, attributes: true, attributeFilter: ["aria-expanded"] });
    window.addEventListener("scroll", sync, true);
    return () => {
      observer.disconnect();
      changes.disconnect();
      window.removeEventListener("scroll", sync, true);
      surface.removeEventListener("load", sync);
      window.removeEventListener("message", tap);
      surface.contentWindow?.postMessage({ type: "av-guide-cover", rect: null }, "*");
    };
  }, [room, frame, active, visible, sample?.ready]);

  if (!active || !visible) return null;
  const detail = copies.steps[step]?.[1].replace("{ip}", sample?.room === "networks" ? sample.suggestedIp ?? "192.168.1.30" : "192.168.1.30");
  const issue = sample?.room === "database" ? !sample.sample ? copies.chooseSample : sample.error || (step === "baseline" && sample.bucketIndex && shown === verified ? copies.alreadyIndexed : undefined)
    : sample?.room === "networks" ? step === "address" && sample.invalidAddress ? copies.wrongAddress : sample.error === "badCommand" ? copies.badCommand : sample.error || (step === "receive" && sample.probe?.received === 0 ? copies.noReply : undefined)
    : sample?.error === "differentWire" ? copies.wrongWire : undefined;
  const loadKind = step === "query" ? "query" : step === "baseline" || step === "compare" ? "plan" : undefined;
  const phase = summary ? done ? copies.completed : copies.review : copies.steps[step][0];
  function reset() { current.current = undefined; setProgress(undefined); move(undefined); }
  const ready = Boolean(step && settledStep === step && sample?.ready);
  return createPortal(<section ref={popup} popover="manual" id="beginner-guide" className="room-guide" data-guide-step={summary && done ? "complete" : step ?? "overview"} data-verified-steps={verified} data-guide-ready={ready}
    aria-label={copies.title} style={position.x >= 0 ? { left: position.x, top: position.y, right: "auto", bottom: "auto" } : undefined}
    onKeyDown={(event) => { if (event.key === "Escape") close(false); }}>
    <header className="room-guide-stage">
      <span>{copies.title} · {Math.min(shown + 1, steps.length)} / {steps.length}</span>
      <button type="button" aria-label={copies.close} title={copies.close} onClick={() => close(false)}>×</button>
    </header>
    <div className="room-guide-content" aria-live="polite">
      <span className="room-guide-progress">{verified}/{steps.length} {copies.confirmed}{step && shown >= verified ? ` · ${copies.pending}` : ""}</span>
      <h2>{phase}</h2>
      <p>{summary ? done ? copies.completedHint : copies.reviewHint : detail}</p>
      {!sample?.ready && <p role="status">{unavailable ? copies.unavailable : copies.waiting}</p>}
      {sample?.ready && step && issue && <p role="status" className="room-guide-issue">{issue}</p>}
      {step === "baseline" && progress?.queryRows !== undefined && <p>{copies.queryRows(progress.queryRows)}</p>}
      {summary && done && room === "circuits" && progress?.baselineSignal !== undefined && progress.toggledSignal !== undefined && <p>{copies.signal(progress.baselineSignal, progress.toggledSignal)}</p>}
      {summary && done && progress?.probe && <p>{copies.probe(progress.probe.sent, progress.probe.received, progress.probe.averageRttMs)}</p>}
      {summary && done && progress?.baselinePlan && progress.finalPlan && <div className="room-guide-evidence" aria-label={copies.measured}>
        <span>{copies.before} <code>{progress.baselinePlan.nodes.join(" → ")}</code> · {progress.baselinePlan.milliseconds} ms</span>
        <span>{copies.after} <code>{progress.finalPlan.nodes.join(" → ")}</code> · {progress.finalPlan.milliseconds} ms</span>
        <small>{copies.timing}</small>
      </div>}
      {(step === "send" || step === "receive") && <p className="room-guide-command"><code>{beginnerProbe}</code>{navigator.clipboard && <button type="button" onClick={() => { void navigator.clipboard.writeText(beginnerProbe).then(() => setCopied(true), () => {}); }}>{copied ? copies.copied : copies.copy}</button>}</p>}
    </div>
    <div className="room-guide-actions">
      <button type="button" disabled={shown === 0} onClick={() => move(shown - 1)}>{copies.previous}</button>
      <button type="button" disabled={summary} onClick={() => move(shown + 1)}>{copies.next}</button>
      {preview !== undefined && <button type="button" onClick={() => move(undefined)}>{copies.resume}</button>}
      {loadKind && sample?.room === "database" && sample.ready && sample.sample && <button type="button" onClick={() => load(loadKind)}>{copies.example}</button>}
      {step && <button type="button" disabled={!ready && !unavailable} onClick={() => help(`${copies.closeHelp} ${phase}. ${detail}`.slice(0, 280), {
        step, canExecute: shown === verified && Boolean(sample?.ready), issue: issue?.slice(0, 200),
      })}>{copies.help}</button>}
    </div>
    <footer className="room-guide-actions">
      <button type="button" onClick={reset}>{copies.restart}</button>
      {!done && <button type="button" onClick={() => close(true)}>{copies.skip}</button>}
    </footer>
  </section>, document.body);
}
