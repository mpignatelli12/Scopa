import type { ReactNode } from 'react';
import type { Suit } from '@scopa/engine';

/** Each suit has its own color so cards are readable at a glance (a "four-color deck"). */
export const SUIT_COLORS: Record<Suit, string> = {
  coins: 'var(--suit-coins)',
  cups: 'var(--suit-cups)',
  swords: 'var(--suit-swords)',
  clubs: 'var(--suit-clubs)',
};

/** Original, simplified icons inspired by the four Italian suits. */
export function SuitIcon({ suit, size = 24, className }: { suit: Suit; size?: number | string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      style={{ color: SUIT_COLORS[suit] }}
      aria-hidden="true"
    >
      {SUIT_PATHS[suit]}
    </svg>
  );
}

const SUIT_PATHS: Record<Suit, ReactNode> = {
  // Denari: a coin with an inner ring and a four-point star.
  coins: (
    <g>
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <circle cx="12" cy="12" r="6.6" fill="none" stroke="rgba(0,0,0,.28)" strokeWidth="1.4" />
      <path d="M12 7.6l1.3 3.1 3.1 1.3-3.1 1.3L12 16.4l-1.3-3.1L7.6 12l3.1-1.3z" fill="rgba(255,255,255,.7)" />
    </g>
  ),
  // Coppe: a chalice.
  cups: (
    <g fill="currentColor">
      <path d="M4.5 3h15c0 5.6-3.2 9.2-7.5 9.2S4.5 8.6 4.5 3z" />
      <rect x="10.8" y="11.6" width="2.4" height="5.6" rx="1" />
      <path d="M6.8 21.5h10.4l-1.6-3.6H8.4z" />
      <path d="M7 5h10" stroke="rgba(255,255,255,.45)" strokeWidth="1.3" strokeLinecap="round" />
    </g>
  ),
  // Spade: an upright sword.
  swords: (
    <g fill="currentColor">
      <path d="M12 1.2l2.2 3.2v11.2H9.8V4.4z" />
      <path d="M12 3.5v11" stroke="rgba(255,255,255,.5)" strokeWidth="0.9" />
      <rect x="6.2" y="15.4" width="11.6" height="2.3" rx="1.15" />
      <rect x="10.8" y="17.6" width="2.4" height="3.4" rx="0.8" />
      <circle cx="12" cy="21.9" r="1.5" />
    </g>
  ),
  // Bastoni: a knotted wooden club.
  clubs: (
    <g fill="currentColor" transform="rotate(-24 12 12)">
      <path d="M10.2 22l-.6-15.5C9.5 3.6 10.6 1.5 12.3 1.5s2.9 2.1 2.7 5L14 22z" />
      <circle cx="9.3" cy="8.6" r="1.45" />
      <circle cx="15" cy="12.4" r="1.35" />
      <circle cx="9.9" cy="16" r="1.2" />
      <path d="M12.4 3.5v16" stroke="rgba(255,255,255,.35)" strokeWidth="0.9" />
    </g>
  ),
};

/** Simple emblems for the three face cards. */
export function FaceEmblem({ rank, suit }: { rank: 8 | 9 | 10; suit: Suit }) {
  const color = SUIT_COLORS[suit];
  return (
    <svg viewBox="0 0 48 48" className="face-emblem" aria-hidden="true" style={{ color }}>
      {rank === 10 && (
        // Re: a crown.
        <g fill="currentColor">
          <path d="M8 34l-2-18 10 8 8-13 8 13 10-8-2 18z" />
          <rect x="8" y="36" width="32" height="5" rx="2" />
          <circle cx="6" cy="15" r="2.6" />
          <circle cx="24" cy="10" r="2.6" />
          <circle cx="42" cy="15" r="2.6" />
        </g>
      )}
      {rank === 9 && (
        // Cavallo: a stylised horse head.
        <g fill="currentColor">
          <path d="M14 42c0-8 3-12 6-15-3 0-6 1-8-1-1.5-1.5 0-4 2-6l8-9c1-3 3-5 6-6l1 4c5 2 9 8 9 17 0 7-2 12-3 16z" />
          <circle cx="22" cy="17" r="1.8" fill="var(--card-face)" />
        </g>
      )}
      {rank === 8 && (
        // Fante: a page / squire bust with a feathered cap.
        <g fill="currentColor">
          <circle cx="24" cy="18" r="7" />
          <path d="M15 13c2-6 13-8 18-2l5-5-2 9c-6-4-15-4-21-2z" />
          <path d="M10 42c0-9 6-14 14-14s14 5 14 14z" />
        </g>
      )}
    </svg>
  );
}
