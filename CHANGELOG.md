# Changelog

All notable changes to Wren and the Silent Bells. The game is versioned in
`index.html` (`#whimcade-version`) and `window.__game.version`.

## 0.18.0 — The Lantern Archive

### Added

* **Project split.** The single 2.3 MB `game.html` is now an `index.html` entry
  point plus `css/`, `js/data/`, `js/`, `js/features/`, `server/`, `docs/`,
  `tools/`, `tests/` and `dist/`. Classic scripts and the original IIFE are
  preserved, so behaviour and save compatibility are unchanged.
* **Replay Theater.** Finished runs are recorded at 20 Hz and can be watched
  on the real level, shared as a compact `#replay=` link, imported from a code,
  or submitted to the backend. Recording supports three modes — every run,
  best runs only, and manual arm/stop — and the newest 12 replays are kept per
  save profile.
* **Time Attack.** Per-level races and a full-game run across all fifteen
  campaign levels, with gold/silver/bronze medal times, personal records and
  recent-run history.
* **Global Time Attack leaderboard.** Eligible Time Attack records submit to
  the shared board; the board filters per level or full game, paginates, gives
  tied times the same competition rank, and falls back to the device’s records
  when the network is unavailable. The server rejects ineligible modes/levels,
  out-of-range times and forged ownership, and keeps each keeper’s fastest run.
* **Global statistics.** Levels cleared, bells, silver notes, chime shards, best
  score, worlds visited, playtime, deaths, stomps, replays, achievements, Time
  Attack records and completion percentage. Counters are progress-safe. The
  shared totals view displays total players, total levels completed, total
  playtime, total achievements unlocked, average full-game completion time and
  total collectibles found (notes plus shards).
* **Spendable chime shards.** Shards collected in campaign levels and Echo
  Trials fill a per-profile wallet (only new shards per level count). The
  wardrobe shop shows the balance and lets players spend shards to unlock hero
  skins and looks; existing saves seed the wallet from their recorded shard
  maximums.
* **Achievements.** 32 achievements across eight categories: Exploration,
  Progression, Challenges, Secrets, Combat, Collection, Special Events and
  Speedrunning. Achievement ids stay stable, so existing unlocks carry over.
* **Fast dialog.** Conversation lines type out with a caret; pressing or holding
  any input (keyboard, mouse, touch controls or the dialog itself) finishes the
  current line without auto-advancing, and pressing again advances. Key repeats
  are ignored so holding never skips lines. `Skip` still jumps to the end.
* **Breadcrumb trail.** A faint glowing trail records behind Wren while moving
  and fades after a few seconds. It is enabled by default, toggleable in
  Settings, persisted as `opts.breadcrumbs` in the v2 save and merged across
  saves.
* **Mystery dye.** A wardrobe button picks a random cloak dye and lantern flame
  color from the looks the player owns (including the defaults), switches
  between them in one tap, updates the wardrobe preview and saves the result.
* **Pause snapshot.** Pausing captures the current frame into a tiny frozen
  canvas preview at the top of the pause menu so the player can see where they
  left off.
* **Title coin counter.** The title screen shows the profile's lifetime total
  of collected coins (chime shards) with a coin badge; spending coins in the
  wardrobe changes the balance but never the collected total.
* **Boss health bar.** During an active boss fight a small segmented health bar
  floats above the boss, changes colour when the last hit is left and shrinks
  with each stomp until the boss is defeated.
* **Coin rain.** Clearing a level showers gold chime-shard coins from the top
  of the screen; they spin as they fall, bounce off the floor and walls, and
  fade out behind the results panel.
* **Lifetime death counter.** Every defeat increments the profile's total death
  count, which is displayed on the Global Statistics screen (header line and
  **Total deaths** tile) and in the Player Profile progress grid. The stats
  screen updates live, the total persists server-side with the other statistics,
  and resetting statistics clears it.
* **Player Rankings.** One transparent combined score (documented in
  `docs/RANKING.md`), global/friends filters, all-time/7-day/today periods,
  clickable player profiles with a full score breakdown, and score submission.
* **Server-backed storage.** Saves, purchases, scores and feature data are
  hydrated from and written to SpacetimeDB (`player_kv` and `player_save`) in
  an in-memory cache scoped per save profile. There is no localStorage feature
  mirror or offline write queue; only the guest identity, token, account name,
  opt-out flag and keeper id live in `localStorage` (`watsb18:*`).
* **Keeper accounts.** A guest SpacetimeDB identity is created on first
  connection and bound to the current save with `claim_player`. The Connection
  panel shows the linked name, short identity, player id, sign-in / rename /
  sign-out state, account errors and offline mode. A recovered or reinstalled
  profile adopts its canonical keeper id; a lost token starts a fresh guest
  identity without transferring data.
* **Lantern bell echo.** Each goal bell has its own colour. Ringing a bell sets
  the lantern glow to that colour; the echo persists across saves and levels
  until the next bell is rung. Worn lantern dyes show until a bell is rung.
* **Accessibility polish.** Feature overlays use labelled dialog headings,
  focus trapping on Tab/Shift+Tab, Escape/Close focus restoration, visible
  `:focus-visible` rings, reduced-motion transition disabling and a polite
  `role=status` toast.
