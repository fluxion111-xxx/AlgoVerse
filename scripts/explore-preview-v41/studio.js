// Offline product photography of the MNT Reform Next mechanical integration, 2024-09.
// The project URL, covered source and modification notices accompany the rendered frames.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";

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
renderer.toneMappingExposure = 1.02;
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
    return material("aluminum", 0x717477, 0.86, 0.37);
  if (type === "display") return material("lcd", 0x343538, 0.68, 0.27);
  if (type === "keyboard" && /keycap|keyswitch|kailh|choc/i.test(name))
    return material("keys", 0x191a1c, 0.09, 0.39);
  if (/glass/i.test(name)) return material("etched", 0x464849, 0.35, 0.48);
  if (/bateria|18650/i.test(name))
    return material("cells", 0x5a5b5d, 0.74, 0.29);
  if (/_PCB| PCB/i.test(name)) return material("pcb", 0x26302c, 0.36, 0.48);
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
  const mesh = new T.Mesh(merged, m);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  bucket(type).add(mesh);
  geo.forEach((g) => g.dispose());
}
// Apply real-time calculated escape-time pixels to the active area of the original LCD.
function displayProgram() {
  const c = document.createElement("canvas");
  c.width = 1320;
  c.height = 825;
  const ctx = c.getContext("2d"),
    im = ctx.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++) {
      const a = -0.7453 + (x - c.width * 0.47) * 0.000014,
        b = 0.1127 + (y - c.height * 0.49) * 0.000014;
      let re = 0,
        ii = 0,
        n = 0;
      while (n < 148 && re * re + ii * ii <= 4) {
        const next = re * re - ii * ii + a;
        ii = 2 * re * ii + b;
        re = next;
        n++;
      }
      const smooth =
        n < 148
          ? n + 1 - Math.log2(Math.log2(Math.max(2, re * re + ii * ii)) * 0.5)
          : 0;
      const metal =
        n === 148
          ? 8
          : Math.min(
              224,
              17 + smooth * 1.1 + (Math.cos(smooth * 0.37) + 1) * 32,
            );
      const v = Math.round(metal * 0.93);
      im.data.set([v, v, v, 255], 4 * (y * c.width + x));
    }
  ctx.putImageData(im, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, 280);
  g.addColorStop(0, "#090909c0");
  g.addColorStop(1, "#09090900");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, 280);
  ctx.fillStyle = "#eaeaea";
  ctx.font = "500 35px Arial";
  ctx.fillText("AlgoVerse", 42, 65);
  ctx.fillStyle = "#b5b5b5";
  ctx.font = "20px Consolas";
  ctx.fillText("z = z² + c", 44, 102);
  ctx.fillStyle = "#111111c9";
  ctx.fillRect(0, c.height - 49, c.width, 49);
  ctx.fillStyle = "#d9d9d9";
  ctx.font = "19px Consolas";
  ctx.fillText("MANDELBROT   /   ESCAPE TIME", 37, c.height - 17);
  ctx.fillText("MAX ITER  148", c.width - 200, c.height - 17);
  const tx = new T.CanvasTexture(c);
  tx.colorSpace = T.SRGBColorSpace;
  tx.anisotropy = 8;
  const tile = new T.Mesh(
    new T.PlaneGeometry(0.276, 0.165),
    new T.MeshBasicMaterial({ map: tx, toneMapped: false }),
  );
  tile.position.set(0, 0.103, -0.10595);
  bucket("display").add(tile);
  return tile.material;
}
const lcd = displayProgram();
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
        ctx.font = "600 36px Arial";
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
function render(p) {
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
  lift(["portsL"], 0.019, 0, -0.036, 0.51, 0.77);
  lift(["portsR"], 0.019, 0, 0.036, 0.51, 0.77);
  lift(["batteryL"], -0.015, 0.032, -0.028, 0.54, 0.79);
  lift(["batteryR"], -0.015, 0.032, 0.028, 0.54, 0.79);
  lift(["io", "speaker", "hinge"], -0.015, -0.014, 0, 0.54, 0.8);
  lift(["base"], -0.071, 0, 0, 0.49, 0.82);
  const a = smooth(0.02, 0.86, p);
  const dir = new T.Vector3(
    0.51 + 0.36 * a + 0.022 * p,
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
  camera.lookAt(focus);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}
window.frameAt = render;
render(0);
window.studioReady = true;
