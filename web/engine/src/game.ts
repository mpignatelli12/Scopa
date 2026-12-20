import { createDeck, type Card } from './cards.ts';
import { findCaptures, isLegalCapture } from './captures.ts';
import { createRng, deriveSeed, shuffle } from './random.ts';
import { scoreSides } from './scoring.ts';
import {
  DEFAULT_CONFIG,
  type GameConfig,
  type GameEvent,
  type GameState,
  type MoveResult,
  type Move,
  type PlayerInfo,
  type PlayMove,
  type PlayEvent,
  type SideState,
} from './types.ts';

export const HAND_SIZE = 3;
export const TABLE_SIZE = 4;

export interface NewGameOptions {
  players: PlayerInfo[];
  seed: number;
  config?: Partial<GameConfig>;
  /** Seat of the first dealer. Defaults to the last seat so seat 0 plays first. */
  dealer?: number;
}

/** Number of scoring sides: teams of two with 4 players, otherwise one per player. */
export function sideCount(playerCount: number): number {
  return playerCount === 4 ? 2 : playerCount;
}

export function sideForSeat(seat: number, playerCount: number): number {
  return playerCount === 4 ? seat % 2 : seat;
}

/** Creates a game and deals the first round. */
export function newGame(options: NewGameOptions): GameState {
  const count = options.players.length;
  if (count < 2 || count > 4) {
    throw new Error(`Scopa supports 2–4 players, got ${count}`);
  }
  const config: GameConfig = { ...DEFAULT_CONFIG, ...options.config };
  const dealer = options.dealer ?? count - 1;

  const state: GameState = {
    version: 1,
    seed: options.seed >>> 0,
    config,
    players: options.players.map((p, seat) => ({
      id: p.id,
      name: p.name,
      seat,
      side: sideForSeat(seat, count),
      hand: [],
    })),
    sides: Array.from({ length: sideCount(count) }, (): SideState => ({ captured: [], scope: 0, score: 0 })),
    deck: [],
    table: [],
    dealer,
    currentPlayer: (dealer + 1) % count,
    lastCapturerSide: null,
    round: 1,
    phase: 'playing',
    lastPlay: null,
    history: [],
    winnerSide: null,
  };
  dealRound(state);
  return state;
}

/**
 * Shuffles a fresh deck for the current round, lays out the table and deals hands.
 * A table with three or more kings is redealt (traditional rule: they could
 * never be cleared for a scopa).
 */
function dealRound(state: GameState): void {
  const rng = createRng(deriveSeed(state.seed, state.round));
  let deck = shuffle(createDeck(), rng);
  while (deck.slice(0, TABLE_SIZE).filter((c) => c.rank === 10).length >= 3) {
    deck = shuffle(deck, rng);
  }
  state.table = deck.slice(0, TABLE_SIZE);
  state.deck = deck.slice(TABLE_SIZE);
  dealHands(state);
}

/** Deals HAND_SIZE cards to each player, starting left of the dealer. */
function dealHands(state: GameState): void {
  const count = state.players.length;
  for (let i = 1; i <= count; i++) {
    const player = state.players[(state.dealer + i) % count];
    if (!player) continue;
    player.hand = state.deck.splice(0, HAND_SIZE);
  }
}

/** True when the next card played will be the final card of the round. */
export function isLastPlay(state: GameState): boolean {
  const cardsInHands = state.players.reduce((n, p) => n + p.hand.length, 0);
  return state.deck.length === 0 && cardsInHands === 1;
}

/** Every legal play for a seat, with explicit capture choices. Empty if it isn't their turn. */
export function legalMoves(state: GameState, seat: number): PlayMove[] {
  if (state.phase !== 'playing' || state.currentPlayer !== seat) return [];
  const player = state.players[seat];
  if (!player) return [];
  return player.hand.flatMap((card): PlayMove[] => {
    const options = findCaptures(card, state.table);
    if (options.length === 0) return [{ type: 'play', seat, cardId: card.id, captureIds: [] }];
    return options.map((option) => ({ type: 'play', seat, cardId: card.id, captureIds: option.map((c) => c.id) }));
  });
}

/**
 * Applies a move and returns the new state plus events describing what
 * happened. The input state is never mutated.
 */
export function applyMove(state: GameState, move: Move): MoveResult {
  switch (move.type) {
    case 'play':
      return applyPlay(state, move);
    case 'nextRound':
      return applyNextRound(state);
  }
}

