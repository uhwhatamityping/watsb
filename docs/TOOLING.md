# Development tooling

The shipped game is unchanged: static `index.html`, classic scripts, Canvas 2D,
procedural art, no runtime dependencies. Everything on this page is
**development-only** and is ignored by `dist/wren.html`.

The invented concepts in [`../tool-concepts.md`](../tool-concepts.md) are still
useful as product ideas. This page documents the real, existing tools installed
to cover the same problems today.

## Installed tools

| Problem | Tool | Installed version | Command |
| --- | --- | --- | --- |
| Save a file, reload the game | BrowserSync | 3.0.4 | `npm run dev` |
| Play the real page in a browser | Playwright | 1.66.0 | `npm run test:e2e` |
| DOM tests with fake timers/coverage | Vitest + jsdom | 5.1.2 / 31.3.0 | `npm run test:unit` |
| Project guardrails | ESLint + Prettier | 10.17.0 / 3.10.3 | `npm run lint`, `npm run format:check` |
| Data contracts | Ajv | 8.20.0 | `npm run schema:check` |

All are `devDependencies` in `package.json`. The zero-dependency path still
works: `npm start`, `npm test`, `npm run build` and `node tools/serve.js` do not
need any of these packages. Installing the dev tooling needs Node **22.12+**
(Vitest 5 / Vite 8 requirement); the game itself runs in the browser.

## Commands

```bash
npm run dev             # BrowserSync on :8080, reloads on save
npm start               # plain static server, no dependencies
npm run lint            # ESLint guardrails
npm run lint:fix        # apply safe fixes
npm run format          # Prettier for configs, schemas, new unit tests
npm run format:check    # verify those files stay formatted
npm test                # static checks + logic + net tests (plain Node)
npm run test:unit       # Vitest + jsdom
npm run test:unit:watch # Vitest watch mode
npm run coverage        # Vitest V8 coverage
npm run test:e2e        # Playwright smoke tests (desktop/CI)
npm run schema:check    # Ajv validation of the fixtures
npm run verify          # lint + Node tests + Vitest + schemas + build
```

## 1. BrowserSync — `npm run dev`

`bs-config.cjs` serves the repository root on port 8080 and watches
`index.html`, `css/**/*.css`, `js/**/*.js` and `data/**/*.json`. Changes to
`server/spacetimedb/target/`, `dist/` and `node_modules/` are ignored so build
output does not cause reload storms.

This is a full page reload, not hot module replacement. The game's state is
lost, which is why [Lantern Loop](../tool-concepts.md#1-lantern-loop) remains a
useful concept for snapshot/restore.

## 2. Playwright — `npm run test:e2e`

`playwright.config.js` starts the plain server, uses a phone-sized viewport, and
stores screenshots/traces only on failure. `tests/e2e/smoke.spec.js` covers:

- the title screen boots without console or page errors;
- Play → Adventure starts a run;
- ArrowRight advances game time and player X;
- Stats and Achievements overlays open and close.

**Termux/Android caveat:** `playwright-core` refuses to load on
`process.platform === 'android'`, and there are no Android browser builds.
`tools/e2e.js` detects that and skips with a clear message. Run the suite on a
desktop or CI. The rest of the toolchain (BrowserSync, Vitest, ESLint, Ajv)
works on Termux.

## 3. Vitest + jsdom — `npm run test:unit`

`vitest.config.mjs` uses `jsdom`, runs `tests/unit/**/*.test.js`, and writes
coverage for `js/features/**/*.js` to `coverage/`.

Because the game is classic-script JavaScript, the unit test loads the real file
into the jsdom window:

```js
import { readFileSync } from 'node:fs';
window.eval(readFileSync('js/features/bridge.js', 'utf8'));
```

`tests/logic.test.js` and `tests/net.test.js` stay on plain Node. They remain the
dependency-free baseline and continue to run under `npm test`.

## 4. ESLint + Prettier

`eslint.config.js` is a flat config with these project rules:

- all files must parse and use only known globals (`no-undef`);
- `js/data/**/*.js` may not call `Math.random()` or `Date.now()` — level and
  world data must stay deterministic;
- feature and top-level game scripts may not reference binary assets
  (`.png`, `.jpg`, `.webp`, `.gif`, `.svg`, fonts).

Run a quick guardrail check by hand:

```bash
printf 'const x = Math.random();\n' | npx eslint --stdin --stdin-filename js/data/check.js
```

Prettier is installed and configured, but it only checks the new tooling files,
schemas and unit tests. The legacy game code is intentionally compact; a
whitespace-only rewrite would bury real changes. `js/`, `css/`, `index.html`,
`docs/` and the compact scripts are ignored in `.prettierignore` for now.

## 5. Ajv — `npm run schema:check`

Schemas live in `schemas/`:

- `save.v2.json` — the three-profile save envelope;
- `stats.v1.json` — the payload from `WrenStats.collect()`;
- `replay.v1.json` — the replay record and `submit_replay` payload;
- `net-queue.v1.json` — the legacy `net:queue` schema fixture; the shipped
  online-only adapter has no localStorage write queue, but the contract stays
  checked for older data tools.

Fixtures live in `tests/fixtures/`, including two deliberately invalid files so
the checker proves it rejects bad data. The game does **not** load Ajv at
runtime; this is a development check only.

The SpacetimeDB CLI is available at a local Termux path for publishing (see
[`SPACETIMEDB.md`](SPACETIMEDB.md)); the module type-check is `npm run check:server`.
`spacetime describe watsb --json` can be compared against `js/features/net.js`
reducer calls, as described in
[`tool-concepts.md`](../tool-concepts.md#5-hollowmap).

## Termux notes

- npm package binaries use `#!/usr/bin/env node`, but Termux has `env` under
  `$PREFIX/bin`. `tools/fix-shebang.js` runs from `postinstall` on Android and
  invokes `termux-fix-shebang` on `node_modules/.bin/*`.
- If you install packages with `--ignore-scripts`, run
  `termux-fix-shebang node_modules/.bin/*` manually.
- Playwright is skipped on Android by design (see above).

## What is not installed

- No runtime framework, bundler or package is required by the game.
- No image, font or sprite-sheet pipeline.
- No analytics calls.
- The game itself is online-only and requires SpacetimeDB at boot; the
  development tools do not add any extra network dependency.
