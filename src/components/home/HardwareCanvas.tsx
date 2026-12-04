"use client";

import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import * as T from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { buildSilicon, type Exhibit } from "./siliconScene";
import { buildTraversal, buildRoutes, buildFeatureMaps } from "./computationScenes";

export type HardwareMotion = { progress:number; x:number; y:number; reduced:boolean; opened:boolean|null };
export class VisualFallback extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?null:this.props.children;}
}

export function useStageVisibility(host: RefObject<HTMLElement|null>) {
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    let onScreen=false;
    const sync=()=>setVisible(onScreen&&!document.hidden);
    const io=new IntersectionObserver(([entry])=>{onScreen=entry.isIntersecting;sync();});
    io.observe(host.current!);document.addEventListener("visibilitychange",sync);
    return ()=>{io.disconnect();document.removeEventListener("visibilitychange",sync);};
  },[host]);
  return visible;
}

function FocusPass(){
  const {gl,scene,camera,size}=useThree();
  const passes=useMemo(()=>{
    const composer=new EffectComposer(gl);
    const render=new RenderPass(scene,camera);
    const lens=new BokehPass(scene,camera,{focus:9,aperture:.00012,maxblur:.0021});
    const output=new OutputPass();
    composer.addPass(render);composer.addPass(lens);composer.addPass(output);
    return {composer,render,lens,output};
  },[gl,scene,camera]);
  useEffect(()=>{passes.composer.setSize(size.width,size.height);},[passes,size]);
  useEffect(()=>()=>{passes.render.dispose();passes.lens.dispose();passes.output.dispose();passes.composer.dispose();},[passes]);
  useFrame(()=>{passes.lens.materialBokeh.uniforms.focus.value=camera.position.length()-.24;passes.composer.render();},1);
  return null;
}

function Carrier(){
  const asset=useLoader(GLTFLoader,"/home-media/pcb-carrier.glb",loader=>loader.setMeshoptDecoder(MeshoptDecoder));
  const board=useMemo(()=>asset.scene.clone(true),[asset]);
  useLayoutEffect(()=>{
    const materials:T.MeshStandardMaterial[]=[];
    board.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      const m=(o.material as T.MeshStandardMaterial).clone();o.material=m;
      m.color.setHex(0x828282);m.envMapIntensity=.38;m.roughness=.94;
      m.aoMap??=m.roughnessMap;m.aoMapIntensity=1.65;materials.push(m);
      o.receiveShadow=true;o.castShadow=true;
    });
    return ()=>materials.forEach(m=>m.dispose());
  },[board]);
  return <primitive object={board} scale={36} position={[.9,-.68,.7]} dispose={null}/>;
}

function useExhibit(build:()=>Exhibit) {
  const [object,setObject]=useState<Exhibit>();
  useLayoutEffect(()=>{
    const item=build();setObject(item);
    return ()=>{
      const mats=new Set<T.Material>();
      item.group.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>mats.add(m));}});
      mats.forEach(m=>m.dispose());
    };
  },[build]);
  return object;
}
function Sculpture({index,movement,ready}:{index:number;movement:RefObject<HardwareMotion>;ready:()=>void}){
  const maps=useLoader(T.TextureLoader,["/home-media/silicon-die.webp","/home-media/silicon-relief.webp","/home-media/metal-mask.webp","/home-media/control-macro.webp"]);
  const factory=useMemo(()=>[()=>buildSilicon(maps),buildTraversal,buildRoutes,buildFeatureMaps][index],[maps,index]);
  const item=useExhibit(factory);
  const {camera,size,invalidate}=useThree();
  const env=useLoader(HDRLoader,"/home-media/studio-09.hdr");
  const scene=useThree(s=>s.scene);
  useLayoutEffect(()=>{env.mapping=T.EquirectangularReflectionMapping;scene.environment=env;scene.environmentIntensity=.39;scene.environmentRotation.set(.48,2.72,-.22);return ()=>{scene.environment=null;};},[env,scene]);
  const smooth=useRef({p:0,x:0,y:0,t:0,boot:true});
  useLayoutEffect(()=>{smooth.current.boot=true;invalidate();},[item,size,invalidate]);
  useFrame((_,dt)=>{
    if(!item) return;
    const s=smooth.current,input=movement.current,mobile=size.width<730;
    const speed=input.reduced||s.boot?1:1-Math.exp(-Math.min(dt,.1)*5.7);
    s.p=T.MathUtils.lerp(s.p,input.opened===null?input.progress:Number(input.opened),speed);
    s.x=T.MathUtils.lerp(s.x,input.x,speed);s.y=T.MathUtils.lerp(s.y,input.y,speed);
    if(!input.reduced) s.t+=Math.min(dt,.1);
    item.pose(s.p,s.t);
    const portrait=size.width/size.height<.88;
    const angle=([.71,.71,.18,.34][index])+s.p*.27+Math.sin(s.t*.11)*.035+s.x*.085;
    const distance=([9.05,7.6,8.95,8.65][index])*(portrait?(index===1?1.30:1.55):1)-s.p*.61;
    const height=([5.45,4.05,4.2,3.68][index])*(portrait?1.25:1)+s.p*.57+s.y*.25;
    const targetY=index===0?.05+s.p*.35:0;
    camera.position.set(Math.sin(angle)*distance,height,Math.cos(angle)*distance);
    camera.lookAt(0,targetY,0);
    if(camera instanceof T.PerspectiveCamera){
      camera.fov=mobile?36:33;
      camera.setViewOffset(size.width,size.height,-size.width*(portrait?.015:.025),-size.height*(portrait?.045:.025),size.width,size.height);
      camera.updateProjectionMatrix();
    }
    if(s.boot){s.boot=false;ready();}
  });
  return item?<primitive object={item.group} dispose={null}/>:null;
}

