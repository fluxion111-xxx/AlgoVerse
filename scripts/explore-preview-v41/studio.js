// Offline product photography of the MNT Reform Next mechanical integration, 2024-09.
// The project URL, covered source and modification notices accompany the rendered frames.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { workstation } from "/workstation.js";
import { copperAssembly } from "/copper.js";
import { inspectionLens } from "/optics.js";

const canvas = document.querySelector("canvas");
const renderer = new T.WebGLRenderer({
  canvas,
  alpha: true,
  antialias: true,
  preserveDrawingBuffer: true,
  powerPreference: "high-performance",
});
renderer.setClearColor(0, 0);
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.97;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.setSize(2400, 1560, false);
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(28, 1600 / 1040, 0.01, 4);
const hdr = await new HDRLoader().loadAsync("/studio.hdr");
hdr.mapping = T.EquirectangularReflectionMapping;
scene.environment = hdr;
scene.environmentIntensity = 0.57;
scene.environmentRotation.y = 1.05;
const main = new T.DirectionalLight(0xffffff, 2.75);
main.position.set(-0.55, 0.87, 0.68);
main.castShadow = true;
Object.assign(main.shadow.camera, {
  near: 0.1,
  far: 2.2,
  top: 0.32,
  bottom: -0.32,
  left: -0.38,
  right: 0.38,
});
main.shadow.mapSize.set(4096, 4096);
main.shadow.bias = -0.00012;
main.shadow.normalBias = 0.00006;
scene.add(main);
const edge = new T.DirectionalLight(0xffffff, 2.15);
edge.position.set(0.3, 0.5, -0.65);
scene.add(edge);
const fill = new T.HemisphereLight(0xffffff, 0x414141, 0.43);
scene.add(fill);
RectAreaLightUniformsLib.init();
function softbox(x, y, z, w, h, intensity) {
  const box = new T.RectAreaLight(0xffffff, intensity, w, h);
  box.position.set(x, y, z);
  box.lookAt(0, 0.015, 0);
  scene.add(box);
}
softbox(-0.19, 0.23, 0.12, 0.32, 0.13, 5.5);
softbox(0.24, 0.2, -0.14, 0.3, 0.032, 8);
const imported = await new GLTFLoader().loadAsync("/machine.glb");
const model = imported.scene;
model.updateMatrixWorld(true);
const root = model.children[0];
const batches = new Map(),
  lookup = new Map(),
  parts = {};
const sweep = { value: -1 },
  mask = { value: 0 },
  boardMask = { value: 0 };
