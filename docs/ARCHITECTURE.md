# Architecture

Wren and the Silent Bells v0.18.0 is a classic-script web game split into folders.
There is no bundler and no framework: `index.html` loads plain `<script>` files in
order, exactly as the original single-file build did, so the game keeps working
from a static host and from `file://`.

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
    storage.js             offline-first persistence + save hydration
    net.js                 SpacetimeDB adapter with a local queue
    replay.js              recording, playback, Replay Theater
    timeattack.js          per-level and full-game Time Attack
    achievements.js        eight achievement categories
    stats.js               global statistics screen
    rankings.js            combined-score board + player profiles
    ui.js                  title/pause entries and connection panel
server/spacetimedb/        optional shared services (Rust module)
tools/                     build, static server, repo checks
tests/                     headless logic tests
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
| `sample()` | one gameplay frame: mode, level, time, score, position, enemies, shards |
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
`replay:shared`, `replay:watched`, `achievement`, `stats:changed`, `netstatus`,
`connectivity`.

## Persistence

* The arcade save relay (`WhimcadePlatform.post('whimcade:save')`) remains the
  canonical save mechanism and is mirrored into `localStorage` when the game is
  standalone.
* Feature data is namespaced under `watsb18:` and scoped per save profile
  (`p0:`, `p1:`, `p2:`), so three keepers never share timers, replays or stats.
* Every feature store is written through `window.WrenStore`, which degrades to an
  in-memory map when `localStorage` is unavailable (private mode, sandboxed frame).

## Offline first

No screen waits on the network. `WrenNet` chooses one of three modes:

* **local** — no endpoint configured. All screens read local data.
* **remote** — endpoint reachable. Writes go out immediately.
* **offline** — endpoint configured but failing. Writes are queued and retried on
  `online`, on the next screen open, or from the connection panel.

## Testability

Pure helpers (`Wren.scoreFor`, `Wren.breakdown`, replay share encode/decode,
formatting) live in `js/features/bridge.js` and are covered by `tests/logic.test.js`
using Node's `vm` with a minimal `window` shim. `tools/check.js` statically
verifies that every referenced local asset exists and every script parses.
