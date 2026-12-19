import {
  applyMove,
  chooseAiMove,
  DEFAULT_ROOM_SETTINGS,
  newGame,
  randomSeed,
  viewFor,
  type ClientMessage,
  type GameEvent,
  type GameState,
  type PlayerView,
  type RoomErrorCode,
  type RoomSettings,
  type RoomStatus,
  type RoomView,
  type StagedPlay,
} from '@scopa/engine';

/** How long a computer player "thinks", then how long its card is shown before landing. */
export const BOT_THINK_MS = 700;
export const BOT_STAGE_MS = 1000;
/** Rooms with no activity for this long are deleted. */
export const ROOM_TTL_MS = 12 * 60 * 60 * 1000;

const BOT_NAMES = ['Giulia', 'Marco', 'Sofia', 'Luca'];

export interface SeatRecord {
  /** Secret token of the human who owns this seat. Kept on bots that replaced a human so they can reclaim it. */
  token: string | null;
  name: string;
  isBot: boolean;
}

/** Everything persisted for a room. Plain data so it can be stored as-is. */
export interface RoomData {
  version: 1;
  code: string;
  hostToken: string;
  createdAt: number;
  lastActivity: number;
  status: RoomStatus;
  settings: RoomSettings;
  seats: (SeatRecord | null)[];
  /** Display names of people who connected but have no seat (spectators). */
  names: Record<string, string>;
  game: GameState | null;
  staged: StagedPlay | null;
  /** When the next computer-player step is due, if any. */
  botDueAt: number | null;
}

export type Result = { ok: true; events: GameEvent[] } | { ok: false; error: RoomErrorCode; detail?: string };

const ok = (events: GameEvent[] = []): Result => ({ ok: true, events });
const fail = (error: RoomErrorCode, detail?: string): Result => ({ ok: false, error, detail });

export function sanitizeName(name: unknown): string {
  if (typeof name !== 'string') return 'Player';
  // Strip control characters, collapse whitespace, cap the length.
  const clean = name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return clean || 'Player';
}

export function validateSettings(input: Partial<RoomSettings>, base: RoomSettings = DEFAULT_ROOM_SETTINGS): RoomSettings | null {
  const settings = { ...base, ...input };
  if (![2, 3, 4].includes(settings.playerCount)) return null;
  if (![11, 16, 21].includes(settings.targetScore)) return null;
  if (!['easy', 'normal'].includes(settings.botDifficulty)) return null;
  return { playerCount: settings.playerCount, targetScore: settings.targetScore, botDifficulty: settings.botDifficulty };
}

/**
 * The rules of a multiplayer room: seating, host controls, starting games,
 * relaying moves to the engine and driving computer players.
 *
 * It knows nothing about WebSockets or Cloudflare — the Durable Object wraps it.
 * Time is always passed in, which keeps it deterministic and easy to test.
 */
export class RoomCore {
  constructor(public data: RoomData) {}

  static create(code: string, hostToken: string, hostName: string, settings: RoomSettings, now: number): RoomCore {
    return new RoomCore({
      version: 1,
      code,
      hostToken,
      createdAt: now,
      lastActivity: now,
      status: 'lobby',
      settings,
      seats: Array.from({ length: settings.playerCount }, () => null),
      names: { [hostToken]: sanitizeName(hostName) },
      game: null,
      staged: null,
      botDueAt: null,
    });
  }

  // MARK: - Queries

  seatOf(token: string): number | null {
    const index = this.data.seats.findIndex((s) => s?.token === token && !s.isBot);
    return index === -1 ? null : index;
  }

  isHost(token: string): boolean {
    return token === this.data.hostToken;
  }

  /** The room as seen by one participant. Tokens never leave the server. */
  roomView(token: string, connected: ReadonlySet<string>): RoomView {
    const yourSeat = this.seatOf(token);
    const seatedTokens = new Set(this.data.seats.flatMap((s) => (s?.token && !s.isBot ? [s.token] : [])));
    return {
      code: this.data.code,
      status: this.data.status,
      settings: this.data.settings,
      seats: this.data.seats.map((s, seat) =>
        s
          ? {
              seat,
              name: s.name,
              isBot: s.isBot,
              connected: s.isBot || (s.token !== null && connected.has(s.token)),
              isHost: !s.isBot && s.token === this.data.hostToken,
              isYou: seat === yourSeat,
            }
          : null,
      ),
      yourSeat,
      youAreHost: this.isHost(token),
      spectators: [...connected].filter((t) => !seatedTokens.has(t)).length,
    };
  }

  gameView(token: string): PlayerView | null {
    return this.data.game ? viewFor(this.data.game, this.seatOf(token)) : null;
  }

  /** Next time the room needs to wake up on its own (a bot move, or expiry). */
  nextWakeAt(): number {
    const expiry = this.data.lastActivity + ROOM_TTL_MS;
    return this.data.botDueAt !== null ? Math.min(this.data.botDueAt, expiry) : expiry;
  }

