import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {finalTraining} from "../src/lib/experiments/finalTraining.ts";
import {capstoneTraining} from "../src/lib/experiments/capstoneTraining.ts";
const features={
  "train-final-product": "xTimesY",
  "train-final-bowl": "xSquared",
  "train-final-hinge": "x",
  "train-final-saturate": "x",
  "train-final-deadband": "x",
  "train-final-envelope": "y",
  "train-final-phasecut": "y",
  "train-final-periodic-decay": "sinX",
  "train-final-wavepacket": "xSquared",
  "train-final-quantize": "x",
  "train-final-radius": "ySquared",
  "train-final-hetero": "x",
  "train-final-replicates": "y",
  "train-final-hole": "xSquared",
  "train-final-collinear": "y",
  "train-final-scale": "y",
  "train-final-minimum": "xTimesY"
};
function verifySurface(key,points){
 const close=(a,b)=>Math.abs(a-b)<1e-9;
 const fits=predicate=>assert.ok(points.every(({x,y,label:z})=>predicate(x,y,z)),key);
 switch(key){
  case "product": fits((x,y,z)=>close(30*z,x*y)); break;
  case "bowl": fits((x,y,z)=>close(40*(z+.45),x*x+.4*y*y)); break;
  case "hinge": fits((x,y,z)=>close(7*(z+.35),Math.max(0,x-.3*y))); break;
  case "saturate":
   assert.ok(points.some(p=>p.label===.65)&&points.some(p=>p.label===-.65));
   fits((x,y,z)=>Math.abs(z)<=.65); break;
  case "deadband": fits((x,y,z)=>Math.abs(x)<=2?z===0:close(Math.abs(z)*4,Math.abs(x)-2)); break;
  case "envelope": fits((x,y,z)=>close(z,Math.max(.13*x,.11*y-.1))); break;
  case "phasecut": fits((x,y,z)=>close(z*Math.PI,Math.atan2(y,x))); break;
  case "periodic-decay": fits((x,y,z)=>close(z*Math.exp(.32*Math.abs(y)),Math.sin(x))); break;
  case "wavepacket": fits((x,y,z)=>close(z,Math.cos(2*x)*Math.exp(-.2*(x*x+y*y)))); break;
  case "quantize": fits((x,y,z)=>Number.isInteger(3*z)&&Math.abs(x-5.4*z)<=.9000001); break;
  case "radius": fits((x,y,z)=>close(16*(z+1)**2,x*x+y*y)); break;
  case "hetero":
   fits((x,y,z)=>Math.abs(z-.07*x) <= (x<0?.05:.5));
   assert.ok(points.some(p=>p.x>0&&Math.abs(p.label-.07*p.x)>.2)); break;
  case "replicates":
   for(let i=0;i<points.length;i+=3){
    const [a,b,c]=points.slice(i,i+3);
    assert.deepEqual(a,b);assert.equal(a.x,c.x);assert.equal(a.y,c.y);assert.ok(close(c.label-a.label,.75));
   }
   break;
  case "hole": fits((x,y,z)=>x*x+y*y>=5&&close(z+.4,Math.exp(-.2*(x*x+y*y)))); break;
  case "collinear": fits((x,y,z)=>x===y&&close(z,.13*x)); break;
  case "scale": fits((x,y,z)=>Math.abs(y)<=.44&&close(z-.035*x,1.1*y)); break;
  case "minimum": fits((x,y,z)=>close(z+.5,Math.min((x+5.5)/10,(y+5.5)/7))); break;
  default: throw Error("Unverified regression target: "+key);
 }
}
const isCapstone=process.argv.includes("--capstone");
if(isCapstone)process.argv.splice(process.argv.indexOf("--capstone"),1);
await checkRooms(isCapstone?capstoneTraining:finalTraining,async(f,c)=>{
 await f.locator('canvas.selected[data-regdataset="course-surface"]').waitFor();
 const read=()=>f.evaluate(()=>avPlaygroundEvidence());const a=await read();
 const sample=await f.evaluate(()=>avCourseSurface(90,0));assert.ok(new Set(sample.map(p=>p.label)).size>3);assert.ok(sample.every(p=>Number.isFinite(p.label)));
 if(isCapstone){
  const supported=await f.evaluate(key=>avCourseSurface(400,0).every(p=>Math.abs(p.label-capstoneSurfaceTargets[key](p.x,p.y))<1e-9),"cap-"+c.id.slice("train-cap-".length));
  assert.ok(supported);
 }else verifySurface(c.id.slice("train-final-".length),sample);
 await f.locator("#next-step-button").click();await f.waitForFunction(()=>avPlaygroundEvidence().epoch===1);const b=await read();assert.notEqual(a.lossTrain,b.lossTrain);
 await f.locator("#canvas-"+(c.feature??features[c.id])).click();await f.locator("#next-step-button").click();await f.waitForFunction(()=>avPlaygroundEvidence().epoch===1);const d=await read();assert.notEqual(b.lossTest,d.lossTest);return {n:a.trainSize+a.testSize,initial:a.lossTrain,updated:b.lossTrain,reconfigured:d.lossTest};
});
