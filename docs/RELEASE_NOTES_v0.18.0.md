# v0.18.0 — The Lantern Archive

This release is about keeping the road you walked: every run can be watched
again, raced against the clock, measured, celebrated and compared — backed by
SpacetimeDB on Maincloud (`watsb`).

## Highlights

### 🎞 Replay Theater
Finished runs record themselves. Open **Replays** from the title screen to
watch any of your last twelve runs on the real level, with the real camera.
Recording can keep every run, only new personal bests, or wait for manual
arm/stop. Share a run as a compact `#replay=` link, paste a friend's code, or
send it to the shared SpacetimeDB archive.

### ⏱ Time Attack
Race any unlocked level for the fastest time, or take on the full game: all
fifteen campaign levels back to back, retries included. Gold, silver and bronze
medal times, personal records, recent runs, and a paginated global leaderboard
with per-level/full-game filters and shared ranks for tied times. The global
board queries SpacetimeDB directly and shows a clear offline message with a
retry button when the connection is unavailable.

### 📊 Global statistics
One screen for the whole journey: bells rung, silver notes, chime shards, best
score, worlds visited, time played, deaths, stomps, replays kept, achievements,
Time Attack records and completion percentage. The numbers are progress-safe —
replaying a level never inflates them. The lifetime death total is shown in the
screen header, in the **Total deaths** tile and in the Player Profile progress
grid. With SpacetimeDB connected, **Shared totals** shows the six aggregate
metrics: total players, total levels completed, total playtime, total
achievements unlocked, average full-game completion time and total collectibles
found (notes plus shards), alongside best score, shared replays and deaths. The
server updates the single aggregate row from per-keeper deltas, so retries
cannot double-count and individual keepers' private saves are never exposed.

### 🔔 Chime shards and skins
Chime shards collected across campaign levels and Echo Trials fill a spendable
wallet. The Wardrobe & shop shows the balance and lets you unlock Wren's cousin
Sable, cloaks, hats, boots, lantern flames and trails with shards. Only new
per-level shards are credited, so replaying a level cannot farm the wallet;
older saves seed their balance from the recorded shard totals.

### 🏮 Lantern echoes and accessibility polish
Ringing a goal bell tints Wren's lantern to that bell's colour. The echo stays
with Wren — on the title/wardrobe preview, in gameplay and across reloads —
until the next bell is rung, and each of the sixteen bells has its own colour.
Overlay dialogs now expose labelled headings, move focus inside on open, trap
Tab/Shift+Tab, return focus to the opener after Escape/Close, and show visible
`:focus-visible` rings on every interactive control. Reduced-motion mode also
disables overlay transitions and animations, and toast feedback is announced as
a polite status message.

### 🏆 Achievements
Thirty-two achievements in eight categories: **Exploration**, **Progression**,
**Challenges**, **Secrets**, **Combat**, **Collection**, **Special Events** and
**Speedrunning**. Achievement ids did not change, so unlocks from a restored
profile or earlier build carry over even where an achievement moved category.

### 🌐 Player Rankings
A single combined score you can inspect line by line: levels, notes, shards,
best score, Time Attack records, full-game record, replays kept and
achievements. Filter by global or friends, by all time, the last seven days or
today. Tap any keeper to open their profile.

### 🔑 Keeper accounts
The game creates a guest SpacetimeDB identity and links it to the save you
already have. The Connection panel shows the linked name, short identity and
player id, with sign-in, rename and sign-out. Losing a token starts a fresh
guest identity; reinstalling and signing in adopts the canonical keeper.

## Behaviour changes

* **Online-only persistence.** Saves, purchases, scores, shop unlocks, stats,
  replays, Time Attack records and preferences are stored through SpacetimeDB
  (`player_kv` and `player_save`) and hydrated before the title screen. Only the
  guest identity, token, account name, opt-out flag and keeper id live in
  `localStorage` (`watsb18:*`). There is no offline-first feature mirror or
  localStorage write queue; if the server is unreachable the loading screen
  reports the error and waits for a reload, while in-session failures are shown
  in the Connection panel with retry controls.
* Shared boards, friends, profiles and replay sharing all use SpacetimeDB;
  without a reachable server they report a clear connection error with retry
  controls instead of pretending the data was published. In-memory data from
  the current session can still be read from the server-backed store.
* The browser client defaults to `https://maincloud.spacetimedb.com`, module
  `watsb`; `?spacetime=…&module=…` can override both for a test deployment.
* The title and pause menus gain feature entries; the original game chrome and
  save file format (`v: 2`, three profiles) are unchanged.

## Under the hood

* The game is split into folders (`css/`, `js/data/`, `js/features/`, …) while
  keeping the original engine and save format intact.
* The SpacetimeDB server module is TypeScript (`server/spacetimedb/src/index.ts`,
  SpacetimeDB 2.19) and provides shared Time Attack times, combined rankings,
  replays, friends, aggregate world totals, synced player saves and
  server-authoritative run verification for the baseline simulation. It enforces
  ownership checks, per-identity rate limits and validation. `submit_score`
  accepts eligible Time Attack records, keeps the fastest time per keeper and
  orders the global board by time; aggregate records are published through
  `submit_stats` and the server computes the ranking score.
* The server replays submitted inputs at 60 Hz against the shared level
  geometry and records completion/time/score/deaths/shards/notes/hearts in
  `run_session`. Movement, gravity, jump/coyote/buffer, base tile collision,
  spikes, respawns, pickups and the goal are simulated server-side; enemies,
  hazards, bosses, water and special traversal remain client-side, and a
  verified run result does not yet gate story progress or results.
* `npm run build` produces a self-contained `dist/wren.html`; `npm run verify`
  runs lint, static checks, Node logic/net tests, Vitest jsdom tests, schema
  fixture validation and the build; `npm run check:server` type-checks the
  server module.

## Upgrading

Existing saves (three profiles, world/level progress, notes, looks) load
unchanged. Feature data starts empty on a fresh keeper and fills in as you play;
achievements already earned by a save unlock the first time the achievements
screen or periodic check runs. The new save field `bell` records the last rung
bell so the lantern echo survives reloads; older saves without it start with the
default lantern glow until their next bell.

## SpacetimeDB requirements

* A published module (the shipped build uses Maincloud `watsb`), reachable over
  HTTPS from the browser origin.
* A schema matching `server/spacetimedb/src/index.ts`. The pre-identity schema
  must be reset or migrated because `player` gained a unique `identity` column
  and `player_stats`/`player_save`/`player_kv` are newer tables. See
  `docs/SPACETIMEDB.md`.
* Publishing requires the SpacetimeDB CLI and server credentials; never commit
  tokens. `npm run check:server` is the local TypeScript validation step.

## Known limitations

* The game requires a reachable SpacetimeDB instance at boot; there is no
  offline single-player mode.
* Authoritative run verification is partial (see above), and `wren:runverified`
  is informational: client results are not blocked on it yet.
* A browser token is an anonymous client credential, not a secret. Insight
  still comes from the player's own profile, and shared aggregate totals expose
  no individual saves.
* Free anonymous hosting links expire; redeploy `dist/wren.html` for a permanent
  deployment. Publishing a GitHub release requires repository push credentials
  and is tracked as a separate release step.
* This release was verified with `npm run verify`, `npm run check:server`, the
  server-backed test suites and a direct headless Chromium smoke run against the
  local build, the single-file `dist/wren.html`, and the live hosted build.
