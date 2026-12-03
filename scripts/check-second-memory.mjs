import assert from "node:assert/strict";
import {chromium} from "playwright-core";
const browser=await chromium.launch({channel:"chrome"}), url="http://localhost:3000";
const ctx=await browser.newContext();await ctx.addCookies([{name:"av-room-language",value:"en",url}]);
const failed=[];
try {for(const id of ["page-r2-stack-inclusion","page-r2-no-refresh","page-r2-cold-floor","heap-r2-fit-choice","heap-r2-exact-split","heap-r2-ownership"]){
 const p=await ctx.newPage();let evidence;try{
  await p.goto(url+"/experiments/room/systems/"+id,{waitUntil:"domcontentloaded",timeout:90000});
  await p.locator("[data-workbench-active] [data-workspace-switch]:enabled").waitFor();
  const scope=p.locator("[data-workbench-active] .room-surface");
  if(id.startsWith("page")){
   const cursor=scope.getByRole("slider",{name:"Reference progress"}), end=await cursor.getAttribute("max");
   const set=async n=>{const target=Number(n),output=scope.locator(".paging-playback output");let at=Number((await output.innerText()).split("/")[0]);while(at!==target){const direction=at<target?1:-1;await scope.getByRole("button",{name:direction>0?"Next":"Previous",exact:true}).click();at+=direction;await output.getByText(new RegExp("^"+at+" /")).waitFor({timeout:4000});}};
   const read=async(k)=>scope.locator('[data-policy="'+k+'"] .paging-frames code').allTextContents();
   if(id.endsWith("inclusion")){
    const sets=[];for(let i=1;i<=Number(end);i++){await set(i);sets.push((await read("LRU")).filter(x=>x!=="–"));}
    await scope.getByLabel("Frame count").selectOption("4");
    for(let i=1;i<=Number(end);i++){await set(i);const large=await read("LRU");assert.ok(sets[i-1].every(x=>large.includes(x)));}
    evidence=`全部 ${end} 个前缀均满足三框集合 ⊆ 四框集合`;
   }else if(id.endsWith("refresh")){await set(5);assert.ok(!(await read("FIFO")).includes("1"));assert.ok((await read("LRU")).includes("1"));evidence="第 5 次访问后，FIFO 淘汰 1，LRU 保留 1";}
   else{await scope.getByLabel("Frame count").selectOption("5");await set(end);assert.equal(await scope.locator('[data-policy="LRU"] p strong').last().textContent(),"5");evidence="5 个页框，LRU 共缺页 5 次";}
  }else{
   const slider=scope.getByRole("slider",{name:"Step"});const get=(policy)=>scope.locator('[data-resource-policy="'+policy+'"]');
   if(id.endsWith("choice")){await slider.fill("8");await get("first").getByText("Free memory is fragmented",{exact:true}).waitFor();await get("best").getByText("Allocated",{exact:true}).waitFor();evidence="F 申请七格：首次适配出现碎片，最佳适配成功";}
   if(id.endsWith("split")){await slider.fill("7");const e=policy=>get(policy).locator(".resource-blocks div").filter({has:scope.page().getByText("E",{exact:true})}).getAttribute("title");const [first,best]=await Promise.all([e("first"),e("best")]);assert.notEqual(first,best);evidence="E 占用区间 "+first+" / "+best;}
   if(id.endsWith("ownership")){const outcome=get("first").locator("[data-resource-result]");await slider.fill("3");const duplicate=await outcome.innerText();await slider.fill("5");const missing=await outcome.innerText();await slider.fill("6");assert.notEqual(duplicate,missing);await outcome.getByText("Allocated",{exact:true}).waitFor();evidence="重名与重复释放均报告失败，名称释放后可重新分配";}
  }
  assert.ok(evidence);console.log("PASS",id,evidence);
 }catch(e){failed.push(id);console.error("FAIL",id,e.message);}finally{await p.close();}
}}finally{await browser.close();}assert.deepEqual(failed,[]);
