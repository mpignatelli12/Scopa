# Scopa — Project Plan

A modern, free, cross-platform take on the classic Italian card game.
Friends play together from separate devices (browser, iPhone, Mac) with no paid services.

## Goals

- **Free, start to finish.** Free hosting, no accounts, no paid APIs.
- **Easy to pick up.** Newcomers should be able to play a full game without reading the rules first.
- **Modern and fun.** Clean visuals, satisfying animations, a big moment when you score a *scopa*.
- **Real multiplayer.** Separate clients, private hands, nobody can cheat by inspecting the app.

## Architecture

```
 Browser / iPhone PWA     SwiftUI app (iPhone + Mac)     Friend's device
          \                         |                         /
           \------------------ WebSocket ---------------------/
                                    |
                     Cloudflare Worker (free tier)
                                    |
                 Durable Object per room ("Room ABCD")
                   - owns the authoritative GameState
                   - runs the shared rules engine
                   - sends each player a redacted view
```

| Piece | Tech | Hosting |
|---|---|---|
| Rules engine | TypeScript, no dependencies, pure functions | shared by server + web client |
| Multiplayer server | Cloudflare Workers + Durable Objects (WebSockets) | Cloudflare free plan |
| Web client | React + Vite, installable PWA | Served by the same Cloudflare Worker (static assets are free) |
| Native client | SwiftUI multiplatform (iOS + macOS) | runs locally for free; App Store optional ($99/yr) |

**Key principles**

1. The server is the only source of truth. Clients send *intents* (`play card X capturing Y,Z`), never state.
2. The engine is pure: `applyMove(state, move) → { state, events } | error`. Deterministic, seedable shuffle → easy to test and replay.
3. `viewFor(state, seat)` strips hidden information (other hands, deck order) before anything leaves the server.
4. Rooms are joined by short codes. Players get a random ID saved on-device for reconnecting. No sign-up.

## Repository layout

```
/PLAN.md
/web/                     npm workspaces
  engine/                 rules engine + tests (Phase 1)
  client/                 React web app (Phase 2, 4, 5)
  server/                 Cloudflare Worker + Durable Object (Phase 3)
/Scopa/, Scopa.xcodeproj  SwiftUI app (Phase 6)
```

## Design direction ("modern take on the classic")

- **Tap a card, see your options.** Selecting a hand card highlights every capture it can make. If there is only one, it plays immediately; if several, tap the group you want. No mental arithmetic required.
- **Never an illegal move.** The UI only offers legal plays; the "must take the matching card" rule is enforced, not memorized.
- **Live scoreboard that teaches.** A compact tracker shows who is currently leading each category (cards, coins, settebello, primiera, scope), so new players learn what matters as they play.
- **Juice.** Cards fly to capture piles, the table reflows smoothly, *SCOPA!* gets a celebratory burst and haptic on iPhone.
- **Readable cards.** Original, bold card designs with big rank numerals and custom suit icons (coins, cups, swords, clubs) — legible on a phone, still evocative of Italian decks.
- **Onboarding.** A short interactive tutorial hand, a hint button, and a "How scoring works" sheet.
- Light/dark themes, responsive layout from phone to desktop, accessible labels.

## Rules implemented (traditional Scopa)

- 40-card Italian deck, ranks 1–10 (Fante = 8, Cavallo = 9, Re = 10).
- 4 cards face up on the table (redeal if 3+ kings), 3 cards to each player; re-deal 3 each when hands run out.
- Play one card per turn:
  - If a table card has the same rank, you **must** capture one of those (not a sum).
  - Otherwise you may capture any combination of table cards whose ranks sum to your card.
  - If you cannot capture, your card stays on the table. You cannot drop a card that could capture.
- Clearing the table = **scopa** (+1), except on the very last play of the round.
- At the end of the round, cards left on the table go to the last player who captured.
- Round scoring: most cards (+1), most coins (+1), settebello / 7 of coins (+1), primiera (+1), each scopa (+1). Ties in a category score nothing.
- Primiera values: 7 = 21, 6 = 18, A = 16, 5 = 15, 4 = 14, 3 = 13, 2 = 12, face cards = 10. Best card per suit; a side missing a suit cannot win primiera.
- First to 11 (configurable). If several sides pass the target in the same round, the highest score wins; an exact tie plays another round.
- Player counts: 2 (1v1), 3 (free-for-all), 4 (2v2 teams, partners sit opposite).

## Running it locally

From the `web/` folder (Node 20+):

```
npm install
npm run dev:server   # multiplayer server on :8787 (local Cloudflare runtime, no account needed)
npm run dev          # web app on :5173 — open the "Network" URL on your phone (same Wi-Fi)
npm test             # engine + server unit tests
npm run smoke -w @scopa/server   # end-to-end check against the running server
```

