# Custom tool concepts for Wren and the Silent Bells

> **Status:** these are original product concepts, not packages. Real
> development tools that cover part of the same ground are installed and
> documented in [`docs/TOOLING.md`](docs/TOOLING.md) (BrowserSync, Playwright,
> Vitest, ESLint/Prettier and Ajv). The concepts below remain useful as a
> longer-term roadmap.

These are **original tool concepts** — working names, not existing packages. Each
is development-only, reads the real game through `window.__game`, the save profile
and the `wren:*` event bus, and keeps the shipped game dependency-free.

The set forms one workflow:

**plan → understand impact → iterate → prove behaviour → prove visuals.**

The names are placeholders. Rename them before publishing if they collide with
something else.

---

## Shared design rules

Every tool in this document should follow the same contract:

- **Dev-only.** The game, `dist/wren.html` and the save format must work with no
  tool installed.
- **Observe before reaching in.** Prefer `window.__game`, `wren:*` events, save
  keys, DOM overlays and source scans over private engine internals.
- **JSON/text outputs.** No binary baseline images. This keeps the “art drawn in
  code” rule intact and keeps diffs reviewable.
- **Explain failures.** A failure must name the file, rule, event, save key or
  frame involved.
- **One entry command each.** Use `plan` / `diff` / `verify` style verbs so the
  tools compose in scripts and remain usable by hand.
- **Optional by design.** A broken or missing tool must never block a build, a
  test run or a play session.
- **No production dependencies.** Anything added in development must not leak
  into the shipped bundle.

---

## 1. Lantern Loop

**Pitch:** “Reload without losing the run.”

### Problem

Every change currently means refresh, title screen, menu, level select and
replaying the same stretch of gameplay before the result is visible. Long runs,
procedural levels and per-profile saves make that iteration expensive.

### What it does

- Watches game files and classifies the change:
  - CSS only;
  - feature module;
  - level or world data;
  - core engine;
  - docs or tests.
- Before reloading, serializes a **run snapshot**:
  - game mode and level;
  - player position, velocity and facing;
  - RNG seed and call count;
  - timers, score, lives and active effects;
  - save slot and overlay stack.
- Reloads and restores the snapshot, either to the exact frame or to the nearest
  safe frame.
- Shows a small dev overlay: “patched CSS”, “reloaded engine, restored frame
  1,832”, or “unsafe change: snapshot discarded”.
- Keeps a ring buffer of the last N snapshots for one-key rewind.

### Interface

```text
lantern dev                 start the watcher + game
lantern dev --restore       restore the last snapshot on boot
lantern snap                save a named run snapshot
lantern rewind [name]       reload and restore a snapshot
lantern status              show watched files and restore state
```

### MVP

- File watcher and full reload.
- Snapshot/restore of mode, level, position and save slot.
- Clear classification of safe vs unsafe changes.

### Later

- Per-module hot swap where it is genuinely safe.
- RNG replay from a recorded seed/call count.
- Input replay so a run can resume before a specific jump.
- A visual timeline of recent snapshots.

### Why it fits

The game already has deterministic level generation, save profiles and replay
samples. The pieces needed for a reliable snapshot already exist; they just are
not wired into the development loop.

### Acceptance criteria

- Saving a feature file reloads and returns to the same level and position.
- Saving a level-data file correctly discards an incompatible snapshot.
- The overlay says what happened and why.
- Nothing is written into the production build.

---

## 2. Bellproof

**Pitch:** “Write down a play session; prove it still works.”

### Problem

Fifteen levels, Adventure, Echo Trials, Time Attack, Endless, custom levels,
overlays, replays, death/retry and touch controls are expensive to re-test by
hand. Syntax checks and Node-side tests cannot see the canvas or the runtime
event flow.

### What it does

- Runs small, readable scenarios against the real game.
- Records inputs and state samples, then asserts on:
  - `window.__game` state;
  - save profile values;
  - DOM overlays and menus;
  - `wren:*` events;
  - console and runtime errors.
- Produces a **proof card**: pass/fail, trace, screenshots, console output,
  timing, and a diff against the previous run.
- Can record a manual play session into a scenario, then replay it later.
- Runs against both the live entry point and the generated single-file build.

### Scenario language

```text
scene "level 3 shard run"
  start level 3 mode story
  move right for 4s
  jump at x=1240
  expect shards >= 1
  expect save.best >= previous
  expect no console errors
```