export function HardwareCanvas({index,state,ready,onLoss}:{index:number;state:RefObject<HardwareMotion>;ready:()=>void;onLoss:()=>void}){
  const host=useRef<HTMLDivElement>(null);
  const visible=useStageVisibility(host);
  const [profile,setProfile]=useState<{light:boolean;dof:boolean}|null>(null);
  useEffect(()=>{
    const nav=navigator as Navigator&{connection?:{saveData:boolean};deviceMemory?:number};
    if(nav.connection?.saveData) return;
    const probe=document.createElement("canvas").getContext("webgl2");
    if(!probe) return;
    const ext=probe.getExtension("WEBGL_debug_renderer_info");
    const gpu=ext?String(probe.getParameter(ext.UNMASKED_RENDERER_WEBGL)):"";
    probe.getExtension("WEBGL_lose_context")?.loseContext();
    const light=innerWidth<730||/swiftshader|llvmpipe/i.test(gpu)||(nav.deviceMemory??8)<5;
    setProfile({light,dof:!light&&navigator.hardwareConcurrency>=8});
  },[]);
  return <div ref={host} className="av-hardware-canvas">{profile&&<VisualFallback><Canvas
    shadows="percentage" frameloop={visible?"always":"never"} dpr={profile.light?1:[1,1.5]}
    gl={{alpha:true,antialias:true,powerPreference:"high-performance",toneMapping:T.AgXToneMapping}}
    onCreated={({gl})=>{RectAreaLightUniformsLib.init();gl.setClearColor(0x080808,profile.dof?1:0);gl.domElement.addEventListener("webglcontextlost",onLoss,{once:true});}}
    camera={{position:[5,5,7],near:.1,far:55}}>
    <ambientLight intensity={.07}/>
    <directionalLight color="white" position={[-4,6,-3]} intensity={1.05} castShadow shadow-mapSize={[1024,1024]} shadow-normalBias={.008} shadow-bias={-.0002}/>
    <rectAreaLight color="white" intensity={14} width={4.1} height={1.2} position={[-3.1,3.2,2.2]} onUpdate={light=>light.lookAt(0,0,0)}/>
    <rectAreaLight color="white" intensity={18} width={1.1} height={4.7} position={[3.4,3.1,-3.5]} onUpdate={light=>light.lookAt(0,0,0)}/>
    <hemisphereLight args={[0xe4e4e4,0x191919,.15]}/>
    <mesh receiveShadow rotation-x={-Math.PI/2} position-y={index===0?-.427:-2.81}><planeGeometry args={[44,44]}/><shadowMaterial opacity={.48}/></mesh>
    <fog attach="fog" args={[0x0b0b0b,9.7,19]}/>
    <Suspense fallback={null}>{index===0&&<Carrier/>}<Sculpture key={index} index={index} movement={state} ready={ready}/>{profile.dof&&index===0&&<FocusPass/>}</Suspense>
  </Canvas></VisualFallback>}</div>;
}

