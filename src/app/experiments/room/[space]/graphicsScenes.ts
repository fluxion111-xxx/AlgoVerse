import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";
import { Water } from "three/addons/objects/Water.js";
import { Sky } from "three/addons/objects/Sky.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import type { AdvancedGraphicsMode } from "@/lib/experiments/advancedGraphics";

export type GraphicsSettings = {
  first: number; second: number; toggle: boolean; time: number; frozenAngle?: number;
  revision: number;
  model: "sphere" | "cube" | "knot" | "torus";
  light: "directional" | "point" | "spot" | "ambient";
  material: "ceramic" | "metal" | "matte" | "wireframe";
  projection: "perspective" | "orthographic";
};
export type GraphicsReadings = Record<string, number | string>;
type Experiment = {
  update: (values: GraphicsSettings, seconds: number) => GraphicsReadings;
  render?: (camera: T.Camera, width: number, height: number) => GraphicsReadings | void;
  needsFrame?: () => boolean;
};
export type SceneContext = { scene: T.Scene; renderer: T.WebGLRenderer; release: (() => void)[] };
export type GraphicsBuilder = (context: SceneContext) => Experiment;
type Builder = GraphicsBuilder;
const tau = Math.PI * 2;
const round = (value: number) => Number(value.toFixed(2));

function mesh(scene: T.Object3D, geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  scene.add(object);
  return object;
}

function surface(color: number, metalness = 0, roughness = .52) {
  return new T.MeshStandardMaterial({ color, metalness, roughness });
}

function lightScene(scene: T.Scene, sky = 1.6) {
  const sun = new T.DirectionalLight(0xffeed2, 3);
  sun.position.set(-4, 7, 5);
  scene.add(sun, new T.HemisphereLight(0xdbe9e5, 0x585448, sky));
  return sun;
}

function floor(scene: T.Scene, color = 0x404840, size = 26) {
  const plane = mesh(scene, new T.PlaneGeometry(size, size), surface(color), 0, -.03);
  plane.rotation.x = -Math.PI / 2;
  return plane;
}

function environment({scene, renderer, release}: SceneContext) {
  const room = new RoomEnvironment();
  const generator = new T.PMREMGenerator(renderer);
  const target = generator.fromScene(room, .04, .1, 100, { size: 128 });
  scene.environment = target.texture;
  room.dispose();
  generator.dispose();
  release.push(() => target.dispose());
}

const shadows: Builder = ({ scene, renderer }) => {
  scene.background = new T.Color(0x25362f);
  const light = lightScene(scene, .65);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  Object.assign(light.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, far: 27 });
  light.shadow.normalBias = .025;
  floor(scene, 0x82705e).receiveShadow = true;
  const blocks = [
    mesh(scene, new T.BoxGeometry(1.7, 3.5, 1.4), surface(0xdc9064), -1.7, 1.75),
    mesh(scene, new T.SphereGeometry(.85, 48, 30), surface(0x64a99f), .95, .85, 1.2),
    mesh(scene, new T.TorusGeometry(.8, .2, 18, 48), surface(0xd9c278), 2.2, 1.5, -1.1),
  ];
  for (const object of blocks) object.castShadow = object.receiveShadow = true;
  const marker = mesh(scene, new T.SphereGeometry(.16, 20, 12), new T.MeshBasicMaterial({ color: 0xffdd9c }));
  const ray = new T.ArrowHelper(new T.Vector3(0, -1, 0), marker.position, 2, 0xffdd9c, .26, .16);
  scene.add(ray);
  return { update(values) {
    const az = T.MathUtils.degToRad(values.first), el = T.MathUtils.degToRad(values.second);
    const r = 7 * Math.cos(el);
    light.position.set(r * Math.sin(az), 7 * Math.sin(el), r * Math.cos(az));
    light.castShadow = !values.toggle;
    marker.position.copy(light.position);
    ray.position.copy(light.position);
    ray.setDirection(light.position.clone().normalize().negate());
    return { shadowMap: values.toggle ? "—" : "1024 × 1024", incidence: values.second };
  } };
};

