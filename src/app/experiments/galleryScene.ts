import * as THREE from "three";
import { CSS3DObject, CSS3DRenderer } from "three/examples/jsm/renderers/CSS3DRenderer.js";

export type GalleryRoom = { id: string; name: string; cover: string; href: string };
type Navigation = { enter: (href: string) => void; prepare: (href: string) => void };

const startZ = 11.2;
const floorY = -4.8;
const planePixels = 960;
// Positions and sizes in world units. Each subsequent group extends the walk.
const hanging = [
  { x: 4.6, y: 0.15, w: 7.4, h: 4.9, turn: -0.25 },
  { x: -6.4, y: -0.75, w: 8.5, h: 5.6, turn: 0.32 },
  { x: 0.8, y: -2.25, w: 6.4, h: 4.0, turn: -0.13 },
  { x: -2.9, y: 2.35, w: 6.9, h: 4.1, turn: 0.17 },
  { x: 6.1, y: 1.65, w: 6.1, h: 4.8, turn: -0.36 },
  { x: -4.1, y: -1.55, w: 6.5, h: 4.2, turn: 0.23 },
  { x: 4.2, y: 1.05, w: 7.6, h: 4.7, turn: -0.2 },
];
const depthOf = (index: number) => -index * 5.8 - (index % 3) * 0.55;
const clamp = THREE.MathUtils.clamp;

function photograph(image: HTMLImageElement, aspect: number, title: string) {
  // Burn the label into the photograph so both share the WebGL depth buffer.
  const paper = document.createElement("canvas");
  paper.width = 1152;
  paper.height = Math.round(paper.width / aspect);
  const ctx = paper.getContext("2d")!;
  const scale = Math.max(paper.width / image.naturalWidth, paper.height / image.naturalHeight);
  const w = image.naturalWidth * scale,
    h = image.naturalHeight * scale;
  ctx.drawImage(image, (paper.width - w) / 2, (paper.height - h) / 2, w, h);
  const ink = ctx.createLinearGradient(0, paper.height * 0.58, 0, paper.height);
  ink.addColorStop(0, "rgba(0,0,0,0)");
  ink.addColorStop(1, "rgba(0,0,0,.77)");
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, paper.width, paper.height);
  ctx.fillStyle = "#fafafa";
  const fonts = getComputedStyle(document.documentElement);
  const sans = fonts.getPropertyValue("--av-font-sans");
  ctx.font = `600 56px ${sans}`;
  ctx.fillText(title, 50, paper.height - 44);
  ctx.font = `400 52px ${sans}`;
  ctx.textAlign = "right";
  ctx.fillText("↗", paper.width - 45, paper.height - 43);
  const texture = new THREE.CanvasTexture(paper);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function lightPool() {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 128;
  const ctx = tile.getContext("2d")!;
  const light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  light.addColorStop(0, "rgba(255,255,255,.86)");
  light.addColorStop(0.46, "rgba(255,255,255,.34)");
  light.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(tile);
}

function buildArchitecture(endZ: number) {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(32, startZ - endZ + 80),
    new THREE.MeshBasicMaterial({ color: 0x191919 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, floorY, (startZ + endZ) / 2 - 17);
  group.add(floor);

  function draw(lines: number[], color: number, opacity: number) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
    group.add(
      new THREE.LineSegments(
        geometry,
        new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
      ),
    );
  }
  const seams: number[] = [],
    lights: number[] = [];
  for (let z = startZ + 12; z > endZ - 50; z -= 7.2) {
    seams.push(
      -11,
      floorY + 0.012,
      z,
      11,
      floorY + 0.012,
      z,
      -11,
      floorY,
      z,
      -11,
      6.3,
      z,
      11,
      floorY,
      z,
      11,
      6.3,
      z,
    );
    seams.push(-11, 6.3, z, 11, 6.3, z);
    lights.push(-8.6, 5.85, z, -8.6, 5.85, z - 4.1, 8.6, 5.85, z - 1, 8.6, 5.85, z - 5.1);
  }
  for (const x of [-11, -7, -3.3, 3.3, 7, 11])
    seams.push(x, floorY + 0.012, startZ + 12, x, floorY + 0.012, endZ - 55);
  for (const x of [-11, 11]) lights.push(x, floorY + 0.025, startZ + 12, x, floorY + 0.025, endZ - 49);
  draw(seams, 0x646464, 0.33);
  draw(lights, 0xa6a6a6, 0.51);
  return group;
}

