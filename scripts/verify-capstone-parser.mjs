import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {capstoneParser} from "../src/lib/experiments/capstoneParser.ts";
await checkRooms(capstoneParser, async (frame, course) => {
  const key=course.id.slice("parser-".length);
  await frame.waitForFunction(()=>window.avParserState?.().syntax&&monaco.editor.getModels().length);
  const config=await frame.evaluate(key=>globalThis.capstoneSources[key],key);
  const tree=()=>frame.locator("#syntax").inputValue();
  const initial=await tree();
  assert.ok(initial.includes(config.before),config.before);
  const nodes=frame.locator(".analysis-node");
  await nodes.first().click();
  const labels=await nodes.allTextContents();
  await frame.evaluate(({source,from,to})=>{
    const model=monaco.editor.getModels()[0];
    if(model.getValue()!==source || !source.includes(from)) throw Error("Starter mismatch");
    model.setValue(source.replace(from,to));
  },config);
  if(config.after==="error"){
    await frame.locator("#info.alert").waitFor();
    return [config.before,await frame.locator("#info").innerText()];
  }
  await frame.waitForFunction(before=>document.querySelector("#syntax").value!==before,initial);
  const changed=await tree();
  assert.ok(changed.includes(config.after),config.after);
  const edited=await nodes.allTextContents();
  assert.ok(edited.length>0);
  return {nodes:[labels.length,edited.length],checks:[config.before,config.after]};
});
