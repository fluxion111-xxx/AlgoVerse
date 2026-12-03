import * as T from "three";
import { WebGLPathTracer } from "three-gpu-pathtracer";
import type { GraphicsBuilder } from "./graphicsScenes";

export const pathTracingScene: GraphicsBuilder = ({scene,renderer,release}) => {
  scene.background = new T.Color(0x090d0f);
  renderer.setPixelRatio(1);
  renderer.toneMappingExposure = 1.32;
  const panel = (width:number, height:number, x:number, y:number, z:number, material:T.Material, rx=0, ry=0) => {
    const object = new T.Mesh(new T.PlaneGeometry(width,height),material);
    object.position.set(x,y,z); object.rotation.set(rx,ry,0); scene.add(object);
  };
  const matte = (color:number) => new T.MeshStandardMaterial({color,roughness:.82});
  const plaster = matte(0xd9d1b9);
  panel(7,7,0,0,0,plaster,-Math.PI/2);
  panel(7,7,0,5.5,0,plaster,Math.PI/2);
  panel(7,5.5,0,2.75,-3.5,plaster);
  panel(7,5.5,-3.5,2.75,0,matte(0xad492f),0,Math.PI/2);
  panel(7,5.5,3.5,2.75,0,matte(0x28766a),0,-Math.PI/2);
  panel(1.75,1.35,0,5.48,-.5,new T.MeshStandardMaterial({ color:0xf7ecd0, emissive:0xffeee0, emissiveIntensity:6 }),Math.PI/2);
  const light = new T.RectAreaLight(0xffeee0,5.5,1.75,1.35);
  light.position.set(0,5.45,-.5); light.rotation.x=-Math.PI/2; scene.add(light);
  const stair = new T.BoxGeometry(1.52,1,1.35);
  const clay = matte(0xc6b298);
  for (let i=0;i<3;i++) {
    const step = new T.Mesh(stair,clay);
    step.position.set(-1.35, .45 + i*.25, .85-i*.79); step.scale.y = .9 + i*.5; scene.add(step);
  }
  const sculpture = new T.Mesh(new T.TorusKnotGeometry(.72,.23,112,20),new T.MeshStandardMaterial({color:0xc4baa6,roughness:.18,metalness:.94}));
  sculpture.position.set(1.42,1.48,-.95); sculpture.rotation.set(.32,.1,.33); scene.add(sculpture);
  const plinth = new T.Mesh(new T.CylinderGeometry(.59,.72,.62,40),clay);
  plinth.position.set(1.42,.31,-.95); scene.add(plinth);

  const tracer = new WebGLPathTracer(renderer);
  tracer.renderDelay = 0;
  tracer.fadeDuration = 0;
  tracer.minSamples = 1;
  tracer.tiles.set(1,1);
  tracer.dynamicLowRes = false;
  tracer.rasterizeScene = false;
  release.push(() => tracer.dispose());
  let cameraKey = "", configured = false, budget = 8, revision = -1, appliedRevision = -1;
  let bounces = 3, scale = .32, invalidated = true;
  return {
    update(values) {
      if (values.first !== bounces || values.toggle !== (scale > .4) || (values.second < budget && values.second < tracer.samples)) invalidated = true;
      bounces = values.first; budget = values.second; scale = values.toggle ? .5 : .32; revision = values.revision;
      return { maxBounces:bounces, sampleBudget:budget, renderScale:scale };
    },
    render(camera,width,height) {
      const key = `${width}:${height}:${camera.position.toArray().join()}:${camera.quaternion.toArray().join()}:${camera.projectionMatrix.elements.join()}`;
      tracer.bounces = bounces;
      tracer.renderScale = scale;
      if (!configured) { tracer.setScene(scene,camera); configured = true; }
      if (key !== cameraKey) { cameraKey = key; tracer.updateCamera(); }
      if (invalidated || appliedRevision !== revision) { tracer.reset(); invalidated = false; appliedRevision = revision; }
      tracer.pausePathTracing = tracer.samples >= budget;
      tracer.renderSample();
      const compiling = (tracer as WebGLPathTracer & {isCompiling: boolean}).isCompiling;
      return { actualSamples: Math.floor(tracer.samples), pathPhase: compiling ? "compiling" : tracer.samples >= budget ? "complete" : "sampling" };
    },
    needsFrame: () => tracer.samples < budget,
  };
};
