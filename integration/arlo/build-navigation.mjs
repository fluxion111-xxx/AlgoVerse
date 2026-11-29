// Reuse the existing public Header's SSR output. Never sends a user cookie.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const project = new URL('../../', import.meta.url);
const output = new URL('./shell/', import.meta.url);
const origin = new URL(process.env.ALGOVERSE_NAV_ORIGIN ?? 'http://localhost:3000');
if (origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/' ||
  (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && ['localhost','127.0.0.1'].includes(origin.hostname)))) throw new Error('Invalid site navigation origin');
const response = await fetch(origin, { redirect:'error', signal:AbortSignal.timeout(15000) });
if (!response.ok) throw new Error('Site Header unavailable; keep the previous navigation bundle.');
const source = await response.text();
const original = source.match(/<header\b[^>]*id="top"[\s\S]*?<\/header>/)?.[0];
if (!original || original.includes('<script') || original.includes('$') || !original.includes('editorial-mobile-navigation')) throw new Error('Unexpected Header markup');
await mkdir(output, {recursive:true});
const iconNames = ['triangle','arrow-up-right','menu'];
const icons = await Promise.all(iconNames.map(async name => {
  const cached = new URL(`icon-${name}.svg`,output);
  try { return await readFile(cached,'utf8'); } catch {}
  const r = await fetch(`https://api.iconify.design/lucide/${name}.svg`, {signal:AbortSignal.timeout(15000)});
  const svg = (await r.text()).trim();
  if (!r.ok || !svg.startsWith('<svg') || /<script|foreignObject|\son\w+=/i.test(svg)) throw new Error(`Invalid Iconify asset ${name}`);
  await writeFile(cached,svg);
  return svg;
}));
let html = original.replace(/<output class="sr-only"><\/output>/g,'').replace(/ aria-current="(?:page|location)"/g,'');
html = html.replace(/href="([^"]*)"/g, (_match, href) => {
  const target = href === '/ai-tutor' ? '/c/new?spec=arlo-deepseek-flash' : new URL(href.startsWith('#') ? '/experiments/create' : href,origin).href;
  return `href="${target}"${href === '/ai-tutor' ? ' aria-current="page"' : ''}`;
});
html = html.replace(/(<a class="editorial-nav-cta"[^>]*>)[\s\S]*?(<\/a>)/, `$1返回主站 ${icons[1]}$2`);
html = html.replace(/(<a class="editorial-nav-cta"[^>]*href=")[^"]*/, `$1${origin.origin}/`);
html = html.replace('<span></span>',icons[0]).replace(/(菜单<!-- --> )<span><\/span>/,`$1${icons[2]}`);
const shell = `<div id="algoverse-navigation" class="editorial-home" data-main-origin="${origin.origin}">${html}</div>`;
if (shell.includes("'")) throw new Error('Unexpected quote in generated Header');
const css = (await readFile(new URL('src/app/home-editorial.css',project),'utf8')).replaceAll('/phase-one/home-sc.woff','/algoverse-shell/home-sc.woff');
await Promise.all([
  writeFile(new URL('header.css',output),css),
  writeFile(new URL('navigation.html',output),shell),
  copyFile(new URL('public/phase-one/home-sc.woff',project),new URL('home-sc.woff',output)),
  writeFile(new URL('filter.conf',output),`# Generated from the existing Header; no user data.\nsub_filter '<head>' '<head><link rel="stylesheet" href="/algoverse-shell/header.css"><link rel="stylesheet" href="/algoverse-shell/layout.css"><script src="/algoverse-shell/navigation.js"></script>';\nsub_filter '<div id="root">' '${shell}<div id="root">';\n`),
  writeFile(new URL('return-filter.conf',output),`# Native identity forms stay untouched.\nsub_filter_once on;\nsub_filter '<head>' '<head><link rel="stylesheet" href="/algoverse-shell/return.css">';\nsub_filter '</body>' '<nav class="algoverse-auth-return" aria-label="返回主站"><a href="${origin.origin}/">返回主站</a></nav></body>';\n`),
  writeFile(new URL('provenance.json',output),JSON.stringify({generatedAt:new Date().toISOString(),source:'src/components/Header.tsx via anonymous homepage SSR',navigation:'src/lib/navigation.ts',siteOrigin:origin.origin,headerSha256:createHash('sha256').update(original).digest('hex'),cssSource:'src/app/home-editorial.css',icons:iconNames.map(n=>`https://api.iconify.design/lucide/${n}.svg`)},null,2)),
]);
console.log(JSON.stringify({generated:true,siteOrigin:origin.origin,sourceHeaderUnmodified:true}));
