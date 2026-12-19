import { useEffect, useState } from 'react';
import { usePrefs } from '../prefs.tsx';
import { canPromptInstall, isInstalled, isIosSafari, onInstallAvailabilityChange, promptInstall } from '../pwa.ts';

/** Suggests installing Scopa on the home screen (works offline, opens full screen). */
export function InstallTip() {
  const [prefs, update] = usePrefs();
  const [promptable, setPromptable] = useState(canPromptInstall);

  useEffect(() => onInstallAvailabilityChange(() => setPromptable(canPromptInstall())), []);

  if (prefs.installTipDismissed || isInstalled()) return null;
  const ios = isIosSafari();
  if (!promptable && !ios) return null;

  return (
    <div className="install-tip" role="note">
      <span className="install-tip__icon" aria-hidden="true">
        📲
      </span>
      <span className="install-tip__text">
        {promptable ? (
          <>Install Scopa for full-screen play — single player works offline too.</>
        ) : (
          <>
            Add Scopa to your Home Screen: tap <b>Share</b> <span aria-hidden="true">(⬆︎)</span> then{' '}
            <b>Add to Home Screen</b>.
          </>
        )}
      </span>
      {promptable && (
        <button type="button" className="chip-button" onClick={() => void promptInstall()}>
          Install
        </button>
      )}
      <button
        type="button"
        className="icon-button icon-button--small"
        aria-label="Dismiss"
        onClick={() => update({ installTipDismissed: true })}
      >
        ✕
      </button>
    </div>
  );
}
