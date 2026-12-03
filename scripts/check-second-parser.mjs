import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {secondParser} from "../src/lib/experiments/secondRoundParser.ts";
const edits={
 "pattern":["...tail","last","RestElement"],
 "spread":["...values","values","SpreadElement"],
 "tagged":["tag`n=${count}`","tag(`n=${count}`)","TaggedTemplateExpression"],
 "delegation":["yield* xs","return xs","YieldExpression"],
 "prototype":["new Factory","Factory","NewExpression"],
 "computed":["[prefix + key]","key","BinaryExpression"],
 "seq":["(mark(), read())","mark(), read()","SequenceExpression"],
 "arrow":["({value:x})","{value:x}","ObjectExpression"],
 "label":["outer: for (;;) { while (ready) { break outer; } break; }","for (;;) { while (ready) { break; } break; }","LabeledStatement"],
 "accessor":["get size()","size: function()","Property"],
 "regex":["/ab+/gi","new RegExp('ab+','gi')","NewExpression"],
 "default":["id = nextId()","id","AssignmentPattern"],
 "super":["super(x)","prepare(x)","Super"],
 "forof":["item of xs","item in xs","ForOfStatement"],
 "conditional":["c ? d : e","fallback(c,d,e)","ConditionalExpression"],
};
await checkRooms(secondParser,async(frame,item)=>{
 const key=item.id.slice(10),[from,to,kind]=edits[key];
 await frame.waitForFunction(()=>window.avParserState?.().syntax && window.monaco?.editor?.getModels().length);
 const nodes=frame.locator(".analysis-node");await nodes.first().click();
 assert.ok(await frame.evaluate(()=>avParserState().selectedText));
 const before=await nodes.allTextContents();const initialTypes=await nodes.evaluateAll(list=>list.map(n=>n.title));const edit=await frame.evaluate(([from,to])=>{const m=monaco.editor.getModels()[0],s=m.getValue();if(!s.includes(from)) throw Error(s);m.setValue(s.replace(from,to));return m.getValue();},[from,to]);
 await frame.waitForFunction(prev=>JSON.stringify([...document.querySelectorAll(".analysis-node")].map(el=>el.textContent))!==prev,JSON.stringify(before));
 const after=await nodes.allTextContents();const finalTypes=await nodes.evaluateAll(list=>list.map(n=>n.title));assert.ok([...initialTypes,...finalTypes].some(type=>type.startsWith(kind+" ")));
 return [before.length,after.length,edit.length];
});
