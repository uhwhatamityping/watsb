// Wren and the Silent Bells — SpacetimeDB TypeScript module.
//
// The browser client talks to this module over the SpacetimeDB HTTP API. The
// module owns every durable record (keeper identity, save envelope, Time
// Attack rows, aggregate stats, shared replays, friends, world totals and the
// reserved two-player match contract) and enforces ownership/validation.
//
// Maincloud database `watsb` is a JavaScript-host database, so the module is
// written for the SpacetimeDB 2.x TypeScript server runtime.

import { SenderError, schema, table, t } from 'spacetimedb/server';
import { LEVEL_GEO } from './levels-geo';

const MAX_KV_KEY = 96;
const MAX_KV_BYTES = 500_000;
const MAX_RUN_INPUT_BYTES = 2_000_000;
const MAX_RUN_FRAMES = 60 * 60 * 120; // two hours at 60 Hz
const MAX_NAME = 24;
const MAX_SCORE = 10_000_000n;
const MAX_TIME_MS = 24n * 60n * 60n * 1000n;
const MAX_FRAMES_BYTES = 1_500_000;
const MAX_SAVE_BYTES = 1_000_000;
const MAX_PICKS_BYTES = 64_000;
const MAX_MASK_BYTES = 16_384;
const MAX_MATCH_STATE_BYTES = 64_000;
const MAX_MATCH_ID = 96;
const RATE_WINDOW_MS = 60_000n;
const RATE_MAX_WRITES = 40;

const LEVEL_CAP = 64;
const NOTES_CAP = 10_000;
const SHARDS_CAP = 10_000;
const MAX_DESC = 160;
const MAX_PROFILE_ACH_BYTES = 4_096;
const PROFILE_BANNERS = ['mossbell', 'saltglass', 'frostvane', 'cloudloft', 'ember', 'aurora', 'midnight', 'hush'];
const TA_CAP = 64;
const TA_LEVELS = 15;
const REPLAY_CAP = 1_000;
const ACHIEVEMENT_CAP = 128;
const COUNT_CAP = 10_000_000;
const PLAY_SEC_CAP = 100n * 365n * 24n * 60n * 60n;

const RANK_BEST_CAP = 200_000n;
const RANK_REPLAY_CAP = 12;

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

const player = table(
  { name: 'player', public: true },
  {
    player_id: t.string().primaryKey(),
    identity: t.string().unique(),
    name: t.string(),
    created_at: t.u64(),
    updated_at: t.u64(),
    friends: t.array(t.string()),
  }
);

const player_save = table(
  {
    name: 'player_save',
    public: true,
    indexes: [
      {
        accessor: 'save_by_updated',
        name: 'save_by_updated',
        algorithm: 'btree',
        columns: ['updated_at'],
      },
    ],
  },
  {
    player_id: t.string().primaryKey(),
    player_name: t.string(),
    save_json: t.string(),
    version: t.u64(),
    client_ts: t.u64(),
    created_at: t.u64(),
    updated_at: t.u64(),
  }
);

const ta_score = table(
  {
    name: 'ta_score',
    public: true,
    indexes: [
      { accessor: 'by_score', name: 'by_score', algorithm: 'btree', columns: ['score'] },
      { accessor: 'by_player', name: 'by_player', algorithm: 'btree', columns: ['player_id'] },
      { accessor: 'by_created', name: 'by_created', algorithm: 'btree', columns: ['created_at'] },
      {
        accessor: 'by_board',
        name: 'by_board',
        algorithm: 'btree',
        columns: ['mode', 'level', 'time_ms'],
      },
    ],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    player_id: t.string(),
    player_name: t.string(),
    mode: t.string(),
    level: t.i32(),
    time_ms: t.u64(),
    score: t.u64(),
    deaths: t.u32(),
    client_ts: t.u64(),
    created_at: t.u64(),
  }
);

const player_stats = table(
  {
    name: 'player_stats',
    public: true,
    indexes: [
      {
        accessor: 'by_rank',
        name: 'by_rank',
        algorithm: 'btree',
        columns: ['ranking_score'],
      },
      {
        accessor: 'by_updated',
        name: 'by_updated',
        algorithm: 'btree',
        columns: ['updated_at'],
      },
    ],
  },
  {
    player_id: t.string().primaryKey(),
    player_name: t.string(),
    levels_cleared: t.u32(),
    notes_found: t.u32(),
    shards_found: t.u32(),
    best_score: t.u64(),
    ta_levels: t.u32(),
    full_game_ms: t.u64(),
    replays: t.u32(),
    achievements: t.u32(),
    play_sec: t.u64(),
    deaths: t.u32(),
    runs: t.u32(),
    stomps: t.u32(),
    ranking_score: t.u64(),
    created_at: t.u64(),
    updated_at: t.u64(),
  }
);

const player_profile = table(
  {
    name: 'player_profile',
    public: true,
    indexes: [
      {
        accessor: 'profile_by_updated',
        name: 'profile_by_updated',
        algorithm: 'btree',
        columns: ['updated_at'],
      },
    ],
  },
  {
    player_id: t.string().primaryKey(),
    player_name: t.string(),
    description: t.string(),
    banner: t.string(),
    achievements_json: t.string(),
    created_at: t.u64(),
    updated_at: t.u64(),
  }
);

const replay = table(
  {
    name: 'replay',
    public: true,
    indexes: [
      {
        accessor: 'replay_by_level',
        name: 'replay_by_level',
        algorithm: 'btree',
        columns: ['level'],
      },
      {
        accessor: 'replay_by_player',
        name: 'replay_by_player',
        algorithm: 'btree',
        columns: ['player_id'],
      },
      {
        accessor: 'replay_by_created',
        name: 'replay_by_created',
        algorithm: 'btree',
        columns: ['created_at'],
      },
      {
        accessor: 'replay_by_board',
        name: 'replay_by_board',
        algorithm: 'btree',
        columns: ['mode', 'level', 'created_at'],
      },
    ],
  },
  {
    replay_id: t.string().primaryKey(),
    player_id: t.string(),
    player_name: t.string(),
    level: t.i32(),
    mode: t.string(),
    time_ms: t.u64(),
    score: t.u64(),
    frames: t.string(),
    picks: t.string(),
    shard_mask: t.string(),
    note_mask: t.string(),
    heart_mask: t.string(),
    client_ts: t.u64(),
    created_at: t.u64(),
  }
);

