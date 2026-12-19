// Outer navigation and fixed upstream control labels only.
// No auth tokens, native chat state, storage or model requests.
(() => {
  const entry = new URL(window.location.href);
  const isAuthPage = () => /^\/(?:login(?:\/2fa(?:\/setup)?)?|register|forgot-password|reset-password|verify)\/?$/.test(window.location.pathname);
  const embeddedAuth = window.parent !== window && isAuthPage();
  if (embeddedAuth) {
    document.documentElement.classList.add('algoverse-modal');
  }
  const preferenceSections = new Set(['profile', 'security', 'general']);
  const requestedSettings = entry.searchParams.get('av_settings');
  const embeddedSettings = parent !== window && entry.pathname === '/c/new' && preferenceSections.has(requestedSettings);
  if (embeddedSettings) document.documentElement.classList.add('algoverse-account-settings');

  function prepareSettings(dialog) {
    const title = document.getElementById(dialog.getAttribute('aria-labelledby') ?? '');
    if (!title?.parentElement) return;
    if (title.textContent !== '账号管理') title.textContent = '账号管理';
    const heading = title.parentElement;
    if (heading.querySelector('.algoverse-settings-close')) return;
    heading.classList.add('algoverse-settings-heading');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'algoverse-settings-close';
    close.setAttribute('aria-label', '关闭设置');
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '/algoverse-shell/icons.svg#close');
    icon.append(use);
    close.append(icon);
    close.addEventListener('click', () => close.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape', bubbles: true, cancelable: true,
    })));
    heading.append(close);
  }

  function watchSettings(dialog, onClose = () => {}) {
    const heading = new MutationObserver(() => prepareSettings(dialog));
    const closed = new MutationObserver(() => {
      if (dialog.isConnected) return;
      heading.disconnect();
      closed.disconnect();
      onClose();
    });
    prepareSettings(dialog);
    heading.observe(dialog, {childList:true, subtree:true, characterData:true, attributes:true, attributeFilter:['aria-labelledby']});
    closed.observe(document.body, {childList:true, subtree:true});
  }

  async function openSettings(section) {
    const tab = section === 'general' ? 'general' : 'account';
    let openedMenu = false, openedSettings = false, selected = false;
    let candidate = null;
    const deadline = performance.now() + 11000;
    while (performance.now() < deadline) {
      const trigger = document.querySelector('[data-testid="nav-user"]');
      const settings = document.querySelector('[data-testid="nav-settings"]');
      const control = document.querySelector('[role="tab"][id$="-trigger-' + tab + '"]');
      const panel = document.querySelector('[role="tabpanel"][id$="-content-' + tab + '"]');
      if (control && !selected) {
        selected = true;
        control.click();  // Select also opens the detail view on narrow screens.
      } else if (panel && !panel.hidden && control?.getAttribute('aria-selected') === 'true') {
        const dialog = panel.closest('[role="dialog"]');
        const title = document.getElementById(dialog?.getAttribute('aria-labelledby') ?? '');
        // The initial render can replace the native dialog while selecting its tab.
        if (dialog && title) {
          if (candidate === dialog) return dialog;
          candidate = dialog;
        }
      } else if (!openedSettings && settings) {
        openedSettings = true;
        settings.click();
      } else if (!openedSettings && !openedMenu && trigger) {
        openedMenu = true;
        trigger.click();
      }
      await new Promise(resolve => setTimeout(resolve, 130));
    }
    return null;
  }

  const topic = entry.searchParams.get('av_topic');
  const run = entry.searchParams.get('av_run');
  const snapshot = entry.searchParams.get('av_snapshot');
  const compare = entry.searchParams.get('av_compare');
  const source = entry.searchParams.get('av_source');
  const chapter = entry.searchParams.get('av_chapter');
  function mount() {
    const wrapper = document.getElementById('algoverse-navigation');
    const root = document.getElementById('root');
    if (!wrapper || !root) return;
    if (embeddedAuth) {
      const parentOrigin = wrapper.dataset.mainOrigin;
      let lastHeight = 0;
      // Only send layout information. The parent still confirms identity with its API.
      const measure = (force = false) => {
        const onAuthPage = isAuthPage();
        root.toggleAttribute('data-auth-transition', !onAuthPage);
        if (!onAuthPage) return;
        const height = Math.ceil(root.getBoundingClientRect().height);
        if (!height || (height === lastHeight && !force)) return;
        lastHeight = height;
        window.parent.postMessage({ type: 'algoverse-native-auth-size', height }, parentOrigin);
      };
      new ResizeObserver(() => measure()).observe(root);
      new MutationObserver(() => measure()).observe(root, { childList: true, subtree: true });
      window.addEventListener('message', event => {
        if (event.source === window.parent && event.origin === parentOrigin &&
            event.data?.type === 'algoverse-native-auth-measure') measure(true);
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !event.defaultPrevented && isAuthPage()) {
          window.parent.postMessage({ type: 'algoverse-native-auth-dismiss' }, parentOrigin);
        }
      });
      measure();
      return;
    }
    const accountFrame = wrapper.querySelector('iframe.av-account-frame');
    const mainOrigin = wrapper.dataset.mainOrigin;
    if (embeddedSettings) {
      void openSettings(requestedSettings).then(dialog => {
        if (!dialog) {
          parent.postMessage({ type:'av-account-failed' }, mainOrigin);
          return;
        }
        watchSettings(dialog, () => {
          parent.postMessage({type:'av-account-close'}, mainOrigin);
        });
        parent.postMessage({ type:'av-account-ready' }, mainOrigin);
      });
      return;
    }
    if (parent === window && entry.pathname === '/c/new' && preferenceSections.has(requestedSettings)) {
      const clean = new URL(window.location.href);
      clean.searchParams.delete('av_settings');
      history.replaceState(history.state, '', clean.pathname + clean.search + clean.hash);
      void openSettings(requestedSettings).then(dialog => {
        if (dialog) watchSettings(dialog);
      });
    }
    if (accountFrame) {
      let openingSettings = false;
      let lastSyncedKey = null;
      let syncInFlight = null;
      const fetchSessionUser = async () => {
        const resp = await fetch('/api/auth/arlo-session', { credentials: 'same-origin', cache: 'no-store' });
        if (!resp.ok) return undefined;
        const data = await resp.json();
        return data?.user ?? null;
      };
      const syncAccountState = async (force = false) => {
        if (syncInFlight) return syncInFlight;
        syncInFlight = (async () => {
          try {
            let u = await fetchSessionUser();
            if (u === undefined) return;
            // LibreChat rotates refreshToken on initial /api/auth/refresh; confirm once after
            // 650ms before downgrading to anonymous on authenticated pages.
            if (u === null && !isAuthPage()) {
              await new Promise(resolve => setTimeout(resolve, 650));
              const retry = await fetchSessionUser();
              if (retry !== undefined) u = retry;
            }
            const key = u ? `${u.id}:${u.name}:${u.email ?? ''}` : 'anon';
            if (!force && key === lastSyncedKey) return;
            lastSyncedKey = key;
            accountFrame.contentWindow?.postMessage({ type: 'av-account-sync', user: u }, mainOrigin);
          } catch {
            // Ignore transient network errors.
          } finally {
            syncInFlight = null;
          }
        })();
        return syncInFlight;
      };
      accountFrame.addEventListener('load', () => { void syncAccountState(true); });
      window.addEventListener('focus', () => { void syncAccountState(false); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) void syncAccountState(false); });
      let lastPath = window.location.pathname;
      const watchPath = () => {
        if (window.location.pathname !== lastPath) {
          lastPath = window.location.pathname;
          void syncAccountState(true);
        }
      };
      new MutationObserver(watchPath).observe(root, { childList: true, subtree: true });
      void syncAccountState(true);
      window.addEventListener('message', event => {
        if (event.origin !== mainOrigin || event.source !== accountFrame.contentWindow) return;
        if (event.data?.type === 'av-account-sync-request') { void syncAccountState(true); return; }
        if (event.data?.type === 'av-account-logout-request') {
          void fetch('/api/auth/arlo-logout', { method: 'POST', credentials: 'same-origin' })
            .catch(() => {})
            .finally(() => { window.location.assign(mainOrigin + '/ai-tutor'); });
          return;
        }
        if (event.data?.type === 'av-account-logout') window.location.assign(mainOrigin + '/ai-tutor');
        if (event.data?.type === 'av-account-layout') {
          accountFrame.dataset.expanded = String(event.data.expanded === true);
          accountFrame.dataset.settingsError = String(event.data.settingsError === true);
        }
        if (!openingSettings && event.data?.type === 'av-account-settings' &&
            preferenceSections.has(event.data.section) && Number.isSafeInteger(event.data.requestId)) {
          openingSettings = true;
          accountFrame.dataset.expanded = 'false';
          accountFrame.dataset.settingsError = 'false';
          void openSettings(event.data.section).then(dialog => {
            openingSettings = false;
            if (dialog) watchSettings(dialog);
            accountFrame.contentWindow?.postMessage({type:'av-account-settings-result', requestId:event.data.requestId, ok:!!dialog}, mainOrigin);
          });
        }
      });
      document.addEventListener('pointerdown', () => {
        if (accountFrame.dataset.expanded === 'true') accountFrame.contentWindow?.postMessage({type:'av-account-dismiss'},mainOrigin);
      });
    }
    const refreshSize=()=>document.documentElement.style.setProperty('--algoverse-navigation-height',`${wrapper.getBoundingClientRect().height}px`);
    new ResizeObserver(refreshSize).observe(wrapper);refreshSize();
    const query=new URLSearchParams();
    const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    if(topic&&/^[a-z0-9-]{1,100}$/.test(topic))query.set('topic',topic);
    if(run&&uuidPattern.test(run))query.set('runId',run);
    if(snapshot&&uuidPattern.test(snapshot))query.set('snapshotId',snapshot);
    if(compare&&uuidPattern.test(compare))query.set('compareWith',compare);
    if(source&&/^[a-z0-9_-]{1,80}$/i.test(source))query.set('source',source);
    if(chapter&&chapter.length<=180)query.set('chapter',chapter);
    if(query.size){
      const link=document.createElement('a');link.className='algoverse-context-link';
      link.textContent='学习资料';link.href=`${wrapper.dataset.mainOrigin}/api/ai/arlo/context?${query}`;
      link.title='下载后，用原生附件上传';
      wrapper.append(link);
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

// A few upstream shared controls have literal English aria labels instead of i18n keys.
// Keep original labels for other languages. Never replaces user or message text.
(() => {
  const fixed = new Map([
    ['Show secret','显示内容'],['Hide secret','隐藏内容'],
    ['Increase Value','增大数值'],['Decrease Value','减小数值'],
    ['Resize sidebar','调整侧边栏宽度'],['Conversations','对话列表'],
    ['Notifications (F8)','通知（F8）'],
    ['Login form','登录表单'],['Registration form','注册表单'],
    ['Submit registration','注册'],['Login','登录'],
    ['Password reset form','重置密码表单'],['Continue with password reset','继续重置密码'],
    ['Dismiss banner','关闭公告'],['Bookmark form','书签表单'],
    ['Close added conversation','移除附加对话'],['Spinner','正在加载'],
    ['Add Bookmark','添加书签'],['cancel','取消'],
    ['Artifacts panel','内容预览面板'],['Agent configuration form','智能体配置表单'],
    ['Settings','设置'],['Tabs','标签页'],['Select all','全选'],
    ['pagination','分页导航'],['Go to previous page','上一页'],['Go to next page','下一页'],
    ['OpenID Logo','OpenID 标识'],['SAML Logo','SAML 标识'],
    ['Agent avatar','智能体头像'],['avatar','头像'],
    ['View Preview image in full size','查看图片原图'],
    ['Search...','搜索…'],['Set example input. Example is ignored if empty.','填写示例输入。留空则忽略。'],
  ]);
  function mount() {
    // Native dialogs render through portals outside #root.
    const root=document.body;if(!root)return;
    const originals=new WeakMap(),tracked=new Set(),textOriginals=new WeakMap(),textTracked=new Set();
    const chinese=()=>/^zh(?:-Hans|-CN|-SG)?$/i.test(document.documentElement.lang);
    // Only fixed slots in native shared controls. Never scans chat/user text nodes.
    const slots=[
      ['button[aria-label="删除所选项目"] > span.ms-2',new Map([['Delete','删除']])],
      ['td[colspan].p-4.text-center',new Map([['No data available','暂无数据']])],
      ['nav[aria-label="分页导航"] span',new Map([['Previous','上一页'],['Next','下一页'],['Page link','页码链接'],['More pages','更多页']])],
      ['button.absolute > span.sr-only',new Map([['Close','关闭']])],
      ['button.relative.overflow-hidden.rounded-2xl[aria-label] div.text-text-secondary.truncate[title]',new Map([['Document','文档'],['Image','图片'],['Spreadsheet','电子表格'],['Presentation','演示文稿'],['Text','文本'],['Code','代码'],['Audio','音频'],['Video','视频'],['Archive','压缩包'],['File','文件']])],
    ];
    function labelText(el){
      if(!chinese()||!(el instanceof Element)||el.childElementCount)return;
      for(const [selector,values]of slots)if(el.matches(selector)){
        const original=el.textContent.trim();if(!values.has(original))continue;
        const originalTitle=el.getAttribute('title')===original?original:null;
        textOriginals.set(el,{original,translated:values.get(original),originalTitle});textTracked.add(el);el.textContent=values.get(original);
        if(originalTitle)el.setAttribute('title',values.get(original));
      }
    }
    function apply(el) {
      if(!(el instanceof Element))return;
      for(const attr of ['aria-label','title','alt','placeholder']){
        const current=el.getAttribute(attr);
        const translation=fixed.get(current)??(attr==='alt'&&current?.endsWith("'s avatar")?`${current.slice(0,-9)}的头像`:null);
        if(!translation)continue;
        if(!chinese())continue;
        const saved=originals.get(el)||{};saved[attr]=current;originals.set(el,saved);tracked.add(el);
        el.setAttribute(attr,translation);
      }
      labelText(el);
      if(el.matches('button[aria-label],nav[aria-label]'))el.querySelectorAll('span').forEach(labelText);
    }
    function scan(node){apply(node);node.querySelectorAll?.('[aria-label],[title],[alt],[placeholder],button > span,td[colspan],nav[aria-label] span').forEach(apply);}
    function languageChanged(){
      if(chinese()){scan(root);return;}
      for(const el of tracked){
        if(!el.isConnected){tracked.delete(el);continue;}
        for(const [attr,value]of Object.entries(originals.get(el)||{})){
          const translation=fixed.get(value)??(attr==='alt'&&value.endsWith("'s avatar")?`${value.slice(0,-9)}的头像`:null);
          if(el.getAttribute(attr)===translation)el.setAttribute(attr,value);
        }
      }
      for(const el of textTracked){if(!el.isConnected){textTracked.delete(el);continue;}const saved=textOriginals.get(el);if(el.textContent===saved.translated)el.textContent=saved.original;if(saved.originalTitle&&el.getAttribute('title')===saved.translated)el.setAttribute('title',saved.originalTitle);}
    }
    scan(root);
    new MutationObserver(records=>{
      for(const record of records){
        if(record.type==='attributes')apply(record.target);
        else {for(const node of record.addedNodes)if(node instanceof Element)scan(node);else if(node.nodeType===Node.TEXT_NODE)labelText(node.parentElement);}
      }
      for(const el of tracked)if(!el.isConnected)tracked.delete(el);
      for(const el of textTracked)if(!el.isConnected)textTracked.delete(el);
    }).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-label','title','alt','placeholder']});
    new MutationObserver(languageChanged).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
