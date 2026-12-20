import { describe, expect, it } from 'vitest';
import { cardLabel, createDeck, createRng, findCaptures, isLegalCapture, makeCard, parseCardId, shuffle } from '../src/index.ts';
import { cards, ids } from './helpers.ts';

describe('cards', () => {
  it('builds a 40-card deck with unique, stable IDs', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(40);
    expect(new Set(deck.map((c) => c.id)).size).toBe(40);
    expect(deck[0]?.id).toBe('coins-1');
  });

  it('round-trips card IDs and rejects bad ones', () => {
    for (const card of createDeck()) expect(parseCardId(card.id)).toEqual(card);
    expect(parseCardId('coins-0')).toBeUndefined();
    expect(parseCardId('coins-11')).toBeUndefined();
    expect(parseCardId('hearts-3')).toBeUndefined();
  });

  it('has Italian labels', () => {
    expect(cardLabel(makeCard('coins', 7))).toBe('Sette di Denari');
  });
});

describe('random', () => {
  it('shuffles deterministically from a seed', () => {
    const a = shuffle(createDeck(), createRng(42)).map((c) => c.id);
    const b = shuffle(createDeck(), createRng(42)).map((c) => c.id);
    const c = shuffle(createDeck(), createRng(43)).map((c) => c.id);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect([...a].sort()).toEqual(createDeck().map((c) => c.id).sort());
  });
});

describe('findCaptures', () => {
  it('forces a same-rank capture over a sum', () => {
    const options = findCaptures(makeCard('cups', 3), cards('swords-3 coins-1 clubs-2'));
    expect(options.map(ids)).toEqual([['swords-3']]);
  });

  it('offers each matching card when several share the rank', () => {
    const options = findCaptures(makeCard('cups', 5), cards('swords-5 coins-5 clubs-2'));
    expect(options.map(ids)).toEqual([['swords-5'], ['coins-5']]);
  });

  it('finds every combination that sums to the played rank', () => {
    const options = findCaptures(makeCard('cups', 7), cards('swords-1 coins-6 clubs-2 cups-5 swords-4 coins-3'));
    expect(options.map(ids).map((o) => o.join(' ')).sort()).toEqual(
      [
        'coins-6 swords-1',
        'clubs-2 cups-5',
        'coins-3 swords-4',
        'clubs-2 swords-1 swords-4',
      ].sort(),
    );
  });

  it('returns nothing when no capture is possible', () => {
    expect(findCaptures(makeCard('cups', 2), cards('swords-5 coins-9'))).toEqual([]);
    expect(findCaptures(makeCard('cups', 2), [])).toEqual([]);
  });

  it('validates explicit capture choices', () => {
    const table = cards('swords-3 coins-1 clubs-2');
    const three = makeCard('cups', 3);
    expect(isLegalCapture(three, table, ['swords-3'])).toBe(true);
    expect(isLegalCapture(three, table, ['coins-1', 'clubs-2'])).toBe(false);
    expect(isLegalCapture(three, table, [])).toBe(false);
    expect(isLegalCapture(makeCard('cups', 9), table, [])).toBe(true);
    expect(isLegalCapture(makeCard('cups', 2), table, ['clubs-2', 'clubs-2'])).toBe(false);
  });
});