const friend = table(
  {
    name: 'friend',
    public: true,
    indexes: [
      {
        accessor: 'friend_by_player',
        name: 'friend_by_player',
        algorithm: 'btree',
        columns: ['player_id'],
      },
    ],
  },
  {
    id: t.u64().primaryKey().autoInc(),
    player_id: t.string(),
    friend_id: t.string(),
    created_at: t.u64(),
  }
);

const world_totals = table(
  { name: 'world_totals', public: true },
  {
    id: t.u32().primaryKey(),
    players: t.u32(),
    levels_cleared: t.u64(),
    notes_found: t.u64(),
    shards_found: t.u64(),
    best_score: t.u64(),
    ta_levels: t.u64(),
    full_game_players: t.u32(),
    replays: t.u64(),
    achievements: t.u64(),
    play_sec: t.u64(),
    deaths: t.u64(),
    runs: t.u64(),
    stomps: t.u64(),
    ranking_score: t.u64(),
    updated_at: t.u64(),
    full_game_ms: t.u64(),
    collectibles_found: t.u64(),
    avg_completion_ms: t.u64(),
  }
);

const match_room = table(
  {
    name: 'match_room',
    public: true,
    indexes: [
      {
        accessor: 'match_by_status',
        name: 'match_by_status',
        algorithm: 'btree',
        columns: ['status', 'updated_at'],
      },
      {
        accessor: 'match_by_host',
        name: 'match_by_host',
        algorithm: 'btree',
        columns: ['host_player_id'],
      },
      {
        accessor: 'match_by_guest',
        name: 'match_by_guest',
        algorithm: 'btree',
        columns: ['guest_player_id'],
      },
    ],
  },
  {
    match_id: t.string().primaryKey(),
    mode: t.string(),
    host_player_id: t.string(),
    guest_player_id: t.string(),
    status: t.string(),
    state_json: t.string(),
    version: t.u64(),
    host_score: t.u32(),
    guest_score: t.u32(),
    winner_player_id: t.string(),
    created_at: t.u64(),
    updated_at: t.u64(),
  }
);

const player_kv = table(
  {
    name: 'player_kv',
    public: true,
    indexes: [
      {
        accessor: 'kv_by_player',
        name: 'kv_by_player',
        algorithm: 'btree',
        columns: ['player_id'],
      },
    ],
  },
  {
    id: t.string().primaryKey(),
    player_id: t.string(),
    key_name: t.string(),
    value_json: t.string(),
    client_ts: t.u64(),
    created_at: t.u64(),
    updated_at: t.u64(),
  }
);

const run_session = table(
  {
    name: 'run_session',
    public: true,
    indexes: [
      {
        accessor: 'run_by_player',
        name: 'run_by_player',
        algorithm: 'btree',
        columns: ['player_id'],
      },
      {
        accessor: 'run_by_created',
        name: 'run_by_created',
        algorithm: 'btree',
        columns: ['created_at'],
      },
    ],
  },
  {
    run_id: t.string().primaryKey(),
    player_id: t.string(),
    player_name: t.string(),
    mode: t.string(),
    level: t.i32(),
    status: t.string(),
    inputs_json: t.string(),
    frames: t.u32(),
    time_ms: t.u64(),
    score: t.u64(),
    deaths: t.u32(),
    shards: t.u32(),
    notes: t.u32(),
    hearts: t.u32(),
    completed: t.bool(),
    client_ts: t.u64(),
    created_at: t.u64(),
    finished_at: t.u64(),
  }
);

const rate_limit = table(
  { name: 'rate_limit' },
  {
    subject: t.string().primaryKey(),
    window_start: t.u64(),
    writes: t.u32(),
  }
);

const spacetimedb = schema({
  player,
  player_save,
  ta_score,
  player_stats,
  player_profile,
  replay,
  friend,
  world_totals,
  match_room,
  player_kv,
  run_session,
  rate_limit,
});

export default spacetimedb;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fail(message: string): never {
  throw new SenderError(message);
}

function nowMs(ctx: { timestamp: { microsSinceUnixEpoch: bigint } }): bigint {
  return ctx.timestamp.microsSinceUnixEpoch / 1000n;
}

function senderHex(ctx: { sender: { toHexString(): string } }): string {
  return ctx.sender.toHexString();
}

function cleanName(raw: string, fallback: string): string {
  const s = Array.from(String(raw))
    .filter((c) => {
      const code = c.codePointAt(0) || 0;
      return !(code < 0x20 || code === 0x7f || (code >= 0x80 && code <= 0x9f));
    })
    .slice(0, MAX_NAME)
    .join('')
    .trim();
  return s || fallback;
}

function cleanId(raw: string): string {
  const s = String(raw).trim();
  if (s.length < 6 || s.length > 64) fail('invalid player id');
  if (!/^[A-Za-z0-9_-]+$/.test(s)) fail('invalid player id characters');
  return s;
}

function cleanMatchId(raw: string): string {
  const s = String(raw).trim();
  if (s.length < 6 || s.length > MAX_MATCH_ID) fail('invalid match id');
  if (!/^[A-Za-z0-9_-]+$/.test(s)) fail('invalid match id characters');
  return s;
}

function cleanMode(raw: string): string {
  const s = String(raw).trim();
  if (s.length === 0 || s.length > 32) fail('invalid match mode');
  if (!/^[a-z0-9_-]+$/.test(s)) fail('invalid match mode characters');
  return s;
}

function byteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

function cleanMatchState(raw: string): string {
  const s = String(raw).trim();
  if (s.length === 0) fail('empty match state');
  if (byteLength(s) > MAX_MATCH_STATE_BYTES) fail('match state too large');
  return s;
}

function cleanSaveJson(raw: string): string {
  const s = String(raw).trim();
  if (s.length === 0) fail('empty save');
  if (byteLength(s) > MAX_SAVE_BYTES) fail('save too large');
  if (!s.startsWith('{') || !s.endsWith('}')) fail('save must be a JSON object');
  return s;
}

function cleanAchievementsJson(raw: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(raw));
  } catch (e) {
    fail('invalid achievements list');
  }
  if (!Array.isArray(parsed)) fail('achievements list must be an array');
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of parsed.slice(0, ACHIEVEMENT_CAP)) {
    const id = String(item || '').trim();
    if (!/^[a-z0-9_]{1,32}$/.test(id)) fail('invalid achievement id');
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  const json = JSON.stringify(out);
  if (byteLength(json) > MAX_PROFILE_ACH_BYTES) fail('achievements list too large');
  return json;
}

function cleanBanner(raw: string): string {
  const banner = String(raw || '').trim();
  if (!banner) return PROFILE_BANNERS[0];
  if (!PROFILE_BANNERS.includes(banner)) fail('unknown profile banner');
  return banner;
}

