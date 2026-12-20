import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { makeCard, type Card as CardModel } from '@scopa/engine';
import type { LocalSettings } from '../game/useLocalGame.ts';
import { Card } from './Card.tsx';
import { InstallTip } from './InstallTip.tsx';
import { Segmented } from './Segmented.tsx';
import { SettingsSheet } from './SettingsSheet.tsx';
import { usePrefs } from '../prefs.tsx';

interface Props {
  settings: LocalSettings;
  canContinue: boolean;
  onSettingsChange: (settings: LocalSettings) => void;
  onPlay: () => void;
  onContinue: () => void;
  onRules: () => void;
  onFriends: () => void;
  onTutorial: () => void;
}

const HERO_CARDS: CardModel[] = [makeCard('cups', 1), makeCard('coins', 7), makeCard('swords', 10), makeCard('clubs', 3)];

export function HomeScreen({
  settings,
  canContinue,
  onSettingsChange,
  onPlay,
  onContinue,
  onRules,
  onFriends,
  onTutorial,
}: Props) {
  const [name, setName] = useState(settings.playerName);
  const [prefs] = usePrefs();
  const [showSettings, setShowSettings] = useState(false);
  const update = (patch: Partial<LocalSettings>) => onSettingsChange({ ...settings, ...patch });

  return (
    <main className="home">
      <button
        type="button"
        className="icon-button home__settings"
        onClick={() => setShowSettings(true)}
        aria-label="Settings"
      >
        ⚙︎
      </button>
      <div className="home__hero" aria-hidden="true">
        {HERO_CARDS.map((card, i) => (
          <motion.div
            key={card.id}
            className="home__hero-card"
            initial={{ y: 80, opacity: 0, rotate: 0 }}
            animate={{ y: Math.abs(i - 1.5) * 10, opacity: 1, rotate: (i - 1.5) * 12 }}
            transition={{ delay: 0.1 + i * 0.08, type: 'spring', stiffness: 200, damping: 18 }}
          >
            <Card card={card} size="lg" animateLayout={false} />
          </motion.div>
        ))}
      </div>

      <h1 className="home__title">Scopa</h1>
      <p className="home__tagline">The classic Italian card game, made easy.</p>

      <InstallTip />

      <div className="home__panel">
        {!prefs.tutorialDone && (
          <button type="button" className="tutorial-cta" onClick={onTutorial}>
            <span className="tutorial-cta__emoji" aria-hidden="true">
              🎓
            </span>
            <span>
              <b>New to Scopa?</b>
              <small>Learn by playing a 1-minute guided hand</small>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        )}
        {canContinue && (
          <button type="button" className="button button--primary button--block button--large" onClick={onContinue}>
            Continue game
          </button>
        )}

        <label className="field">
          <span>Your name</span>
          <input
            value={name}
            maxLength={16}
            placeholder="You"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => update({ playerName: name.trim() })}
          />
        </label>

        <Segmented
          label="Players"
          value={settings.playerCount}
          onChange={(playerCount) => update({ playerCount })}
          options={[
            { value: 2, label: '1 vs 1' },
            { value: 3, label: '3 players' },
            { value: 4, label: '2 vs 2', detail: 'teams' },
          ]}
        />
        <Segmented
          label="Computer"
          value={settings.difficulty}
          onChange={(difficulty) => update({ difficulty })}
          options={[
            { value: 'easy', label: 'Relaxed' },
            { value: 'normal', label: 'Clever' },
          ]}
        />
        <Segmented
          label="Play to"
          value={settings.targetScore}
          onChange={(targetScore) => update({ targetScore })}
          options={[
            { value: 11, label: '11', detail: 'classic' },
            { value: 21, label: '21', detail: 'long' },
          ]}
        />

        <button
          type="button"
          className={`button button--block button--large ${canContinue ? '' : 'button--primary'}`}
          onClick={() => {
            onSettingsChange({ ...settings, playerName: name.trim() });
            onPlay();
          }}
        >
          {canContinue ? 'New game' : 'Play'}
        </button>
        <div className="home__divider" role="separator">
          <span>or</span>
        </div>
        <button
          type="button"
          className="button button--block button--large button--friends"
          onClick={() => {
            onSettingsChange({ ...settings, playerName: name.trim() });
            onFriends();
          }}
        >
          👥 Play with friends online
        </button>
        <button type="button" className="button button--block button--ghost" onClick={onRules}>
          How to play
        </button>
      </div>
      <AnimatePresence>
        {showSettings && (
          <SettingsSheet
            onClose={() => setShowSettings(false)}
            onRules={() => {
              setShowSettings(false);
              onRules();
            }}
            onTutorial={() => {
              setShowSettings(false);
              onTutorial();
            }}
          />
        )}
      </AnimatePresence>
    </main>
  );
}
