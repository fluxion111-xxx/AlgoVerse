"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import { renderClassrooms } from "@/lib/experiments/renderClassrooms";
import "./render-studio.css";

const names = {
  "render-indexed-mesh": "mesh", "render-cull-triangle": "winding", "render-alpha-composition": "blend",
  "render-metal-surface": "metal", "render-load-gltf": "model", "render-bezier-controls": "curve",
} as const;
type StudioMode = typeof names[keyof typeof names];
const defaults = { amount: 50, second: 35, alternate: false, option: false, node: "" };
type Setup = typeof defaults;
type Model = THREE.Group;

function vertexMarker(letter: string, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 48;
  const context = canvas.getContext("2d")!;
  context.fillStyle = color;
  context.beginPath(); context.arc(24,24,21,0,Math.PI*2); context.fill();
  const sans = getComputedStyle(document.documentElement).getPropertyValue("--av-font-sans");
  context.fillStyle = "#202423"; context.font = `600 24px ${sans}`; context.textAlign = "center"; context.textBaseline = "middle";
  context.fillText(letter,24,24);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map:texture, depthTest:false }));
  sprite.scale.setScalar(.32);
  return sprite;
}

function build(mode: StudioMode, setup: Setup, model?: Model) {
  const stage = new THREE.Group();
  const readings: Record<string, number | boolean | string> = {};
  const basic = (color: number, props?: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ color, ...props });
  if (mode === "mesh") {
    const n = 2 + Math.round(setup.amount / 5);
    const geometry = setup.alternate ? new THREE.BoxGeometry(2.8, 2.3, 2, Math.ceil(n / 3), Math.ceil(n / 3), Math.ceil(n / 3))
      : new THREE.SphereGeometry(1.6, n * 2, n);
    const surface = new THREE.MeshStandardMaterial({ color: 0x72a8a2, roughness: 0.77, flatShading: true });
    stage.add(new THREE.Mesh(geometry, surface));
    if (!setup.option) {
      const wire = new THREE.LineSegments(new THREE.WireframeGeometry(geometry), new THREE.LineBasicMaterial({color: 0x203033}));
      wire.scale.setScalar(1.001);
      stage.add(wire);
    }
    Object.assign(readings, { vertices: geometry.attributes.position.count, triangles: geometry.index!.count / 3 });
  } else if (mode === "winding") {
    const vertices = [
      new THREE.Vector3(-1.8, -1, 0), new THREE.Vector3(1.8, -1, 0), new THREE.Vector3(0, 1.35, 0),
    ];
    const geometry = new THREE.BufferGeometry().setFromPoints(vertices);
    const order = setup.alternate ? [0, 2, 1] : [0, 1, 2];
    geometry.setIndex(order);
    stage.add(new THREE.Mesh(geometry, basic(0xf0ac75, { side: setup.option ? THREE.DoubleSide : THREE.FrontSide })));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({color: 0xdfd9cd}));
    stage.add(edges);
    const colors = ["#dabb83", "#8ac4bc", "#f0d4b6"];
    vertices.forEach((vertex, index) => {
      const marker = vertexMarker("ABC"[index], colors[index]);
      marker.position.copy(vertex).multiplyScalar(1.14);
      stage.add(marker);
    });
    order.forEach((from, index) => {
      const to = order[(index + 1) % order.length];
      const start = vertices[from].clone().lerp(vertices[to], .24).setZ(.047);
      const direction = vertices[to].clone().sub(vertices[from]).normalize();
      stage.add(new THREE.ArrowHelper(direction,start,vertices[from].distanceTo(vertices[to])*.43,colors[from],.21,.12));
    });
    stage.rotation.y = (setup.amount - 50) * Math.PI / 60;
    Object.assign(readings, { winding: setup.alternate ? "A → C → B" : "A → B → C", culling: !setup.option });
  } else if (mode === "blend") {
    const geometry = new THREE.PlaneGeometry(2.6, 2.6);
    const opacity = setup.amount / 100;
    const layers = [new THREE.Mesh(geometry, basic(0xdd7754, {transparent:true, opacity, depthWrite:false, side:THREE.DoubleSide})),
      new THREE.Mesh(geometry, basic(0x69b7ab, {transparent:true, opacity:setup.second / 100, depthWrite:false, side:THREE.DoubleSide}))];
    layers.forEach((mesh,index) => {
      mesh.position.set(index ? .58 : -.58, index ? .25 : -.25, index ? -.1 : .1);
      mesh.renderOrder = index === Number(setup.alternate) ? 1 : 2;
      stage.add(mesh);
    });
    Object.assign(readings, { frontAlpha: opacity, backAlpha: setup.second / 100, order: setup.alternate ? "B → A" : "A → B" });
  } else if (mode === "metal") {
    const material = new THREE.MeshStandardMaterial({ color: 0xd7ab7d, roughness: Math.max(.03, setup.amount / 100), metalness: setup.second / 100 });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(1.55, 64, 40), material);
    sphere.position.y = .1;
    stage.add(sphere);
    Object.assign(readings, { roughness: material.roughness, metalness: material.metalness });
  } else if (mode === "model") {
    if (model) {
      const copy = model.clone(true);
      let triangles = 0;
      let meshes = 0;
      copy.traverseVisible(object => {
        if (object.name === "Roof" && setup.alternate) { object.visible = false; return; }
        if (object instanceof THREE.Mesh) {
          meshes++;
          triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
        }
      });
      stage.add(copy);
      Object.assign(readings, { meshes, triangles, roof: !setup.alternate });
      const selected = setup.node ? copy.getObjectByName(setup.node) : undefined;
      if (selected?.visible) {
        const outline = new THREE.BoxHelper(selected, 0xe9bd7c);
        outline.name = "selected-node-outline";
        stage.add(outline);
        Object.assign(readings, { selectedNode: selected.name, nodePosition: selected.position.toArray().map(value => value.toFixed(2)).join(", ") });
      }
    }
  } else {
    const points = [[-2,-1.25], [-1,(setup.amount - 35) / 24], [1,(setup.second - 25) / 18], [2,-.75]].map(([x,y]) => new THREE.Vector3(x,y,0));
    const curve = new THREE.CubicBezierCurve3(points[0],points[1],points[2],points[3]);
    stage.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x898d8c})));
    stage.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(64)),new THREE.LineBasicMaterial({color:0xeeb17d})));
    stage.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(points),new THREE.PointsMaterial({color:0xd7eeeb,size:.13})));
    const half = curve.getPoint(.5);
    Object.assign(readings, { xHalf: half.x, yHalf: Number(half.y.toFixed(3)) });
  }
  return { stage, readings };
}