function cleanDescription(raw: string): string {
  return Array.from(String(raw || ''))
    .map((c) => {
      const code = c.codePointAt(0) || 0;
      return code < 0x20 || code === 0x7f || (code >= 0x80 && code <= 0x9f) ? ' ' : c;
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_DESC);
}

function validTaRecord(mode: string, level: number): boolean {
  if (mode === 'ta') return Number.isInteger(level) && level >= 0 && level < TA_LEVELS;
  if (mode === 'tafull') return level === -1;
  return false;
}

function validReplayMode(mode: string): boolean {
  return ['story', 'ta', 'tafull', 'trial', 'endless', 'custom'].includes(mode);
}

function cap32(v: number, cap: number): number {
  return Math.max(0, Math.min(Math.trunc(v), cap));
}

function cap64(v: bigint, cap: bigint): bigint {
  return v < 0n ? 0n : v > cap ? cap : v;
}

function rankingScore(
  levelsCleared: number,
  notesFound: number,
  shardsFound: number,
  bestScore: bigint,
  taLevels: number,
  fullGameMs: bigint,
  replays: number,
  achievements: number
): bigint {
  return (
    BigInt(levelsCleared) * 250n +
    BigInt(notesFound) * 40n +
    BigInt(shardsFound) * 3n +
    (bestScore < RANK_BEST_CAP ? bestScore : RANK_BEST_CAP) / 20n +
    BigInt(taLevels) * 150n +
    (fullGameMs > 0n ? 500n : 0n) +
    BigInt(Math.min(replays, RANK_REPLAY_CAP)) * 30n +
    BigInt(achievements) * 75n
  );
}

function emptyWorldTotals(now: bigint) {
  return {
    id: 1,
    players: 0,
    levels_cleared: 0n,
    notes_found: 0n,
    shards_found: 0n,
    best_score: 0n,
    ta_levels: 0n,
    full_game_players: 0,
    replays: 0n,
    achievements: 0n,
    play_sec: 0n,
    deaths: 0n,
    runs: 0n,
    stomps: 0n,
    ranking_score: 0n,
    updated_at: now,
    full_game_ms: 0n,
    collectibles_found: 0n,
    avg_completion_ms: 0n,
  };
}

type Ctx = Parameters<Parameters<typeof spacetimedb.reducer>[1]>[0];

function budget(ctx: any, subject: string): void {
  const now = nowMs(ctx);
  const row = ctx.db.rate_limit.subject.find(subject);
  if (row) {
    if (now - row.window_start > RATE_WINDOW_MS) {
      row.window_start = now;
      row.writes = 1;
      ctx.db.rate_limit.subject.update(row);
      return;
    }
    if (row.writes >= RATE_MAX_WRITES) fail('too many writes, slow down');
    row.writes += 1;
    ctx.db.rate_limit.subject.update(row);
    return;
  }
  ctx.db.rate_limit.insert({ subject, window_start: now, writes: 1 });
}

function requireOwner(ctx: any, playerId: string, fallbackName: string) {
  const who = senderHex(ctx);
  const existing = ctx.db.player.player_id.find(playerId);
  if (existing) {
    if (existing.identity !== who) fail('this keeper is linked to another identity');
    return existing;
  }
  const owned = ctx.db.player.identity.find(who);
  if (owned) fail(`this identity is already linked to keeper ${owned.player_id}`);
  const now = nowMs(ctx);
  ctx.db.player.insert({
    player_id: playerId,
    identity: who,
    name: cleanName(fallbackName, 'Lantern-keeper'),
    created_at: now,
    updated_at: now,
    friends: [],
  });
  return ctx.db.player.player_id.find(playerId)!;
}

function claim(ctx: Ctx, playerIdRaw: string, nameRaw: string): void {
  const playerId = cleanId(playerIdRaw);
  const who = senderHex(ctx);
  budget(ctx, who);
  const name = cleanName(nameRaw, 'Lantern-keeper');
  const now = nowMs(ctx);

  const owned = ctx.db.player.identity.find(who);
  if (owned) {
    owned.name = name;
    owned.updated_at = now;
    ctx.db.player.player_id.update(owned);
    return;
  }

  const existing = ctx.db.player.player_id.find(playerId);
  if (existing) {
    if (existing.identity && existing.identity !== who) {
      fail('this keeper is linked to another identity');
    }
    existing.identity = who;
    existing.name = name;
    existing.updated_at = now;
    ctx.db.player.player_id.update(existing);
    return;
  }

  ctx.db.player.insert({
    player_id: playerId,
    identity: who,
    name,
    created_at: now,
    updated_at: now,
    friends: [],
  });
}

// ---------------------------------------------------------------------------
// Identity reducers
// ---------------------------------------------------------------------------

export const claim_player = spacetimedb.reducer(
  { player_id: t.string(), name: t.string() },
  (ctx, { player_id, name }) => {
    claim(ctx, player_id, name);
  }
);

export const register_player = spacetimedb.reducer(
  { player_id: t.string(), name: t.string() },
  (ctx, { player_id, name }) => {
    claim(ctx, player_id, name);
  }
);

// ---------------------------------------------------------------------------
// Time Attack
// ---------------------------------------------------------------------------

export const submit_score = spacetimedb.reducer(
  {
    player_id: t.string(),
    player_name: t.string(),
    mode: t.string(),
    level: t.i32(),
    time_ms: t.u64(),
    score: t.u64(),
    deaths: t.u32(),
    client_ts: t.u64(),
  },
  (ctx, args) => {
    const id = cleanId(args.player_id);
    const mode = String(args.mode);
    const level = args.level;
    const timeMs = args.time_ms;
    const score = args.score;
    const deaths = args.deaths;
    const clientTs = args.client_ts;
    if (!validTaRecord(mode, level)) fail('not an eligible Time Attack record');
    if (timeMs <= 0n || timeMs > MAX_TIME_MS) fail('time out of range');
    if (score < 0n || score > MAX_SCORE) fail('score out of range');
    if (deaths > COUNT_CAP) fail('deaths out of range');

    const player = requireOwner(ctx, id, args.player_name);
    budget(ctx, player.identity);
    const name = cleanName(args.player_name, player.name);
    const now = nowMs(ctx);

    let existing: any = null;
    for (const r of ctx.db.ta_score.by_player.filter(id)) {
      if (r.mode === mode && r.level === level) {
        existing = r;
        break;
      }
    }

    if (existing) {
      const better = timeMs < existing.time_ms || (timeMs === existing.time_ms && score > existing.score);
      if (better) {
        existing.player_name = name;
        existing.time_ms = timeMs;
        existing.score = score;
        existing.deaths = deaths;
        existing.client_ts = clientTs < now ? clientTs : now;
        existing.created_at = now;
        ctx.db.ta_score.id.update(existing);
      }
      return;
    }

    ctx.db.ta_score.insert({
      id: 0n,
      player_id: id,
      player_name: name,
      mode,
      level,
      time_ms: timeMs,
      score,
      deaths,
      client_ts: clientTs < now ? clientTs : now,
      created_at: now,
    });
  }
);

export const submit_replay = spacetimedb.reducer(
  {
    replay_id: t.string(),
    player_id: t.string(),
    player_name: t.string(),
    level: t.i32(),
    mode: t.string(),
    time_ms: t.u64(),
    score: t.u64(),
    frames: t.string(),
    picks: t.string(),
    shard_mask: t.string(),
    note_mask: t.string(),
    heart_mask: t.string(),
    client_ts: t.u64(),
  },
  (ctx, args) => {
    const id = cleanId(args.player_id);
    if (args.replay_id.length < 6 || args.replay_id.length > 96) fail('invalid replay id');
    if (byteLength(args.frames) > MAX_FRAMES_BYTES) fail('replay too large');
    if (byteLength(args.picks) > MAX_PICKS_BYTES) fail('replay pickup timeline too large');
    if (
      byteLength(args.shard_mask) > MAX_MASK_BYTES ||
      byteLength(args.note_mask) > MAX_MASK_BYTES ||
      byteLength(args.heart_mask) > MAX_MASK_BYTES
    ) {
      fail('replay pickup mask too large');
    }
    if (args.time_ms > MAX_TIME_MS || args.score > MAX_SCORE) fail('replay out of range');
    if (args.level < 0 || args.level > 64) fail('level out of range');
    if (!validReplayMode(args.mode)) fail('unknown replay mode');
    const validJsonArray = (s: string) => s.trim() === '' || s.trim().startsWith('[');
    if (
      !validJsonArray(args.picks) ||
      !validJsonArray(args.shard_mask) ||
      !validJsonArray(args.note_mask) ||
      !validJsonArray(args.heart_mask)
    ) {
      fail('replay pickup data must be a JSON array');
    }

    const player = requireOwner(ctx, id, args.player_name);
    budget(ctx, player.identity);
    if (ctx.db.replay.replay_id.find(args.replay_id)) return;
    const now = nowMs(ctx);
    const arr = (s: string) => (s.trim() === '' ? '[]' : s);
    ctx.db.replay.insert({
      replay_id: args.replay_id,
      player_id: id,
      player_name: cleanName(args.player_name, player.name),
      level: args.level,
      mode: args.mode,
      time_ms: args.time_ms,
      score: args.score,
      frames: args.frames,
      picks: arr(args.picks),
      shard_mask: arr(args.shard_mask),
      note_mask: arr(args.note_mask),
      heart_mask: arr(args.heart_mask),
      client_ts: args.client_ts < now ? args.client_ts : now,
      created_at: now,
    });
  }
);

export const submit_stats = spacetimedb.reducer(
  {
    player_id: t.string(),
    player_name: t.string(),
    levels_cleared: t.u32(),
    notes_found: t.u32(),
    shards_found: t.u32(),
    best_score: t.u64(),
    ta_levels: t.u32(),
    full_game_ms: t.u64(),
    replays: t.u32(),
    achievements: t.u32(),
    play_sec: t.u64(),
    deaths: t.u32(),
    runs: t.u32(),
    stomps: t.u32(),
  },
  (ctx, args) => {
    const id = cleanId(args.player_id);
    const player = requireOwner(ctx, id, args.player_name);
    budget(ctx, player.identity);
    const now = nowMs(ctx);
    const name = cleanName(args.player_name, player.name);

    const levelsCleared = cap32(args.levels_cleared, LEVEL_CAP);
    const notesFound = cap32(args.notes_found, NOTES_CAP);
    const shardsFound = cap32(args.shards_found, SHARDS_CAP);
    const bestScore = cap64(args.best_score, MAX_SCORE);
    const taLevels = cap32(args.ta_levels, TA_CAP);
    const fullGameMs = cap64(args.full_game_ms, MAX_TIME_MS);
    const replays = cap32(args.replays, REPLAY_CAP);
    const achievements = cap32(args.achievements, ACHIEVEMENT_CAP);
    const playSec = cap64(args.play_sec, PLAY_SEC_CAP);
    const deaths = cap32(args.deaths, COUNT_CAP);
    const runs = cap32(args.runs, COUNT_CAP);
    const stomps = cap32(args.stomps, COUNT_CAP);

    const existing = ctx.db.player_stats.player_id.find(id);
    const existed = !!existing;
    const old = existing || null;

    const oldLevels = old ? old.levels_cleared : 0;
    const oldNotes = old ? old.notes_found : 0;
    const oldShards = old ? old.shards_found : 0;
    const oldBest = old ? old.best_score : 0n;
    const oldTa = old ? old.ta_levels : 0;
    const oldFull = old ? old.full_game_ms : 0n;
    const oldReplays = old ? old.replays : 0;
    const oldAchievements = old ? old.achievements : 0;
    const oldPlay = old ? old.play_sec : 0n;
    const oldDeaths = old ? old.deaths : 0;
    const oldRuns = old ? old.runs : 0;
    const oldStomps = old ? old.stomps : 0;
    const oldRanking = old ? old.ranking_score : 0n;

    const maxBig = (a: bigint, b: bigint) => (a > b ? a : b);
    const fastestFull =
      !old || old.full_game_ms === 0n
        ? fullGameMs
        : fullGameMs === 0n
          ? old.full_game_ms
          : old.full_game_ms < fullGameMs
            ? old.full_game_ms
            : fullGameMs;

    const row: any = {
      player_id: id,
      player_name: name,
      levels_cleared: old ? Math.max(old.levels_cleared, levelsCleared) : levelsCleared,
      notes_found: old ? Math.max(old.notes_found, notesFound) : notesFound,
      shards_found: old ? Math.max(old.shards_found, shardsFound) : shardsFound,
      best_score: old ? maxBig(old.best_score, bestScore) : bestScore,
      ta_levels: old ? Math.max(old.ta_levels, taLevels) : taLevels,
      full_game_ms: fastestFull,
      replays: old ? Math.max(old.replays, replays) : replays,
      achievements: old ? Math.max(old.achievements, achievements) : achievements,
      play_sec: old ? maxBig(old.play_sec, playSec) : playSec,
      deaths: old ? Math.max(old.deaths, deaths) : deaths,
      runs: old ? Math.max(old.runs, runs) : runs,
      stomps: old ? Math.max(old.stomps, stomps) : stomps,
      ranking_score: 0n,
      created_at: old ? old.created_at : now,
      updated_at: now,
    };

    row.ranking_score = rankingScore(
      row.levels_cleared,
      row.notes_found,
      row.shards_found,
      row.best_score,
      row.ta_levels,
      row.full_game_ms,
      row.replays,
      row.achievements
    );

    const existingTotals = ctx.db.world_totals.id.find(1);
    const totals: any = existingTotals ? { ...existingTotals } : emptyWorldTotals(now);
    const addDelta = (key: string, delta: bigint) => {
      totals[key] = (totals[key] as bigint) + (delta > 0n ? delta : 0n);
    };

    if (!existed) totals.players += 1;
    addDelta('levels_cleared', BigInt(row.levels_cleared - oldLevels));
    addDelta('notes_found', BigInt(row.notes_found - oldNotes));
    addDelta('shards_found', BigInt(row.shards_found - oldShards));
    addDelta('collectibles_found', BigInt(row.notes_found - oldNotes + (row.shards_found - oldShards)));
    addDelta('best_score', row.best_score - oldBest);
    addDelta('ta_levels', BigInt(row.ta_levels - oldTa));
    if (oldFull > 0n) {
      totals.full_game_ms =
        (totals.full_game_ms > oldFull ? totals.full_game_ms - oldFull : 0n) + row.full_game_ms;
    } else if (row.full_game_ms > 0n) {
      totals.full_game_ms += row.full_game_ms;
    }
    if (oldFull === 0n && row.full_game_ms > 0n) totals.full_game_players += 1;
    totals.avg_completion_ms =
      totals.full_game_players > 0
        ? totals.full_game_ms / BigInt(totals.full_game_players)
        : 0n;
    addDelta('replays', BigInt(row.replays - oldReplays));
    addDelta('achievements', BigInt(row.achievements - oldAchievements));
    addDelta('play_sec', row.play_sec - oldPlay);
    addDelta('deaths', BigInt(row.deaths - oldDeaths));
    addDelta('runs', BigInt(row.runs - oldRuns));
    addDelta('stomps', BigInt(row.stomps - oldStomps));
    addDelta('ranking_score', row.ranking_score - oldRanking);
    totals.updated_at = now;

    if (existingTotals) ctx.db.world_totals.id.update(totals);
    else ctx.db.world_totals.insert(totals);

    if (existed) ctx.db.player_stats.player_id.update(row);
    else ctx.db.player_stats.insert(row);

    if (player.name !== name) {
      player.name = name;
      player.updated_at = now;
      ctx.db.player.player_id.update(player);
    }
  }
);

// ---------------------------------------------------------------------------
// Player profiles (public banner, description and unlocked achievement ids)
// ---------------------------------------------------------------------------

export const set_profile = spacetimedb.reducer(
  {
    player_id: t.string(),
    player_name: t.string(),
    description: t.string(),
    banner: t.string(),
    achievements_json: t.string(),
  },
  (ctx, args) => {
    const id = cleanId(args.player_id);
    const player = requireOwner(ctx, id, args.player_name);
    budget(ctx, player.identity);
    const now = nowMs(ctx);
    const name = cleanName(args.player_name, player.name);
    const description = cleanDescription(args.description);
    const banner = cleanBanner(args.banner);
    const achievements = cleanAchievementsJson(args.achievements_json);

    const existing = ctx.db.player_profile.player_id.find(id);
    if (existing) {
      if (
        existing.player_name === name &&
        existing.description === description &&
        existing.banner === banner &&
        existing.achievements_json === achievements
      ) {
        return;
      }
      existing.player_name = name;
      existing.description = description;
      existing.banner = banner;
      existing.achievements_json = achievements;
      existing.updated_at = now;
      ctx.db.player_profile.player_id.update(existing);
    } else {
      ctx.db.player_profile.insert({
        player_id: id,
        player_name: name,
        description,
        banner,
        achievements_json: achievements,
        created_at: now,
        updated_at: now,
      });
    }
  }
);

// ---------------------------------------------------------------------------
// Player saves
// ---------------------------------------------------------------------------

export const submit_save = spacetimedb.reducer(
  {
    player_id: t.string(),
    player_name: t.string(),
    save_json: t.string(),
    expected_version: t.u64(),
    client_ts: t.u64(),
  },
  (ctx, args) => {
    const id = cleanId(args.player_id);
    const save = cleanSaveJson(args.save_json);
    const player = requireOwner(ctx, id, args.player_name);
    budget(ctx, player.identity);
    const name = cleanName(args.player_name, player.name);
    const now = nowMs(ctx);
    const ts = args.client_ts < now ? args.client_ts : now;

    const existing = ctx.db.player_save.player_id.find(id);
    if (existing) {
      if (existing.save_json === save && existing.player_name === name) return;
      if (args.expected_version !== existing.version) {
        fail('save version changed; refresh before saving');
      }
      existing.player_name = name;
      existing.save_json = save;
      existing.version = existing.version + 1n;
      existing.client_ts = ts;
      existing.updated_at = now;
      ctx.db.player_save.player_id.update(existing);
    } else {
      if (args.expected_version !== 0n) fail('no save exists for this keeper');
      ctx.db.player_save.insert({
        player_id: id,
        player_name: name,
        save_json: save,
        version: 1n,
        client_ts: ts,
        created_at: now,
        updated_at: now,
      });
    }

    if (player.name !== name) {
      player.name = name;
      player.updated_at = now;
      ctx.db.player.player_id.update(player);
    }
  }
);

// ---------------------------------------------------------------------------
// Friends
// ---------------------------------------------------------------------------

export const link_friend = spacetimedb.reducer(
  { player_id: t.string(), friend_id: t.string() },
  (ctx, { player_id, friend_id }) => {
    const id = cleanId(player_id);
    const fid = cleanId(friend_id);
    if (id === fid) fail('cannot befriend yourself');
    const me = requireOwner(ctx, id, 'Lantern-keeper');
    budget(ctx, me.identity);
    const now = nowMs(ctx);
    const them = ctx.db.player.player_id.find(fid);
    if (!them) fail('friend has not registered yet');
    if (!me.friends.includes(fid)) {
      me.friends = [...me.friends, fid];
      me.updated_at = now;
      ctx.db.player.player_id.update(me);
      ctx.db.friend.insert({ id: 0n, player_id: id, friend_id: fid, created_at: now });
    }
    if (!them.friends.includes(id)) {
      them.friends = [...them.friends, id];
      them.updated_at = now;
      ctx.db.player.player_id.update(them);
      ctx.db.friend.insert({ id: 0n, player_id: fid, friend_id: id, created_at: now });
    }
  }
);

export const unlink_friend = spacetimedb.reducer(
  { player_id: t.string(), friend_id: t.string() },
  (ctx, { player_id, friend_id }) => {
    const id = cleanId(player_id);
    const fid = cleanId(friend_id);
    const me = requireOwner(ctx, id, 'Lantern-keeper');
    budget(ctx, me.identity);

    const meRow = ctx.db.player.player_id.find(id);
    if (meRow) {
      meRow.friends = meRow.friends.filter((f: string) => f !== fid);
      ctx.db.player.player_id.update(meRow);
    }
    const themRow = ctx.db.player.player_id.find(fid);
    if (themRow) {
      themRow.friends = themRow.friends.filter((f: string) => f !== id);
      ctx.db.player.player_id.update(themRow);
    }
    const rows = Array.from(ctx.db.friend.friend_by_player.filter(id));
    for (const row of rows) {
      if (row.friend_id === fid) ctx.db.friend.id.delete(row.id);
    }
    const rows2 = Array.from(ctx.db.friend.friend_by_player.filter(fid));
    for (const row of rows2) {
      if (row.friend_id === id) ctx.db.friend.id.delete(row.id);
    }
  }
);

// ---------------------------------------------------------------------------
// Reserved two-player match contract
// ---------------------------------------------------------------------------

export const create_match = spacetimedb.reducer(
  { match_id: t.string(), player_id: t.string(), mode: t.string() },
  (ctx, { match_id, player_id, mode }) => {
    const mid = cleanMatchId(match_id);
    const id = cleanId(player_id);
    const cleanModeValue = cleanMode(mode);
    const player = requireOwner(ctx, id, 'Lantern-keeper');
    budget(ctx, player.identity);
    const existing = ctx.db.match_room.match_id.find(mid);
    if (existing) {
      if (existing.host_player_id === id) return;
      fail('match already exists');
    }
    const now = nowMs(ctx);
    ctx.db.match_room.insert({
      match_id: mid,
      mode: cleanModeValue,
      host_player_id: id,
      guest_player_id: '',
      status: 'open',
      state_json: '{}',
      version: 0n,
      host_score: 0,
      guest_score: 0,
      winner_player_id: '',
      created_at: now,
      updated_at: now,
    });
  }
);

export const join_match = spacetimedb.reducer(
  { match_id: t.string(), player_id: t.string() },
  (ctx, { match_id, player_id }) => {
    const mid = cleanMatchId(match_id);
    const id = cleanId(player_id);
    const room = ctx.db.match_room.match_id.find(mid);
    if (!room) fail('match not found');
    if (room.status === 'playing' && room.guest_player_id === id) return;
    if (room.status !== 'open') fail('match is not open');
    if (room.guest_player_id) fail('match already has two players');
    if (room.host_player_id === id) fail('the host cannot join their own match');
    const player = requireOwner(ctx, id, 'Lantern-keeper');
    budget(ctx, player.identity);
    room.guest_player_id = id;
    room.status = 'playing';
    room.version = room.version + 1n;
    room.updated_at = nowMs(ctx);
    ctx.db.match_room.match_id.update(room);
  }
);

export const submit_match_action = spacetimedb.reducer(
  {
    match_id: t.string(),
    player_id: t.string(),
    action_json: t.string(),
    expected_version: t.u64(),
  },
  (ctx, { match_id, player_id, action_json, expected_version }) => {
    const mid = cleanMatchId(match_id);
    const id = cleanId(player_id);
    const room = ctx.db.match_room.match_id.find(mid);
    if (!room) fail('match not found');
    if (room.status !== 'playing') fail('match is not in play');
    if (id !== room.host_player_id && id !== room.guest_player_id) fail('not a match participant');
    if (expected_version !== room.version) fail('match version changed; refresh the match state');
    const state = cleanMatchState(action_json);
    const player = requireOwner(ctx, id, 'Lantern-keeper');
    budget(ctx, player.identity);
    room.state_json = state;
    room.version = room.version + 1n;
    room.updated_at = nowMs(ctx);
    ctx.db.match_room.match_id.update(room);
  }
);

export const finish_match = spacetimedb.reducer(
  {
    match_id: t.string(),
    player_id: t.string(),
    host_score: t.u32(),
    guest_score: t.u32(),
    winner_player_id: t.string(),
  },
  (ctx, { match_id, player_id, host_score, guest_score, winner_player_id }) => {
    const mid = cleanMatchId(match_id);
    const id = cleanId(player_id);
    const room = ctx.db.match_room.match_id.find(mid);
    if (!room) fail('match not found');
    if (room.status === 'finished') return;
    if (room.status !== 'playing') fail('match is not in play');
    if (id !== room.host_player_id) fail('only the host can finish the match');
    if (BigInt(host_score) > MAX_SCORE || BigInt(guest_score) > MAX_SCORE) {
      fail('match score out of range');
    }
    const winner = String(winner_player_id).trim();
    if (winner && winner !== room.host_player_id && winner !== room.guest_player_id) {
      fail('winner is not a match participant');
    }
    const player = requireOwner(ctx, id, 'Lantern-keeper');
    budget(ctx, player.identity);
    room.host_score = host_score;
    room.guest_score = guest_score;
    room.winner_player_id = winner;
    room.status = 'finished';
    room.version = room.version + 1n;
    room.updated_at = nowMs(ctx);
    ctx.db.match_room.match_id.update(room);
  }
);

export const leave_match = spacetimedb.reducer(
  { match_id: t.string(), player_id: t.string() },
  (ctx, { match_id, player_id }) => {
    const mid = cleanMatchId(match_id);
    const id = cleanId(player_id);
    const room = ctx.db.match_room.match_id.find(mid);
    if (!room) fail('match not found');
    if (room.status === 'finished' || room.status === 'abandoned') return;
    const player = requireOwner(ctx, id, 'Lantern-keeper');
    budget(ctx, player.identity);
    if (id === room.host_player_id) {
      room.status = 'abandoned';
    } else if (id === room.guest_player_id) {
      room.guest_player_id = '';
      room.status = 'open';
    } else {
      fail('not a match participant');
    }
    room.version = room.version + 1n;
    room.updated_at = nowMs(ctx);
    ctx.db.match_room.match_id.update(room);
  }
);

// ---------------------------------------------------------------------------
// Feature state (server-authoritative key/value state owned by a keeper)
// ---------------------------------------------------------------------------

function cleanKvKey(raw: string): string {
  const s = String(raw).trim();
  if (!s || s.length > MAX_KV_KEY) fail('invalid state key');
  if (!/^[A-Za-z0-9:_-]+$/.test(s)) fail('invalid state key characters');
  if (s.startsWith('save') || s.startsWith('net:')) fail('reserved state key');
  return s;
}

function cleanStateJson(raw: string): string {
  const s = String(raw);
  if (byteLength(s) > MAX_KV_BYTES) fail('state value too large');
  try {
    JSON.parse(s);
  } catch (e) {
    fail('state value must be valid JSON');
  }
  return s;
}

export const put_state = spacetimedb.reducer(
  {
    player_id: t.string(),
    key_name: t.string(),
    value_json: t.string(),
    client_ts: t.u64(),
  },
  (ctx, args) => {
    const id = cleanId(args.player_id);
    const key = cleanKvKey(args.key_name);
    const value = cleanStateJson(args.value_json);
    const player = requireOwner(ctx, id, 'Lantern-keeper');
    budget(ctx, player.identity);
    const now = nowMs(ctx);
    const rowId = id + ':' + key;
    const existing = ctx.db.player_kv.id.find(rowId);
    if (existing) {
      if (existing.value_json === value) return;
      existing.value_json = value;
      existing.client_ts = args.client_ts < now ? args.client_ts : now;
      existing.updated_at = now;
      ctx.db.player_kv.id.update(existing);
    } else {
      ctx.db.player_kv.insert({
        id: rowId,
        player_id: id,
        key_name: key,
        value_json: value,
        client_ts: args.client_ts < now ? args.client_ts : now,
        created_at: now,
        updated_at: now,
      });
    }
  }
);

export const delete_state = spacetimedb.reducer(
  { player_id: t.string(), key_name: t.string() },
  (ctx, args) => {
    const id = cleanId(args.player_id);
    const key = cleanKvKey(args.key_name);
    const player = requireOwner(ctx, id, 'Lantern-keeper');
    budget(ctx, player.identity);
    const rowId = id + ':' + key;
    const existing = ctx.db.player_kv.id.find(rowId);
    if (existing) ctx.db.player_kv.id.delete(rowId);
  }
);

// ---------------------------------------------------------------------------
// Authoritative run sessions: deterministic fixed-step input logs
// ---------------------------------------------------------------------------

const RUN_MODES = ['story', 'ta', 'tafull', 'trial', 'endless', 'custom'];
const SIM_HZ = 60;
const SIM_DT = 1 / SIM_HZ;
const SIM_T = 32;
const SIM_H = 44;
const SIM_HW = 10;
const SIM_GRAV = 2200;
const SIM_JUMP = 720;
const SIM_MAX_FALL = 900;
const SIM_SOLID = new Set([1, 2, 5, 6, 9]);
const SIM_MAX_TICKS = SIM_HZ * 60 * 60 * 2;

function cleanRunId(raw: string): string {
  const s = String(raw).trim();
  if (s.length < 6 || s.length > 96) fail('invalid run id');
  if (!/^[A-Za-z0-9_-]+$/.test(s)) fail('invalid run id characters');
  return s;
}

function validRun(mode: string, level: number): boolean {
  if (!RUN_MODES.includes(mode)) return false;
  if (mode === 'tafull') return level === -1;
  return Number.isInteger(level) && level >= 0 && level < LEVEL_GEO.length;
}

function simulateInputs(mode: string, level: number, inputs: number[]) {
  const geo: any = mode === 'tafull' ? LEVEL_GEO[0] : LEVEL_GEO[Math.max(0, level)];
  const w = geo.w as number;
  const rows = Math.round(geo.grid.length / w);
  const grid = geo.grid as string;
  const start = geo.start as number[];
  const goal = geo.goal as number[];
  const p = {
    x: start[0],
    y: start[1] - SIM_H / 2,
    vx: 0,
    vy: 0,
    onGround: false,
  };
  const shards: number[][] = geo.shards || [];
  const notes: number[][] = geo.notes || [];
  const hearts: number[][] = geo.hearts || [];
  const gotShard = new Array(shards.length).fill(false);
  const gotNote = new Array(notes.length).fill(false);
  const gotHeart = new Array(hearts.length).fill(false);
  let deaths = 0;
  let completed = false;
  let doneAt = 0;

  const solidAt = (c: number, r: number): boolean => {
    if (c < 0 || c >= w || r < 0 || r >= rows) return false;
    return SIM_SOLID.has(Number(grid[r * w + c]));
  };
  const overlapSolid = (x: number, y: number): boolean => {
    const l = Math.floor((x - SIM_HW) / SIM_T);
    const r = Math.floor((x + SIM_HW - 0.001) / SIM_T);
    const t = Math.floor((y - SIM_H / 2) / SIM_T);
    const b = Math.floor((y + SIM_H / 2 - 0.001) / SIM_T);
    for (let rr = t; rr <= b; rr++) for (let cc = l; cc <= r; cc++) if (solidAt(cc, rr)) return true;
    return false;
  };
  const hitSpike = (x: number, y: number): boolean => {
    const l = Math.floor((x - SIM_HW) / SIM_T);
    const r = Math.floor((x + SIM_HW - 0.001) / SIM_T);
    const t = Math.floor((y - SIM_H / 2) / SIM_T);
    const b = Math.floor((y + SIM_H / 2 - 0.001) / SIM_T);
    for (let rr = t; rr <= b; rr++) {
      for (let cc = l; cc <= r; cc++) {
        if (cc < 0 || cc >= w || rr < 0 || rr >= rows) continue;
        if (Number(grid[rr * w + cc]) === 4) return true;
      }
    }
    return false;
  };
  const respawn = () => {
    p.x = start[0];
    p.y = start[1] - SIM_H / 2;
    p.vx = 0;
    p.vy = 0;
    p.onGround = false;
    deaths += 1;
  };
  let prevJump = false;
  let jumpBuf = 0;
  let coyote = 0;

  for (let i = 0; i < inputs.length; i++) {
    const mask = inputs[i];
    const left = (mask & 1) !== 0;
    const right = (mask & 2) !== 0;
    const jump = (mask & 4) !== 0;
    // down (8) is intentionally unused by baseline campaign physics
    if (jump && !prevJump) jumpBuf = 0.13;
    prevJump = jump;
    jumpBuf = Math.max(0, jumpBuf - SIM_DT);
    if (p.onGround) coyote = 0.1;
    else coyote = Math.max(0, coyote - SIM_DT);
    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    if (dir) {
      p.vx += dir * (p.onGround ? 2600 : 1700) * SIM_DT;
    } else if (p.onGround) {
      const f = 2800 * SIM_DT;
      p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f;
    }
    p.vx = Math.max(-260, Math.min(260, p.vx));
    if (jumpBuf > 0 && coyote > 0) {
      p.vy = -SIM_JUMP;
      jumpBuf = 0;
      coyote = 0;
      p.onGround = false;
    }
    if (!jump && p.vy < -280) p.vy = -280;
    p.vy = Math.min(SIM_MAX_FALL, p.vy + SIM_GRAV * SIM_DT);

    // horizontal collision
    const nx = Math.max(SIM_HW, Math.min(w * SIM_T - SIM_HW, p.x + p.vx * SIM_DT));
    if (overlapSolid(nx, p.y)) {
      p.vx = 0;
    } else {
      p.x = nx;
    }
    // vertical collision
    p.onGround = false;
    const ny = p.y + p.vy * SIM_DT;
    if (overlapSolid(p.x, ny)) {
      if (p.vy > 0) {
        const r = Math.floor((ny + SIM_H / 2 - 0.001) / SIM_T);
        p.y = r * SIM_T - SIM_H / 2;
        p.onGround = true;
      } else if (p.vy < 0) {
        const r = Math.floor((ny - SIM_H / 2) / SIM_T);
        p.y = (r + 1) * SIM_T + SIM_H / 2;
      }
      p.vy = 0;
    } else {
      p.y = ny;
    }

    if (p.y > rows * SIM_T + 90 || hitSpike(p.x, p.y)) {
      respawn();
      continue;
    }
    for (let k = 0; k < shards.length; k++) {
      if (!gotShard[k] && Math.abs(shards[k][0] - p.x) < 22 && Math.abs(shards[k][1] - p.y) < 34) gotShard[k] = true;
    }
    for (let k = 0; k < notes.length; k++) {
      if (!gotNote[k] && Math.abs(notes[k][0] - p.x) < 26 && Math.abs(notes[k][1] - p.y) < 38) gotNote[k] = true;
    }
    for (let k = 0; k < hearts.length; k++) {
      if (!gotHeart[k] && Math.abs(hearts[k][0] - p.x) < 24 && Math.abs(hearts[k][1] - p.y) < 34) gotHeart[k] = true;
    }
    if (
      Math.abs(goal[0] - p.x) < 34 &&
      p.y > goal[1] - 110 &&
      p.y <= goal[1] + 4
    ) {
      completed = true;
      doneAt = i + 1;
      break;
    }
  }

  const ticks = completed ? doneAt : inputs.length;
  const timeMs = Math.max(1, Math.round((ticks / SIM_HZ) * 1000));
  const shardCount = gotShard.filter(Boolean).length;
  const noteCount = gotNote.filter(Boolean).length;
  const heartCount = gotHeart.filter(Boolean).length;
  const par = Number(geo.par) || 100;
  const timeBonus = Math.max(0, Math.round((par - ticks / SIM_HZ) * 10));
  const baseScore = shardCount * 10 + noteCount * 500 + heartCount * 100;
  const score = Math.max(0, baseScore + timeBonus + (completed ? 1000 : 0));
  return {
    completed,
    frames: ticks,
    time_ms: timeMs,
    score,
    deaths,
    shards: shardCount,
    notes: noteCount,
    hearts: heartCount,
  };
}

export const start_run = spacetimedb.reducer(
  {
    run_id: t.string(),
    player_id: t.string(),
    player_name: t.string(),
    mode: t.string(),
    level: t.i32(),
    client_ts: t.u64(),
  },
  (ctx, args) => {
    const runId = cleanRunId(args.run_id);
    const id = cleanId(args.player_id);
    const mode = String(args.mode);
    if (!validRun(mode, args.level)) fail('invalid run mode or level');
    const player = requireOwner(ctx, id, args.player_name);
    budget(ctx, player.identity);
    const existing = ctx.db.run_session.run_id.find(runId);
    if (existing) {
      if (existing.player_id !== id) fail('run id belongs to another keeper');
      return;
    }
    const now = nowMs(ctx);
    ctx.db.run_session.insert({
      run_id: runId,
      player_id: id,
      player_name: cleanName(args.player_name, player.name),
      mode,
      level: args.level,
      status: 'open',
      inputs_json: '',
      frames: 0,
      time_ms: 0n,
      score: 0n,
      deaths: 0,
      shards: 0,
      notes: 0,
      hearts: 0,
      completed: false,
      client_ts: args.client_ts < now ? args.client_ts : now,
      created_at: now,
      finished_at: 0n,
    });
  }
);

export const submit_run = spacetimedb.reducer(
  {
    run_id: t.string(),
    player_id: t.string(),
    inputs_json: t.string(),
    client_ts: t.u64(),
  },
  (ctx, args) => {
    const runId = cleanRunId(args.run_id);
    const id = cleanId(args.player_id);
    const row = ctx.db.run_session.run_id.find(runId);
    if (!row) fail('run not found');
    if (row.player_id !== id) fail('not your run');
    if (row.status !== 'open') fail('run already submitted');
    const player = requireOwner(ctx, id, row.player_name);
    budget(ctx, player.identity);
    const raw = String(args.inputs_json);
    if (byteLength(raw) > MAX_RUN_INPUT_BYTES) fail('input log too large');
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      fail('input log must be JSON');
    }
    if (!Array.isArray(parsed)) fail('input log must be an array');
    if (parsed.length < 1 || parsed.length > SIM_MAX_TICKS) fail('input log length out of range');
    const inputs: number[] = [];
    for (const v of parsed) {
      const n = typeof v === 'number' ? v : Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 15) fail('invalid input mask');
      inputs.push(n);
    }
    const result = simulateInputs(row.mode, row.level, inputs);
    const now = nowMs(ctx);
    row.inputs_json = raw;
    row.frames = result.frames;
    row.time_ms = BigInt(result.time_ms);
    row.score = BigInt(result.score);
    row.deaths = result.deaths;
    row.shards = result.shards;
    row.notes = result.notes;
    row.hearts = result.hearts;
    row.completed = result.completed;
    row.status = result.completed ? 'completed' : 'incomplete';
    row.client_ts = args.client_ts < now ? args.client_ts : now;
    row.finished_at = now;
    ctx.db.run_session.run_id.update(row);
  }
);
