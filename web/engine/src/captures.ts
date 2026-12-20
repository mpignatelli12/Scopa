import type { Card } from './cards.ts';

/**
 * Returns every legal capture for `played` given the cards on the table.
 *
 * Rules:
 * - If one or more table cards share the played card's rank, the player must
 *   take exactly one of them (a sum combination is not allowed).
 * - Otherwise, any combination of table cards whose ranks sum to the played
 *   rank may be captured.
 * - An empty result means the card cannot capture and is placed on the table.
 */
export function findCaptures(played: Card, table: readonly Card[]): Card[][] {
  const sameRank = table.filter((c) => c.rank === played.rank);
  if (sameRank.length > 0) {
    return sameRank.map((c) => [c]);
  }

  const results: Card[][] = [];
  const current: Card[] = [];

  // Depth-first search over subsets, pruning once the running sum overshoots.
  // The table never holds more than a handful of cards, so this is cheap.
  const search = (start: number, remaining: number) => {
    if (remaining === 0) {
      // Single cards are impossible here (handled above), so every hit has 2+ cards.
      results.push(current.slice());
      return;
    }
    for (let i = start; i < table.length; i++) {
      const card = table[i] as Card;
      if (card.rank > remaining) continue;
      current.push(card);
      search(i + 1, remaining - card.rank);
      current.pop();
    }
  };
  search(0, played.rank);
  return results;
}

/** True when `capture` (a set of table card IDs) is one of the legal captures for `played`. */
export function isLegalCapture(played: Card, table: readonly Card[], captureIds: readonly string[]): boolean {
  const options = findCaptures(played, table);
  if (captureIds.length === 0) return options.length === 0;
  const wanted = [...captureIds].sort().join('|');
  return options.some((option) => option.map((c) => c.id).sort().join('|') === wanted);
}
