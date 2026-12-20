import type { Card, CardId } from './cards.ts';

export type PlayerCount = 2 | 3 | 4;

export interface GameConfig {
  /** Points needed to win the game (traditionally 11). */
  targetScore: number;
}

export const DEFAULT_CONFIG: GameConfig = { targetScore: 11 };

export interface PlayerInfo {
  id: string;
  name: string;
}

export interface PlayerState extends PlayerInfo {
  /** Seat index around the table, 0-based, in turn order. */
  seat: number;
  /**
   * Which scoring side the player belongs to. With 4 players, partners sit
   * opposite each other (seats 0+2 vs 1+3). Otherwise each player is their own side.
   */
  side: number;
  hand: Card[];
}

/** A scoring side: a single player, or a team of two in 4-player games. */
export interface SideState {
  captured: Card[];
  scope: number;
  /** Cumulative game score. */
  score: number;
}

export type Phase = 'playing' | 'roundOver' | 'gameOver';

export interface GameState {
  version: 1;
  /** Master seed. Secret: reveals the deck order, never sent to clients. */
  seed: number;
  config: GameConfig;
  players: PlayerState[];
  sides: SideState[];
  /** Undealt cards; index 0 is the top of the deck. */
  deck: Card[];
  table: Card[];
  dealer: number;
  currentPlayer: number;
  lastCapturerSide: number | null;
  /** 1-based round number. */
  round: number;
  phase: Phase;
  /** The last card played this round, for UI highlighting. */
  lastPlay: PlayEvent | null;
  history: RoundSummary[];
  winnerSide: number | null;
}

/** Per-side results for one round. */
export interface SideRoundResult {
  side: number;
  cardCount: number;
  coinCount: number;
  hasSettebello: boolean;
  /** Primiera total, or null if the side is missing a suit (can't win primiera). */
  primiera: number | null;
  scope: number;
  points: {
    cards: number;
    coins: number;
    settebello: number;
    primiera: number;
    scope: number;
  };
  roundPoints: number;
  totalScore: number;
}

export interface RoundSummary {
  round: number;
  results: SideRoundResult[];
}

// MARK: - Moves

export interface PlayMove {
  type: 'play';
  seat: number;
  cardId: CardId | string;
  /**
   * IDs of the table cards to capture. Omit to let the engine pick when there
   * is exactly one option (or none). Pass `[]` to explicitly drop the card.
   */
  captureIds?: string[];
}

export interface NextRoundMove {
  type: 'nextRound';
}

export type Move = PlayMove | NextRoundMove;

// MARK: - Events (for animations / logs)

export interface PlayEvent {
  type: 'played';
  seat: number;
  card: Card;
  captured: Card[];
  scopa: boolean;
}

export type GameEvent =
  | PlayEvent
  | { type: 'dealt'; round: number; handSize: number; deckRemaining: number }
  | { type: 'tableSwept'; side: number; cards: Card[] }
  | { type: 'roundEnded'; summary: RoundSummary }
  | { type: 'roundStarted'; round: number; dealer: number }
  | { type: 'gameEnded'; winnerSide: number };

export type MoveError =
  | 'game-not-in-progress'
  | 'not-your-turn'
  | 'card-not-in-hand'
  | 'illegal-capture'
  | 'must-capture'
  | 'ambiguous-capture'
  | 'round-not-over';

export type MoveResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: MoveError };
