"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { advancedGraphics, type AdvancedGraphicsMode, type GraphicsText } from "@/lib/experiments/advancedGraphics";
import { researchCatalog, type ResearchMode } from "@/lib/experiments/researchGraphics";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import { createGraphicsScene, createGraphicsSceneFromBuilder, fragmentColor, vertexDisplacement, type GraphicsBuilder, type GraphicsMode, type GraphicsReadings, type GraphicsSettings } from "./graphicsScenes";
import "./render-studio.css";

type WorkbenchMode = GraphicsMode | ResearchMode;
const catalog = { ...advancedGraphics, ...researchCatalog };
const origins: Record<WorkbenchMode, [number, number, number]> = {
  shadows:[6,6,10], coating:[0,4.6,12], particles:[9,6,14], terrain:[11,10,15], ocean:[3.6,3.2,8],
  skeleton:[.6,4.1,10.5], shader:[8,6.8,10.5], bloom:[.5,5,13], reflection:[5,4,9], instancing:[10,10,13], exposure:[.7,4.8,13], free:[5,4.3,8],
  path:[0,2.7,10], occlusion:[7,6,12], focus:[.2,2.8,10.7], ssr:[5.8,5.2,9.2], antialias:[.8,3.8,10.8],
  lod:[1.2,5.5,12], iso:[4.8,3.2,8.1], compute:[8,6,12], cloud:[7.2,5.1,13.2], fluid:[0,1.25,5],
  decal:[3.6,3.2,7.2],
  vignette:[.4,2.4,7], hues:[.3,2.8,7], contrast:[1,3,7], bleach:[.5,2.6,7], glint:[0,2.4,7],
  dots:[0,2.6,7.1], tilt:[.8,2.7,7.4], sepia:[1,2.8,7.5], mirror:[0,2.4,7.1],
  sobel:[.4,2.4,7],halftone:[.4,2.4,7],chromatic:[.4,2.4,7],separable:[.4,2.4,7],kaleido:[.4,2.4,7],pixelated:[.4,2.4,7],afterimage:[.4,2.4,7],
  tessellate:[3,3.4,7], simplify:[2.7,3.2,7.6], splitNormals:[3.7,3.2,6.8], teapot:[4,3,7.6], hull:[3.5,4,7],
  loft:[2.6,3.4,7], mobius:[.6,2.8,7.4], klein:[3.3,3.3,7.5], lathe:[2.2,3.2,7], sweep:[2,3,7.6],
  holes:[.3,2.2,6.8], knots:[2.7,3.6,7.6], weld:[.1,2.1,6.8], roundbox:[3.6,3.4,7.5], poly:[3.2,3.3,7.2],
  clipping:[.8,3.1,8.6], morph:[2.9,2.9,8.1], quaternion:[.6,3.4,10.2], volumeGlass:[.25,2.35,8.3], alphaMask:[.85,2.2,7.8],
  instancePick:[2.4,3,10.3], uvWrap:[.1,2.5,9.2], extrusion:[2.8,3.1,7.8], spatial:[2.5,3.4,8.7], viewFrustum:[0,2.2,9],
};
const readLabels: Record<string, GraphicsText> = {
  shadowMap:["阴影贴图", "Shadow map"], incidence:["光源高度 (°)","Light elevation (°)"], baseRoughness:["底漆粗糙度","Base roughness"],
  clearcoat:["清漆强度","Clearcoat"], coatRoughness:["清漆粗糙度","Coat roughness"], particleCount:["粒子数量","Particle count"], cone:["锥体半角 (°)","Cone half angle (°)"],
  lifetime:["寿命 (秒)","Lifetime (s)"], emitterY:["发射器高度","Emitter height"], peak:["最高海拔","Peak elevation"], samples:["高度采样点","Height samples"],
  triangles:["三角形","Triangles"], reflectionSize:["倒影分辨率","Reflection resolution"], distortion:["倒影扭曲强度","Distortion"], waveScale:["波纹频率","Ripple frequency"],
  joints:["骨骼数","Bones"], elbow:["肘关节角度 (°)","Elbow angle (°)"], bendWeight:["弯曲权重","Bend weight"], vertices:["顶点","Vertices"],
  amplitude:["顶点位移振幅","Displacement amplitude"], frequency:["波形频率","Wave frequency"], threshold:["亮度阈值","Luminance threshold"], bloomStrength:["实际辉光强度","Active bloom strength"],
  pipelinePasses:["渲染通道","Passes"], cubeFaces:["捕获面数","Cubemap faces"], cubeSize:["单面分辨率","Face resolution"], liveObject:["物体方位 (°)","Object azimuth (°)"],
  capturedAngle:["捕获时方位 (°)","Captured azimuth (°)"], instances:["实例数","Instances"], batchMode:["提交方式","Submission"], calls:["实际绘制调用","Actual draw calls"],
  exposure:["曝光","Exposure"], intensity:["光照强度","Light intensity"], mapping:["映射","Mapping"], roughness:["实际粗糙度","Active roughness"], metalness:["金属度","Metalness"],
  actualSamples:["已累积样本","Accumulated samples"], maxBounces:["最大反弹","Max bounces"], sampleBudget:["采样上限","Sample budget"], renderScale:["分辨率比例","Resolution scale"],
  pathPhase:["采样状态","Sampling status"],
  kernel:["采样半径","Kernel radius"], depthDelta:["最大深度差","Max depth delta"], viewChannel:["输出通道","Output channel"], focusDistance:["对焦距离","Focus distance"],
  aperture:["离焦倍率","Blur strength"], rayDistance:["反射距离","Ray distance"], thickness:["厚度容差","Thickness tolerance"], aaMethod:["抗锯齿方法","Antialiasing method"],
  aaSamples:["每像素场景样本","Scene samples per pixel"], dolly:["镜头距离","Camera distance"], lodScale:["LOD 切换尺度","Switch distance scale"], lodLevels:["高 / 中 / 低","High / mid / low"],
  isovalue:["等值阈值","Isovalue"], gridCells:["网格单元","Grid cells"], gpuParticles:["GPU 粒子数","GPU particles"], gpuSteps:["已执行步数","Executed steps"],
  swirl:["旋流强度","Swirl strength"], cloudDensity:["体积密度","Volume density"], marchSteps:["最大采样步数","Max ray steps"], voxels:["体素数","Voxels"],
  pressureIterations:["压力迭代次数","Pressure iterations"],
  azimuth:["投影方位 (°)","Projector azimuth (°)"], projectorWidth:["投影框宽度","Projector width"],
  planeOffset:["剖面位移","Plane offset"], planeAngle:["剖面角度","Plane angle"], markX:["标记点 X","Marked vertex X"], markY:["标记点 Y","Marked vertex Y"],
  orientationGap:["姿态夹角 (°)","Orientation difference (°)"], glassThickness:["玻璃厚度","Glass thickness"], refractionIndex:["折射率","Index of refraction"],
  transmission:["透射开关","Transmission"], alphaCutoff:["遮罩阈值","Alpha cutoff"], depthWrite:["写深度","Depth write"], hitInstance:["命中编号","Hit instance"],
  uvOffset:["纹理位移","UV offset"], uvRepeat:["重复量","UV repeat"], bevelSegments:["倒角段数","Bevel segments"], bvhNodes:["访问的包围盒","Visited bounds"],
  candidateTriangles:["候选三角形","Candidate triangles"], visibleBounds:["视锥内包围体","Bounds within frustum"],
};
const pathPhases: Record<string, GraphicsText> = {compiling:["编译着色器","Compiling shaders"], sampling:["累积中","Accumulating"], complete:["达到采样预算","Sample budget reached"]};
const freeSliders = [[["粗糙度", "Roughness"], .02, 1, .01, .33], [["光源方位 (°)", "Light azimuth (°)"], -180, 180, 1, 40]] as const;
const models = {sphere:["球体","Sphere"], cube:["立方体","Cube"], knot:["环面结","Torus knot"], torus:["圆环","Torus"]} as const;
const lights = {directional:["定向光","Directional"], point:["点光源","Point"], spot:["聚光灯","Spot"], ambient:["环境光","Ambient"]} as const;
const materials = {ceramic:["釉面","Ceramic"], metal:["金属","Metal"], matte:["哑光","Matte"], wireframe:["线框","Wireframe"]} as const;
const projections = {perspective:["透视","Perspective"], orthographic:["正交","Orthographic"]} as const;

