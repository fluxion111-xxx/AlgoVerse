// Fixed LibreChat v0.8.9 language resource only. No auth code or credentials.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const asset = 'locale-zh-Hans.CCnQkXVm.js';
const entry = 'index.ggnZObIL.js';
const sourceUrl = `http://127.0.0.1:3087/assets/${asset}`;
const response = await fetch(sourceUrl, {redirect:'error', signal:AbortSignal.timeout(10000)});
if (!response.ok) throw new Error('Pinned native locale asset unavailable');
const original = await response.text();
const overrides = JSON.parse(await readFile(new URL('./locales/zh-Hans.json', import.meta.url), 'utf8'));
const identifier = original.match(/com_nav_log_out:\(\)=>([A-Za-z_$][\w$]*)[,}]/)?.[1];
if (!identifier || Object.keys(overrides).join() !== 'com_nav_log_out' || overrides.com_nav_log_out !== '退出登录') throw new Error('Unexpected locale format or override');
const literal = identifier + '=`注销`';
if (original.split(literal).length !== 2 || original.split('注销').length !== 2) throw new Error('Pinned logout translation no longer matches; review upstream before applying');
const patched = original.replace(literal, identifier + '=`退出登录`');
const dir = new URL('./shell/',import.meta.url);
const hash=text=>createHash('sha256').update(text).digest('hex');
const localeAsset=`locale-zh-Hans.algoverse-${hash(patched).slice(0,16)}.js`;
const entryResponse=await fetch(`http://127.0.0.1:3087/assets/${entry}`,{redirect:'error',signal:AbortSignal.timeout(10000)});
if(!entryResponse.ok)throw new Error('Pinned native entry unavailable');
const originalEntry=await entryResponse.text();
if(!originalEntry.includes(asset))throw new Error('Pinned locale import missing');
// Re-version only the entry and this locale. Native code and all other imports stay identical.
// New URLs also avoid the old locale retained by the native Service Worker / HTTP cache.
const patchedEntry=originalEntry.replaceAll(asset,localeAsset);
const entryAsset=`index.algoverse-${hash(patchedEntry).slice(0,16)}.js`;
await writeFile(new URL(localeAsset,dir),patched);
await writeFile(new URL(entryAsset,dir),patchedEntry);
await writeFile(new URL('locale.conf',dir),[localeAsset,entryAsset].map(name=>`location = /assets/${name} {\n  alias /usr/share/nginx/algoverse/${name};\n  add_header Cache-Control "public, max-age=31536000, immutable";\n}\n`).join(''));
await writeFile(new URL('locale-filter.conf',dir),`# HTML entry URL only; native authentication and menu components are unchanged.\nsub_filter '${entry}' '${entryAsset}';\n`);
await writeFile(new URL('locale-provenance.json',dir),JSON.stringify({sourceUrl,asset,entry,localeAsset,entryAsset,override:'locales/zh-Hans.json',key:'com_nav_log_out',originalSha256:hash(original),patchedSha256:hash(patched),originalEntrySha256:hash(originalEntry),patchedEntrySha256:hash(patchedEntry),changedStrings:1},null,2)+'\n');
console.log(JSON.stringify({localeAsset,entryAsset,key:'com_nav_log_out',changedStrings:1}));
