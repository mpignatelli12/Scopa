import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyMove,
  chooseAiMove,
  newGame,
  randomSeed,
  viewFor,
  type Difficulty,
  type GameEvent,
  type GameState,
  type Move,
} from '@scopa/engine';
import type { GameController, StagedPlay } from './controller.ts';
import { describePlay } from './names.ts';

export const HUMAN_SEAT = 0;
const BOT_NAMES = ['Giulia', 'Marco', 'Sofia'];

/** Pause before a computer player decides, and how long its card is shown before it lands. */
const THINK_MS = 650;
const STAGE_MS = 1000;

export interface LocalSettings {
  playerCount: 2 | 3 | 4;
  difficulty: Difficulty;
  targetScore: number;
  playerName: string;
}

export interface SavedLocalGame {
  settings: LocalSettings;
  state: GameState;
}

const SAVE_KEY = 'scopa.localGame.v1';

export function createLocalGame(settings: LocalSettings): SavedLocalGame {
  const players = [
    { id: 'you', name: settings.playerName || 'You' },
    ...BOT_NAMES.slice(0, settings.playerCount - 1).map((name, i) => ({ id: `bot-${i}`, name })),
  ];
  const state = newGame({ players, seed: randomSeed(), config: { targetScore: settings.targetScore } });
  return { settings, state };
}

export function loadSavedGame(): SavedLocalGame | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as SavedLocalGame;
    return saved.state?.version === 1 && saved.state.phase !== 'gameOver' ? saved : null;
  } catch {
    return null;
  }
}

export function clearSavedGame(): void {
  localStorage.removeItem(SAVE_KEY);
}

/** Runs a game against computer players entirely in the browser. */
export function useLocalGame(initial: SavedLocalGame): GameController {
  const { settings } = initial;
  const [state, setState] = useState<GameState>(initial.state);
  const [staged, setStaged] = useState<StagedPlay | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [scopa, setScopa] = useState<GameController['scopa']>(null);

  // Mirror of the latest state so timers never act on a stale copy.
  const stateRef = useRef(state);
  stateRef.current = state;

  const handleEvents = useCallback((next: GameState, events: GameEvent[]) => {
    const view = viewFor(next, HUMAN_SEAT);
    for (const event of events) {
      if (event.type !== 'played') continue;
      setMessage(describePlay(view, event, HUMAN_SEAT));
      if (event.scopa) setScopa({ key: Date.now(), seat: event.seat });
    }
  }, []);

  const commit = useCallback(
    (move: Move) => {
      const result = applyMove(stateRef.current, move);
      if (!result.ok) {
        console.warn('Rejected move', move, result.error);
        return;
      }
      stateRef.current = result.state;
      setState(result.state);
      handleEvents(result.state, result.events);
    },
    [handleEvents],
  );

  // Computer turns: think, show the card being played, then apply it.
  useEffect(() => {
    if (state.phase !== 'playing' || state.currentPlayer === HUMAN_SEAT || staged) return;
    const seat = state.currentPlayer;
    const timer = setTimeout(() => {
      const move = chooseAiMove(stateRef.current, seat, settings.difficulty);
      const card = stateRef.current.players[seat]?.hand.find((c) => c.id === move?.cardId);
      if (move && card) setStaged({ seat, card, captureIds: move.captureIds ?? [] });
    }, THINK_MS);
    return () => clearTimeout(timer);
  }, [state, staged, settings.difficulty]);

  useEffect(() => {
    if (!staged) return;
    const timer = setTimeout(() => {
      commit({ type: 'play', seat: staged.seat, cardId: staged.card.id, captureIds: staged.captureIds });
      setStaged(null);
    }, STAGE_MS);
    return () => clearTimeout(timer);
  }, [staged, commit]);

  // Autosave so a refresh (or closing the tab) doesn't lose the game.
  useEffect(() => {
    try {
      if (state.phase === 'gameOver') clearSavedGame();
      else localStorage.setItem(SAVE_KEY, JSON.stringify({ settings, state } satisfies SavedLocalGame));
    } catch {
      // Storage can be unavailable (private mode); the game still works.
    }
  }, [state, settings]);

  const view = useMemo(() => viewFor(state, HUMAN_SEAT), [state]);

  return {
    view,
    mySeat: HUMAN_SEAT,
    staged,
    message,
    scopa,
    play: (cardId, captureIds) => commit({ type: 'play', seat: HUMAN_SEAT, cardId, captureIds }),
    nextRound: () => {
      setMessage(null);
      commit({ type: 'nextRound' });
    },
  };
}
