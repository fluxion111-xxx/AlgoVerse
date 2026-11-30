/**
 * Component adaptation of Codrops LiquidDistortion / js/main.js by
 * Yannis Yannakopoulos (2017). Original stage/container/DisplacementFilter,
 * sprite positioning and distortion→image exchange→settle sequence retained.
 * Runtime PixiJS 4.5.1 is MIT. Original TweenMax is replaced by a local scalar RAF.
 * Source and component integration terms are recorded in vendor/NOTICE.txt.
 */
let pixiReady;
function loadPixi() {
  if (globalThis.PIXI) return Promise.resolve(globalThis.PIXI);
  pixiReady ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = new URL("./vendor/pixi-4.5.1.min.js", import.meta.url).href;
    script.onload = () => resolve(globalThis.PIXI);
    script.onerror = reject;
    document.head.append(script);
  });
  return pixiReady;
}
export function mountLiquid(container, urls, verticalFocalPoints = []) {
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const fallback = document.createElement("img");
  function setFallback(index) {
    const focalY = verticalFocalPoints[index] ?? 0.5;
    fallback.src = urls[index];
    fallback.style.objectPosition = `50% ${focalY * 100}%`;
  }
  setFallback(0);
  fallback.alt = "";
  fallback.setAttribute("aria-hidden", "true");
  Object.assign(fallback.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    objectFit: "cover",
  });
  container.append(fallback);
  container.dataset.liquid = "loading";
  let live = true,
    renderer,
    stage,
    filter,
    displacement,
    sprites = [];
  let current = 0,
    desired = 0,
    running = false,
    raf = 0,
    started = 0,
    pointerX = 0.5,
    pointerY = 0.5;
  let fromAlpha = [];
  let fallbackAnimation;
  let canvas;
  let contextLost = false;
  let dimensions = { width: 1, height: 1 };
  let textures = [],
    noiseTexture,
    visibility = true;
  const ease = (t) => t * t * (3 - 2 * t);
  function resize() {
    dimensions = container.getBoundingClientRect();
    if (!live || !renderer || !stage || contextLost) return;
    renderer.resize(
      Math.max(1, dimensions.width),
      Math.max(1, dimensions.height),
    );
    sprites.forEach((sprite, index) => {
      const scale = Math.max(
        dimensions.width / sprite.texture.orig.width,
        dimensions.height / sprite.texture.orig.height,
      );
      sprite.coverScale = scale * 1.02;
      sprite.scale.set(sprite.coverScale);
      const cropY = dimensions.height - sprite.texture.orig.height * sprite.coverScale;
      const focalY = verticalFocalPoints[index] ?? 0.5;
      sprite.position.set(dimensions.width / 2, dimensions.height / 2 + cropY * (focalY - 0.5));
    });
    if (displacement)
      displacement.position.set(
        dimensions.width * pointerX,
        dimensions.height * pointerY,
      );
    renderer.render(stage);
  }
  function settled() {
    sprites.forEach((sprite, i) => {
      sprite.alpha = i === desired ? 1 : 0;
      sprite.scale.set(sprite.coverScale || 1);
      sprite.x = dimensions.width / 2;
    });
    filter.scale.set(0);
    current = desired;
    running = false;
    container.dataset.liquidIndex = String(current);
    container.dataset.liquidProgress = "1";
    renderer.render(stage);
  }
  function animate(now) {
    raf = 0;
    if (!live || !renderer || contextLost) return;
    if (preference.matches || document.hidden || !visibility) {
      settled();
      return;
    }
    const p = Math.min(1, (now - started) / 1300);
    const energy = Math.sin(Math.PI * p);
    // The original LiquidDistortion builds displacement first, exchanges
    // slide opacity at peak distortion, and lets the displaced image settle.
    filter.scale.set(
      energy * dimensions.width * 0.12,
      energy * dimensions.height * 0.08,
    );
    displacement.position.set(
      dimensions.width * pointerX + now * 0.025,
      dimensions.height * pointerY + now * 0.013,
    );
    const blend = ease(Math.max(0, Math.min(1, (p - 0.18) / 0.62)));
    sprites.forEach((sprite, i) => {
      sprite.alpha = fromAlpha[i] * (1 - blend) + (i === desired ? blend : 0);
      sprite.scale.set(sprite.coverScale * (1 + energy * 0.075));
      sprite.x = dimensions.width * (0.5 + energy * (i === desired ? 0.016 : -0.012));
    });
    container.dataset.liquidProgress = p.toFixed(3);
    renderer.render(stage);
    if (p < 1) raf = requestAnimationFrame(animate);
    else settled();
  }
  function go(index) {
    if (!Number.isInteger(index) || index < 0 || index >= urls.length || !live)
      return;
    if (desired === index && (running || current === index)) return;
    desired = index;
    setFallback(index);
    if (!renderer || !filter || container.dataset.liquid !== "webgl") {
      current = index;
      container.dataset.liquidIndex = String(index);
      fallbackAnimation?.cancel();
      if (!preference.matches) fallbackAnimation = fallback.animate([
        {clipPath: "inset(0 0 0 94%)", transform: "translateX(3%) scale(1.1)"},
        {clipPath: "inset(0)", transform: "none"}
      ], {duration: 680, easing: "cubic-bezier(.22,.72,.18,1)"});
      return;
    }
    if (preference.matches) {
      cancelAnimationFrame(raf);
      settled();
      return;
    }
    if (index === current && !running) return;
    cancelAnimationFrame(raf);
    fromAlpha = sprites.map(sprite => sprite.alpha);
    started = performance.now();
    running = true;
    raf = requestAnimationFrame(animate);
  }
  function move(event) {
    if (!live || !renderer || !filter || contextLost || preference.matches || running) return;
    const rect = container.getBoundingClientRect();
    pointerX = (event.clientX - rect.left) / rect.width;
    pointerY = (event.clientY - rect.top) / rect.height;
    displacement.position.set(pointerX * rect.width, pointerY * rect.height);
    filter.scale.set((pointerX - 0.5) * 15, (pointerY - 0.5) * 10);
    renderer.render(stage);
  }
  function leave() {
    if (live && renderer && filter && !contextLost && !running) {
      filter.scale.set(0);
      renderer.render(stage);
    }
  }
  function motionChange() {
    if (live && renderer && filter && !contextLost) {
      cancelAnimationFrame(raf);
      settled();
    }
  }
  const size = new ResizeObserver(resize);
  size.observe(container);
  const observer = new IntersectionObserver(([entry]) => {
    visibility = entry.isIntersecting;
    if (!visibility && running) motionChange();
  });
  observer.observe(container);
  container.addEventListener("pointermove", move);
  container.addEventListener("pointerleave", leave);
  preference.addEventListener("change", motionChange);
  document.addEventListener("visibilitychange", motionChange);
  function onContextLost() {
    contextLost = true;
    cancelAnimationFrame(raf);
    running = false;
    container.dataset.liquid = "static";
    container.dataset.liquidIndex = String(desired);
    canvas.style.display = "none";
    fallback.style.opacity = "1";
  }
  function onContextRestored() {
    // Pixi's own restoration listener has already rebuilt the GPU resources.
    contextLost = false;
    resize();
    settled();
    canvas.style.display = "";
    fallback.style.opacity = "0";
    container.dataset.liquid = "webgl";
  }
  function releaseRenderer() {
    canvas?.removeEventListener("webglcontextlost", onContextLost);
    canvas?.removeEventListener("webglcontextrestored", onContextRestored);
    // Texture disposal calls back into Pixi's texture manager, including after context restoration.
    textures.forEach(texture => texture.destroy(true));
    textures = [];
    noiseTexture?.destroy(true);
    noiseTexture = undefined;
    renderer?.destroy(true);
    renderer = undefined;
    canvas = undefined;
  }
  const ready = (async () => {
    try {
      const PIXI = await loadPixi();
      if (!live) return "disposed";
      renderer = new PIXI.autoDetectRenderer(
        Math.max(1, container.clientWidth),
        Math.max(1, container.clientHeight),
        {
          transparent: true,
          antialias: false,
          resolution: Math.min(devicePixelRatio || 1, 1.4),
          autoResize: true,
        },
      );
      if (renderer.type !== PIXI.RENDERER_TYPE.WEBGL)
        throw Error("WebGL unavailable");
      stage = new PIXI.Container();
      const slidesContainer = new PIXI.Container();
      stage.addChild(slidesContainer);
      const images = await Promise.all(
        urls.map(
          (url) =>
            new Promise((resolve, reject) => {
              const image = new Image();
              image.onload = () => resolve(image);
              image.onerror = reject;
              image.src = url;
            }),
        ),
      );
      if (!live) return "disposed";
      textures = images.map((image) => PIXI.Texture.from(image));
      sprites = textures.map((texture, i) => {
        const sprite = new PIXI.Sprite(texture);
        sprite.anchor.set(0.5);
        sprite.alpha = i === desired ? 1 : 0;
        slidesContainer.addChild(sprite);
        return sprite;
      });
      // Locally generated displacement replaces the demo's uncredited cloud map.
      const noise = document.createElement("canvas");
      noise.width = noise.height = 256;
      const context = noise.getContext("2d");
      context.fillStyle = "#808080";
      context.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 35; i++) {
        const x = ((((Math.sin(i * 14.129) * 10000) % 1) + 1) % 1) * 256;
        const y = ((((Math.cos(i * 11.793) * 10000) % 1) + 1) % 1) * 256;
        const radius = 45 + (i % 5) * 16,
          gradient = context.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(
          0,
          i % 2 ? "rgba(255,255,255,.47)" : "rgba(0,0,0,.47)",
        );
        gradient.addColorStop(1, "rgba(128,128,128,0)");
        context.fillStyle = gradient;
        context.fillRect(0, 0, 256, 256);
      }
      noiseTexture = PIXI.Texture.from(noise);
      displacement = new PIXI.Sprite(noiseTexture);
      displacement.texture.baseTexture.wrapMode = PIXI.WRAP_MODES.REPEAT;
      displacement.scale.set(2);
      filter = new PIXI.filters.DisplacementFilter(displacement);
      stage.filters = [filter];
      stage.addChild(displacement);
      filter.scale.set(0);
      Object.assign(renderer.view.style, {
        position: "absolute",
        inset: "0",
        width: "100%",
        height: "100%",
      });
      renderer.view.setAttribute("aria-hidden", "true");
      canvas = renderer.view;
      canvas.addEventListener("webglcontextlost", onContextLost);
      canvas.addEventListener("webglcontextrestored", onContextRestored);
      container.append(canvas);
      // The context may already have been lost while the slide images were loading.
      if (renderer.gl.isContextLost()) {
        onContextLost();
        return "static";
      }
      resize();
      current = desired;
      container.dataset.liquid = "webgl";
      container.dataset.liquidIndex = String(current);
      container.dataset.liquidProgress = "1";
      fallback.style.opacity = "0";
      return "webgl";
    } catch {
      if (!live) return "disposed";
      releaseRenderer();
      container.dataset.liquid = "static";
      container.dataset.liquidIndex = String(desired);
      return "static";
    }
  })();
  function dispose() {
    if (!live) return;
    live = false;
    cancelAnimationFrame(raf);
    fallbackAnimation?.cancel();
    size.disconnect();
    observer.disconnect();
    container.removeEventListener("pointermove", move);
    container.removeEventListener("pointerleave", leave);
    preference.removeEventListener("change", motionChange);
    document.removeEventListener("visibilitychange", motionChange);
    releaseRenderer();
    fallback.remove();
  }
  return { go, ready, dispose };
}
