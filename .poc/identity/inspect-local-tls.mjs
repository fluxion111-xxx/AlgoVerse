// Read-only TLS diagnosis. No private keys, cookies, login requests or trust-store writes.
import { X509Certificate } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import tls from 'node:tls';

const caPem = await readFile(new URL('./private/tls/ca.crt', import.meta.url));
const ca = new X509Certificate(caPem);
const leaf = new X509Certificate(await readFile(new URL('./private/tls/server.crt', import.meta.url)));
const evidenceCa = new X509Certificate(await readFile(new URL('./evidence/tls-ca-public.crt', import.meta.url)));
const expected = '406A4422105EC503CA880C3B8A3AA04CC5CA5648BA9DC1C911836C109D561387';
if (ca.fingerprint256.replaceAll(':', '') !== expected || ca.fingerprint256 !== evidenceCa.fingerprint256) {
  throw new Error('Public CA differs from the reviewed certificate; no network checks performed.');
}
const hosts = ['app.p2a.localhost', 'auth.p2a.localhost', 'chat.p2a.localhost',
  'portal-so.p2a.localhost', 'chat-so.p2a.localhost'];
const describe = cert => ({ subject: cert.subject, issuer: cert.issuer, isCA: cert.ca,
  sha256: cert.fingerprint256, thumbprint: cert.fingerprint.replaceAll(':', ''),
  notBefore: cert.validFrom, notAfter: cert.validTo, subjectAltName: cert.subjectAltName,
  validNow: Date.now() >= Date.parse(cert.validFrom) && Date.now() < Date.parse(cert.validTo) });

function check(host, mode) {
  return new Promise(resolve => {
    // IP routing is explicit, but SNI and certificate hostname validation use the real hostname.
    const socket = tls.connect({ host: '127.0.0.1', port: 3443, servername: host,
      rejectUnauthorized: true, ...(mode === 'project-ca' ? { ca: caPem } : {}) });
    socket.setTimeout(5000, () => socket.destroy(Object.assign(new Error('Timed out'), { code: 'TIMEOUT' })));
    socket.once('secureConnect', () => {
      const peer = socket.getPeerCertificate();
      resolve({ host, port: 3443, trust: mode, tlsAuthorized: socket.authorized,
        hostnameMatched: !tls.checkServerIdentity(host, peer),
        servedLeafMatches: peer.fingerprint256 === leaf.fingerprint256,
        servedLeafSha256: peer.fingerprint256 });
      socket.end();
    });
    socket.once('error', error => resolve({ host, port: 3443, trust: mode,
      tlsAuthorized: false, error: error.code ?? 'UNKNOWN' }));
  });
}
const checks = [];
for (const host of hosts.slice(0, 3)) {
  checks.push(await check(host, 'node-default'));
  checks.push(await check(host, 'project-ca'));
}
const evidence = {
  checkedAt: new Date().toISOString(), changesTrustStore: false, browserAutomation: false,
  tlsVerificationDisabled: false, privateKeysRead: false,
  nodeExtraCaConfigured: Boolean(process.env.NODE_EXTRA_CA_CERTS),
  nodeSystemCaFlagConfigured: /--use-system-ca/.test(process.env.NODE_OPTIONS ?? ''),
  ca: { ...describe(ca), selfSignatureValid: ca.verify(ca.publicKey),
    publicEvidenceCopyMatches: ca.fingerprint256 === evidenceCa.fingerprint256 },
  leaf: { ...describe(leaf), signedByExpectedCA: leaf.verify(ca.publicKey),
    issuerMatches: leaf.checkIssued(ca) },
  domainCoverage: hosts.map(host => ({ host, matched: Boolean(leaf.checkHost(host)) })),
  checks,
  sameOriginPort3444: 'Not probed: retained gateway is stopped; prior evidence is separate.',
  scope: 'Node TLS evidence only. Windows trust and manual browser acceptance are separate.'
};
await writeFile(new URL('./evidence/local-tls-node-diagnosis.json', import.meta.url), JSON.stringify(evidence, null, 2) + '\n');
console.log(JSON.stringify(evidence, null, 2));
if (!evidence.ca.selfSignatureValid || !evidence.leaf.signedByExpectedCA ||
    evidence.domainCoverage.some(item => !item.matched) ||
    checks.some(item => item.trust === 'project-ca' && (!item.tlsAuthorized || !item.servedLeafMatches))) {
  process.exitCode = 1;
}
