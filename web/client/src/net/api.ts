import type { RoomInfo, RoomSettings } from '@scopa/engine';
import { SERVER_URL } from './config.ts';

export class ApiError extends Error {}

const UNREACHABLE = "Can't reach the game server. Check your connection and try again.";

export async function createRoom(token: string, name: string, settings: Partial<RoomSettings>): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${SERVER_URL}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, name, settings }),
    });
  } catch {
    throw new ApiError(UNREACHABLE);
  }
  if (!res.ok) throw new ApiError('Could not create a room. Please try again.');
  const { code } = (await res.json()) as { code: string };
  return code;
}

/** Room summary, or null if no room has that code. */
export async function getRoomInfo(code: string): Promise<RoomInfo | null> {
  let res: Response;
  try {
    res = await fetch(`${SERVER_URL}/api/rooms/${encodeURIComponent(code)}`);
  } catch {
    throw new ApiError(UNREACHABLE);
  }
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new ApiError('Something went wrong looking up that room.');
  return (await res.json()) as RoomInfo;
}
