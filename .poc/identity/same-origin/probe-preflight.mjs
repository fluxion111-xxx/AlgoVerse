import https from 'node:https';
import { readFile, writeFile } from 'node:fs/promises';
const ca = await readFile(new URL('../private/tls/ca.crt', import.meta.url));
const { marker } = JSON.parse(await readFile(new URL('../private/same-origin/preflight.json', import.meta.url), 'utf8'));
const results = [];
for (const host of ['portal-so.p2a.localhost', 'chat-so.p2a.localhost']) {
  const result = await new Promise((resolve, reject) => {
    const req = https.get(`https://${host}:3444/phase-one`, { ca, timeout: 10000,
      lookup: (hostname, options, callback) => callback(null, options.all ? [{ address: '127.0.0.1', family: 4 }] : '127.0.0.1', 4),
    }, response => {
      const tlsAuthorized = response.socket?.authorized === true;
      let body = '';
      response.on('data', chunk => { body += chunk; if (body.length > 2000) req.destroy(new Error('Unexpected response size')); });
      response.on('end', () => {
        let data; try { data = JSON.parse(body); } catch { reject(new Error('Invalid preflight response')); return; }
        resolve({ host, status: response.statusCode, markerMatches: data.marker === marker,
          authenticationReady: data.authenticationReady,
          xFrameOptions: response.headers['x-frame-options'], contentSecurityPolicy: response.headers['content-security-policy'],
          tlsAuthorized,
          passed: response.statusCode === 200 && data.marker === marker && tlsAuthorized && response.headers['x-frame-options'] === 'SAMEORIGIN',
        });
      });
    });
    req.on('error', reject); req.on('timeout', () => req.destroy(new Error('Preflight timeout')));
  });
  results.push(result);
}
const evidence = { checkedAt: new Date().toISOString(), marker, tlsVerification: true, browserAutomation: false,
  browsersVerified: false, databasesCreated: false, trustSource: 'explicit-project-ca', results };
// Keep the original browser-blocked evidence when rechecking after an authorized import.
const evidenceName = process.argv.includes('--after-trust')
  ? 'same-origin-post-trust-preflight.json' : 'same-origin-preflight.json';
await writeFile(new URL(`../evidence/${evidenceName}`, import.meta.url), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify(evidence));
if (results.some(result => !result.passed)) process.exitCode = 1;
