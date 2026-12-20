import { usePrefs } from '../prefs.tsx';
import { sounds } from '../sound.ts';
import { Modal } from './Modal.tsx';

function Toggle({ label, detail, checked, onChange }: { label: string; detail: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span className="toggle__text">
        <span className="toggle__label">{label}</span>
        <small>{detail}</small>
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle__track" aria-hidden="true">
        <span className="toggle__thumb" />
      </span>
    </label>
  );
}

export function SettingsSheet({
  onClose,
  onRules,
  onTutorial,
}: {
  onClose: () => void;
  onRules: () => void;
  /** Omitted when the tutorial can't be started from here (e.g. mid-game). */
  onTutorial?: () => void;
}) {
  const [prefs, update] = usePrefs();
  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="settings">
        <Toggle
          label="Sound effects"
          detail="Card sounds, captures and scopa fanfare"
          checked={prefs.sound}
          onChange={(sound) => {
            update({ sound });
            if (sound) setTimeout(() => sounds.capture(2), 50);
          }}
        />
        <Toggle
          label="Beginner hints"
          detail="Green dots on cards that can capture, plus rule tips"
          checked={prefs.hints}
          onChange={(hints) => update({ hints })}
        />
        <div className="settings__links">
          <button type="button" className="button button--block" onClick={onRules}>
            How to play
          </button>
          {onTutorial && (
            <button type="button" className="button button--block" onClick={onTutorial}>
              Play the tutorial
            </button>
          )}
        </div>
        <p className="settings__about">
          Free to play — no ads, no accounts. Card designs and sounds are original to this app.
        </p>
      </div>
    </Modal>
  );
}
