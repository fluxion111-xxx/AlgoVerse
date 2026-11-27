import { headers } from 'next/headers';
import { auth, issuer, pool } from './auth';

export async function currentIdentity() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const result = await pool.query<{ accountId: string }>(
    'select "accountId" from "account" where "userId"=$1 and "providerId"=$2',
    [session.user.id, 'keycloak-p2a'],
  );
  if (result.rows.length !== 1) return null;
  return {
    application: 'AlgoVerse-P2A',
    principal: { issuer, subject: result.rows[0].accountId },
    user: { id: session.user.id, email: session.user.email, name: session.user.name },
  };
}
