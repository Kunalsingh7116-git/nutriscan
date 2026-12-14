// One-time cleanup for browsers that used the previous bearer-token session.
export function clearLegacySession() {
  try { localStorage.removeItem('ns_token'); } catch { /* Storage is disabled. */ }
}
