const TOKEN_KEY = 'scopa.deviceToken.v1';

/**
 * A secret random ID for this device, created once and kept in localStorage.
 * The server uses it to recognise you when you reconnect; other players never see it.
 */
export function deviceToken(): string {
  let token = safeGet(TOKEN_KEY);
  if (!token || !/^[A-Za-z0-9_-]{16,64}$/.test(token)) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    token = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      // Private mode: the token lasts for this page only, which still works.
    }
  }
  return token;
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
