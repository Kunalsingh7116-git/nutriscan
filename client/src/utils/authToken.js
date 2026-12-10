const tokenKey = 'ns_token';
let memoryToken;

export function readAuthToken() {
  if (memoryToken !== undefined) return memoryToken;
  try { return localStorage.getItem(tokenKey); } catch { return null; }
}

export function writeAuthToken(token) {
  try {
    if (token) localStorage.setItem(tokenKey, token);
    else localStorage.removeItem(tokenKey);
    memoryToken = undefined;
  } catch {
    // Keep the current tab usable when the browser blocks persistent storage.
    memoryToken = token;
  }
}
