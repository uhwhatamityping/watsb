# Architecture

Wren and the Silent Bells v0.18.0 is a classic-script web game split into folders.
There is no bundler and no framework: `index.html` loads plain `<script>` files in
order, exactly as the original single-file build did. The build is served from
an HTTP(S) static host and connects to SpacetimeDB (Maincloud `watsb`) at boot.

```
index.html                 entry point, DOM, inline i18n catalogue
css/
  style.css                original game chrome (extracted unchanged)
  features.css             v0.18.0 overlays (replay, time attack, stats, ...)
js/
  boot.js                  creator flags + tuning from ?query
  platform.js              Whimcade platform kit (input, audio, save relay)
  music.js                 Whimcade music kit
  netkit.js                Whimcade room kit (co-op rooms)
  config.js                runtime config (SpacetimeDB URI, token)
  data/
    story.js               STORY / SPEAKER dialogue and names
    worlds.js              ICE / WORLDS palette and world definitions
    levels.js              LEVELS, generators, campaign splice
  assets.js                base64 sprites (window.ASSETS)
  game.js                  core engine (IIFE) + window.__game bridge
  download.js              standalone-source builder for the in-game viewer
  features/
    bridge.js              window.Wren helpers, overlays, scoring, share codes
    storage.js             server-backed state cache + save hydration
    net.js                 SpacetimeDB identity/account, friends, stats, save,
                           replay archive, reserved matches, in-memory retry
    savesync.js            debounced player-save pull/merge/upload + reconnect retry
    replay.js              recording, playback, Replay Theater
    timeattack.js          per-level and full-game Time Attack + global board
    achievements.js        eight achievement categories (stable unlock ids)
    shards.js              spendable chime-shard wallet and shard skin prices
    stats.js               global statistics screen
    rankings.js            combined-score board + player profiles
    ui.js                  title/pause entries and connection panel
server/spacetimedb/        SpacetimeDB shared services (TypeScript module)
tools/                     build, static server, repo checks, schema checker
tests/                     plain-Node logic/net tests, Vitest units, Playwright E2E
schemas/                   save, stats, replay and queue JSON Schemas
docs/                      this documentation set
dist/                      built single-file game (generated)
```

## Boot order

1. `boot.js` parses `?flags=`, tuning and creator options.
2. Platform, music and room kits install their globals.
3. The inline feature/tuning JSON blocks are read by `boot.js`.
4. Data modules define `window.WREN_DATA`.
5. `assets.js` defines `window.ASSETS`; `game.js` starts the engine.
6. `download.js` can rebuild a standalone file in the background.
7. `config.js` then the feature modules attach to the engine.

`game.js` is loaded **before** the feature modules. It publishes a bridge early
in the feature load order (`window.__game`, at the end of the engine IIFE), and
the feature modules only use that bridge. This keeps the engine independent of
any feature and means a missing feature script just disables its menu entry.

## Engine bridge (`window.__game`)

| Member | Purpose |
| --- | --- |
| `version` | `"0.18.0"` |
| `sample()` | one gameplay frame: mode, level, time, score, position, enemies, shard/heart/note masks |
| `progress()` | save summary: unlocked, cleared, notes, best, trials, slot |
| `levelInfo(i)` / `levelCode(i)` / `levelName(i)` / `levelCount()` | level metadata |
| `startMode(i, mode, opts)` | start Adventure / Trial / Time Attack / custom |
| `playReplay(rec)` / `stopReplay()` / `replayClock()` | replay playback |
| `exitToTitle()` / `setState(s)` / `setLives(n)` | flow control |
| `toast()` / `sound()` / `pause()` | presentation |
| `friends()` / `online()` / `difficulty()` | social + mode info |
| `saveNow()` / `applySave(data)` | persistence |

Everything else (DOM ids, draw calls, save internals) stays private to the
engine IIFE.

## Event bus

The engine emits `CustomEvent`s on `window`. Feature modules subscribe with
`Wren.on(name, fn)`; names are unprefixed there and become `wren:<name>`.

| Event | Detail |
| --- | --- |
| `levelstart` | level, mode |
| `storyclear` | level, mode, difficulty, time, score, shards, notes, deaths, stomps |
| `trialclear` | level, time, score, shards, notes, deaths, stomps |
| `death` | level, mode, time |
| `replayend` | replay id |

Features emit their own: `taclevel`, `taclear`, `tafinished`, `replay:recorded`,
`replay:shared`, `replay:watched`, `achievement`, `shards:changed`,
`shards:unlocked`, `stats:changed`, `netstatus`, `account`, `account:adopt`,
`connectivity`.

