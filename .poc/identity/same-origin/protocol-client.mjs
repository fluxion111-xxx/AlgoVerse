// HTTPS protocol client only. It never controls or reads a browser.
import https from 'node:https';
import { readFile } from 'node:fs/promises';
export const app = 'https://portal-so.p2a.localhost:3444';
export const chat = 'https://chat-so.p2a.localhost:3444';
export const issuer = `${app}/sso/realms/algoverse-so`;
const ca = await readFile(new URL('../private/same-origin/ca.crt', import.meta.url));
export class Jar {
  cookies = new Map();
  clone() { const copy = new Jar(); copy.cookies = new Map(this.cookies); return copy; }
  header(url) {
    return [...this.cookies.values()].filter(c => c.host === url.hostname && url.pathname.startsWith(c.path))
      .map(c => `${c.name}=${c.value}`).join('; ');
  }
  receive(url, values = []) {
    for (const value of values) {
      const [pair, ...attrs] = value.split(';'), split = pair.indexOf('=');
      const name = pair.slice(0, split), content = pair.slice(split + 1);
      const path = attrs.find(a => /^\s*path=/i.test(a))?.trim().slice(5) ?? '/';
      const key = `${url.hostname}|${path}|${name}`;
      if (attrs.some(a => /^\s*max-age=0\s*$/i.test(a) || /^\s*expires=/i.test(a) && Date.parse(a.trim().slice(8)) <= Date.now())) this.cookies.delete(key);
      else this.cookies.set(key, {host:url.hostname,path,name,value:content,
        secure:attrs.some(a=>/^\s*secure\s*$/i.test(a)),httpOnly:attrs.some(a=>/^\s*httponly\s*$/i.test(a)),
        domainAttribute:attrs.some(a=>/^\s*domain=/i.test(a))});
    }
  }
}
export function createClient(trace, getStage) {
  async function request(jar, value, options = {}) {
    const url = new URL(value);
    if (![app,chat].includes(url.origin)) throw new Error('Unapproved test origin');
    if (/^\/api\/(agents\/chat|ask|messages\/.*regenerate|models|endpoints)/.test(url.pathname)) throw new Error('Inference/config endpoint refused by test client');
    let body=options.body;
    // Native file routes require a recognized browser UA. Identify the protocol
    // test explicitly while retaining the same Chrome-compatible shape as the
    // existing P2-A test client. No browser is launched and no limiter is changed.
    const headers={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36 AlgoVerse-SO-Isolation-Protocol/1.0',...options.headers};
    if(jar?.header(url))headers.Cookie=jar.header(url);
    if(body && !Buffer.isBuffer(body) && typeof body!=='string'){body=JSON.stringify(body);headers['Content-Type']='application/json';}
    if(body)headers['Content-Length']=Buffer.byteLength(body);
    const response=await new Promise((resolve,reject)=>{
      const req=https.request(url,{method:options.method??'GET',headers,ca,rejectUnauthorized:true,timeout:15000,
        lookup:(_host,opts,callback)=>callback(null,opts.all?[{address:'127.0.0.1',family:4}]:'127.0.0.1',4)},res=>{
        const chunks=[];let size=0;
        res.on('data',chunk=>{size+=chunk.length;if(size>8_000_000)req.destroy(new Error('Response too large'));else chunks.push(chunk);});
        res.on('error',reject);
        res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,text:Buffer.concat(chunks).toString('utf8'),url:url.href}));
      });
      req.on('error',()=>reject(new Error('HTTPS request failed; sensitive details suppressed')));
      req.on('timeout',()=>req.destroy(new Error('Request timeout')));req.end(body);
    });
    if(jar)jar.receive(url,response.headers['set-cookie']);
    let redirectError;
    if(response.headers.location){const e=new URL(response.headers.location,url).searchParams.get('error');if(e&&/^[a-zA-Z0-9_ -]{1,80}$/.test(e))redirectError=e;}
    trace.push({stage:getStage(),origin:url.origin,path:url.pathname,method:options.method??'GET',status:response.status,...(redirectError?{redirectError}:{})});
    return response;
  }
  async function navigate(jar,value,options){
    let res=await request(jar,value,options);
    for(let i=0;res.headers.location&&[301,302,303,307,308].includes(res.status);i++){
      if(i>=12)throw new Error('Redirect limit');res=await request(jar,new URL(res.headers.location,res.url));
    }
    return res;
  }
  return {request,navigate};
}
const decode=text=>text.replaceAll('&amp;','&').replaceAll('&quot;','"').replaceAll('&#39;',"'");
const field=(tag,name)=>decode(new RegExp(`\\b${name}=["']([^"']*)["']`,'i').exec(tag)?.[1]??'');
export function loginForm(html){
  const tag=/<form\b[^>]*\bid=["']kc-form-login["'][^>]*>/i.exec(html)?.[0];
  if(!tag)return null;
  const section=html.slice(html.indexOf(tag)).split('</form>')[0],hidden={};
  for(const input of section.matchAll(/<input\b[^>]*>/gi))if(field(input[0],'type')==='hidden'&&field(input[0],'name'))hidden[field(input[0],'name')]=field(input[0],'value');
  return {action:field(tag,'action'),hidden};
}
