/**
 * Multiplayer wire protocol, shared by the server, the web client and (later)
 * the SwiftUI app. Every message is a JSON object with a `type` field.
 *
 * Flow:
 *   1. `POST /api/rooms` with `{ token, name, settings }` → `{ code }`
 *   2. Open a WebSocket to `/api/rooms/{code}/ws`
 *   3. Send `hello` with your token. The server replies with `state`
 *      and sends a fresh `state` to everyone after every change.
 *
 * Your `token` is a secret random string you generate once and keep. It is
 * how the server recognises you when you reconnect; other players never see it.
 * The plain text `"ping"` is answered with `"pong"` for keep-alives.
 */
import type { Card } from './cards.ts';
import type { Difficulty } from './ai.ts';
import type { GameEvent } from './types.ts';
import type { PlayerView } from './view.ts';

export interface RoomSettings {
  playerCount: 2 | 3 | 4;
  targetScore: number;
  botDifficulty: Difficulty;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = { playerCount: 2, targetScore: 11, botDifficulty: 'normal' };

export type RoomStatus = 'lobby' | 'playing';

export interface SeatView {
  seat: number;
  name: string;
  isBot: boolean;
  /** Has an open connection right now (bots are always "connected"). */
  connected: boolean;
  isHost: boolean;
  isYou: boolean;
}

export interface RoomView {
  code: string;
  status: RoomStatus;
  settings: RoomSettings;
  /** One entry per seat; null means the seat is open. */
  seats: (SeatView | null)[];
  yourSeat: number | null;
  youAreHost: boolean;
  spectators: number;
}

/** Public summary returned by `GET /api/rooms/{code}` (for the join screen). */
export interface RoomInfo {
  code: string;
  status: RoomStatus;
  settings: RoomSettings;
  openSeats: number;
  players: { name: string; isBot: boolean }[];
}

/** A card a computer player is about to play, shown briefly before it lands. */
export interface StagedPlay {
  seat: number;
  card: Card;
  captureIds: string[];
}

// MARK: - Client → server

export type ClientMessage =
  | { type: 'hello'; token: string; name: string }
  | { type: 'setSettings'; settings: Partial<RoomSettings> }
  | { type: 'takeSeat'; seat: number }
  | { type: 'addBot'; seat: number }
  | { type: 'clearSeat'; seat: number }
  | { type: 'start' }
  | { type: 'play'; cardId: string; captureIds: string[] }
  | { type: 'nextRound' }
  | { type: 'rematch' }
  | { type: 'replaceWithBot'; seat: number }
  | { type: 'leave' };

// MARK: - Server → client

export type RoomErrorCode =
  | 'bad-message'
  | 'not-joined'
  | 'not-host'
  | 'not-in-lobby'
  | 'not-playing'
  | 'not-seated'
  | 'seat-taken'
  | 'seat-empty'
  | 'invalid-seat'
  | 'invalid-settings'
  | 'too-many-players'
  | 'seats-not-filled'
  | 'player-connected'
  | 'game-not-over'
  | 'move-rejected';

export type ServerMessage =
  | {
      type: 'state';
      room: RoomView;
      /** Null while in the lobby. Redacted for the receiving player. */
      game: PlayerView | null;
      /** What just happened (for animations); empty on (re)connect. */
      events: GameEvent[];
      staged: StagedPlay | null;
    }
  | { type: 'error'; code: RoomErrorCode; detail?: string };

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 4;

export function normalizeRoomCode(input: string): string | null {
  const code = input.trim().toUpperCase();
  if (code.length !== ROOM_CODE_LENGTH) return null;
  return [...code].every((ch) => ROOM_CODE_ALPHABET.includes(ch)) ? code : null;
}

export function isValidToken(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(token);
}
