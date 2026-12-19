import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMessage, PlayerView, RoomErrorCode, RoomView, ServerMessage, StagedPlay } from '@scopa/engine';
import { describePlay } from '../game/names.ts';
import { getRoomInfo } from './api.ts';
import { WS_URL } from './config.ts';
import { deviceToken } from './identity.ts';

export type ConnectionStatus = 'connecting' | 'open' | 'reconnecting' | 'gone';

export interface RoomConnection {
  status: ConnectionStatus;
  room: RoomView | null;
  game: PlayerView | null;
  staged: StagedPlay | null;
  message: string | null;
  scopa: { key: number; seat: number } | null;
  /** Latest error from the server; `key` changes so repeated errors still show. */
  error: { code: RoomErrorCode; detail?: string; key: number } | null;
  send: (msg: Exclude<ClientMessage, { type: 'hello' }>) => void;
}

const PING_MS = 25_000;
const MAX_RETRY_MS = 10_000;

/**
 * Keeps a WebSocket open to a room: says hello with our device token,
 * reconnects with backoff when the connection drops (and immediately when
 * the page becomes visible again — iOS suspends background tabs), and turns
 * server messages into React state.
 */
export function useRoomConnection(code: string, name: string): RoomConnection {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [room, setRoom] = useState<RoomView | null>(null);
  const [game, setGame] = useState<PlayerView | null>(null);
  const [staged, setStaged] = useState<StagedPlay | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [scopa, setScopa] = useState<RoomConnection['scopa']>(null);
  const [error, setError] = useState<RoomConnection['error']>(null);
  const socketRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const token = deviceToken();
    let stopped = false;
    let attempts = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const handle = (msg: ServerMessage) => {
      if (msg.type === 'error') {
        setError({ code: msg.code, detail: msg.detail, key: Date.now() });
        return;
      }
      setRoom(msg.room);
      setGame(msg.game);
      setStaged(msg.staged);
      if (msg.game === null) setMessage(null);
      for (const event of msg.events) {
        if (event.type !== 'played' || !msg.game) continue;
        setMessage(describePlay(msg.game, event, msg.game.viewerSeat ?? -1));
        if (event.scopa) setScopa({ key: Date.now(), seat: event.seat });
      }
    };

    const connect = () => {
      if (stopped) return;
      clearTimeout(retryTimer);
      let opened = false;
      const ws = new WebSocket(`${WS_URL}/api/rooms/${code}/ws`);
      socketRef.current = ws;

      ws.onopen = () => {
        opened = true;
        attempts = 0;
        setStatus('open');
        ws.send(JSON.stringify({ type: 'hello', token, name } satisfies ClientMessage));
      };
      ws.onmessage = (event) => {
        if (event.data === 'pong' || typeof event.data !== 'string') return;
        try {
          handle(JSON.parse(event.data) as ServerMessage);
        } catch {
          // Ignore malformed messages.
        }
      };
      ws.onclose = (event) => {
        if (stopped || socketRef.current !== ws) return;
        // 4404/4410: the room doesn't exist (any more).
        if (event.code === 4404 || event.code === 4410) {
          setStatus('gone');
          return;
        }
        setStatus('reconnecting');
        attempts += 1;
        // If we keep failing to even connect, check whether the room still exists.
        if (!opened && attempts >= 3) {
          getRoomInfo(code)
            .then((info) => !info && !stopped && setStatus('gone'))
            .catch(() => {});
        }
        retryTimer = setTimeout(connect, Math.min(MAX_RETRY_MS, 500 * 2 ** attempts));
      };
    };

    // Reconnect right away when the user comes back to the tab or the network returns.
    const wake = () => {
      const ws = socketRef.current;
      if (document.visibilityState !== 'visible' || stopped) return;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) connect();
    };
    const ping = setInterval(() => {
      if (socketRef.current?.readyState === WebSocket.OPEN) socketRef.current.send('ping');
    }, PING_MS);

    connect();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);

    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      clearInterval(ping);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      socketRef.current?.close(1000, 'Leaving');
      socketRef.current = null;
    };
  }, [code, name]);

  const send = useCallback<RoomConnection['send']>((msg) => {
    const ws = socketRef.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    else setError({ code: 'not-joined', detail: 'offline', key: Date.now() });
  }, []);

  return { status, room, game, staged, message, scopa, error, send };
}
