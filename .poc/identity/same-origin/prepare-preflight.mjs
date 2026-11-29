// Prepare only the approved local HTTPS gate. No credentials or databases are created.
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
const privateRoot = new URL('../private/same-origin/', import.meta.url);
for (const name of ['server.crt', 'server.key', 'ca.crt']) await access(new URL('../private/tls/' + name, import.meta.url));
await mkdir(privateRoot, { recursive: true });
let marker;
try { marker = JSON.parse(await readFile(new URL('preflight.json', privateRoot), 'utf8')).marker; }
catch (error) { if (error.code !== 'ENOENT') throw error; marker = randomBytes(4).toString('hex').toUpperCase(); }
if (!/^[A-F0-9]{8}$/.test(marker)) throw new Error('Invalid existing public test marker');
const template = await readFile(new URL('./nginx.preflight.conf.template', import.meta.url), 'utf8');
await writeFile(new URL('nginx.preflight.conf', privateRoot), template.replaceAll('__MARKER__', marker));
await writeFile(new URL('preflight.json', privateRoot), JSON.stringify({ marker, preparedAt: new Date().toISOString(), databasesCreated: false }, null, 2));
console.log(JSON.stringify({ marker, url: 'https://portal-so.p2a.localhost:3444/phase-one', credentialsCreated: false, databasesCreated: false }));
