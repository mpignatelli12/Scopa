import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { RoomErrorCode } from '@scopa/engine';
import type { GameController } from '../game/controller.ts';
import { useRoomConnection } from '../net/useRoomConnection.ts';
import { GameScreen } from './GameScreen.tsx';
import { LobbyScreen } from './LobbyScreen.tsx';

const ERROR_TEXT: Partial<Record<RoomErrorCode, string>> = {
  'not-host': 'Only the host can do that.',
  'seat-taken': 'That seat was just taken.',
  'seats-not-filled': 'Fill every seat before starting.',
  'too-many-players': 'There are more people seated than that allows.',
  'player-connected': "That player is still connected.",
  'move-rejected': "That move isn't allowed right now.",
  'not-joined': "You're offline — reconnecting…",
};

/** An online room: shows the lobby or the game depending on the room's status. */
export function RoomScreen({ code, name, onExit }: { code: string; name: string; onExit: () => void }) {
  const conn = useRoomConnection(code, name);
  const { room, game, send } = conn;

  if (conn.status === 'gone') {
    return (
      <main className="screen screen--center">
        <p className="big-emoji" aria-hidden="true">🚪</p>
        <h1>Room {code} isn't available</h1>
        <p className="panel-text">It may have expired after a long break, or the code is wrong.</p>
        <button type="button" className="button button--primary" onClick={onExit}>
          Back to home
        </button>
      </main>
    );
  }

  if (!room) {
    return (
      <main className="screen screen--center">
        <p className="waiting">
          <span className="dots" aria-hidden="true" />
          {conn.status === 'reconnecting' ? `Trying to reach room ${code}` : `Joining room ${code}`}
        </p>
        <button type="button" className="button button--ghost" onClick={onExit}>
          Cancel
        </button>
      </main>
    );
  }

  const leaveLobby = () => {
    send({ type: 'leave' });
    onExit();
  };

  let content;
  if (room.status === 'lobby' || !game) {
    content = <LobbyScreen room={room} send={send} onLeave={leaveLobby} />;
  } else {
    const controller: GameController = {
      view: game,
      // Spectators have no seat; -1 never matches a real seat.
      mySeat: game.viewerSeat ?? -1,
      staged: conn.staged,
      message: conn.message,
      scopa: conn.scopa,
      play: (cardId, captureIds) => send({ type: 'play', cardId, captureIds }),
      nextRound: () => send({ type: 'nextRound' }),
      multiplayer: {
        roomCode: room.code,
        reconnecting: conn.status !== 'open',
        seatConnected: room.seats.map((s) => s?.connected ?? false),
        seatIsBot: room.seats.map((s) => s?.isBot ?? false),
        isHost: room.youAreHost,
        replaceWithBot: (seat) => send({ type: 'replaceWithBot', seat }),
      },
    };
    content = (
      <GameScreen
        controller={controller}
        onHome={() => {
          if (window.confirm('Leave this game? You can come back with the same link and take your seat again.')) onExit();
        }}
        onPlayAgain={() => send({ type: 'rematch' })}
      />
    );
  }

  return (
    <>
      {content}
      <Toast error={conn.error} />
    </>
  );
}

function Toast({ error }: { error: { code: RoomErrorCode; key: number } | null }) {
  const [visible, setVisible] = useState<{ text: string; key: number } | null>(null);

  useEffect(() => {
    if (!error) return;
    setVisible({ text: ERROR_TEXT[error.code] ?? 'Something went wrong.', key: error.key });
    const timer = setTimeout(() => setVisible(null), 3000);
    return () => clearTimeout(timer);
  }, [error]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={visible.key}
          className="toast"
          role="status"
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
        >
          {visible.text}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
