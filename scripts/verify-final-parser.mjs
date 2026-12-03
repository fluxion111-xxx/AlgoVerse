import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {finalParser} from "../src/lib/experiments/finalParser.ts";
await checkRooms(finalParser,async(f,c)=>{
  const key=c.id.slice(7);
  await f.waitForFunction(()=>window.avParserState?.().syntax && window.monaco?.editor?.getModels().length);
  const nodes=f.locator(".analysis-node");await nodes.first().click();
  assert.ok(await f.evaluate(()=>avParserState().selectedText));
  const before=await nodes.allTextContents();
  await f.evaluate(key=>{const {source,from,to}=globalThis.finalSourceLessons[key];const model=monaco.editor.getModels()[0];if(model.getValue()!==source||!source.includes(from))throw Error("incorrect source");model.setValue(source.replace(from,to));},key);
  await f.waitForFunction(old=>JSON.stringify([...document.querySelectorAll(".analysis-node")].map(e=>e.textContent))!==old,JSON.stringify(before));
  const after=await nodes.allTextContents();assert.ok(after.length>1);assert.ok(await f.evaluate(()=>avParserState().syntax));return [before.length,after.length];
});
