// Strict, non-authenticated gateway probe. Only public certificate material is read.
import https from 'node:https';
import { X509Certificate } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const state = JSON.parse(await readFile(new URL('../private/mkcert-state.json', import.meta.url), 'utf8'));
const { marker } = JSON.parse(await readFile(new URL('../private/same-origin/preflight.json', import.meta.url), 'utf8'));
const caPem = await readFile(path.join(state.LocalPath, 'ca/rootCA.pem'));
const ca = new X509Certificate(caPem);
const leaf = new X509Certificate(await readFile(path.join(state.LocalPath, 'edge/server.pem')));
const hosts = ['portal-so.p2a.localhost', 'chat-so.p2a.localhost'];
const materialChecks = {
  caFingerprint: ca.fingerprint.replaceAll(':', '') === state.CaThumbprint,
  caSelfSignature: ca.ca && ca.verify(ca.publicKey),
  leafSignature: leaf.verify(ca.publicKey) && leaf.checkIssued(ca),
  leafFingerprint: leaf.fingerprint256.replaceAll(':', '') === state.LeafSha256,
  leafValidNow: Date.now() >= Date.parse(leaf.validFrom) && Date.now() < Date.parse(leaf.validTo),
  domains: hosts.every(host => Boolean(leaf.checkHost(host))),
};
if (Object.values(materialChecks).some(value => !value)) throw new Error('Certificate material verification failed.');
const results = [];
for (const host of hosts) {
  results.push(await new Promise((resolve, reject) => {
    const req = https.get(`https://${host}:3444/phase-one`, {
      ca: caPem, rejectUnauthorized: true, timeout: 5000,
      lookup: (_hostname, options, callback) => callback(null,
        options.all ? [{ address: '127.0.0.1', family: 4 }] : '127.0.0.1', 4),
    }, response => {
      const authorized = response.socket.authorized;
      const servedLeafMatches = response.socket.getPeerCertificate().fingerprint256.replaceAll(':', '') === state.LeafSha256;
      let body = '';
      response.on('data', chunk => { body += chunk; if (body.length > 2000) req.destroy(new Error('Unexpected body size')); });
      response.on('error', reject);
      response.on('end', () => {
        let data; try { data = JSON.parse(body); } catch { reject(new Error('Invalid gateway response')); return; }
        const checks = { authorized, servedLeafMatches, status: response.statusCode === 200,
          marker: data.marker === marker, noAuth: data.authenticationReady === false,
          noModelRequests: data.modelRequests === 0, sameOrigin: response.headers['x-frame-options'] === 'SAMEORIGIN',
          framePolicy: response.headers['content-security-policy']?.includes("frame-ancestors 'self'"),
        };
        resolve({ host, httpStatus: response.statusCode, checks,
          passed: Object.values(checks).every(value => value === true) });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Gateway timeout')));
  }));
}
const evidence = { checkedAt: new Date().toISOString(), marker, caThumbprint: state.CaThumbprint,
  caSha256: state.CaSha256, leafSha256: state.LeafSha256, materialChecks, results,
  trustSource: 'explicit-mkcert-project-ca', tlsVerificationDisabled: false,
  browserVerified: false, dnsOverriddenToLoopback: true, privateKeyContentsRead: false,
  authenticationReady: false, modelRequests: 0, databasesChanged: false };
await writeFile(new URL('../evidence/mkcert-gateway-probe.json', import.meta.url), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify(evidence, null, 2));
if (results.some(result => !result.passed)) process.exitCode = 1;