const coating: Builder = context => {
  const { scene } = context;
  scene.background = new T.Color(0x293232);
  environment(context);
  lightScene(scene, .5);
  floor(scene, 0x4a4b46);
  const geometry = new T.TorusKnotGeometry(.98, .33, 160, 24);
  const base = new T.MeshPhysicalMaterial({ color: 0x2d8379, metalness: .38, roughness: .58 });
  const coated = base.clone();
  for (const [x, material] of [[-2, base], [2, coated]] as const) {
    mesh(scene, new T.CylinderGeometry(1.55, 1.7, .34, 64), surface(0xa5a18a), x, .17);
    const object = mesh(scene, geometry, material, x, 1.91);
    object.rotation.set(.36, -.12, .15);
  }
  return { update(values) {
    coated.clearcoat = values.first;
    coated.clearcoatRoughness = values.second;
    return { baseRoughness: base.roughness, clearcoat: coated.clearcoat, coatRoughness: coated.clearcoatRoughness };
  } };
};

const particles: Builder = ({ scene }) => {
  scene.background = new T.Color(0x1d2927);
  const grid = new T.GridHelper(16, 16, 0x82a699, 0x42534d);
  scene.add(grid, new T.AxesHelper(2.2));
  const count = 1400;
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  const colors = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("color", colors);
  const cloud = new T.Points(geometry, new T.PointsMaterial({ size: .07, transparent: true, depthWrite: false, vertexColors: true, blending: T.AdditiveBlending }));
  cloud.frustumCulled = false;
  scene.add(cloud);
  const origin = new T.Vector3(0, .6, 0);
  scene.add(new T.ArrowHelper(new T.Vector3(0, 1, 0), origin, 3.7, 0xd7ba79, .28, .17));
  const base = mesh(scene, new T.CylinderGeometry(.36, .76, .5, 48), new T.MeshBasicMaterial({ color: 0x71998e }), 0, .25);
  const color = new T.Color();
  return { update(values, time) {
    const cone = T.MathUtils.degToRad(values.first), lifetime = values.second;
    for (let i = 0; i < count; i++) {
      const age = (time + i * .127) % lifetime;
      const angle = i * 2.399963;
      const spread = Math.acos(T.MathUtils.lerp(1, Math.cos(cone), ((i * 113) % count) / count));
      const speed = 1.8 + (i % 53) / 23;
      const lateral = age * speed * Math.sin(spread);
      const y = origin.y + speed * age * Math.cos(spread) - (values.toggle ? 0 : age * age * 1.18);
      positions.setXYZ(i, Math.cos(angle) * lateral, Math.max(.025, y), Math.sin(angle) * lateral);
      color.setHSL(.12 + .34 * age / lifetime, .68, y < 0 ? .07 : .8 - .54 * age / lifetime);
      colors.setXYZ(i, color.r, color.g, color.b);
    }
    positions.needsUpdate = colors.needsUpdate = true;
    return { particleCount: geometry.attributes.position.count, cone: values.first, lifetime, emitterY: base.position.y + .35 };
  } };
};

const terrain: Builder = ({scene}) => {
  scene.background = new T.Color(0x2a3a39);
  scene.fog = new T.Fog(0x2a3a39, 18, 55);
  lightScene(scene);
  const noise = new ImprovedNoise();
  const geometry = new T.PlaneGeometry(15, 15, 68, 68);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = new T.BufferAttribute(new Float32Array(positions.count * 3), 3);
  geometry.setAttribute("color", colors);
  mesh(scene, geometry, new T.MeshStandardMaterial({ roughness: .94, vertexColors: true }));
  const wire = mesh(scene, geometry, new T.MeshBasicMaterial({ transparent: true, opacity: .26, wireframe: true, color: 0xdfe7ce, depthWrite: false }), 0, .012);
  const lagoon = mesh(scene, new T.PlaneGeometry(15, 15), new T.MeshStandardMaterial({ color: 0x315f66, transparent: true, opacity: .63, roughness: .22 }), 0, -.52);
  lagoon.rotation.x = -Math.PI / 2;
  let lastAmplitude = NaN, lastFrequency = NaN, peak = 0;
  const rock = new T.Color(0x937e67), grass = new T.Color(0x637b51), ice = new T.Color(0xf0e8d3), sample = new T.Color();
  return { update(values) {
    wire.visible = values.toggle;
    if (values.first !== lastAmplitude || values.second !== lastFrequency) {
      lastAmplitude = values.first;
      lastFrequency = values.second;
      peak = -Infinity;
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i) * values.second / 8, z = positions.getZ(i) * values.second / 8;
        const h = (noise.noise(x + 1.72, z, .86) + noise.noise(x * 2, z * 2, 1.2) * .44 + noise.noise(x * 4, z * 4, 3.1) * .19) * values.first;
        positions.setY(i, h);
        peak = Math.max(peak, h);
        sample.copy(h > .65 ? rock : grass).lerp(h > .65 ? ice : rock, T.MathUtils.clamp(h > .65 ? (h - .65) / 1.8 : (h + .9) / 1.65, 0, 1));
        colors.setXYZ(i, sample.r, sample.g, sample.b);
      }
      positions.needsUpdate = colors.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    }
    return { peak: round(peak), samples: positions.count, triangles: geometry.index!.count / 3 };
  } };
};