* **Server-derived rankings and statistics.** `submit_stats` stores aggregate
  counters (levels, notes, shards, best score, Time Attack, fastest full-game
  completion time, replays, achievements, playtime, deaths, runs, stomps),
  merges counters monotonically, and computes `player_stats.ranking_score` on
  the server. The shared combined board reads that table; the client never
  submits a rank. A single public `world_totals` row aggregates total players,
  levels completed, playtime, achievements, collectibles (notes plus shards)
  and average full-game completion time; retries update only deltas so they
  cannot double-count, and the shared stats query never exposes individual
  keepers' saves.
* **Shared player saves.** The v2 save envelope is stored in the owner-only
  `player_save` table with versioned `submit_save` writes. The game writes to
  the hydrated server-backed store first; `WrenSaveSync` pulls the shared save,
  merges campaign progress (levels, notes, best score, trials, custom levels)
  while keeping the newer preferences, applies it on the title screens and
  uploads edits after a debounce or reconnect. Conflicting versions trigger a
  re-pull/merge/retry; edits made while disconnected stay in the in-memory
  cache and upload after reconnect. The Connection panel shows sync state and
  offers **Sync save now**.
* **Ownership checks and per-identity rate limits.** Every write is authorized
  against `ctx.sender`; a `player_id` owned by another identity is rejected, and
  the 40-writes-per-minute budget is keyed by identity, not by a client id.
* **Shared replay archive, friends and world totals.** The SpacetimeDB module
  now keeps an aggregate `world_totals` row updated from per-player stats
  deltas (including collectibles and average full-game completion time), stores
  replay pickup timelines/final masks, and backs a paginated shared replay
  archive. Rankings friends are managed on the server
  (`link_friend`/`unlink_friend`) and stored in the server-backed store; Global
  Statistics shows the shared aggregate; Replay Theater can browse, watch and
  import shared replays from SpacetimeDB. When the connection is unavailable
  these screens report the error instead of serving local data as shared. A
  reserved `match_room`
  schema and versioned reducers (`create_match`, `join_match`,
  `submit_match_action`, `finish_match`, `leave_match`) provide the ownership,
  ordering and state-size contract for future two-player games, with matching
  `WrenNet` client APIs.
* **SpacetimeDB backend.** A TypeScript module (SpacetimeDB 2.19) with players,
  scores, replays, stats, friends, rate limiting, validation, server-authoritative
  run sessions, and Maincloud deployment for `watsb`; setup/identity/schema/
  reducer/query docs; a browser adapter that reports failures and retries in
  memory when the connection recovers.
* **Build and tests.** `tools/build.js` produces the self-contained
  `dist/wren.html`; `tools/check.js` validates references, syntax and JSON;
  `tests/logic.test.js` covers scoring and replay share codes.
* **Development tooling.** Optional `devDependencies` add BrowserSync live
  reload, Playwright browser smoke tests, Vitest + jsdom unit tests, ESLint and
  Prettier guardrails, and Ajv save/replay/stats fixtures (plus the legacy
  queue schema fixture). The shipped game still has no runtime dependencies;
  see `docs/TOOLING.md`.
* **Docs.** Architecture, SpacetimeDB, ranking, replay format, release notes and
  this changelog.

### Changed

* `game.js` now reads story/world/level data from `window.WREN_DATA`.
* `game.js` emits feature events (`levelstart`, `storyclear`, `trialclear`,
  `death`, `replayend`) and exposes `window.__game` with sampling, flow, save and
  social helpers.
* The title and pause screens gain feature entries injected by `ui.js`; the game
  chrome itself is unchanged.
* The in-game source viewer/download now prefers the generated standalone build
  and falls back to inlining the live page when `fetch` is unavailable.

### Fixed

* A transient network failure after sign-in no longer leaves the shared adapter
  stuck offline: the next flush or save-sync attempt retries the session, then
  uploads pending state and the save.
* Server hydration works standalone (no arcade parent frame), so progress,
  purchases and looks persist between visits when hosted from any static HTTP(S)
  host and connected to SpacetimeDB.
* Feature totals (shards, notes, stomps) use per-level maxima, so replaying a
  level cannot double-count progression.
* Time Attack and replay runs no longer touch story completion or the ending.
  Pausing freezes the Time Attack clock, retries keep the elapsed time in the
  run, and leaving a run clears the timer bar; `__game.pause(on)` now actually
  pauses and resumes the game.
* Generated levels build without relying on a helper private to `game.js`. This
  fixes Continue Level and Infinite Adventure doing nothing on most saves after
  pressing Adventure mode, because `js/data/levels.js` threw `clamp is not
  defined` before the first level could start.
* Replay playback no longer hides every shard collected during the run from the
  first frame. Recordings now carry a small `picks` timeline (`[seconds, kind,
  index]`) and each shard, heart apple or note disappears when the recorded
  runner took it. Older replays without a timeline rebuild the moment from the
  recorded path: a collected pickup disappears when the runner passes through
  it, and the final masks settle anything left at the end.
* Chime shards and heart apples stay visible even when a host serves a missing,
  empty, or zero-sized `it_shard`/`it_heart` image: sprites are measured from
  `naturalWidth`/`naturalHeight`, validated for ink, and replaced by code-drawn
  gold/red sprites with a soft glow.

## 0.17.0 and earlier

See the original single-file `game.html` history. v0.18.0 is the first split
release and preserves those saves (`v: 2` profiles).
