import { SUIT_NAMES, type Card, type PlayEvent, type PlayerView } from '@scopa/engine';

export function seatName(view: PlayerView, seat: number, mySeat: number): string {
  if (seat === mySeat) return 'You';
  return view.players[seat]?.name ?? `Player ${seat + 1}`;
}

export function isTeamGame(view: PlayerView): boolean {
  return view.players.length === 4;
}

export function sideName(view: PlayerView, side: number, mySeat: number): string {
  const mySide = view.players[mySeat]?.side;
  if (isTeamGame(view)) {
    // Spectators have no team of their own.
    if (mySide === undefined) return `Team ${side + 1}`;
    return side === mySide ? 'Your team' : 'Opponents';
  }
  return seatName(view, side, mySeat);
}

/** Short label like "7 Coppe". */
export function shortCard(card: Card): string {
  return `${card.rank} ${SUIT_NAMES[card.suit]}`;
}

export function describePlay(view: PlayerView, event: PlayEvent, mySeat: number): string {
  const who = seatName(view, event.seat, mySeat);
  if (event.captured.length === 0) {
    return `${who} played ${shortCard(event.card)} onto the table.`;
  }
  const taken = event.captured.map((c) => c.rank).join(' + ');
  return `${who} played ${shortCard(event.card)} and took ${taken}${event.scopa ? ' — Scopa!' : '.'}`;
}