### Interface

```text
bellproof run scenarios/           run every scenario
bellproof run level-03.bell       run one scenario
bellproof record                  record a manual session into a scenario
bellproof replay trace.json       replay a recorded trace
bellproof report                  open the last proof cards
```

### MVP

- Boot, start a level, move/jump, open one overlay.
- Fail on console errors or uncaught exceptions.
- Emit a machine-readable result plus a human summary.

### Later

- Visual fingerprint hooks shared with Emberprint.
- Save fixtures for old profiles.
- Backend mocks for offline/online account states.
- Randomized “monkey” runs that stop at the first invariant break.

### Why it fits

`window.__game` and the event bus already expose enough state to assert on
gameplay without rewriting the engine. The replay recorder already proves the
game can sample and replay a run.

### Acceptance criteria

- A deliberately broken draw call or feature module fails a scenario.
- A normal story level, a Time Attack run and one overlay pass.
- A scenario can be recorded once and rerun without manual input.
- The report shows exactly which step failed and what the state was.

---

## 3. Wrenwright

**Pitch:** “Describe the change; get the wiring.”

### Problem

Adding a feature touches script order, bridge methods, event names, CSS overlays,
storage keys, tests, docs and release notes. Most of the work is repetitive
integration rather than gameplay, and it is easy to miss one of the hand-wired
connections.

### What it does

- Accepts a **blueprint** for a change:

```text
feature replay-theater
  consumes replay:recorded, levelstart
  emits replay:opened, replay:watched
  bridge methods playReplay, stopReplay
  save keys replay:list, replay:last
  title entry 🎞 Replays
```

- Produces a diff plan:
  - files to create or modify;
  - the exact insertion point in the entry page;
  - stub modules and CSS shell;
  - docs table row;
  - test skeleton;
  - save-key registry entry;
  - release-note stub.
- Validates the blueprint against the current architecture:
  - duplicate event names;
  - duplicate globals;
  - conflicting save keys;
  - missing bridge methods;
  - script-order hazards.
- Supports dry runs, safe apply and an undo manifest.

### Interface

```text
wrenwright plan blueprint.txt        show the proposed diff
wrenwright apply blueprint.txt       apply it safely
wrenwright feature replay-theater    scaffold a feature blueprint
wrenwright level 16                  scaffold a level-data blueprint
wrenwright event stats:changed       trace an event's producers/consumers
wrenwright undo <manifest>           revert one generated change
```

### MVP

- Feature scaffold.
- Script-tag insertion in the correct order.
- Test skeleton and docs row.
- Refuse collisions; always allow a dry run.

### Later

- Level and entity scaffolds.
- Save migration notes.
- Generated documentation from the blueprint.
- A library of blueprints for replay, time attack, achievements and stats.

### Why it fits

The classic-script architecture is deliberately hand-wired. Wrenwright turns
that wiring into something generated, validated and auditable instead of
remembered.

### Acceptance criteria

- A new feature can be scaffolded without manually editing the entry page.
- A duplicate event or save key is rejected before any file is touched.
- A dry run shows every file and insertion point.
- Generated code parses and passes the existing checks immediately.

---

## 4. Emberprint

**Pitch:** “Fingerprint the art, not the pixels.”

### Problem

All visuals are procedural. A palette tweak or an RNG reorder can subtly change
every sprite, tile and parallax layer. Binary screenshots are hard to review,
inflate the repository and would violate the “no binary assets” rule.

### What it does

- Renders deterministic sprite sheets, level tiles, parallax layers and UI
  frames from seeds.
- Stores a compact **JSON manifest** of hashes plus palette and geometry
  statistics — no PNG baselines in the repository.
- `snap`, `diff`, `gallery`:
  - `snap` records the current fingerprints;
  - `diff` reports which sprite or frame changed, by how much, and where;
  - `gallery` opens a local side-by-side viewer.
- Renders each subject twice to detect unseeded randomness.
- Supports “accept this change” with a mandatory reason, stored alongside the
  new hashes.

### Interface

```text
emberprint snap                     record current fingerprints
emberprint diff                     compare against the last accepted state
emberprint diff --only sprites      narrow the comparison
emberprint gallery                  open the local side-by-side viewer
emberprint accept --reason "..."    accept a deliberate visual change
```

