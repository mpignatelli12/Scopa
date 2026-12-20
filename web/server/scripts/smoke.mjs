// End-to-end check against a running server (default: `npm run dev` on :8787).
//
//   node scripts/smoke.mjs [baseUrl]
//
// 1. Two humans create/join a room over real WebSockets and play a full game,
//    with the guest disconnecting and reconnecting mid-game.
// 2. One human plays against a computer player driven by Durable Object alarms.

const BASE = process.argv[2] ?? 'http://localhost:8787';
const WS_BASE = BASE.replace(/^http/, 'ws');

const token = () => crypto.randomUUID().replaceAll('-', '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Minimal capture finder (same rules as the engine) to pick legal moves. */
function captures(card, table) {
  const same = table.filter((c) => c.rank === card.rank);
  if (same.length) return [[same[0]]];
  const out = [];
  const walk = (start, left, acc) => {
    if (left === 0) return out.push([...acc]);
    for (let i = start; i < table.length; i++) {
      if (table[i].rank <= left) walk(i + 1, left - table[i].rank, [...acc, table[i]]);
    }
  };
  walk(0, card.rank, []);
  return out;
}

class Client {
  constructor(name, tok = token()) {
    this.name = name;
    this.token = tok;
    this.state = null;
    this.errors = [];
    this.waiters = [];
  }
  async connect(code) {
    this.ws = new WebSocket(`${WS_BASE}/api/rooms/${code}/ws`);
    this.ws.addEventListener('message', (e) => {
      if (e.data === 'pong') return;
      const msg = JSON.parse(e.data);
      if (msg.type === 'error') this.errors.push(msg);
      else this.state = msg;
      this.waiters = this.waiters.filter((w) => !w());
    });
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.send({ type: 'hello', token: this.token, name: this.name });
    await this.until(() => this.state);
  }
  send(msg) {
    this.ws.send(JSON.stringify(msg));
  }
  until(predicate, timeout = 15000) {
    return new Promise((resolve, reject) => {
      if (predicate()) return resolve();
      const timer = setTimeout(() => reject(new Error(`${this.name}: timed out waiting`)), timeout);
      this.waiters.push(() => {
        if (!predicate()) return false;
        clearTimeout(timer);
        resolve();
        return true;
      });
    });
  }
  close() {
    this.ws.close();
  }
}

function assert(cond, message) {
  if (!cond) throw new Error(`Assertion failed: ${message}`);
}

async function createRoom(client, settings) {
  const res = await fetch(`${BASE}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: client.token, name: client.name, settings }),
  });
  assert(res.status === 201, `create room returned ${res.status}`);
  return (await res.json()).code;
}

/** Plays our turn if it's ours. Returns true if a move was sent. */
function playIfMyTurn(client) {
  const game = client.state?.game;
  if (!game || game.phase !== 'playing' || game.currentPlayer !== game.viewerSeat) return false;
  const card = game.players[game.viewerSeat].hand[0];
  const options = captures(card, game.table);
  client.send({ type: 'play', cardId: card.id, captureIds: (options[0] ?? []).map((c) => c.id) });
  return true;
}

async function twoHumans() {
  const host = new Client('Ann');
  let guest = new Client('Ben');
  const code = await createRoom(host, { playerCount: 2 });
  console.log(`  room ${code}`);

  const info = await (await fetch(`${BASE}/api/rooms/${code.toLowerCase()}`)).json();
  assert(info.code === code && info.openSeats === 2, 'room info before joining');

  await host.connect(code);
  await guest.connect(code);
  await host.until(() => host.state.room.seats.every(Boolean));
  assert(host.state.room.youAreHost && !guest.state.room.youAreHost, 'host flags');
  assert(!JSON.stringify(guest.state).includes(host.token), 'host token must not leak');

  guest.send({ type: 'start' });
  await guest.until(() => guest.errors.some((e) => e.code === 'not-host'));

  host.send({ type: 'start' });
  await host.until(() => host.state.game);
  const hostView = host.state.game;
  assert(hostView.players[1].hand === undefined, 'opponent hand hidden');

  // A compact fingerprint of the public game state, to know when both clients are in sync.
  const sync = (c) => {
    const g = c.state?.game;
    return g ? `${g.round}|${g.phase}|${g.currentPlayer}|${g.deckCount}|${g.table.map((x) => x.id)}` : '';
  };

  let moves = 0;
  let reconnected = false;
  while (true) {
    // Each client receives its update independently; wait until both have the latest.
    await guest.until(() => sync(guest) === sync(host));
    const game = host.state.game;
    if (game.phase === 'gameOver') break;
    if (game.phase === 'roundOver') {
      const round = game.round;
      guest.send({ type: 'nextRound' });
      await host.until(() => host.state.game.round > round);
      continue;
    }
    // Mid-game, drop the guest's connection and come back with the same token.
    if (!reconnected && moves === 7) {
      guest.close();
      await host.until(() => host.state.room.seats[1].connected === false);
      guest = new Client('Ben', guest.token);
      await guest.connect(code);
      assert(guest.state.room.yourSeat === 1 && guest.state.game.players[1].hand, 'guest got their seat and hand back');
      reconnected = true;
    }
    const before = JSON.stringify(host.state.game);
    const mover = game.currentPlayer === 0 ? host : guest;
    playIfMyTurn(mover);
    moves++;
    await host.until(() => JSON.stringify(host.state.game) !== before);
  }
  const final = host.state.game;
  console.log(`  ✓ full game: ${moves} moves, ${final.round} rounds, final ${final.sides.map((s) => s.score).join('–')}, reconnect ok`);
  assert(host.errors.length === 0 && guest.errors.filter((e) => e.code !== 'not-host').length === 0, 'no unexpected errors');

  host.send({ type: 'rematch' });
  await guest.until(() => guest.state.room.status === 'lobby' && guest.state.game === null);
  console.log('  ✓ rematch returns everyone to the lobby');
  host.close();
  guest.close();
}

async function versusBot() {
  const human = new Client('Cara');
  const code = await createRoom(human, { playerCount: 2, botDifficulty: 'easy' });
  await human.connect(code);
  human.send({ type: 'addBot', seat: 1 });
  await human.until(() => human.state.room.seats[1]?.isBot);
  human.send({ type: 'start' });
  await human.until(() => human.state.game);

  let botMoves = 0;
  let sawStaged = false;
  const started = Date.now();
  while (botMoves < 3) {
    const game = human.state.game;
    if (human.state.staged) sawStaged = true;
    if (game.phase !== 'playing') break;
    if (!playIfMyTurn(human)) {
      // Wait for the bot (alarms) to stage and then play its card.
      const round = game.round;
      const left = game.players[1].handCount + game.deckCount;
      await human.until(
        () => {
          if (human.state.staged) sawStaged = true;
          const g = human.state.game;
          return g.round !== round || g.players[1].handCount + g.deckCount < left || g.phase !== 'playing';
        },
        10000,
      );
      botMoves++;
    } else {
      await human.until(() => human.state.game.currentPlayer !== 0 || human.state.game.phase !== 'playing');
    }
  }
  assert(sawStaged, 'saw the bot stage a card before playing');
  console.log(`  ✓ bot played ${botMoves} moves via alarms in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  human.close();
}

console.log(`Smoke testing ${BASE}`);
const health = await fetch(`${BASE}/api/health`).then((r) => r.text()).catch(() => null);
if (health !== 'ok') {
  console.error('Server not reachable. Start it with: npm run dev -w @scopa/server');
  process.exit(1);
}
await twoHumans();
await versusBot();
const missing = await fetch(`${BASE}/api/rooms/ZZZZ`);
assert(missing.status === 404, 'unknown room is 404');
console.log('All smoke checks passed.');
await sleep(50);
process.exit(0);
