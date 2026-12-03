import assert from "node:assert/strict";
import {chromium} from "playwright-core";
export async function checkRooms(cases, verify){
 const browser=await chromium.launch({channel:"chrome"});
 const url="http://localhost:3000", context=await browser.newContext({viewport:{width:1500,height:960}});
 await context.addCookies([{name:"av-room-language",value:"en",url}]);
 const failed=[];
 try{
  for(const item of cases){
   if(process.argv.length>2 && !process.argv.includes(item.id)) continue;
   const page=await context.newPage();
   page.setDefaultTimeout(18000);
   try{
    assert.equal((await page.goto(url+"/experiments/room/"+item.space+"/"+item.id,{waitUntil:"domcontentloaded",timeout:90000})).status(),200);
    const host=page.locator('[data-workbench-active] [data-lesson="'+item.id+'"]');
    const iframe=await host.locator("iframe").first().elementHandle();
    const result=await verify(await iframe.contentFrame(),item,page);
    console.log("PASS",item.id,JSON.stringify(result));
   }catch(e){failed.push(item.id);console.error("FAIL",item.id,e.message);}
   finally{await page.close();}
  }
 }finally{await browser.close();}
 assert.deepEqual(failed,[]);
}