function waveNormals() {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  const normal = new T.Vector3();
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x * tau / size, v = y * tau / size;
    normal.set(.35 * Math.sin(7*u + 2*v) + .18 * Math.sin(3*u - 6*v), .38 * Math.cos(3*v - 2*u) + .16 * Math.cos(7*v + u), 1).normalize();
    pixels.set([normal.x, normal.y, normal.z, 1].map(value => Math.round((.5 + .5 * value) * 255)), 4 * (size * y + x));
  }
  const texture = new T.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

const ocean: Builder = ({ scene, release }) => {
  scene.background = new T.Color(0x9bb8bf);
  scene.fog = new T.Fog(0x9bb8bf, 32, 115);
  const sun = lightScene(scene);
  sun.position.set(-7, 4, -7);
  const sky = new Sky();
  sky.scale.setScalar(105);
  const skyUniforms = sky.material.uniforms;
  skyUniforms.turbidity.value = 4;
  skyUniforms.rayleigh.value = 1.8;
  skyUniforms.sunPosition.value.copy(sun.position).normalize();
  scene.add(sky);
  const normals = waveNormals();
  const water = new Water(new T.PlaneGeometry(140, 140), { textureWidth: 384, textureHeight: 384, waterNormals: normals,
    sunDirection: sun.position.clone().normalize(), sunColor: 0xf8dfbc, waterColor: 0x194b54, fog: true });
  water.rotation.x = -Math.PI / 2;
  scene.add(water);
  const reflection = water.material.uniforms.mirrorSampler.value as T.Texture;
  release.push(() => { normals.dispose(); reflection.renderTarget?.dispose(); });
  const buoy = new T.Group();
  mesh(buoy, new T.CylinderGeometry(.62, .89, .38, 44), surface(0xbc5439), 0, .24);
  mesh(buoy, new T.CylinderGeometry(.18, .29, 1.5, 24), surface(0xcfa165), 0, 1.09);
  mesh(buoy, new T.CylinderGeometry(.23, .25, .19, 28), surface(0xded8b5), 0, 1.34);
  mesh(buoy, new T.SphereGeometry(.38, 36, 24), surface(0xe68f53), 0, 1.96);
  mesh(buoy, new T.TorusGeometry(.57, .09, 16, 48), surface(0xe3dcc1), 0, .42).rotation.x = Math.PI / 2;
  scene.add(buoy);
  for (const [x,z,h] of [[-3,-3,1.3],[-2.1,-4,1.65],[3.1,-5,2.6],[4,-6.5,1.45]])
    mesh(scene, new T.CylinderGeometry(.18,.24,h,16), surface(0x755d49), x,h/2-.13,z);
  const dock = mesh(scene,new T.BoxGeometry(5.1,.19,1),surface(0x777264),-3.8,.84,-6.9);
  dock.rotation.y = -.23;
  return { update(values,time) {
    water.material.uniforms.time.value = time;
    water.material.uniforms.distortionScale.value = values.first;
    water.material.uniforms.size.value = values.second;
    buoy.rotation.z = Math.sin(time * 1.7) * .065;
    buoy.position.y = Math.sin(time * 1.7) * .08;
    return { reflectionSize: "384 × 384", distortion: values.first, waveScale: values.second };
  } };
};

