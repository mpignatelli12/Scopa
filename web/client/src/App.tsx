import { useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { normalizeRoomCode } from '@scopa/engine';
import { FriendsScreen } from './components/FriendsScreen.tsx';
import { GameScreen } from './components/GameScreen.tsx';
import { HomeScreen } from './components/HomeScreen.tsx';
import { RoomScreen } from './components/RoomScreen.tsx';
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

type Screen =
  | { name: 'home' }
  | { name: 'game'; game: SavedLocalGame; id: number }
  | { name: 'friends'; code?: string }
  | { name: 'room'; code: string };

/** Invite links look like /r/ABCD. */
function roomCodeFromPath(): string | null {
  const match = /^\/r\/([^/]+)\/?$/.exec(location.pathname);
  return match ? normalizeRoomCode(decodeURIComponent(match[1] ?? '')) : null;
}

function screenFromUrl(settings: LocalSettings): Screen {
  const code = roomCodeFromPath();
  if (!code) return { name: 'home' };
  // Newcomers following a link pick a name first.
  return settings.playerName ? { name: 'room', code } : { name: 'friends', code };
}

export function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [screen, setScreen] = useState<Screen>(() => screenFromUrl(loadSettings()));
  const [showRules, setShowRules] = useState(false);

  // Keep the browser's back/forward buttons in sync with room links.
  useEffect(() => {
    const onPop = () => setScreen(screenFromUrl(loadSettings()));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const saveSettings = (next: LocalSettings) => {
    setSettings(next);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  };

  const goHome = () => {
    if (location.pathname !== '/') history.pushState(null, '', '/');
    setScreen({ name: 'home' });
  };

  const enterRoom = (code: string) => {
    if (location.pathname !== `/r/${code}`) history.pushState(null, '', `/r/${code}`);
    setScreen({ name: 'room', code });
  };

  const startNewGame = (with_: LocalSettings = settings) => {
    clearSavedGame();
    setScreen({ name: 'game', game: createLocalGame(with_), id: Date.now() });
  };

  switch (screen.name) {
    case 'game':
      return (
        <LocalGame
          key={screen.id}
          game={screen.game}
          onHome={goHome}
          onPlayAgain={() => startNewGame(screen.game.settings)}
        />
      );
    case 'friends':
      return (
        <FriendsScreen
          name={settings.playerName}
          initialCode={screen.code}
          onNameChange={(playerName) => saveSettings({ ...loadSettings(), playerName })}
          onEnterRoom={enterRoom}
          onBack={goHome}
        />
      );
    case 'room':
      return <RoomScreen key={screen.code} code={screen.code} name={settings.playerName || 'Player'} onExit={goHome} />;
    case 'home': {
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
            onFriends={() => setScreen({ name: 'friends' })}
          />
          <AnimatePresence>{showRules && <RulesSheet onClose={() => setShowRules(false)} />}</AnimatePresence>
        </>
      );
    }
  }
}

function LocalGame({ game, onHome, onPlayAgain }: { game: SavedLocalGame; onHome: () => void; onPlayAgain: () => void }) {
  const controller = useLocalGame(game);
  return <GameScreen controller={controller} onHome={onHome} onPlayAgain={onPlayAgain} />;
}
