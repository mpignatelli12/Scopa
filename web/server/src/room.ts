import { DurableObject } from 'cloudflare:workers';
import type { GameEvent, RoomSettings, ServerMessage } from '@scopa/engine';
import { parseClientMessage } from './messages.ts';
import { RoomCore, type RoomData } from './roomCore.ts';
import type { Env } from './env.ts';

const STORAGE_KEY = 'room';
/** Upper bound on sockets per room (players + spectators), to limit abuse. */
const MAX_CONNECTIONS = 16;

interface Attachment {
  token: string | null;
}

export interface RoomInfo {
  code: string;
  status: RoomData['status'];
  settings: RoomSettings;
  openSeats: number;
  players: { name: string; isBot: boolean }[];
}

/**
 * One Durable Object per room. It owns the room's state, accepts WebSockets
 * and relays messages into RoomCore.
 *
 * Uses the WebSocket Hibernation API: while nobody is sending messages the
 * object can be evicted from memory without dropping connections, which keeps
 * it well within the free plan. Anything that must survive eviction lives in
 * storage or in each socket's attachment.
 */
export class Room extends DurableObject<Env> {
  private core: RoomCore | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answer keep-alive pings without waking the object.
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  // MARK: - RPC (called by the Worker)

  /** Creates the room. Returns false if this code is already in use. */
  async init(code: string, hostToken: string, hostName: string, settings: RoomSettings): Promise<boolean> {
    if (await this.load()) return false;
    this.core = RoomCore.create(code, hostToken, hostName, settings, Date.now());
    await this.save();
    return true;
  }

  async info(): Promise<RoomInfo | null> {
    const core = await this.load();
    if (!core) return null;
    const { data } = core;
    return {
      code: data.code,
      status: data.status,
      settings: data.settings,
      openSeats: data.seats.filter((s) => s === null).length,
      players: data.seats.flatMap((s) => (s ? [{ name: s.name, isBot: s.isBot }] : [])),
    };
  }

  // MARK: - WebSockets

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected a WebSocket upgrade', { status: 426 });
    }
    if (!(await this.load())) return new Response('Room not found', { status: 404 });
    if (this.ctx.getWebSockets().length >= MAX_CONNECTIONS) return new Response('Room is full', { status: 429 });

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ token: null } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const core = await this.load();
    if (!core) {
      ws.close(4404, 'Room not found');
      return;
    }
    const msg = parseClientMessage(raw);
    if (!msg) return this.sendError(ws, 'bad-message');

    const now = Date.now();
    if (msg.type === 'hello') {
      ws.serializeAttachment({ token: msg.token } satisfies Attachment);
      core.join(msg.token, msg.name, now);
      await this.commit([]);
      return;
    }

    const token = (ws.deserializeAttachment() as Attachment | null)?.token;
    if (!token) return this.sendError(ws, 'not-joined');
    const result = core.handle(token, msg, now, this.connectedTokens());
    if (!result.ok) return this.sendError(ws, result.error, result.detail);
    await this.commit(result.events);
  }

  override async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      // Already closed.
    }
    if (await this.load()) await this.commit([], ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    if (await this.load()) await this.commit([], ws);
  }

  // MARK: - Alarms (computer players and cleanup)

  override async alarm(): Promise<void> {
    const core = await this.load();
    if (!core) return;
    const now = Date.now();
    if (core.isExpired(now)) {
      for (const ws of this.ctx.getWebSockets()) ws.close(4410, 'Room expired');
      await this.ctx.storage.deleteAll();
      this.core = null;
      return;
    }
    const result = core.tick(now);
    await this.commit(result?.ok ? result.events : []);
  }

  // MARK: - Helpers

  private async load(): Promise<RoomCore | null> {
    if (!this.core) {
      const data = await this.ctx.storage.get<RoomData>(STORAGE_KEY);
      if (data) this.core = new RoomCore(data);
    }
    return this.core;
  }

  private async save(): Promise<void> {
    if (!this.core) return;
    await this.ctx.storage.put(STORAGE_KEY, this.core.data);
    await this.ctx.storage.setAlarm(this.core.nextWakeAt());
  }

  /** Saves, then sends every connected participant their own view of the room. */
  private async commit(events: GameEvent[], closing?: WebSocket): Promise<void> {
    await this.save();
    const core = this.core;
    if (!core) return;
    const sockets = this.ctx.getWebSockets().filter((ws) => ws !== closing);
    const connected = this.connectedTokens(closing);
    for (const ws of sockets) {
      const token = (ws.deserializeAttachment() as Attachment | null)?.token;
      if (!token) continue;
      const message: ServerMessage = {
        type: 'state',
        room: core.roomView(token, connected),
        game: core.gameView(token),
        events,
        staged: core.data.staged,
      };
      try {
        ws.send(JSON.stringify(message));
      } catch {
        // The socket is closing; its close handler will run.
      }
    }
  }

  private connectedTokens(closing?: WebSocket): Set<string> {
    const tokens = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === closing) continue;
      const token = (ws.deserializeAttachment() as Attachment | null)?.token;
      if (token) tokens.add(token);
    }
    return tokens;
  }

  private sendError(ws: WebSocket, code: Extract<ServerMessage, { type: 'error' }>['code'], detail?: string): void {
    const message: ServerMessage = { type: 'error', code, ...(detail ? { detail } : {}) };
    ws.send(JSON.stringify(message));
  }
}
