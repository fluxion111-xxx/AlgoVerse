// Reuse the existing public Header's SSR output. Never sends a user cookie.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const project = new URL('../../', import.meta.url);
const output = new URL('./shell/', import.meta.url);
const origin = new URL(process.env.ALGOVERSE_NAV_ORIGIN ?? 'http://localhost:3000');
if (origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/' ||
  (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && ['localhost','127.0.0.1'].includes(origin.hostname)))) throw new Error('Invalid site navigation origin');
const response = await fetch(new URL('/knowledge', origin), { redirect:'error', signal:AbortSignal.timeout(15000) });
if (!response.ok) throw new Error('Site Header unavailable; keep the previous navigation bundle.');
const source = await response.text();
const original = source.match(/<header\b[^>]*id="top"[\s\S]*?<\/header>/)?.[0];
if (!original?.includes('data-site-navigation="2"') || original.includes('<script') || original.includes('$')) {
  throw new Error('Unexpected public site Header');
}
await mkdir(output, {recursive:true});
let html = original.replace(/ aria-current="(?:page|location)"/g, '');
html = html.replace(/href="([^"]*)"/g, (_match, href) => {
  if (href.includes('/assets/icons.svg#')) return 'href="/algoverse-shell/icons.svg#' + href.split('#')[1] + '"';
  if (href === '/ai-tutor') return 'href="/c/new?spec=arlo-deepseek-flash" aria-current="page"';
  return 'href="' + new URL(href, origin).href + '"';
});
const account = `<iframe class="av-account-frame" src="${origin.origin}/navigation/account" title="统一账号" referrerpolicy="origin"></iframe>`;
if (!html.includes('<span class="account-entry">')) throw new Error('Public account entry is missing');
html = html.replace(/<span class="account-entry">[\s\S]*?<\/span>/, account);
const shell = `<div id="algoverse-navigation" data-main-origin="${origin.origin}">${html}</div>`;
if (shell.includes("'")) throw new Error('Unexpected quote in generated Header');
const theme = await readFile(new URL('src/app/theme.css', project), 'utf8');
const css = `@scope (#algoverse-navigation) {
${theme.replace(':root {', ':scope {')}
}
`;
const icons = await readFile(new URL('prototype-v2/dist/assets/icons.svg', project), 'utf8');
const filter = `# Generated from the public main-site Header.
sub_filter '<head>' '<head><link rel="stylesheet" href="/algoverse-shell/header.css"><link rel="stylesheet" href="/algoverse-shell/layout.css"><script src="/algoverse-shell/navigation.js"></script>';
sub_filter '<div id="root">' '${shell}<div id="root">';
`;
const files = {
  'header.css': css, 'navigation.html': shell, 'icons.svg': icons, 'filter.conf': filter,
  'return-filter.conf': `# Native identity forms stay untouched.
sub_filter_once on;
sub_filter '<head>' '<head><link rel="stylesheet" href="/algoverse-shell/return.css">';
sub_filter '</body>' '<nav class="algoverse-auth-return" aria-label="返回主站"><a href="${origin.origin}/">返回主站</a></nav></body>';
`,
  'provenance.json': JSON.stringify({source:'src/components/Header.tsx',navigation:'src/lib/navigation.ts',siteOrigin:origin.origin,
    headerSha256:createHash('sha256').update(original).digest('hex'),cssSource:'src/app/theme.css'},null,2),
};
for (const [name, content] of Object.entries(files)) {
  const path = new URL(name, output);
  if (await readFile(path,'utf8').catch(() => null) !== content) await writeFile(path,content);
}
export const publicNavigation = shell;
