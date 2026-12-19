import { makeCard, SETTEBELLO_ID, type Card } from './cards.ts';
import { isLastPlay, legalMoves } from './game.ts';
import type { Rng } from './random.ts';
import type { GameState, PlayMove } from './types.ts';
import type { PlayerView } from './view.ts';

export type Difficulty = 'easy' | 'normal';

/**
 * Picks a move for the computer player at `seat`.
 * - easy: any legal move at random.
 * - normal: greedy heuristic — grab valuable cards and scope, avoid leaving
 *   an easy scopa for the next player, and hold onto 7s and coins.
 */
export function chooseAiMove(state: GameState, seat: number, difficulty: Difficulty, rng: Rng = Math.random): PlayMove | null {
  const moves = legalMoves(state, seat);
  if (moves.length === 0) return null;
  if (difficulty === 'easy') {
    return moves[Math.floor(rng() * moves.length)] ?? null;
  }

  let best: PlayMove | null = null;
  let bestScore = -Infinity;
  for (const move of moves) {
    // Tiny random jitter so the computer isn't perfectly predictable between equal options.
    const score = evaluateMove(state, move) + rng() * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return best;
}

/**
 * Suggests the best move for the viewer using only information they can see.
 * Powers the "Hint" button and works with redacted multiplayer views.
 */
export function suggestMove(view: PlayerView): PlayMove | null {
  if (view.viewerSeat === null) return null;
  // Hidden cards are replaced by placeholders: the heuristic only uses their counts.
  const placeholders = (count: number) => Array.from({ length: count }, () => makeCard('clubs', 10));
  const state: GameState = {
    version: 1,
    seed: 0,
    config: view.config,
    players: view.players.map((p) => ({
      id: p.id,
      name: p.name,
      seat: p.seat,
      side: p.side,
      hand: p.hand ?? placeholders(p.handCount),
    })),
    sides: view.sides,
    deck: placeholders(view.deckCount),
    table: view.table,
    dealer: view.dealer,
    currentPlayer: view.currentPlayer,
    lastCapturerSide: view.lastCapturerSide,
    round: view.round,
    phase: view.phase,
    lastPlay: view.lastPlay,
    history: view.history,
    winnerSide: view.winnerSide,
  };
  return chooseAiMove(state, view.viewerSeat, 'normal', () => 0);
}

/** Heuristic value of a move from the mover's perspective (higher is better). */
export function evaluateMove(state: GameState, move: PlayMove): number {
  const player = state.players[move.seat];
  const card = player?.hand.find((c) => c.id === move.cardId);
  if (!card) return -Infinity;

  const captureIds = new Set(move.captureIds ?? []);
  const captured = state.table.filter((c) => captureIds.has(c.id));
  const remainingTable = captured.length > 0 ? state.table.filter((c) => !captureIds.has(c.id)) : [...state.table, card];

  let score = 0;
  if (captured.length > 0) {
    const pile = [card, ...captured];
    score += 10; // capturing is almost always better than dropping
    score += pile.length; // the "most cards" category
    score += pile.reduce((n, c) => n + cardWorth(c), 0);
    if (remainingTable.length === 0 && !isLastPlay(state)) score += 30; // scopa!
  } else {
    // Dropping gives the card away; prefer throwing low-worth cards.
    score -= cardWorth(card) * 1.5;
  }

  // Danger: a small table total means the next player might clear it for a scopa.
  const tableSum = remainingTable.reduce((n, c) => n + c.rank, 0);
  const someoneStillHasCards = state.deck.length > 0 || state.players.some((p) => p.seat !== move.seat && p.hand.length > 0);
  if (remainingTable.length > 0 && tableSum <= 10 && someoneStillHasCards) {
    score -= 8;
  }
  return score;
}

/** How much a card helps with scoring categories beyond raw card count. */
function cardWorth(card: Card): number {
  let worth = 0;
  if (card.id === SETTEBELLO_ID) worth += 12;
  if (card.suit === 'coins') worth += 1.5;
  if (card.rank === 7) worth += 4; // primiera
  else if (card.rank === 6) worth += 2;
  else if (card.rank === 1) worth += 1;
  return worth;
}