const skeleton: Builder = ({scene, release}) => {
  scene.background = new T.Color(0x242d29);
  lightScene(scene);
  scene.add(new T.GridHelper(12, 12, 0x91a493, 0x485148));
  const geometry = new T.CylinderGeometry(.36, .71, 4.6, 28, 32, false).translate(0, 2.3, 0);
  const positions = geometry.attributes.position;
  const indices = new T.Uint16BufferAttribute(new Uint16Array(positions.count * 4), 4);
  const weights = new T.Float32BufferAttribute(new Float32Array(positions.count * 4), 4);
  const colors = new T.Float32BufferAttribute(new Float32Array(positions.count * 3), 3);
  geometry.setAttribute("skinIndex", indices);
  geometry.setAttribute("skinWeight", weights);
  geometry.setAttribute("color", colors);
  const arm = new T.SkinnedMesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: .69, transparent: true, opacity: .62, side: T.DoubleSide, depthWrite: false }));
  const root = new T.Bone(), elbow = new T.Bone(), wrist = new T.Bone();
  root.name = "Root"; elbow.name = "Elbow"; wrist.name = "Wrist";
  elbow.position.y = 1.75; wrist.position.y = 1.48;
  root.add(elbow); elbow.add(wrist); arm.add(root);
  const rig = new T.Skeleton([root, elbow, wrist]);
  arm.bind(rig);
  arm.frustumCulled = false;
  scene.add(arm);
  const helper = new T.SkeletonHelper(arm);
  for (const material of [helper.material].flat()) material.depthTest = false;
  const weightColors = [new T.Color(0x51a5a0),new T.Color(0xe69762),new T.Color(0xe1cf85)];
  const boneColors = helper.geometry.attributes.color;
  for (let i = 0; i < boneColors.count; i++) {
    const color = weightColors[i % weightColors.length];
    boneColors.setXYZ(i,color.r,color.g,color.b);
  }
  boneColors.needsUpdate = true;
  helper.renderOrder = 2;
  scene.add(helper);
  const joints = [root, elbow, wrist].map((bone,i) => mesh(bone, new T.SphereGeometry(.155, 20, 14), new T.MeshBasicMaterial({color: weightColors[i], depthTest: false, transparent: true})));
  joints.forEach(joint => { joint.renderOrder = 3; });
  const mixer = new T.AnimationMixer(arm);
  const bend = mixer.clipAction(new T.AnimationClip("Bend", 4, [new T.NumberKeyframeTrack(".bones[Elbow].rotation[z]", [0,1,2,3,4], [0, -1.2, -.3, -.85, 0]),
    new T.NumberKeyframeTrack(".bones[Wrist].rotation[z]", [0,1,2,3,4], [0, .65, 0, .2, 0])]));
  const sway = mixer.clipAction(new T.AnimationClip("Sway", 4, [new T.NumberKeyframeTrack(".bones[Elbow].rotation[z]", [0,1,2,3,4], [0, .45, .65, .2, 0]),
    new T.NumberKeyframeTrack(".bones[Wrist].rotation[z]", [0,1,2,3,4], [0, -.25, -.85, -.38, 0])]));
  bend.play(); sway.play();
  release.push(() => { mixer.stopAllAction(); mixer.uncacheRoot(arm); rig.dispose(); });
  let bias = NaN;
  const vertexColor = new T.Color();
  return { update(values,time) {
    if (bias !== values.second) {
      bias = values.second;
      for (let i = 0; i < positions.count; i++) {
        const coordinate = T.MathUtils.clamp(positions.getY(i) / 1.65 + bias, 0, 2);
        const first = Math.min(1, Math.floor(coordinate));
        const share = coordinate - first;
        indices.setXYZW(i, first, first + 1, 0, 0);
        weights.setXYZW(i, 1 - share, share, 0, 0);
        const band = Math.abs(Math.sin(positions.getY(i) * 12)) < .23 ? .54 : 1;
        vertexColor.copy(weightColors[first]).lerp(weightColors[first + 1],share).multiplyScalar(band);
        colors.setXYZ(i,vertexColor.r,vertexColor.g,vertexColor.b);
      }
      indices.needsUpdate = weights.needsUpdate = colors.needsUpdate = true;
    }
    bend.setEffectiveWeight(values.first);
    sway.setEffectiveWeight(1 - values.first);
    mixer.setTime(time);
    helper.visible = !values.toggle;
    joints.forEach(joint => { joint.visible = helper.visible; });
    return { joints: rig.bones.length, elbow: round(T.MathUtils.radToDeg(elbow.rotation.z)), bendWeight: values.first };
  } };
};

