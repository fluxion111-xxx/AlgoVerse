import { currentIdentity } from '../../../lib/identity';
export const dynamic = 'force-dynamic';
export async function GET() {
  const identity = await currentIdentity();
  return Response.json(identity ?? { error: '请先登录' }, {
    status: identity ? 200 : 401,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
