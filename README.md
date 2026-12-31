# Wren and the Silent Bells

A pixel platformer across the fading Hollows. Wren, the youngest lantern-keeper
of Mossbell, walks from the meadow to Frostvane Castle to ring fifteen bells and
lead every lost traveller home.

Version **0.18.0** adds automatic replays with a theater, per-level and full-game
Time Attack with a paginated global leaderboard, spendable chime shards and
skins, global statistics, eight achievement categories, a combined-score player
ranking board with profiles, and full SpacetimeDB online play — server-backed
saves, feature state, leaderboards, replays and authoritative fixed-step run
verification on Maincloud (`watsb`).

## Play

**Live online build:** <https://swarm-f39yri86md.brewpage.app/> (expires
2027-01-07). It serves the single-file build connected to Maincloud `watsb`.
Free no-account host links expire — claim one or redeploy `dist/wren.html` to
keep a permanent link. The game is online-only; it boots after connecting to
SpacetimeDB and has no offline persistence mode.

Older mirrors (`shared-airmail-ytbee.ship.place`, `alert-dogsled-s3mjy.drophtml.run`)
expired on 2026-12-30.

No build step is required for development. The zero-dependency path is:

```bash
npm start                 # node tools/serve.js
# open http://localhost:8080/index.html
```

For live reload and the rest of the development toolchain:

```bash
npm install               # dev dependencies only; the game itself has none
npm run dev               # BrowserSync on http://localhost:8080
```

Any static server works (`python3 -m http.server`, `npx serve`, …).

The game is online-only and boots after connecting to Maincloud
(`https://maincloud.spacetimedb.com`, module `watsb`). Serve it over HTTP(S)
with a static server (`python3 -m http.server`, `npx serve`, `npm start`); the
single-file `dist/wren.html` is also meant to be hosted, not opened via
`file://`, because ES modules/fetch need an HTTP origin. If the server is
unreachable the loading screen reports the error and waits for a reload.

## Build a single file

```bash
npm run build             # writes dist/wren.html
```

`dist/wren.html` inlines every stylesheet and script into one portable file for
hosting or sharing. It still connects to Maincloud for saves and shared
features. The in-game source viewer and the title-screen download prefer it.

## Test

```bash
npm test                  # static checks + headless logic and net tests
node tests/logic.test.js  # scoring, identity helpers and replay share codes
node tests/net.test.js    # online identity, server state/save, boards and run sessions
npm run test:unit         # Vitest + jsdom
npm run test:e2e          # Playwright smoke tests (desktop/CI)
npm run schema:check      # Ajv save/replay/stats/queue fixtures
npm run lint              # ESLint project guardrails
npm run verify            # lint + every test + schema check + build
npm run check:server      # TypeScript check the SpacetimeDB server module
```

`tools/check.js` verifies that every local asset referenced by `index.html`
exists, every JS file parses, the inline JSON blocks are valid, and the built
file is self-contained. See [`docs/TOOLING.md`](docs/TOOLING.md) for the
development tools, commands and Termux caveats.

## Controls

* Move: `←` `→` or `A` `D` · Jump: `Space`, `↑` or `W` (hold for height)
* Stomp enemies from above; light lantern posts to save your place
* `E` or `↓` at a lantern opens the shop
* Touch: `◀` `▶` and `⤒`

## What is in v0.18.0

| Feature | Where |
| --- | --- |
| Replay recording, theater, share links | Title screen → 🎞 Replays |
| Per-level and full-game Time Attack + global board | Title screen → ⏱ Time Attack |
| Shard wallet and skins | Title screen → Wardrobe & shop |
| Global statistics | Title screen → 📊 Stats |
| Achievements (8 categories) | Title screen → 🏆 Achievements |
| Player rankings + clickable profiles | Title screen → 🌐 Rankings |
| Connection status | Rankings footer or Replay Theater (online-only) |
| Fast dialog | Press or hold any input to finish the typewriter line, then press again to advance |
| Breadcrumb trail | Settings → Breadcrumb trail (glowing trail behind Wren that fades after a few seconds) |
| Mystery dye | Wardrobe & shop → Mystery dye (randomized owned cloak and lantern colors together) |
| Pause snapshot | Pause menu (tiny frozen preview of the level where you left off) |
| Title coin counter | Title screen badge showing lifetime coins collected for the profile |
| Boss health bar | Above the boss during an active boss fight (segmented bar that shrinks with every stomp) |
| Coin rain | Clearing a level drops bouncing, spinning coins behind the results panel |
| Lifetime death counter | Global Statistics header and tile, plus the Player Profile progress grid |
| Lantern bell echo | Wren's lantern glows in the colour of the most recently rung bell until the next bell |
| Keyboard/accessibility polish | Focus-trapped labelled dialogs, focus restoration, visible focus rings, reduced motion |

Runs record automatically, only when they set a new best, or when you arm a
manual recording. Replays play back on the real level with the real camera, and
share links use a compact base64url fragment.

## Project layout

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full map. In short:

```
index.html          entry point (DOM + inline i18n)
css/                original chrome + feature overlays
js/data/            story, worlds, level data
js/game.js          core engine IIFE + window.__game bridge
js/features/        bridge, storage, net, replay, time attack, achievements, shards, stats, rankings, ui
server/spacetimedb/ live SpacetimeDB backend module (TypeScript)
docs/               architecture, backend, ranking, replay format
tools/              build, dev server, checks
tests/              headless logic tests
dist/               generated single-file build
```

## Online services (Maincloud `watsb`)

The game is online-only and talks to the live SpacetimeDB module `watsb` on
`https://maincloud.spacetimedb.com` by default. Boards, replay storage, friends,
player saves, feature state (`player_kv`) and fixed-step run verification all
live on that backend. To publish server changes or point a client at another
instance:

```bash
cd server/spacetimedb
spacetime publish watsb --project-path .   # requires a SpacetimeDB login
```

Then load `index.html?spacetime=https://your-host&module=watsb`.

Full setup, auth, schema, reducers and queries: [`docs/SPACETIMEDB.md`](docs/SPACETIMEDB.md).

## Docs

* [Architecture](docs/ARCHITECTURE.md)
* [SpacetimeDB setup and models](docs/SPACETIMEDB.md)
* [Ranking score](docs/RANKING.md)
* [Replay format](docs/REPLAY_FORMAT.md)
* [Release notes for 0.18.0](docs/RELEASE_NOTES_v0.18.0.md)
* [Changelog](CHANGELOG.md)
