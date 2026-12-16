// Anchor each leader to the same CAD camera/frame that is currently on screen.
export function probeLabels(svg: SVGSVGElement) {
  const groups = Array.from(svg.querySelectorAll("g"));
  const abort = new AbortController();
  let points: number[][][] | undefined;
  let requested = false,
    shown = -1;
  function draw(frame: number) {
    shown = frame;
    if (!requested && frame >= 165) {
      requested = true;
      void fetch("/explore-v41/probe-contacts.json", { signal: abort.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!abort.signal.aborted && data) {
            points = data;
            draw(shown);
          }
        })
        .catch(() => {});
    }
    const index = Math.floor(frame) - 180;
    const contacts = points?.[index];
    svg.style.visibility = contacts ? "visible" : "hidden";
    if (!contacts) return;
    const next = points?.[index + 1];
    const mix = next ? frame - Math.floor(frame) : 0;
    for (const [i, g] of groups.entries()) {
      const [fromU, fromV] = contacts[i];
      const [toU, toV] = next?.[i] ?? contacts[i];
      const u = fromU + mix * (toU - fromU),
        v = fromV + mix * (toV - fromV),
        x = u * 1000,
        y = v * 911.25;
      const side = i === 0 ? 1 : -1;
      const endX = i === 0 ? 965 : 35,
        endY = i === 0 ? 193 : 667;
      const bendX = endX - side * 89;
      g.querySelector("path")!.setAttribute(
        "d",
        `M${x} ${y} L${bendX} ${endY} H${endX}`,
      );
      g.querySelector("circle")!.setAttribute("cx", String(x));
      g.querySelector("circle")!.setAttribute("cy", String(y));
      const label = g.querySelector("text")!;
      label.setAttribute("x", String(endX));
      label.setAttribute("y", String(endY - 10));
      label.setAttribute("text-anchor", i === 0 ? "end" : "start");
    }
  }
  return { draw, dispose: () => abort.abort() };
}
