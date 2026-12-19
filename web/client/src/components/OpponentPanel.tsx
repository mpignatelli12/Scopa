import type { PlayerView } from '@scopa/engine';
import { CardBack } from './Card.tsx';
import { CapturePile } from './CapturePile.tsx';
import { isTeamGame } from '../game/names.ts';

interface Props {
  view: PlayerView;
  seat: number;
  mySeat: number;
  /** Show the side's capture pile here (only once per side). */
  showPile: boolean;
  /** Online: this seat is played by the computer. */
  isBot?: boolean;
  /** Online: this player has lost their connection. */
  offline?: boolean;
  /** Online, host only: let the computer take over an offline player's seat. */
  onReplaceWithBot?: () => void;
}

export function OpponentPanel({ view, seat, mySeat, showPile, isBot, offline, onReplaceWithBot }: Props) {
  const player = view.players[seat];
  if (!player) return null;
  const active = view.phase === 'playing' && view.currentPlayer === seat;
  const partner = isTeamGame(view) && player.side === view.players[mySeat]?.side;

  let role = view.dealer === seat ? 'Dealer' : ' ';
  if (partner) role = 'Partner';
  if (active) role = offline ? 'Waiting…' : 'Thinking…';
  if (offline) role = active ? 'Offline · waiting' : 'Offline';

  return (
    <div className={`opponent ${active ? 'is-active' : ''} ${partner ? 'is-partner' : ''} ${offline ? 'is-offline' : ''}`}>
      <div className="opponent__info">
        <span className="avatar" aria-hidden="true">
          {isBot ? '🤖' : player.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="opponent__text">
          <span className="opponent__name">{player.name}</span>
          <span className="opponent__role">{role}</span>
        </span>
      </div>
      <div className="opponent__hand" aria-label={`${player.handCount} cards in hand`}>
        {Array.from({ length: player.handCount }, (_, i) => (
          <CardBack key={i} size="xs" />
        ))}
      </div>
      {showPile && <CapturePile side={view.sides[player.side]} label={player.name} />}
      {onReplaceWithBot && (
        <button type="button" className="chip-button opponent__replace" onClick={onReplaceWithBot}>
          🤖 Let the computer play
        </button>
      )}
    </div>
  );
}
