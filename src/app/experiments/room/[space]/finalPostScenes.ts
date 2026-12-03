import * as T from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { AfterimagePass } from "three/addons/postprocessing/AfterimagePass.js";
import { RenderPixelatedPass } from "three/addons/postprocessing/RenderPixelatedPass.js";
import { SobelOperatorShader } from "three/addons/shaders/SobelOperatorShader.js";
import { LuminosityShader } from "three/addons/shaders/LuminosityShader.js";
import { HalftoneShader } from "three/addons/shaders/HalftoneShader.js";
import { RGBShiftShader } from "three/addons/shaders/RGBShiftShader.js";
import { HorizontalBlurShader } from "three/addons/shaders/HorizontalBlurShader.js";
import { VerticalBlurShader } from "three/addons/shaders/VerticalBlurShader.js";
import { KaleidoShader } from "three/addons/shaders/KaleidoShader.js";
import type { GraphicsBuilder } from "./graphicsScenes";
import type {finalGraphics} from "@/lib/experiments/finalGraphics";

function make(mode:keyof typeof finalGraphics):GraphicsBuilder {
 return ({renderer,scene,release})=>{
  scene.background=new T.Color(0x243431);
  scene.add(new T.HemisphereLight(0xfff4dd,0x355953,2));
  const sun=new T.DirectionalLight(0xffe3b3,2);sun.position.set(3,5,6);scene.add(sun);
  const rig=new T.Group();rig.position.y=1.25;scene.add(rig);
  const geometries={
   sobel:()=>new T.IcosahedronGeometry(.78,0),halftone:()=>new T.SphereGeometry(.75,24,16),
   chromatic:()=>new T.TorusGeometry(.64,.13,12,40),separable:()=>new T.BoxGeometry(.16,1.5,.22),
   kaleido:()=>new T.ConeGeometry(.58,1.4,3),pixelated:()=>new T.DodecahedronGeometry(.78,0),
   afterimage:()=>new T.OctahedronGeometry(.55)
  };
  const geometry=geometries[mode](),colors=[0xc45c39,0xe3bf5a,0x59b59c,0xdee6d4];
  const count=mode==="separable"?18:mode==="afterimage"?2:7;
  for(let i=0;i<count;i++){
   const a=i/count*Math.PI*2;
   const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color:colors[i%4],flatShading:mode==="pixelated"}));
   mesh.position.set(Math.cos(a)*1.65,Math.sin(a)*.9,(i%3)*.16);mesh.rotation.z=mode==="separable"?(i%2)*Math.PI/2:a/2;rig.add(mesh);
  }
  const camera=new T.PerspectiveCamera();
  const composer=new EffectComposer(renderer);composer.setPixelRatio(1);
  const raster=new RenderPass(scene,camera);composer.addPass(raster);
  const shaders={sobel:SobelOperatorShader,halftone:HalftoneShader,chromatic:RGBShiftShader,separable:HorizontalBlurShader,kaleido:KaleidoShader};
  const primary=mode in shaders?new ShaderPass(shaders[mode as keyof typeof shaders]):undefined;
  const grey=mode==="sobel"?new ShaderPass(LuminosityShader):undefined;
  const vertical=mode==="separable"?new ShaderPass(VerticalBlurShader):undefined;
  const pixel=mode==="pixelated"?new RenderPixelatedPass(4,scene,camera):undefined;
  const trail=mode==="afterimage"?new AfterimagePass():undefined;
  const effects=[grey,primary,vertical,pixel,trail].filter(p=>p!==undefined);
  effects.forEach(p=>composer.addPass(p));composer.addPass(new OutputPass());
  release.push(()=>{composer.passes.forEach(p=>p.dispose());composer.dispose();});
  let first=1,second=1,lastW=0,lastH=0;
  return {needsFrame:()=>mode==="afterimage",update(v,seconds){
   first=v.first;second=v.second;effects.forEach(p=>{p.enabled=!v.toggle;});raster.enabled=!pixel||v.toggle;
   if(mode==="sobel")rig.rotation.y=T.MathUtils.degToRad(second);
   if(trail){trail.uniforms.damp.value=first;rig.rotation.z=seconds*second;}
   if(pixel){if(pixel.pixelSize!==first)pixel.setPixelSize(first);pixel.normalEdgeStrength=second;}
   return {pipelinePasses:composer.passes.filter(p=>p.enabled).length,instances:count};
  },render(current,w,h){
   raster.camera=current;if(pixel)pixel.camera=current;
   if(w!==lastW||h!==lastH){composer.setSize(w,h);lastW=w;lastH=h;}
   const u=primary?.uniforms;
   if(u)switch(mode){
    case "sobel":u.resolution.value.set(w/first,h/first);break;
    case "chromatic":u.amount.value=first/1000;u.angle.value=T.MathUtils.degToRad(second);break;
    case "halftone":u.width.value=w;u.height.value=h;u.radius.value=first;u.rotateR.value=T.MathUtils.degToRad(second);break;
    case "separable":u.h.value=first/w;if(vertical)vertical.uniforms.v.value=second/h;break;
    case "kaleido":u.sides.value=first;u.angle.value=T.MathUtils.degToRad(second);break;
   }
   composer.render();
  }};
 };
}
export const finalPostScenes={sobel:make("sobel"), halftone:make("halftone"), chromatic:make("chromatic"), separable:make("separable"), kaleido:make("kaleido"), pixelated:make("pixelated"), afterimage:make("afterimage")};
