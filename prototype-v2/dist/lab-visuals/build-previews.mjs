// Rebuild the two example plates from the prototype engines:
// node prototype-v2/dist/lab-visuals/build-previews.mjs
import { runInNewContext, constants as vmConstants } from 'node:vm';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { runExperiment, engines } from '../engine.js';

const here = new URL('./', import.meta.url);
const root = new URL('../', here);
const require = createRequire(import.meta.url);
const workerURL = new URL('sql-worker.js', root);
const worker = await readFile(workerURL, 'utf8');
const wasmBinary = await readFile(new URL('vendor/sqljs-1.17.0/sql-wasm.wasm', root));
async function joinResult(placement) {
  let result;
  const self = { location: { href: workerURL.href }, postMessage: message => { result = message; } };
  const context = { self, URL, importScripts(path) {
    const init = require(fileURLToPath(new URL(path, workerURL)));
    context.initSqlJs = options => init({ ...options, wasmBinary });
  } };
  runInNewContext(worker, context, {
    filename: fileURLToPath(workerURL), importModuleDynamically: vmConstants.USE_MAIN_CONTEXT_DEFAULT_LOADER
  });
  const config = { ...engines['sql-join'].defaultConfig, placement };
  await self.onmessage({ data: config });
  if (!result || result.error) throw Error(result?.error || 'Missing SQL output');
  return { ...result, config, engineId: 'sql-join', version: engines['sql-join'].version };
}
const merge = {};
for (const tie of ['left', 'right']) {
  const actual = await runExperiment('stable-merge', { ...engines['stable-merge'].defaultConfig, tie });
  const { completedAt, ...sample } = actual;
  merge[tie] = sample;
}
const sql = { on: await joinResult('on'), where: await joinResult('where') };
assert.deepEqual([merge.left.metrics.inversions, merge.right.metrics.inversions], [0, 2]);
assert.deepEqual([sql.on.metrics.rowCount, sql.where.metrics.rowCount], [3, 1]);