  isExpired(now: number): boolean {
    return now >= this.data.lastActivity + ROOM_TTL_MS;
  }

  // MARK: - Joining

  /**
   * Handles `hello`: reconnects a known player to their seat, seats a newcomer
   * in the lobby if there's room, or otherwise lets them watch.
   */
  join(token: string, name: string, now: number): Result {
    const cleanName = sanitizeName(name);
    this.data.names[token] = cleanName;
    this.touch(now);

    const ownSeat = this.data.seats.findIndex((s) => s?.token === token);
    if (ownSeat !== -1) {
      const seat = this.data.seats[ownSeat]!;
      // Reclaim a seat that a bot was keeping warm.
      if (seat.isBot) {
        seat.isBot = false;
        if (this.data.staged?.seat === ownSeat) {
          this.data.staged = null;
          this.data.botDueAt = null;
        }
      }
      seat.name = cleanName;
      this.renamePlayer(ownSeat, cleanName);
      return ok();
    }

    if (this.data.status === 'lobby') {
      const free = this.data.seats.findIndex((s) => s === null);
      if (free !== -1) this.data.seats[free] = { token, name: cleanName, isBot: false };
    }
    return ok();
  }

  // MARK: - Messages

  handle(
    token: string,
    msg: Exclude<ClientMessage, { type: 'hello' }>,
    now: number,
    connected: ReadonlySet<string> = new Set(),
  ): Result {
    this.touch(now);
    switch (msg.type) {
      case 'setSettings':
        return this.setSettings(token, msg.settings);
      case 'takeSeat':
        return this.takeSeat(token, msg.seat);
      case 'addBot':
        return this.addBot(token, msg.seat);
      case 'clearSeat':
        return this.clearSeat(token, msg.seat);
      case 'start':
        return this.start(token, now);
      case 'play':
        return this.play(token, msg.cardId, msg.captureIds, now);
      case 'nextRound':
        return this.nextRound(token, now);
      case 'rematch':
        return this.rematch(token);
      case 'replaceWithBot':
        return this.replaceWithBot(token, msg.seat, now, connected);
      case 'leave':
        return this.leave(token);
    }
  }

  private setSettings(token: string, patch: Partial<RoomSettings>): Result {
    if (!this.isHost(token)) return fail('not-host');
    if (this.data.status !== 'lobby') return fail('not-in-lobby');
    const settings = validateSettings(patch, this.data.settings);
    if (!settings) return fail('invalid-settings');

    if (settings.playerCount !== this.data.seats.length) {
      // Keep humans (in seat order), drop bots, and resize.
      const humans = this.data.seats.filter((s): s is SeatRecord => s !== null && !s.isBot);
      if (humans.length > settings.playerCount) return fail('too-many-players');
      this.data.seats = Array.from({ length: settings.playerCount }, (_, i) => humans[i] ?? null);
    }
    this.data.settings = settings;
    return ok();
  }

  private takeSeat(token: string, seat: number): Result {
    if (this.data.status !== 'lobby') return fail('not-in-lobby');
    if (!this.validSeat(seat)) return fail('invalid-seat');
    if (this.data.seats[seat] !== null) return fail('seat-taken');
    const current = this.seatOf(token);
    const name = current !== null ? this.data.seats[current]!.name : (this.data.names[token] ?? 'Player');
    if (current !== null) this.data.seats[current] = null;
    this.data.seats[seat] = { token, name, isBot: false };
    return ok();
  }

  private addBot(token: string, seat: number): Result {
    if (!this.isHost(token)) return fail('not-host');
    if (this.data.status !== 'lobby') return fail('not-in-lobby');
    if (!this.validSeat(seat)) return fail('invalid-seat');
    if (this.data.seats[seat] !== null) return fail('seat-taken');
    this.data.seats[seat] = { token: null, name: this.freeBotName(), isBot: true };
    return ok();
  }

  private clearSeat(token: string, seat: number): Result {
    if (this.data.status !== 'lobby') return fail('not-in-lobby');
    if (!this.validSeat(seat)) return fail('invalid-seat');
    const record = this.data.seats[seat];
    if (!record) return fail('seat-empty');
    // Anyone can leave their own seat; only the host can remove others or bots.
    if (record.token !== token && !this.isHost(token)) return fail('not-host');
    this.data.seats[seat] = null;
    return ok();
  }

  private start(token: string, now: number): Result {
    if (!this.isHost(token)) return fail('not-host');
    if (this.data.status !== 'lobby') return fail('not-in-lobby');
    if (this.data.seats.some((s) => s === null)) return fail('seats-not-filled');

    this.data.game = newGame({
      // Public IDs are seat-based so tokens are never exposed in game views.
      players: this.data.seats.map((s, i) => ({ id: `seat-${i}`, name: s!.name })),
      seed: randomSeed(),
      config: { targetScore: this.data.settings.targetScore },
    });
    this.data.status = 'playing';
    this.data.staged = null;
    this.data.botDueAt = null;
    this.scheduleBots(now);
    return ok([{ type: 'roundStarted', round: 1, dealer: this.data.game.dealer }]);
  }

