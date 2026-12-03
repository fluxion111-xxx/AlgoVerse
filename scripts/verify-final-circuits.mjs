import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {finalCircuits} from "./final-circuit-projects.mjs";
import {capstoneCircuits} from "./capstone-circuit-projects.mjs";
const selected = process.argv.includes("--capstone") ? capstoneCircuits : finalCircuits;
if (process.argv.includes("--capstone")) process.argv.splice(process.argv.indexOf("--capstone"),1);
await checkRooms(selected.map(c=>({...c,space:"circuits"})),async(f,c)=>{
 await f.waitForFunction(id=>document.body?.dataset.courseProject===id,c.id);
 const close=f.getByText("Close",{exact:true}).last();if(await close.isVisible())await close.click();
 await f.locator("#driver-page-overlay").waitFor({state:"hidden"});
 const canvas=f.locator("#simulationArea");
 const pin=async(name,value)=>{
  const p=await f.evaluate(name=>{const i=globalScope.Input.find(v=>v.label===name);return {x:i.x*globalScope.scale+globalScope.ox,y:i.y*globalScope.scale+globalScope.oy,state:i.state};},name);
  if(p.state!==value)await canvas.click({position:{x:p.x,y:p.y},delay:55});
  await f.waitForFunction(([k,v])=>globalScope.Input.find(i=>i.label===k).state===v,[name,value],{timeout:4000});
 };
 const observations=[];
 for(const vector of c.trace){
  const [bits,result]=vector.split(":");
  if(c.state.length)await pin("CLK",0);
  for(const [i,v] of Array.from(bits).entries())await pin(c.inputs[i],Number(v));
  if(c.state.length){
   await f.waitForFunction(()=>globalScope.DflipFlop.every(p=>p.clockInp.value===0&&p.dInp.value!=null&&p.masterState===p.dInp.value));
   await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   await pin("CLK",1);
  }
  await f.waitForFunction(([pins,expected])=>pins.map(k=>globalScope.Output.find(v=>v.label===k).state).join("")===expected,[c.outputs,result],{timeout:4000}).catch(async()=>{throw Error(vector+" "+JSON.stringify(await f.evaluate(()=>({inputs:globalScope.Input.map(p=>[p.label,p.state]),outputs:globalScope.Output.map(p=>[p.label,p.state]),regs:globalScope.DflipFlop?.map(p=>[p.label,p.clockInp.value,p.dInp.value,p.qOutput.value,p.masterState,p.slaveState])}))));});
  observations.push(result);
 }
 assert.equal(await f.evaluate(()=>globalScope.DflipFlop?.length??0),c.state.length);
 return {flipFlops:c.state.length,sequence:observations};
});