type Controls = GraphicsSettings & { lens: number; playing: boolean };
function defaults(mode: WorkbenchMode): Controls {
  const sliders = mode === "free" ? freeSliders : catalog[mode].sliders;
  return { first: sliders[0][4], second: sliders[1][4], time: 1, toggle: false,
    model: "knot", light: "directional", material: "ceramic", projection: "perspective", lens: 42, playing: false, revision: 0 };
}

export default function AdvancedRenderStudio({ lesson, language, observation, active }: {
  lesson?: string; language: RoomLanguage; observation: RefObject<Record<string,string>>; active: boolean;
}) {
  const mode = (Object.keys(catalog) as (AdvancedGraphicsMode | ResearchMode)[]).find(key => catalog[key].id === lesson) ?? "free";
  const meta = mode === "free" ? undefined : catalog[mode];
  const research = Object.hasOwn(researchCatalog,mode) ? mode as ResearchMode : undefined;
  const en = language === "en", l = en ? 1 : 0;
  const [controls, setControls] = useState(() => defaults(mode));
  const settings = useRef(controls);
  const time = useRef(controls.time);
  const [displayedTime, showTime] = useState(controls.time);
  const [readings, setReadings] = useState<GraphicsReadings>({});
  const [baseline, setBaseline] = useState<string>();
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState<{ mode: ResearchMode; build: GraphicsBuilder }>();
  const host = useRef<HTMLDivElement>(null);
  const session = useRef<{ redraw: () => void; snapshot: () => string }>(null);
  const lastView = useRef<{ camera: T.Vector3; target: T.Vector3 }>(null);

  useEffect(() => {
    if (!active || !research) return;
    let current = true;
    const pending = research === "path" ? import("./pathTracingScene").then(module=>module.pathTracingScene)
      : import("./researchScenes").then(module=>module.researchScenes[research]);
    void pending.then(build=>{ if(current) setLoaded(previous=>previous?.mode === research ? previous : {mode:research,build}); },()=>{ if(current) setError(true); });
    return () => { current=false; };
  }, [active,research]);

  useEffect(() => {
    const container = host.current;
    if (!active || !container || (research && loaded?.mode !== research)) return;
    let renderer: T.WebGLRenderer;
    try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "default" }); }
    catch { setError(true); return; }
    setError(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    const canvas = renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-labelledby", container.id + "-heading");
    container.append(canvas);
    let experiment: ReturnType<typeof createGraphicsScene>;
    try { experiment = research && loaded ? createGraphicsSceneFromBuilder(loaded.build,renderer) : createGraphicsScene(mode as GraphicsMode, renderer); }
    catch {
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); setError(true); return;
    }
    const camera = new T.PerspectiveCamera(42,1,.1,180);
    const orthographic = new T.OrthographicCamera(-5,5,5,-5,.1,180);
    const orbit = new OrbitControls(camera, canvas);
    orbit.enabled = mode !== "fluid" && mode !== "viewFrustum";
    const focus = mode === "terrain" || mode === "instancing" ? 0 : mode === "skeleton" ? 2.05 : 1.25;
    const restoreCamera = () => {
      orbit.target.set(0,mode === "path" ? 2.55 : mode === "cloud" ? 2.15 : focus,0);
      camera.position.set(...origins[mode]);
      orbit.update();
    };
    orbit.minDistance = mode === "ocean" ? 4 : 3;
    orbit.maxDistance = 46;
    orbit.maxPolarAngle = mode === "ocean" ? Math.PI * .49 : Math.PI * .55;
    orbit.enableDamping = false;
    if (lastView.current) {
      camera.position.copy(lastView.current.camera);
      orbit.target.copy(lastView.current.target);
      orbit.update();
    } else restoreCamera();
    let frame = 0, previous = 0, reported = 0, width = 0, height = 0, previousRevision = settings.current.revision;
    let previousReadings = "", lost = false, pathTimer: number | undefined;
    function draw(now: number, force = false) {
      if (lost || !container?.clientWidth || !container.clientHeight) return;
      const values = settings.current;
      if (!force && values.playing && previous && now - previous < 1000 / 30) return;
      if (values.revision !== previousRevision) { previousRevision = values.revision; restoreCamera(); }
      if (values.playing && previous) time.current = (time.current + Math.min(.06, (now - previous) / 1000)) % 4;
      previous = values.playing ? now : 0;
      if (width !== container.clientWidth || height !== container.clientHeight) {
        width = container.clientWidth; height = container.clientHeight;
        renderer.setSize(width,height,false);
      }
      const aspect = width / height;
      camera.aspect = aspect;
      camera.fov = Math.max(values.lens, Math.min(mode === "ocean" ? 69 : 73, values.lens / aspect));
      camera.updateProjectionMatrix();
      let view: T.Camera = camera;
      if (values.projection === "orthographic") {
        const span = camera.position.distanceTo(orbit.target) * Math.tan(T.MathUtils.degToRad(camera.fov / 2));
        orthographic.left = -span * aspect; orthographic.right = span * aspect;
        orthographic.top = span; orthographic.bottom = -span;
        orthographic.position.copy(camera.position); orthographic.quaternion.copy(camera.quaternion);
        orthographic.updateProjectionMatrix();
        view = orthographic;
      }
      let next: GraphicsReadings;
      try {
        next = experiment.update(values, time.current);
        if (experiment.render) Object.assign(next,experiment.render(view, width, height));
        else renderer.render(experiment.scene, view);
      } catch (error) {
        console.error(error);
        lost = true; setError(true); return;
      }
      if (mode === "instancing") next.calls = renderer.info.render.calls;
      if (!values.playing || now - reported > 100) {
        reported = now;
        showTime(time.current);
        const serialized = JSON.stringify(next);
        if (previousReadings !== serialized) { previousReadings = serialized; setReadings(next); }
        observation.current = { status: "rendered", viewport: JSON.stringify([canvas.width,canvas.height]),
          camera: JSON.stringify(camera.position.toArray()), projection: JSON.stringify({ lesson, mode, time: Math.round(time.current*100)/100,
            camera: values.projection, model: values.model, light: values.light, material: values.material, ...next }) };
      }
    }
    function redraw() {
      if (frame || pathTimer !== undefined || lost) return;
      function tick(now: number) {
        frame = 0;
        pathTimer = undefined;
        if (mode === "path" && document.hidden) return;
        draw(now);
        if (settings.current.playing || experiment.needsFrame?.()) redraw();
      }
      // Keep progressive sampling responsive even when a software WebGL back buffer
      // throttles animation frames until the next compositor paint.
      if (mode === "path") pathTimer = window.setTimeout(() => tick(performance.now()), 28);
      else frame = requestAnimationFrame(tick);
    }
    function keyboard(event: KeyboardEvent) {
      if (!orbit.enabled) return;
      const directions: Record<string, [number,number]> = {ArrowLeft:[.12,0],ArrowRight:[-.12,0],ArrowUp:[0,-.1],ArrowDown:[0,.1]};
      const movement = directions[event.key];
      if (!movement) return;
      event.preventDefault();
      const spherical = new T.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
      spherical.theta += movement[0];
      spherical.phi = T.MathUtils.clamp(spherical.phi + movement[1], .08, orbit.maxPolarAngle);
      camera.position.setFromSpherical(spherical).add(orbit.target);
      orbit.update();
      redraw();
    }
    function contextLost(event: Event) {
      event.preventDefault(); lost = true; cancelAnimationFrame(frame); setError(true);
    }
    orbit.addEventListener("change", redraw);
    if (mode === "path") document.addEventListener("visibilitychange", redraw);
    canvas.addEventListener("keydown", keyboard);
    canvas.addEventListener("webglcontextlost", contextLost);
    const resize = new ResizeObserver(redraw);
    resize.observe(container);
    session.current = { redraw, snapshot: () => { draw(performance.now(), true); return canvas.toDataURL(); } };
    redraw();
    return () => {
      session.current = null;
      lastView.current = { camera: camera.position.clone(), target: orbit.target.clone() };
      cancelAnimationFrame(frame); resize.disconnect(); orbit.dispose();
      window.clearTimeout(pathTimer);
      if (mode === "path") document.removeEventListener("visibilitychange", redraw);
      canvas.removeEventListener("keydown", keyboard);
      canvas.removeEventListener("webglcontextlost", contextLost);
      experiment.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    };
  }, [active, lesson, mode, observation, loaded, research]);

  function update(patch: Partial<Controls>) {
    if (patch.time !== undefined) {
      time.current = patch.time;
      showTime(patch.time);
    }
    const frozenAngle = mode === "reflection" && patch.toggle !== undefined
      ? patch.toggle ? settings.current.first : undefined : settings.current.frozenAngle;
    settings.current = {...settings.current,...patch,frozenAngle};
    setControls(settings.current);
    session.current?.redraw();
  }
  function reset() {
    update({...defaults(mode), revision: settings.current.revision + 1});
    setBaseline(undefined);
  }
  function choose<K extends "model" | "light" | "material" | "projection">(key: K, title: GraphicsText, options: Record<Controls[K], GraphicsText>) {
    return <label>{title[l]}<select value={controls[key]} onChange={event => update({[key]:event.target.value})}>
      {Object.entries<GraphicsText>(options).map(([value,label]) => <option key={value} value={value}>{label[l]}</option>)}
    </select></label>;
  }
  const heading = meta?.title[l] ?? (en ? "Free rendering studio" : "自由渲染工作台");
  const id = useId();
  return <section className="render-studio render-advanced" data-render-advanced={mode}>
    <div className="render-advanced-visual">
      <div className="render-stage-label"><span>{en ? "Live WebGL2" : "实时 WebGL2"}</span><span>{mode === "fluid" || mode === "viewFrustum" ? (en ? "Diagnostic view" : "诊断视角") : (en ? "Drag to orbit · Scroll to zoom" : "拖动旋转 · 滚轮缩放")}</span></div>
      <div className="render-live-comparison" data-compared={baseline ? "true" : undefined}>
        <div ref={host} id={id} className="render-advanced-canvas" />
        {baseline && <figure><img src={baseline} alt={en ? "Pinned comparison frame" : "保存的对照画面"} /><figcaption>{en ? "Baseline" : "对照帧"}</figcaption></figure>}
        {error && <p role="alert">{en ? "WebGL2 could not render this scene." : "当前浏览器无法渲染此场景。"}</p>}
      </div>
      {meta?.timeline && <div className="render-time-controls">
        <button type="button" onClick={() => update({playing:!controls.playing,time:time.current >= 4 ? 0 : time.current})}>{controls.playing ? (en ? "Pause" : "暂停") : (en ? "Play" : "播放")}</button>
        <label>{en ? "Timeline" : "时间轴"}<input type="range" min={0} max={4} step={.02} value={Number(displayedTime.toFixed(2))}
          onChange={event => update({time:event.target.valueAsNumber,playing:false})} /></label>
        <output>{displayedTime.toFixed(2)} s</output>
      </div>}
    </div>
    <aside>
      <div className="render-advanced-heading"><span>{research ? (en ? "Advanced rendering" : "高级渲染") : meta ? (en ? "Intermediate rendering" : "进阶渲染") : "Three.js"}</span><h2 id={`${id}-heading`}>{heading}</h2></div>
      {research && !loaded && !error && <p role="status">{en ? "Loading renderer…" : "正在加载渲染器…"}</p>}
      <p>{meta?.task[l] ?? (en ? "Choose a model, light, material, and camera. Keep a frame to compare." : "换模型、灯光和材质。保存一帧作对照。")}</p>
      <div className="render-advanced-inputs">
        {!meta && <>{choose("model",["模型","Model"],models)}{choose("light",["光源","Light"],lights)}
          {choose("material",["材质","Material"],materials)}{choose("projection",["相机投影","Projection"],projections)}
          <label>{en ? "Camera lens (°)" : "镜头视角 (°)"}<input aria-label={en ? "Camera lens (°)" : "镜头视角 (°)"} type="range" min={24} max={75} step={1} value={controls.lens} onChange={event=>update({lens:event.target.valueAsNumber})} /><output>{controls.lens}</output></label></>}
        {(meta?.sliders ?? freeSliders).map(([label,min,max,step],index) => {
          const key = index === 0 ? "first" : "second";
          return <label key={key}>{label[l]}<input aria-label={label[l]} type="range" min={min} max={max} step={step} value={controls[key]} onChange={event=>update({[key]:event.target.valueAsNumber})}/><output>{controls[key]}</output></label>;
        })}
        {(meta?.toggle || !meta) && <label><input type="checkbox" checked={controls.toggle} onChange={event=>update({toggle:event.target.checked})}/>{(meta?.toggle ?? ["隐藏网格和底座","Hide grid and stand"])[l]}</label>}
      </div>
      <dl>{Object.entries(readings).map(([key,value]) => <div key={key} data-render-reading={key}><dt>{readLabels[key]?.[l] ?? key}</dt><dd>{key === "pathPhase" ? pathPhases[value]?.[l] ?? value : value}</dd></div>)}</dl>
      <div className="render-advanced-actions"><button type="button" onClick={reset}>{en ? "Reset scene" : "重置场景"}</button>
        <button type="button" disabled={error || !Object.keys(readings).length} onClick={() => setBaseline(baseline ? undefined : session.current?.snapshot())}>{baseline ? (en ? "Clear baseline" : "清除对照") : (en ? "Pin comparison frame" : "保存对照帧")}</button></div>
      {meta && <details open><summary>{en ? "What to look for" : "观察原理"}</summary><p>{meta.principle[l]}</p></details>}
      {mode === "shader" && <details><summary>{en ? "Shader source" : "着色器源码"}</summary><pre><code>{vertexDisplacement + "\n\n" + fragmentColor}</code></pre></details>}
      {meta && <a href={meta.example.startsWith("https://") ? meta.example : `https://threejs.org/examples/#${meta.example}`} target="_blank" rel="noreferrer">{en ? "Source example" : "开源示例"}</a>}
    </aside>
  </section>;
}
