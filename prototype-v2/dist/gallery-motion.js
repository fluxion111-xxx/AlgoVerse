import { preloadImages } from "./vendor/motion-gallery/decode-gallery.js";

const stylesheet = new URL("./vendor/motion-gallery/gallery.css", import.meta.url).href;
let lastSelection;
let library;

function motion() {
  library ??= import("./vendor/motion-gallery/motion.js").then(() => globalThis.Motion);
  return library;
}

function markSharedPicture(panel, removals, detail = false) {
  const selectors = detail
    ? ["[data-gallery-detail-image]", "[data-gallery-detail-caption]"]
    : ["[data-gallery-image]", "[data-gallery-caption]"];
  selectors.forEach((selector, i) => {
    const node = panel.querySelector(selector);
    if (!node) return;
    const previous = node.style.viewTransitionName;
    node.style.viewTransitionName = i === 0 ? "resource-photograph" : "resource-heading";
    removals.push(() => { node.style.viewTransitionName = previous; });
  });
}

export function mountGalleryMotion(root) {
  if (!document.querySelector("link[data-gallery-css]")) {
    const link = document.createElement("link");
    link.dataset.galleryCss = "";
    link.rel = "stylesheet";
    link.href = stylesheet;
    document.head.append(link);
  }
  const panels = [...root.querySelectorAll("[data-gallery-motion]")];
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const desktop = matchMedia("(min-width: 780px)");
  const shared = [], animations = [];
  let live = true, epoch = 0;
  function clearShared() {
    while (shared.length) shared.pop()();
  }
  const detail = root.querySelector("[data-gallery-detail-image]");
  if (!preference.matches) {
    if (detail && lastSelection?.to === location.hash) {
      markSharedPicture(root, shared, true);
    } else if (lastSelection?.from === location.hash) {
      const origin = panels.find(panel => panel === lastSelection.panel ||
        panel.querySelector("[data-gallery-link]")?.getAttribute("href") === lastSelection.to ||
        panel.getAttribute("href") === lastSelection.to);
      if (origin) markSharedPicture(origin, shared);
    }
  }
  function pick(event) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || preference.matches) return;
    const link = event.target.closest("[data-gallery-link]");
    if (!link || !root.contains(link)) return;
    const panel = link.closest("[data-gallery-motion]") || link.querySelector("[data-gallery-motion]");
    if (!panel) return;
    clearShared();
    lastSelection = { from: location.hash, to: link.hash, panel };
    markSharedPicture(panel, shared);
  }
  root.addEventListener("click", pick, true);
  function resetAnimations() {
    while (animations.length) animations.pop()();
  }
  async function rebuild() {
    const revision = ++epoch;
    resetAnimations();
    if (!panels.length || preference.matches) return;
    const { animate, scroll } = await motion();
    await preloadImages("img[data-gallery-image]:not([loading=lazy])");
    if (!live || revision !== epoch) return;

    // The image enters the frame before its caption, using the panel's position
    // in the native scroll range. Sticky series scrub within their own section.
    for (const panel of panels) {
      // Keep diagram labels readable. Book covers use the shared-element transition only.
      if (panel.classList.contains("book-entry")) continue;
      const img = panel.querySelector("[data-gallery-image]");
      if (!img) continue;
      const sticky = desktop.matches && panel.closest("[data-gallery-sticky]");
      const settings = sticky
        ? { target: sticky, offset: ["start 22%", "end 92%"] }
        : { target: panel, offset: ["start end", "end 19%"] };
      function track(element, properties) {
        const initial = new Map(Object.keys(properties).map(name => [name, element.style[name]]));
        const timeline = animate(element, properties, { duration: 1, ease: "linear" });
        const off = scroll(timeline, settings);
        animations.push(() => {
          off();
          timeline.cancel();
          for (const [name, value] of initial) element.style[name] = value;
        });
      }
      track(img, {
        transform: desktop.matches
          ? ["translate3d(-1.5%,4%,0) scale(1.15)", "translate3d(0,-1%,0) scale(1.035)"]
          : ["scale(1.055)", "scale(1.005)"],
        clipPath: [
          "polygon(10% 6%, 98% 0%, 100% 92%, 0% 100%)",
          "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
        ],
      });
      const caption = panel.querySelector("[data-gallery-caption]");
      if (caption) track(caption, {
        transform: ["translateY(10px)", "translateY(0px)"],
        opacity: [0.72, 1],
      });
    }
  }
  rebuild();
  desktop.addEventListener("change", rebuild);
  preference.addEventListener("change", rebuild);
  return () => {
    live = false;
    clearShared();
    resetAnimations();
    desktop.removeEventListener("change", rebuild);
    preference.removeEventListener("change", rebuild);
    root.removeEventListener("click", pick, true);
  };
}
