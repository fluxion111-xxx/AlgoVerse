import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';

const evidence=process.env.ALGOVERSE_BROWSER_EVIDENCE || 'docs/deployment';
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
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.locator('main[data-homepage=copper] [data-ready=true]').waitFor();
    const scroll = async ratio => page.evaluate(part => {
      const main = document.querySelector('main[data-homepage=copper]');
      const stage = main.querySelector('.v41-stage');
      window.scrollTo({ top: (main.offsetHeight - stage.offsetHeight) * part, behavior: 'instant' });
    }, ratio);
    await page.locator('.v41-art canvas[data-frame]').waitFor({state:'attached'});
    const openingFrame = await page.locator('.v41-art canvas[data-frame]').getAttribute('data-frame');
    await scroll(0.42);
    await page.waitForFunction(first => document.querySelector('.v41-art canvas[data-frame]')?.dataset.frame !== first, openingFrame);
    await scroll(0.79);
    await page.locator('.v41-knowledge[aria-hidden=false]').waitFor();
    await scroll(0.95);
    await page.locator('.v41-experiment[aria-hidden=false] .trace-reference').waitFor();
    await page.waitForFunction(() => document.querySelector('.trace-reference')?.naturalWidth > 0);
    const perf = await page.evaluate(async () => {
      const intervals = [];
      let previous = performance.now();
      for (let frame = 0; frame < 32; frame += 1) {
        const time = await new Promise(requestAnimationFrame);
        intervals.push(time - previous);
        previous = time;
      }
      return { maxFrameMs: Math.round(Math.max(...intervals)), jsHeapMiB: Math.round(performance.memory.usedJSHeapSize / 2 ** 20) };
    });
    await scroll(0);
    await page.locator('.v41-opening[aria-hidden=false]').waitFor();
    await page.getByRole('link',{name:'开始学习'}).waitFor();
    const shot=channel+'-'+new URL(origin).port+'.png';
    await page.screenshot({path:evidence+'/'+shot});
    const hero=await page.getByRole('heading',{level:1}).innerText();
    await page.getByRole('link',{name:'开始学习',exact:true}).press('Enter');
    await page.waitForURL(origin+'/knowledge', { waitUntil: 'domcontentloaded' });
    assert.ok(await page.getByRole('heading').count());
    await page.goBack({ waitUntil: 'domcontentloaded' }); await page.waitForURL(origin+'/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link',{name:'探索实验',exact:true}).press('Enter');
    await page.waitForURL(origin+'/experiments', { waitUntil: 'domcontentloaded' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('main.lab-immersive').waitFor();
    await page.getByRole('link',{name:/用 AI 设计实验/}).waitFor();
    results.push({origin,channel,version:browser.version(),mode:health.mode,hero,perf});
    console.log('PASS',channel,origin,health.mode,'home animation / knowledge / back / labs / reload',JSON.stringify(perf));
  } finally { await browser.close(); }
}
assert.equal(new Set(results.map(r=>r.hero)).size,1);
await writeFile(evidence+'/browsers.json',JSON.stringify(results,null,2)+'\n');