function inspectionMaterial(base, isBoard) {
  const m = base.clone(),
    original = base.onBeforeCompile.bind(base);
  m.onBeforeCompile = (shader) => {
    original(shader);
    shader.uniforms.sweep = sweep;
    shader.uniforms.mask = isBoard ? boardMask : mask;
    shader.vertexShader =
      "varying vec3 partPoint;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n partPoint=position;",
      );
    shader.fragmentShader =
      "varying vec3 partPoint;uniform float sweep,mask;\n" +
      shader.fragmentShader
        .replace(
          "#include <alphatest_fragment>",
          `#include <alphatest_fragment>
      if(mask>0.){
        // A sectional sweep strips material in physical space. It leaves a
        // clean edge even when the inspector comes within millimetres.
        float cut=clamp((partPoint.x+.42*partPoint.y+.24*partPoint.z+.196)/.42,0.,1.);
        if(cut<mask && ${isBoard ? "partPoint.y < -.013012" : "true"})discard;
      }`,
        )
        .replace(
          "#include <opaque_fragment>",
          `
      float band=exp(-pow((partPoint.x+partPoint.z*.36-sweep)*97.,2.));
      float rim=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),1.6);
      outgoingLight+=vec3(.63,.84,.83)*band*(.025+.76*rim);
      #include <opaque_fragment>`,
        );
  };
  m.customProgramCacheKey = () =>
    base.customProgramCacheKey() +
    (isBoard ? "-board-section" : "-case-section");
  return m;
}
function material(key, hex, metalness, roughness) {
  if (!lookup.has(key)) {
    const m = new T.MeshStandardMaterial({
      color: hex,
      metalness,
      roughness,
      side: T.DoubleSide,
    });
    if (key === "aluminum") {
      m.onBeforeCompile = (shader) => {
        shader.vertexShader =
          "varying vec3 cadPosition;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n cadPosition = position;",
          );
        shader.fragmentShader =
          "varying vec3 cadPosition;\n" +
          shader.fragmentShader.replace(
            "#include <roughnessmap_fragment>",
            `#include <roughnessmap_fragment>
     vec3 grainCell=floor(cadPosition*vec3(14500.,19000.,24000.));
     float grain=fract(sin(dot(grainCell,vec3(12.9898,78.233,39.425)))*43758.5453)-0.5;
     roughnessFactor=clamp(roughnessFactor+grain*.12,.18,.6);
     diffuseColor.rgb*=1.+grain*.037;`,
          );
      };
    }
    lookup.set(key, m);
  }
  return lookup.get(key);
}
function paint(type, name, original) {
  if (type === "bezel") return material("bezel", 0x242526, 0.62, 0.33);
  if (type === "lid" || type === "deck" || type === "base")
    return material("aluminum", 0x42464a, 0.89, 0.33);
  if (type === "display") return material("lcd", 0x343538, 0.68, 0.27);
  if (type === "keyboard" && /keycap|keyswitch|kailh|choc/i.test(name))
    return material("keys", 0x17191b, 0.07, 0.46);
  if (/glass/i.test(name)) return material("etched", 0x35393d, 0.32, 0.44);
  if (/bateria|18650/i.test(name))
    return material("cells", 0x4e5255, 0.68, 0.27);
  if (/_PCB| PCB/i.test(name)) return material("pcb", 0x202c2a, 0.29, 0.5);
  if (/QFN|QFP|BGA|SOIC|TPS6|RP2040|STM32|WLCSP/i.test(name))
    return material("package", 0x252728, 0.05, 0.57);
  if (/screw|nut|hinge|washer/i.test(name))
    return material("machined steel", 0x8a8d8f, 0.94, 0.25);
  const g = original?.color?.getHex(T.SRGBColorSpace) ?? 0x555555;
  const c = new T.Color(g).getHSL({});
  const value = Math.round(30 + c.l * 145),
    shade = value * 0x010101;
  return material(
    "source-" + value,
    shade,
    c.l > 0.63 ? 0.82 : 0.26,
    c.l > 0.63 ? 0.31 : 0.43,
  );
}
function bucket(type) {
  if (!parts[type]) {
    parts[type] = new T.Group();
    scene.add(parts[type]);
  }
  return parts[type];
}
function gather(node, type, chain = "") {
  const name = chain + " " + (node.userData.name || node.name);
  if (node.isMesh) {
    const m = paint(type, name, node.material),
      key = type + "_" + m.uuid;
    if (!batches.has(key)) batches.set(key, { type, m, geo: [] });
    const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
    if (type === "keyboard" && /keycap/i.test(name)) {
      geometry.computeBoundingBox();
      const cap = geometry.boundingBox.getCenter(new T.Vector3());
      geometry
        .translate(-cap.x, 0, -cap.z)
        .scale(0.978, 1, 0.978)
        .translate(cap.x, 0, cap.z);
    }
    for (const k of Object.keys(geometry.attributes))
      if (k !== "position" && k !== "normal") geometry.deleteAttribute(k);
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    batches.get(key).geo.push(geometry);
  }
  node.children.forEach((ch) => gather(ch, type, name));
}
const byIndex = {
  0: "batteryL",
  1: "oled",
  3: "hinge",
  4: "hinge",
  5: "hinge",
  6: "bezel",
  7: "lid",
  8: "display",
  9: "display",
  10: "speaker",
  11: "mainboard",
  12: "portsL",
  13: "portsR",
  14: "batteryR",
  15: "keyboard",
  16: "io",
  17: "pad",
  18: "pad",
  19: "display",
  20: "io",
};
root.children.forEach((node, index) => {
  if (index === 2) {
    gather(node.children[0], "deck");
    gather(node.children[1], "base");
  } // third body is an off-assembly CAD construction reference.
  else gather(node, byIndex[index]);
});
for (const { type, m, geo } of batches.values()) {
  const merged = mergeGeometries(geo);
  const mesh = new T.Mesh(merged, inspectionMaterial(m, type === "mainboard"));
  mesh.name =
    [...lookup.entries()].find(([, value]) => value === m)?.[0] || type;
  mesh.userData.isBoardSubstrate = m === lookup.get("pcb");
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  bucket(type).add(mesh);
  geo.forEach((g) => g.dispose());
}
// Photograph the component side of the original I/O board for the Sobel input.
function capturePortBoard() {
  const closeup = new T.Scene();
  closeup.environment = scene.environment;
  closeup.environmentIntensity = 0.82;
  closeup.environmentRotation.y = 1.35;
  closeup.background = new T.Color(0x191b1d);
  const board = parts.portsR.clone();
  const center = new T.Box3().setFromObject(board).getCenter(new T.Vector3());
  board.position.sub(center);
  closeup.add(board);
  const light = new T.DirectionalLight(0xffffff, 3.1);
  light.position.set(-0.12, 0.22, 0.13);
  closeup.add(light);
  const rim = new T.DirectionalLight(0xffffff, 2.3);
  rim.position.set(0.18, 0.05, -0.12);
  closeup.add(rim);
  const strip = new T.RectAreaLight(0xffffff, 9, 0.13, 0.035);
  strip.position.set(0.09, 0.095, 0.056);
  strip.lookAt(0, 0, 0);
  closeup.add(strip);
  const bounds = new T.Box3().setFromObject(board);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 2);
  camera.position.set(0.105, 0.16, 0.043);
  camera.up.set(-1, 0, 0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  let half = 0;
  for (const x of [bounds.min.x, bounds.max.x])
    for (const y of [bounds.min.y, bounds.max.y])
      for (const z of [bounds.min.z, bounds.max.z]) {
        const v = new T.Vector3(x, y, z).applyMatrix4(
          camera.matrixWorldInverse,
        );
        half = Math.max(half, Math.abs(v.y), Math.abs(v.x) / 2.2);
      }
  camera.top = half * 1.05;
  camera.bottom = -camera.top;
  camera.right = camera.top * 2.2;
  camera.left = -camera.right;
  camera.updateProjectionMatrix();
  renderer.setSize(1144, 520, false);
  renderer.render(closeup, camera);
  const plate = document.createElement("canvas");
  plate.width = 1144;
  plate.height = 520;
  plate.getContext("2d").drawImage(canvas, 0, 0);
  renderer.setSize(2400, 1560, false);
  return plate;
}
const plate = capturePortBoard();
window.boardPlate = plate.toDataURL();
const screen = document.createElement("canvas");
workstation(screen, plate)(0);
const tx = new T.CanvasTexture(screen);
tx.colorSpace = T.SRGBColorSpace;
tx.anisotropy = 8;
const lcd = new T.MeshBasicMaterial({ map: tx, toneMapped: false });
const screenW = 0.267,
  screenH = 0.159;
