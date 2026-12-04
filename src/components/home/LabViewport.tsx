"use client";

import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import * as T from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { VisualFallback,useStageVisibility } from "./HardwareCanvas";
import { decisionSpec,teapotSpec } from "./labModels";
import { useHomeReducedMotion } from "./useHomeReducedMotion";

function Figure({scene,value,onRead,ready}:{scene:number;value:number;onRead:(n:string)=>void;ready:()=>void}){
  const {gl,camera,size}=useThree(),world=useThree(s=>s.scene);
  const group=useRef<T.Group>(null);
  const env=useLoader(HDRLoader,"/home-media/studio-09.hdr");
  const reduced=useHomeReducedMotion();
  const item=useMemo(()=>scene===0?teapotSpec(value):decisionSpec(value),[scene,value]);
  useLayoutEffect(()=>{
    gl.localClippingEnabled=true;
    env.mapping=T.EquirectangularReflectionMapping; world.environment=env;world.environmentRotation.y=1.57;world.environmentIntensity=1.18;
    onRead("triangles" in item?item.triangles.toLocaleString("en-US")+" 个三角形":"留出损失 "+Number(item.result.trial.metrics["Held-out loss"]).toFixed(4));
    ready();
    return ()=>{world.environment=null;};
  },[item,env,gl,world,onRead,ready]);
  useEffect(()=>()=>{item.geometry.dispose();if("ribs" in item)item.ribs.dispose();},[item]);
  const wire=useMemo(()=>new T.WireframeGeometry(item.geometry),[item]);
  useEffect(()=>()=>wire.dispose(),[wire]);
  const cut=useMemo(()=>[new T.Plane(new T.Vector3(-1,0,0),.19)],[ ]);
  const reverse=useMemo(()=>[new T.Plane(new T.Vector3(1,0,0),-.19)],[ ]);
  useFrame(({clock,pointer})=>{
    if(!group.current)return;
    const t=reduced?0:clock.elapsedTime;
    group.current.rotation.y=(scene===0?-.18:-.46)+Math.sin(t*.19)*.073+(reduced?0:pointer.x*.07);
    const distance=size.width/size.height<1.1?8.9:7.55;
    camera.position.set(scene===0?.10:1.38,scene===0?2.65:3.45,distance*.89);
    camera.lookAt(0,0,0);
  });
  return <group ref={group}>
    {"triangles" in item?<>
      <mesh geometry={item.geometry}><meshPhysicalMaterial clippingPlanes={cut} color={0xd2d2d2} roughness={.22} metalness={.93} clearcoat={.35}/></mesh>
      <mesh geometry={item.geometry}><meshStandardMaterial clippingPlanes={reverse} color={0x191919} roughness={.44} metalness={.38} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1}/></mesh>
      <lineSegments geometry={wire}><lineBasicMaterial clippingPlanes={reverse} color={0xeaeaea} transparent opacity={.77}/></lineSegments>
    </>:<>
      <mesh geometry={item.geometry}><meshPhysicalMaterial vertexColors roughness={.4} metalness={.5} side={T.DoubleSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1}/></mesh>
      <lineSegments geometry={item.ribs}><lineBasicMaterial color={0xececec} transparent opacity={.79}/></lineSegments>
    </>}
  </group>;
}

// A projected wire mesh or prediction map still responds to the same control without WebGL.
function FlatFigure({scene,value,onRead}:{scene:number;value:number;onRead:(n:string)=>void}){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current!,ctx=canvas.getContext("2d")!;
    const width=canvas.width=720,height=canvas.height=430;ctx.clearRect(0,0,width,height);
    if(scene===0){
      const {geometry,triangles}=teapotSpec(value),wire=new T.WireframeGeometry(geometry),p=wire.getAttribute("position");
      const camera=new T.PerspectiveCamera(36,width/height,.1,30);camera.position.set(1.4,2.4,5.9);camera.lookAt(0,0,0);camera.updateMatrixWorld();
      const v=new T.Vector3();ctx.lineWidth=.65;ctx.strokeStyle="#bbb";ctx.beginPath();
      for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).project(camera);const x=(v.x+1)*width/2,y=(1-v.y)*height/2;if(i%2)ctx.lineTo(x,y);else ctx.moveTo(x,y);}
      ctx.stroke();wire.dispose();geometry.dispose();onRead(triangles.toLocaleString("en-US")+" 个三角形");
    }else{
      const {geometry,ribs,result}=decisionSpec(value),n=result.gridSize,cell=height/n;
      result.grid.forEach((v,i)=>{const k=Math.round((v+1)*90+30);ctx.fillStyle=`rgb(${k},${k},${k})`;ctx.fillRect((width-height)/2+(i%n)*cell,Math.floor(i/n)*cell,cell-.7,cell-.7);});
      onRead("留出损失 "+Number(result.trial.metrics["Held-out loss"]).toFixed(4));geometry.dispose();ribs.dispose();
    }
  },[scene,value,onRead]);
  return <canvas ref={ref} className="av-flat-lab"/>;
}

export function LabViewport({scene,value,onRead}:{scene:number;value:number;onRead:(n:string)=>void}){
  const host=useRef<HTMLDivElement>(null),visible=useStageVisibility(host),reduce=useHomeReducedMotion();
  const [boot,setBoot]=useState(false),[gpu,setGpu]=useState(false),[ready,setReady]=useState(false);
  const mark=useCallback(()=>setReady(true),[]);
  useEffect(()=>{
    if(!visible||boot)return;setBoot(true);
    const probe=document.createElement("canvas").getContext("webgl2");
    const save=(navigator as Navigator&{connection?:{saveData:boolean}}).connection?.saveData;
    setGpu(!!probe&&!save);probe?.getExtension("WEBGL_lose_context")?.loseContext();
  },[visible,boot]);
  return <div ref={host} className="av-lab-view" role="img" aria-label={scene===0?"犹他茶壶的金属曲面与三角网格":"神经网络在二维输入上的预测曲面"}>
    {boot&&!ready&&<FlatFigure scene={scene} value={value} onRead={onRead}/>}
    {gpu&&<div className="av-lab-gl" style={{opacity:ready?1:0}}><VisualFallback><Canvas dpr={[1,1.45]} frameloop={visible?(reduce?"demand":"always"):"never"} camera={{position:[0,2.6,6.7],fov:37}} gl={{antialias:true,alpha:true,toneMapping:T.AgXToneMapping}}
      onCreated={({gl})=>gl.domElement.addEventListener("webglcontextlost",()=>{setGpu(false);setReady(false);},{once:true})}>
      <directionalLight position={[-3,6,3]} intensity={2.15}/><directionalLight position={[3,2,-4]} intensity={2.5}/><ambientLight intensity={.27}/>
      <Suspense fallback={null}><Figure key={scene} scene={scene} value={value} onRead={onRead} ready={mark}/></Suspense>
    </Canvas></VisualFallback></div>}
  </div>;
}

