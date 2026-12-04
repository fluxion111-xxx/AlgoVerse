import * as T from "three";
import { teapot } from "@/app/experiments/room/[space]/secondGeometryScenes";
import { trainXor } from "@/lib/studios/xor";

export function teapotSpec(samples:number) {
  const scene=new T.Scene(), release:(()=>void)[]=[];
  // This builder uses only scene and release. Both the control and mesh come from the workbench.
  const engine=teapot({scene,release,renderer:null!});
  const read=engine.update({first:samples,second:1,toggle:false,time:0,revision:0,model:"sphere",light:"directional",material:"metal",projection:"perspective"},0);
  const mesh=scene.children.find(child=>child instanceof T.Mesh) as T.Mesh<T.BufferGeometry>;
  const geometry=mesh.geometry.clone();
  scene.traverse(child=>{
    if(child instanceof T.Mesh||child instanceof T.LineSegments){
      child.geometry.dispose();(Array.isArray(child.material)?child.material:[child.material]).forEach(m=>m.dispose());
    }
  });
  release.forEach(dispose=>dispose());
  return {geometry,triangles:Number(read.triangles)};
}

export function decisionSpec(epochs:number){
  const result=trainXor(JSON.stringify({activation:"tanh",width:4,epochs,rate:.025}));
  const {grid,gridSize:n}=result;
  const geometry=new T.PlaneGeometry(4.15,3.65,n-1,n-1);
  geometry.rotateX(-Math.PI/2);
  const pos=geometry.getAttribute("position"),colors:number[]=[],lines:number[]=[];
  grid.forEach((value,i)=>{
    pos.setY(i,value*.84);
    const shade=(value+1)*.235+.09;colors.push(shade,shade,shade);
    if(i%n!==n-1){lines.push(pos.getX(i),value*.84+.009,pos.getZ(i),pos.getX(i+1),grid[i+1]*.84+.009,pos.getZ(i+1));}
  });
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();
  const ribs=new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(lines,3));
  return {geometry,ribs,result};
}

