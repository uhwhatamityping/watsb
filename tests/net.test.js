#!/usr/bin/env node
/* Online-only SpacetimeDB adapter tests (no local fallback/queue). */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');
const netSource = fs.readFileSync(path.join(root, 'js/features/net.js'), 'utf8');
const HEX = 'ab'.repeat(32);
const SERVER_ID = 'keeper_server_01';
const LOCAL_ID = 'keeper_local_01';

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function makeToken(identity) { return 'e30.' + b64url({ hex_identity: identity }) + '.sig'; }

function makeEnv(opts) {
  opts = opts || {};
  const ls = new Map();
  const localStorage = {
    getItem(k) { return ls.has(k) ? ls.get(k) : null; },
    setItem(k, v) { ls.set(String(k), String(v)); },
    removeItem(k) { ls.delete(k); }
  };
  const calls = [], sqls = [];
  let playerRow = opts.playerId === null ? null : { player_id: opts.playerId || SERVER_ID, name: 'Keeper' };
  let kvRows = opts.kvRows || [];
  let saveRow = opts.saveRow || null;
  let runRow = opts.runRow || null;
  let online = opts.online !== false;
  let tokenSeq = 0;

  async function fetchMock(url, o) {
    o = o || {};
    if (!online) throw new TypeError('Failed to fetch');
    const headers = o.headers || {};
    if (/\/v1\/identity$/.test(url) && (o.method || 'GET') === 'POST') {
      tokenSeq++;
      const id = HEX;
      return { ok: true, status: 200, async json() { return { identity: id, token: makeToken(id) }; }, async text() { return ''; } };
    }
    if (/\/v1\/identity\/[^/]+\/verify$/.test(url)) return { ok: true, status: 200, async json() { return { ok: true }; }, async text() { return ''; } };
    if (/\/call\/([^/?]+)$/.test(url)) {
      const reducer = decodeURIComponent(url.match(/\/call\/([^/?]+)$/)[1]);
      const args = JSON.parse(o.body || '[]');
      calls.push({ reducer, args, auth: headers.Authorization || '' });
      if (reducer === 'submit_run') {
        runRow = {
          run_id: args[0], player_id: args[1], mode: 'story', level: 0, status: 'completed',
          frames: 120, time_ms: 2000, score: 3500, deaths: 0, shards: 2, notes: 1, hearts: 0, completed: true,
          created_at: 1, finished_at: 2
        };
      }
      if (reducer === 'submit_save' && opts.conflict) throw new Error('HTTP 400 · save version changed; refresh before saving');
      return { ok: true, status: 200, async text() { return '{}'; }, async json() { return {}; } };
    }
    if (/\/sql$/.test(url)) {
      const q = String(o.body || '');
      sqls.push(q);
      let rows = [];
      if (/FROM player_kv/.test(q)) rows = kvRows;
      else if (/FROM player_save/.test(q)) rows = saveRow ? [saveRow] : [];
      else if (/FROM player WHERE identity/.test(q)) rows = playerRow ? [playerRow] : [];
      else if (/FROM run_session/.test(q)) rows = runRow ? [runRow] : [];
      else if (/FROM friend/.test(q)) rows = [];
      else if (/FROM player_stats/.test(q)) rows = opts.statsRows || [];
      else if (/FROM player_profile/.test(q)) rows = opts.profileRows || [];
      else if (/FROM ta_score/.test(q)) rows = opts.taRows || [];
      else if (/FROM world_totals/.test(q)) rows = opts.worldRows || [];
      else if (/FROM replay/.test(q)) rows = opts.replayRows || [];
      return { ok: true, status: 200, async text() { return JSON.stringify([{ rows }]); }, async json() { return [{ rows }]; } };
    }
    return { ok: true, status: 200, async text() { return '{}'; }, async json() { return {}; } };
  }

  const storeRows = {};
  const pendingW = new Map(), pendingD = new Set();
  let hydrated = false;
  const WrenStore = {
    hydrate(rows) { for (const k of Object.keys(storeRows)) delete storeRows[k]; Object.assign(storeRows, rows || {}); hydrated = true; },
    isHydrated() { return hydrated; },
    pending() { return { writes: pendingW, deletes: pendingD }; },
    takePending() { return { writes: Array.from(pendingW.entries()), deletes: Array.from(pendingD) }; },
    ackWrite(k, raw) { if (pendingW.get(k) === raw) pendingW.delete(k); },
    ackDelete(k) { pendingD.delete(k); },
    get(k, fb) { if (storeRows[k] == null) return fb; try { return JSON.parse(storeRows[k]); } catch (e) { return fb; } },
    set(k, v) { storeRows[k] = JSON.stringify(v); if (!/^save($|:)/.test(k) && !/^net:/.test(k)) pendingW.set(k, storeRows[k]); return true; },
    del(k) { delete storeRows[k]; pendingD.add(k); },
    online() { return online; }
  };
  const Wren = {
    playerId: () => localStorage.getItem('watsb18:playerId') || LOCAL_ID,
    playerName: () => 'Tester',
    validPlayerId: (id) => /^[A-Za-z0-9_-]{6,64}$/.test(String(id || '')),
    validIdentity: (id) => /^[0-9a-f]{64}$/.test(String(id || '')),
    normalizeIdentity: (id) => String(id || '').replace(/^0x/i, '').toLowerCase(),
    shortIdentity: (id) => String(id || '').slice(0, 6) + '…' + String(id || '').slice(-4),
    taEligible: (e) => e && (e.mode === 'ta' || e.mode === 'tafull') && Number.isFinite(e.time) && e.time > 0 && e.time <= 86400,
    taTieRanks: (rows, offset) => rows.map((r, i) => Object.assign({}, r, { rank: (offset || 0) + i + 1 })),
    uid: (p) => (p || 'id') + '_' + (++tokenSeq) + '_abcdef',
    emit() {}
  };
  const window = {
    Wren, WrenStore,
    WREN_CONFIG: { spacetimeUri: 'https://maincloud.spacetimedb.com', module: 'watsb', token: '', requestTimeoutMs: 1000 },
    addEventListener() {}, removeEventListener() {}
  };
  window.window = window;
  const sandbox = {
    window, globalThis: window, Wren, WrenStore, localStorage, navigator: { onLine: true },
    fetch: fetchMock, URL, AbortController, TextEncoder, setTimeout, clearTimeout,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'), btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    encodeURIComponent, decodeURIComponent, escape, unescape, console
  };
  vm.createContext(sandbox);
  vm.runInContext(netSource, sandbox);
  return {
    window, WrenNet: window.WrenNet, WrenStore, localStorage, calls, sqls, storeRows,
    setOnline(v) { online = v; },
    setKv(rows) { kvRows = rows; },
    setSave(row) { saveRow = row; },
    setRun(row) { runRow = row; }
  };
}

