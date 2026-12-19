import { describe, expect, it } from 'vitest';
import {
  applyMove,
  chooseAiMove,
  createRng,
  legalMoves,
  newGame,
  suggestMove,
  viewFor,
  type GameState,
  type MoveResult,
} from '../src/index.ts';
import { allCards, customGame, ids } from './helpers.ts';

const players = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));

function expectOk(result: MoveResult): Extract<MoveResult, { ok: true }> {
  if (!result.ok) throw new Error(`Expected move to succeed, got ${result.error}`);
  return result;
}

describe('newGame', () => {
  it.each([
    [2, 30],
    [3, 27],
    [4, 24],
  ])('deals a %i-player game leaving %i cards in the deck', (count, deckLeft) => {
    const state = newGame({ seed: 7, players: players(count) });
    expect(state.table).toHaveLength(4);
    state.players.forEach((p) => expect(p.hand).toHaveLength(3));
    expect(state.deck).toHaveLength(deckLeft);
    expect(new Set(allCards(state).map((c) => c.id)).size).toBe(40);
  });

  it('seats 4 players as two teams of partners opposite each other', () => {
    const state = newGame({ seed: 1, players: players(4) });
    expect(state.sides).toHaveLength(2);
    expect(state.players.map((p) => p.side)).toEqual([0, 1, 0, 1]);
  });

  it('gives each player their own side with 2 or 3 players', () => {
    expect(newGame({ seed: 1, players: players(3) }).players.map((p) => p.side)).toEqual([0, 1, 2]);
  });

  it('rejects unsupported player counts', () => {
    expect(() => newGame({ seed: 1, players: players(1) })).toThrow();
    expect(() => newGame({ seed: 1, players: players(5) })).toThrow();
  });

  it('is deterministic for a seed', () => {
    const a = newGame({ seed: 99, players: players(2) });
    const b = newGame({ seed: 99, players: players(2) });
    expect(a).toEqual(b);
  });

  it('lets the player left of the dealer start', () => {
    const state = newGame({ seed: 1, players: players(3), dealer: 1 });
    expect(state.currentPlayer).toBe(2);
  });

  it('never starts with three or more kings on the table', () => {
    for (let seed = 0; seed < 2000; seed++) {
      const state = newGame({ seed, players: players(2) });
      expect(state.table.filter((c) => c.rank === 10).length).toBeLessThan(3);
    }
  });
});

describe('applyMove: validation', () => {
  const base = () => customGame({ table: 'swords-3 coins-1 clubs-2', hands: ['cups-3 cups-9', 'swords-8'], deck: 'coins-9' });

  it('rejects moves out of turn', () => {
    expect(applyMove(base(), { type: 'play', seat: 1, cardId: 'swords-8' })).toEqual({ ok: false, error: 'not-your-turn' });
  });

  it('rejects cards not in hand', () => {
    expect(applyMove(base(), { type: 'play', seat: 0, cardId: 'coins-7' })).toEqual({ ok: false, error: 'card-not-in-hand' });
  });

  it('forbids dropping a card that can capture', () => {
    expect(applyMove(base(), { type: 'play', seat: 0, cardId: 'cups-3', captureIds: [] })).toEqual({ ok: false, error: 'must-capture' });
  });

  it('forbids a sum capture when a same-rank card is on the table', () => {
    expect(applyMove(base(), { type: 'play', seat: 0, cardId: 'cups-3', captureIds: ['coins-1', 'clubs-2'] })).toEqual({
      ok: false,
      error: 'illegal-capture',
    });
  });

  it('asks for a choice when several captures are possible', () => {
    const state = customGame({ table: 'swords-4 coins-4', hands: ['cups-4', 'swords-8'], deck: 'coins-9' });
    expect(applyMove(state, { type: 'play', seat: 0, cardId: 'cups-4' })).toEqual({ ok: false, error: 'ambiguous-capture' });
  });

  it('rejects next-round while a round is in progress', () => {
    expect(applyMove(base(), { type: 'nextRound' })).toEqual({ ok: false, error: 'round-not-over' });
  });

  it('does not mutate the input state', () => {
    const state = base();
    const snapshot = structuredClone(state);
    expectOk(applyMove(state, { type: 'play', seat: 0, cardId: 'cups-3' }));
    expect(state).toEqual(snapshot);
  });
});

