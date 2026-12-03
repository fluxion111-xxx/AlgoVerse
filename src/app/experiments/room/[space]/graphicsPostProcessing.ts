import * as T from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { SSAOPass } from "three/addons/postprocessing/SSAOPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { SSRPass } from "three/addons/postprocessing/SSRPass.js";
import { SSAARenderPass } from "three/addons/postprocessing/SSAARenderPass.js";
import { FXAAPass } from "three/addons/postprocessing/FXAAPass.js";
import type { GraphicsBuilder, SceneContext } from "./graphicsScenes";

const material = (color:number, roughness=.77) => new T.MeshStandardMaterial({color,roughness});
function place(scene:T.Scene, geometry:T.BufferGeometry, surface:T.Material, x=0, y=0, z=0) {
  const object = new T.Mesh(geometry,surface); object.position.set(x,y,z); scene.add(object); return object;
}
function lighting(scene:T.Scene,color:number, contrast=1.6) {
  scene.background = new T.Color(color);
  const sun = new T.DirectionalLight(0xffeac8,contrast);
  sun.position.set(-4,8,5);
  scene.add(sun,new T.HemisphereLight(0xe6efed,0x625245,1.55));
}

function pipeline(context:SceneContext, scale:number) {
  const {renderer,release} = context;
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(1);
  release.push(() => { for (const pass of composer.passes) pass.dispose(); composer.dispose(); });
  let lastWidth = 0, lastHeight = 0;
  return { composer, draw(width:number,height:number) {
    if (width !== lastWidth || height !== lastHeight) {
      composer.setSize(Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)));
      lastWidth = width; lastHeight = height;
    }
    composer.render();
  } };
}

export const occlusion: GraphicsBuilder = context => {
  const {scene} = context;
  lighting(scene,0x3a413a,.8);
  const stone = material(0xc8b99b);
  place(scene,new T.BoxGeometry(12,.28,11),stone,0,-.14);
  place(scene,new T.BoxGeometry(12,4.4,.32),stone,0,2.2,-4.4);
  const columns = new T.CylinderGeometry(.48,.62,3.6,30);
  const plinth = new T.BoxGeometry(1.42,.31,1.42);
  for (let x=-4;x<=4;x+=2) {
    const z = x % 4 === 0 ? -2.9 : -.9;
    place(scene,columns,stone,x,1.99,z);
    place(scene,plinth,stone,x,.16,z);
  }
  place(scene,new T.BoxGeometry(2.6,.21,2.6),material(0xa47155),1.5,.115,1.8);
  place(scene,new T.BoxGeometry(1.6,.61,1.6),stone,1.5,.51,1.8);
  place(scene,new T.IcosahedronGeometry(.76,2),material(0x7a9786),1.5,1.36,1.8);
  const pass = new SSAOPass(scene,new T.PerspectiveCamera(42,1,.1,180),1,1,16);
  const {composer,draw} = pipeline(context,.7);
  composer.addPass(pass); composer.addPass(new OutputPass());
  return {
    update(v) { pass.kernelRadius = v.first; pass.maxDistance = v.second; pass.output = v.toggle ? SSAOPass.OUTPUT.SSAO : SSAOPass.OUTPUT.Default;
      return { kernel:v.first, depthDelta:v.second, viewChannel:v.toggle ? "AO" : "Color + AO" }; },
    render(camera,w,h) { pass.camera = camera; draw(w,h); },
  };
};

export const focus: GraphicsBuilder = context => {
  const {scene} = context;
  lighting(scene,0x323337);
  place(scene,new T.BoxGeometry(16,.18,28),material(0x7d7464),0,-.09,-4);
  const riser = new T.CylinderGeometry(.5,.69,.65,40);
  const y = 1.18;
  for (const [x,z,color] of [[-2.75,4.2,0xc86d4b],[0,0,0xcba56d],[2.6,-4.7,0x579085]]) {
    place(scene,riser,material(color),x,.325,z);
    place(scene,new T.CircleGeometry(.88,48),new T.MeshBasicMaterial({color}),x,y,z);
    for (let i=1;i<=4;i++) place(scene,new T.RingGeometry(i*.156,i*.156+.045,60),new T.MeshBasicMaterial({color:0xf0e8cd}),x,y,z+.011);
    place(scene,new T.SphereGeometry(.10,18,12),new T.MeshBasicMaterial({color:0x262722}),x,y,z+.023);
  }
  for (let i=0;i<7;i++) place(scene,new T.BoxGeometry(.07,.03,.97),material(0xb9a789),4.3,.016,4.7-1.5*i);
  const dummy = new T.PerspectiveCamera(42,1,.1,180);
  const raster = new RenderPass(scene,dummy);
  const pass = new BokehPass(scene,dummy,{focus:10,aperture:.022,maxblur:.025});
  const uniforms = pass.uniforms as {focus:T.IUniform<number>;aperture:T.IUniform<number>};
  const {composer,draw} = pipeline(context,.72);
  composer.addPass(raster); composer.addPass(pass); composer.addPass(new OutputPass());
  return {
    update(v) { uniforms.focus.value = v.first; uniforms.aperture.value = v.second; pass.enabled = !v.toggle;
      return { focusDistance:v.first, aperture:v.toggle ? 0 : v.second, pipelinePasses:v.toggle ? 2 : 3 }; },
    render(camera,w,h) { raster.camera = pass.camera = camera; draw(w,h); },
  };
};