async function test(name, fn) {
  try { await fn(); console.log('  ✓ ' + name); }
  catch (e) { console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); process.exitCode = 1; }
}

(async () => {
  console.log('online identity flow');
  await test('sign-in creates an identity, claims and adopts the keeper', async () => {
    const h = makeEnv({ playerId: SERVER_ID });
    const r = await h.WrenNet.signIn({ name: 'Wren' });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.state, 'online');
    const claim = h.calls.find((c) => c.reducer === 'claim_player');
    assert.ok(claim);
    assert.strictEqual(claim.args[0], LOCAL_ID);
    assert.strictEqual(h.localStorage.getItem('watsb18:playerId'), SERVER_ID);
    assert.strictEqual(h.WrenNet.mode(), 'remote');
  });

  await test('ready hydrates server state and pushes queued state writes', async () => {
    const h = makeEnv({ kvRows: [['ta:bests', '{"0":12.5}'], ['shards:wallet', '{"best":4}']] });
    await h.WrenNet.ready();
    assert.strictEqual(h.WrenStore.get('ta:bests', {})['0'], 12.5);
    h.WrenStore.set('ta:entries', [{ level: 0, time: 12.5 }]);
    const out = await h.WrenNet.flushState();
    assert.strictEqual(out.sent, 1);
    const put = h.calls.find((c) => c.reducer === 'put_state');
    assert.ok(put);
    assert.strictEqual(put.args[0], SERVER_ID);
    assert.strictEqual(put.args[1], 'ta:entries');
  });

  await test('offline writes stay in memory and are never reported as local fallback', async () => {
    const h = makeEnv();
    await h.WrenNet.ready();
    h.setOnline(false);
    const res = await h.WrenNet.submitScore({ mode: 'ta', level: 0, time: 12, score: 10, deaths: 0, ts: 1 });
    assert.strictEqual(res.ok, false);
    assert.strictEqual(res.offline, true);
    assert.strictEqual(res.local, undefined);
    assert.strictEqual(h.WrenNet.queue().length, 0);
  });

  console.log('server save sync');
  await test('loads and submits v2 save envelopes', async () => {
    const h = makeEnv({ saveRow: { player_id: LOCAL_ID, player_name: 'Tester', save_json: '{"v":2,"slot":0,"profiles":[]}', version: 3, client_ts: 10, updated_at: 20 } });
    await h.WrenNet.ready();
    const loaded = await h.WrenNet.loadPlayerSave();
    assert.strictEqual(loaded.ok, true);
    assert.strictEqual(loaded.version, 3);
    assert.strictEqual(loaded.save.v, 2);
    const saved = await h.WrenNet.submitPlayerSave({ v: 2, slot: 0, profiles: [] }, 3);
    assert.strictEqual(saved.ok, true);
    assert.strictEqual(saved.version, 4);
    const call = h.calls.find((c) => c.reducer === 'submit_save');
    assert.strictEqual(call.args[3], 3);
  });

  await test('reports conflicts without queuing locally', async () => {
    const h = makeEnv({ conflict: true });
    await h.WrenNet.ready();
    const saved = await h.WrenNet.submitPlayerSave({ v: 2 }, 1);
    assert.strictEqual(saved.ok, false);
    assert.strictEqual(saved.conflict, true);
    assert.strictEqual(saved.queued, undefined);
  });

  console.log('shared boards and runs');
  await test('Time Attack board queries the server and shapes tie ranks', async () => {
    const h = makeEnv({ taRows: [
      [LOCAL_ID, 'Slow', 'ta', 0, 12000, 500, 1, 10, 20],
      [SERVER_ID, 'Fast', 'ta', 0, 9000, 500, 0, 11, 21]
    ] });
    await h.WrenNet.ready();
    const res = await h.WrenNet.taLeaderboard({ mode: 'ta', level: 0, pageSize: 1 });
    assert.strictEqual(res.source, 'remote');
    assert.strictEqual(res.rows.length, 1);
    assert.strictEqual(res.rows[0].name, 'Fast');
    assert.strictEqual(res.rows[0].time, 9);
    assert.strictEqual(res.hasMore, true);
    assert.ok(h.sqls.some((q) => /FROM ta_score/.test(q) && /LIMIT/.test(q)));
    assert.ok(h.sqls.every((q) => !/ORDER BY|OFFSET|\bIN\s*\(/i.test(q)), 'uses the HTTP /sql subset only');
  });

  await test('submits score, replay and stats reducers with expected arguments', async () => {
    const h = makeEnv();
    await h.WrenNet.ready();
    const s = await h.WrenNet.submitScore({ mode: 'ta', level: 2, time: 9.5, score: 300, deaths: 1, ts: 11 });
    assert.strictEqual(s.ok, true);
    const score = h.calls.find((c) => c.reducer === 'submit_score');
    assert.deepStrictEqual(score.args, [SERVER_ID, 'Tester', 'ta', 2, 9500, 300, 1, 11]);
    const r = await h.WrenNet.submitReplay({ id: 'replay_abcdef', level: 1, mode: 'story', time: 30, score: 100, frames: [], picks: [], shardMask: [], noteMask: [], heartMask: [], ts: 5 });
    assert.strictEqual(r.ok, true);
    const replay = h.calls.find((c) => c.reducer === 'submit_replay');
    assert.strictEqual(replay.args[0], 'replay_abcdef');
    assert.strictEqual(replay.args[7], '[]');
    const st = await h.WrenNet.submitStats({ levelsCleared: 3, notesFound: 2, shardsFound: 8, bestScore: 4000, fullGameBest: 120 });
    assert.strictEqual(st.ok, true);
    const stats = h.calls.find((c) => c.reducer === 'submit_stats');
    assert.strictEqual(stats.args[2], 3);
    assert.strictEqual(stats.args[7], 120000);
  });

  await test('run sessions submit fixed-step input logs and return the authoritative result', async () => {
    const h = makeEnv();
    await h.WrenNet.ready();
    const start = await h.WrenNet.startRun('run_abc123', 'story', 0);
    assert.strictEqual(start.ok, true);
    const res = await h.WrenNet.submitRun('run_abc123', [0, 2, 2, 6, 2]);
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.authoritative, true);
    assert.strictEqual(res.result.completed, true);
    assert.strictEqual(res.result.timeMs, 2000);
    const sub = h.calls.find((c) => c.reducer === 'submit_run');
    assert.strictEqual(sub.args[0], 'run_abc123');
    assert.strictEqual(JSON.parse(sub.args[2])[3], 6);
  });

  await test('global stats read server totals', async () => {
    const h = makeEnv({ worldRows: [[1, 4, 30, 12, 40, 9000, 3, 2, 5, 8, 1000, 20, 60, 4, 1234, 99, 52, 600000, 300000]] });
    await h.WrenNet.ready();
    const out = await h.WrenNet.globalStats();
    assert.strictEqual(out.players, 4);
    assert.strictEqual(out.avgCompletionMs, 300000);
  });


  await test('publishes public profile metadata and attaches it to board rows', async () => {
    const h = makeEnv({
      statsRows: [[LOCAL_ID, 'OldName', 3, 2, 4, 1000, 0, 0, 0, 1, 0, 0, 1, 0, 900, 100]],
      profileRows: [[LOCAL_ID, 'Tester', 'Stone reader', 'aurora', '["first_bell"]', 5, 20]]
    });
    await h.WrenNet.ready();
    const p = await h.WrenNet.submitProfile({ description: 'Hi there', banner: 'frostvane', achievements: ['first_bell', 'all_bells'] });
    assert.strictEqual(p.ok, true);
    const call = h.calls.find((c) => c.reducer === 'set_profile');
    assert.ok(call);
    assert.deepStrictEqual(call.args, [SERVER_ID, 'Tester', 'Hi there', 'frostvane', '["first_bell","all_bells"]']);
    const res = await h.WrenNet.leaderboard({});
    assert.strictEqual(res.source, 'remote');
    assert.strictEqual(res.rows.length, 1);
    assert.strictEqual(res.rows[0].name, 'Tester');
    assert.strictEqual(res.rows[0].description, 'Stone reader');
    assert.strictEqual(res.rows[0].banner, 'aurora');
    assert.deepStrictEqual(Array.from(res.rows[0].achievementsList), ['first_bell']);
    assert.ok(h.sqls.some((q) => /FROM player_profile/.test(q)));
  });

  if (process.exitCode) process.exit(process.exitCode);
})();
