// Presentation and completion messaging only. Never inspect credentials or submit forms.
(() => {
  if (window.parent === window) return;
  try { if (window.parent.location.origin !== location.origin) return; } catch { return; }
  document.documentElement.dataset.algoverseEmbedded = 'true';
  const sendSize = () => window.parent.postMessage({ type: 'algoverse-auth-size', height: Math.ceil(document.querySelector('.card-pf')?.getBoundingClientRect().height ?? document.body.scrollHeight) }, location.origin);
  const ready = () => {
    for (const link of document.querySelectorAll('.av-auth-close, .av-auth-footer a')) {
      link.addEventListener('click', event => {
        event.preventDefault(); window.parent.postMessage({ type: 'algoverse-auth-dismiss' }, location.origin);
      });
    }
    new ResizeObserver(sendSize).observe(document.querySelector('.card-pf') ?? document.body);
    sendSize();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true }); else ready();
})();