const lcdSurface = new T.Mesh(new T.PlaneGeometry(screenW, screenH), lcd);
lcdSurface.position.set(0, 0.103, -0.10595);
bucket("display").add(lcdSurface);
// Key legends follow actual key centers and row spacing of the mechanical source.
const keyRows = new Map();
for (const k of root.children[15].children) {
  if (!/keycap/i.test(k.name)) continue;
  const box = new T.Box3().setFromObject(k),
    center = box.getCenter(new T.Vector3());
  const row = Math.round(center.z / 0.0085);
  if (!keyRows.has(row)) keyRows.set(row, []);
  keyRows.get(row).push({ x: center.x, z: center.z, y: box.max.y });
}
const layout = [
  "ESC 1 2 3 4 5 6 7 8 9 0 - = ←",
  "TAB Q W E R T Y U I O P [ ] \\",
  "CTRL A S D F G H J K L ; : ↵",
  "SHIFT Z X C V B N M , . / ↑ SHIFT",
  "◆ ALT ◇ — — ◇ ALT ← ↓ →",
];
[...keyRows]
  .sort((a, b) => a[0] - b[0])
  .forEach(([, keys], ri) => {
    const legends = (layout[ri] || "").split(" ");
    keys
      .sort((a, b) => a.x - b.x)
      .forEach((k, i) => {
        const label = legends[i];
        if (!label || label === "—") return;
        const c = document.createElement("canvas");
        c.width = 96;
        c.height = 48;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#e5e6e7";
        ctx.font = "500 35px Arial";
        ctx.textAlign = "center";
        ctx.fillText(label, 48, 37);
        const map = new T.CanvasTexture(c);
        map.colorSpace = T.SRGBColorSpace;
        map.anisotropy = 8;
        const mesh = new T.Mesh(
          new T.PlaneGeometry(0.01, 0.005),
          new T.MeshBasicMaterial({
            map,
            transparent: true,
            depthWrite: false,
            toneMapped: false,
          }),
        );
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(k.x, k.y + 0.00048, k.z);
        bucket("keyboard").add(mesh);
      });
  });
