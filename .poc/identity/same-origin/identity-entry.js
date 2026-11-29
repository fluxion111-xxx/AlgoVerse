// Entry navigation only, pinned to LibreChat v0.8.9's native redirect contract.
// No credentials, auth decisions, chat state or model calls are handled here.
(() => {
  const fallback = '/c/new';
  const raw = new URL(location.href).searchParams.get('return_to') ?? fallback;
  let destination = fallback;
  try {
    const target = new URL(raw, location.origin);
    if (!raw.startsWith('/') || raw.startsWith('//') || /[\\\u0000-\u001f]/.test(raw) ||
        target.origin !== location.origin || target.pathname !== fallback || target.hash) throw new Error('Invalid destination');
    for (const [key, value] of target.searchParams) {
      if (key === 'spec' && /^arlo-[a-z0-9-]{1,100}$/.test(value)) continue;
      if (key === 'av_topic' && /^[a-z0-9-]{1,100}$/.test(value)) continue;
      if (key === 'av_run' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)) continue;
      throw new Error('Invalid entry reference');
    }
    destination = target.pathname + target.search;
  } catch { /* An invalid convenience destination never changes the auth flow. */ }
  try { sessionStorage.setItem('post_login_redirect_to', destination); }
  catch { /* Native login still works when storage is unavailable; context may be lost. */ }
  // Always negotiate against the current Keycloak session. Native callback
  // replaces the old chat cookies; the native client consumes the destination.
  location.replace('/oauth/openid');
})();
