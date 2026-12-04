import * as T from "three";
import { hilbert3D } from "three/addons/utils/GeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { networkEngine } from "@/lib/experiments/network";
import { convolutionWindowLab } from "@/lib/experiments/curriculumAI";
import { combine, type Exhibit } from "./siliconScene";

const silver = () => new T.MeshStandardMaterial({ color:0xd2d2d2,metalness:.9,roughness:.25 });

export function buildTraversal(): Exhibit {
  const group=new T.Group();
  const points=hilbert3D(new T.Vector3(),3.3,1);
  const path=new T.CurvePath<T.Vector3>();
  let last=points[0];
  // Short rounded elbows retain the order and right-angle structure of the traversal.
  for(let i=1;i<points.length-1;i++){
    const corner=points[i];
    const enter=corner.clone().lerp(points[i-1],.13),exit=corner.clone().lerp(points[i+1],.13);
    path.add(new T.LineCurve3(last,enter));
    path.add(new T.QuadraticBezierCurve3(enter,corner,exit));
    last=exit;
  }
  path.add(new T.LineCurve3(last,points.at(-1)!));
  const tube=new T.Mesh(new T.TubeGeometry(path,1000,.087,12,false),silver());
  const probe=new T.Mesh(new T.SphereGeometry(.147,20,16),new T.MeshStandardMaterial({color:0xffffff,roughness:.19,metalness:.48,emissive:0x444444}));
  group.add(tube,probe);group.scale.setScalar(.61);
  return {group,pose(p,t){probe.position.copy(path.getPointAt((.18+t*.032+p*.37)%1));group.rotation.y=-.42+p*.55;}};
}

export function buildRoutes(): Exhibit {
  const group=new T.Group();
  const cfg=networkEngine.preset(24);
  const trial=networkEngine.run(cfg);
  const anchors:Record<string,T.Vector3>={A:new T.Vector3(-3.5,.1,.2),B:new T.Vector3(-.2,1.08,-1.4),C:new T.Vector3(.2,-.53,1.42),D:new T.Vector3(3.45,.3,-.12)};
  const paths=new Map<string,T.CatmullRomCurve3>();
  const rails:T.BufferGeometry[]=[];
  for(const link of ["AB","BD","AC","CD"]) {
    const start=anchors[link[0]],end=anchors[link[1]];
    for(let i=0;i<cfg.packets;i++){
      const offset=(i-(cfg.packets-1)/2)*.064;
      const a=start.clone().add(new T.Vector3(0,0,offset)),b=end.clone().add(new T.Vector3(0,0,offset));
      const mid=a.clone().lerp(b,.53);mid.y+=link[0]==="A"?.29:-.21;
      const curve=new T.CatmullRomCurve3([a,a.clone().lerp(mid,.4),mid,mid.clone().lerp(b,.72),b]);
      rails.push(new T.TubeGeometry(curve,26,.016,6,false));
      paths.set(link+i,curve);
    }
  }
  group.add(combine(rails,silver()));
  for(const position of Object.values(anchors)){
    const coupler=new T.Mesh(new RoundedBoxGeometry(.28,.27,.83,3,.046),new T.MeshStandardMaterial({color:0x939393,metalness:.9,roughness:.22}));
    coupler.position.copy(position);group.add(coupler);
  }
  const events=Array.from({length:cfg.packets},(_,i)=>trial.events.filter(e=>e.packet===i+1));
  const bits=new T.InstancedMesh(new T.SphereGeometry(.059,12,8),new T.MeshStandardMaterial({color:0xffffff,emissive:0x888888,roughness:.21}),cfg.packets);
  bits.frustumCulled=false;group.add(bits);
  const marker=new T.Object3D();
  return {group,pose(p,t){
    for(let i=0;i<events.length;i++){
      const at=((t*7+i*3.1+p*15)%36);
      const j=events[i].findIndex(e=>at<=e.at);
      if(j<0) marker.scale.setScalar(0);
      else{
        const e=events[i][j],start=j?events[i][j-1].at:0;
        marker.scale.set(2.7,.86,.86);
        marker.position.copy(paths.get(e.link+i)!.getPointAt((at-start)/(e.at-start)));
      }
      marker.updateMatrix();bits.setMatrixAt(i,marker.matrix);
    }
    bits.instanceMatrix.needsUpdate=true;
  }};
}

export function buildFeatureMaps(): Exhibit {
  const group=new T.Group(),canvas=document.createElement("canvas");
  canvas.width=canvas.height=16;
  const ctx=canvas.getContext("2d")!;
  ctx.fillStyle="black";ctx.fillRect(0,0,16,16);
  ctx.font="bold 18px Arial";ctx.textAlign="center";ctx.fillStyle="white";ctx.fillText("8",8,14.5);
  const pixels=ctx.getImageData(0,0,16,16).data;
  const input=Array.from({length:16},(_,r)=>Array.from({length:16},(_,c)=>Math.round(pixels[(r*16+c)*4]/17)));
  function edges(rows:number[][]) {
    return rows.map(row=> convolutionWindowLab.run({...convolutionWindowLab.preset(0),convolutionSamples:row}).steps.map(step=>Number(step[4])));
  }
  const transpose=(data:number[][])=>data[0].map((_,i)=>data.map(row=>row[i]));
  const dx=edges(input),dy=transpose(edges(transpose(input)));
  const response=dx.map((row,r)=>row.map((v,c)=>Math.hypot(v,dy[r][c])));
  const panels=[input,dx,dy,response].map((data,layer)=>{
    const plate=new T.Group();
    const geometry=new RoundedBoxGeometry(.128,.13,.065,1,.009);
    const material=new T.MeshStandardMaterial({color:0xffffff,metalness:.6,roughness:.27});
    const cells=new T.InstancedMesh(geometry,material,256);
    const step=new T.Object3D(),shade=new T.Color();
    data.flat().forEach((v,i)=>{
      const value=Math.min(1,Math.abs(v)/15);
      step.position.set(((i%16)-7.5)*.141,(7.5-Math.floor(i/16))*.141,value*.16);
      step.scale.z=1+value*3;step.updateMatrix();cells.setMatrixAt(i,step.matrix);
      shade.setScalar(.025+value*(v<0?.48:.89));cells.setColorAt(i,shade);
    });
    plate.add(cells);group.add(plate);plate.position.x=(layer-1.5)*1.34;
    return plate;
  });
  return {group,pose(p){panels.forEach((plate,i)=>{plate.position.set((i-1.5)*(1.28+p*.48),.2+(i-1.5)*.14,(i-1.5)*-.68);plate.rotation.y=-.56+p*.12;});}};
}