describe('applyMove: play', () => {
  it('auto-resolves a single capture option and passes the turn', () => {
    const state = customGame({ table: 'swords-3 coins-1 clubs-2', hands: ['cups-3 cups-9', 'swords-8'], deck: 'coins-9' });
    const { state: next, events } = expectOk(applyMove(state, { type: 'play', seat: 0, cardId: 'cups-3' }));
    expect(ids(next.table)).toEqual(['clubs-2', 'coins-1']);
    expect(ids(next.sides[0]!.captured)).toEqual(['cups-3', 'swords-3']);
    expect(next.lastCapturerSide).toBe(0);
    expect(next.currentPlayer).toBe(1);
    expect(events[0]).toMatchObject({ type: 'played', seat: 0, scopa: false });
  });

  it('places a card that cannot capture on the table', () => {
    const state = customGame({ table: 'swords-3', hands: ['cups-9', 'swords-8'], deck: 'coins-9' });
    const { state: next } = expectOk(applyMove(state, { type: 'play', seat: 0, cardId: 'cups-9' }));
    expect(ids(next.table)).toEqual(['cups-9', 'swords-3']);
    expect(next.sides[0]!.captured).toEqual([]);
  });

  it('scores a scopa for clearing the table', () => {
    const state = customGame({ table: 'swords-3 coins-4', hands: ['cups-7 cups-1', 'swords-8'], deck: 'coins-9' });
    const { state: next, events } = expectOk(applyMove(state, { type: 'play', seat: 0, cardId: 'cups-7' }));
    expect(next.table).toEqual([]);
    expect(next.sides[0]!.scope).toBe(1);
    expect(events[0]).toMatchObject({ scopa: true });
  });

  it('does not count a scopa on the last play of the round', () => {
    const state = customGame({ table: 'swords-3 coins-4', hands: ['cups-7', ''], currentPlayer: 0 });
    const { state: next, events } = expectOk(applyMove(state, { type: 'play', seat: 0, cardId: 'cups-7' }));
    expect(events[0]).toMatchObject({ scopa: false });
    expect(next.history[0]!.results[0]!.scope).toBe(0);
  });

  it('deals new hands when everyone runs out and the deck has cards', () => {
    const state = customGame({
      table: 'swords-9',
      hands: ['', 'cups-1'],
      deck: 'coins-1 coins-2 coins-3 coins-4 coins-5 coins-6',
      currentPlayer: 1,
    });
    const { state: next, events } = expectOk(applyMove(state, { type: 'play', seat: 1, cardId: 'cups-1' }));
    expect(next.players.map((p) => p.hand.length)).toEqual([3, 3]);
    expect(next.deck).toEqual([]);
    expect(events.map((e) => e.type)).toEqual(['played', 'dealt']);
  });

  it('ends the round, sweeping leftovers to the last capturer', () => {
    const state = customGame({ table: 'swords-9 coins-2', hands: ['', 'cups-1'], currentPlayer: 1 });
    state.lastCapturerSide = 0;
    state.sides[0]!.captured = [];
    const { state: next, events } = expectOk(applyMove(state, { type: 'play', seat: 1, cardId: 'cups-1' }));
    expect(next.phase).toBe('roundOver');
    expect(next.table).toEqual([]);
    expect(ids(next.sides[0]!.captured)).toEqual(['coins-2', 'cups-1', 'swords-9']);
    expect(events.map((e) => e.type)).toEqual(['played', 'tableSwept', 'roundEnded']);
    // Side 0 wins cards (3 vs 0) and coins (1 vs 0) → 2 points.
    expect(next.sides[0]!.score).toBe(2);
  });

  it('starts the next round with a rotated dealer and fresh piles, keeping scores', () => {
    const state = customGame({ table: 'swords-9', hands: ['', 'cups-1'], currentPlayer: 1 });
    state.lastCapturerSide = 1;
    const ended = expectOk(applyMove(state, { type: 'play', seat: 1, cardId: 'cups-1' })).state;
    const scores = ended.sides.map((s) => s.score);
    const { state: next } = expectOk(applyMove(ended, { type: 'nextRound' }));
    expect(next.round).toBe(2);
    expect(next.dealer).toBe((ended.dealer + 1) % 2);
    expect(next.currentPlayer).toBe((next.dealer + 1) % 2);
    expect(next.sides.map((s) => s.score)).toEqual(scores);
    expect(next.sides.every((s) => s.captured.length === 0 && s.scope === 0)).toBe(true);
    expect(next.table).toHaveLength(4);
    expect(next.deck).toHaveLength(30);
  });

  it('ends the game when a side reaches the target', () => {
    const state = customGame({ table: 'swords-9', hands: ['', 'cups-1'], currentPlayer: 1 });
    state.sides[1]!.score = 10;
    state.lastCapturerSide = 1;
    const { state: next, events } = expectOk(applyMove(state, { type: 'play', seat: 1, cardId: 'cups-1' }));
    expect(next.phase).toBe('gameOver');
    expect(next.winnerSide).toBe(1);
    expect(events.at(-1)).toEqual({ type: 'gameEnded', winnerSide: 1 });
  });

  it('plays another round when the top scores are tied past the target', () => {
    const state = customGame({ table: '', hands: ['', 'cups-1'], currentPlayer: 1 });
    state.sides[0]!.score = 11;
    state.sides[1]!.score = 11;
    const { state: next } = expectOk(applyMove(state, { type: 'play', seat: 1, cardId: 'cups-1' }));
    // Only one card was played and it was dropped, so nobody scores this round.
    expect(next.sides.map((s) => s.score)).toEqual([11, 11]);
    expect(next.phase).toBe('roundOver');
  });
});