  private play(token: string, cardId: string, captureIds: string[], now: number): Result {
    const game = this.data.game;
    if (this.data.status !== 'playing' || !game) return fail('not-playing');
    const seat = this.seatOf(token);
    if (seat === null) return fail('not-seated');
    const result = applyMove(game, { type: 'play', seat, cardId, captureIds });
    if (!result.ok) return fail('move-rejected', result.error);
    this.data.game = result.state;
    this.scheduleBots(now);
    return ok(result.events);
  }

  private nextRound(token: string, now: number): Result {
    const game = this.data.game;
    if (this.data.status !== 'playing' || !game) return fail('not-playing');
    if (this.seatOf(token) === null) return fail('not-seated');
    const result = applyMove(game, { type: 'nextRound' });
    if (!result.ok) return fail('move-rejected', result.error);
    this.data.game = result.state;
    this.scheduleBots(now);
    return ok(result.events);
  }

  /** After a game ends, the host takes everyone back to the lobby with the same seats. */
  private rematch(token: string): Result {
    if (!this.isHost(token)) return fail('not-host');
    if (this.data.game?.phase !== 'gameOver') return fail('game-not-over');
    this.data.status = 'lobby';
    this.data.game = null;
    this.data.staged = null;
    this.data.botDueAt = null;
    return ok();
  }

  /** Lets the host keep a game going when someone drops out. They can reclaim the seat by reconnecting. */
  private replaceWithBot(token: string, seat: number, now: number, connected: ReadonlySet<string>): Result {
    if (!this.isHost(token)) return fail('not-host');
    if (this.data.status !== 'playing') return fail('not-playing');
    if (!this.validSeat(seat)) return fail('invalid-seat');
    const record = this.data.seats[seat];
    if (!record || record.isBot) return fail('seat-empty');
    if (record.token && connected.has(record.token)) return fail('player-connected');
    record.isBot = true;
    this.scheduleBots(now);
    return ok();
  }

  private leave(token: string): Result {
    const seat = this.seatOf(token);
    if (this.data.status === 'lobby' && seat !== null) {
      this.data.seats[seat] = null;
    }
    // Hand host duties to another seated human so the room isn't stuck.
    if (this.isHost(token)) {
      const next = this.data.seats.find((s) => s && !s.isBot && s.token && s.token !== token);
      if (next?.token) this.data.hostToken = next.token;
    }
    return ok();
  }

  // MARK: - Computer players

  /**
   * Advances computer players when their step is due. Each call does one step:
   * either picks a card to show (staged), or plays the staged card.
   * Returns null if nothing happened.
   */
  tick(now: number): Result | null {
    const game = this.data.game;
    if (this.data.botDueAt === null || now < this.data.botDueAt || !game) return null;
    this.data.botDueAt = null;

    if (this.data.staged) {
      const { seat, card, captureIds } = this.data.staged;
      this.data.staged = null;
      const result = applyMove(game, { type: 'play', seat, cardId: card.id, captureIds });
      if (!result.ok) {
        this.scheduleBots(now);
        return ok();
      }
      this.data.game = result.state;
      this.scheduleBots(now);
      return ok(result.events);
    }

    const seat = game.currentPlayer;
    if (game.phase !== 'playing' || !this.data.seats[seat]?.isBot) return null;
    const move = chooseAiMove(game, seat, this.data.settings.botDifficulty);
    const card = game.players[seat]?.hand.find((c) => c.id === move?.cardId);
    if (!move || !card) return null;
    this.data.staged = { seat, card, captureIds: move.captureIds ?? [] };
    this.data.botDueAt = now + BOT_STAGE_MS;
    return ok();
  }

  private scheduleBots(now: number): void {
    const game = this.data.game;
    if (!game || game.phase !== 'playing' || this.data.staged || this.data.botDueAt !== null) return;
    if (this.data.seats[game.currentPlayer]?.isBot) {
      this.data.botDueAt = now + BOT_THINK_MS;
    }
  }

  // MARK: - Helpers

  private touch(now: number): void {
    this.data.lastActivity = now;
  }

  private validSeat(seat: number): boolean {
    return Number.isInteger(seat) && seat >= 0 && seat < this.data.seats.length;
  }

  private freeBotName(): string {
    const used = new Set(this.data.seats.map((s) => s?.name));
    return BOT_NAMES.find((n) => !used.has(n)) ?? 'Bot';
  }

  private renamePlayer(seat: number, name: string): void {
    const player = this.data.game?.players[seat];
    if (player) player.name = name;
  }
}
