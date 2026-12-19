/**
 * Where the multiplayer server lives.
 *
 * - Production: set `VITE_SERVER_URL` at build time (e.g. https://scopa-server.<you>.workers.dev).
 * - Development: defaults to port 8787 on the same host that served the page,
 *   so phones on your Wi-Fi reach the dev server on your Mac too.
 */
const configured = import.meta.env.VITE_SERVER_URL?.replace(/\/$/, '');

export const SERVER_URL = configured || `${location.protocol}//${location.hostname}:8787`;
export const WS_URL = SERVER_URL.replace(/^http/, 'ws');
