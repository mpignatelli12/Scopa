import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { setSoundEnabled } from './sound.ts';

/** Player preferences, saved on this device. */
export interface Prefs {
  sound: boolean;
  /** Beginner hints: "can capture" dots and rule tips in the action bar. */
  hints: boolean;
  tutorialDone: boolean;
  /** The "add to home screen" tip was dismissed. */
  installTipDismissed: boolean;
}

const KEY = 'scopa.prefs.v1';
const DEFAULTS: Prefs = { sound: true, hints: true, tutorialDone: false, installTipDismissed: false };

function load(): Prefs {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) };
  } catch {
    return DEFAULTS;
  }
}

type PrefsContextValue = [Prefs, (patch: Partial<Prefs>) => void];
const PrefsContext = createContext<PrefsContextValue>([DEFAULTS, () => {}]);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(load);

  useEffect(() => setSoundEnabled(prefs.sound), [prefs.sound]);

  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Storage unavailable: keep the change for this session.
      }
      return next;
    });
  }, []);

  return <PrefsContext.Provider value={[prefs, update]}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): PrefsContextValue {
  return useContext(PrefsContext);
}
