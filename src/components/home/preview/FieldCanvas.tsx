"use client";

import {
  Component,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import * as T from "three";
import { MarchingCubes } from "three/addons/objects/MarchingCubes.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";

export type FieldMotion = { progress: number; x: number; y: number };
type Props = {
  motion: RefObject<FieldMotion>;
  visible: boolean;
  quiet: boolean;
  onReady: () => void;
  onLost: () => void;
};
const mix = T.MathUtils.lerp;

function createAtlas() {
  const res = 84;
  const material = new T.MeshPhysicalMaterial({
    color: 0x9e9e9e,
    metalness: 0.88,
    roughness: 0.3,
    clearcoat: 0.24,
    clearcoatRoughness: 0.23,
    side: T.DoubleSide,
    alphaToCoverage: true,
  });
  const slice = { value: 0 };
  // Ruled sections follow the local coordinates of the reconstructed field.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSection = slice;
    shader.vertexShader =
      "varying vec3 vField;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvField = position;",
      );
    shader.fragmentShader =
      "varying vec3 vField; uniform float uSection;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      float section = vField.x * .74 + vField.z * .31 - vField.y * .16 + uSection;
      float bands = vField.y * 29.0 + vField.z * 10.0;
      float dist = abs(fract(bands + .5) - .5);
      float width = max(fwidth(bands), .01);
      float rule = 1.0 - smoothstep(.074 - width*.45, .074 + width*.6, dist);
      float cut = 1.0-smoothstep(-.58, -.25, section);
      float edge = mix(.52,.15,cut);
      diffuseColor.a *= 1.0-smoothstep(edge-width*.5,edge+width*.5,dist);
      if (diffuseColor.a < .015) discard;
      diffuseColor.rgb *= mix(1.0 - .32 * rule, .20 + .80 * rule, cut);
      `,
      );
  };
  const field = new MarchingCubes(res, material, false, false, 120000);
  field.isolation = 0;
  for (let k = 0; k < res; k++) {
    const z = ((2 * k) / res - 1) * 2.08;
    for (let j = 0; j < res; j++) {
      const y = ((2 * j) / res - 1) * 2.35;
      for (let i = 0; i < res; i++) {
        const x = ((2 * i) / res - 1) * 5.8;
        const a = x * 1.54,
          b = y * 1.56 + x * 0.13,
          c = z * 1.54;
        const gyroid =
          Math.sin(a) * Math.cos(b) +
          Math.sin(b) * Math.cos(c) +
          Math.sin(c) * Math.cos(a);
        const skin = 0.27 - Math.abs(gyroid - 0.09);
        const boundary =
          1 - (x / 6.25) ** 6 - ((y - 0.1 * x) / 2.15) ** 2 - (z / 1.92) ** 2;
        // Smooth intersection keeps the cut rim continuous at the boundary.
        const h = Math.max(0.19 - Math.abs(skin - boundary), 0) / 0.19;
        field.field[i + res * (j + res * k)] =
          Math.min(skin, boundary) - h * h * 0.0475;
      }
    }
  }
  field.update();
  // Transfer only the occupied triangles. The extraction buffer is no longer needed in the render loop.
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    "position",
    new T.BufferAttribute(field.positionArray.slice(0, field.count * 3), 3),
  );
  geometry.setAttribute(
    "normal",
    new T.BufferAttribute(field.normalArray.slice(0, field.count * 3), 3),
  );
  field.geometry.dispose();
  // A first-order isovalue displacement along the gradient of the same function.
  // Taper it at the cut boundary so the edge of the sample stays fixed.
  const points = geometry.getAttribute("position"),
    target = new Float32Array(points.count * 3);
  for (let i = 0; i < points.count; i++) {
    const px = points.getX(i),
      py = points.getY(i),
      pz = points.getZ(i);
    const x = px * 5.8,
      y = py * 2.35,
      z = pz * 2.08;
    const a = x * 1.54,
      b = y * 1.56 + x * 0.13,
      c = z * 1.54;
    const sa = Math.sin(a),
      ca = Math.cos(a),
      sb = Math.sin(b),
      cb = Math.cos(b),
      sc = Math.sin(c),
      cc = Math.cos(c);
    const gx = 1.54 * (ca * cb - sc * sa) + 0.13 * (cb * cc - sa * sb);
    const gy = 1.56 * (cb * cc - sa * sb),
      gz = 1.54 * (cc * ca - sb * sc);
    const border =
      1 - (x / 6.25) ** 6 - ((y - 0.1 * x) / 2.15) ** 2 - (z / 1.92) ** 2;
    const shift =
      (0.32 * T.MathUtils.smoothstep(border, 0.02, 0.35)) /
      Math.max(0.65, gx * gx + gy * gy + gz * gz);
    target[i * 3] = px + (gx * shift) / 5.8;
    target[i * 3 + 1] = py + (gy * shift) / 2.35;
    target[i * 3 + 2] = pz + (gz * shift) / 2.08;
  }
  geometry.morphAttributes.position = [new T.BufferAttribute(target, 3)];
  const mesh = new T.Mesh(geometry, material);
  mesh.scale.set(5.8, 2.35, 2.08);
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, slice };
}

function Atlas({
  motion,
  quiet,
  onReady,
  onLost,
}: Pick<Props, "motion" | "quiet" | "onReady" | "onLost">) {
  const root = useRef<T.Group>(null);
  const atlas = useRef<ReturnType<typeof createAtlas> | null>(null);
  const { scene, camera, size, invalidate } = useThree();
  const hdr = useLoader(HDRLoader, "/home-media/studio-09.hdr");
  const smooth = useRef({ progress: 0, x: 0, y: 0, elapsed: 0, ready: false });
  const slowFrames = useRef(0);
  useLayoutEffect(() => {
    const group = root.current!;
    const built = createAtlas();
    atlas.current = built;
    group.add(built.mesh);
    hdr.mapping = T.EquirectangularReflectionMapping;
    scene.environment = hdr;
    scene.environmentIntensity = 0.88;
    scene.environmentRotation.set(0.52, 2.1, -0.62);
    invalidate();
    return () => {
      group.remove(built.mesh);
      built.mesh.geometry.dispose();
      built.mesh.material.dispose();
      atlas.current = null;
      scene.environment = null;
    };
  }, [hdr, scene, invalidate]);
  useFrame((_, dt) => {
    const object = root.current,
      field = atlas.current;
    if (!object || !field) return;
    const s = smooth.current,
      input = motion.current;
    const easing = quiet ? 1 : 1 - Math.exp(-4 * Math.min(dt, 0.1));
    s.progress = mix(s.progress, quiet ? 0 : input.progress, easing);
    s.x = mix(s.x, quiet ? 0 : input.x, easing);
    s.y = mix(s.y, quiet ? 0 : input.y, easing);
    if (!quiet) s.elapsed += Math.min(dt, 0.1);
    if (!quiet && s.elapsed > 2) {
      slowFrames.current =
        dt > 0.077
          ? slowFrames.current + 1
          : Math.max(0, slowFrames.current - 2);
      if (slowFrames.current === 30) onLost();
    }
    const drift = Math.sin(s.elapsed * 0.13);
    const mobile = size.width / size.height < 0.91;
    object.rotation.set(
      0.26 + s.progress * 0.22,
      -0.33 + s.progress * 0.28 + drift * 0.032,
      0.42 - s.progress * 0.13,
    );
    object.position.set(mobile ? 0.05 : 1.65, mobile ? 0.54 : 0.32, -0.35);
    object.scale.setScalar(mobile ? 0.83 : 1);
    const distance = mobile ? 8.45 : 8.25;
    camera.position.set(
      -0.27 + s.x * 0.23 + 0.67 * s.progress,
      0.55 + s.y * 0.22 + s.progress * 0.37,
      distance - s.progress * 0.7,
    );
    camera.lookAt(0.19, 0.19, 0);
    if (camera instanceof T.PerspectiveCamera) {
      camera.fov = mobile ? 44 : 38;
      camera.updateProjectionMatrix();
    }
    field.slice.value = -0.05 + s.progress * 0.44 + drift * 0.018;
    if (field.mesh.morphTargetInfluences)
      field.mesh.morphTargetInfluences[0] =
        0.08 + s.progress * 0.8 + drift * 0.06;
    if (!s.ready) {
      s.ready = true;
      onReady();
    }
  });
  return <group ref={root} />;
}

class FieldBoundary extends Component<
  { children: ReactNode; onLost: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onLost();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function FieldCanvas(props: Props) {
  const canvasNode = useRef<HTMLCanvasElement | null>(null);
  useEffect(
    () => () => {
      canvasNode.current?.removeEventListener("webglcontextlost", props.onLost);
    },
    [props.onLost],
  );
  return (
    <FieldBoundary onLost={props.onLost}>
      <Canvas
        shadows="percentage"
        dpr={[1, 1.45]}
        frameloop={!props.visible ? "never" : props.quiet ? "demand" : "always"}
        camera={{ position: [0, 0.55, 8.25], near: 0.1, far: 32, fov: 38 }}
        gl={{
          alpha: true,
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: T.AgXToneMapping,
        }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x080808, 0);
          canvasNode.current = gl.domElement;
          gl.domElement.addEventListener("webglcontextlost", props.onLost, {
            once: true,
          });
        }}
      >
        <fog attach="fog" args={[0x090909, 6.7, 15]} />
        <hemisphereLight args={[0xe9e9e9, 0x131313, 0.26]} />
        <directionalLight
          color="white"
          position={[-2.7, 5, 4]}
          intensity={2.25}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0003}
          shadow-normalBias={0.008}
        />
        <directionalLight
          color="white"
          position={[3.4, 2.5, -4.2]}
          intensity={3.3}
        />
        <Suspense fallback={null}>
          <Atlas {...props} />
        </Suspense>
      </Canvas>
    </FieldBoundary>
  );
}