function dispose(group: THREE.Object3D) {
  group.traverse(object => {
    if (object instanceof THREE.Sprite) object.material.map?.dispose();
    const drawing = object as THREE.Mesh;
    drawing.geometry?.dispose();
    for (const material of [drawing.material].flat().filter(Boolean)) material.dispose();
  });
}

const readLabels: Record<string, readonly [string, string]> = {
  vertices: ["顶点", "Vertices"], triangles: ["三角形", "Triangles"], winding: ["绕序", "Winding"], culling: ["剔除", "Culling"],
  frontAlpha: ["A 透明度", "A opacity"], backAlpha: ["B 透明度", "B opacity"], order: ["先后", "Order"],
  roughness: ["粗糙度", "Roughness"], metalness: ["金属度", "Metalness"], meshes: ["可见网格", "Visible meshes"], roof: ["屋顶", "Roof"],
  xHalf: ["曲线中点 X", "Curve X at 0.5"], yHalf: ["曲线中点 Y", "Curve Y at 0.5"],
  selectedNode: ["选中节点", "Selected node"], nodePosition: ["局部坐标", "Local position"],
};

export default function RenderStudio({ lesson, language, observation, active }: {
  lesson?: string; language: RoomLanguage; observation: RefObject<Record<string, string>>; active: boolean;
}) {
  const mode = (lesson && names[lesson as keyof typeof names]) || "mesh";
  const en = language === "en";
  const meta = renderClassrooms.find(item => item.id === lesson);
  const [setup, setSetup] = useState(defaults);
  const [rotation, setRotation] = useState<[number,number]>([0,0]);
  const [zoom, setZoom] = useState(1);
  const [model, setModel] = useState<Model>();
  const [error, setError] = useState<"webgl" | "asset">();
  const [readings, setReadings] = useState<Record<string, number | boolean | string>>({});
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<{renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera}>(null);
  const drag = useRef<{ x:number; y:number }>(null);
  useEffect(() => {
    if (!canvas.current) return;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas:canvas.current, antialias:true, preserveDrawingBuffer:true }); }
    catch { setError("webgl"); return; }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x202625);
    const camera = new THREE.PerspectiveCamera(39, 1, .1, 100);
    const sun = new THREE.DirectionalLight(0xffffff, 2.6);
    sun.position.set(-3, 6, 4);
    scene.add(sun, new THREE.HemisphereLight(0xf4f4f4,0x454b47,1.8));
    let lighting: THREE.WebGLRenderTarget | undefined;
    if (mode === "metal") {
      const source = new THREE.Scene();
      source.background = new THREE.Color(0x444749);
      for (const [x, y, z] of [[-4, 3, 4], [4, 2, 2], [0, 5, -4]]) {
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 2.6),new THREE.MeshBasicMaterial({color:0xfff2dd, side:THREE.DoubleSide}));
        panel.position.set(x,y,z);
        panel.lookAt(0,0,0);
        source.add(panel);
      }
      const pmrem = new THREE.PMREMGenerator(renderer);
      lighting = pmrem.fromScene(source, 0, .1, 30, {size:128});
      scene.environment = lighting.texture;
      pmrem.dispose();
      dispose(source);
    }
    engine.current = { renderer, scene, camera };
    return () => { engine.current = null; lighting?.dispose(); renderer.dispose(); };
  }, [mode]);
  useEffect(() => {
    if (mode !== "model") return;
    let departed = false;
    let asset: Model | undefined;
    new GLTFLoader().load("/professional/camera-lab/pavilion.gltf", result => {
      asset = result.scene;
      if (departed) { dispose(asset); return; }
      setModel(asset);
    }, undefined, () => { if (!departed) setError("asset"); });
    return () => { departed = true; if (asset) dispose(asset); };
  }, [mode]);
  useEffect(() => {
    const current = engine.current, element = canvas.current;
    if (!active || !current || !element) return;
    const { renderer, scene, camera } = current;
    const { stage, readings } = build(mode, setup, model);
    scene.add(stage);
    function draw() {
      if (!element?.clientWidth || !element.clientHeight) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
      renderer.setSize(element.clientWidth, element.clientHeight, false);
      camera.aspect = element.clientWidth / element.clientHeight;
      camera.fov = Math.max(39, Math.min(70, 47 / camera.aspect));
      camera.updateProjectionMatrix();
      const angle = rotation[0] + (mode === "model" || mode === "mesh" ? .42 : 0);
      const height = rotation[1] + (mode === "model" ? .22 : 0);
      const distance = (mode === "model" ? 8.5 : 7) / zoom;
      camera.position.set(Math.sin(angle) * Math.cos(height) * distance, Math.sin(height) * distance, Math.cos(angle) * Math.cos(height) * distance);
      camera.lookAt(0,0,0);
      renderer.render(scene, camera);
      observation.current = { status:"rendered", lesson:lesson ?? "", projection:JSON.stringify({mode, camera:camera.position.toArray(), ...readings}), viewport:JSON.stringify([element.width,element.height]) };
    }
    draw();
    setReadings(readings);
    const size = new ResizeObserver(draw);
    size.observe(element);
    return () => {
      size.disconnect(); scene.remove(stage);
      if (mode !== "model") dispose(stage);
      else (stage.getObjectByName("selected-node-outline") as THREE.BoxHelper | undefined)?.dispose();
    };
  }, [active, lesson, mode, model, observation, rotation, setup, zoom]);
  function range(label: string, item: "amount" | "second") {
    return <label>{label}<input type="range" min={0} max={100} value={setup[item]} onChange={event => setSetup({...setup,[item]:event.target.valueAsNumber})} /></label>;
  }
  function toggle(label: string, item: "alternate" | "option") {
    return <label><input type="checkbox" checked={setup[item]} onChange={event => setSetup({...setup,[item]:event.target.checked})} />{label}</label>;
  }
  return <section className="render-studio" data-render-studio={mode}>
    <div className="render-studio-stage">
      <canvas ref={canvas} aria-label={en ? "Interactive WebGL canvas" : "交互渲染画布"} tabIndex={0}
        onPointerDown={event => {event.currentTarget.setPointerCapture(event.pointerId);drag.current = {x:event.clientX,y:event.clientY};}}
        onPointerMove={event => {
          const last = drag.current;
          if (!last) return;
          const dx = event.clientX-last.x, dy = event.clientY-last.y;
          setRotation(([x,y])=>[x+dx*.009,THREE.MathUtils.clamp(y+dy*.008,-1.3,1.3)]);
          drag.current = {x:event.clientX,y:event.clientY};
        }} onLostPointerCapture={() => {drag.current = null;}}
        onKeyDown={event => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            setRotation(([x,y])=>[x+(event.key === "ArrowRight" ? .1 : -.1),y]);
          }
        }} />
      {error && <p role="alert">{error === "webgl" ? (en ? "WebGL could not start." : "当前浏览器无法启动 WebGL。")
        : (en ? "The local model could not load." : "本地模型加载失败。")}</p>}
    </div>
    <aside>
      <h2>{en ? meta?.english : meta?.title}</h2>
      <p>{en ? meta?.englishDescription : meta?.description}</p>
      {mode === "mesh" && <>{range(en ? "Subdivision" : "网格细分","amount")}{toggle(en ? "Use a cube" : "使用立方体","alternate")}{toggle(en ? "Hide wireframe" : "隐藏线框","option")}</>}
      {mode === "winding" && <>{range(en ? "Triangle angle" : "三角形角度","amount")}{toggle(en ? "Reverse winding" : "反转绕序","alternate")}{toggle(en ? "Show both faces" : "显示两面","option")}</>}
      {mode === "blend" && <>{range(en ? "Layer A opacity" : "A 层透明度","amount")}{range(en ? "Layer B opacity" : "B 层透明度","second")}{toggle(en ? "Reverse draw order" : "交换绘制顺序","alternate")}</>}
      {mode === "metal" && <>{range(en ? "Roughness" : "粗糙度","amount")}{range(en ? "Metalness" : "金属度","second")}</>}
      {mode === "model" && <>{toggle(en ? "Hide the roof node" : "隐藏屋顶节点","alternate")}
        {model && <label>{en ? "Inspect a node" : "检查节点"}<select value={setup.node} onChange={event=>setSetup({...setup,node:event.target.value})}>
          <option value="">{en ? "None" : "选择节点"}</option>
          {model.getObjectByName("Pavilion")?.children.map(node => <option key={node.uuid} value={node.name}>{node.name.replaceAll("_", " ")}</option>)}
        </select></label>}
        {!model && !error && <p role="status">{en ? "Loading model…" : "正在加载模型…"}</p>}</>}
      {mode === "curve" && <>{range(en ? "First control point" : "第一个控制点","amount")}{range(en ? "Second control point" : "第二个控制点","second")}</>}
      <label>{en ? "Zoom" : "缩放"}<input type="range" min={.65} max={1.5} step={.05} value={zoom} onChange={event=>setZoom(event.target.valueAsNumber)} /></label>
      <dl>{Object.entries(readings).map(([name,value])=><div key={name} data-render-reading={name}><dt>{readLabels[name]?.[en ? 1 : 0]}</dt><dd>{typeof value === "boolean" ? value ? (en ? "On" : "开") : (en ? "Off" : "关") : value}</dd></div>)}</dl>
      <button type="button" onClick={()=>{setSetup(defaults);setRotation([0,0]);setZoom(1);}}>{en ? "Reset scene" : "重置场景"}</button>
    </aside>
  </section>;
}
