import { useEffect, useState } from 'react';
import { normalizeRoomCode, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, type RoomInfo } from '@scopa/engine';
import { ApiError, createRoom, getRoomInfo } from '../net/api.ts';
import { deviceToken } from '../net/identity.ts';
import { Segmented } from './Segmented.tsx';

interface Props {
  name: string;
  onNameChange: (name: string) => void;
  /** Prefilled from an invite link. */
  initialCode?: string;
  onEnterRoom: (code: string) => void;
  onBack: () => void;
}

/** Create a room or join one with a code. */
export function FriendsScreen({ name: savedName, onNameChange, initialCode, onEnterRoom, onBack }: Props) {
  const [name, setName] = useState(savedName);
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(2);
  const [code, setCode] = useState(initialCode ?? '');
  const [info, setInfo] = useState<RoomInfo | null | 'missing'>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedName = name.trim();
  const validCode = normalizeRoomCode(code);

  // Look the room up as soon as a full code is typed, to show who's in it.
  useEffect(() => {
    setInfo(null);
    if (!validCode) return;
    let cancelled = false;
    getRoomInfo(validCode)
      .then((result) => !cancelled && setInfo(result ?? 'missing'))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [validCode]);

  const requireName = () => {
    if (trimmedName) {
      onNameChange(trimmedName);
      return true;
    }
    setError('Enter your name so your friends know who you are.');
    return false;
  };

  const create = async () => {
    if (!requireName()) return;
    setBusy(true);
    setError(null);
    try {
      onEnterRoom(await createRoom(deviceToken(), trimmedName, { playerCount }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create a room.');
    } finally {
      setBusy(false);
    }
  };

  const join = () => {
    if (!requireName() || !validCode) return;
    if (info === 'missing') {
      setError(`There's no room with the code ${validCode}.`);
      return;
    }
    onEnterRoom(validCode);
  };

  return (
    <main className="screen">
      <header className="screen__header">
        <button type="button" className="icon-button" onClick={onBack} aria-label="Back">
          ←
        </button>
        <h1>Play with friends</h1>
      </header>

      <div className="home__panel">
        <label className="field">
          <span>Your name</span>
          <input
            value={name}
            maxLength={16}
            placeholder="e.g. Nonna"
            autoComplete="nickname"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => trimmedName && onNameChange(trimmedName)}
          />
        </label>
      </div>

      <section className="home__panel">
        <h2 className="panel-title">Join a room</h2>
        <p className="panel-text">Enter the 4-character code your friend shared.</p>
        <form
          className="join-row"
          onSubmit={(e) => {
            e.preventDefault();
            join();
          }}
        >
          <input
            className="code-input"
            value={code}
            inputMode="text"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder="ABCD"
            aria-label="Room code"
            maxLength={ROOM_CODE_LENGTH}
            onChange={(e) =>
              setCode(
                e.target.value
                  .toUpperCase()
                  .split('')
                  .filter((ch) => ROOM_CODE_ALPHABET.includes(ch))
                  .join(''),
              )
            }
          />
          <button type="submit" className="button button--primary" disabled={!validCode || busy}>
            Join
          </button>
        </form>
        {info && info !== 'missing' && (
          <p className="panel-text room-preview">
            {info.players.length > 0 ? info.players.map((p) => p.name).join(', ') : 'Empty room'} ·{' '}
            {info.status === 'playing'
              ? 'game in progress (you can watch, or rejoin your seat)'
              : info.openSeats === 1
                ? '1 open seat'
                : `${info.openSeats} open seats`}
          </p>
        )}
        {info === 'missing' && <p className="panel-text panel-text--error">No room with that code.</p>}
      </section>

      <section className="home__panel">
        <h2 className="panel-title">Create a room</h2>
        <Segmented
          label="Players"
          value={playerCount}
          onChange={setPlayerCount}
          options={[
            { value: 2, label: '1 vs 1' },
            { value: 3, label: '3 players' },
            { value: 4, label: '2 vs 2', detail: 'teams' },
          ]}
        />
        <p className="panel-text">You'll get a code and a link to send. Empty seats can be filled by the computer.</p>
        <button type="button" className="button button--primary button--block button--large" onClick={create} disabled={busy}>
          {busy ? 'Creating…' : 'Create room'}
        </button>
      </section>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
