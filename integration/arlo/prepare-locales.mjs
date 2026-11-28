// Native i18next resources only. Fixed LibreChat v0.8.9; no auth or model changes.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const asset='locale-zh-Hans.CCnQkXVm.js', entry='index.ggnZObIL.js';
const sourceUrl=`http://127.0.0.1:3087/assets/${asset}`;
const hash=text=>createHash('sha256').update(text).digest('hex');
async function publicAsset(name){const r=await fetch(`http://127.0.0.1:3087/assets/${name}`,{redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error('Pinned native resource unavailable: '+name);return r.text();}
const original=await publicAsset(asset);
if(hash(original)!=='e92aa0407447b577f1251d25faf4d45338be8e3d5b5729ee073109c1c8b641b7')throw new Error('Upstream locale changed; review the new release first');
const nativeResource=JSON.parse(await readFile(new URL('../../.poc/librechat/source/LibreChat-0.8.9/client/src/locales/zh-Hans/translation.json',import.meta.url),'utf8'));
if(!nativeResource||Object.keys(nativeResource).length!==1447||Object.values(nativeResource).some(v=>typeof v!=='string'))throw new Error('Unexpected native locale');
const en=JSON.parse(await readFile(new URL('../../.poc/librechat/source/LibreChat-0.8.9/client/src/locales/en/translation.json',import.meta.url),'utf8'));
const overrides={},files=(await readdir(new URL('./locales/',import.meta.url))).filter(f=>f==='zh-Hans.json'||f.endsWith('.zh-Hans.json')).sort();
const placeholders=s=>[...s.matchAll(/{{\s*([^}]+?)\s*}}/g)].map(m=>m[1]).sort().join('|');
const tags=s=>[...s.matchAll(/<\/?([a-zA-Z]+)(?:\s[^>]*|\/?)>/g)].map(m=>m[1]).sort().join('|');
for(const file of files){const values=JSON.parse(await readFile(new URL('./locales/'+file,import.meta.url),'utf8'));for(const [key,value]of Object.entries(values)){
  if(!(key in en)||typeof value!=='string'||!value.trim())throw new Error(`Invalid locale key ${key} in ${file}`);
  if(key in overrides)throw new Error(`Duplicate locale override ${key}`);
  if(placeholders(en[key])!==placeholders(value))throw new Error(`Interpolation mismatch: ${key}`);
  if(tags(en[key])!==tags(value))throw new Error(`Rich-text tag mismatch: ${key}`);
  for(const sentence of value.replace(/{{[^}]*}}/g,'').split(/[。！？；\n]/))if((sentence.match(/[\u3400-\u9fff]/g)||[]).length>15)throw new Error(`Copy exceeds AGENTS.md limit: ${key}`);
  overrides[key]=value;
}}
const merged={...nativeResource,...overrides};
const remaining=Object.keys(en).filter(k=>!(k in merged));
if(remaining.length)throw new Error(`Missing Simplified Chinese resources: ${remaining.length}`);
// Rolldown exposes the native translation namespace as `t`; its default is the resource.
// Preserve that exact loader contract, including the namespace's named strings.
const patched=`const resource=${JSON.stringify(merged)};\nconst t={...resource,default:resource};\nexport {t};\n`;
const dir=new URL('./shell/',import.meta.url),localeAsset=`locale-zh-Hans.algoverse-${hash(patched).slice(0,16)}.js`;
const originalEntry=await publicAsset(entry);
if(!originalEntry.includes(asset))throw new Error('Pinned locale import missing');
const patchedEntry=originalEntry.replaceAll(asset,localeAsset),entryAsset=`index.algoverse-${hash(patchedEntry).slice(0,16)}.js`;
await writeFile(new URL(localeAsset,dir),patched);await writeFile(new URL(entryAsset,dir),patchedEntry);
// Keep earlier generated immutable URLs reachable for already-open native tabs.
await writeFile(new URL('locale.conf',dir),`location ~ ^/assets/((?:locale-zh-Hans|index)\\.algoverse-[a-f0-9]+\\.js)$ {\n  alias /usr/share/nginx/algoverse/$1;\n  add_header Cache-Control "public, max-age=31536000, immutable";\n}\n`);
await writeFile(new URL('locale-filter.conf',dir),`# HTML entry URL only. Native application logic stays unchanged.\nsub_filter '${entry}' '${entryAsset}';\n`);
await writeFile(new URL('locale-provenance.json',dir),JSON.stringify({sourceUrl,asset,entry,localeAsset,entryAsset,overrideFiles:files,keysOverridden:Object.keys(overrides).length,keysAdded:Object.keys(overrides).filter(k=>!(k in nativeResource)).length,nativeChineseKeys:Object.keys(nativeResource).length,totalChineseKeys:Object.keys(merged).length,englishKeys:Object.keys(en).length,remainingFallbackKeys:remaining.length,originalSha256:hash(original),patchedSha256:hash(patched),originalEntrySha256:hash(originalEntry),patchedEntrySha256:hash(patchedEntry)},null,2)+'\n');
await writeFile(new URL('./evidence/localization-remaining.json',import.meta.url),JSON.stringify(remaining.map(key=>({key,english:en[key]})),null,2)+'\n');
console.log(JSON.stringify({keysOverridden:Object.keys(overrides).length,keysAdded:Object.keys(overrides).filter(k=>!(k in nativeResource)).length,remainingFallbackKeys:remaining.length,localeAsset,entryAsset}));
