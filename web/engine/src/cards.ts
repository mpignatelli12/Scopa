/**
 * Card model for the 40-card Italian deck.
 *
 * Card IDs are deterministic (`"coins-7"`) so every client and the server
 * agree on which card is which without sharing random UUIDs.
 */

export const SUITS = ['coins', 'cups', 'swords', 'clubs'] as const;
export type Suit = (typeof SUITS)[number];

export const RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export type Rank = (typeof RANKS)[number];

export type CardId = `${Suit}-${Rank}`;

export interface Card {
  readonly id: CardId;
  readonly suit: Suit;
  readonly rank: Rank;
}

export function makeCard(suit: Suit, rank: Rank): Card {
  return { id: `${suit}-${rank}`, suit, rank };
}

/** Parses a card ID like `"cups-10"` back into a card. Returns undefined for invalid IDs. */
export function parseCardId(id: string): Card | undefined {
  const match = /^(coins|cups|swords|clubs)-(10|[1-9])$/.exec(id);
  if (!match) return undefined;
  return makeCard(match[1] as Suit, Number(match[2]) as Rank);
}

/** A fresh, ordered 40-card deck. */
export function createDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => makeCard(suit, rank)));
}

/** Traditional Italian names, handy for UI labels and accessibility. */
export const RANK_NAMES: Record<Rank, string> = {
  1: 'Asso',
  2: 'Due',
  3: 'Tre',
  4: 'Quattro',
  5: 'Cinque',
  6: 'Sei',
  7: 'Sette',
  8: 'Fante',
  9: 'Cavallo',
  10: 'Re',
};

export const SUIT_NAMES: Record<Suit, string> = {
  coins: 'Denari',
  cups: 'Coppe',
  swords: 'Spade',
  clubs: 'Bastoni',
};

export function cardLabel(card: Card): string {
  return `${RANK_NAMES[card.rank]} di ${SUIT_NAMES[card.suit]}`;
}

export const SETTEBELLO_ID: CardId = 'coins-7';

/** Primiera point value of each rank. */
export const PRIMIERA_VALUES: Record<Rank, number> = {
  7: 21,
  6: 18,
  1: 16,
  5: 15,
  4: 14,
  3: 13,
  2: 12,
  8: 10,
  9: 10,
  10: 10,
};
