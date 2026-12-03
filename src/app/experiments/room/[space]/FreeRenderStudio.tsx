"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { PracticeAdapter } from "@/lib/experiments/practiceFiles";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import "./render-studio.css";

const objects = {
  box: ["立方体", "Box"], sphere: ["球体", "Sphere"], torus: ["圆环", "Torus"], cone: ["圆锥", "Cone"],
  knot: ["环面结", "Torus knot"], plane: ["平面", "Plane"], point: ["点光源", "Point light"],
  directional: ["定向光", "Directional light"], spot: ["聚光灯", "Spot light"], ambient: ["环境光", "Ambient light"],
} as const;
type Kind = keyof typeof objects;
type XYZ = [number, number, number];
type Element = {
  id: number; kind: Kind; position: XYZ; rotation: XYZ; scale: XYZ; color: string;
  material: "standard" | "unlit" | "wire"; texture: "none" | "checker" | "stripes";
  roughness: number; metalness: number; repeat: number; intensity: number;
};
type Setup = {
  elements: Element[]; eye: XYZ; target: XYZ; projection: "perspective" | "orthographic";
  fov: number; size: number; background: string; grid: boolean;
};
const geometry = {
  box: () => new T.BoxGeometry(1.8, 1.8, 1.8), sphere: () => new T.SphereGeometry(1, 36, 24),
  torus: () => new T.TorusGeometry(.85, .25, 24, 60), cone: () => new T.ConeGeometry(.85, 1.8, 36),
  knot: () => new T.TorusKnotGeometry(.7, .24, 100, 20), plane: () => new T.PlaneGeometry(2.3, 2.3),
};
type MeshKind = keyof typeof geometry;
const isMesh = (kind: Kind): kind is MeshKind => Object.hasOwn(geometry, kind);
function element(id: number, kind: Kind): Element {
  return { id, kind, position: isMesh(kind) ? [0, 1, 0] : [3, 5, 4], rotation: [0, 0, 0], scale: [1, 1, 1],
    color: isMesh(kind) ? "#5c9d84" : "#fff1d5", material: "standard", texture: "none",
    roughness: .42, metalness: 0, repeat: 2, intensity: kind === "point" || kind === "spot" ? 45 : 2 };
}
function defaults(): Setup {
  return { elements: [element(1, "box"), element(2, "directional")], eye: [5, 4, 8], target: [0, 1, 0],
    projection: "perspective", fov: 42, size: 7, background: "#243531", grid: true };
}
const within = (value: unknown, min: number, max: number) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
const vector = (value: unknown, min: number, max: number) => Array.isArray(value) && value.length === 3 && value.every(n => within(n, min, max));
const color = (value: unknown) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
function validate(value: unknown): value is Setup {
  const config = value as Setup | null;
  if (!config || !Array.isArray(config.elements) || config.elements.length > 20 ||
      !vector(config.eye, -200, 200) || !vector(config.target, -200, 200) || !["perspective", "orthographic"].includes(config.projection) ||
      !within(config.fov, 15, 100) || !within(config.size, 2, 40) || !color(config.background) || typeof config.grid !== "boolean") return false;
  const ids = new Set<number>();
  for (const item of config.elements) {
    if (!item || !Number.isSafeInteger(item.id) || !within(item.id, 1, 99999) || ids.has(item.id) || !Object.hasOwn(objects, item.kind) ||
        !vector(item.position, -40, 40) || !vector(item.rotation, -360, 360) || !vector(item.scale, .05, 10) || !color(item.color) ||
        !["standard", "unlit", "wire"].includes(item.material) || !["none", "checker", "stripes"].includes(item.texture) ||
        !within(item.roughness, 0, 1) || !within(item.metalness, 0, 1) || !within(item.repeat, 1, 12) || !within(item.intensity, 0, 150)) return false;
    ids.add(item.id);
  }
  return true;
}
function texture(style: Element["texture"], repeat: number) {
  if (style === "none") return null;
  const data = new Uint8Array(16 * 16 * 4);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const shade = ((style === "checker" ? Math.floor(y / 8) + Math.floor(x / 8) : Math.floor(x / 4)) % 2) ? 238 : 82;
    data.set([shade, shade, shade, 255], (y * 16 + x) * 4);
  }
  const map = new T.DataTexture(data, 16, 16);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.needsUpdate = true;
  return map;
}

