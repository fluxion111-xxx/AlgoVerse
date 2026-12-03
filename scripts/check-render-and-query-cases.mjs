import assert from "node:assert/strict";
import {chromium} from "playwright-core";

const base="http://localhost:3000";
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const context=await browser.newContext({viewport:{width:1440,height:900}});
await context.addCookies([{name:"av-room-language",value:"en",url:base}]);
async function check(id,room,action){
  if (process.argv.length>2 && !process.argv.slice(2).includes(room) && !process.argv.slice(2).includes(id)) return;
  const page=await context.newPage();
  try {
    await page.goto(base+"/experiments/room/"+room+"/"+id,{waitUntil:"domcontentloaded",timeout:60000});
    const active=page.locator("[data-workbench-active]");
    await active.locator("[data-workspace-switch]:enabled").waitFor();
    await action(active,page);
    console.log("PASS",id);
  } catch(error) {console.error("FAIL",id,error.message);process.exitCode=1;}
  finally {await page.close();}
}
try {
  for(const [id,knob] of [["render-depth-occlusion","depth"],["render-mirrored-winding","mirror"],["render-transform-composition","orbitFirst"],["render-texture-minification","mipmap"]]){
    await check(id,"graphics",async active=>{
      const frame=await(await active.locator(".room-surface iframe").elementHandle()).contentFrame();
      const pixels=async()=>{await frame.locator("#pin-render").click();return frame.locator("#baseline-canvas").evaluate(canvas=>canvas.toDataURL());};
      const before=await pixels();
      await frame.locator("#render-"+knob).click();
      assert.notEqual(await pixels(),before,"the frame must change when the pipeline changes");
    });
  }
  for(const id of ["sql-recursive-ancestry","sql-foreign-key-integrity","sql-partial-index-predicate"]){
    await check(id,"database",async active=>{
      const region=active.locator(".db-inquiry");
      const outcome=region.locator("[data-db-outcome]");
      const button=name=>region.getByRole("button",{name,exact:true});
      await outcome.waitFor({timeout:30000});
      if(id==="sql-recursive-ancestry"){
        await region.getByLabel("Starting ID").fill("4");await button("Trace parents").click();
        await outcome.getByText("#4",{exact:true}).waitFor();
        assert.deepEqual(await outcome.locator("li strong").allTextContents(),["#4","#2","#1"]);
      } else if(id==="sql-foreign-key-integrity"){
        await button("Insert member 8").click();await region.getByRole("alert").waitFor();
        await button("Create team 7").click();await outcome.getByText("Team #7").waitFor();
        await button("Insert member 8").click();await outcome.locator("li").filter({hasText:/Team #7.*Member #8/i}).waitFor();
      } else {
        await button("Create partial index").click();await outcome.getByText(/Index Scan|Index Only Scan|Bitmap Index Scan/).first().waitFor();
        await button("Without status condition").click();await outcome.locator("strong").getByText(/Seq Scan/).waitFor();
      }
    });
  }
  await check("pca-projection","learning",async active=>{
    const metrics=active.locator("[data-pca-metrics]");const before=await metrics.innerText();
    const slider=active.getByRole("slider").first();await slider.focus();await slider.press("End");
    assert.notEqual(await metrics.innerText(),before);
  });
  for(const [id,diverged] of [["git-fetch-tracking-ref",false],["git-push-divergence",true]]){
    await check(id,"git",async active=>{
      const frame=await(await active.locator(".room-surface iframe").elementHandle()).contentFrame();
      const tree=()=>frame.evaluate(()=>window.avGitTree());
      const click=key=>frame.locator('[data-command="'+key+'"]').click();
      await frame.waitForFunction(()=>window.avGitTree?.().branches["o/main"]);
      if(diverged) await frame.waitForFunction(()=>window.avGitTree().branches.main.target!==window.avGitTree().branches["o/main"].target);
      const before=await tree();
      if(!diverged){
        await click("remote");await click("fetch");
        await frame.waitForFunction(old=>avGitTree().branches["o/main"].target!==old,before.branches["o/main"].target);
        assert.equal((await tree()).branches.main.target,before.branches.main.target);
      } else {
        await click("push");await frame.locator("#commandLineHistory").getByText(/rejected|diverged|non.fast.forward|out of date|refuses|refused|not.*ancestor/i).first().waitFor({timeout:8000});
        await click("update");await click("push");
        await frame.waitForFunction(old=>{const t=avGitTree().branches;return t.main.target!==old && t.main.target===t["o/main"].target;},before.branches.main.target);
      }
    });
  }
} finally {await browser.close();}