export const ssr: GraphicsBuilder = context => {
  const {scene,renderer} = context;
  lighting(scene,0x1a302e,1.7);
  const floor = place(scene,new T.BoxGeometry(15,.2,15),material(0x697b6c,.2),0,-.1);
  const colors = [0xe49b59,0x5cb4a3,0xcd7058,0xe3ca86];
  for (let i=0;i<4;i++) {
    const x = (i-1.5)*2.5, z = -1.6+(i%2)*1.8;
    const panel = new T.MeshStandardMaterial({color:colors[i],emissive:colors[i],emissiveIntensity:.48});
    place(scene,new T.BoxGeometry(.48,2.9,.66),panel,x,1.66,z);
    place(scene,new T.BoxGeometry(.88,.24,1.09),material(0x434137),x,.12,z);
  }
  place(scene,new T.BoxGeometry(8,.5,.8),material(0x786957),0,3.25,-2.85);
  const dummy = new T.PerspectiveCamera(42,1,.1,180);
  const pass = new SSRPass({renderer,scene,camera:dummy,width:1,height:1,selects:[floor],groundReflector:null});
  pass.resolutionScale = .66;
  pass.opacity = .88;
  pass.distanceAttenuation = true;
  const {composer,draw} = pipeline(context,.68);
  composer.addPass(pass); composer.addPass(new OutputPass());
  return {
    update(v) { pass.maxDistance = v.first; pass.thickness = v.second; pass.output = v.toggle ? SSRPass.OUTPUT.SSR : SSRPass.OUTPUT.Default;
      return { rayDistance:v.first, thickness:v.second, viewChannel:v.toggle ? "SSR" : "Color + SSR" }; },
    render(camera,w,h) { pass.camera = camera; draw(w,h); },
  };
};

export const antialias: GraphicsBuilder = context => {
  const {scene,renderer} = context;
  scene.background = new T.Color(0x21302d);
  const paint = new T.MeshBasicMaterial({color:0xf2dcb3});
  const wire = new T.BoxGeometry(.045,3.3,.05);
  for (let i=0;i<32;i++) {
    const bar = place(scene,wire,paint,(i-15.5)*.224,1.65,-i*.155);
    bar.rotation.z = -.31;
  }
  const rail = place(scene,new T.BoxGeometry(8.6,.065,.1),paint,0,2.7,-2.55);
  rail.rotation.y = .61;
  place(scene,new T.TorusGeometry(.68,.052,12,72),new T.MeshBasicMaterial({color:0x76c4ba}),-1.85,1.23,1.05).rotation.y = -.5;
  const dummy = new T.PerspectiveCamera(42,1,.1,180);
  const normal = new RenderPass(scene,dummy), superSample = new SSAARenderPass(scene,dummy);
  const fxaa = new FXAAPass();
  const {composer,draw} = pipeline(context,.52);
  composer.addPass(normal); composer.addPass(superSample); composer.addPass(new OutputPass()); composer.addPass(fxaa);
  return {
    update(v) {
      normal.enabled = v.first !== 2; superSample.enabled = v.first === 2; superSample.sampleLevel = v.second; fxaa.enabled = v.first === 1;
      return { aaMethod:["None","FXAA","SSAA"][v.first], aaSamples:v.first === 2 ? 2**v.second : 1 };
    },
    render(camera,w,h) {
      superSample.camera = normal.camera = camera;
      const autoReset = renderer.info.autoReset;
      renderer.info.autoReset = false; renderer.info.reset();
      try { draw(w,h); return { calls:renderer.info.render.calls }; }
      finally { renderer.info.autoReset = autoReset; }
    },
  };
};
