import {readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {posix} from "node:path";
import sharp from "sharp";

const dist = new URL("./dist/",import.meta.url);
const baseline = new URL("./research/visual-revision/protected.json",import.meta.url);
const production = new URL("../",import.meta.url);
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const load = async path => JSON.parse(await readFile(new URL(path,dist),"utf8"));
const old = (await load("cinema/media/photos.json")).assets;
const fresh = (await load("visual-assets/sources.json")).assets;
const labs = (await load("lab-visuals/provenance.json")).assets;
const inventory = [
  ...old.filter(x=>["frontier.webp","developer.webp","processor.webp","collaboration.webp"].includes(x.file))
    .map(x=>({path:"cinema/media/"+x.file,title:x.subject,author:x.author,source:x.sourceUrl,license:x.license,licenseUrl:x.licenseUrl,changes:x.changes,placement:x.file==="collaboration.webp"?"探索首页 · 提出想法":"探索首页 · 轮播大图与对应缩略图"})),
  ...fresh.map(x=>({...x,path:posix.normalize("visual-assets/"+x.file)})),
  ...labs.map(x=>({path:"lab-visuals/"+x.path,title:x.location,author:"智算万象原型",source:"../lab-visuals/provenance.json",license:"本地原创 SVG",changes:"现有实验引擎的预设样本输出。",placement:"全站搜索与同一工作台的样本图。实验目录以存档数据交互呈现。"}))
];
// Use one rasterizer, one luminance field and one median rule across every active subject.
async function fingerprint(path) {
  const bytes=await readFile(new URL(path,dist));
  const pixels=await sharp(bytes).flatten({background:"#151b1f"}).resize(32,32,{fit:"fill"}).greyscale().raw().toBuffer();
  const coefficients=[];
  for(let v=0;v<8;v++) for(let u=0;u<8;u++){
    let sum=0;
    for(let y=0;y<32;y++) for(let x=0;x<32;x++)
      sum+=pixels[x+32*y]*Math.cos(Math.PI*(2*x+1)*u/64)*Math.cos(Math.PI*(2*y+1)*v/64);
    coefficients.push(sum);
  }
  const midpoint=coefficients.slice(1).sort((a,b)=>a-b)[31];
  const bits=coefficients.map(x=>Number(x>midpoint)).join("");
  return {sha256:sha(bytes),pHash64:BigInt("0b"+bits).toString(16).padStart(16,"0")};
}
for(const x of inventory) Object.assign(x,await fingerprint(x.path));
const pairs=[];
for(let i=0;i<inventory.length;i++) for(let j=0;j<i;j++){
  const [a,b]=[inventory[i],inventory[j]];
  const delta=BigInt("0x"+a.pHash64)^BigInt("0x"+b.pHash64);
  pairs.push({a:a.path,b:b.path,identical:a.sha256===b.sha256,distance:delta.toString(2).replaceAll("0","").length});
}
const snapshots=JSON.parse(await readFile(baseline,"utf8"));
const changed=[];
for(const [path,previous] of Object.entries(snapshots)){
  if(sha(await readFile(new URL(path,production)))!==previous) changed.push(path);
}
const audit={inventory,subjects:inventory.length,pairs:pairs.length,identical:pairs.filter(x=>x.identical),near:pairs.filter(x=>x.distance<=8),
  nearest:pairs.sort((a,b)=>a.distance-b.distance)[0],threshold:8,protectedFiles:Object.keys(snapshots).length,changed,
  reuse:"同图只用于同一主题的缩略索引、检索结果、详情或工作台。历史原型、署名页和录屏不纳入页面用图计数。首页的三个课程导引和互动归并由 HTML/SVG 根据内容绘制，不引用知识或实验目录图。"};
await writeFile(new URL("cinema/media/visual-audit.json",dist),JSON.stringify(audit,null,2));
console.log(JSON.stringify({subjects:audit.subjects,pairs:audit.pairs,identical:audit.identical,near:audit.near,nearest:audit.nearest,protectedFiles:audit.protectedFiles,changed}));
