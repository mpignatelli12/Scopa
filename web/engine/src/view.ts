import type { Card } from './cards.ts';
import type { GameConfig, GameState, Phase, PlayEvent, RoundSummary, SideState } from './types.ts';

/** What one player is allowed to see. Safe to send over the network. */
export interface PlayerView {
  version: 1;
  /** The seat this view was made for, or null for a spectator. */
  viewerSeat: number | null;
  config: GameConfig;
  players: {
    id: string;
    name: string;
    seat: number;
    side: number;
    handCount: number;
    /** Only present for the viewer's own seat. */
    hand?: Card[];
  }[];
  /** Captured cards are public: every one of them was face up on the table at some point. */
  sides: SideState[];
  deckCount: number;
  table: Card[];
  dealer: number;
  currentPlayer: number;
  lastCapturerSide: number | null;
  round: number;
  phase: Phase;
  lastPlay: PlayEvent | null;
  history: RoundSummary[];
  winnerSide: number | null;
}

/**
 * Strips hidden information (other hands, deck order, and the seed — which
 * would reveal the deck) so the state can be sent to `seat`.
 */
export function viewFor(state: GameState, seat: number | null): PlayerView {
  return structuredClone({
    version: state.version,
    viewerSeat: seat,
    config: state.config,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      seat: p.seat,
      side: p.side,
      handCount: p.hand.length,
      ...(p.seat === seat ? { hand: p.hand } : {}),
    })),
    sides: state.sides,
    deckCount: state.deck.length,
    table: state.table,
    dealer: state.dealer,
    currentPlayer: state.currentPlayer,
    lastCapturerSide: state.lastCapturerSide,
    round: state.round,
    phase: state.phase,
    lastPlay: state.lastPlay,
    history: state.history,
    winnerSide: state.winnerSide,
  });
}
