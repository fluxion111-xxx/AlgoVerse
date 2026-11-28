// Static source inventory; no credentials, browser state, network or model calls.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../package.json',import.meta.url));
const ts=require('typescript');
const upstream=new URL('../../.poc/librechat/source/LibreChat-0.8.9/',import.meta.url);
const en=JSON.parse(await readFile(new URL('client/src/locales/en/translation.json',upstream),'utf8'));
const baseline=JSON.parse(await readFile(new URL('client/src/locales/zh-Hans/translation.json',upstream),'utf8'));
const merged={...baseline},overrides={};
for(const f of(await readdir(new URL('./locales/',import.meta.url))).filter(f=>f.endsWith('.json')))Object.assign(overrides,JSON.parse(await readFile(new URL('./locales/'+f,import.meta.url),'utf8')));
Object.assign(merged,overrides);
const literals=[];
async function inspect(dir){for(const item of await readdir(dir,{withFileTypes:true})){
  if(item.isDirectory()){if(!/tests|__data__|__mocks__/.test(item.name))await inspect(new URL(item.name+'/',dir));continue;}
  if(!/\.tsx$/.test(item.name)||/\.(spec|test|stories)\./.test(item.name))continue;
  const url=new URL(item.name,dir),source=await readFile(url,'utf8'),ast=ts.createSourceFile(item.name,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  function record(node,text,kind){text=text.trim();if(!/[a-z]{3}/i.test(text)||text.length>350)return;const pos=ast.getLineAndCharacterOfPosition(node.getStart(ast));literals.push({file:decodeURI(url.href.slice(upstream.href.length)),line:pos.line+1,kind,text});}
  function walk(node){if(ts.isJsxText(node))record(node,node.text,'jsxText');if(ts.isJsxAttribute(node)&&node.initializer&&ts.isStringLiteral(node.initializer)&&['aria-label','title','placeholder','label','alt'].includes(node.name.getText(ast)))record(node,node.initializer.text,node.name.getText(ast));ts.forEachChild(node,walk);}walk(ast);
}}
await inspect(new URL('client/src/',upstream));await inspect(new URL('packages/client/src/',upstream));
const report={englishKeys:Object.keys(en).length,nativeChineseKeys:Object.keys(baseline).length,originalMissing:Object.keys(en).filter(k=>!(k in baseline)).length,overrides:Object.keys(overrides).length,added:Object.keys(overrides).filter(k=>!(k in baseline)).length,remainingFallbackKeys:Object.keys(en).filter(k=>!(k in merged)),literalCandidates:literals};
await writeFile(new URL('./evidence/localization-audit.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({englishKeys:report.englishKeys,added:report.added,remainingFallbackKeys:report.remainingFallbackKeys.length,literalCandidates:literals.length}));
