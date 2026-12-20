import { newGame, parseCardId, type Card, type GameState } from '../src/index.ts';

/** Parses a compact list like "coins-7 cups-3" into cards. */
export function cards(spec: string): Card[] {
  return spec
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => {
      const card = parseCardId(id);
      if (!card) throw new Error(`Bad card id in test: ${id}`);
      return card;
    });
}

export function ids(list: readonly Card[]): string[] {
  return list.map((c) => c.id).sort();
}

/**
 * Builds a game with a hand-crafted layout. Seat 0 is to move unless
 * `currentPlayer` says otherwise.
 */
export function customGame(layout: {
  players?: number;
  table: string;
  hands: string[];
  deck?: string;
  currentPlayer?: number;
}): GameState {
  const count = layout.players ?? layout.hands.length;
  const state = newGame({
    seed: 1,
    players: Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `Player ${i}` })),
  });
  state.table = cards(layout.table);
  state.players.forEach((p, i) => {
    p.hand = cards(layout.hands[i] ?? '');
  });
  state.deck = cards(layout.deck ?? '');
  state.currentPlayer = layout.currentPlayer ?? 0;
  return state;
}

/** Every card currently anywhere in the game. */
export function allCards(state: GameState): Card[] {
  return [
    ...state.deck,
    ...state.table,
    ...state.players.flatMap((p) => p.hand),
    ...state.sides.flatMap((s) => s.captured),
  ];
}
