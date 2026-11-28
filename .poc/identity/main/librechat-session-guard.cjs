// Integration boundary only: native LibreChat still performs all authentication.
// A signed OIDC logout notification adds a session-specific deny rule; it never grants access.
const http = require('node:http');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const { createRemoteJWKSet, jwtVerify, decodeJwt } = require('jose');
const issuer = process.env.OPENID_ISSUER;
const audience = process.env.OPENID_CLIENT_ID;
if (!issuer?.startsWith('https://') || !audience || process.env.P2A_SESSION_GUARD !== 'true') throw new Error('Explicit isolated OIDC configuration required');
const keys = createRemoteJWKSet(new URL(`${issuer}/protocol/openid-connect/certs`));
const digest = value => crypto.createHash('sha256').update(value).digest('hex');

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  const collection = mongoose.connection.db.collection('algoverse_oidc_logout');
  await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (req.url === '/health') { res.writeHead(204).end(); return; }
      if (req.url === '/logout' && req.method === 'POST') {
        if (!req.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) { res.writeHead(415).end(); return; }
        let body = '';
        for await (const chunk of req) { body += chunk; if (body.length > 16384) { res.writeHead(413).end(); return; } }
        const token = new URLSearchParams(body).get('logout_token');
        if (!token) { res.writeHead(400).end(); return; }
        const { payload } = await jwtVerify(token, keys, {
          issuer, audience, algorithms: ['RS256'], maxTokenAge: '2m', clockTolerance: 5,
          requiredClaims: ['iat', 'jti', 'sid'],
        });
        if (payload.nonce !== undefined || typeof payload.sid !== 'string' || typeof payload.jti !== 'string' ||
            !payload.events || !Object.hasOwn(payload.events, 'http://schemas.openid.net/event/backchannel-logout')) throw new Error('Invalid event');
        const id = digest(`${issuer}:${payload.sid}`);
        await collection.updateOne({ _id: id }, { $setOnInsert: { expiresAt: new Date(Date.now() + 86400_000) } }, { upsert: true });
        console.log(JSON.stringify({ event: 'oidc_backchannel_logout', sessionRevoked: true }));
        res.writeHead(200).end(); return;
      }
      if (req.url === '/check' && req.method === 'GET') {
        const cookies = Object.fromEntries((req.headers.cookie ?? '').split(';').flatMap(part => {
          const index = part.indexOf('='); if (index < 0) return [];
          try { return [[part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1))]]; } catch { return []; }
        }));
        const bearer = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
        let bearerRevoked = false, cookieRevoked = false;
        for (const [source, token] of [['bearer', bearer], ['cookie', cookies.refreshToken], ['cookie', cookies.openid_id_token]]) {
          if (!token) continue;
          let claims;
          try { claims = decodeJwt(token); } catch { continue; }
          // Decoding only supplies a deny-list lookup. Native LibreChat verifies all tokens afterwards.
          const sid = claims.sid ?? claims.session_state;
          if (claims.iss !== issuer || typeof sid !== 'string') continue;
          if (await collection.findOne({ _id: digest(`${issuer}:${sid}`) }, { projection: { _id: 1 } })) {
            if (source === 'cookie') cookieRevoked = true;
            else bearerRevoked = true;
          }
        }
        if (bearerRevoked || cookieRevoked) {
          // A stale A request after switching to B must not delete B's cookies.
          if (cookieRevoked) res.setHeader('X-Algoverse-Cookie-Revoked', 'yes');
          res.writeHead(401).end(); return;
        }
        res.writeHead(204).end(); return;
      }
      res.writeHead(404).end();
    } catch { res.writeHead(req.url === '/check' ? 503 : 400).end(); }
  }).listen(3090, '0.0.0.0');
}
main().catch(() => { console.error('OIDC_SESSION_GUARD_START_FAILED'); process.exitCode = 1; });
