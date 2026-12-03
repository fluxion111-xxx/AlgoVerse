import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {finalStructures} from "../src/lib/experiments/finalStructures.ts";
await checkRooms(finalStructures,async(f,c)=>{
  await f.locator("[data-course-graph]").waitFor();const observed=[];
  for(const variant of [0,1]){
    await f.locator("[data-course-graph]").selectOption(String(variant));
    await f.evaluate(()=>{const g=currentAlgorithm;if(g.startField)g.startField.value="0";g.startButton.click();});
    const r=await f.evaluate(id=>{const g=currentAlgorithm,s=finalGraphLessons[id];const steps=g.commands.filter(c=>c[0].toLowerCase()==="step").length;g.animationManager.skipForward();g.animationManager.objectManager.draw();const v=s.algorithm==="Graph.Prim"?g.distance.filter(v=>v>=0).reduce((a,b)=>a+b,0):s.algorithm==="Graph.BFS"?g.visited.filter(Boolean).length:s.algorithm==="Graph.Floyd"?g.costTable[s.target[0]][s.target[1]]:g.distance[s.target];const offers=id==="struct-final-relax"?g.commands.filter(c=>c[0].toLowerCase()==="settext"&&c[1]===g.distanceID[5]&&c[2]!=="INF").map(c=>Number(c[2])):[];return [v,steps,s.expected,offers];},c.id);
    if(c.id==="struct-final-relax")assert.deepEqual(r[3],variant?[9]:[11,5]);
    assert.ok(r[1]>=2);assert.equal(r[0],r[2][variant]);observed.push(r[0]);
  }return observed;
});
