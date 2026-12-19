import type { PlayerView, StagedPlay } from '@scopa/engine';

export type { StagedPlay };

/**
 * Everything the game board needs. The local (vs. computer) game implements
 * this today; the multiplayer connection will implement it in Phase 4, so the
 * board UI doesn't care where the game is running.
 */
export interface GameController {
  view: PlayerView;
  mySeat: number;
  staged: StagedPlay | null;
  /** One-line description of the most recent action. */
  message: string | null;
  /** Changes every time someone scores a scopa, triggering the celebration. */
  scopa: { key: number; seat: number } | null;
  play(cardId: string, captureIds: string[]): void;
  nextRound(): void;
  /** Present only in online games. */
  multiplayer?: MultiplayerInfo;
  /** Tutorial guidance shown above the table, with cards to point at. */
  coach?: { text: string; highlightIds: string[] } | null;
  /** Overrides the round summary's "Deal round N" button text. */
  nextRoundLabel?: string;
}

export interface MultiplayerInfo {
  roomCode: string;
  reconnecting: boolean;
  /** Whether each seat currently has a live connection (bots count as connected). */
  seatConnected: boolean[];
  /** Which seats are computer players. */
  seatIsBot: boolean[];
  isHost: boolean;
  replaceWithBot(seat: number): void;
}
