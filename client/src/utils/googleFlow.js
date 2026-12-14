const webKey = 'ns_google_claim';
const appKey = 'ns_google_return';

export function googleHost() {
  // The shipped Java WebView intercepts external HTTPS navigations (ACTION_VIEW),
  // including builds advertising the older Credential Manager bridge.
  if (/NutriScanAndroid|NutriScanNativeGoogle/.test(navigator.userAgent)) return 'android';
  if (window.Capacitor?.isNativePlatform?.()) return 'capacitor';
  if (window.cordova) return 'cordova';
  if (/; wv\)|\bFBAN\b|\bFBAV\b|Instagram|(?:iPhone|iPad|iPod).*AppleWebKit(?!.*Safari)/i.test(navigator.userAgent)
    && !navigator.standalone) return 'embedded';
  return 'web';
}

export function pendingAppState() {
  try {
    const saved = JSON.parse(localStorage.getItem(appKey));
    if (saved?.until > Date.now() && typeof saved.state === 'string') return saved.state;
  } catch { /* Storage may be disabled. */ }
  return null;
}

export function readClaim() {
  try { return sessionStorage.getItem(webKey); } catch { return null; }
}

export function forgetFlow(external) {
  try {
    if (external) localStorage.removeItem(appKey);
    else sessionStorage.removeItem(webKey);
  } catch { /* Already unavailable. */ }
}

export async function openGoogle(host, { url, state, claim }) {
  const target = new URL(url);
  if (target.origin !== 'https://accounts.google.com' || target.pathname !== '/o/oauth2/v2/auth') {
    throw new Error('Invalid OAuth destination');
  }
  if (host === 'web') {
    if (!claim) throw new Error('Missing claim');
    sessionStorage.setItem(webKey, claim);
    window.location.assign(url);
    return;
  }
  if (!state || target.searchParams.get('state') !== state) throw new Error('Missing OAuth state');
  // This marker alone cannot claim a session. The server also checks an HttpOnly cookie.
  localStorage.setItem(appKey, JSON.stringify({ state, until: Date.now() + 600000 }));
  if (host === 'android') window.location.assign(url);
  else if (host === 'capacitor') await window.Capacitor.Plugins.Browser.open({ url });
  else if (host === 'cordova') window.cordova.InAppBrowser.open(url, '_system');
  else throw new Error('Unsupported browser');
}
