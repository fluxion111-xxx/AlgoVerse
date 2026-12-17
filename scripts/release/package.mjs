// Export the deployable sources from the working tree, including approved uncommitted assets.
import { mkdir, readFile, lstat, readdir, writeFile, mkdtemp, copyFile, rm, rename } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { root } from '../dev-stack.mjs';

const entries = ['.dockerignore','.gitattributes','.gitignore','.env.example','package.json','package-lock.json','Dockerfile',
  'compose.yaml','compose.original.yaml','compose.mongo-auth.yaml','docs/本地部署.md','docs/最终安全审计.md','next.config.ts','tsconfig.json','next-env.d.ts','postcss.config.mjs',
  'src','public','prototype-v2/dist','integration/arlo/shell','integration/arlo/site.cjs','integration/arlo/arlo.css','integration/arlo/nginx.conf',
  'integration/arlo/librechat.yaml','integration/arlo/compose.yaml','integration/arlo/compose.dev.yaml',
  'integration/arlo/build-navigation.mjs','integration/program-runner','integration/release',
  'scripts/dev-stack.mjs','scripts/dev-all.mjs','scripts/release','scripts/explore-preview-v41','Start-Dev.cmd','Start-Dev.ps1',
  'scripts/windows/Start-Dev.cmd','scripts/windows/Start-Dev.ps1',
  'scripts/check-live-experiment-loop.mjs','scripts/check-room-catalog-routes.mjs','scripts/room-assistant-test-handler.mjs','scripts/verify-final-programs.mjs',
  'tests/dev-stack.test.mjs','tests/ai-provider.test.mjs','tests/arlo-integration.test.mjs','tests/librechat-ai.test.mjs',
  'docs/explore-preview/refinement/1440-experiment.png'];
for(const file of await readdir(resolve(root,'integration/resources'))) if(/\.(sql|json)$/.test(file)) entries.push('integration/resources/'+file);
entries.push('docs/deployment/第三方声明.md','docs/deployment/个人中心与部署验收.md','docs/deployment/全站最终验收报告.md');
const files=[];
async function collect(rel) {
  const stat=await lstat(resolve(root,rel));
  if(stat.isSymbolicLink()) throw new Error('需核对符号链接：'+rel);
  if(stat.isDirectory()) {
    for(const name of (await readdir(resolve(root,rel))).sort()) {
      if(['node_modules','.git','__pycache__','evidence'].includes(name)) continue;
      if(/^(?:\.env(?:$|\.)|\.dev\.vars(?:$|\.)|\.?private$|\.algoverse-|\.deploy$|.*\.(?:pem|key|p8|pfx|p12|sqlite3?|db|bak|log|dump|pgdump|har|headers|pyc)$)/i.test(name)) {
        throw new Error('交付目录含私有配置：'+rel+'/'+name);
      }
      await collect(rel+'/'+name);
    }
  } else if(stat.isFile()) files.push(rel);
}
for(const entry of entries) await collect(entry);
const dir=resolve(root,'.deploy');
await mkdir(dir,{recursive:true});
const name=process.env.ALGOVERSE_RELEASE_NAME || 'AlgoVerse-local';
if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,78}$/.test(name)) throw Error('交付文件名无效。');
const list=resolve(dir,name+'-sources.txt');
const archive=resolve(dir,name+'.tar.gz');
const manifest=JSON.parse(await readFile(resolve(root,'package.json'),'utf8'));
// The redistributable deployment archive omits historical maintenance and private migration fixtures.
const publicCommands=['dev','dev:podman','dev:all:check','build','start','setup','site:stop','program:prepare','typecheck'];
manifest.scripts=Object.fromEntries(publicCommands.map(k=>[k,manifest.scripts[k]]));
const stage=await mkdtemp(resolve(dir,'release-stage-'));
const credentialPatterns = [
  /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/,
  /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{45,}|AKIA[A-Z0-9]{16}|sk-[A-Za-z0-9_-]{28,})\b/,
  /\b(?:ASIA[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{35}|npm_[A-Za-z0-9]{30,}|hf_[A-Za-z0-9]{30,}|xox[baprs]-\d+-\d+-[A-Za-z0-9-]{12,})\b/,
  /\b(?:postgres(?:ql)?|mongodb(?:\+srv)?|mysql|rediss?):\/\/[\w.%+-]+:[\w.%+\-]{12,}@/,
];
try {
  for (const file of files) {
    const target=resolve(stage,file);
    await mkdir(dirname(target),{recursive:true});
    if (/(?:\.(?:[cm]?[jt]sx?|d\.ts|json|map|html?|md|txt|ya?ml|sql|ps1|cmd|py|sh|svg)|\.env\.example)$/i.test(file)) {
      const source = await readFile(resolve(root, file), 'utf8');
      if (credentialPatterns.some(pattern => pattern.test(source))) throw new Error('疑似凭据，停止打包：'+file);
    }
    if(file==='package.json') await writeFile(target,JSON.stringify(manifest,null,2)+'\n');
    else await copyFile(resolve(root,file),target);
  }
  await writeFile(list,files.sort().join('\n')+'\n');
  const compressed=spawnSync('tar',['-czf',archive+'.partial','-T',list],{cwd:stage,stdio:'inherit',windowsHide:true});
  if(compressed.status!==0) throw new Error('tar 打包失败。');
  await rename(archive+'.partial',archive);
} finally {
  if(dirname(resolve(stage))===dir) await rm(stage,{recursive:true,force:true});
}
const digest=createHash('sha256').update(await readFile(archive)).digest('hex');
await writeFile(archive+'.sha256',digest+'  '+name+'.tar.gz\n');
console.log(files.length+' files · SHA-256 '+digest+'\n'+archive);
