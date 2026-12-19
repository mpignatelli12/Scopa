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
}

export function OpponentPanel({ view, seat, mySeat, showPile }: Props) {
  const player = view.players[seat];
  if (!player) return null;
  const active = view.phase === 'playing' && view.currentPlayer === seat;
  const partner = isTeamGame(view) && player.side === view.players[mySeat]?.side;

  return (
    <div className={`opponent ${active ? 'is-active' : ''} ${partner ? 'is-partner' : ''}`}>
      <div className="opponent__info">
        <span className="avatar" aria-hidden="true">{player.name.slice(0, 1).toUpperCase()}</span>
        <span className="opponent__text">
          <span className="opponent__name">{player.name}</span>
          <span className="opponent__role">{partner ? 'Partner' : active ? 'Thinking…' : view.dealer === seat ? 'Dealer' : ' '}</span>
        </span>
      </div>
      <div className="opponent__hand" aria-label={`${player.handCount} cards in hand`}>
        {Array.from({ length: player.handCount }, (_, i) => (
          <CardBack key={i} size="xs" />
        ))}
      </div>
      {showPile && <CapturePile side={view.sides[player.side]} label={player.name} />}
    </div>
  );
}