const smooth = (a, b, p) => {
  const t = Math.min(1, Math.max(0, (p - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const displayParts = ["bezel", "display", "lid"];
const plane = new T.Vector3();
const bounds = Object.entries(parts).map(([name, obj]) => {
  const box = new T.Box3().setFromObject(obj);
  const corners = [];
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z])
        corners.push(new T.Vector3(x, y, z));
  return { name, obj, corners };
});
const followCopper = await copperAssembly(parts.mainboard);
const photograph = inspectionLens(renderer, scene, 2400, 1560);
const drafting = new T.LineBasicMaterial({
  color: 0xa8b6b7,
  transparent: true,
  opacity: 0,
  depthWrite: false,
});
const outlines = [];
for (const name of [
  "deck",
  "base",
  "bezel",
  "lid",
  "display",
  "portsL",
  "portsR",
]) {
  for (const piece of [...parts[name].children]) {
    if (!piece.isMesh || piece === lcdSurface) continue;
    const drawing = new T.LineSegments(
      new T.EdgesGeometry(piece.geometry, 36),
      drafting,
    );
    drawing.visible = false;
    parts[name].add(drawing);
    outlines.push(drawing);
  }
}
const silverKey = new T.RectAreaLight(0xf4f7f7, 0, 0.09, 0.025);
const silverFill = new T.RectAreaLight(0xcfe0de, 0, 0.075, 0.028);
scene.add(silverKey, silverFill);
function render(p) {
  camera.up.set(0, 1, 0);
  sweep.value = -0.23 + 0.47 * smooth(0.015, 0.28, p);
  mask.value = smooth(0.686, 0.854, p);
  drafting.opacity =
    0.78 * smooth(0.53, 0.705, p) * (1 - smooth(0.735, 0.858, p));
  for (const lines of outlines) lines.visible = drafting.opacity > 0.002;
  // Open a lateral section through the populated face. The projected net and
  // its pad stay registered under the package removed by this cut.
  boardMask.value = 0.515 * smooth(0.89, 1.16, p);
  const observe = smooth(0.14, 0.91, p);
  lcd.color.setScalar(1 - 0.82 * smooth(0.34, 0.54, p));
  for (const obj of Object.values(parts)) {
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, 0, 0);
  }
  // Set the open angle about the original hinge axis before moving the display assembly.
  for (const key of displayParts) {
    const obj = parts[key],
      angle = -0.19 + 0.08 * observe;
    const hinge = new T.Vector3(0, 0, -0.104);
    obj.rotation.x = angle;
    obj.position.copy(hinge).sub(plane.copy(hinge).applyEuler(obj.rotation));
    obj.position.y += 0.077 * smooth(0.255, 0.55, p);
    obj.position.z -= 0.032 * smooth(0.26, 0.61, p);
  }
  parts.lid.position.z -= 0.045 * smooth(0.36, 0.68, p);
  parts.bezel.position.z += 0.024 * smooth(0.31, 0.57, p);
  function lift(names, y, z, x, start, end) {
    const s = smooth(start, end, p);
    for (const k of names) {
      parts[k].position.x += x * s;
      parts[k].position.y += y * s;
      parts[k].position.z += z * s;
    }
  }
  lift(["deck", "pad"], 0.092, -0.012, 0, 0.28, 0.57);
  lift(["keyboard", "oled"], 0.046, -0.004, 0, 0.36, 0.66);
  lift(["mainboard"], 0.023, 0.096, 0.009, 0.46, 0.75);
  const flip = -2.05 * smooth(0.6, 0.84, p),
    mid = new T.Vector3(0, -0.016, 0.061);
  parts.mainboard.rotation.x = flip;
  parts.mainboard.position
    .add(mid)
    .sub(plane.copy(mid).applyEuler(parts.mainboard.rotation));
  const inspect = smooth(0.63, 0.9, p);
  parts.mainboard.rotation.z = -0.12 * inspect;
  parts.mainboard.rotation.y = 0.14 * inspect - 0.29 * smooth(1.01, 1.32, p);
  lift(["portsL"], 0.019, 0, -0.036, 0.51, 0.77);
  lift(["portsR"], 0.019, 0, 0.036, 0.51, 0.77);
  lift(["batteryL"], -0.015, 0.032, -0.028, 0.54, 0.79);
  lift(["batteryR"], -0.015, 0.032, 0.028, 0.54, 0.79);
  lift(["io", "speaker", "hinge"], -0.015, -0.014, 0, 0.54, 0.8);
  lift(["base"], -0.071, 0, 0, 0.49, 0.82);
  for (const [name, obj] of Object.entries(parts))
    obj.visible = name === "mainboard" || mask.value < 0.997;
  // The machined frame opens first; the PCB, ports and battery packs retain
  // their different, assembly-specific release directions.
  parts.deck.rotation.z = 0.031 * smooth(0.32, 0.55, p);
  parts.portsL.rotation.y = -0.12 * smooth(0.51, 0.72, p);
  parts.portsR.rotation.y = 0.12 * smooth(0.51, 0.72, p);
  lcdSurface.visible = mask.value < 0.82;
  const contacts = followCopper(p);
  const a = smooth(0.02, 0.86, p);
  const dir = new T.Vector3(
    0.51 + 0.36 * a + 0.29 * Math.sin(Math.PI * smooth(0.19, 0.77, p)),
    0.31 + 0.39 * a,
    0.95 - 0.08 * a,
  ).normalize();
  const right = new T.Vector3().crossVectors(camera.up, dir).normalize(),
    up = new T.Vector3().crossVectors(dir, right);
  const points = bounds.flatMap(({ obj, corners }) => {
    obj.updateMatrixWorld();
    return corners.map((v) => v.clone().applyMatrix4(obj.matrixWorld));
  });
  const centerOf = (axis) => {
    const values = points.map((v) => v.dot(axis));
    return (Math.max(...values) + Math.min(...values)) * 0.5;
  };
  const focus = right
    .clone()
    .multiplyScalar(centerOf(right))
    .addScaledVector(up, centerOf(up))
    .addScaledVector(dir, centerOf(dir));
  const tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2)),
    margin = 1.065 - 0.014 * smooth(0.89, 1, p);
  const distance = Math.max(
    ...points.map((v) => {
      v.sub(focus);
      return (
        v.dot(dir) +
        margin *
          Math.max(
            Math.abs(v.dot(up)) / tan,
            Math.abs(v.dot(right)) / (tan * camera.aspect),
          )
      );
    }),
  );
  camera.position.copy(focus).addScaledVector(dir, distance);
  const macro = smooth(0.663, 0.94, p);
  const inspectionTarget = parts.mainboard.localToWorld(
    new T.Vector3(0.001, -0.013 - 0.025 * smooth(0.86, 1.26, p), 0.061),
  );
  const target = focus.clone().lerp(inspectionTarget, smooth(0.65, 0.882, p));
  const angle = smooth(0.87, 1.32, p);
  const boardRotation = parts.mainboard.getWorldQuaternion(new T.Quaternion());
  const probe = new T.Vector3(0.41 - angle * 0.79, -1.0 + angle * 0.12, 1.12)
    .normalize()
    .applyQuaternion(boardRotation);
  const heading = dir.clone().lerp(probe, macro).normalize();
  const focalDistance = Math.exp(
    T.MathUtils.lerp(
      Math.log(distance),
      Math.log(0.281 + 0.025 * angle),
      macro,
    ),
  );
  camera.position.copy(target).addScaledVector(heading, focalDistance);
  camera.up
    .lerp(new T.Vector3(0, -1, 0).applyQuaternion(boardRotation), macro)
    .normalize();
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const carrier = parts.mainboard;
  silverKey.position.copy(
    carrier.localToWorld(new T.Vector3(-0.08, -0.098, 0.086)),
  );
  silverFill.position.copy(
    carrier.localToWorld(new T.Vector3(0.08, -0.045, 0.132)),
  );
  silverKey.lookAt(inspectionTarget);
  silverFill.lookAt(inspectionTarget);
  silverKey.intensity = 21 * macro;
  silverFill.intensity = 14 * macro;
  const opticalFocus = focus
    .clone()
    .lerp(inspectionTarget, smooth(0.53, 0.76, p));
  const aperture =
    18 * smooth(0.46, 0.75, p) * (1 - 0.77 * smooth(0.89, 1.12, p));
  const ink = 0.81 * smooth(0.61, 0.73, p) * (1 - 0.98 * smooth(0.79, 0.96, p));
  photograph(camera, opticalFocus, aperture, ink);
  window.probeContacts = contacts?.map((v) => {
    carrier.localToWorld(v).project(camera);
    return [((1 + v.x) * 1200 - 400) / 1600, ((1 - v.y) * 780 - 96) / 1458].map(
      (n) => +n.toFixed(5),
    );
  });
  window.lcdQuad = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ].flatMap(([x, y]) => {
    const v = lcdSurface
      .localToWorld(new T.Vector3((x * screenW) / 2, (y * screenH) / 2, 0))
      .project(camera);
    return [((1 + v.x) * 1200 - 400) / 1600, ((1 - v.y) * 780 - 96) / 1458].map(
      (n) => +n.toFixed(7),
    );
  });
}
window.frameAt = render;
render(0);
window.studioReady = true;