export function createGallery(
  host: HTMLDivElement,
  rail: HTMLInputElement,
  rooms: GalleryRoom[],
  navigation: Navigation,
) {
  const scene = new THREE.Scene(),
    labels = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x161616, 0.025);
  const camera = new THREE.PerspectiveCamera(52, 1, 0.08, 160);
  camera.position.z = startZ;
  const endZ = depthOf(Math.max(0, rooms.length - 1));
  const travel = startZ - endZ - 9.5;
  const architecture = buildArchitecture(endZ);
  scene.add(architecture);

  let gpu: THREE.WebGLRenderer | undefined;
  try {
    const canvas = document.createElement("canvas");
    const options = { antialias: true, alpha: true, powerPreference: "low-power" } as const;
    const context = canvas.getContext("webgl2", options);
    if (typeof WebGL2RenderingContext !== "undefined" && context instanceof WebGL2RenderingContext) {
      gpu = new THREE.WebGLRenderer({ canvas, context, ...options });
      gpu.setClearColor(0x101010, 0);
      gpu.setPixelRatio(Math.min(devicePixelRatio, 1.75));
      canvas.setAttribute("aria-hidden", "true");
      host.append(canvas);
    }
  } catch {
    /* The DOM renderer uses the same camera when WebGL is unavailable. */
  }
  const optics = new CSS3DRenderer();
  optics.domElement.className = "spatial-optics";
  host.append(optics.domElement);
  host.dataset.renderer = gpu ? "webgl" : "css3d";

  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const ray = new THREE.Raycaster(),
    pointer = new THREE.Vector2();
  const frontGeometry = new THREE.PlaneGeometry(1, 1);
  const edgeGeometry = new THREE.BoxGeometry(1, 1, 1);
  const edgeMaterial = new THREE.MeshBasicMaterial({ color: 0x555555 });
  const suspendedGeometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 1, 0),
  ]);
  const suspendedMaterial = new THREE.LineBasicMaterial({ color: 0x525252, transparent: true, opacity: 0.43 });

  const glow = lightPool();
  const glowMaterial = new THREE.MeshBasicMaterial({
    map: glow,
    color: 0x999999,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const panels = rooms.map((room, index) => {
    const shape = hanging[index % hanging.length];
    const solid = new THREE.Group();
    const face = new THREE.Mesh(frontGeometry, new THREE.MeshBasicMaterial({ color: 0x303030 }));
    face.userData.index = index;
    const edge = new THREE.Mesh(edgeGeometry, edgeMaterial);
    edge.position.z = -0.065;
    solid.add(edge, face);
    const wires = [-1, 1].map(() => new THREE.Line(suspendedGeometry, suspendedMaterial));
    solid.add(...wires);
    scene.add(solid);
    const pool = new THREE.Mesh(frontGeometry, glowMaterial);
    pool.rotation.x = -Math.PI / 2;
    scene.add(pool);

    const link = document.createElement("a");
    link.className = "spatial-print";
    link.href = room.href;
    link.dataset.room = room.id;
    link.style.zIndex = String(rooms.length - index);
    link.setAttribute("aria-label", "进入" + room.name + "实验室");
    link.style.width = planePixels + "px";
    link.style.height = (planePixels * shape.h) / shape.w + "px";
    link.draggable = false;
    const photo = new Image();
    photo.alt = "";
    photo.draggable = false;
    photo.decoding = "async";
    const caption = document.createElement("span");
    caption.className = "print-caption";
    const title = document.createElement("span");
    title.textContent = room.name;
    const arrow = document.createElement("b");
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "↗";
    caption.append(title, arrow);
    link.append(photo, caption);
    const label = new CSS3DObject(link);
    labels.add(label);
    return {
      room,
      shape,
      solid,
      face,
      edge,
      wires,
      pool,
      label,
      link,
      photo,
      texture: null as THREE.Texture | null,
      started: false,
    };
  });
  type Panel = (typeof panels)[number];
  const faces = panels.map((p) => p.face);
  let frame = 0,
    lastTime = 0,
    position = 0,
    destination = 0,
    disposed = false;
  let driftX = 0,
    driftY = 0,
    hover: Panel | undefined,
    prepareTimer: ReturnType<typeof setTimeout> | undefined;
  const prepared = new Set<string>();
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (!connection?.saveData) {
    const warmInitial = () => {
      if (disposed) return;
      for (const panel of panels.slice(0, 3)) prepare(panel.room.href);
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(warmInitial, { timeout: 1200 });
    } else {
      window.setTimeout(warmInitial, 250);
    }
  }
  let flight: {
    panel: Panel;
    from: THREE.Vector3;
    rotation: THREE.Quaternion;
    start: number;
    entered: boolean;
  } | null = null;
  const resting = new THREE.Quaternion();
  const towards = new THREE.Vector3();
  const normal = new THREE.Vector3();

  function invalidate() {
    if (!disposed && !frame) frame = requestAnimationFrame(render);
  }
  function loadPrint(panel: Panel) {
    if (panel.started) return;
    panel.started = true;
    panel.photo.onload = () => {
      if (disposed || !gpu) return;
      const texture = photograph(panel.photo, panel.shape.w / panel.shape.h, panel.room.name);
      texture.anisotropy = Math.min(4, gpu.capabilities.getMaxAnisotropy());
      texture.needsUpdate = true;
      panel.texture = texture;
      panel.face.material.map = texture;
      panel.face.material.color.set(0xffffff);
      panel.face.material.needsUpdate = true;
      invalidate();
    };
    panel.photo.src = panel.room.cover;
  }
  function render(time: number) {
    frame = 0;
    const dt = Math.min((time - lastTime) / 1000 || 1 / 60, 0.05);
    lastTime = time;
    let moving = false;
    let arrived = false;
    if (flight) {
      const t = reduced.matches ? 1 : clamp((time - flight.start) / 320, 0, 1);
      const ease = t * t * (3 - 2 * t);
      const panel = flight.panel;
      const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const distance =
        Math.min(panel.face.scale.x / (2 * halfFov * camera.aspect), panel.face.scale.y / (2 * halfFov)) * 0.89;
      normal.set(0, 0, 1).applyQuaternion(panel.solid.quaternion);
      towards.copy(panel.solid.position).addScaledVector(normal, distance);
      camera.position.lerpVectors(flight.from, towards, ease);
      camera.quaternion.slerpQuaternions(flight.rotation, panel.solid.quaternion, ease);
      moving = t < 1;
      arrived = (t >= 0.35 || !moving) && !flight.entered;
    } else {
      const blend = reduced.matches ? 1 : 1 - Math.exp(-dt * 8);
      position = THREE.MathUtils.lerp(position, destination, blend);
      if (Math.abs(position - destination) < 0.002) position = destination;
      towards.set(driftX, driftY, startZ - position);
      camera.position.lerp(towards, reduced.matches ? 1 : 1 - Math.exp(-dt * 13));
      camera.quaternion.slerp(resting, blend);
      moving =
        position !== destination ||
        camera.position.distanceToSquared(towards) > 0.00001 ||
        camera.quaternion.angleTo(resting) > 0.001;
    }
    camera.updateMatrixWorld();
    for (const panel of panels) {
      const ahead = camera.position.z - panel.solid.position.z;
      panel.label.visible = ahead > 0 && ahead < 58;
      panel.solid.visible = ahead > -0.8 && ahead < 76;
      panel.pool.visible = panel.solid.visible;
      if (panel.label.visible || panel === flight?.panel) {
        loadPrint(panel);
        if (!connection?.saveData && ahead > 0 && ahead < 26) prepare(panel.room.href);
      }
      else if (panel.started && (ahead > 82 || ahead < -22)) {
        panel.photo.onload = null;
        panel.photo.removeAttribute("src");
        panel.started = false;
        panel.texture?.dispose();
        panel.texture = null;
        panel.face.material.map = null;
        panel.face.material.needsUpdate = true;
      }
      panel.link.style.opacity = String(clamp(1 - (ahead - 15) / 65, 0.23, 1));
    }
    rail.value = String(Math.round(clamp((startZ - camera.position.z) / travel, 0, 1) * 1000));
    gpu?.render(scene, camera);
    optics.render(labels, camera);
    if (arrived && flight) {
      flight.entered = true;
      navigation.enter(flight.panel.room.href);
    }
    if (moving) invalidate();
  }
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const lateral = Math.min(1.25, camera.aspect / 1.58);
    architecture.scale.x = lateral;
    const portrait = camera.aspect < 0.85;
    for (const [i, panel] of panels.entries()) {
      const { shape, solid, face, edge, label, wires } = panel;
      const scale = portrait ? Math.min(0.64, lateral * 1.12) : Math.min(1.12, lateral);
      const width = shape.w * scale,
        height = shape.h * scale;
      // Alternate the hanging arrangement to keep the next room in view beyond each group.
      const side = Math.floor(i / hanging.length) % 2 === 0 ? 1 : -1;
      const lateralSpread = portrait ? lateral * 0.64 : lateral;
      solid.rotation.y = side * shape.turn * (portrait ? 0.7 : 1);
      solid.position.set(side * shape.x * lateralSpread, shape.y * (portrait ? 1.35 : 1), depthOf(i));
      face.scale.set(width, height, 1);
      panel.pool.position.set(solid.position.x, floorY + 0.008, solid.position.z + 0.65);
      panel.pool.scale.set(width * 2.1, height * 1.4, 1);
      edge.scale.set(width + 0.038, height + 0.038, 0.11);
      wires.forEach((wire, j) => {
        wire.position.set((j ? 1 : -1) * width * 0.41, height / 2, -0.04);
        wire.scale.y = Math.max(0, 6.3 - solid.position.y - height / 2);
      });
      label.position.copy(solid.position);
      label.quaternion.copy(solid.quaternion);
      label.scale.setScalar(width / planePixels);
    }
    scene.updateMatrixWorld(true);
    gpu?.setSize(w, h);
    optics.setSize(w, h);
    invalidate();
  }
  function pick(x: number, y: number) {
    const bounds = host.getBoundingClientRect();
    pointer.set(((x - bounds.left) / bounds.width) * 2 - 1, 1 - ((y - bounds.top) / bounds.height) * 2);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(faces, false).find((h) => panels[h.object.userData.index].label.visible);
    return hit ? panels[hit.object.userData.index] : undefined;
  }
  function travelBy(units: number) {
    if (flight) return;
    destination = clamp(destination + units, 0, travel);
    invalidate();
  }
  function prepare(href: string) {
    if (prepared.has(href)) return;
    prepared.add(href);
    navigation.prepare(href);
  }
  function enter(panel: Panel) {
    if (flight) return;
    clearTimeout(prepareTimer);
    flight = {
      panel,
      from: camera.position.clone(),
      rotation: camera.quaternion.clone(),
      start: performance.now(),
      entered: false,
    };
    host.dataset.travelling = "true";
    invalidate();
    prepare(panel.room.href);
  }
  for (const panel of panels) {
    panel.link.addEventListener(
      "focus",
      () => {
        if (flight || !panel.link.matches(":focus-visible")) return;
        destination = clamp(-panel.solid.position.z, 0, travel);
        invalidate();
      },
      listen,
    );
    panel.link.addEventListener(
      "click",
      (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (!event.detail || !dragged)
          enter(event.detail ? (pick(event.clientX, event.clientY) ?? panel) : panel);
      },
      listen,
    );
  }
  host.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey) return;
      event.preventDefault();
      const value = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? host.clientHeight : 1;
      travelBy(clamp(value * units, -900, 900) * 0.012);
    },
    { passive: false, ...listen },
  );
  let drag: { id: number; x: number; y: number; last: number } | null = null,
    dragged = false;
  host.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary || e.button !== 0 || flight) return;
      dragged = false;
      if (e.pointerType !== "mouse") drag = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientY };
    },
    listen,
  );
  host.addEventListener(
    "pointermove",
    (e) => {
      if (flight) return;
      if (drag?.id === e.pointerId) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) dragged = true;
        if (dragged) {
          host.setPointerCapture(e.pointerId);
          travelBy((drag.last - e.clientY) * 0.046);
        }
        drag.last = e.clientY;
      } else if (e.pointerType === "mouse") {
        const hit = pick(e.clientX, e.clientY);
        if (hover !== hit) {
          if (hover?.texture) hover.face.material.color.set(0xffffff);
          hover = hit;
          if (hover?.texture) hover.face.material.color.setScalar(1.16);
          clearTimeout(prepareTimer);
          if (hit) prepareTimer = setTimeout(() => prepare(hit.room.href), 180);
          host.style.cursor = hit ? "pointer" : "default";
        }
        const box = host.getBoundingClientRect();
        driftX = reduced.matches ? 0 : ((e.clientX - box.left) / box.width - 0.5) * 0.36;
        driftY = reduced.matches ? 0 : (0.5 - (e.clientY - box.top) / box.height) * 0.18;
        invalidate();
      }
    },
    listen,
  );
  host.addEventListener(
    "pointerleave",
    () => {
      clearTimeout(prepareTimer);
      driftX = 0;
      driftY = 0;
      invalidate();
    },
    listen,
  );
  host.addEventListener(
    "pointerup",
    (e) => {
      if (drag?.id !== e.pointerId) return;
      const tap = !dragged && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 6;
      drag = null;
      if (tap) {
        const hit = pick(e.clientX, e.clientY);
        if (hit) enter(hit);
      }
    },
    listen,
  );
  host.addEventListener(
    "pointercancel",
    () => {
      drag = null;
      dragged = true;
    },
    listen,
  );
  host.addEventListener(
    "click",
    (e) => {
      if (e.defaultPrevented || dragged || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)
        return;
      const hit = pick(e.clientX, e.clientY);
      if (hit) enter(hit);
    },
    listen,
  );
  host.addEventListener(
    "keydown",
    (e) => {
      const steps: Record<string, number> = {
        ArrowDown: 3,
        ArrowUp: -3,
        ArrowRight: 3,
        ArrowLeft: -3,
        PageDown: 8,
        PageUp: -8,
        Home: -travel,
        End: travel,
      };
      if (Object.hasOwn(steps, e.key)) {
        e.preventDefault();
        travelBy(steps[e.key]);
      }
    },
    listen,
  );
  rail.disabled = rooms.length < 2;
  rail.addEventListener(
    "input",
    () => {
      if (!flight) {
        destination = (Number(rail.value) * travel) / 1000;
        invalidate();
      }
    },
    listen,
  );

  // Losing a WebGL context must not lose the room links or interrupt the camera.
  const webgl = gpu;
  webgl?.domElement.addEventListener(
    "webglcontextlost",
    (e) => {
      e.preventDefault();
      if (disposed) return;
      gpu = undefined;
      webgl.domElement.style.display = "none";
      host.dataset.renderer = "css3d";
      invalidate();
    },
    listen,
  );
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  return () => {
    disposed = true;
    signal.abort();
    observer.disconnect();
    clearTimeout(prepareTimer);
    cancelAnimationFrame(frame);
    for (const p of panels) {
      p.photo.onload = null;
      p.texture?.dispose();
      p.face.material.dispose();
    }
    glow.dispose();
    glowMaterial.dispose();
    frontGeometry.dispose();
    edgeGeometry.dispose();
    edgeMaterial.dispose();
    suspendedGeometry.dispose();
    suspendedMaterial.dispose();
    architecture.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
    });
    webgl?.dispose();
    webgl?.forceContextLoss();
    host.replaceChildren();
    delete host.dataset.renderer;
    delete host.dataset.travelling;
  };
}