`shards.js` listens to `storyclear` and `trialclear` and keeps the best shard
count per campaign level in `shards:wallet`, so only newly found shards are
credited to the spendable balance. `game.js` reads `window.WrenShards` through
its shop bridge; the wallet is purely cosmetic and never changes gameplay.

`storage.js` emits `save` after mirroring a save locally; `savesync.js` listens
for it, queues a debounced upload and reports state through `save:status` and
`save:applied`. Shared save content is merged with `Wren.mergeSaves`, which
keeps monotonic campaign progress (levels, notes, best score, trial times,
custom levels) and takes preferences from the newer side.

## Persistence

* The arcade save relay (`WhimcadePlatform.post('whimcade:save')`) remains the
  engine's save call; `storage.js` mirrors it into the server-backed `save` key
  (`player_kv`) so `savesync.js` can upload the v2 envelope to `player_save`.
* Feature data is scoped per save profile (`p0:`, `p1:`, `p2:`), so three
  keepers never share timers, replays, stats or shard wallets. The usable shard
  balance is derived as earned minus spent; `shards:wallet` stores the
  per-level maxima, lifetime earned/spent totals and unlocked skin keys, and
  seeds from `stats.shardBest` on older saves.
* Every feature store is written through `window.WrenStore`, an in-memory cache
  hydrated from SpacetimeDB `player_kv` before boot. Writes update the cache and
  are sent to the authoritative server; there is no localStorage feature
  mirror.
* Only account keys live in `localStorage`: `watsb18:token`,
  `watsb18:identity`, `watsb18:accountName`, `watsb18:accountOptOut`,
  `watsb18:previousPlayerId` and `watsb18:playerId`. Shared friend ids are kept
  in `net:friends` in the server-backed store; there is no offline write queue
  (`WrenNet.queue()` returns `[]`).
* A guest SpacetimeDB identity is created on boot and bound to the existing
  save with `claim_player`; a sign-out sets an opt-out flag so boot does not
  recreate it until the player signs in again.
* `savesync.js` mirrors the v2 save envelope to the owner-only `player_save`
  table using versioned `submit_save` writes. Remote saves are pulled and
  merged on the title/intro screens, and edits made while the connection was
  down upload after reconnect when still in memory; sync state is stored under
  `save:sync`.

## Online-only behavior

The game boots only after the SpacetimeDB identity and `player_kv` state are
hydrated. `WrenNet` reports:

* **remote** — endpoint reachable. Reads and writes go through.
* **offline** — endpoint configured but failing, or no endpoint configured for a
  local test build. In-session changes stay in the in-memory cache, errors are
  surfaced in the Connection panel, and retry controls/`online` events attempt
  to reconnect. Reloading while offline cannot hydrate and returns to the
  loading error screen.

Identity is layered on top: `signed-out` waits for the player, `linking` is
transient, and `online`/`offline`/`error` describe the shared session.

## Testability

Pure helpers (`Wren.scoreFor`, `Wren.breakdown`, `Wren.rankScoreFrom`,
`Wren.taEligible`, `Wren.taTieRanks`, replay share encode/decode, best-run
comparison, identity normalisation, formatting) live in `js/features/bridge.js`
and are covered by `tests/logic.test.js` using Node's `vm` with a minimal
`window` shim. `tests/logic.test.js` also exercises the achievement category
map and the shard wallet, including `Wren.mergeSaves` (including the persisted
last-bell field). `tests/net.test.js` evaluates the adapter against a mocked
SpacetimeDB host to cover guest identity, claim/adopt, sign-out, state writes,
eligible Time Attack submission, global Time Attack pagination/ties, shared
friends filtering, aggregate world totals, shared replay archive
pagination/pickup timelines, stored player-save load/submit/conflict/merge/apply
and the reserved two-player match reducers/queries, plus network-failure
states. `tools/check.js` statically verifies that every referenced local asset
exists and every script parses. Vitest/jsdom tests cover the bridge overlay
behaviour and stats screen; `tests/e2e/smoke.spec.js` documents the browser
smoke flow.

Development tooling is documented in [`TOOLING.md`](TOOLING.md): Vitest + jsdom
for unit tests, Playwright for browser smoke tests (skipped on Termux/Android),
ESLint for deterministic-data/global/asset guardrails, and Ajv schema fixtures
for the save, replay and stats contracts (plus the legacy queue schema fixture).
None of it is loaded by the shipped game.