### MVP

- Hashes for a small set of key sprites.
- Palette summary.
- Unseeded-randomness check.
- Human-readable diff report.

### Later

- Full level snapshots.
- Per-sprite thresholds for tiny anti-aliasing differences.
- A searchable gallery organized by world, level and sprite family.
- A “what changed since the last release” view.

### Why it fits

It enforces the existing sprite rules — seeded, deterministic, code-drawn art —
without adding image assets or a separate art pipeline.

### Constraint

Baselines are hashes/JSON or live outside the repository. Never commit PNGs or
other binary snapshots as the source of truth.

### Acceptance criteria

- Reordering seeded RNG calls shows a diff for the affected sprites.
- Introducing an unseeded random call is reported.
- A deliberate palette change can be accepted with a reason.
- The tool works with no network and no image files in the repo.

---

## 5. Hollowmap

**Pitch:** “See what a change touches before you make it.”

### Problem

The project has many invisible links: script load order, globals, event names,
save keys, bridge methods, reducer arguments, docs and tests. Breaking one is
easy and quiet.

### What it does

- Scans the real code and entry page to build a graph:
  - file → globals it defines and uses;
  - file → events it emits and consumes;
  - file → save keys it reads and writes;
  - file → bridge methods;
  - client call → backend reducer argument shape;
  - file → tests and docs that mention it.
- Answers practical questions:
  - “What breaks if I change this file?”
  - “Who reads this save key?”
  - “Which events does this overlay depend on?”
  - “Is this script loaded before its dependency?”
  - “Does the client agree with the Rust module?”
- Flags cycles, late reads, orphan files, unused keys and unreferenced events.

### Interface

```text
hollowmap impact js/features/stats.js    what this file touches
hollowmap key watsb18:playerId           producers and consumers
hollowmap event stats:changed            who emits and who listens
hollowmap order                          real boot order + hazards
hollowmap contracts                      client vs backend vs docs drift
hollowmap orphan                         dead files, keys and events
```

### MVP

- Boot-order graph.
- Global/event/save-key graph.
- Impact report for one file.
- Clear diagnostics with file and line references.

### Later

- Reducer contract checks against the Rust module.
- Documentation coverage: which behaviors are undocumented.
- Save migration graph: version → migration → current shape.
- “What changed since the last release” view for reviewers.

### Why it fits

The game is a hand-wired classic-script system with an explicit bridge, event bus
and backend. Hollowmap turns that architecture into something queryable, which is
exactly what makes changes risky today.

### Acceptance criteria

- It correctly reports the real script order from the entry page.
- Renaming an event or save key without updating consumers is flagged.
- A client reducer call that disagrees with the Rust module is flagged.
- Impact output lists affected files, events, keys, tests and docs.

---

## How the five fit together

| Stage | Tool | Question it answers |
| --- | --- | --- |
| Plan | Wrenwright | “What needs wiring?” |
| Understand | Hollowmap | “What will this touch?” |
| Iterate | Lantern Loop | “Can I see it without replaying?” |
| Prove behaviour | Bellproof | “Does it still play correctly?” |
| Prove visuals | Emberprint | “Did the art change unexpectedly?” |

## Suggested build order

1. **Lantern Loop** — biggest immediate quality-of-life gain, smallest surface.
2. **Wrenwright** — removes repetitive integration work and enforces structure.
3. **Hollowmap** — becomes more valuable as the architecture grows.
4. **Bellproof** — needs stable scenarios and a way to inspect state.
5. **Emberprint** — best once sprite/level data settles and visual churn matters.

Build each one so it can stand alone. Composing them is a later win, not a
prerequisite.

## Definition of done for the tooling effort

- `lantern dev` gives a fast edit loop without losing the run.
- `wrenwright` can scaffold a feature and refuse invalid wiring.
- `hollowmap impact` answers “what does this change touch?” accurately.
- `bellproof` can record and replay a real play session and fail on regressions.
- `emberprint` can prove that procedural art changed only where intended.

## Non-goals

Do not add any of these to the shipped game:

- a runtime UI framework;
- a runtime package manager or bundler requirement;
- an image, font or sprite-sheet pipeline;
- a backend requirement for single-player play;
- analytics or network calls by default;
- binary visual baselines in the repository.

The build stays custom, the art stays code-drawn, and `dist/wren.html` stays a
single offline file.