export const vertexDisplacement = `uniform float uTime, uAmplitude, uFrequency;
varying float vHeight;
void main() {
  vec3 p = position;
  p.y += uAmplitude * sin(p.x * uFrequency + uTime) * cos(p.z * uFrequency - uTime);
  vHeight = p.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
export const fragmentColor = `varying float vHeight;
void main() {
  float ramp = smoothstep(-.9, .9, vHeight);
  gl_FragColor = vec4(mix(vec3(.03,.26,.29), vec3(.94,.48,.19), ramp), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const shader: Builder = ({scene}) => {
  scene.background = new T.Color(0x252d2c);
  const geometry = new T.PlaneGeometry(9, 9, 60, 60);
  geometry.rotateX(-Math.PI / 2);
  const uniforms = { uTime: {value: 0}, uAmplitude: {value: .5}, uFrequency: {value: 2} };
  const material = new T.ShaderMaterial({ uniforms, vertexShader: vertexDisplacement, fragmentShader: fragmentColor, side: T.DoubleSide });
  mesh(scene, geometry, material, 0, 1.2);
  scene.add(new T.GridHelper(11, 11, 0xc8b893, 0x52605a));
  return { update(values,time) {
    uniforms.uTime.value = time;
    uniforms.uAmplitude.value = values.first;
    uniforms.uFrequency.value = values.second;
    material.wireframe = values.toggle;
    return { vertices: geometry.attributes.position.count, amplitude: uniforms.uAmplitude.value, frequency: uniforms.uFrequency.value };
  } };
};

const bloom: Builder = ({ scene, renderer, release }) => {
  scene.background = new T.Color(0x141c1c);
  lightScene(scene, .5);
  floor(scene, 0x37403d);
  const lamps = [
    { x: -2.7, z: .3, color: 0xf89a42, power: .85 },
    { x: 0, z: -.6, color: 0x4fc8aa, power: 2.75 },
    { x: 2.7, z: .25, color: 0xffd3a0, power: 5.3 },
  ];
  for (const lamp of lamps) {
    mesh(scene, new T.CylinderGeometry(.52,.72,1.65,40), surface(0x625952), lamp.x,.83,lamp.z);
    const collar = mesh(scene, new T.TorusGeometry(.67,.09,16,44), surface(0x817d6c,.4),lamp.x,1.78,lamp.z);
    collar.rotation.x = Math.PI / 2;
    const filament = new T.MeshBasicMaterial({ color: new T.Color(lamp.color).multiplyScalar(lamp.power) });
    mesh(scene, new T.SphereGeometry(.61,48,28),filament,lamp.x,2.01,lamp.z);
  }
  const composer = new EffectComposer(renderer);
  const base = new RenderPass(scene, new T.PerspectiveCamera());
  const halo = new UnrealBloomPass(new T.Vector2(1,1), 1.4, .55, .85);
  const output = new OutputPass();
  composer.addPass(base); composer.addPass(halo); composer.addPass(output);
  release.push(() => { composer.dispose(); base.dispose(); halo.dispose(); output.dispose(); });
  let dimensions = "", bypass = false;
  return {
    update(values) {
      halo.threshold = values.first;
      halo.strength = values.second;
      bypass = values.toggle;
      return { threshold: halo.threshold, bloomStrength: bypass ? 0 : halo.strength, pipelinePasses: bypass ? 1 : composer.passes.length };
    },
    render(camera, width, height) {
      if (bypass) { renderer.render(scene, camera); return; }
      const key = `${width}x${height}`;
      if (dimensions !== key) { dimensions = key; composer.setSize(width, height); }
      base.camera = camera;
      composer.render();
    },
  };
};

const reflection: Builder = ({scene, renderer, release}) => {
  scene.background = new T.Color(0x273334);
  lightScene(scene, .85);
  floor(scene, 0x54615b);
  const target = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  const probe = new T.CubeCamera(.1, 40, target);
  probe.position.y = 1.7;
  scene.add(probe);
  release.push(() => target.dispose());
  const material = new T.MeshStandardMaterial({ color: 0xe8eddf, metalness: 1, roughness: .06, envMap: target.texture });
  const mirror = mesh(scene, new T.SphereGeometry(1.52, 64, 36), material, 0, probe.position.y);
  const stand = mesh(scene, new T.TorusGeometry(1.25,.15,16,48), surface(0x9b8d78), 0,.2);
  stand.rotation.x = Math.PI/2;
  const accent = mesh(scene, new T.BoxGeometry(.7,2.9,1.8), new T.MeshBasicMaterial({color:0xe28a55}));
  for (const [x,z,color] of [[-4,-2,0x578f8a],[2,-4,0xcecc9c],[0,5,0xe5ded2]]) {
    const panel = mesh(scene, new T.PlaneGeometry(3,3.6), new T.MeshBasicMaterial({color,side:T.DoubleSide}),x,2.15,z);
    panel.lookAt(0,1,0);
  }
  let captured = NaN;
  function placeAccent(angle: number) {
    const az = T.MathUtils.degToRad(angle);
    accent.position.set(Math.sin(az)*3.3, 1.45, -Math.cos(az)*3.3);
    accent.rotation.y = -az;
  }
  return { update(values) {
    const captureAngle = values.toggle ? values.frozenAngle ?? values.first : values.first;
    material.envMapIntensity = values.second;
    if (captured !== captureAngle) {
      placeAccent(captureAngle);
      mirror.visible = false;
      try { probe.update(renderer,scene); captured = captureAngle; }
      finally { mirror.visible = true; }
    }
    placeAccent(values.first);
    return { cubeFaces: 6, cubeSize: "128 × 128", liveObject: values.first, capturedAngle: captured };
  } };
};

const instancing: Builder = ({scene}) => {
  scene.background = new T.Color(0x253734);
  lightScene(scene);
  const geometry = new T.BoxGeometry(.7,.52,.7);
  const material = surface(0xffffff, .25, .42);
  const batch = new T.InstancedMesh(geometry, material, 256);
  batch.frustumCulled = false;
  scene.add(batch);
  const singles = new T.Group();
  scene.add(singles);
  const cubes = Array.from({ length: 256 }, () => mesh(singles,geometry,material.clone()));
  const transform = new T.Object3D(), color = new T.Color();
  let lastCount = 0, lastDepth = -1;
  return { update(values) {
    const side = values.first, count = side * side;
    batch.visible = !values.toggle;
    singles.visible = values.toggle;
    if (side !== lastCount || values.second !== lastDepth) {
      lastCount = side; lastDepth = values.second;
      batch.count = count;
      for (let i = 0; i < cubes.length; i++) {
        cubes[i].visible = i < count;
        if (i >= count) continue;
        const x = i % side - (side - 1) / 2, z = Math.floor(i / side) - (side - 1) / 2;
        const y = Math.sin(x * .64) * Math.cos(z * .5);
        transform.position.set(x * 9 / side, .9 + y * values.second, z * 9 / side);
        transform.scale.setScalar(10 / side);
        transform.rotation.y = y * .45;
        transform.updateMatrix();
        batch.setMatrixAt(i, transform.matrix);
        color.setHSL(.41 - y * .27, .39 + .13 * y, .53 + .11 * y);
        batch.setColorAt(i, color);
        cubes[i].position.copy(transform.position);
        cubes[i].scale.copy(transform.scale);
        cubes[i].rotation.copy(transform.rotation);
        (cubes[i].material as T.MeshStandardMaterial).color.copy(color);
      }
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
    return { instances: count, batchMode: values.toggle ? "Mesh" : "InstancedMesh" };
  } };
};

const exposure: Builder = context => {
  const {scene,renderer} = context;
  scene.background = new T.Color(0x2a2724);
  environment(context);
  scene.environmentIntensity = .32;
  const light = lightScene(scene, .25);
  floor(scene, 0x494744);
  for (const [index,color] of [0x477971,0xcb653c,0xe6cbaa,0xfff9e6].entries()) {
    const x = (index-1.5)*2.3;
    mesh(scene,new T.CylinderGeometry(.97,1.13,.38,48),surface(0x67645b),x,.19);
    const object = mesh(scene,new T.BoxGeometry(1.38,1.72,1.36),surface(color,.18,.42),x,1.27);
    object.rotation.y = -.21;
  }
  let previous: boolean | undefined;
  return { update(values) {
    renderer.toneMappingExposure = values.first;
    if (previous !== values.toggle) {
      previous = values.toggle;
      renderer.toneMapping = values.toggle ? T.LinearToneMapping : T.ACESFilmicToneMapping;
    }
    light.intensity = values.second;
    return { exposure: renderer.toneMappingExposure, intensity: light.intensity, mapping: values.toggle ? "Linear" : "ACES" };
  } };
};

const free: Builder = context => {
  const {scene} = context;
  scene.background = new T.Color(0x293331);
  environment(context);
  scene.environmentIntensity = .45;
  floor(scene, 0x535650);
  const base = mesh(scene,new T.CylinderGeometry(2,2.25,.28,72),surface(0x8a8577),0,.14);
  const grid = new T.GridHelper(13,13,0x8f9f94,0x55665e);
  grid.position.y = .003;
  scene.add(grid, new T.AxesHelper(2.65));
  const models = {
    sphere: new T.SphereGeometry(1.48,64,40), cube: new T.BoxGeometry(2.25,2.25,2.25,4,4,4),
    knot: new T.TorusKnotGeometry(.9,.31,144,26), torus: new T.TorusGeometry(1.06,.43,32,72),
  };
  const object = mesh(scene,models.knot,new T.MeshPhysicalMaterial({ color: 0x61a093 }),0,1.79);
  object.rotation.set(.2,-.3,.15);
  const lights = {
    directional: new T.DirectionalLight(0xffebcd,3), point: new T.PointLight(0xffb66d,90,0,2),
    spot: new T.SpotLight(0xf9e8cd,85,0,.44,.35,2), ambient: new T.AmbientLight(0xe7ebe0,1.7),
  };
  scene.add(...Object.values(lights));
  const proxy = mesh(scene,new T.SphereGeometry(.13,20,12),new T.MeshBasicMaterial({color:0xffc971}));
  const marker = new T.ArrowHelper(new T.Vector3(0,-1,0),proxy.position,1.4,0xeac681,.24,.12);
  scene.add(marker);
  const material = object.material as T.MeshPhysicalMaterial;
  context.release.push(() => Object.values(models).forEach(model => { if (model !== object.geometry) model.dispose(); }));
  return { update(values) {
    object.geometry = models[values.model];
    material.roughness = values.material === "matte" ? .95 : values.first;
    material.metalness = values.material === "metal" ? 1 : 0;
    material.clearcoat = values.material === "ceramic" ? .75 : 0;
    material.wireframe = values.material === "wireframe";
    const az = T.MathUtils.degToRad(values.second);
    const light = lights[values.light];
    for (const source of Object.values(lights)) source.visible = source === light;
    light.position.set(4 * Math.sin(az),4.4,4 * Math.cos(az));
    proxy.position.copy(light.position);
    proxy.visible = marker.visible = values.light !== "ambient";
    marker.position.copy(proxy.position);
    marker.setDirection(light.position.clone().normalize().negate());
    grid.visible = base.visible = !values.toggle;
    return { triangles: (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3, roughness: material.roughness, metalness: material.metalness };
  } };
};

export type GraphicsMode = AdvancedGraphicsMode | "free";
const builders: Record<GraphicsMode, Builder> = { shadows, coating, particles, terrain, ocean, skeleton, shader, bloom, reflection, instancing, exposure, free };

export function createGraphicsScene(mode: GraphicsMode, renderer: T.WebGLRenderer) {
  return createGraphicsSceneFromBuilder(builders[mode], renderer);
}

export function createGraphicsSceneFromBuilder(build: GraphicsBuilder, renderer: T.WebGLRenderer) {
  const scene = new T.Scene();
  const release: (() => void)[] = [];
  const experiment = build({ scene, renderer, release });
  return { ...experiment, scene, dispose() {
    const resources = new Set<T.BufferGeometry | T.Material>();
    scene.traverse(object => {
      const renderable = object as Partial<T.Mesh>;
      if (renderable.geometry) resources.add(renderable.geometry);
      if (renderable.material) for (const material of [renderable.material].flat()) resources.add(material);
    });
    release.forEach(dispose => dispose());
    scene.traverse(object => {
      if (object instanceof T.Light && "shadow" in object) (object as T.DirectionalLight).shadow?.dispose();
      if (object instanceof T.InstancedMesh) object.dispose();
    });
    resources.forEach(resource => resource.dispose());
  } };
}
