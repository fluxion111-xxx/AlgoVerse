import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';

const evidence='docs/deployment';
await mkdir(evidence,{recursive:true});
const origins = process.argv.slice(2);
if (!origins.length) origins.push('http://localhost:3000');
const results=[];
for (const origin of origins) for (const channel of ['chrome','msedge']) {
  if (!/^http:\/\/localhost:\d+$/.test(origin)) throw Error('Local installations only');
  const browser=await chromium.launch({channel});
  try {
    const context=await browser.newContext({viewport:{width:1440,height:900}});
    await context.addCookies([{name:'algoverse_entry',value:'guest',url:origin}]);
    const page=await context.newPage();
    const health=await (await context.request.get(origin+'/health')).json();
    assert.equal(health.homepage,'copper');
    await page.goto(origin);
    await page.locator('main[data-homepage=copper] [data-ready=true]').waitFor();
    await page.getByRole('link',{name:'开始学习'}).waitFor();
    const shot=channel+'-'+new URL(origin).port+'.png';
    await page.screenshot({path:evidence+'/'+shot});
    const hero=await page.getByRole('heading',{level:1}).innerText();
    await page.getByRole('link',{name:'开始学习'}).click();
    await page.waitForURL(origin+'/knowledge');
    assert.ok(await page.getByRole('heading').count());
    await page.goBack(); await page.waitForURL(origin+'/');
    await page.getByRole('link',{name:'探索实验',exact:true}).click();
    await page.waitForURL(origin+'/experiments');
    await page.reload();
    await page.locator('main.lab-immersive').waitFor();
    await page.getByRole('link',{name:/用 AI 设计实验/}).waitFor();
    results.push({origin,channel,version:browser.version(),mode:health.mode,hero});
    console.log('PASS',channel,origin,health.mode,'knowledge / back / labs / reload');
  } finally { await browser.close(); }
}
assert.equal(new Set(results.map(r=>r.hero)).size,1);
await writeFile(evidence+'/browsers.json',JSON.stringify(results,null,2)+'\n');
