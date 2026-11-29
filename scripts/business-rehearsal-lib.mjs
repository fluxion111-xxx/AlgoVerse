import { createHash } from 'node:crypto';
import { lstat, readdir, realpath, readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute, sep } from 'node:path';

export const approvedCounts = Object.freeze({ 'agent-tasks':507, confirmations:51, diagnoses:21, practice:34,
  'read-topics':11, revisions:3, runs:68, sessions:61, 'workbench-active':2, 'workbench-views':25, 'workflow-drafts':48, 'quick-starts':4 });
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const canonical = value => {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k)+':'+canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
};
export function contained(root, target) {
  const delta=relative(resolve(root),resolve(target));
  if (!delta || delta==='..' || delta.startsWith('..'+sep) || isAbsolute(delta)) throw new Error('PATH_OUTSIDE_ALLOWED_ROOT');
  return resolve(target);
}
export function classify(path) {
  const parts=path.split('/');
  if (!/^[a-f0-9]{64}$/.test(parts[0]) || !Object.hasOwn(approvedCounts,parts[1])) return null;
  if (!parts.at(-1)?.endsWith('.json') || parts.some(p=>!p||p==='.'||p==='..')) throw new Error('UNAPPROVED_BUSINESS_FILE_SHAPE');
  const nested=['agent-tasks','revisions','confirmations'].includes(parts[1]);
  if (parts.length!==3 && !(nested && parts.length===4)) throw new Error('UNAPPROVED_BUSINESS_FILE_SHAPE');
  return {sourceOwner:parts[0],collection:parts[1],namespace:parts.slice(1,-1).join('/'),key:parts.at(-1).slice(0,-5)};
}
export async function inventory(root) {
  const base=await realpath(root),selected=[],excluded=[],counts={};
  async function walk(dir){
    const entries=await readdir(dir,{withFileTypes:true});entries.sort((a,b)=>a.name.localeCompare(b.name));
    for(const entry of entries){
      const path=contained(base,resolve(dir,entry.name)), info=await lstat(path);
      if(info.isSymbolicLink())throw new Error('SYMLINK_REFUSED');
      if(entry.isDirectory()){await walk(path);continue;}
      if(!info.isFile())throw new Error('NON_REGULAR_FILE_REFUSED');
      if(await realpath(path)!==path)throw new Error('PATH_ALIAS_REFUSED');
      const rel=relative(base,path).split(sep).join('/'),address=classify(rel);
      const item={path:rel,bytes:info.size,mtimeMs:info.mtimeMs,ctimeMs:info.ctimeMs};
      if(address){selected.push({...item,...address});counts[address.collection]=(counts[address.collection]??0)+1;}
      else excluded.push(item);
    }
  }
  await walk(base);selected.sort((a,b)=>a.path.localeCompare(b.path));excluded.sort((a,b)=>a.path.localeCompare(b.path));
  return {selected,excluded,counts};
}
export function assertApproved(found) {
  if(found.selected.length!==835 || found.excluded.length!==138 || new Set(found.selected.map(f=>f.sourceOwner)).size!==11 ||
      Object.keys(found.counts).length!==Object.keys(approvedCounts).length || Object.entries(approvedCounts).some(([k,v])=>found.counts[k]!==v)) throw new Error('APPROVED_835_FILE_SCOPE_CHANGED');
}
export async function backupFiles(source,batch,found) {
  const files=[];
  for(const item of found.selected){
    const sourcePath=contained(source,resolve(source,item.path));
    const bytes=await readFile(sourcePath), info=await lstat(sourcePath);
    if(bytes.length!==item.bytes || info.mtimeMs!==item.mtimeMs || info.ctimeMs!==item.ctimeMs)throw new Error('SOURCE_CHANGED_DURING_BACKUP');
    const destination=contained(batch,resolve(batch,'files',item.path));
    await mkdir(resolve(destination,'..'),{recursive:true,mode:0o700});
    await writeFile(destination,bytes,{flag:'wx',mode:0o600});
    const digest=sha(bytes);
    if(sha(await readFile(destination))!==digest)throw new Error('BACKUP_DIGEST_MISMATCH');
    files.push({...item,sha256:digest});
  }
  const after=await inventory(source);assertApproved(after);
  if(canonical(after)!==canonical(found))throw new Error('SOURCE_METADATA_CHANGED_DURING_BACKUP');
  for(const item of files)if(sha(await readFile(contained(source,resolve(source,item.path))))!==item.sha256)throw new Error('SOURCE_CONTENT_CHANGED_DURING_BACKUP');
  return {files,excludedMetadata:found.excluded,backupVerified:true,scope:{selected:835,excluded:138,owners:11},
    manifestSha256:sha(canonical(files)),createdAt:new Date().toISOString()};
}
export async function verifyBackup(source,batch,manifest,{verifySource=true}={}) {
  if(!manifest.backupVerified || manifest.files.length!==835 || sha(canonical(manifest.files))!==manifest.manifestSha256)throw new Error('UNSEALED_BACKUP_REFUSED');
  for(const item of manifest.files){
    const raw=await readFile(contained(batch,resolve(batch,'files',item.path)));
    if(raw.length!==item.bytes || sha(raw)!==item.sha256)throw new Error('BACKUP_TAMPERED');
    if(verifySource && sha(await readFile(contained(source,resolve(source,item.path))))!==item.sha256)throw new Error('LEGACY_SOURCE_CHANGED');
  }
  if(verifySource){const current=await inventory(source);assertApproved(current);
    if(canonical(current.excluded)!==canonical(manifest.excludedMetadata))throw new Error('EXCLUDED_METADATA_CHANGED');
    const metadata=manifest.files.map(({sha256,...rest})=>rest);
    if(canonical(current.selected)!==canonical(metadata))throw new Error('LEGACY_METADATA_CHANGED');}
}
