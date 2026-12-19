import type { PlayerView } from '@scopa/engine';
import { sideName } from '../game/names.ts';
import { CATEGORIES } from './ScoreTracker.tsx';

/** Category-by-category breakdown of the round that just finished. */
export function RoundBreakdown({ view, mySeat }: { view: PlayerView; mySeat: number }) {
  const summary = view.history.at(-1);
  if (!summary) return null;
  const mySide = view.players[mySeat]?.side;
  return (
    <table className="breakdown">
      <thead>
        <tr>
          <th />
          {summary.results.map((r) => (
            <th key={r.side} className={r.side === mySide ? 'is-mine' : ''}>
              {sideName(view, r.side, mySeat)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {CATEGORIES.map((cat) => (
          <tr key={cat.key}>
            <th scope="row">
              {cat.label}
              <small>{cat.hint}</small>
            </th>
            {summary.results.map((r) => (
              <td key={r.side} className={r.points[cat.key] > 0 ? 'is-leading' : ''}>
                <span className="breakdown__value">{cat.value(r)}</span>
                {r.points[cat.key] > 0 && <span className="breakdown__points">+{r.points[cat.key]}</span>}
              </td>
            ))}
          </tr>
        ))}
        <tr className="breakdown__total">
          <th scope="row">This round</th>
          {summary.results.map((r) => (
            <td key={r.side}>+{r.roundPoints}</td>
          ))}
        </tr>
        <tr className="breakdown__total breakdown__total--game">
          <th scope="row">Game score</th>
          {summary.results.map((r) => (
            <td key={r.side}>{r.totalScore}</td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

export function RoundSummaryContent({
  view,
  mySeat,
  onNext,
  nextLabel,
}: {
  view: PlayerView;
  mySeat: number;
  /** Omitted for spectators, who can't deal. */
  onNext?: () => void;
  nextLabel?: string;
}) {
  return (
    <>
      <RoundBreakdown view={view} mySeat={mySeat} />
      <p className="modal__note">First to {view.config.targetScore} points wins the game.</p>
      {onNext ? (
        <button type="button" className="button button--primary button--block" onClick={onNext} autoFocus>
          {nextLabel ?? `Deal round ${view.round + 1}`}
        </button>
      ) : (
        <p className="waiting">
          <span className="dots" aria-hidden="true" />
          Waiting for a player to deal
        </p>
      )}
    </>
  );
}
