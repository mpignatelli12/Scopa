import { isValidToken, type ClientMessage, type RoomSettings } from '@scopa/engine';

export const MAX_MESSAGE_BYTES = 4096;

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const isSeat = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 4;
const isId = (v: unknown): v is string => typeof v === 'string' && v.length <= 16;

/**
 * Parses and validates a raw WebSocket message. Returns null for anything
 * malformed — never trust what arrives over the network.
 */
export function parseClientMessage(raw: string | ArrayBuffer): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_BYTES) return null;
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(msg) || typeof msg.type !== 'string') return null;

  switch (msg.type) {
    case 'hello':
      return isValidToken(msg.token) && typeof msg.name === 'string'
        ? { type: 'hello', token: msg.token, name: msg.name }
        : null;
    case 'setSettings': {
      if (!isObject(msg.settings)) return null;
      const s = msg.settings;
      const settings: Partial<RoomSettings> = {};
      if ('playerCount' in s) settings.playerCount = s.playerCount as RoomSettings['playerCount'];
      if ('targetScore' in s) settings.targetScore = s.targetScore as number;
      if ('botDifficulty' in s) settings.botDifficulty = s.botDifficulty as RoomSettings['botDifficulty'];
      // Values are range-checked by validateSettings in the room.
      return { type: 'setSettings', settings };
    }
    case 'takeSeat':
    case 'addBot':
    case 'clearSeat':
    case 'replaceWithBot':
      return isSeat(msg.seat) ? { type: msg.type, seat: msg.seat } : null;
    case 'play':
      return isId(msg.cardId) && Array.isArray(msg.captureIds) && msg.captureIds.length <= 10 && msg.captureIds.every(isId)
        ? { type: 'play', cardId: msg.cardId, captureIds: msg.captureIds }
        : null;
    case 'start':
    case 'nextRound':
    case 'rematch':
    case 'leave':
      return { type: msg.type };
    default:
      return null;
  }
}
