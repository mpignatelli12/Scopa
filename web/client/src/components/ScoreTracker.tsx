import { useState } from 'react';
import { scoreSides, type PlayerView, type SideRoundResult } from '@scopa/engine';
import { sideName } from '../game/names.ts';

type Category = { key: keyof SideRoundResult['points']; label: string; hint: string; value: (r: SideRoundResult) => string };

export const CATEGORIES: Category[] = [
  { key: 'cards', label: 'Cards', hint: 'Most cards captured', value: (r) => String(r.cardCount) },
  { key: 'coins', label: 'Denari', hint: 'Most coins (gold) captured', value: (r) => String(r.coinCount) },
  { key: 'settebello', label: 'Settebello', hint: 'Captured the 7 of coins', value: (r) => (r.hasSettebello ? '★' : '–') },
  { key: 'primiera', label: 'Primiera', hint: 'Best 7s, 6s and aces across all four suits', value: (r) => (r.primiera === null ? '–' : String(r.primiera)) },
  { key: 'scope', label: 'Scope', hint: 'Times the table was swept clean', value: (r) => String(r.scope) },
];

/**
 * Live scoreboard. Shows each side's game score plus who is *currently*
 * winning each category this round — the fastest way to learn what matters.
 */
export function ScoreTracker({ view, mySeat }: { view: PlayerView; mySeat: number }) {
  const [expanded, setExpanded] = useState(() => window.matchMedia('(min-width: 900px)').matches);
  const results = scoreSides(view.sides);
  const target = view.config.targetScore;
  const mySide = view.players[mySeat]?.side;

  return (
    <section className={`tracker ${expanded ? 'is-expanded' : ''}`} aria-label="Scoreboard">
      <button type="button" className="tracker__summary" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded}>
        {results.map((r) => (
          <span key={r.side} className={`tracker__side ${r.side === mySide ? 'is-mine' : ''}`}>
            <span className="tracker__name">{sideName(view, r.side, mySeat)}</span>
            <span className="tracker__score">{view.sides[r.side]?.score ?? 0}</span>
            {r.roundPoints > 0 && <span className="tracker__projected">+{r.roundPoints}</span>}
            <span className="tracker__bar">
              <span style={{ width: `${Math.min(100, ((view.sides[r.side]?.score ?? 0) / target) * 100)}%` }} />
            </span>
          </span>
        ))}
        <span className="tracker__toggle" aria-hidden="true">{expanded ? '▴' : '▾'}</span>
      </button>

      {expanded && (
        <div className="tracker__details">
          <p className="tracker__caption">This round so far · first to {target} wins</p>
          <table>
            <thead>
              <tr>
                <th />
                {results.map((r) => (
                  <th key={r.side} className={r.side === mySide ? 'is-mine' : ''}>
                    {sideName(view, r.side, mySeat)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CATEGORIES.map((cat) => (
                <tr key={cat.key} title={cat.hint}>
                  <th scope="row">{cat.label}</th>
                  {results.map((r) => (
                    <td key={r.side} className={r.points[cat.key] > 0 ? 'is-leading' : ''}>
                      {cat.value(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
