import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { getIdentityService } from "./server";

let keys: ReturnType<typeof createRemoteJWKSet> | undefined;
export async function receiveLogout(token: string) {
  const { pool, config } = getIdentityService();
  keys ??= createRemoteJWKSet(new URL(`${config.issuer}/protocol/openid-connect/certs`));
  const { payload } = await jwtVerify(token, keys, {
    issuer: config.issuer, audience: config.clientId, algorithms: ["RS256"], maxTokenAge: "2m", clockTolerance: 5,
    requiredClaims: ["iat", "jti", "sid"],
  });
  const events = payload.events as Record<string, unknown> | undefined;
  if (payload.nonce !== undefined || !events || typeof events !== "object" ||
      !Object.hasOwn(events, "http://schemas.openid.net/event/backchannel-logout") ||
      typeof payload.sid !== "string" || typeof payload.jti !== "string" ||
      (payload.sub !== undefined && typeof payload.sub !== "string")) throw new Error("Invalid logout event");
  const id = "oidc-logout:" + createHash("sha256").update(`${config.issuer}:${payload.jti}`).digest("hex");
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    await connection.query('delete from verification where identifier=$1 and "expiresAt"<now()', ["oidc-logout"]);
    const receipt = await connection.query(
      'insert into verification (id,identifier,value,"expiresAt","createdAt","updatedAt") values ($1,$2,$3,$4,now(),now()) on conflict (id) do nothing returning id',
      [id, "oidc-logout", randomUUID(), new Date(Date.now() + 86400_000)],
    );
    const result = receipt.rowCount ? await connection.query(
      'delete from session where "identityIssuer"=$1 and "identitySession"=$2 and ($3::text is null or "identitySubject"=$3)',
      [config.issuer, payload.sid, payload.sub ?? null],
    ) : null;
    await connection.query("COMMIT");
    console.info(JSON.stringify({ event: "oidc_backchannel_logout", revokedSessions: result?.rowCount ?? 0 }));
  } catch (error) { await connection.query("ROLLBACK"); throw error; }
  finally { connection.release(); }
}
