import { readFile } from "node:fs/promises";

const deadline = AbortSignal.timeout(6500);
const get = (url, options = {}) => fetch(url,{redirect:"manual",signal:deadline,...options});

try {
  const token=(await readFile("/run/bridge/token","utf8")).trim();
  if(!/^[0-9a-f]{64}$/.test(token)) throw Error();
  const [site, catalog, gateway, session] = await Promise.all([
    get("http://127.0.0.1:3000/health"),
    get("http://127.0.0.1:3000/api/resources?size=1"),
    get(new URL("/health",process.env.LIBRECHAT_HEALTH_URL)),
    get(new URL("/api/auth/algoverse",process.env.LIBRECHAT_INTERNAL_URL),{
      method:"POST",
      headers:{"Content-Type":"application/json","X-Algoverse-Bridge-Token":token},
      body:'{"action":"session"}',
    }),
  ]);
  if(!site.ok || (await site.json()).homepage!=="copper" || !catalog.ok ||
    !(await catalog.json()).resources?.length || !gateway.ok ||
    !session.ok || (await session.json()).user!==null) throw Error();
} catch {
  console.error("Main site, catalog, gateway, or LibreChat session bridge is unavailable.");
  process.exitCode=1;
}
