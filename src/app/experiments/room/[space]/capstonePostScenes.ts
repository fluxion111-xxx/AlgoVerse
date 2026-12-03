import * as T from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { VignetteShader } from "three/addons/shaders/VignetteShader.js";
import { HueSaturationShader } from "three/addons/shaders/HueSaturationShader.js";
import { BrightnessContrastShader } from "three/addons/shaders/BrightnessContrastShader.js";
import { BleachBypassShader } from "three/addons/shaders/BleachBypassShader.js";
import { FilmShader } from "three/addons/shaders/FilmShader.js";
import { DotScreenShader } from "three/addons/shaders/DotScreenShader.js";
import { VerticalTiltShiftShader } from "three/addons/shaders/VerticalTiltShiftShader.js";
import { SepiaShader } from "three/addons/shaders/SepiaShader.js";
import { MirrorShader } from "three/addons/shaders/MirrorShader.js";
import type { GraphicsBuilder } from "./graphicsScenes";

const recipes = {
  vignette: { shader:VignetteShader, first:"offset", second:"darkness", geometry:()=>new T.TorusKnotGeometry(.7,.22,80,14), count:3 },
  hues: { shader:HueSaturationShader, first:"hue", second:"saturation", geometry:()=>new T.CylinderGeometry(.25,.8,1.5,15), count:4 },
  contrast: { shader:BrightnessContrastShader, first:"brightness", second:"contrast", geometry:()=>new T.SphereGeometry(.83,18,10), count:5 },
  bleach: { shader:BleachBypassShader, first:"opacity", second:null, geometry:()=>new T.TetrahedronGeometry(.95,0), count:6 },
  glint: { shader:FilmShader, first:"intensity", second:"grayscale", geometry:()=>new T.DodecahedronGeometry(.82,1), count:7 },
  dots: { shader:DotScreenShader, first:"scale", second:"angle", geometry:()=>new T.TorusGeometry(.8,.09,8,50), count:8 },
  tilt: { shader:VerticalTiltShiftShader, first:"v", second:"r", geometry:()=>new T.BoxGeometry(.32,1.4,.55,4,6,5), count:9 },
  sepia: { shader:SepiaShader, first:"amount", second:null, geometry:()=>new T.CapsuleGeometry(.36,.85,6,10), count:10 },
  mirror: { shader:MirrorShader, first:"side", second:null, geometry:()=>new T.ConeGeometry(.8,1.55,6), count:11 },
};
function create(key: keyof typeof recipes): GraphicsBuilder {
  return ({scene, renderer, release}) => {
    const recipe=recipes[key], geometry=recipe.geometry(), rig=new T.Group();
    scene.background=new T.Color(0x182828);
    const sun=new T.DirectionalLight(0xffede2,2.5);
    scene.add(sun,new T.HemisphereLight(0xf8f4df,0x405769,1.6),rig);
    sun.position.set(4,5,5);
    rig.position.y=1.2;
    const colors=[0xdb5c34,0xe1b548,0x64b8a4,0x448697,0xffeed4];
    for(let i=0;i<recipe.count;i++){
      const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color:colors[i%colors.length],roughness:.35}));
      const x=i/Math.max(1,recipe.count-1);
      mesh.position.set(3.8*x-1.9, Math.sin(i*1.8)*.75, .4*Math.sin(i*.8));
      mesh.rotation.set(i*.6,i*.7,i*.35);
      mesh.scale.setScalar(.6+(i%4)*.19);
      rig.add(mesh);
    }
    const rendererCamera=new T.PerspectiveCamera();
    const composer=new EffectComposer(renderer);composer.setPixelRatio(1);
    const raster=new RenderPass(scene,rendererCamera), effect=new ShaderPass(recipe.shader);
    composer.addPass(raster); composer.addPass(effect); composer.addPass(new OutputPass());
    release.push(()=>{for(const pass of composer.passes)pass.dispose();composer.dispose();});
    let width=0,height=0;
    return {update(v,t){
      effect.enabled=!v.toggle;
      effect.uniforms[recipe.first].value=v.first;
      if(recipe.second) effect.uniforms[recipe.second].value=key==="glint"?Boolean(v.second):v.second;
      else if(key==="mirror") rig.rotation.y=T.MathUtils.degToRad(v.second);
      else sun.position.set(Math.sin(v.second*Math.PI/180)*5,5,Math.cos(v.second*Math.PI/180)*5);
      if(key==="glint")effect.uniforms.time.value=t;
      return {pipelinePasses:effect.enabled?3:2, instances:recipe.count};
    },render(camera,w,h){
      raster.camera=camera;
      if(width!==w||height!==h){width=w;height=h;composer.setSize(w,h);}
      composer.render();
    }};
  };
}
export const capstonePostScenes = { vignette: create("vignette"), hues: create("hues"), contrast: create("contrast"), bleach: create("bleach"), glint: create("glint"), dots: create("dots"), tilt: create("tilt"), sepia: create("sepia"), mirror: create("mirror") };
