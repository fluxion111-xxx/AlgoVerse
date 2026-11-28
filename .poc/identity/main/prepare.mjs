// Reuse only the existing isolated settings. No real Arlo settings or data are read.
import { readFile, writeFile, mkdir, readdir, copyFile } from 'node:fs/promises';
const base = new URL('../', import.meta.url);
const settings = await readFile(new URL('private/app.env', base), 'utf8');
if (!settings.includes('algoverse_p2a') || !settings.includes('app.p2a.localhost')) throw new Error('Existing isolated identity configuration required');
await writeFile(new URL('private/main.env', base), settings + '\nALGOVERSE_IDENTITY_ENABLED=true\nALGOVERSE_ARLO_BACKEND=librechat\nLIBRECHAT_PUBLIC_URL=https://chat.p2a.localhost:3443\nALGOVERSE_DATA_DIR=/app/data/experiments\n');
await mkdir(new URL('private/main-data/', base), { recursive: true });
const source = new URL('../../integration/arlo/shell/', base);
const target = new URL('private/main-shell/', base);
await mkdir(target, { recursive: true });
for (const file of await readdir(source)) {
  if (/\.(html|js|conf)$/.test(file)) {
    const text = await readFile(new URL(file, source), 'utf8');
    await writeFile(new URL(file, target), text.replaceAll('http://127.0.0.1:3000', 'https://app.p2a.localhost:3443').replaceAll('http://localhost:3000', 'https://app.p2a.localhost:3443'));
  } else await copyFile(new URL(file, source), new URL(file, target));
}
console.log(JSON.stringify({ isolatedMainPrepared: true, credentialValuesPrinted: false }));
