import { makeCard } from '@scopa/engine';
import { Card } from './Card.tsx';
import { Modal } from './Modal.tsx';

/** Example row of cards for the rules sheet. */
function Example({ cards, caption }: { cards: Parameters<typeof makeCard>[]; caption: string }) {
  return (
    <figure className="rules__example">
      <div className="rules__cards">
        {cards.map(([suit, rank]) => (
          <Card key={`${suit}-${rank}`} card={makeCard(suit, rank)} size="xs" animateLayout={false} />
        ))}
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

export function RulesSheet({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="How to play Scopa" onClose={onClose} wide>
      <div className="rules">
        <section>
          <h3>The goal</h3>
          <p>
            Capture cards from the table. At the end of each round you earn points for what you captured. First to 11
            points wins.
          </p>
        </section>

        <section>
          <h3>The deck</h3>
          <p>
            40 cards in four Italian suits — <b className="t-coins">Denari</b> (coins), <b className="t-cups">Coppe</b>{' '}
            (cups), <b className="t-swords">Spade</b> (swords) and <b className="t-clubs">Bastoni</b> (clubs). Cards are
            worth 1–7, and the face cards are Fante = 8, Cavallo = 9, Re = 10.
          </p>
        </section>

        <section>
          <h3>Your turn</h3>
          <p>Play one card from your hand. Then one of three things happens:</p>
          <ol>
            <li>
              <b>Match.</b> If a table card has the same value, you take it.
              <Example cards={[['cups', 5], ['swords', 5]]} caption="Your 5 takes the 5." />
            </li>
            <li>
              <b>Add up.</b> Otherwise you can take several table cards that add up to your card.
              <Example cards={[['clubs', 7], ['coins', 3], ['cups', 4]]} caption="Your 7 takes 3 + 4." />
            </li>
            <li>
              <b>Place it.</b> If nothing matches, your card stays on the table.
            </li>
          </ol>
          <p className="rules__tip">
            A match always comes first: if there's a 5 on the table, your 5 must take it, even if 2 + 3 is also there.
            Don't worry — the game only lets you make legal moves and lights up what each card can take.
          </p>
        </section>

        <section>
          <h3>Scopa!</h3>
          <p>
            Capture <i>every</i> card on the table and you score a <b>scopa</b> (“sweep”) — an instant point. (Not on the
            very last card of the round.)
          </p>
        </section>

        <section>
          <h3>End of the round</h3>
          <p>
            Hands are refilled with 3 cards until the deck runs out. Whatever is left on the table goes to the last player
            who captured. Then points are counted:
          </p>
          <ul className="rules__scoring">
            <li><b>Cards</b> — most cards captured: 1 point</li>
            <li><b>Denari</b> — most coin cards: 1 point</li>
            <li>
              <b>Settebello</b> — the 7 of coins: 1 point
              <Example cards={[['coins', 7]]} caption="The most valuable card in the game." />
            </li>
            <li><b>Primiera</b> — the best set of 7s, 6s and aces (one per suit): 1 point</li>
            <li><b>Scope</b> — 1 point for each sweep</li>
          </ul>
          <p>A tie in any category scores nothing.</p>
        </section>

        <section>
          <h3>Playing with 4</h3>
          <p>Partners sit opposite each other and share their captures and points.</p>
        </section>
      </div>
    </Modal>
  );
}
