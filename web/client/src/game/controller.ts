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
}
