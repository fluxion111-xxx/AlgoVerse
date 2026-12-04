import * as T from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { kleinBottle } from "/workbench.js";
const canvas = document.querySelector("canvas");
const renderer = new T.WebGLRenderer({
  canvas,
  alpha: true,
  antialias: true,
  preserveDrawingBuffer: true,
});
renderer.setSize(1700, 1350, false);
renderer.setClearColor(0, 0);
renderer.toneMapping = T.ACESFilmicToneMapping;
const scene = new T.Scene(),
  release = [];
const controller = kleinBottle({ scene, release });
const segments = 80;
const reading = controller.update({
  first: 100,
  second: segments,
  toggle: false,
});
const solid = scene.children.find((o) => o.isMesh);
const geometry = solid.geometry;
scene.clear();
scene.background = null;
scene.environment = await new HDRLoader().loadAsync("/studio.hdr");
scene.environment.mapping = T.EquirectangularReflectionMapping;
scene.environmentRotation.y = 2.7;
scene.environmentIntensity = 1.05;
solid.clear();
solid.material = new T.MeshPhysicalMaterial({
  color: 0xa4a5a6,
  metalness: 0.94,
  roughness: 0.26,
  side: T.DoubleSide,
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
});
solid.position.set(0, 0, 0);
scene.add(solid);
const pos = geometry.attributes.position,
  curves = [];
for (let v = 0; v <= 2 * segments; v += 3) {
  const points = [];
  for (let u = 0; u <= segments; u++) {
    points.push(
      new T.Vector3().fromBufferAttribute(pos, v * (segments + 1) + u),
    );
  }
  curves.push(points);
}
for (let u = 0; u <= segments; u += 4) {
  const points = [];
  for (let v = 0; v <= 2 * segments; v++) {
    points.push(
      new T.Vector3().fromBufferAttribute(pos, v * (segments + 1) + u),
    );
  }
  curves.push(points);
}
const lines = [];
for (const curve of curves)
  for (let i = 1; i < curve.length; i++) lines.push(curve[i - 1], curve[i]);
solid.add(
  new T.LineSegments(
    new T.BufferGeometry().setFromPoints(lines),
    new T.LineBasicMaterial({
      color: 0x1c1d1f,
      transparent: true,
      opacity: 0.52,
    }),
  ),
);
solid.rotation.set(-1.12, -0.22, -0.62, "ZXY");
const key = new T.DirectionalLight(0xffffff, 2);
key.position.set(-3, 5, 4);
scene.add(key);
const edge = new T.DirectionalLight(0xffffff, 1.8);
edge.position.set(2, 2, -3);
scene.add(edge);
const b = new T.Box3().setFromObject(solid, true),
  s = b.getSize(new T.Vector3()),
  c = b.getCenter(new T.Vector3());
const half = Math.max(s.y * 0.54, (s.x * 0.54 * 1350) / 1700);
const cam = new T.OrthographicCamera(
  (-half * 1700) / 1350,
  (half * 1700) / 1350,
  half,
  -half,
  0.1,
  30,
);
cam.position.copy(c).add(new T.Vector3(0, 0, 8));
cam.lookAt(c);
renderer.render(scene, cam);
window.reading = reading;
window.studioReady = true;
