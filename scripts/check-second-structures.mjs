import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {secondStructures} from "../src/lib/experiments/secondRoundStructures.ts";
const actions={
 "bplus-chain":["Print",""],
 "bplus-fence":["Find","40"],
 "avl-delete":["Delete","10"],
 "rb-delete":["Delete","1"],
 "radix-collapse":["Delete","CARE"],
 "ternary-prefix":["Delete","CAR"],
 "splay-join":["Delete","8"],
 "bst-successor":["Delete","6"],
 "trie-prune":["Delete","APPLE"],
 "bst-order":["Find","13"],
};
await checkRooms(secondStructures,async(frame,item)=>{
 const key=item.id.slice(10);await frame.waitForFunction(()=>window.currentAlgorithm&&document.querySelector("canvas").width>600);
 const [op,val]=actions[key]||["Run",""];
 const bar=frame.locator("#algorithmSpecificControls");
 if(key==="bst-successor")assert.deepEqual(await frame.evaluate(()=>{const t=currentAlgorithm;let n=t.treeRoot;while(t.compare("6",n.data)!==0)n=t.compare("6",n.data)<0?n.left:n.right;return [Number(n.left.data),Number(n.right.data)];}),[5,9]);
 if(val)await frame.evaluate(([op,val])=>currentAlgorithm[op.toLowerCase()+"Field"].value=val,[op,val]);
 const before=await frame.locator("canvas").evaluate(n=>n.toDataURL());
 await bar.getByRole("button",{name:op,exact:true}).click();
 const trace=await frame.evaluate(()=>{const a=currentAlgorithm;const steps=a.commands.filter(c=>c[0].toLowerCase()==="step").length;a.animationManager.skipForward();a.animationManager.objectManager.draw();return {steps,array:a.arrayData};});
 assert.ok(trace.steps>=2);if(op==="Run")assert.deepEqual(trace.array,trace.array.toSorted((a,b)=>a-b));
 if(op==="Delete")assert.notEqual(await frame.locator("canvas").evaluate(n=>n.toDataURL()),before);
 return [op,trace.steps];
});
