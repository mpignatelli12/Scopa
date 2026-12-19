/**
 * Where the multiplayer server lives.
 *
 * - Production: the same Worker serves the app and the API, so it's this site's own origin.
 *   (Set `VITE_SERVER_URL` at build time to point somewhere else.)
 * - Development: port 8787 on the same host that served the page, so phones on
 *   your Wi-Fi reach the dev server on your Mac too.
 */
const configured = import.meta.env.VITE_SERVER_URL?.replace(/\/$/, '');

export const SERVER_URL =
  configured || (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:8787` : location.origin);
export const WS_URL = SERVER_URL.replace(/^http/, 'ws');
