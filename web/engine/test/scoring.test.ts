import { describe, expect, it } from 'vitest';
import { primieraScore, scoreSides, uniqueLeader, type SideState } from '../src/index.ts';
import { cards } from './helpers.ts';

const side = (captured: string, scope = 0, score = 0): SideState => ({ captured: cards(captured), scope, score });

describe('primiera', () => {
  it('sums the best card of each suit', () => {
    // 7 coins (21) + 6 cups (18) + ace swords (16) + king clubs (10)
    expect(primieraScore(cards('coins-7 coins-2 cups-6 swords-1 swords-9 clubs-10'))).toBe(65);
  });

  it('disqualifies a pile missing a suit', () => {
    expect(primieraScore(cards('coins-7 cups-7 swords-7'))).toBeNull();
  });
});

describe('uniqueLeader', () => {
  it('returns the index of a strict maximum', () => {
    expect(uniqueLeader([3, 9, 4])).toBe(1);
  });
  it('returns null on a tie for first', () => {
    expect(uniqueLeader([9, 9, 4])).toBeNull();
  });
  it('ignores null entries', () => {
    expect(uniqueLeader([null, 50])).toBe(1);
    expect(uniqueLeader([null, null])).toBeNull();
  });
});

describe('scoreSides', () => {
  it('awards each category to the unique leader', () => {
    const [a, b] = scoreSides([
      // 6 cards, 3 coins, settebello, full primiera, 2 scope
      side('coins-7 coins-1 coins-2 cups-7 swords-6 clubs-1', 2, 4),
      // 4 cards, 1 coin, no primiera (missing swords)
      side('coins-3 cups-2 clubs-5 clubs-9', 0, 6),
    ]);
    expect(a?.points).toEqual({ cards: 1, coins: 1, settebello: 1, primiera: 1, scope: 2 });
    expect(a?.roundPoints).toBe(6);
    expect(a?.totalScore).toBe(10);
    expect(b?.points).toEqual({ cards: 0, coins: 0, settebello: 0, primiera: 0, scope: 0 });
    expect(b?.totalScore).toBe(6);
  });

  it('gives nobody the point when a category is tied', () => {
    const [a, b] = scoreSides([side('coins-1 cups-2'), side('coins-3 clubs-4')]);
    expect(a?.points.cards).toBe(0);
    expect(b?.points.cards).toBe(0);
    expect(a?.points.coins).toBe(0);
    expect(b?.points.coins).toBe(0);
  });
});
