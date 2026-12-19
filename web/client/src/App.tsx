import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { GameScreen } from './components/GameScreen.tsx';
import { HomeScreen } from './components/HomeScreen.tsx';
import { RulesSheet } from './components/RulesSheet.tsx';
import {
  clearSavedGame,
  createLocalGame,
  loadSavedGame,
  useLocalGame,
  type LocalSettings,
  type SavedLocalGame,
} from './game/useLocalGame.ts';

const SETTINGS_KEY = 'scopa.settings.v1';
const DEFAULT_SETTINGS: LocalSettings = { playerCount: 2, difficulty: 'normal', targetScore: 11, playerName: '' };

function loadSettings(): LocalSettings {
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<LocalSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

type Screen = { name: 'home' } | { name: 'game'; game: SavedLocalGame; id: number };

export function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const [showRules, setShowRules] = useState(false);

  const saveSettings = (next: LocalSettings) => {
    setSettings(next);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  };

  const startNewGame = (with_: LocalSettings = settings) => {
    clearSavedGame();
    setScreen({ name: 'game', game: createLocalGame(with_), id: Date.now() });
  };

  if (screen.name === 'game') {
    return (
      <LocalGame
        key={screen.id}
        game={screen.game}
        onHome={() => setScreen({ name: 'home' })}
        onPlayAgain={() => startNewGame(screen.game.settings)}
      />
    );
  }

  const saved = loadSavedGame();
  return (
    <>
      <HomeScreen
        settings={settings}
        canContinue={saved !== null}
        onSettingsChange={saveSettings}
        onPlay={() => startNewGame(loadSettings())}
        onContinue={() => saved && setScreen({ name: 'game', game: saved, id: Date.now() })}
        onRules={() => setShowRules(true)}
      />
      <AnimatePresence>{showRules && <RulesSheet onClose={() => setShowRules(false)} />}</AnimatePresence>
    </>
  );
}

function LocalGame({ game, onHome, onPlayAgain }: { game: SavedLocalGame; onHome: () => void; onPlayAgain: () => void }) {
  const controller = useLocalGame(game);
  return <GameScreen controller={controller} onHome={onHome} onPlayAgain={onPlayAgain} />;
}
