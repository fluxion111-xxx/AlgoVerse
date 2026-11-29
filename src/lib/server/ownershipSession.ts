import "server-only";
import { timingSafeEqual } from "node:crypto";
import { makeSignature } from "better-auth/crypto";
import { Pool, type PoolClient } from "pg";
import { identityConfig } from "@/lib/auth/config";
import { existingCookie, type AccountProof } from "./ownershipCheck";

// Better Auth's general getSession can delete expired sessions even with
// disableRefresh. This verifier uses its existing signature function and a
// database-enforced READ ONLY transaction. It never invokes auth hooks or APIs.
export async function verifiedSessionToken(signed: string, secret: string) {
  const dot = signed.lastIndexOf(".");
  if (dot < 1 || signed.length > 1024) return null;
  const token = signed.slice(0, dot), signature = signed.slice(dot + 1);
  if (!/^[A-Za-z0-9+/]{43}=$/.test(signature)) return null;
  const expected = await makeSignature(token, secret);
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected)) ? token : null;
}
export async function queryOwnershipSession(client: Pick<PoolClient, "query">, token: string, issuer: string) {
  await client.query("BEGIN READ ONLY");
  try {
    const result = await client.query<{ subject: string }>(`select a."accountId" as subject
      from public.session s join public."user" u on u.id=s."userId"
      join public.account a on a."userId"=u.id and a."providerId"='keycloak-p2a'
      where s.token=$1 and s."expiresAt">now() and s."identityIssuer"=$2
        and s."identitySubject"=a."accountId" and s."identitySession" is not null
        and (select count(*) from public.account x where x."userId"=u.id and x."providerId"='keycloak-p2a')=1
        and (select count(*) from public.account x where x."accountId"=a."accountId" and x."providerId"='keycloak-p2a')=1`, [token, issuer]);
    return result.rows.length === 1 ? { issuer, subject: result.rows[0].subject } : null;
  } finally { await client.query("ROLLBACK"); }
}
let pool: Pool | undefined;
export async function existingOwnershipAccount(headers: Headers, origin: string): Promise<AccountProof> {
  const config = identityConfig();
  if (!config) return { status: "disabled" };
  if (config.baseURL !== origin) throw new Error("Ownership identity origin mismatch");
  const signed = existingCookie(headers, "__Secure-algoverse.session_token");
  if (!signed) return { status: "missing" };
  const token = await verifiedSessionToken(signed, config.secret);
  if (!token) return { status: "invalid" };
  if (!pool) {
    pool = new Pool({ connectionString: config.databaseURL, max: 2, connectionTimeoutMillis: 5000, statement_timeout: 5000 });
    pool.on("error", () => { console.error("OWNERSHIP_READ_ONLY_POOL_ERROR"); });
  }
  const client = await pool.connect();
  try {
    const principal = await queryOwnershipSession(client, token, config.issuer);
    return principal ? { status: "valid", principal } : { status: "invalid" };
  } finally { client.release(); }
}
