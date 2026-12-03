import * as T from "three";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";
import { SimplifyModifier } from "three/addons/modifiers/SimplifyModifier.js";
import { EdgeSplitModifier } from "three/addons/modifiers/EdgeSplitModifier.js";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
import { LoftGeometry } from "three/addons/geometries/LoftGeometry.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { TeapotGeometry } from "three/addons/geometries/TeapotGeometry.js";
import { ParametricGeometry } from "three/addons/geometries/ParametricGeometry.js";
import { mobius,klein } from "three/addons/geometries/ParametricFunctions.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { GraphicsBuilder, GraphicsReadings } from "./graphicsScenes";

function surface(make:(first:number,second:number)=>T.BufferGeometry|Promise<T.BufferGeometry>): GraphicsBuilder {
 return ({scene,release})=>{
  scene.background=new T.Color(0x293733);
  const sun=new T.DirectionalLight(0xffe0ae,3); sun.position.set(3,5,4);
  const material=new T.MeshStandardMaterial({color:0x81ba9c,metalness:.18,roughness:.36,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
  const solid=new T.Mesh(new T.BufferGeometry(),material);
  const wire=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x313e36}));
  solid.add(wire);solid.position.y=1.4;
  scene.add(solid,sun,new T.HemisphereLight(0xffeed4,0x6b8275,1.9));
  let previous="",dirty=false,disposed=false;
  let failure:unknown;
  release.push(()=>{disposed=true;});
  function apply(geometry:T.BufferGeometry,key:string){
   if(disposed||key!==previous){geometry.dispose();return;}
   geometry.center();solid.geometry.dispose();wire.geometry.dispose();
   solid.geometry=geometry;wire.geometry=new T.WireframeGeometry(geometry);dirty=true;
  }
  return {needsFrame:()=>dirty,update({first,second,toggle}):GraphicsReadings{
   dirty=false;
   if(failure) throw failure;
   const key=first+"/"+second;
   if(key!==previous){
    previous=key;
    const geometry=make(first,second);
    if(geometry instanceof Promise) void geometry.then(g=>apply(g,key)).catch(e=>{if(key===previous){failure=e;dirty=true;}});
    else apply(geometry,key);
   }
   wire.visible=toggle;
   const geo=solid.geometry;
   const vertices=geo.getAttribute("position")?.count??0;
   return vertices ? {vertices,triangles:(geo.index?.count??vertices)/3,wireframe:toggle?1:0} : {vertices};
  }};
 };
}
function ring(count:number,radius:number,y:number,twist=0){
 return Array.from({length:count},(_,i)=>{const angle=i*2*Math.PI/count+T.MathUtils.degToRad(twist);return new T.Vector3(radius*Math.sin(angle),y,radius*Math.cos(angle));});
}
function modify(geometry:T.BufferGeometry,apply:(g:T.BufferGeometry)=>T.BufferGeometry){try{return apply(geometry);}finally{geometry.dispose();}}
function plate(radius:number,segments:number){
 const shape=new T.Shape();shape.moveTo(-1.9,-1.5);shape.lineTo(1.9,-1.5);shape.lineTo(1.6,1.6);shape.lineTo(-1.7,1.6);shape.closePath();
 const hole=new T.Path();hole.absarc(0,0,radius,0,Math.PI*2,true);shape.holes.push(hole);return new T.ShapeGeometry(shape,segments);
}
function seam(gap:number,tolerance:number){
 const geo=new T.BufferGeometry();
 geo.setAttribute("position",new T.Float32BufferAttribute([-1.5,-1,0,0,-1,0,0,1,0,gap,-1,0,1.5,1,.4,gap,1,0],3));
 const result=mergeVertices(geo,tolerance);result.computeVertexNormals();geo.dispose();return result;
}
export const tessellate = surface((a,b)=>modify(new T.ConeGeometry(1.7,3,5),g=>new TessellateModifier(a,b).modify(g)));
export const simplify = surface(async(a,b)=>{
 const base=new T.TorusKnotGeometry(1.35,.4,b*3,6);
 try{return await new SimplifyModifier().modify(base,a);}finally{base.dispose();}
});
export const splitNormals = surface((a,b)=>modify(new T.CylinderGeometry(1.3,1.7,2.6,b),g=>new EdgeSplitModifier().modify(g,T.MathUtils.degToRad(a),false)));
export const teapot = surface((a,b)=>new TeapotGeometry(1.5,a,true,!!b,true,true));
export const hull = surface((a,b)=>new ConvexGeometry([...ring(b,1.65,-1),...ring(b,1.15,.9),new T.Vector3(.2,a,.1)]));
export const loft = surface((a,b)=>new LoftGeometry([ring(b,1.5,-1.3),ring(b,.85,0,a),ring(b,1.3,1.3)],{capStart:true,capEnd:true}));
export const mobiusBand = surface((a,b)=>new ParametricGeometry((u,v,p)=>mobius(u,v*a/100,p),5,b));
export const kleinBottle = surface((a,b)=>new ParametricGeometry((u,v,p)=>{klein(u,v*a/100,p);p.multiplyScalar(.27);},b,b*2));
export const lathe = surface((a,b)=>new T.LatheGeometry([new T.Vector2(.7,-1.5),new T.Vector2(1.4,-.9),new T.Vector2(1.1,.6),new T.Vector2(.7,1),new T.Vector2(a,1.55)],b));
export const sweep = surface((a,b)=>new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(-2,-1,0),new T.Vector3(-.6,a,1),new T.Vector3(.6,-a,-1),new T.Vector3(2,1,0)]),b,.33,8,false));
export const holes = surface(plate);
export const knots = surface((a,b)=>new T.TorusKnotGeometry(1.25,.17,180,8,a,b));
export const weld = surface(seam);
export const roundbox = surface((a,b)=>new RoundedBoxGeometry(3.8,2.5,2,b,a));
export const poly = surface((a,b)=>new T.IcosahedronGeometry(b,a));
