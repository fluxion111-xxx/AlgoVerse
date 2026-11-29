// Update isolated presentation assets only. Never regenerate settings or users.
import { access,copyFile,readFile,writeFile } from 'node:fs/promises';
const dir=new URL('../private/same-origin/main-shell/',import.meta.url);
for(const file of ['filter.conf','navigation.html']){
  const target=new URL(file,dir),backup=new URL(file+'.before-oidc-entry',dir);
  try{await access(backup);}catch{await copyFile(target,backup);}
  const text=await readFile(target,'utf8');
  await writeFile(target,text.replaceAll('href="/c/new?spec=arlo-deepseek-flash"','href="https://portal-so.p2a.localhost:3444/ai-tutor"'));
}
for(const file of ['identity-entry.html','identity-entry.js'])await copyFile(new URL(file,import.meta.url),new URL(file,dir));
console.log(JSON.stringify({isolatedEntryAssetsReady:true,credentialsRead:false,originalArloModified:false}));
