import { readFile, writeFile, access, copyFile } from 'node:fs/promises';
const target = new URL('../private/same-origin/nginx.preflight.conf', import.meta.url);
const backup = new URL('../private/same-origin/nginx.tls-only.conf', import.meta.url);
try { await access(backup); } catch { await copyFile(target, backup); }
const { marker } = JSON.parse(await readFile(new URL('../private/same-origin/preflight.json', import.meta.url), 'utf8'));
const template = await readFile(new URL('nginx.auth.conf.template', import.meta.url), 'utf8');
await writeFile(target, template.replaceAll('__MARKER__', marker));
console.log(JSON.stringify({ authGatewayPrepared: true, tlsOnlyBackupPreserved: true, certificatesChanged: false }));
