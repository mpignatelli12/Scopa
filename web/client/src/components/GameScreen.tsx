import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { findCaptures, suggestMove, type Card as CardModel } from '@scopa/engine';
import type { GameController } from '../game/controller.ts';
import { usePrefs } from '../prefs.tsx';
import { sounds } from '../sound.ts';
import { isTeamGame, seatName, shortCard, sideName } from '../game/names.ts';
import { Card } from './Card.tsx';
import { CapturePile } from './CapturePile.tsx';
import { Modal } from './Modal.tsx';
import { OpponentPanel } from './OpponentPanel.tsx';
import { RoundBreakdown, RoundSummaryContent } from './RoundSummary.tsx';
import { RulesSheet } from './RulesSheet.tsx';
import { ScopaBurst } from './ScopaBurst.tsx';
import { ScoreTracker } from './ScoreTracker.tsx';
import { SettingsSheet } from './SettingsSheet.tsx';
import { SuitIcon } from './SuitIcon.tsx';

interface Props {
  controller: GameController;
  onHome: () => void;
  onPlayAgain: () => void;
}

/** Narrows the capture choices: to those containing a tapped table card, or to one exact option (from a hint). */
type OptionFilter = { kind: 'card'; id: string } | { kind: 'option'; key: string } | null;

const optionKey = (cards: readonly { id: string }[]) => cards.map((c) => c.id).sort().join('|');

/** Delay before the round summary appears, so the final sweep can animate first. */
const SUMMARY_DELAY_MS = 1300;