function applyPlay(prev: GameState, move: PlayMove): MoveResult {
  if (prev.phase !== 'playing') return { ok: false, error: 'game-not-in-progress' };
  if (prev.currentPlayer !== move.seat) return { ok: false, error: 'not-your-turn' };

  const prevPlayer = prev.players[move.seat];
  const card = prevPlayer?.hand.find((c) => c.id === move.cardId);
  if (!prevPlayer || !card) return { ok: false, error: 'card-not-in-hand' };

  // Resolve which table cards are being captured.
  const options = findCaptures(card, prev.table);
  let captureIds: string[];
  if (move.captureIds === undefined) {
    if (options.length > 1) return { ok: false, error: 'ambiguous-capture' };
    captureIds = options[0]?.map((c) => c.id) ?? [];
  } else {
    captureIds = move.captureIds;
    if (captureIds.length === 0 && options.length > 0) return { ok: false, error: 'must-capture' };
    if (!isLegalCapture(card, prev.table, captureIds)) return { ok: false, error: 'illegal-capture' };
  }

  const state = structuredClone(prev);
  const events: GameEvent[] = [];
  const player = state.players[move.seat]!;
  const side = state.sides[player.side]!;
  const lastPlay = isLastPlay(state);

  player.hand = player.hand.filter((c) => c.id !== card.id);

  let captured: Card[] = [];
  let scopa = false;
  if (captureIds.length > 0) {
    const ids = new Set(captureIds);
    captured = state.table.filter((c) => ids.has(c.id));
    state.table = state.table.filter((c) => !ids.has(c.id));
    side.captured.push(card, ...captured);
    state.lastCapturerSide = player.side;
    // Clearing the table is a scopa — except on the very last play of the round.
    if (state.table.length === 0 && !lastPlay) {
      scopa = true;
      side.scope += 1;
    }
  } else {
    state.table.push(card);
  }

  const playEvent: PlayEvent = { type: 'played', seat: move.seat, card, captured, scopa };
  state.lastPlay = playEvent;
  events.push(playEvent);

  const count = state.players.length;
  state.currentPlayer = (state.currentPlayer + 1) % count;

  if (state.players.every((p) => p.hand.length === 0)) {
    if (state.deck.length > 0) {
      dealHands(state);
      events.push({ type: 'dealt', round: state.round, handSize: HAND_SIZE, deckRemaining: state.deck.length });
    } else {
      endRound(state, events);
    }
  }

  return { ok: true, state, events };
}

/** Sweeps leftovers to the last capturer, scores the round, and checks for a winner. */
function endRound(state: GameState, events: GameEvent[]): void {
  if (state.table.length > 0 && state.lastCapturerSide !== null) {
    const cards = state.table;
    state.sides[state.lastCapturerSide]!.captured.push(...cards);
    state.table = [];
    events.push({ type: 'tableSwept', side: state.lastCapturerSide, cards });
  }

  const results = scoreSides(state.sides);
  results.forEach((r) => {
    state.sides[r.side]!.score = r.totalScore;
  });
  const summary = { round: state.round, results };
  state.history.push(summary);
  events.push({ type: 'roundEnded', summary });

  const winner = findWinner(state);
  if (winner !== null) {
    state.phase = 'gameOver';
    state.winnerSide = winner;
    events.push({ type: 'gameEnded', winnerSide: winner });
  } else {
    state.phase = 'roundOver';
  }
}

/**
 * The game ends once any side reaches the target. The highest score wins;
 * if the top scores are tied, another round is played.
 */
function findWinner(state: GameState): number | null {
  const scores = state.sides.map((s) => s.score);
  const best = Math.max(...scores);
  if (best < state.config.targetScore) return null;
  const leaders = scores.flatMap((s, i) => (s === best ? [i] : []));
  return leaders.length === 1 ? (leaders[0] ?? null) : null;
}

function applyNextRound(prev: GameState): MoveResult {
  if (prev.phase !== 'roundOver') return { ok: false, error: 'round-not-over' };
  const state = structuredClone(prev);
  const count = state.players.length;

  state.round += 1;
  state.dealer = (state.dealer + 1) % count;
  state.currentPlayer = (state.dealer + 1) % count;
  state.lastCapturerSide = null;
  state.lastPlay = null;
  state.phase = 'playing';
  state.sides.forEach((s) => {
    s.captured = [];
    s.scope = 0;
  });
  dealRound(state);

  return {
    ok: true,
    state,
    events: [
      { type: 'roundStarted', round: state.round, dealer: state.dealer },
      { type: 'dealt', round: state.round, handSize: HAND_SIZE, deckRemaining: state.deck.length },
    ],
  };
}
