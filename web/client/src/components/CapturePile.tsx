import type { SideState } from '@scopa/engine';
import { Card } from './Card.tsx';

/** How many of the most recent captures stay mounted, so new captures can fly into the pile. */
const VISIBLE = 4;

export function CapturePile({ side, label }: { side: SideState | undefined; label: string }) {
  const captured = side?.captured ?? [];
  const recent = captured.slice(-VISIBLE);
  return (
    <div className="pile" aria-label={`${label}: ${captured.length} cards captured, ${side?.scope ?? 0} scope`}>
      <div className="pile__stack">
        {recent.length === 0 && <div className="pile__empty" />}
        {recent.map((card, i) => (
          <Card
            key={card.id}
            card={card}
            size="xs"
            tilt={(i - recent.length / 2) * 4}
            style={{ position: 'absolute', left: 0, top: 0, zIndex: i }}
          />
        ))}
      </div>
      <div className="pile__meta">
        <span className="pile__count">{captured.length}</span>
        {(side?.scope ?? 0) > 0 && <span className="pile__scope">{'✦'.repeat(Math.min(side?.scope ?? 0, 5))}{(side?.scope ?? 0) > 5 ? `×${side?.scope}` : ''}</span>}
      </div>
    </div>
  );
}
