/**
 * Exports JSON fixtures that the SwiftUI app's tests replay, so the Swift port of
 * the engine is proven to behave exactly like this one (same shuffles, captures,
 * scoring, computer moves and hints).
 *
 *   node engine/scripts/export-fixtures.ts   (from web/)
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  applyMove,
  chooseAiMove,
  createDeck,
  createRng,
  deriveSeed,
  findCaptures,
  newGame,
  primieraScore,
  shuffle,
  suggestMove,
  viewFor,
  type Card,
  type Difficulty,
  type GameState,
} from '../src/index.ts';

const OUT = fileURLToPath(new URL('../../../ScopaTests/Fixtures/engine-fixtures.json', import.meta.url));

const ids = (cards: readonly Card[]) => cards.map((c) => c.id);

/** A compact fingerprint of everything in the state that matters for play. */
function snapshot(s: GameState): string {
  return [
    s.round,
    s.phase,
    s.currentPlayer,
    s.dealer,
    s.lastCapturerSide ?? '-',
    ids(s.table).join(','),
    s.players.map((p) => ids(p.hand).join(',')).join('/'),
    ids(s.deck).join(','),
    s.sides.map((x) => `${x.captured.length}:${x.scope}:${x.score}`).join('/'),
    s.winnerSide ?? '-',
  ].join('|');
}

const rng = createRng(2024);

// Random numbers and seeds.
const rngCases = [0, 1, 42, 0xffffffff, 123456789].map((seed) => {
  const r = createRng(seed);
  return { seed, values: Array.from({ length: 6 }, () => r()) };
});
const seedCases = [
  [0, 1],
  [1, 1],
  [42, 7],
  [0xffffffff, 3],
  [987654321, 12],
].map(([seed, salt]) => ({ seed, salt, result: deriveSeed(seed!, salt!) }));
const shuffleCases = [5, 77, 31337].map((seed) => ({ seed, deck: ids(shuffle(createDeck(), createRng(seed))) }));

// Captures and primiera on random tables / piles.
const captureCases = Array.from({ length: 300 }, () => {
  const deck = shuffle(createDeck(), rng);
  const tableSize = Math.floor(rng() * 9);
  const card = deck[0]!;
  const table = deck.slice(1, 1 + tableSize);
  return { card: card.id, table: ids(table), options: findCaptures(card, table).map(ids) };
});
const primieraCases = Array.from({ length: 100 }, () => {
  const deck = shuffle(createDeck(), rng);
  const pile = deck.slice(0, 1 + Math.floor(rng() * 24));
  return { cards: ids(pile), score: primieraScore(pile) };
});

// Whole games played by the computer, recording every move, hint and state.
type MoveRecord =
  | { type: 'play'; seat: number; cardId: string; captureIds: string[]; hint: { cardId: string; captureIds: string[] } | null }
  | { type: 'nextRound' };

function playGame(seed: number, playerCount: number, targetScore: number, difficulty: Difficulty, aiSeed: number) {
  const players = Array.from({ length: playerCount }, (_, i) => ({ id: `p${i}`, name: `Player ${i + 1}` }));
  let state = newGame({ players, seed, config: { targetScore } });
  const ai = createRng(aiSeed);
  const moves: MoveRecord[] = [];
  const snapshots = [snapshot(state)];
  while (state.phase !== 'gameOver') {
    let record: MoveRecord;
    if (state.phase === 'roundOver') {
      record = { type: 'nextRound' };
    } else {
      const seat = state.currentPlayer;
      const hint = suggestMove(viewFor(state, seat));
      const move = chooseAiMove(state, seat, difficulty, ai)!;
      record = {
        type: 'play',
        seat,
        cardId: move.cardId,
        captureIds: move.captureIds ?? [],
        hint: hint ? { cardId: hint.cardId, captureIds: hint.captureIds ?? [] } : null,
      };
    }
    const result = applyMove(state, record.type === 'play' ? { ...record } : record);
    if (!result.ok) throw new Error(`fixture move rejected: ${result.error}`);
    state = result.state;
    moves.push(record);
    snapshots.push(snapshot(state));
  }
  return { seed, playerCount, targetScore, difficulty, aiSeed, moves, snapshots, final: state };
}

const games = [
  playGame(1, 2, 11, 'normal', 10),
  playGame(2, 2, 11, 'easy', 20),
  playGame(0xdeadbeef, 2, 21, 'normal', 30),
  playGame(3, 3, 11, 'normal', 40),
  playGame(4, 3, 11, 'easy', 50),
  playGame(5, 4, 11, 'normal', 60),
  playGame(6, 4, 16, 'easy', 70),
];

writeFileSync(
  OUT,
  JSON.stringify({ rngCases, seedCases, shuffleCases, captureCases, primieraCases, games }) + '\n',
);
const total = games.reduce((n, g) => n + g.moves.length, 0);
console.log(`Wrote ${OUT}: ${games.length} games, ${total} moves, ${captureCases.length} capture cases`);
