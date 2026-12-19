import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM_SETTINGS, findCaptures, type PlayerView, type RoomSettings } from '@scopa/engine';
import { BOT_STAGE_MS, BOT_THINK_MS, ROOM_TTL_MS, RoomCore, sanitizeName, type Result } from '../src/roomCore.ts';
import { parseClientMessage } from '../src/messages.ts';

const HOST = 'host-token-aaaaaaaaaaaa';
const GUEST = 'guest-token-bbbbbbbbbbb';
const THIRD = 'third-token-ccccccccccc';
const T0 = 1_000_000;

function room(settings: Partial<RoomSettings> = {}) {
  const core = RoomCore.create('ABCD', HOST, 'Host', { ...DEFAULT_ROOM_SETTINGS, ...settings }, T0);
  core.join(HOST, 'Host', T0);
  return core;
}

function expectOk(result: Result) {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error} ${result.detail ?? ''}`);
  return result;
}

/** Picks any legal move from a player's own (redacted) view. */
function anyMove(view: PlayerView) {
  const card = view.players[view.viewerSeat!]!.hand![0]!;
  const options = findCaptures(card, view.table);
  return { cardId: card.id, captureIds: options[0]?.map((c) => c.id) ?? [] };
}

describe('lobby', () => {
  it('seats the host and then guests in order', () => {
    const core = room();
    core.join(GUEST, 'Guest', T0);
    expect(core.seatOf(HOST)).toBe(0);
    expect(core.seatOf(GUEST)).toBe(1);
    const view = core.roomView(GUEST, new Set([HOST, GUEST]));
    expect(view.yourSeat).toBe(1);
    expect(view.youAreHost).toBe(false);
    expect(view.seats[0]).toMatchObject({ name: 'Host', isHost: true, connected: true, isYou: false });
  });

  it('makes late arrivals spectators when the room is full', () => {
    const core = room();
    core.join(GUEST, 'Guest', T0);
    core.join(THIRD, 'Third', T0);
    expect(core.seatOf(THIRD)).toBeNull();
    expect(core.roomView(THIRD, new Set([HOST, GUEST, THIRD])).spectators).toBe(1);
  });

  it('never exposes tokens', () => {
    const core = room();
    core.join(GUEST, 'Guest', T0);
    const json = JSON.stringify(core.roomView(GUEST, new Set([HOST, GUEST])));
    expect(json).not.toContain(HOST);
    expect(json).not.toContain(GUEST);
  });

  it('only lets the host change settings, add bots and start', () => {
    const core = room();
    core.join(GUEST, 'Guest', T0);
    expect(core.handle(GUEST, { type: 'setSettings', settings: { targetScore: 21 } }, T0)).toMatchObject({ error: 'not-host' });
    expect(core.handle(GUEST, { type: 'start' }, T0)).toMatchObject({ error: 'not-host' });
    expectOk(core.handle(HOST, { type: 'setSettings', settings: { targetScore: 21 } }, T0));
    expect(core.data.settings.targetScore).toBe(21);
  });

  it('rejects invalid settings', () => {
    const core = room();
    expect(core.handle(HOST, { type: 'setSettings', settings: { playerCount: 5 as 4 } }, T0)).toMatchObject({ error: 'invalid-settings' });
    expect(core.handle(HOST, { type: 'setSettings', settings: { targetScore: 1000 } }, T0)).toMatchObject({ error: 'invalid-settings' });
  });

  it('resizes the table, keeping humans and dropping bots', () => {
    const core = room({ playerCount: 4 });
    core.join(GUEST, 'Guest', T0);
    expectOk(core.handle(HOST, { type: 'addBot', seat: 2 }, T0));
    expectOk(core.handle(HOST, { type: 'setSettings', settings: { playerCount: 2 } }, T0));
    expect(core.data.seats.map((s) => s?.name ?? null)).toEqual(['Host', 'Guest']);
  });

  it('refuses to shrink below the number of humans', () => {
    const core = room({ playerCount: 3 });
    core.join(GUEST, 'Guest', T0);
    core.join(THIRD, 'Third', T0);
    expect(core.handle(HOST, { type: 'setSettings', settings: { playerCount: 2 } }, T0)).toMatchObject({ error: 'too-many-players' });
  });

  it('lets players switch to an open seat (e.g. to pick a team)', () => {
    const core = room({ playerCount: 4 });
    core.join(GUEST, 'Guest', T0);
    expectOk(core.handle(GUEST, { type: 'takeSeat', seat: 2 }, T0));
    expect(core.seatOf(GUEST)).toBe(2);
    expect(core.data.seats[1]).toBeNull();
    expect(core.handle(GUEST, { type: 'takeSeat', seat: 0 }, T0)).toMatchObject({ error: 'seat-taken' });
  });

  it('lets a spectator take a seat that opens up', () => {
    const core = room();
    core.join(GUEST, 'Guest', T0);
    core.join(THIRD, 'Third', T0);
    expectOk(core.handle(GUEST, { type: 'leave' }, T0));
    expectOk(core.handle(THIRD, { type: 'takeSeat', seat: 1 }, T0));
    expect(core.data.seats[1]).toMatchObject({ name: 'Third' });
  });

  it('only lets the host remove other players', () => {
    const core = room();
    core.join(GUEST, 'Guest', T0);
    expect(core.handle(GUEST, { type: 'clearSeat', seat: 0 }, T0)).toMatchObject({ error: 'not-host' });
    expectOk(core.handle(HOST, { type: 'clearSeat', seat: 1 }, T0));
    expect(core.seatOf(GUEST)).toBeNull();
  });

  it('needs every seat filled to start', () => {
    const core = room();
    expect(core.handle(HOST, { type: 'start' }, T0)).toMatchObject({ error: 'seats-not-filled' });
    expectOk(core.handle(HOST, { type: 'addBot', seat: 1 }, T0));
    expectOk(core.handle(HOST, { type: 'start' }, T0));
    expect(core.data.status).toBe('playing');
  });

  it('hands host duties to another player when the host leaves', () => {
    const core = room();
    core.join(GUEST, 'Guest', T0);
    expectOk(core.handle(HOST, { type: 'leave' }, T0));
    expect(core.isHost(GUEST)).toBe(true);
  });
});

describe('playing', () => {
  function started() {
    const core = room();
    core.join(GUEST, 'Guest', T0);
    expectOk(core.handle(HOST, { type: 'start' }, T0));
    return core;
  }

  it('gives each player only their own hand, with seat-based ids', () => {
    const core = started();
    const view = core.gameView(HOST)!;
    expect(view.viewerSeat).toBe(0);
    expect(view.players[0]!.hand).toHaveLength(3);
    expect(view.players[1]!.hand).toBeUndefined();
    expect(view.players.map((p) => p.id)).toEqual(['seat-0', 'seat-1']);
    expect(JSON.stringify(view)).not.toContain('seed');
  });

  it('applies moves from the right player and rejects others', () => {
    const core = started();
    const current = core.data.game!.currentPlayer;
    const [mover, waiter] = current === 0 ? [HOST, GUEST] : [GUEST, HOST];
    const move = anyMove(core.gameView(mover)!);
    expect(core.handle(waiter, { type: 'play', ...move }, T0)).toMatchObject({ error: 'move-rejected', detail: 'not-your-turn' });
    const result = expectOk(core.handle(mover, { type: 'play', ...move }, T0));
    expect(result.events[0]).toMatchObject({ type: 'played' });
  });

  it('does not let spectators play', () => {
    const core = started();
    core.join(THIRD, 'Third', T0);
    expect(core.handle(THIRD, { type: 'play', cardId: 'coins-1', captureIds: [] }, T0)).toMatchObject({ error: 'not-seated' });
  });

  it('reconnects a returning player to their seat', () => {
    const core = started();
    core.join(GUEST, 'Guest 2', T0 + 5);
    expect(core.seatOf(GUEST)).toBe(1);
    expect(core.gameView(GUEST)!.players[1]!.name).toBe('Guest 2');
  });

  it('lets the host replace a disconnected player with a bot, who can later reclaim the seat', () => {
    const core = started();
    expect(core.handle(HOST, { type: 'replaceWithBot', seat: 1 }, T0, new Set([HOST, GUEST]))).toMatchObject({
      error: 'player-connected',
    });
    expectOk(core.handle(HOST, { type: 'replaceWithBot', seat: 1 }, T0, new Set([HOST])));
    expect(core.data.seats[1]!.isBot).toBe(true);
    expect(core.seatOf(GUEST)).toBeNull();
    core.join(GUEST, 'Guest', T0 + 10);
    expect(core.data.seats[1]!.isBot).toBe(false);
    expect(core.seatOf(GUEST)).toBe(1);
  });

  it('plays a whole game between two humans, then returns to the lobby on rematch', () => {
    const core = started();
    let now = T0;
    for (let step = 0; step < 2000 && core.data.game!.phase !== 'gameOver'; step++) {
      now += 10;
      const game = core.data.game!;
      if (game.phase === 'roundOver') {
        expectOk(core.handle(GUEST, { type: 'nextRound' }, now));
        continue;
      }
      const token = game.currentPlayer === 0 ? HOST : GUEST;
      expectOk(core.handle(token, { type: 'play', ...anyMove(core.gameView(token)!) }, now));
    }
    expect(core.data.game!.phase).toBe('gameOver');
    expect(core.handle(GUEST, { type: 'rematch' }, now)).toMatchObject({ error: 'not-host' });
    expectOk(core.handle(HOST, { type: 'rematch' }, now));
    expect(core.data.status).toBe('lobby');
    expect(core.data.seats.map((s) => s?.name)).toEqual(['Host', 'Guest']);
  });
});

describe('computer players', () => {
  it('think, show their card, then play it — on schedule', () => {
    const core = room();
    expectOk(core.handle(HOST, { type: 'addBot', seat: 1 }, T0));
    // Make the bot move first.
    expectOk(core.handle(HOST, { type: 'start' }, T0));
    let now = T0;
    if (core.data.game!.currentPlayer === 0) {
      expectOk(core.handle(HOST, { type: 'play', ...anyMove(core.gameView(HOST)!) }, now));
    }
    expect(core.data.botDueAt).toBe(now + BOT_THINK_MS);
    expect(core.tick(now + BOT_THINK_MS - 1)).toBeNull();

    now += BOT_THINK_MS;
    expectOk(core.tick(now)!);
    expect(core.data.staged?.seat).toBe(1);
    expect(core.data.botDueAt).toBe(now + BOT_STAGE_MS);

    now += BOT_STAGE_MS;
    const result = expectOk(core.tick(now)!);
    expect(result.events[0]).toMatchObject({ type: 'played', seat: 1 });
    expect(core.data.staged).toBeNull();
    expect(core.data.game!.currentPlayer).toBe(0);
  });

  it('play a complete 2v2 game with one human', () => {
    const core = room({ playerCount: 4 });
    for (const seat of [1, 2, 3]) expectOk(core.handle(HOST, { type: 'addBot', seat }, T0));
    expect(new Set(core.data.seats.map((s) => s!.name)).size).toBe(4);
    expectOk(core.handle(HOST, { type: 'start' }, T0));
    let now = T0;
    for (let step = 0; step < 10_000 && core.data.game!.phase !== 'gameOver'; step++) {
      now += 1000;
      const game = core.data.game!;
      if (game.phase === 'roundOver') expectOk(core.handle(HOST, { type: 'nextRound' }, now));
      else if (game.currentPlayer === 0 && !core.data.staged) {
        expectOk(core.handle(HOST, { type: 'play', ...anyMove(core.gameView(HOST)!) }, now));
      } else core.tick(now);
    }
    expect(core.data.game!.phase).toBe('gameOver');
  });
});

describe('expiry', () => {
  it('expires after a long idle period and schedules a wake-up for it', () => {
    const core = room();
    expect(core.nextWakeAt()).toBe(T0 + ROOM_TTL_MS);
    expect(core.isExpired(T0 + ROOM_TTL_MS - 1)).toBe(false);
    expect(core.isExpired(T0 + ROOM_TTL_MS)).toBe(true);
  });
});

describe('message parsing', () => {
  it('accepts well-formed messages', () => {
    expect(parseClientMessage(JSON.stringify({ type: 'hello', token: HOST, name: 'Ann' }))).toEqual({
      type: 'hello',
      token: HOST,
      name: 'Ann',
    });
    expect(parseClientMessage('{"type":"play","cardId":"coins-7","captureIds":["cups-7"]}')).toEqual({
      type: 'play',
      cardId: 'coins-7',
      captureIds: ['cups-7'],
    });
  });

  it('rejects junk', () => {
    expect(parseClientMessage('not json')).toBeNull();
    expect(parseClientMessage('{"type":"hello","token":"short","name":"x"}')).toBeNull();
    expect(parseClientMessage('{"type":"takeSeat","seat":9}')).toBeNull();
    expect(parseClientMessage('{"type":"play","cardId":"coins-7","captureIds":"nope"}')).toBeNull();
    expect(parseClientMessage('{"type":"selfDestruct"}')).toBeNull();
    expect(parseClientMessage('x'.repeat(5000))).toBeNull();
  });

  it('sanitizes names', () => {
    expect(sanitizeName('  Ann\u0000  Marie  ')).toBe('Ann Marie');
    expect(sanitizeName('a'.repeat(40))).toHaveLength(16);
    expect(sanitizeName('   ')).toBe('Player');
    expect(sanitizeName(42)).toBe('Player');
  });
});
