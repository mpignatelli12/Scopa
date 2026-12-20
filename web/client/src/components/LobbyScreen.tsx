import { useState } from 'react';
import type { ClientMessage, RoomView, SeatView } from '@scopa/engine';
import { Segmented } from './Segmented.tsx';

interface Props {
  room: RoomView;
  send: (msg: Exclude<ClientMessage, { type: 'hello' }>) => void;
  onLeave: () => void;
}

export function inviteUrl(code: string): string {
  return `${location.origin}/r/${code}`;
}

/** Waiting room: share the code, pick seats/teams, and (host) start the game. */
export function LobbyScreen({ room, send, onLeave }: Props) {
  const [copied, setCopied] = useState<string | null>(null);
  const isTeams = room.settings.playerCount === 4;
  const openSeats = room.seats.filter((s) => s === null).length;
  const host = room.seats.find((s) => s?.isHost);
  const link = inviteUrl(room.code);

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      window.prompt('Copy this:', text);
    }
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Play Scopa with me', text: `Join my Scopa game! Room code ${room.code}`, url: link });
        return;
      } catch {
        // Cancelled or unsupported: fall back to copying.
      }
    }
    await copy(link, 'link');
  };

  const seatCard = (seat: number) => {
    const s = room.seats[seat] ?? null;
    return (
      <SeatCard
        key={seat}
        seat={seat}
        record={s}
        room={room}
        onSit={() => send({ type: 'takeSeat', seat })}
        onAddBot={() => send({ type: 'addBot', seat })}
        onClear={() => send({ type: 'clearSeat', seat })}
      />
    );
  };

  return (
    <main className="screen">
      <header className="screen__header">
        <button type="button" className="icon-button" onClick={onLeave} aria-label="Leave room">
          ←
        </button>
        <h1>Room</h1>
      </header>

      <section className="home__panel room-code">
        <p className="panel-text">Share this code with your friends</p>
        <button type="button" className="room-code__code" onClick={() => copy(room.code, 'code')} aria-label={`Room code ${room.code}, tap to copy`}>
          {room.code.split('').map((ch, i) => (
            <span key={i}>{ch}</span>
          ))}
        </button>
        <div className="button-row">
          <button type="button" className="button" onClick={() => copy(room.code, 'code')}>
            {copied === 'code' ? '✓ Copied' : 'Copy code'}
          </button>
          <button type="button" className="button button--primary" onClick={share}>
            {copied === 'link' ? '✓ Link copied' : 'Share link'}
          </button>
        </div>
      </section>

      <section className="home__panel">
        <h2 className="panel-title">Players</h2>
        {isTeams ? (
          <div className="teams">
            {[0, 1].map((team) => (
              <div key={team} className={`team team--${team}`}>
                <h3>Team {team + 1}</h3>
                {[team, team + 2].map(seatCard)}
              </div>
            ))}
          </div>
        ) : (
          <div className="seats">{room.seats.map((_, seat) => seatCard(seat))}</div>
        )}
        {isTeams && <p className="panel-text">Partners sit opposite each other and share points. Tap an open seat to switch teams.</p>}
        {room.yourSeat === null && <p className="panel-text panel-text--accent">You're watching. Take an open seat to play.</p>}
        {room.spectators > 0 && (
          <p className="panel-text">
            {room.spectators} {room.spectators === 1 ? 'person is' : 'people are'} watching
          </p>
        )}
      </section>

      <section className="home__panel">
        <h2 className="panel-title">Settings</h2>
        {!room.youAreHost && <p className="panel-text">Only the host can change these.</p>}
        <Segmented
          label="Players"
          value={room.settings.playerCount}
          disabled={!room.youAreHost}
          onChange={(playerCount) => send({ type: 'setSettings', settings: { playerCount } })}
          options={[
            { value: 2, label: '1 vs 1' },
            { value: 3, label: '3 players' },
            { value: 4, label: '2 vs 2', detail: 'teams' },
          ]}
        />
        <Segmented
          label="Play to"
          value={room.settings.targetScore}
          disabled={!room.youAreHost}
          onChange={(targetScore) => send({ type: 'setSettings', settings: { targetScore } })}
          options={[
            { value: 11, label: '11', detail: 'classic' },
            { value: 16, label: '16' },
            { value: 21, label: '21', detail: 'long' },
          ]}
        />
        <Segmented
          label="Computer players"
          value={room.settings.botDifficulty}
          disabled={!room.youAreHost}
          onChange={(botDifficulty) => send({ type: 'setSettings', settings: { botDifficulty } })}
          options={[
            { value: 'easy', label: 'Relaxed' },
            { value: 'normal', label: 'Clever' },
          ]}
        />
      </section>

      <div className="lobby-footer">
        {room.youAreHost ? (
          <>
            <button
              type="button"
              className="button button--primary button--block button--large"
              disabled={openSeats > 0}
              onClick={() => send({ type: 'start' })}
            >
              Start game
            </button>
            {openSeats > 0 && (
              <p className="panel-text">
                Waiting for {openSeats} more {openSeats === 1 ? 'player' : 'players'} — share the link, or add computer players.
              </p>
            )}
          </>
        ) : (
          <p className="waiting">
            <span className="dots" aria-hidden="true" />
            Waiting for {host?.name ?? 'the host'} to start the game
          </p>
        )}
        <button type="button" className="button button--ghost button--block" onClick={onLeave}>
          Leave room
        </button>
      </div>
    </main>
  );
}

function SeatCard({
  seat,
  record,
  room,
  onSit,
  onAddBot,
  onClear,
}: {
  seat: number;
  record: SeatView | null;
  room: RoomView;
  onSit: () => void;
  onAddBot: () => void;
  onClear: () => void;
}) {
  if (!record) {
    return (
      <div className="seat seat--open">
        <span className="seat__avatar seat__avatar--open" aria-hidden="true">
          +
        </span>
        <span className="seat__name">Open seat</span>
        <span className="seat__actions">
          <button type="button" className="chip-button" onClick={onSit}>
            {room.yourSeat === null ? 'Sit here' : 'Move here'}
          </button>
          {room.youAreHost && (
            <button type="button" className="chip-button" onClick={onAddBot}>
              + Computer
            </button>
          )}
        </span>
      </div>
    );
  }

  const canRemove = record.isYou || (room.youAreHost && !record.isHost);
  return (
    <div className={`seat ${record.isYou ? 'is-you' : ''} ${record.connected ? '' : 'is-offline'}`}>
      <span className={`seat__avatar ${record.isBot ? 'seat__avatar--bot' : ''}`} aria-hidden="true">
        {record.isBot ? '🤖' : record.name.slice(0, 1).toUpperCase()}
      </span>
      <span className="seat__name">
        {record.name}
        <span className="seat__tags">
          {record.isYou && <span className="tag tag--you">You</span>}
          {record.isHost && <span className="tag">Host</span>}
          {record.isBot && <span className="tag">Computer</span>}
          {!record.connected && <span className="tag tag--offline">Offline</span>}
        </span>
      </span>
      {canRemove && !(record.isYou && record.isHost) && (
        <button
          type="button"
          className="icon-button icon-button--small"
          onClick={onClear}
          aria-label={record.isYou ? 'Leave this seat' : `Remove ${record.name}`}
          title={record.isYou ? 'Leave seat' : 'Remove'}
        >
          ✕
        </button>
      )}
      <span className="visually-hidden">Seat {seat + 1}</span>
    </div>
  );
}
