// Sandboxed upstream applications receive per-frame storage, never the host session.
for (const name of ['localStorage','sessionStorage']) {
  const data = Object.create(null);
  const storage = new Proxy(data, { get(target,key) {
    if (key === 'getItem') return k => target[k] ?? null;
    if (key === 'setItem') return (k,v) => {target[k]=String(v)};
    if (key === 'removeItem') return k => {delete target[k]};
    if (key === 'clear') return () => Object.keys(target).forEach(k=>delete target[k]);
    if (key === 'key') return i => Object.keys(target)[i] ?? null;
    if (key === 'length') return Object.keys(target).length;
    return target[key];
  }});
  Object.defineProperty(window,name,{value:storage});
}
Object.defineProperty(document,'cookie',{get:()=>'',set:()=>{}});
document.addEventListener('click',event=>{
  const anchor=event.target.closest?.('a[href]');
  if(anchor?.hasAttribute('download') && anchor.protocol==='blob:')return;
  if(anchor && new URL(anchor.href,location.href).origin!==location.origin)event.preventDefault();
},true);