describe('legalMoves', () => {
  it('lists every capture choice and drops only for cards that cannot capture', () => {
    const state = customGame({ table: 'swords-4 coins-4 clubs-1', hands: ['cups-4 cups-2 cups-5', 'swords-8'] });
    const moves = legalMoves(state, 0).map((m) => `${m.cardId}:${(m.captureIds ?? []).join(',')}`);
    expect(moves.sort()).toEqual(['cups-4:swords-4', 'cups-4:coins-4', 'cups-2:', 'cups-5:swords-4,clubs-1', 'cups-5:coins-4,clubs-1'].sort());
  });

  it('is empty when it is not your turn', () => {
    const state = customGame({ table: 'swords-4', hands: ['cups-4', 'swords-8'] });
    expect(legalMoves(state, 1)).toEqual([]);
  });
});

describe('viewFor', () => {
  it('hides other hands, the deck and the seed', () => {
    const state = newGame({ seed: 5, players: players(2) });
    const view = viewFor(state, 0);
    expect(view.players[0]?.hand).toEqual(state.players[0]?.hand);
    expect(view.players[1]?.hand).toBeUndefined();
    expect(view.players[1]?.handCount).toBe(3);
    expect(view.deckCount).toBe(30);
    expect(JSON.stringify(view)).not.toContain('"seed"');
    expect(JSON.stringify(view)).not.toContain('"deck"');
    for (const card of state.players[1]!.hand) expect(JSON.stringify(view)).not.toContain(card.id);
  });

  it('shows spectators no hands at all', () => {
    const view = viewFor(newGame({ seed: 5, players: players(2) }), null);
    expect(view.players.every((p) => p.hand === undefined)).toBe(true);
  });
});

describe('computer player', () => {
  it('grabs the settebello when it can', () => {
    const state = customGame({ table: 'coins-7 cups-2 swords-5', hands: ['cups-7 clubs-2', 'swords-8'], deck: 'coins-9' });
    expect(chooseAiMove(state, 0, 'normal', createRng(1))).toMatchObject({ cardId: 'cups-7', captureIds: ['coins-7'] });
  });

  it('goes for a scopa', () => {
    const state = customGame({ table: 'swords-2 coins-3', hands: ['cups-5 clubs-2', 'swords-8'], deck: 'coins-9' });
    expect(chooseAiMove(state, 0, 'normal', createRng(1))).toMatchObject({ cardId: 'cups-5' });
  });

  it('suggests the same move from a redacted view as from the full state', () => {
    const state = customGame({ table: 'coins-7 cups-2 swords-5', hands: ['cups-7 clubs-2', 'swords-8'], deck: 'coins-9' });
    expect(suggestMove(viewFor(state, 0))).toMatchObject({ cardId: 'cups-7', captureIds: ['coins-7'] });
    expect(suggestMove(viewFor(state, null))).toBeNull();
  });

  it('only returns legal moves on easy', () => {
    const state = newGame({ seed: 3, players: players(2) });
    const move = chooseAiMove(state, state.currentPlayer, 'easy', createRng(9));
    expect(move && applyMove(state, move).ok).toBe(true);
  });
});

describe('full game simulations', () => {
  /** Plays a whole game with computer players, checking invariants after every move. */
  function simulate(count: number, seed: number, difficulty: 'easy' | 'normal'): GameState {
    const rng = createRng(seed);
    let state = newGame({ seed, players: players(count) });
    for (let steps = 0; steps < 10_000; steps++) {
      if (state.phase === 'gameOver') return state;
      const result =
        state.phase === 'roundOver'
          ? applyMove(state, { type: 'nextRound' })
          : applyMove(state, chooseAiMove(state, state.currentPlayer, difficulty, rng)!);
      state = expectOk(result).state;
      const everyCard = allCards(state).map((c) => c.id);
      expect(everyCard).toHaveLength(40);
      expect(new Set(everyCard).size).toBe(40);
    }
    throw new Error('Game did not finish');
  }

  it.each([2, 3, 4])('completes %i-player games with a valid winner', (count) => {
    for (let seed = 1; seed <= 25; seed++) {
      const final = simulate(count, seed, seed % 2 === 0 ? 'easy' : 'normal');
      const winner = final.winnerSide!;
      const scores = final.sides.map((s) => s.score);
      expect(scores[winner]).toBeGreaterThanOrEqual(11);
      expect(scores.filter((s) => s >= scores[winner]!)).toHaveLength(1);
      // Points per round = categories awarded + scope; at most 4 + 40-ish scope, and history matches totals.
      const fromHistory = final.sides.map((_, side) =>
        final.history.reduce((sum, round) => sum + round.results[side]!.roundPoints, 0),
      );
      expect(fromHistory).toEqual(scores);
    }
  });
});
