/* Directional cover / exchange / uncover adapted from Codrops RevealSlideshow
 * js/demo.js, Slide.toggleRevealer, Copyright 2018 Codrops (MIT).
 * The browser's native links and history perform navigation after the cover. */
(() => {
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const key = "av:transition-destination";
  const ranks = {home:0, knowledge:1, read:1, experiments:2, workbench:2};
  function rank(url) {
    return ranks[url.hash.slice(2).split("/")[0]] ?? 0;
  }
  const curtain = document.createElement("div");
  curtain.className = "route-curtain";
  curtain.hidden = true;
  curtain.setAttribute("aria-hidden","true");
  root.append(curtain);
  let revision = 0;
  function clear() {
    ++revision;
    curtain.hidden = true;
    curtain.getAnimations().forEach(animation => animation.cancel());
    delete root.dataset.routeMotion;
  }
  async function sweep(phase, direction) {
    const version = ++revision;
    curtain.getAnimations().forEach(animation => animation.cancel());
    root.dataset.routeMotion = phase;
    curtain.hidden = false;
    const offset = 103 * direction;
    const positions = phase === "cover" ? [offset, 0] : [0, -offset];
    const motion = curtain.animate(positions.map(y => ({transform:`translateY(${y}%)`})), {
      duration: phase === "cover" ? 280 : 430,
      easing:"cubic-bezier(.33,.8,.18,1)", fill:"both",
    });
    try {await motion.finished;} catch {return false;}
    if (revision !== version) return false;
    if (phase === "uncover") clear();
    return true;
  }
  function arrive() {
    let marker;
    try {
      marker = JSON.parse(sessionStorage.getItem(key));
      sessionStorage.removeItem(key);
    } catch {}
    if (marker?.url === location.href && Date.now()-marker.time < 5000 && !reduced.matches)
      sweep("uncover", marker.direction);
    else clear();
  }
  document.addEventListener("click", async event => {
    const link = event.target.closest?.("a[href]");
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || link.download || (link.target && link.target !== "_self") || reduced.matches) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || url.href === location.href) return;
    const localApp = url.pathname.endsWith("/index.html") && (/^#\/(knowledge|experiments|read\/|workbench\/)/).test(url.hash);
    const home = /\/cinema\/(index\.html)?$/.test(url.pathname) && !url.hash;
    if (!localApp && !home) return;
    // Within one document, the reader keeps its image-to-content transition.
    const sameDocument = url.pathname === location.pathname && url.search === location.search;
    if (sameDocument && (rank(url) === rank(new URL(location.href)) || !/^#\/(knowledge|experiments)$/.test(url.hash))) return;
    event.preventDefault();
    link.closest("dialog[open]")?.close();
    const direction = rank(url) >= rank(new URL(location.href)) ? 1 : -1;
    if (!await sweep("cover", direction)) return;
    if (sameDocument) {
      window.addEventListener("hashchange", () => sweep("uncover", direction), {once:true});
    } else {
      try {sessionStorage.setItem(key,JSON.stringify({url:url.href,time:Date.now(),direction}));} catch {}
    }
    location.assign(url.href);
  });
  window.addEventListener("pageshow", event => {if (event.persisted) clear();});
  reduced.addEventListener("change", () => { if (root.dataset.routeMotion === "uncover" && reduced.matches) clear(); });
  arrive();
})();
