import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright-core";

registerHooks({resolve(id,context,next){
  if(id.startsWith("@/"))return next(pathToFileURL(resolve("src",id.slice(2)+".ts")).href,context);
  if(id.startsWith(".")&&!/\.\w+$/.test(id))return next(id+".ts",context);
  return next(id,context);
}});
const {labDirectory}=await import("../src/lib/experimentCatalog.ts");
const {courseTopicHref}=await import("../src/lib/learningCatalog.ts");
const {topicLabHref}=await import("../src/lib/courseRoutes.ts");
const base="http://localhost:3000";
const browser=await chromium.launch({channel:"chrome"});
const context=await browser.newContext({viewport:{width:1420,height:930}});
await context.addCookies([{name:"av-room-language",value:"en",url:base}]);
const selected=process.argv.slice(2);
const selectedCourses=labDirectory.filter(c=>/(^cap-|-cap-)/.test(c.id)&&(!selected.length||selected.includes(c.id)||selected.includes(c.space)));
const grouped=new Map();
for(const c of selectedCourses)for(const topic of c.topics){
  const url=courseTopicHref(topic);
  if(!grouped.has(url))grouped.set(url,[]);
  grouped.get(url).push({c,topic});
}
const failures=[];
try{
  for(const [url,courses] of grouped){
    const page=await context.newPage();
    try{
      const response=await page.goto(new URL(url,base).href,{waitUntil:"domcontentloaded",timeout:90000});
      assert.equal(response.status(),200,url);
      const links=await page.locator('a[href^="/experiments/room/"]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute("href")));
      for(const {c,topic} of courses){
        const expected=topicLabHref(c.route,topic.topic.id);
        assert.ok(links.includes(expected),expected);
        console.log("PASS",c.id,topic.topic.id);
      }
    }catch(error){failures.push(url);console.error("FAIL",url,error.message);}
    finally{await page.close();}
  }
}finally{await browser.close();}
assert.deepEqual(failures,[]);
