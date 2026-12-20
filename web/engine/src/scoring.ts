import { PRIMIERA_VALUES, SETTEBELLO_ID, SUITS, type Card } from './cards.ts';
import type { SideRoundResult, SideState } from './types.ts';

/**
 * Primiera total for a pile: the best-valued card of each suit, summed.
 * Returns null when a suit is missing, which disqualifies the side.
 */
export function primieraScore(cards: readonly Card[]): number | null {
  let total = 0;
  for (const suit of SUITS) {
    const best = cards
      .filter((c) => c.suit === suit)
      .reduce((max, c) => Math.max(max, PRIMIERA_VALUES[c.rank]), 0);
    if (best === 0) return null;
    total += best;
  }
  return total;
}

/**
 * Index of the unique highest value, or null when there is a tie for first
 * (ties score nothing in Scopa). Null values never win.
 */
export function uniqueLeader(values: readonly (number | null)[]): number | null {
  let bestIndex: number | null = null;
  let bestValue = -Infinity;
  let tied = false;
  values.forEach((value, index) => {
    if (value === null) return;
    if (value > bestValue) {
      bestValue = value;
      bestIndex = index;
      tied = false;
    } else if (value === bestValue) {
      tied = true;
    }
  });
  return tied ? null : bestIndex;
}

/**
 * Scores the current capture piles. Works mid-round too, so the UI can show
 * who is *currently* leading each category.
 *
 * `totalScore` is the side's existing score plus this round's points.
 */
export function scoreSides(sides: readonly SideState[]): SideRoundResult[] {
  const cardCounts = sides.map((s) => s.captured.length);
  const coinCounts = sides.map((s) => s.captured.filter((c) => c.suit === 'coins').length);
  const primiere = sides.map((s) => primieraScore(s.captured));

  const cardsLeader = uniqueLeader(cardCounts);
  const coinsLeader = uniqueLeader(coinCounts);
  const primieraLeader = uniqueLeader(primiere);

  return sides.map((side, index) => {
    const hasSettebello = side.captured.some((c) => c.id === SETTEBELLO_ID);
    const points = {
      cards: cardsLeader === index ? 1 : 0,
      coins: coinsLeader === index ? 1 : 0,
      settebello: hasSettebello ? 1 : 0,
      primiera: primieraLeader === index ? 1 : 0,
      scope: side.scope,
    };
    const roundPoints = points.cards + points.coins + points.settebello + points.primiera + points.scope;
    return {
      side: index,
      cardCount: cardCounts[index] ?? 0,
      coinCount: coinCounts[index] ?? 0,
      hasSettebello,
      primiera: primiere[index] ?? null,
      scope: side.scope,
      points,
      roundPoints,
      totalScore: side.score + roundPoints,
    };
  });
}