export default function FreeRenderStudio({ language, active, observation, practice }: {
  language: RoomLanguage; active: boolean; observation: RefObject<Record<string, string>>; practice: RefObject<PracticeAdapter | null>;
}) {
  const en = language === "en", label = (zh: string, english: string) => en ? english : zh;
  const [setup, change] = useState(defaults);
  const [selected, select] = useState<number>(1);
  const [addKind, setAddKind] = useState<Kind>("sphere");
  const [failure, fail] = useState(false);
  const [draws, setDraws] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const sceneState = useRef(setup);
  const repaint = useRef<() => void>(() => {});
  const selectedItem = setup.elements.find(item => item.id === selected);
  function apply(next: Setup) {
    sceneState.current = next;
    change(next);
  }
  useEffect(() => {
    practice.current = {
      read: () => sceneState.current,
      restore(data) {
        if (!validate(data)) throw Error("Invalid scene");
        select(data.elements[0]?.id ?? 0);
        apply(data);
      },
      reset() { select(1); apply(defaults()); },
    };
    return () => { practice.current = null; };
  }, [practice]);

  useEffect(() => {
    if (!active || !host.current) return;
    const area = host.current;
    let renderer: T.WebGLRenderer;
    try { renderer = new T.WebGLRenderer({ antialias: true }); }
    catch { fail(true); return; }
    fail(false);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    const scene = new T.Scene();
    const rig = new T.Group();
    scene.add(rig);
    const perspective = new T.PerspectiveCamera(42, 1, .05, 180);
    const ortho = new T.OrthographicCamera(-4, 4, 4, -4, .05, 180);
    let camera: T.PerspectiveCamera | T.OrthographicCamera = perspective;
    let orbit: OrbitControls<T.PerspectiveCamera | T.OrthographicCamera> = new OrbitControls(camera, renderer.domElement);
    orbit.minDistance = .25;
    orbit.maxDistance = 120;
    orbit.minZoom = .05;
    orbit.maxZoom = 20;
    const canvas = renderer.domElement;
    canvas.setAttribute("aria-label", "WebGL scene");
    area.append(canvas);
    let previous: Setup | undefined;
    let frame = 0;
    let releases: (() => void)[] = [];
    function releaseRig() {
      for (const dispose of releases) dispose();
      releases = [];
      rig.clear();
    }
    function makeRig(config: Setup) {
      releaseRig();
      if (config.grid) {
        const grid = new T.GridHelper(32, 32, 0x879180, 0x4a635a);
        rig.add(grid);
        releases.push(() => { grid.geometry.dispose(); grid.material.dispose(); });
      }
      for (const row of config.elements) {
        if (isMesh(row.kind)) {
          const shape = geometry[row.kind]();
          const map = texture(row.texture, row.repeat);
          const material = row.material === "unlit" ? new T.MeshBasicMaterial({ color: row.color, map, side: T.DoubleSide })
            : new T.MeshStandardMaterial({ color: row.color, map, roughness: row.roughness, metalness: row.metalness, wireframe: row.material === "wire", side: T.DoubleSide });
          const model = new T.Mesh(shape, material);
          model.position.fromArray(row.position);
          model.rotation.set(...row.rotation.map(T.MathUtils.degToRad) as XYZ);
          model.scale.fromArray(row.scale);
          rig.add(model);
          releases.push(() => { shape.dispose(); material.dispose(); map?.dispose(); });
        } else {
          const lamp = row.kind === "point" ? new T.PointLight(row.color, row.intensity)
            : row.kind === "spot" ? new T.SpotLight(row.color, row.intensity, 0, .52, .3)
            : row.kind === "directional" ? new T.DirectionalLight(row.color, row.intensity) : new T.AmbientLight(row.color, row.intensity);
          lamp.position.fromArray(row.position);
          if (lamp instanceof T.DirectionalLight || lamp instanceof T.SpotLight) {
            lamp.target.position.copy(lamp.position).add(new T.Vector3(0, -1, 0).applyEuler(
              new T.Euler(...row.rotation.map(T.MathUtils.degToRad) as XYZ)));
            if (row.rotation.every(v => v === 0)) lamp.target.position.set(0, 1, 0);
            rig.add(lamp.target);
          }
          rig.add(lamp);
          releases.push(() => lamp.dispose());
        }
      }
    }
    function draw() {
      frame = 0;
      const { clientWidth: width, clientHeight: height } = area;
      if (!width || !height) return;
      const config = sceneState.current;
      if (config !== previous) {
        if (!previous || previous.elements !== config.elements || previous.grid !== config.grid) makeRig(config);
        scene.background = new T.Color(config.background);
        const nextCamera = config.projection === "perspective" ? perspective : ortho;
        if (camera !== nextCamera) {
          orbit.dispose();
          camera = nextCamera;
          orbit = new OrbitControls(camera, canvas);
          orbit.minDistance = .25; orbit.maxDistance = 120;
          orbit.minZoom = .05; orbit.maxZoom = 20;
          orbit.addEventListener("change", schedule);
          orbit.addEventListener("end", rememberOrbit);
        }
        if (previous?.eye !== config.eye || previous?.target !== config.target || previous?.projection !== config.projection) {
          camera.position.fromArray(config.eye);
          orbit.target.fromArray(config.target);
          if (camera.position.distanceToSquared(orbit.target) < .001) camera.position.z += .25;
          orbit.update();
        }
        previous = config;
      }
      const aspect = width / height;
      perspective.aspect = aspect; perspective.fov = config.fov;
      const half = config.size * .5;
      ortho.left = -half * aspect; ortho.right = half * aspect; ortho.top = half; ortho.bottom = -half;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      renderer.render(scene, camera);
      setDraws(renderer.info.render.calls);
      observation.current = { status: "WebGL2 scene", draws: String(renderer.info.render.calls),
        camera: JSON.stringify(camera.position.toArray()), projection: config.projection,
        surface: JSON.stringify(config.elements.map(({ kind, position, rotation, scale }) => ({ kind, position, rotation, scale }))).slice(0, 2500) };
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(draw); }
    function rememberOrbit() {
      const config = sceneState.current;
      const size = camera === ortho ? T.MathUtils.clamp(config.size / ortho.zoom, 2, 40) : config.size;
      ortho.zoom = 1;
      apply({ ...config, size, eye: camera.position.toArray(), target: orbit.target.toArray() });
    }
    orbit.addEventListener("change", schedule);
    orbit.addEventListener("end", rememberOrbit);
    const observer = new ResizeObserver(schedule);
    observer.observe(area);
    repaint.current = schedule;
    schedule();
    return () => {
      repaint.current = () => {};
      cancelAnimationFrame(frame); observer.disconnect(); orbit.dispose();
      releaseRig(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    };
  }, [active, observation]);
  useEffect(() => { repaint.current(); }, [setup]);

  function patchElement(patch: Partial<Element>) {
    apply({ ...setup, elements: setup.elements.map(item => item.id === selected ? { ...item, ...patch } : item) });
  }
  function remove(id: number) {
    const elements = setup.elements.filter(item => item.id !== id);
    select(elements[0]?.id ?? 0);
    apply({ ...setup, elements });
  }
  const number = (title: string, value: number, min: number, max: number, step: number, set: (n: number) => void) =>
    <label>{title}<input type="number" min={min} max={max} step={step} value={Number(value.toFixed(3))}
      onChange={event => { const n = event.currentTarget.valueAsNumber; if (within(n, min, max)) set(n); }} /></label>;
  function axes(title: string, value: XYZ, min: number, max: number, step: number, set: (v: XYZ) => void) {
    return <fieldset><legend>{title}</legend>{(["X", "Y", "Z"] as const).map((axis, index) => <div key={axis}>
      {number(`${title} ${axis}`, value[index], min, max, step, n => { const next: XYZ = [...value]; next[index] = n; set(next); })}
    </div>)}</fieldset>;
  }
  const name = (kind: Kind) => objects[kind][en ? 1 : 0];
  return <section className="render-studio render-advanced free-render-studio" data-render-advanced="free" data-free-render>
    <div className="render-advanced-visual">
      <div className="render-stage-label"><span>{label("实时 WebGL2", "Live WebGL2")}</span>
        <output data-free-scene-count>{setup.elements.length} {label("个对象", "objects")} · {draws} {label("次绘制", "draw calls")}</output></div>
      <div className="render-live-comparison"><div className="render-advanced-canvas" ref={host} />
        {failure && <p role="alert">{label("当前设备无法开启 WebGL2。", "WebGL2 is unavailable on this device.")}</p>}</div>
    </div>
    <aside>
      <h2>{label("场景编辑", "Scene editor")}</h2>
      <div className="render-advanced-actions">
        <select aria-label={label("新增类型", "Object type")} value={addKind} onChange={e => setAddKind(e.target.value as Kind)}>
          {(Object.keys(objects) as Kind[]).map(kind => <option key={kind} value={kind}>{name(kind)}</option>)}</select>
        <button type="button" disabled={setup.elements.length >= 20} onClick={() => {
          const id = Math.max(0, ...setup.elements.map(item => item.id)) + 1;
          if (id > 99999) return;
          const entry = element(id, addKind);
          if (isMesh(addKind)) entry.position[0] = (setup.elements.filter(item => isMesh(item.kind)).length % 7) * .7;
          select(id); apply({ ...setup, elements: [...setup.elements, entry] });
        }}>{label("添加", "Add object")}</button>
      </div>
      <label>{label("当前对象", "Scene object")}<select aria-label={label("当前对象", "Scene object")} value={selected} onChange={e => select(Number(e.target.value))}>
        {setup.elements.length === 0 && <option value={0}>—</option>}
        {setup.elements.map(item => <option key={item.id} value={item.id}>{name(item.kind)} · {item.id}</option>)}</select></label>
      <div className="render-advanced-actions">
        <button type="button" disabled={!selectedItem} onClick={() => remove(selected)}>{label("删除所选", "Delete selected")}</button>
        <button type="button" disabled={!setup.elements.length} onClick={() => { select(0); apply({ ...setup, elements: [] }); }}>{label("清空对象", "Clear scene objects")}</button>
      </div>
      {selectedItem && <details open key={selectedItem.id}>
        <summary>{label("对象属性", "Object properties")}</summary>
        {selectedItem.kind !== "ambient" && axes(label("位置", "Position"), selectedItem.position, -40, 40, .1, position => patchElement({ position }))}
        {selectedItem.kind !== "ambient" && selectedItem.kind !== "point" && axes(label("旋转", "Rotation"), selectedItem.rotation, -360, 360, 1, rotation => patchElement({ rotation }))}
        {isMesh(selectedItem.kind) && axes(label("缩放", "Scale"), selectedItem.scale, .05, 10, .05, scale => patchElement({ scale }))}
        <label>{label("颜色", "Color")}<input type="color" value={selectedItem.color} onChange={e => patchElement({ color: e.target.value })} /></label>
        {isMesh(selectedItem.kind) ? <>
          <label>{label("材质", "Material")}<select aria-label={label("材质", "Material")} value={selectedItem.material} onChange={e => patchElement({ material: e.target.value as Element["material"] })}>
            <option value="standard">{label("受光材质", "Lit surface")}</option><option value="unlit">{label("常亮材质", "Unlit")}</option><option value="wire">{label("线框", "Wireframe")}</option></select></label>
          {selectedItem.material !== "unlit" && number(label("粗糙度", "Roughness"), selectedItem.roughness, 0, 1, .02, roughness => patchElement({ roughness }))}
          {selectedItem.material !== "unlit" && number(label("金属度", "Metalness"), selectedItem.metalness, 0, 1, .02, metalness => patchElement({ metalness }))}
          <label>{label("纹理", "Texture")}<select aria-label={label("纹理", "Texture")} value={selectedItem.texture} onChange={e => patchElement({ texture: e.target.value as Element["texture"] })}>
            <option value="none">{label("无", "None")}</option><option value="checker">{label("棋盘", "Checker")}</option><option value="stripes">{label("条纹", "Stripes")}</option></select></label>
          {selectedItem.texture !== "none" && number(label("纹理重复", "Texture repeat"), selectedItem.repeat, 1, 12, 1, repeat => patchElement({ repeat }))}
        </> : number(label("光照强度", "Light intensity"), selectedItem.intensity, 0, 150, .1, intensity => patchElement({ intensity }))}
      </details>}
      <details><summary>{label("相机与背景", "Camera and background")}</summary>
        <label>{label("投影", "Projection")}<select aria-label={label("投影", "Projection")} value={setup.projection} onChange={e => apply({ ...setup, projection: e.target.value as Setup["projection"] })}>
          <option value="perspective">{label("透视", "Perspective")}</option><option value="orthographic">{label("正交", "Orthographic")}</option></select></label>
        {setup.projection === "perspective" ? number(label("视角", "Field of view"), setup.fov, 15, 100, 1, fov => apply({ ...setup, fov }))
          : number(label("视野高度", "View height"), setup.size, 2, 40, .5, size => apply({ ...setup, size }))}
        {axes(label("相机位置", "Camera position"), setup.eye, -200, 200, .1, eye => apply({ ...setup, eye }))}
        {axes(label("观察目标", "View target"), setup.target, -200, 200, .1, target => apply({ ...setup, target }))}
        <label>{label("背景色", "Background color")}<input type="color" value={setup.background} onChange={e => apply({ ...setup, background: e.target.value })} /></label>
        <label><input type="checkbox" checked={setup.grid} onChange={e => apply({ ...setup, grid: e.target.checked })} />{label("地面网格", "Ground grid")}</label>
      </details>
    </aside>
  </section>;
}
