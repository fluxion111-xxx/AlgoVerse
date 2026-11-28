// Read only: validate resources actually referenced by the native login theme.
import https from 'node:https';
import { readFile, writeFile } from 'node:fs/promises';
const report = JSON.parse(await readFile(new URL('../evidence/themed-entry-protocol.json', import.meta.url), 'utf8'));
const stylesheet = report.trace.find(row => row.origin === 'https://auth.p2a.localhost:3443' && /\/css\/algoverse-auth-v\d+\.css$/.test(row.path));
if (!stylesheet) throw new Error('Native theme request evidence required');
const ca = await readFile(new URL('../private/tls/ca.crt', import.meta.url));
const results = [];
for (const name of ['eye.svg', 'eye-off.svg', 'close.svg']) {
  const url = new URL('../img/' + name, stylesheet.origin + stylesheet.path);
  const result = await new Promise((resolve, reject) => {
    const req = https.get(url, { ca, timeout: 10000,
      lookup: (host, options, callback) => callback(null, options.all ? [{ address: '127.0.0.1', family: 4 }] : '127.0.0.1', 4),
    }, response => {
      let body = '';
      response.on('data', chunk => { body += chunk; if (body.length > 100000) req.destroy(new Error('Unexpected resource size')); });
      response.on('end', () => resolve({ asset: name, status: response.statusCode, passed: response.statusCode === 200 && body.includes('<svg') }));
    });
    req.on('error', reject); req.on('timeout', () => req.destroy(new Error('Resource timeout')));
  });
  results.push(result);
}
await writeFile(new URL('../evidence/themed-entry-assets.json', import.meta.url), JSON.stringify({ testedAt: new Date().toISOString(), tlsVerification: true, browserAutomation: false, results }, null, 2));
console.log(JSON.stringify(results));
if (results.some(row => !row.passed)) process.exitCode = 1;
