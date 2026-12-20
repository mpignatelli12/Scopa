import type { CSSProperties } from 'react';
import { motion, type TargetAndTransition } from 'motion/react';
import { cardLabel, RANK_NAMES, SETTEBELLO_ID, type Card as CardModel } from '@scopa/engine';
import { FaceEmblem, SUIT_COLORS, SuitIcon } from './SuitIcon.tsx';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg';

interface CardProps {
  card: CardModel;
  size?: CardSize;
  selected?: boolean;
  /** Part of a capture the player can make. */
  highlighted?: boolean;
  /** Part of the capture currently being previewed. */
  focused?: boolean;
  dimmed?: boolean;
  /** Shows a small badge meaning "this card can capture something". */
  canCapture?: boolean;
  /** Pulses to draw attention (tutorial). */
  coached?: boolean;
  /** Share layout across the board so the card flies between hand, table and piles. */
  animateLayout?: boolean;
  initial?: TargetAndTransition;
  /** Resting rotation in degrees. */
  tilt?: number;
  style?: CSSProperties;
  onClick?: () => void;
  disabled?: boolean;
}

/** Pip positions (percent of the pip area) for ranks 1–7, echoing traditional layouts. */
const PIP_LAYOUTS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[50, 22], [50, 78]],
  3: [[50, 18], [50, 50], [50, 82]],
  4: [[30, 25], [70, 25], [30, 75], [70, 75]],
  5: [[30, 22], [70, 22], [50, 50], [30, 78], [70, 78]],
  6: [[30, 18], [70, 18], [30, 50], [70, 50], [30, 82], [70, 82]],
  7: [[30, 16], [70, 16], [50, 34], [30, 58], [70, 58], [30, 86], [70, 86]],
};

export function Card({
  card,
  size = 'md',
  selected,
  highlighted,
  focused,
  dimmed,
  canCapture,
  coached,
  animateLayout = true,
  initial,
  tilt = 0,
  style,
  onClick,
  disabled,
}: CardProps) {
  const classes = [
    'card',
    `card--${size}`,
    selected && 'is-selected',
    highlighted && 'is-highlighted',
    focused && 'is-focused',
    dimmed && 'is-dimmed',
    coached && 'is-coached',
    onClick && !disabled && 'is-interactive',
    card.id === SETTEBELLO_ID && 'is-settebello',
  ]
    .filter(Boolean)
    .join(' ');

  const isFace = card.rank >= 8;
  // Tiny cards (capture piles, rules examples) show one large suit icon instead of pips.
  const compact = size === 'xs';
  const pips = compact ? PIP_LAYOUTS[1]! : (PIP_LAYOUTS[card.rank] ?? []);
  const content = (
    <>
      <div className="card__corner" style={{ color: SUIT_COLORS[card.suit] }}>
        <span className="card__rank">{card.rank}</span>
        <SuitIcon suit={card.suit} className="card__corner-suit" />
      </div>
      <div className="card__art">
        {isFace ? (
          <div className="card__face">
            <FaceEmblem rank={card.rank as 8 | 9 | 10} suit={card.suit} />
            <span className="card__face-name">{RANK_NAMES[card.rank]}</span>
          </div>
        ) : (
          pips.map(([x, y], i) => (
            <span
              key={i}
              className={`card__pip ${card.rank === 1 || compact ? 'card__pip--ace' : ''}`}
              style={{ left: `${x}%`, top: `${y}%` }}
            >
              <SuitIcon suit={card.suit} size="100%" />
            </span>
          ))
        )}
      </div>
      {card.id === SETTEBELLO_ID && <span className="card__badge card__badge--star" title="Settebello">★</span>}
      {canCapture && <span className="card__badge card__badge--capture" aria-hidden="true" />}
    </>
  );

  return (
    <motion.button
      type="button"
      className={classes}
      style={style}
      aria-label={`${cardLabel(card)} (${card.rank})`}
      data-card-id={card.id}
      layoutId={animateLayout ? card.id : undefined}
      initial={initial}
      animate={{ opacity: 1, scale: 1, x: 0, y: 0, rotate: tilt }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      onClick={onClick}
      disabled={disabled || !onClick}
      aria-pressed={selected}
    >
      {content}
    </motion.button>
  );
}

export function CardBack({ size = 'md', layoutId }: { size?: CardSize; layoutId?: string }) {
  return (
    <motion.div className={`card card--${size} card--back`} layoutId={layoutId} aria-hidden="true">
      <div className="card__back-pattern">
        <span className="card__back-emblem">S</span>
      </div>
    </motion.div>
  );
}
