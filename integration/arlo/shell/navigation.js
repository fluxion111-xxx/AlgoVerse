// Navigation only: no auth tokens, native chat state, storage or model requests.
(() => {
  const entry = new URL(window.location.href);
  const topic = entry.searchParams.get('av_topic');
  const run = entry.searchParams.get('av_run');
  function mount() {
    const wrapper = document.getElementById('algoverse-navigation');
    const root = document.getElementById('root');
    if (!wrapper || !root) return;
    const button = wrapper.querySelector('.editorial-nav-toggle');
    const menu = wrapper.querySelector('#editorial-mobile-navigation');
    function close(restoreFocus=false) {
      if (!button || !menu) return;
      menu.hidden=true; button.setAttribute('aria-expanded','false');
      button.childNodes[0].textContent='菜单';
      if (restoreFocus) button.focus();
    }
    button?.addEventListener('click',()=>{
      const expanded=button.getAttribute('aria-expanded')!=='true';
      button.setAttribute('aria-expanded',String(expanded));menu.hidden=!expanded;
      button.childNodes[0].textContent=expanded?'关闭':'菜单';
    });
    wrapper.addEventListener('keydown',event=>{if(event.key==='Escape'){close(true);}});
    document.addEventListener('click',event=>{if(!wrapper.contains(event.target))close();});
    const refreshSize=()=>document.documentElement.style.setProperty('--algoverse-navigation-height',`${wrapper.getBoundingClientRect().height}px`);
    new ResizeObserver(refreshSize).observe(wrapper);refreshSize();
    const query=new URLSearchParams();
    if(topic&&/^[a-z0-9-]{1,100}$/.test(topic))query.set('topic',topic);
    if(run&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(run))query.set('runId',run);
    if(query.size){
      const link=document.createElement('a');link.className='algoverse-context-link';
      link.textContent='学习资料';link.href=`${wrapper.dataset.mainOrigin}/api/ai/arlo/context?${query}`;
      link.title='下载后，用原生附件上传';
      wrapper.querySelector('.editorial-header-actions')?.prepend(link);
    }
    // Read only the upstream viewport style; preserve its independently measured banner.
    let layout=null,layoutObserver=null;
    const findLayout=()=>{
      if(layout?.isConnected)return;
      layoutObserver?.disconnect();
      layout=root.querySelector('div.flex[style^="height: calc(100dvh -"]');
      if(!layout)return;
      const sync=()=>{
        const match=layout.style.height.match(/^calc\(100dvh - ([\d.]+)px\)$/);
        if(match)document.documentElement.style.setProperty('--algoverse-native-banner-height',`${match[1]}px`);
      };
      sync();layoutObserver=new MutationObserver(sync);layoutObserver.observe(layout,{attributes:true,attributeFilter:['style']});
    };
    findLayout();new MutationObserver(findLayout).observe(root,{childList:true,subtree:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