## Phases

### Phase 1 — Rules engine ✅ done (`cd web && npm test`)
- [x] Card/deck model with stable IDs (`coins-7`), seedable shuffle
- [x] Dealing for 2/3/4 players, team mapping, dealer rotation
- [x] Legal capture finder (forced single-card match, sum combinations)
- [x] `applyMove` with scopa detection, last-capturer sweep, re-dealing
- [x] Round scoring incl. primiera, game end / tie-break
- [x] `viewFor` redaction for multiplayer
- [x] Computer opponent (easy / normal)
- [x] Unit tests for every rule

### Phase 2 — Single-player web app ✅ done (`cd web && npm run dev`)
- [x] Vite + React scaffold in `web/client`, sharing the engine
- [x] Card components + original suit artwork (SVG)
- [x] Table, hands, capture-option highlighting, animations (cards fly between hand, table and piles)
- [x] Round summary and game-over screens, live category tracker
- [x] Play vs. computer (1v1, 3 players, 2v2), difficulty picker, autosave/continue
- [x] Rules sheet, contextual tips, hint button, keyboard shortcuts (1–3, Enter, Esc)
- [ ] Interactive guided tutorial hand (moved to Phase 5)

The board talks to a `GameController` interface (`web/client/src/game/controller.ts`), so the
multiplayer client in Phase 4 can reuse the whole UI.

### Phase 3 — Multiplayer server ✅ done (`npm run dev:server`, then `npm run smoke -w @scopa/server`)
- [x] Cloudflare Worker + SQLite-backed Durable Object per room, WebSocket Hibernation API
- [x] Create (`POST /api/rooms`) / look up (`GET /api/rooms/:code`) / connect (`/api/rooms/:code/ws`)
- [x] Seating, seat switching (pick teams), host controls, bots, start, rematch → lobby
- [x] Protocol in `web/engine/src/protocol.ts` (`hello`, `play`, `nextRound`, … → `state`, `error`)
- [x] Moves validated by the engine; each player gets a redacted view; tokens never leave the server
- [x] Reconnect with the device token; host can hand a disconnected seat to a bot (owner can reclaim it)
- [x] Computer players paced with Durable Object alarms; rooms delete themselves after 12 h idle
- [x] Unit tests for room logic + end-to-end smoke test over real WebSockets

### Phase 4 — Multiplayer client ✅ done
- [x] Home → Play with friends → Create / Join (live room preview) → Lobby → Game
- [x] Lobby: big room code, copy / native share sheet, team seating for 2v2, host settings, add/remove computers
- [x] Shareable invite links (`/r/ABCD`), browser back/forward support
- [x] Auto-reconnect with backoff, instant reconnect when the app returns to the foreground, keep-alive pings
- [x] In-game: room code, reconnecting banner, offline opponents, host can let the computer take an offline seat
- [x] Spectators, host-driven rematch, hand locks while a move is in flight (no double plays)

### Phase 5 — Polish and ship the web app ✅ built (deploy waiting on a Cloudflare login)
- [x] Interactive guided tutorial: a scripted hand against "Nonna" that teaches matching, adding up, and a scopa
- [x] Synthesized sound effects (no audio files), settings sheet: sound, beginner hints, rules, replay tutorial
- [x] PWA: manifest, icons, "Add to Home Screen" tip (iOS) / install button (Android, desktop)
- [x] Service worker: the app opens and single-player works offline; multiplayer always uses the live server
- [x] One Cloudflare Worker serves both the web app (free, unlimited static files) and the multiplayer API
- [ ] Deploy: `npx wrangler login` once, then `npm run deploy` from `web/` → `https://scopa.<you>.workers.dev`
- [ ] Playtest with friends, fix rough edges

### Phase 6 — SwiftUI app (iPhone + Mac) ✅ built (try it on your iPhone: pick your team under Signing & Capabilities)
- [x] Replaced the old GameKit/SpriteKit code (kept on the `legacy-gamekit` branch) with one SwiftUI app for iPhone, iPad and Mac
- [x] Engine ported to Swift (`Scopa/Engine/`); `npm run fixtures` (in `web/`) exports games from the TS engine and `ScopaTests` replays them move for move
- [x] Every web screen: home, vs computer (autosaved), guided tutorial, rules, settings, round summary
- [x] Online rooms via `URLSessionWebSocketTask` against the same server — app, Mac and web players share rooms
- [x] Native touches: haptics, synthesized sounds, card animations, Liquid Glass buttons, Mac keyboard shortcuts
- [ ] Optional later: TestFlight / App Store (requires Apple Developer Program, $99/yr)
