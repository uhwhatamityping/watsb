# SpacetimeDB online backend

Wren and the Silent Bells is online-only. The browser client connects to
Maincloud at `https://maincloud.spacetimedb.com`, database `watsb`, and boots
only after authenticating a guest identity and hydrating server state.

## Server module

Source: `server/spacetimedb/src/index.ts` (TypeScript, SpacetimeDB 2.19).
Geometry for deterministic simulation is copied into
`server/spacetimedb/src/levels-geo.ts` (16 levels: 15 campaign + `cloudloft`
bonus; per-level Time Attack accepts levels 0–14).

Tables:

- `player`, `player_save` — keeper identity and versioned v2 save envelope.
- `ta_score`, `player_stats`, `world_totals`, `replay` — shared boards,
  aggregate totals, replay archive.
- `player_profile` — public keeper profiles (display name, short description,
  generated banner id and unlocked achievement ids) written by `set_profile`.
- `player_kv` — owner-scoped feature state (`stats`, achievements, shards,
  Time Attack bests, replays, lore plaques, preferences, wardrobe relays).
- `run_session` — authoritative fixed-step run sessions.
- `friend`, `match_room` — friends and the reserved two-player match contract.
- `rate_limit` — private write budget.

### Identity and state

1. `POST /v1/identity` creates an anonymous guest token/identity. Only the
   token, identity, name, opt-out flag and keeper id are stored in
   `localStorage` (`watsb18:*`). No feature data is persisted locally.
2. `claim_player` / `register_player` bind the identity to a keeper id
   (`^[A-Za-z0-9_-]{6,64}$`). Boot adopts the keeper already linked to that
   identity.
3. `WrenStore` is an in-memory cache hydrated before boot with
   `SELECT key_name, value_json FROM player_kv WHERE player_id = ?`. Writes
   update the cache and call `put_state` / `delete_state` (ownership checked,
   key/size validated, `save*` and `net:*` reserved).
4. `WrenSaveSync` pulls `player_save`, merges in memory with
   `Wren.mergeSaves`, and submits with optimistic version checking
   (`submit_save`). Conflicts pull and merge again. There is no localStorage
   feature mirror or offline write queue; if the connection drops during a
   session, edits stay in memory and retry after reconnect, while a reload
   without a connection stops at the loading error screen.

### Authoritative run sessions

The client runs the deterministic 60 Hz fixed-step loop and records one input
bitmask per tick (`left=1, right=2, jump=4, down=8`).

- `start_run(run_id, player_id, player_name, mode, level, client_ts)` opens a
  session for `story|ta|tafull|trial|endless|custom` (`tafull` level `-1`).
- `submit_run(run_id, player_id, inputs_json, client_ts)` validates the input
  log (1..432000 frames, JSON array of masks 0..15, size caps), replays the
  fixed-step physics against `LEVEL_GEO`, and stores the derived completion,
  time, score, deaths, shards, notes and hearts in `run_session`.
- `run_session.status` becomes `completed` or `incomplete`; clients query the
  row for the authoritative result. The server computes records from its own
  simulation rather than trusting a client-reported result.
- The simulation covers campaign movement, gravity, jump/coyote/buffer,
  tile collision, spikes, respawns, pickups and the goal. Enemies, hazards,
  bosses, water and special traversal are intentionally outside the baseline
  server simulation.
- Verification is informational today: the client emits `wren:runverified`
  with the server result, but story progress and leaderboard submissions are
  not yet gated on a verified run.

### Other reducers

- `submit_score`, `submit_replay`, `submit_stats` — validated shared rows.
- Feature state is owner-scoped in `player_kv`; saves are in `player_save`.
- `set_profile` — validated public profile metadata (description capped at
  160 characters, one of eight code-generated banners, up to 128 achievement
  ids); board queries attach it to shared rows.
- `link_friend`, `unlink_friend`; `submit_match_action`, `finish_match`,
  `leave_match`, `create_match`, `join_match` — friends and reserved match
  contract.

## Local development

```bash
# type-check the server (TypeScript)
npm run check:server

# publish (Termux glibc runner setup)
cd server/spacetimedb
export GLIBC=/data/data/com.termux/files/usr/glibc
export SPACETIMEDB_SCHEMA_EXTRACTOR=/data/data/com.termux/files/usr/tmp/opencode/spacetime-cli/spacetimedb-standalone
glibc-runner /data/data/com.termux/files/usr/tmp/opencode/spacetime-cli/spacetimedb-cli \
  publish watsb --server maincloud -p . --yes
```

Never commit tokens; tokens stay in `~/.config/spacetime/cli.toml` or the
anonymous localStorage identity. The client defaults can be overridden with
`?spacetime=...&module=...` for a test deployment.
