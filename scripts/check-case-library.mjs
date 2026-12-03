import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

registerHooks({resolve(id, context, next) {
  if (id.startsWith("@/")) return next(pathToFileURL(resolve("src", id.slice(2) + ".ts")).href, context);
  if (id.startsWith(".") && !/\.\w+$/.test(id)) return next(id + ".ts", context);
  return next(id, context);
}});
const {labDirectory} = await import("../src/lib/experimentCatalog.ts");
const {englishTasks} = await import("../src/lib/experiments/taskNames.ts");
const {courseTopicHref} = await import("../src/lib/learningCatalog.ts");
const base="http://localhost:3000";
const browser=await chromium.launch({channel:"chrome"});
const page=await browser.newPage({viewport:{width:1500,height:970}});
page.setDefaultTimeout(15000);
await page.context().addCookies([{name:"av-room-language",value:"en",url:base}]);
await page.addInitScript(() => {
  if (window===top) for (const room of ["circuits","database","networks","programming"]) localStorage.setItem(`av-beginner-guide/1/${room}`,"dismissed");
});
const active=page.locator("[data-workbench-active]");
async function openLibrary() {
  await active.locator("[data-workspace-switch]").click();
  await active.locator("[data-room-library]").click();
  return active.locator(".room-library");
}
async function language(lang) {
  await active.locator("[data-room-settings]").click();
  await active.getByRole("combobox",{name:"Language / 语言"}).selectOption(lang);
  await page.keyboard.press("Escape");
}
let verified=0, backlinks=0;
try {
  const rooms = process.argv.includes("--links-only") ? [] : new Set(labDirectory.map(lab=>lab.space));
  for (const room of rooms) {
    const tasks=labDirectory.filter(lab=>lab.space===room);
    await page.goto(`${base}/experiments/room/${room}`,{waitUntil:"domcontentloaded",timeout:45000});
    for (const lang of ["zh","en"]) {
      await language(lang);
      const library=await openLibrary();
      await library.getByText(lang==="zh"?"课例库":"Case library",{exact:true}).waitFor();
      const entries=await library.locator("a[data-task]").evaluateAll(links=>links.map(link=>[link.dataset.task, link.querySelector("strong").textContent, link.getAttribute("href")]));
      assert.equal(entries.length,tasks.length,room);
      const byId=new Map(entries.map(([id,title,href])=>[id,{title,href}]));
      for (const task of tasks) assert.deepEqual(byId.get(task.id),{title:lang==="zh"?task.title:englishTasks[task.id], href:task.route},task.id);
      const search=library.getByRole("searchbox");
      const item=tasks.find(task=>task.englishDescription) ?? tasks[0];
      await search.fill(lang==="zh"?item.topics[0].topic.title:item.topics[0].topic.id);
      await library.locator(`[data-task="${item.id}"]`).waitFor();
      await search.fill("unused_case_9fc9c");
      await library.getByText(lang==="zh"?"没有符合条件的课例。":"No matching cases.").waitFor();
      await page.keyboard.press("Escape");
    }
    verified+=tasks.length;
    console.log(`PASS ${room} · ${tasks.length} bilingual case links and topic search`);
  }
  for (const id of ["sql-savepoint-recovery","net-arp-resolution","raft-quorum-commit"]) {
    const lab=labDirectory.find(task=>task.id===id);
    const entry=lab.topics[0];
    const url=courseTopicHref(entry);
    assert.equal((await page.goto(new URL(url,base).href,{waitUntil:"domcontentloaded",timeout:45000})).status(),200);
    const link=page.locator(`a[href^="${lab.route}?"][href*="${entry.topic.id}"]`).first();
    await link.click();
    await active.locator(`[data-lesson="${id}"]`).waitFor({state:"attached"});
    assert.equal(new URL(page.url()).searchParams.get("topic"),entry.topic.id);
    await active.locator("[data-room-details]").click();
    await active.locator('.workbench-panel [role="tab"][id$="-reading"]').click();
    const iframe = active.locator(".workbench-panel iframe");
    await iframe.waitFor();
    assert.equal(await iframe.getAttribute("src"),url,`${id} → ${url}`);
    await iframe.contentFrame().locator(`a[href^="${lab.route}?"][href*="${entry.topic.id}"]`).first().waitFor({timeout:50_000});
    backlinks++;
  }
  console.log(JSON.stringify({verifiedRooms:11, casesInBothLanguages:verified, liveKnowledgeRoundTrips:backlinks}));
} finally {await browser.close();}