const generator = 'build-previews.mjs';
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function text(x,y,value,props='') {return `<text x="${x}" y="${y}" ${props}>${escape(value)}</text>`;}
function svg(title,desc,defs,body,css='') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 780 390" role="img" aria-labelledby="title desc">
<title id="title">${title}</title><desc id="desc">${desc}</desc>
<style>
text{font-family:"Segoe UI","Microsoft YaHei",sans-serif;fill:#f0f3f4;font-weight:500}
.mono{font-family:Consolas,"SFMono-Regular","Microsoft YaHei",monospace;font-variant-numeric:tabular-nums}
.meta{font-size:19px;fill:#b3bcc2}.h{font-size:31px;font-weight:600}.val{font-size:24px}.line{stroke:#525c62;stroke-width:1}
${css}
@media(prefers-reduced-motion:reduce){*{animation:none!important}.pulse,.sweep{display:none}}
</style>
<defs>${defs}</defs>
${body}
</svg>\n`;
}
function mergePlate() {
  const original = merge.left.config.values.map((key,i) => [i+1,key]);
  const ys = [143,197,251,305];
  const ribbons=[], nodes=[], caps=[];
  const color = key => key===1?'#e2e8e7':'#91b3c4';
  for (const side of ['left','right']) {
    const left=side==='left', run=merge[side], x0=left?354:418, x1=left?146:617;
    run.rows.forEach(([id,key],i)=>{
      const start=ys[id-1], end=ys[i];
      const d=`M${x0} ${start} C${x0+(x1-x0)*.55} ${start},${x0+(x1-x0)*.45} ${end},${x1} ${end}`;
      ribbons.push(`<path d="${d}" fill="none" stroke="${color(key)}" stroke-opacity=".64" stroke-width="6"/>`);
      caps.push(`<path class="pulse" d="${d}" pathLength="100" fill="none" stroke="${color(key)}" stroke-width="3" style="animation-delay:-${id*.48}s"/>`);
      nodes.push(`<circle cx="${x1}" cy="${end}" r="5" fill="${color(key)}"/>`+text(left?125:636,end+8,`#${id} · ${key}`,`class="mono val" ${left?'text-anchor="end"':''}`));
    });
  }
  const center=original.map(([id,key],i)=>`<rect x="354" y="${ys[i]-18}" width="64" height="36" rx="1" fill="#253037" stroke="#819099"/>`+text(386,ys[i]+8,`#${id}`,'class="mono val" text-anchor="middle"')).join('');
  const bg='<linearGradient id="steel" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#202b31"/><stop offset=".58" stop-color="#11181c"/><stop offset="1" stop-color="#263138"/></linearGradient>';
  const body=`<rect width="780" height="390" fill="url(#steel)"/>
${text(34,45,'同键记录的轨迹','class="h"')}${text(746,42,'样本回放','class="meta" text-anchor="end"')}
<path class="line" d="M34 65H746 M34 339H746"/>
${text(34,103,'先取左边','class="val"')}${text(386,102,'输入编号','class="meta" text-anchor="middle"')}${text(746,103,'先取右边','class="val" text-anchor="end"')}
${ribbons.join('')}${caps.join('')}${nodes.join('')}${center}
${text(34,373,`逆序 ${merge.left.metrics.inversions} 对`,'class="val"')}${text(386,370,'#原序号 · 排序键','class="meta" text-anchor="middle"')}${text(746,373,`逆序 ${merge.right.metrics.inversions} 对`,'class="val" text-anchor="end"')}`;
  return svg('同键记录的轨迹','两边使用同一组排序键 2、1、2、1。线条将输入编号连接到各自排序位置。',bg,body,'.pulse{stroke-dasharray:9 100;animation:route 5.6s linear infinite}@keyframes route{0%,12%{stroke-dashoffset:10;opacity:0}20%,72%{opacity:1}82%,100%{stroke-dashoffset:-100;opacity:0}}');
}
function joinPlate() {
  const bg='<linearGradient id="graphite" x2="1" y2=".5"><stop stop-color="#101619"/><stop offset=".7" stop-color="#253139"/><stop offset="1" stop-color="#171e24"/></linearGradient>';
  const block=(x,width,run)=>{
    const count=run.metrics.rowCount;
    const rows=run.rows.map(([name,score],i)=>{
      const y=228+i*43;
      return `<path d="M${x} ${y+14}h${width}" stroke="#465259"/>`+text(x+10,y,name,'class="val"')+text(x+width-12,y,score??'NULL',`class="mono val" text-anchor="end" style="fill:${score===null?'#a5b6c0':'#eff4f4'}"`);
    }).join('');
    return text(x,107,run.config.placement.toUpperCase(),'class="mono" style="font-size:28px;font-weight:700"')+
      text(x+width,109,`${count} 行`,'class="val" text-anchor="end"')+
      `<rect x="${x}" y="129" width="${width}" height="6" fill="#48555b"/><rect x="${x}" y="129" width="${width*count/sql.on.metrics.rowCount}" height="6" fill="#c3d8da"/>`+
      text(x+10,180,run.columns[0],'class="meta"')+text(x+width-12,180,run.columns[1],'class="meta" text-anchor="end"')+
      `<path d="M${x} 194H${x+width}" stroke="#859199"/>`+rows;
  };
  const body=`<rect width="780" height="390" fill="url(#graphite)"/>
${text(34,45,'连接结果的差别','class="h"')}${text(746,42,'样本回放','class="meta" text-anchor="end"')}
<path class="line" d="M34 65H746 M434 86V323 M34 339H746"/>
${block(34,362,sql.on)}${block(472,274,sql.where)}
<path class="sweep" d="M34 202H396 M472 202H746" stroke="#bbd4dc" stroke-width="2"/>
${text(34,371,`成绩 ≥ ${sql.on.config.threshold}`,'class="mono val"')}${text(746,371,'同样本 · 仅移动条件','class="meta" text-anchor="end"')}`;
  return svg('连接结果的差别','阈值为 60。条件放在 ON 时返回三行，其中两行的分数为 NULL。放在 WHERE 时只返回林一的 88 分。',bg,body,'.sweep{animation:scan 6s ease-in-out infinite;opacity:0}@keyframes scan{0%,12%,83%,100%{opacity:0;transform:translateY(0)}18%{opacity:.42}70%{opacity:.28;transform:translateY(115px)}78%{opacity:0;transform:translateY(115px)}}');
}
const output={ 'merge-trace.svg':mergePlate(), 'join-matrix.svg':joinPlate() };
for (const [name,content] of Object.entries(output)) await writeFile(new URL(name,here),content);
const ledger = {
  description:'实验中心的示例回放。展示预设输入的真实引擎结果。独立于用户个人历史。',
  creation:'原创程序化 SVG。作者为智算万象原型项目。图中未嵌入任何第三方图像、字体文件或图标。第三方引擎授权只适用于其自身代码。',
  generator,
  assets:Object.entries(output).map(([path,content])=>({
    path, sha256:createHash('sha256').update(content).digest('hex'),
    engine:path.startsWith('merge')?'stable-merge':'sql-join',
    source:path.startsWith('merge')?['../engine.js','../vendor/stable-merge.js (34911a9)']:['../sql-worker.js','../engine.js','../vendor/sqljs-1.17.0/sql-wasm.wasm'],
    upstream:path.startsWith('merge')?'智算万象项目已有归并算法':'https://github.com/sql-js/sql.js/tree/v1.17.0',
    rights:path.startsWith('merge')?'现有项目引擎，未复制引擎源码。':'SQL.js MIT，SQLite 公有领域，详见 ../vendor/sqljs-1.17.0/LICENSE。',
    location:path.startsWith('merge')?'实验中心 · 稳定归并':'实验中心 · SQL 左连接',
    replay:path.startsWith('merge')?merge:sql,
  })),
  runtime:'归并调用 runExperiment。SQL 使用 Node VM 提供 Worker 宿主对象，执行原 sql-worker.js，实际载入该版本的 JS 和 WASM。'
};
await writeFile(new URL('provenance.json',here),JSON.stringify(ledger,null,2)+'\n');
console.log('Rendered two actual experiment plates and recorded four engine outputs.');
