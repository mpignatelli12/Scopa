import { isValidToken, normalizeRoomCode, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@scopa/engine';
import type { Env } from './env.ts';
import { sanitizeName, validateSettings } from './roomCore.ts';

export { Room } from './room.ts';

/**
 * HTTP routes:
 *   GET  /api/health                → "ok"
 *   POST /api/rooms                 → create a room, returns { code }
 *   GET  /api/rooms/:code           → room info for the join screen
 *   GET  /api/rooms/:code/ws        → WebSocket for playing
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });

    try {
      if (url.pathname === '/api/health') return text('ok');

      if (url.pathname === '/api/rooms' && request.method === 'POST') {
        return await createRoom(request, env);
      }

      const match = /^\/api\/rooms\/([^/]+)(\/ws)?$/.exec(url.pathname);
      if (match) {
        const code = normalizeRoomCode(decodeURIComponent(match[1] ?? ''));
        if (!code) return json({ error: 'invalid-code' }, 400);
        const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
        if (match[2]) return await stub.fetch(request);
        const info = await stub.info();
        return info ? json(info) : json({ error: 'not-found' }, 404);
      }

      return json({ error: 'not-found' }, 404);
    } catch (error) {
      console.error(error);
      return json({ error: 'server-error' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

async function createRoom(request: Request, env: Env): Promise<Response> {
  let body: { token?: unknown; name?: unknown; settings?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad-request' }, 400);
  }
  if (!isValidToken(body.token)) return json({ error: 'invalid-token' }, 400);
  const settings = validateSettings(typeof body.settings === 'object' && body.settings ? body.settings : {});
  if (!settings) return json({ error: 'invalid-settings' }, 400);

  // Pick random codes until one is free (collisions are rare with ~900k codes).
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = randomCode();
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    if (await stub.init(code, body.token, sanitizeName(body.name), settings)) {
      return json({ code }, 201);
    }
  }
  return json({ error: 'no-free-code' }, 503);
}

function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH));
  return [...bytes].map((b) => ROOM_CODE_ALPHABET[b % ROOM_CODE_ALPHABET.length]).join('');
}

// No cookies or credentials are used, so allowing any origin is safe and lets
// the web app, local dev servers and the Swift app all talk to the API.
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

function text(body: string): Response {
  return new Response(body, { headers: { 'Content-Type': 'text/plain', ...CORS_HEADERS } });
}
