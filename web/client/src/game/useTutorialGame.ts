import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyMove, newGame, parseCardId, viewFor, type Card, type GameEvent, type GameState } from '@scopa/engine';
import type { GameController, StagedPlay } from './controller.ts';
import { describePlay } from './names.ts';

/**
 * A scripted mini-round that teaches the core rules by doing:
 * matching, adding up, a scopa, and how the round is scored.
 *
 * Layout (every card is dealt, so the round ends after six plays):
 *   Table: 5 Coppe, 2 Denari, 3 Spade, 9 Bastoni
 *   You:   5 Spade, 4 Bastoni, 2 Coppe
 *   Nonna: 1 Denari, 9 Denari, 8 Spade
 */
interface Step {
  seat: 0 | 1;
  cardId: string;
  captureIds: string[];
  text: string;
}

const STEPS: Step[] = [
  {
    seat: 0,
    cardId: 'swords-5',
    captureIds: ['cups-5'],
    text: 'Welcome! Your cards are at the bottom. Tap your glowing 5 — it matches the 5 on the table, so you take it. (2 + 3 also make 5, but a match always comes first.)',
  },
  {
    seat: 1,
    cardId: 'coins-1',
    captureIds: [],
    text: "Nonna's turn. Her 1 can't take anything, so it stays on the table.",
  },
  {
    seat: 0,
    cardId: 'clubs-4',
    captureIds: ['swords-3', 'coins-1'],
    text: "There's no 4 on the table — but 3 + 1 adds up to 4! Tap your 4 to take both cards at once.",
  },
  {
    seat: 1,
    cardId: 'coins-9',
    captureIds: ['clubs-9'],
    text: 'Nonna matches the 9 with her own 9.',
  },
  {
    seat: 0,
    cardId: 'cups-2',
    captureIds: ['coins-2'],
    text: 'Only the 2 is left. Take it with your 2 — sweeping the whole table is a Scopa, worth a bonus point!',
  },
  {
    seat: 1,
    cardId: 'swords-8',
    captureIds: [],
    text: 'Nonna plays her last card onto the empty table.',
  },
];

const END_TEXT =
  "That's the end of the round! Cards left on the table go to whoever captured last — you. Now let's count the points…";
const WRONG_TEXT = 'Not quite — follow the glowing cards. Tap the highlighted card in your hand, then take the cards shown.';

const THINK_MS = 1100;
const STAGE_MS = 1500;

function cards(ids: string): Card[] {
  return ids.split(' ').map((id) => parseCardId(id)!);
}

function initialState(playerName: string): GameState {
  const state = newGame({
    players: [
      { id: 'you', name: playerName || 'You' },
      { id: 'nonna', name: 'Nonna' },
    ],
    seed: 1,
    dealer: 1,
  });
  state.table = cards('cups-5 coins-2 swords-3 clubs-9');
  state.players[0]!.hand = cards('swords-5 clubs-4 cups-2');
  state.players[1]!.hand = cards('coins-1 coins-9 swords-8');
  state.deck = [];
  state.currentPlayer = 0;
  return state;
}

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id) => b.includes(id));

export function useTutorialGame(playerName: string, onFinish: () => void): GameController {
  const [state, setState] = useState(() => initialState(playerName));
  const [step, setStep] = useState(0);
  const [staged, setStaged] = useState<StagedPlay | null>(null);
  const [wrong, setWrong] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [scopa, setScopa] = useState<GameController['scopa']>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const commit = useCallback((seat: number, cardId: string, captureIds: string[]) => {
    const result = applyMove(stateRef.current, { type: 'play', seat, cardId, captureIds });
    if (!result.ok) return;
    stateRef.current = result.state;
    setState(result.state);
    setStep((s) => s + 1);
    const view = viewFor(result.state, 0);
    result.events.forEach((event: GameEvent) => {
      if (event.type !== 'played') return;
      setMessage(describePlay(view, event, 0));
      if (event.scopa) setScopa({ key: Date.now(), seat: event.seat });
    });
  }, []);

  // Nonna's scripted turns: pause, show her card, then play it.
  const current = STEPS[step];
  useEffect(() => {
    if (!current || current.seat !== 1 || staged) return;
    const timer = setTimeout(() => {
      const card = stateRef.current.players[1]?.hand.find((c) => c.id === current.cardId);
      if (card) setStaged({ seat: 1, card, captureIds: current.captureIds });
    }, THINK_MS);
    return () => clearTimeout(timer);
  }, [current, staged]);

  useEffect(() => {
    if (!staged) return;
    const timer = setTimeout(() => {
      commit(staged.seat, staged.card.id, staged.captureIds);
      setStaged(null);
    }, STAGE_MS);
    return () => clearTimeout(timer);
  }, [staged, commit]);

  const view = useMemo(() => viewFor(state, 0), [state]);

  let coach: GameController['coach'] = null;
  if (state.phase !== 'playing') coach = { text: END_TEXT, highlightIds: [] };
  else if (current) {
    coach = {
      text: wrong && current.seat === 0 ? WRONG_TEXT : current.text,
      highlightIds: current.seat === 0 ? [current.cardId, ...current.captureIds] : [],
    };
  }

  return {
    view,
    mySeat: 0,
    staged,
    message,
    scopa,
    coach,
    nextRoundLabel: 'Finish tutorial',
    play: (cardId, captureIds) => {
      if (current?.seat === 0 && cardId === current.cardId && sameSet(captureIds, current.captureIds)) {
        setWrong(false);
        commit(0, cardId, captureIds);
      } else {
        setWrong(true);
        // A fresh state object unlocks the hand (the board locks it after each move).
        setState((s) => ({ ...s }));
      }
    },
    nextRound: onFinish,
  };
}
