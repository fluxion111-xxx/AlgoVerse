"use client";
import { useTaskObservation } from "@/lib/experiments/taskObservation";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { SVGRenderer } from "three/examples/jsm/renderers/SVGRenderer.js";
import { clipNearPlane } from "@/lib/studios/clipGeometry";
import { cameraDefaults, readCamera } from "@/lib/labTasks/graphics";
import type { StudioProps } from "@/lib/labTasks/types";
import type { RuntimeTrial } from "@/lib/runtimeTrial";
import { TrialNotebook } from "./TrialNotebook";
type CameraSettings = typeof cameraDefaults;
function geometry(shape: string) {
  return shape === "icosa" ? new THREE.IcosahedronGeometry(1.3, 0) : new THREE.BoxGeometry(2, 2, 2);
}
export function GraphicsStudio({ task, initial, onResult, onSourceChange }: StudioProps) {
  const [config, set] = useState<CameraSettings>(() =>
    readCamera(String(initial?.parameters.source ?? task.starter)),
  );
  const cfg = useRef(config);
  cfg.current = config;
  const mount = useRef<HTMLDivElement>(null),
    draw = useRef<() => void>(() => {}),
    drag = useRef<{ x: number; a: number } | null>(null);
  const [mode, setMode] = useState(""),
    [trial, save] = useState<RuntimeTrial>();
  useEffect(() => {
    const box = mount.current!;
    let renderer: THREE.WebGLRenderer | SVGRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      setMode("WebGL 2");
    } catch {
      renderer = new SVGRenderer();
      setMode("SVG 投影");
    }
    box.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x181818);
    scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(3, 5, 4);
    scene.add(key);
    const mat = new THREE.MeshLambertMaterial({ color: 0xa0a0a0, flatShading: true, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>(geometry("box"), mat);
    scene.add(mesh);
    let currentShape = "box";
    draw.current = () => {
      const c = cfg.current,
        w = Math.max(1, box.clientWidth),
        h = Math.max(1, box.clientHeight),
        aspect = w / h;
      renderer.setSize(w, h);
      if (currentShape !== c.shape) {
        mesh.geometry.dispose();
        mesh.geometry = geometry(c.shape);
        currentShape = c.shape;
      }
      const cam =
        c.projection === "orthographic"
          ? new THREE.OrthographicCamera(-2 * aspect, 2 * aspect, 2, -2, c.near, 50)
          : new THREE.PerspectiveCamera(45, aspect, c.near, 50);
      cam.zoom = c.zoom;
      cam.position.z = c.distance;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      mesh.rotation.set(0.28, (c.angle * Math.PI) / 180, 0);
      mesh.position.set(c.x, c.y, 0);
      mesh.updateMatrixWorld();
      if (renderer instanceof SVGRenderer) {
        const original = mesh.geometry;
        const clipped = clipNearPlane(original, mesh.matrixWorld, c.distance - c.near);
        try {
          mesh.geometry = clipped;
          renderer.render(scene, cam);
        } finally {
          mesh.geometry = original;
          clipped.dispose();
        }
      } else renderer.render(scene, cam);
      const m = new THREE.Matrix4()
        .multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
        .multiply(mesh.matrixWorld);
      const positions = mesh.geometry.getAttribute("position"),
        seen = new Set<string>(),
        steps: string[][] = [],
        xs: number[] = [];
      let visible = 0;
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i),
          y = positions.getY(i),
          z = positions.getZ(i),
          id = [x, y, z].map((n) => n.toFixed(3)).join(",");
        if (seen.has(id)) continue;
        seen.add(id);
        const v = new THREE.Vector4(x, y, z, 1).applyMatrix4(m);
        const inside = v.w > 0 && [v.x, v.y, v.z].every((n) => Math.abs(n) <= v.w);
        if (inside) visible++;
        if (v.w > 0) xs.push(v.x / v.w);
        steps.push([id, v.z.toFixed(3), v.w.toFixed(3), (v.x / v.w).toFixed(3), inside ? "内" : "外"]);
      }
      save({
        runtimeVersion: "Three.js r" + THREE.REVISION,
        parameters: { source: JSON.stringify(c), 相机: c.projection, 距离: c.distance },
        metrics: {
          视锥内顶点: visible,
          唯一顶点: steps.length,
          "投影宽度 NDC": xs.length ? +(Math.max(...xs) - Math.min(...xs)).toFixed(4) : 0,
        },
        columns: ["模型顶点", "裁剪 z", "裁剪 w", "投影 x", "视锥"],
        steps,
      });
    };
    const observer = new ResizeObserver(() => draw.current());
    observer.observe(box);
    draw.current();
    return () => {
      observer.disconnect();
      draw.current = () => {};
      mesh.geometry.dispose();
      mat.dispose();
      if (renderer instanceof THREE.WebGLRenderer) renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  useEffect(() => {
    draw.current();
    onSourceChange?.(JSON.stringify(config));
  }, [config, onSourceChange]);
  const sliders = [
    ["distance", "相机距离", 2, 12, 0.1],
    ["angle", "水平转角", -180, 180, 1],
    ["near", "近裁剪面", 0.1, 10, 0.1],
    ["zoom", "缩放", 0.5, 3, 0.1],
    ["x", "水平位移", -3, 3, 0.1],
  ] as const;
  useTaskObservation({source:JSON.stringify(config),status:trial?"completed":"ready",trial});
  return (
    <section className="studio">
      <div className="render-grid">
        <div>
          <div
            className="render-viewport"
            ref={mount}
            aria-label="可拖动的模型视图"
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, a: config.angle };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (drag.current)
                set({
                  ...config,
                  angle: Math.round((drag.current.a + e.clientX - drag.current.x + 540) % 360) - 180,
                });
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
          />
          <p>{mode} · 拖动模型以旋转</p>
        </div>
        <div className="projection-controls">
          <label>
            相机
            <select value={config.projection} onChange={(e) => set({ ...config, projection: e.target.value })}>
              <option value="perspective">透视投影</option>
              <option value="orthographic">正交投影</option>
            </select>
          </label>
          <label>
            几何体
            <select value={config.shape} onChange={(e) => set({ ...config, shape: e.target.value })}>
              <option value="box">立方体</option>
              <option value="icosa">二十面体</option>
            </select>
          </label>
          {sliders.map(([k, name, min, max, step]) => (
            <label key={k}>
              {name}
              <output>{config[k]}</output>
              <input
                aria-label={name}
                type="range"
                min={min}
                max={max}
                step={step}
                value={config[k]}
                onChange={(e) => set({ ...config, [k]: +e.target.value })}
              />
            </label>
          ))}
        </div>
      </div>
      <p className="live-measure">
        视锥内顶点 <b>{trial?.metrics["视锥内顶点"]}</b>　投影宽度 <b>{trial?.metrics["投影宽度 NDC"]}</b>
      </p>
      <TrialNotebook initial={initial} trial={trial} onResult={onResult} />
    </section>
  );
}