export function GameScreen({ controller, onHome, onPlayAgain }: Props) {
  const { view, mySeat, staged } = controller;
  const me = view.players[mySeat];
  const hand = useMemo(() => me?.hand ?? [], [me]);
  const mySide = me?.side ?? -1;
  const isSpectator = !me;
  const online = controller.multiplayer;
  // After sending a move, lock the hand until the next update arrives, so a
  // double-tap can't send a second move while the server is still answering.
  const [awaitingUpdate, setAwaitingUpdate] = useState(false);
  useEffect(() => setAwaitingUpdate(false), [view]);
  useEffect(() => {
    if (!awaitingUpdate) return;
    const timer = setTimeout(() => setAwaitingUpdate(false), 4000); // e.g. the move was rejected
    return () => clearTimeout(timer);
  }, [awaitingUpdate]);
  const myTurn = view.phase === 'playing' && view.currentPlayer === mySeat && !awaitingUpdate;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<OptionFilter>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [prefs] = usePrefs();
  const coach = controller.coach ?? null;
  const coachIds = new Set(coach?.highlightIds ?? []);

  const clearSelection = useCallback(() => {
    setSelectedId(null);
    setFilter(null);
    setPreviewKey(null);
  }, []);

  // Any change to the hand, table or turn invalidates the current selection.
  const handKey = hand.map((c) => c.id).join(',');
  const tableKey = view.table.map((c) => c.id).join(',');
  useEffect(clearSelection, [handKey, tableKey, view.currentPlayer, clearSelection]);

  useEffect(() => {
    if (view.phase === 'playing') {
      setShowSummary(false);
      return;
    }
    const timer = setTimeout(() => setShowSummary(true), SUMMARY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [view.phase, view.round]);

  const selected = myTurn ? hand.find((c) => c.id === selectedId) : undefined;
  const options = useMemo(() => (selected ? findCaptures(selected, view.table) : []), [selected, view.table]);
  const visibleOptions = options.filter((o) => {
    if (!filter) return true;
    if (filter.kind === 'card') return o.some((c) => c.id === filter.id);
    return optionKey(o) === filter.key;
  });

  const capturableHandIds = useMemo(
    () =>
      new Set(
        myTurn && prefs.hints ? hand.filter((c) => findCaptures(c, view.table).length > 0).map((c) => c.id) : [],
      ),
    [myTurn, hand, view.table, prefs.hints],
  );
  const highlightedIds = new Set(visibleOptions.flat().map((c) => c.id));
  const focusedIds = new Set<string>(
    staged
      ? staged.captureIds
      : previewKey
        ? previewKey.split('|')
        : visibleOptions.length === 1
          ? visibleOptions[0]!.map((c) => c.id)
          : [],
  );

  const cardsInHands = view.players.reduce((n, p) => n + p.handCount, 0);
  const isLastPlay = view.deckCount === 0 && cardsInHands === 1;

  const play = (card: CardModel, capture: readonly CardModel[]) => {
    controller.play(card.id, capture.map((c) => c.id));
    setAwaitingUpdate(true);
    clearSelection();
  };

  const onHandCard = (card: CardModel) => {
    if (!myTurn) return;
    if (selectedId !== card.id) {
      setSelectedId(card.id);
      setFilter(null);
      setPreviewKey(null);
      return;
    }
    // Second tap on the same card confirms when there's no choice left to make.
    const cardOptions = findCaptures(card, view.table);
    if (cardOptions.length === 0) play(card, []);
    else if (visibleOptions.length === 1) play(card, visibleOptions[0]!);
  };

  const onTableCard = (card: CardModel) => {
    if (!selected || !highlightedIds.has(card.id)) return;
    const containing = visibleOptions.filter((o) => o.some((c) => c.id === card.id));
    if (containing.length === 1) play(selected, containing[0]!);
    else setFilter({ kind: 'card', id: card.id });
  };

  const showHint = () => {
    const move = suggestMove(view);
    if (!move) return;
    setSelectedId(move.cardId);
    setPreviewKey(null);
    setFilter(move.captureIds?.length ? { kind: 'option', key: [...move.captureIds].sort().join('|') } : null);
  };

  // Keyboard: 1–3 pick a card (press again to play), Enter confirms, Escape cancels.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!myTurn || showRules || showSettings) return;
      const index = Number(e.key) - 1;
      if (index >= 0 && index < hand.length) onHandCard(hand[index]!);
      else if (e.key === 'Escape') clearSelection();
      else if (e.key === 'Enter' && selected) {
        if (options.length === 0) play(selected, []);
        else if (visibleOptions.length === 1) play(selected, visibleOptions[0]!);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Opponents in turn order starting from the player after me (left, across, right).
  const opponentSeats = view.players
    .map((_, i) => (mySeat + 1 + i) % view.players.length)
    .filter((seat) => seat !== mySeat);
  const pileShownForSide = new Set<number>([mySide]);

  const stagedName = staged ? seatName(view, staged.seat, mySeat) : '';
  const lastStagedId = useRef<string | null>(null);
  if (staged) lastStagedId.current = staged.card.id;
  // An opponent's card that arrives without being staged (online human players) slides in from the top.
  const arrivingId =
    view.lastPlay && view.lastPlay.seat !== mySeat && view.lastPlay.card.id !== lastStagedId.current
      ? view.lastPlay.card.id
      : null;
  const scopaName = controller.scopa ? seatName(view, controller.scopa.seat, mySeat) : '';
  const mySideState = view.sides[mySide];
  const iWon = view.winnerSide === mySide;

  // MARK: Sounds — keyed on what changed, and never on first render (e.g. reconnecting).
  const playKey = view.lastPlay ? `${view.round}:${view.lastPlay.seat}:${view.lastPlay.card.id}` : null;
  const prevPlayKey = useRef(playKey);
  useEffect(() => {
    if (playKey === prevPlayKey.current) return;
    prevPlayKey.current = playKey;
    const last = view.lastPlay;
    if (!last) return;
    if (last.scopa) sounds.scopa();
    else if (last.captured.length > 0) sounds.capture(last.captured.length + 1);
    else sounds.place();
  }, [playKey, view.lastPlay]);

  const dealKey = `${view.round}:${view.deckCount}`;
  const prevDealKey = useRef(dealKey);
  useEffect(() => {
    if (dealKey === prevDealKey.current) return;
    prevDealKey.current = dealKey;
    const timer = setTimeout(sounds.deal, 280);
    return () => clearTimeout(timer);
  }, [dealKey]);

  const isMyTurnNow = view.phase === 'playing' && view.currentPlayer === mySeat;
  const wasMyTurn = useRef(isMyTurnNow);
  useEffect(() => {
    // In online games, a gentle ping tells you it's your turn (handy if you looked away).
    if (isMyTurnNow && !wasMyTurn.current && online) {
      const timer = setTimeout(sounds.turn, 350);
      wasMyTurn.current = isMyTurnNow;
      return () => clearTimeout(timer);
    }
    wasMyTurn.current = isMyTurnNow;
  }, [isMyTurnNow, online]);

  useEffect(() => {
    if (showSummary && view.phase === 'gameOver') (iWon ? sounds.win : sounds.lose)();
  }, [showSummary, view.phase, iWon]);

  return (
    <div className="game">
      <header className="topbar">
        <button
          type="button"
          className="icon-button"
          onClick={onHome}
          aria-label={online ? 'Leave game' : 'Back to home (your game is saved)'}
        >
          ←
        </button>
        <div className="topbar__status">
          {online && (
            <span className="room-chip" title="Room code" aria-label={`Room ${online.roomCode}`}>
              {online.roomCode}
            </span>
          )}
          <span>Round {view.round}</span>
          <span className="topbar__deck" title="Cards left in the deck" aria-label={`${view.deckCount} cards left in the deck`}>
            <span className="mini-back" aria-hidden="true" />
            {view.deckCount}
          </span>
        </div>
        <div className="topbar__actions">
          <button type="button" className="chip-button" onClick={showHint} disabled={!myTurn}>
            💡<span className="hint-label"> Hint</span>
          </button>
          <button type="button" className="icon-button" onClick={() => setShowSettings(true)} aria-label="Settings and rules">
            ⚙︎
          </button>
        </div>
      </header>

      {online?.reconnecting && (
        <p className="banner" role="status">
          <span className="dots" aria-hidden="true" />
          Reconnecting…
        </p>
      )}

      <ScoreTracker view={view} mySeat={mySeat} />

      <LayoutGroup>
        <section className={`opponents opponents--${opponentSeats.length}`}>
          {opponentSeats.map((seat) => {
            const side = view.players[seat]?.side ?? seat;
            const showPile = !pileShownForSide.has(side);
            pileShownForSide.add(side);
            const offline = online ? !online.seatConnected[seat] && !online.seatIsBot[seat] : false;
            return (
              <OpponentPanel
                key={seat}
                view={view}
                seat={seat}
                mySeat={mySeat}
                showPile={showPile}
                isBot={online?.seatIsBot[seat] ?? false}
                offline={offline}
                onReplaceWithBot={offline && online?.isHost ? () => online.replaceWithBot(seat) : undefined}
              />
            );
          })}
        </section>

        <section className="table-area">
          {coach ? (
            <motion.p key={coach.text} className="coach" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} aria-live="polite">
              {coach.text}
            </motion.p>
          ) : (
            <p className="ticker" aria-live="polite">
              {controller.message ?? (isTeamGame(view) ? 'Partners sit opposite each other.' : ' ')}
            </p>
          )}

          <div className="table" aria-label="Table">
            {view.table.length === 0 && !staged && <p className="table__empty">The table is empty</p>}
            {view.table.map((card) => (
              <Card
                key={card.id}
                card={card}
                size="md"
                highlighted={highlightedIds.has(card.id)}
                focused={focusedIds.has(card.id)}
                coached={coachIds.has(card.id) && !selected}
                initial={card.id === arrivingId ? { y: -120, scale: 0.7, opacity: 0 } : undefined}
                dimmed={Boolean(selected) && options.length > 0 && !highlightedIds.has(card.id)}
                onClick={highlightedIds.has(card.id) ? () => onTableCard(card) : undefined}
              />
            ))}
          </div>

          <AnimatePresence>
            {staged && (
              <motion.div
                className="staged"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                key={staged.card.id}
              >
                <Card card={staged.card} size="md" initial={{ y: -140, scale: 0.6, opacity: 0 }} />
                <span className="staged__label">
                  {stagedName} {staged.captureIds.length > 0 ? 'captures…' : 'plays'}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <section className="action-bar" aria-live="polite">
          {isSpectator && view.phase === 'playing' && (
            <p className="action-bar__text">
              You're watching · {seatName(view, view.currentPlayer, mySeat)} to play
            </p>
          )}
          {!isSpectator && view.phase === 'playing' && view.currentPlayer !== mySeat && (
            <p className="action-bar__text">
              <span className="dots" aria-hidden="true" />
              {seatName(view, view.currentPlayer, mySeat)}
              {view.players[view.currentPlayer]?.side === mySide ? ' (your partner)' : ''} is playing
            </p>
          )}
          {myTurn && !selected && (
            <p className="action-bar__text">
              <b>Your turn.</b> Tap a card to see what it can take
              {capturableHandIds.size > 0 && <span className="legend-dot" aria-hidden="true" />}
              {capturableHandIds.size > 0 ? ' marks cards that can capture.' : '.'}
            </p>
          )}
          {selected && options.length === 0 && (
            <>
              <p className="action-bar__text">
                {shortCard(selected)} can't take anything, so it goes on the table.
              </p>
              <button type="button" className="button button--primary" onClick={() => play(selected, [])}>
                Place on table
              </button>
            </>
          )}
          {selected && options.length > 0 && (
            <>
              {visibleOptions.length > 1 && <p className="action-bar__text">Choose what to take:</p>}
              {prefs.hints && visibleOptions.length === 1 && options.length === 1 && options[0]!.length === 1 && view.table.length > 1 && (
                <p className="action-bar__text action-bar__text--tip">Same value — a match always comes first.</p>
              )}
              <div className="options">
                {visibleOptions.map((option) => {
                  const key = optionKey(option);
                  const sweeps = option.length === view.table.length && !isLastPlay;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`button option ${visibleOptions.length === 1 ? 'button--primary' : ''}`}
                      onClick={() => play(selected, option)}
                      onMouseEnter={() => setPreviewKey(key)}
                      onMouseLeave={() => setPreviewKey(null)}
                      onFocus={() => setPreviewKey(key)}
                      onBlur={() => setPreviewKey(null)}
                    >
                      Take
                      {option.map((c, i) => (
                        <span key={c.id} className="option__card">
                          {i > 0 && <span className="option__plus">+</span>}
                          {c.rank}
                          <SuitIcon suit={c.suit} size={14} />
                        </span>
                      ))}
                      {sweeps && <span className="option__scopa">Scopa!</span>}
                    </button>
                  );
                })}
              </div>
              {filter && (
                <button type="button" className="link-button" onClick={() => setFilter(null)}>
                  Show all options
                </button>
              )}
            </>
          )}
        </section>

        {!isSpectator && (
        <section className={`me ${myTurn ? 'is-active' : ''}`}>
          <CapturePile side={mySideState} label="Your captures" />
          <div className="hand" aria-label="Your hand">
            <AnimatePresence>
              {hand.map((card, i) => (
                <Card
                  key={card.id}
                  card={card}
                  size="lg"
                  tilt={(i - (hand.length - 1) / 2) * 3}
                  selected={card.id === selectedId && myTurn}
                  canCapture={capturableHandIds.has(card.id)}
                  coached={coachIds.has(card.id) && card.id !== selectedId}
                  dimmed={!myTurn}
                  onClick={myTurn ? () => onHandCard(card) : undefined}
                  initial={{ y: 160, opacity: 0 }}
                />
              ))}
            </AnimatePresence>
          </div>
          <div className="me__info">
            <span className="avatar avatar--me" aria-hidden="true">{(me?.name ?? 'Y').slice(0, 1).toUpperCase()}</span>
            <span className="me__label">{view.dealer === mySeat ? 'You · dealer' : 'You'}</span>
          </div>
        </section>
        )}
      </LayoutGroup>

      <ScopaBurst trigger={controller.scopa} who={scopaName} />

      <AnimatePresence>
        {showRules && <RulesSheet key="rules" onClose={() => setShowRules(false)} />}
        {showSettings && (
          <SettingsSheet
            key="settings"
            onClose={() => setShowSettings(false)}
            onRules={() => {
              setShowSettings(false);
              setShowRules(true);
            }}
          />
        )}
        {showSummary && view.phase === 'roundOver' && (
          <Modal key={`round-${view.round}`} title={`Round ${view.round} complete`}>
            <RoundSummaryContent
              view={view}
              mySeat={mySeat}
              onNext={isSpectator ? undefined : controller.nextRound}
              nextLabel={controller.nextRoundLabel}
            />
          </Modal>
        )}
        {showSummary && view.phase === 'gameOver' && view.winnerSide !== null && (
          <Modal key="game-over" title={iWon ? (isTeamGame(view) ? 'Your team wins!' : 'You win!') : `${sideName(view, view.winnerSide, mySeat)} ${isTeamGame(view) ? 'win' : 'wins'}`}>
            <div className={`game-over ${iWon ? 'is-win' : ''}`}>
              <p className="game-over__emoji" aria-hidden="true">{iWon ? '🏆' : '🃏'}</p>
              <p>
                Final score{' '}
                {view.sides.map((s, i) => (
                  <b key={i}>
                    {i > 0 && ' – '}
                    {s.score}
                  </b>
                ))}{' '}
                after {view.round} {view.round === 1 ? 'round' : 'rounds'}.
              </p>
            </div>
            <RoundBreakdown view={view} mySeat={mySeat} />
            <div className="button-row">
              <button type="button" className="button" onClick={onHome}>
                {online ? 'Leave' : 'Home'}
              </button>
              {online && !online.isHost ? (
                <p className="waiting waiting--inline">
                  <span className="dots" aria-hidden="true" />
                  Waiting for the host
                </p>
              ) : (
                <button type="button" className="button button--primary" onClick={onPlayAgain} autoFocus>
                  {online ? 'Rematch' : 'Play again'}
                </button>
              )}
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
