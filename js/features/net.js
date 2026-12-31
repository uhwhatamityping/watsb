/* SpacetimeDB online adapter (online-only).
 *
 * The browser authenticates with an anonymous guest identity, hydrates the
 * keeper's server state, and talks to SpacetimeDB reducers/SQL. There is no
 * local gameplay/feature fallback or localStorage write queue: failures are
 * reported and retried in memory while the page stays open. Only the guest
 * identity, token, optional opt-out and player id live in localStorage. */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;
  const cfg = window.WREN_CONFIG || { spacetimeUri: 'https://maincloud.spacetimedb.com', module: 'watsb', token: '', requestTimeoutMs: 3500 };

  const TOKEN_KEY = 'watsb18:token';
  const IDENTITY_KEY = 'watsb18:identity';
  const NAME_KEY = 'watsb18:accountName';
  const OPT_OUT_KEY = 'watsb18:accountOptOut';
  const PREVIOUS_ID_KEY = 'watsb18:previousPlayerId';
  const FRIENDS_KEY = 'net:friends';
  const PLAYER_SAVE_CAP = 1000000;
  const MATCH_STATE_CAP = 64000;

  let remoteOnline = false;
  let lastError = '';
  let sessionPromise = null;
  let readyPromise = null;
  let hydratePromise = null;
  let flushTimer = null;

  function lsGet(key) { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } }
  function lsSet(key, value) {
    try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch (e) { /* private mode */ }
  }

  const account = {
    state: 'signed-out',
    identity: Wren.normalizeIdentity(lsGet(IDENTITY_KEY)),
    name: lsGet(NAME_KEY),
    error: '',
    verified: false,
    adopted: false
  };

  function emitAccount() { Wren.emit('account', WrenNet.account()); }
  function setAccount(state, error) {
    account.state = state;
    account.error = error || '';
    if (state !== 'online') remoteOnline = false;
    emitAccount();
    Wren.emit('netstatus', WrenNet.status());
  }

  function base() {
    return String(cfg.spacetimeUri || '').replace(/\/+$/, '') + '/v1/database/' + encodeURIComponent(cfg.module || 'watsb');
  }
  function origin() {
    try { return new URL(cfg.spacetimeUri).origin; } catch (e) { return String(cfg.spacetimeUri || '').replace(/\/+$/, ''); }
  }
  function token() { return cfg.token || lsGet(TOKEN_KEY); }

  function identityFromToken(tk) {
    try {
      const parts = String(tk || '').split('.');
      if (parts.length < 2) return '';
      let b = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (b.length % 4) b += '=';
      const json = JSON.parse(decodeURIComponent(escape(atob(b))));
      return Wren.normalizeIdentity(json.hex_identity || json.sub || '');
    } catch (e) { return ''; }
  }

  function isNetworkError(e) {
    const msg = String((e && e.message) || e || '');
    return !!(e && (e.name === 'TypeError' || e.name === 'AbortError')) ||
      /failed to fetch|networkerror|network error|abort|load failed/i.test(msg);
  }
  function friendly(e) {
    const msg = String((e && e.message) || e || 'Could not reach SpacetimeDB');
    if (isNetworkError(e)) return 'Network unavailable — reconnect to play online.';
    if (/HTTP 401|HTTP 403/i.test(msg)) return 'The server rejected this identity. Sign in again to refresh it.';
    if (/HTTP 429|too many writes/i.test(msg)) return 'The shared server is rate limiting writes. Try again in a minute.';
    return msg;
  }
  function markError(e) {
    lastError = friendly(e);
    remoteOnline = false;
    Wren.emit('netstatus', WrenNet.status());
  }
  function markOnline() {
    if (!remoteOnline) { remoteOnline = true; Wren.emit('netstatus', WrenNet.status()); }
  }

  async function rawFetch(url, opts) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), cfg.requestTimeoutMs || 3500) : null;
    try { return await fetch(url, Object.assign({ signal: ctl ? ctl.signal : undefined }, opts || {})); }
    finally { if (timer) clearTimeout(timer); }
  }

  async function http(path, opts) {
    if (!cfg.spacetimeUri) throw new Error('SpacetimeDB endpoint is not configured');
    const headers = { 'Content-Type': 'application/json' };
    const tk = token();
    if (tk) headers.Authorization = 'Bearer ' + tk;
    const res = await rawFetch(base() + path, Object.assign({ headers }, opts || {}));
    if (!res.ok) {
      let detail = '';
      try {
        const t = await res.text();
        if (t) { try { const j = JSON.parse(t); detail = j.message || j.error || t; } catch (e2) { detail = t; } }
      } catch (e2) { /* ignore */ }
      throw new Error('HTTP ' + res.status + (detail ? ' · ' + String(detail).slice(0, 180) : ''));
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  async function call(reducer, args) {
    return http('/call/' + encodeURIComponent(reducer), { method: 'POST', body: JSON.stringify(args || []) });
  }

  async function runSql(query) {
    if (!cfg.spacetimeUri) throw new Error('SpacetimeDB endpoint is not configured');
    if (!token()) {
      if (lsGet(OPT_OUT_KEY) === '1') throw new Error('signed out: sign in to read shared data');
      await ensureIdentity();
    }
    const headers = { 'Content-Type': 'text/plain' };
    const tk = token();
    if (tk) headers.Authorization = 'Bearer ' + tk;
    const res = await rawFetch(base() + '/sql', { method: 'POST', headers, body: query });
    if (!res.ok) {
      let detail = '';
      try {
        const t = await res.text();
        if (t) { try { const j = JSON.parse(t); detail = j.message || j.error || t; } catch (e2) { detail = t; } }
      } catch (e2) { /* ignore */ }
      throw new Error('HTTP ' + res.status + (detail ? ' · ' + String(detail).slice(0, 180) : ''));
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  function col(row, key, index) {
    if (row == null) return undefined;
    if (Array.isArray(row)) return row[index];
    return row[key];
  }
  function firstRow(res) {
    const rows = (Array.isArray(res) ? (res[0] && res[0].rows) : res && res.rows) || [];
    return rows[0] || null;
  }
  function sqlRows(res) {
    return (Array.isArray(res) ? (res[0] && res[0].rows) : res && res.rows) || [];
  }

  // ---- server state hydration/writes -------------------------------------
  async function hydrateState() {
    const me = Wren.playerId();
    if (!me) throw new Error('no keeper identity');
    const res = await runSql("SELECT key_name, value_json FROM player_kv WHERE player_id = '" + me + "'");
    const out = {};
    for (const r of sqlRows(res)) {
      const k = String(col(r, 'key_name', 0) || '');
      const raw = String(col(r, 'value_json', 1) || '');
      if (k) out[k] = raw;
    }
    Store.hydrate(out);
    return out;
  }

  function putState(key, raw) {
    if (!Store || Store.isHydrated() === false) return;
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => { flushTimer = null; flushState().catch(() => {}); }, 120);
  }
  function deleteState(key) {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => { flushTimer = null; flushState().catch(() => {}); }, 120);
  }
  async function flushState() {
    if (!cfg.spacetimeUri || account.state !== 'online' || !remoteOnline) return { sent: 0, left: 0 };
    const pending = Store.takePending ? Store.takePending() : { writes: [], deletes: [] };
    let sent = 0;
    for (const [key, raw] of pending.writes) {
      try {
        await call('put_state', [Wren.playerId(), key, raw, Date.now()]);
        Store.ackWrite(key, raw);
        sent++;
      } catch (e) { lastError = friendly(e); markError(e); break; }
    }
    if (remoteOnline) for (const key of pending.deletes) {
      try {
        await call('delete_state', [Wren.playerId(), key]);
        Store.ackDelete(key);
        sent++;
      } catch (e) { lastError = friendly(e); markError(e); break; }
    }
    if (sent) markOnline();
    return { sent, left: Store.pending ? Store.pending().writes.size + Store.pending().deletes.size : 0 };
  }

  // ---- friends ------------------------------------------------------------
  function cachedFriends() {
    const list = Store.get(FRIENDS_KEY, []);
    if (!Array.isArray(list)) return [];
    const out = [], seen = new Set();
    for (const f of list) {
      const id = String((f && f.id) || '');
      if (!Wren.validPlayerId(id) || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, name: String((f && f.name) || 'Lantern-keeper').slice(0, 24) });
    }
    return out;
  }
  function saveFriends(list) {
    const out = [], seen = new Set();
    for (const f of Array.isArray(list) ? list : []) {
      const id = String((f && f.id) || '');
      if (!Wren.validPlayerId(id) || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, name: String((f && f.name) || 'Lantern-keeper').slice(0, 24) });
    }
    Store.set(FRIENDS_KEY, out.slice(0, 200));
    return out;
  }
  /* SpacetimeDB's HTTP /sql subset supports simple equality filters and OR,
   * but not IN (...) or ORDER BY/OFFSET. Build equality OR-groups for keeper
   * id lists and sort/page result sets in the browser. */
  const SQL_SCAN_LIMIT = 1000;
  function idClause(column, ids) {
    const clean = [];
    for (const raw of Array.isArray(ids) ? ids : []) {
      const id = String(raw == null ? '' : raw);
      if (Wren.validPlayerId(id) && clean.indexOf(id) < 0) clean.push(id);
    }
    if (!clean.length) return '';
    return '(' + clean.map((id) => column + " = '" + id + "'").join(' OR ') + ')';
  }
  async function remoteFriends() {
    const me = Wren.playerId();
    if (!Wren.validPlayerId(me)) return [];
    const res = await runSql("SELECT friend_id FROM friend WHERE player_id = '" + me + "' LIMIT " + SQL_SCAN_LIMIT);
    const ids = sqlRows(res).map((r) => String(col(r, 'friend_id', 0) || '')).filter((id) => Wren.validPlayerId(id));
    if (!ids.length) return [];
    const clause = idClause('player_id', ids.slice(0, 200));
    if (!clause) return [];
    const res2 = await runSql('SELECT player_id, name FROM player WHERE ' + clause + ' LIMIT ' + SQL_SCAN_LIMIT);
    const names = new Map();
    for (const r of sqlRows(res2)) names.set(String(col(r, 'player_id', 0) || ''), String(col(r, 'name', 1) || ''));
    return ids.map((id) => ({ id, name: names.get(id) || 'Lantern-keeper' }));
  }

  // ---- public player profiles -------------------------------------------
  function parseAchievementIds(raw) {
    try {
      const list = JSON.parse(String(raw || '[]'));
      if (!Array.isArray(list)) return [];
      const out = [];
      for (const id of list.slice(0, 128)) {
        const s = String(id || '').trim();
        if (/^[a-z0-9_]{1,32}$/.test(s) && out.indexOf(s) < 0) out.push(s);
      }
      return out;
    } catch (e) { return []; }
  }
  async function remoteProfiles(ids) {
    const out = new Map();
    const clean = [];
    for (const raw of ids || []) {
      const id = String(raw || '');
      if (Wren.validPlayerId(id) && clean.indexOf(id) < 0) clean.push(id);
    }
    if (!clean.length) return out;
    try {
      const clause = idClause('player_id', clean.slice(0, 100));
      const res = await runSql('SELECT player_id, player_name, description, banner, achievements_json, updated_at FROM player_profile WHERE ' + clause + ' LIMIT ' + SQL_SCAN_LIMIT);
      for (const r of sqlRows(res)) {
        const id = String(col(r, 'player_id', 0) || '');
        if (!id) continue;
        out.set(id, {
          playerId: id,
          name: String(col(r, 'player_name', 1) || ''),
          description: String(col(r, 'description', 2) || '').slice(0, 160),
          banner: String(col(r, 'banner', 3) || ''),
          achievementsList: parseAchievementIds(col(r, 'achievements_json', 4)),
          ts: Number(col(r, 'updated_at', 5)) || 0
        });
      }
    } catch (e) { /* profile metadata is optional for board rows */ }
    return out;
  }
  async function attachProfiles(rows) {
    if (!rows.length) return rows;
    const profs = await remoteProfiles(rows.map((r) => r.playerId));
    for (const row of rows) {
      const p = profs.get(String(row.playerId || ''));
      if (!p) continue;
      if (p.name) row.name = p.name;
      row.description = p.description;
      row.banner = p.banner;
      row.achievementsList = p.achievementsList;
      if (p.ts) row.profileTs = p.ts;
    }
    return rows;
  }

  // ---- shared aggregate totals -------------------------------------------
  function globalStatsRow(r) {
    if (!r) return null;
    const n = (key, index) => Number(col(r, key, index)) || 0;
    const players = n('players', 1);
    const levelsCleared = n('levels_cleared', 2);
    const notesFound = n('notes_found', 3);
    const shardsFound = n('shards_found', 4);
    const fullGamePlayers = n('full_game_players', 7);
    const collectiblesRaw = Number(col(r, 'collectibles_found', 16)) || 0;
    const fullGameMs = Number(col(r, 'full_game_ms', 17)) || 0;
    const avgRaw = Number(col(r, 'avg_completion_ms', 18)) || 0;
    return {
      players, levelsCleared, notesFound, shardsFound,
      collectiblesFound: collectiblesRaw || notesFound + shardsFound,
      bestScore: n('best_score', 5), taLevels: n('ta_levels', 6),
      fullGamePlayers, fullGameMs,
      avgCompletionMs: avgRaw || (fullGamePlayers > 0 ? Math.round(fullGameMs / fullGamePlayers) : 0),
      replays: n('replays', 8), achievements: n('achievements', 9),
      playSec: n('play_sec', 10), deaths: n('deaths', 11), runs: n('runs', 12), stomps: n('stomps', 13),
      rankingScore: n('ranking_score', 14), updatedAt: n('updated_at', 15), source: 'remote'
    };
  }

  const REPLAY_MODES = ['story', 'ta', 'tafull', 'trial', 'endless', 'custom'];
  function normalizeReplayQuery(query) {
    const raw = query || {};
    const page = Math.max(0, Math.floor(Number(raw.page) || 0));
    const pageSize = Math.max(1, Math.min(30, Math.floor(Number(raw.pageSize) || 10)));
    const level = raw.level == null || raw.level === '' ? null : Math.max(0, Math.min(64, Math.floor(Number(raw.level) || 0)));
    const mode = REPLAY_MODES.indexOf(raw.mode) >= 0 ? raw.mode : '';
    return { page, pageSize, offset: page * pageSize, level, mode };
  }
  function replayRow(r) {
    return {
      id: String(col(r, 'replay_id', 0) || ''),
      playerId: String(col(r, 'player_id', 1) || ''),
      name: col(r, 'player_name', 2) || 'Lantern-keeper',
      level: Number(col(r, 'level', 3)) || 0,
      mode: col(r, 'mode', 4) || 'story',
      time: (Number(col(r, 'time_ms', 5)) || 0) / 1000,
      score: Number(col(r, 'score', 6)) || 0,
      ts: Number(col(r, 'created_at', 8) || col(r, 'client_ts', 7)) || 0,
      source: 'remote'
    };
  }
  function parseJsonArray(s) {
    try { const v = JSON.parse(String(s == null ? '' : s) || '[]'); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }

  function validMatchId(id) { return /^[a-z0-9_-]{6,96}$/i.test(String(id == null ? '' : id)); }
  function validMatchMode(mode) { return /^[a-z0-9][a-z0-9_-]{0,31}$/.test(String(mode == null ? '' : mode)); }
  function matchRow(r) {
    if (!r) return null;
    const raw = col(r, 'state_json', 5) || '{}';
    let state = raw;
    try { state = JSON.parse(raw); } catch (e) { /* keep text */ }
    return {
      id: String(col(r, 'match_id', 0) || ''),
      mode: col(r, 'mode', 1) || '',
      hostPlayerId: String(col(r, 'host_player_id', 2) || ''),
      guestPlayerId: String(col(r, 'guest_player_id', 3) || ''),
      status: col(r, 'status', 4) || 'open',
      state, stateJson: raw,
      version: Number(col(r, 'version', 6)) || 0,
      hostScore: Number(col(r, 'host_score', 7)) || 0,
      guestScore: Number(col(r, 'guest_score', 8)) || 0,
      winnerPlayerId: String(col(r, 'winner_player_id', 9) || ''),
      createdAt: Number(col(r, 'created_at', 10)) || 0,
      updatedAt: Number(col(r, 'updated_at', 11)) || 0,
      source: 'remote'
    };
  }
  function playerSaveRow(r) {
    if (!r) return null;
    const raw = String(col(r, 'save_json', 2) || '');
    let save = null;
    try { save = JSON.parse(raw); } catch (e) { save = null; }
    return {
      playerId: String(col(r, 'player_id', 0) || ''),
      name: String(col(r, 'player_name', 1) || ''),
      save, saveJson: raw,
      version: Number(col(r, 'version', 3)) || 0,
      clientTs: Number(col(r, 'client_ts', 4)) || 0,
      updatedAt: Number(col(r, 'updated_at', 5)) || 0
    };
  }
  async function remotePlayerSave() {
    const me = Wren.playerId();
    const sql = 'SELECT player_id, player_name, save_json, version, client_ts, updated_at' +
      " FROM player_save WHERE player_id = '" + me + "' LIMIT 1";
    return playerSaveRow(firstRow(await runSql(sql)));
  }

  const TA_LEVELS = 15;
  function normalizeTaQuery(query) {
    const raw = query || {};
    const mode = raw.mode === 'tafull' ? 'tafull' : 'ta';
    let level;
    if (mode === 'tafull') level = -1;
    else {
      const lv = Number(raw.level);
      level = Number.isInteger(lv) ? Math.max(0, Math.min(TA_LEVELS - 1, lv)) : 0;
    }
    const page = Math.max(0, Math.floor(Number(raw.page) || 0));
    const pageSize = Math.max(1, Math.min(50, Math.floor(Number(raw.pageSize) || 20)));
    const scope = raw.scope === 'friends' ? 'friends' : 'global';
    const friends = (Array.isArray(raw.friends) ? raw.friends : [])
      .map((f) => String(f && typeof f === 'object' ? (f.id == null ? '' : f.id) : (f == null ? '' : f)))
      .filter((id) => Wren.validPlayerId(id));
    const sinceN = Math.floor(Number(raw.since) || 0);
    return { mode, level, page, pageSize, offset: page * pageSize, scope, friends, since: sinceN > 0 ? sinceN : 0 };
  }
  function scoreRow(r) {
    return {
      playerId: String(col(r, 'player_id', 0) || ''),
      name: col(r, 'player_name', 1) || 'Lantern-keeper',
      mode: col(r, 'mode', 2),
      level: Number(col(r, 'level', 3)),
      time: (Number(col(r, 'time_ms', 4)) || 0) / 1000,
      score: Number(col(r, 'score', 5)) || 0,
      deaths: Number(col(r, 'deaths', 6)) || 0,
      ts: Number(col(r, 'created_at', 8) || col(r, 'client_ts', 7)) || 0,
      source: 'remote'
    };
  }
  async function remoteTaLeaderboard(q) {
    const where = ["mode = '" + q.mode + "'", 'level = ' + q.level];
    if (q.scope === 'friends') {
      const ids = Array.from(new Set(q.friends.concat([Wren.playerId()])));
      const clause = idClause('player_id', ids);
      if (!clause) return { rows: [], source: 'remote', page: q.page, pageSize: q.pageSize, offset: q.offset, hasMore: false, total: 0 };
      where.push(clause);
    }
    if (q.since) where.push('created_at >= ' + q.since);
    const sql = 'SELECT player_id, player_name, mode, level, time_ms, score, deaths, client_ts, created_at FROM ta_score' +
      ' WHERE ' + where.join(' AND ') + ' LIMIT ' + SQL_SCAN_LIMIT;
    const all = sqlRows(await runSql(sql)).map(scoreRow).sort((a, b) =>
      (a.time - b.time) || (a.ts - b.ts) || (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0));
    const mapped = all.slice(q.offset, q.offset + q.pageSize);
    const rows = Wren.taTieRanks ? Wren.taTieRanks(mapped, q.offset) : mapped;
    return {
      rows, source: 'remote', page: q.page, pageSize: q.pageSize, offset: q.offset,
      hasMore: all.length > q.offset + q.pageSize, total: all.length
    };
  }
  async function remoteGlobalStats() {
    const sql = 'SELECT id, players, levels_cleared, notes_found, shards_found, best_score, ta_levels,' +
      ' full_game_players, replays, achievements, play_sec, deaths, runs, stomps, ranking_score, updated_at,' +
      ' collectibles_found, full_game_ms, avg_completion_ms FROM world_totals WHERE id = 1 LIMIT 1';
    return globalStatsRow(firstRow(await runSql(sql)));
  }
  async function remoteReplayArchive(q) {
    const where = [];
    if (q.level != null) where.push('level = ' + q.level);
    if (q.mode) where.push("mode = '" + q.mode + "'");
    const sql = 'SELECT replay_id, player_id, player_name, level, mode, time_ms, score, client_ts, created_at' +
      ' FROM replay' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' LIMIT ' + SQL_SCAN_LIMIT;
    const all = sqlRows(await runSql(sql)).map(replayRow).sort((a, b) =>
      (b.ts - a.ts) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const rows = all.slice(q.offset, q.offset + q.pageSize);
    return {
      rows, source: 'remote', page: q.page, pageSize: q.pageSize, offset: q.offset,
      hasMore: all.length > q.offset + q.pageSize, total: all.length
    };
  }
  async function remoteMatch(id) {
    const sql = 'SELECT match_id, mode, host_player_id, guest_player_id, status, state_json, version,' +
      ' host_score, guest_score, winner_player_id, created_at, updated_at FROM match_room' +
      " WHERE match_id = '" + id + "' LIMIT 1";
    return matchRow(firstRow(await runSql(sql)));
  }
  async function remoteRun(id) {
    const sql = 'SELECT run_id, player_id, mode, level, status, frames, time_ms, score, deaths, shards, notes, hearts, completed, created_at, finished_at' +
      " FROM run_session WHERE run_id = '" + id + "' LIMIT 1";
    const r = firstRow(await runSql(sql));
    if (!r) return null;
    return {
      id: String(col(r, 'run_id', 0) || ''), playerId: String(col(r, 'player_id', 1) || ''),
      mode: col(r, 'mode', 2), level: Number(col(r, 'level', 3)),
      status: col(r, 'status', 4), frames: Number(col(r, 'frames', 5)) || 0,
      timeMs: Number(col(r, 'time_ms', 6)) || 0, score: Number(col(r, 'score', 7)) || 0,
      deaths: Number(col(r, 'deaths', 8)) || 0, shards: Number(col(r, 'shards', 9)) || 0,
      notes: Number(col(r, 'notes', 10)) || 0, hearts: Number(col(r, 'hearts', 11)) || 0,
      completed: !!col(r, 'completed', 12), createdAt: Number(col(r, 'created_at', 13)) || 0,
      finishedAt: Number(col(r, 'finished_at', 14)) || 0, source: 'remote'
    };
  }

  async function createIdentity() {
    const res = await rawFetch(origin() + '/v1/identity', { method: 'POST' });
    if (!res.ok) throw new Error('identity service HTTP ' + res.status);
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!data || !data.token) throw new Error('identity service returned no token');
    const id = Wren.normalizeIdentity(data.identity || identityFromToken(data.token));
    if (!Wren.validIdentity(id)) throw new Error('identity service returned an invalid identity');
    lsSet(TOKEN_KEY, data.token);
    lsSet(IDENTITY_KEY, id);
    account.identity = id;
    account.verified = true;
    return { identity: id, token: data.token };
  }
  async function verifyIdentity(identity, tk) {
    const res = await rawFetch(origin() + '/v1/identity/' + encodeURIComponent(identity) + '/verify', {
      method: 'GET', headers: { Authorization: 'Bearer ' + tk }
    });
    if (res.status === 400 || res.status === 401) return false;
    if (res.status === 404) return true;
    if (!res.ok) throw new Error('identity verify HTTP ' + res.status);
    return true;
  }
  async function ensureIdentity() {
    let tk = token();
    let id = Wren.normalizeIdentity(account.identity || lsGet(IDENTITY_KEY) || (tk ? identityFromToken(tk) : ''));
    if (!id && tk) id = identityFromToken(tk);
    if (tk && id && !account.verified) {
      const ok = await verifyIdentity(id, tk);
      if (!ok) {
        if (cfg.token) throw new Error('The configured SpacetimeDB token was rejected.');
        lsSet(TOKEN_KEY, '');
        lsSet(IDENTITY_KEY, '');
        account.identity = '';
        tk = '';
        id = '';
      } else account.verified = true;
    }
    if (!tk) return createIdentity();
    if (!Wren.validIdentity(id)) throw new Error('Could not determine this browser identity.');
    account.identity = id;
    lsSet(IDENTITY_KEY, id);
    return { identity: id, token: tk };
  }
  async function adoptIdentity(identity) {
    if (!Wren.validIdentity(identity)) return;
    const res = await runSql("SELECT player_id, name FROM player WHERE identity = '" + identity + "' LIMIT 1");
    const row = firstRow(res);
    if (!row) return;
    const serverId = String(col(row, 'player_id', 0) || '');
    const serverName = String(col(row, 'name', 1) || '');
    if (Wren.validPlayerId(serverId) && serverId !== Wren.playerId()) {
      lsSet(PREVIOUS_ID_KEY, Wren.playerId());
      lsSet('watsb18:playerId', serverId);
      account.adopted = true;
      Wren.emit('account:adopt', { playerId: serverId });
    }
    if (serverName && !account.name) { account.name = serverName; lsSet(NAME_KEY, serverName); }
  }
  async function claimKeeper(name) {
    const id = Wren.playerId();
    try { await call('claim_player', [id, name]); }
    catch (e) {
      if (!/linked to another identity/i.test(String((e && e.message) || ''))) throw e;
      lsSet(PREVIOUS_ID_KEY, id);
      const fresh = Wren.uid('keeper');
      lsSet('watsb18:playerId', fresh);
      account.adopted = true;
      await call('claim_player', [fresh, name]);
    }
    await adoptIdentity(account.identity);
  }

  async function signIn(opts) {
    opts = opts || {};
    if (!cfg.spacetimeUri) return { ok: false, state: 'error', error: 'SpacetimeDB endpoint is not configured.' };
    if (sessionPromise) return sessionPromise;
    sessionPromise = (async () => {
      setAccount('linking');
      try {
        const wanted = String(opts.name == null ? account.name : opts.name).trim().slice(0, 24);
        const name = wanted || account.name || Wren.playerName();
        await ensureIdentity();
        await claimKeeper(name);
        account.name = name;
        lsSet(NAME_KEY, name);
        if (opts.manual) lsSet(OPT_OUT_KEY, '');
        lastError = '';
        account.verified = true;
        remoteOnline = true;
        account.state = 'online';
        account.error = '';
        emitAccount();
        Wren.emit('netstatus', WrenNet.status());
        return { ok: true, state: 'online', identity: account.identity, playerId: Wren.playerId() };
      } catch (e) {
        const state = isNetworkError(e) ? 'offline' : 'error';
        lastError = friendly(e);
        setAccount(state, lastError);
        return { ok: false, state, error: lastError };
      } finally { sessionPromise = null; }
    })();
    return sessionPromise;
  }

  function ensureSession() {
    if (!cfg.spacetimeUri) return Promise.resolve({ ok: false, state: 'error', error: 'SpacetimeDB endpoint is not configured.' });
    if (lsGet(OPT_OUT_KEY) === '1' && !account.identity) {
      setAccount('signed-out');
      return Promise.resolve({ ok: false, state: 'signed-out' });
    }
    if (account.state === 'online' && account.identity) {
      remoteOnline = true;
      return Promise.resolve({ ok: true, state: 'online', identity: account.identity, playerId: Wren.playerId() });
    }
    return signIn({ silent: true });
  }
  function signOut() {
    lsSet(OPT_OUT_KEY, '1');
    lsSet(TOKEN_KEY, '');
    lsSet(IDENTITY_KEY, '');
    account.identity = '';
    account.name = '';
    account.verified = false;
    account.adopted = false;
    lsSet(NAME_KEY, '');
    lastError = '';
    setAccount('signed-out');
    return WrenNet.account();
  }

  async function sendScore(entry) {
    if (!Wren.taEligible(entry)) throw new Error('not an eligible Time Attack record');
    return call('submit_score', [
      entry.playerId || Wren.playerId(), entry.name || Wren.playerName(),
      entry.mode || 'ta', entry.mode === 'tafull' ? -1 : (entry.level | 0),
      Math.max(1, Math.round((entry.time || 0) * 1000)),
      Math.max(0, Math.round(entry.score || 0)),
      Math.max(0, Math.round(entry.deaths || 0)),
      Math.max(0, Math.round(entry.ts || Date.now()))
    ]);
  }
  async function sendReplay(rec) {
    return call('submit_replay', [
      rec.id, Wren.playerId(), rec.author ? rec.author.name : Wren.playerName(),
      rec.level | 0, rec.mode || 'story',
      Math.round((rec.time || 0) * 1000), Math.round(rec.score || 0),
      JSON.stringify(rec.frames || []), JSON.stringify(rec.picks || []),
      JSON.stringify(rec.shardMask || []), JSON.stringify(rec.noteMask || []),
      JSON.stringify(rec.heartMask || []), rec.ts || Date.now()
    ]);
  }
  function statsArgs(s) {
    s = s || {};
    const n = (v, cap) => Math.max(0, Math.min(cap, Math.round(Number(v) || 0)));
    return [
      Wren.playerId(), account.name || Wren.playerName(),
      n(s.levelsCleared, 64), n(s.notesFound, 10000), n(s.shardsFound, 10000),
      n(s.bestScore, 10000000), n(s.taLevels, 64),
      n((s.fullGameBest || 0) * 1000, 86400000), n(s.replays, 1000), n(s.achievements, 128),
      n(s.playSec, 3153600000), n(s.deaths, 10000000), n(s.runs, 10000000), n(s.stomps, 10000000)
    ];
  }
  async function sendFriend(item) {
    item = item || {};
    const fid = String(item.friendId || '');
    if (!Wren.validPlayerId(fid)) throw new Error('invalid friend keeper id');
    return call(item.action === 'unlink' ? 'unlink_friend' : 'link_friend', [Wren.playerId(), fid]);
  }
  async function onlineCall(reducer, args) {
    const s = await ensureSession();
    if (!s.ok) return { ok: false, offline: true, error: s.error || lastError };
    if (WrenNet.mode() !== 'remote') return { ok: false, offline: true, error: lastError || 'SpacetimeDB is unreachable' };
    try { await call(reducer, args); markOnline(); return { ok: true }; }
    catch (e) { markError(e); return { ok: false, offline: true, error: lastError }; }
  }

  async function doReady() {
    const s = await ensureSession();
    if (!s.ok) throw new Error(s.error || lastError || 'Could not sign in to SpacetimeDB.');
    if (!hydratePromise) hydratePromise = hydrateState().catch((e) => { hydratePromise = null; markError(e); throw e; });
    await hydratePromise;
    await flushState().catch(() => {});
    try { saveFriends(await remoteFriends()); } catch (e) { /* friends refresh is best-effort */ }
    return WrenNet.account();
  }

  const WrenNet = window.WrenNet = {
    configured: !!cfg.spacetimeUri,
    ready() {
      if (!readyPromise) readyPromise = doReady().catch((e) => { readyPromise = null; throw e; });
      return readyPromise;
    },
    whenReady() { return this.ready(); },
    mode() {
      if (!cfg.spacetimeUri) return 'offline';
      return remoteOnline && Store.online() ? 'remote' : 'offline';
    },
    status() {
      const pending = Store.pending ? Store.pending() : { writes: new Map(), deletes: new Set() };
      return {
        mode: this.mode(), configured: !!cfg.spacetimeUri, online: Store.online(),
        queued: pending.writes.size + pending.deletes.size,
        error: lastError, account: this.account()
      };
    },
    account() {
      return {
        state: account.state, identity: account.identity,
        shortIdentity: Wren.shortIdentity(account.identity),
        name: account.name || Wren.playerName(), playerId: Wren.playerId(),
        adopted: account.adopted, configured: !!cfg.spacetimeUri, error: account.error
      };
    },
    signIn, signOut, ensureSession,
    queue() { return []; },
    enqueue() { /* online-only: no localStorage write queue */ },
    putState, deleteState, flushState,
    async flush() {
      const s = await ensureSession();
      if (!s.ok) return { sent: 0, left: 0, auth: false, error: s.error || lastError };
      if (!Store.isHydrated()) { try { await hydrateState(); } catch (e) { return { sent: 0, left: 0, auth: true, error: friendly(e) }; } }
      const res = await flushState();
      if (window.WrenSaveSync && typeof window.WrenSaveSync.flush === 'function') {
        try { await window.WrenSaveSync.flush(); } catch (e) { /* reported by save sync */ }
      }
      return Object.assign({ auth: true }, res);
    },

    // ---- authoritative run sessions --------------------------------------
    async startRun(runId, mode, level) {
      const res = await onlineCall('start_run', [runId, Wren.playerId(), account.name || Wren.playerName(), mode, level, Date.now()]);
      return res;
    },
    async submitRun(runId, inputs) {
      let json;
      try { json = JSON.stringify(inputs || []); } catch (e) { return { ok: false, error: 'Input log is not serializable.' }; }
      if (json.length > 2000000) return { ok: false, error: 'Input log is too large.' };
      const res = await onlineCall('submit_run', [runId, Wren.playerId(), json, Date.now()]);
      if (!res.ok) return res;
      try {
        const result = await remoteRun(runId);
        Wren.emit('run:verified', result);
        return { ok: true, result, authoritative: true };
      } catch (e) { markError(e); return { ok: false, error: lastError }; }
    },

    // ---- stored player save ----------------------------------------------
    async loadPlayerSave() {
      if (this.mode() !== 'remote') return { ok: false, offline: true, save: null, version: 0, error: lastError || 'SpacetimeDB is unreachable' };
      try {
        const row = await remotePlayerSave();
        markOnline();
        return {
          ok: true, source: 'remote', playerId: Wren.playerId(),
          save: row ? row.save : null, name: row ? row.name : '',
          version: row ? row.version : 0, clientTs: row ? row.clientTs : 0, updatedAt: row ? row.updatedAt : 0
        };
      } catch (e) {
        markError(e);
        return { ok: false, offline: true, save: null, version: 0, error: lastError };
      }
    },
    async submitPlayerSave(save, expectedVersion) {
      let json;
      try { json = JSON.stringify(save); } catch (e) { return { ok: false, error: 'Save is not serializable.' }; }
      if (!json || json.length > PLAYER_SAVE_CAP) return { ok: false, tooLarge: true, error: 'Save is too large to sync (limit 1 MB).' };
      const version = Math.max(0, Math.floor(Number(expectedVersion) || 0));
      const s = await ensureSession();
      if (!s.ok) return { ok: false, offline: true, error: s.error || lastError };
      if (this.mode() !== 'remote') return { ok: false, offline: true, error: lastError || 'SpacetimeDB is unreachable' };
      try {
        await call('submit_save', [Wren.playerId(), account.name || Wren.playerName(), json, version, Date.now()]);
        markOnline();
        Wren.emit('net:submitted', { kind: 'save' });
        return { ok: true, version: version + 1 };
      } catch (e) {
        const msg = String((e && e.message) || e || '');
        if (/save version changed|no save exists/i.test(msg)) {
          return { ok: false, conflict: true, offline: false, error: 'Save changed on another device; merging…' };
        }
        markError(e);
        return { ok: false, offline: true, error: lastError };
      }
    },

    // ---- shared friends ---------------------------------------------------
    friends() { return cachedFriends(); },
    async refreshFriends() {
      if (this.mode() !== 'remote') return cachedFriends();
      try { const list = saveFriends(await remoteFriends()); markOnline(); return list; }
      catch (e) { markError(e); return cachedFriends(); }
    },
    async linkFriend(friendId) {
      const fid = String(friendId == null ? '' : friendId).trim();
      if (!Wren.validPlayerId(fid)) return { ok: false, error: 'Enter a keeper id (6–64 letters, digits, - or _).' };
      if (fid === Wren.playerId()) return { ok: false, error: 'You cannot add your own keeper.' };
      try {
        await sendFriend({ action: 'link', friendId: fid });
        markOnline();
        const list = saveFriends(await remoteFriends());
        Wren.emit('net:submitted', { kind: 'friend', action: 'link' });
        return { ok: true, friends: list };
      } catch (e) { markError(e); return { ok: false, error: lastError }; }
    },
    async unlinkFriend(friendId) {
      const fid = String(friendId == null ? '' : friendId).trim();
      if (!Wren.validPlayerId(fid)) return { ok: false, error: 'Invalid keeper id.' };
      try {
        await sendFriend({ action: 'unlink', friendId: fid });
        markOnline();
        const list = saveFriends(await remoteFriends());
        Wren.emit('net:submitted', { kind: 'friend', action: 'unlink' });
        return { ok: true, friends: list };
      } catch (e) { markError(e); return { ok: false, error: lastError }; }
    },

    async globalStats() {
      if (this.mode() !== 'remote') return null;
      try { const out = await remoteGlobalStats(); markOnline(); return out; }
      catch (e) { markError(e); return null; }
    },
    async replays(query) {
      const q = normalizeReplayQuery(query);
      if (this.mode() !== 'remote') return { rows: [], source: 'remote', page: q.page, pageSize: q.pageSize, offset: q.offset, hasMore: false, total: null, offline: true, error: lastError };
      try { const out = await remoteReplayArchive(q); markOnline(); return out; }
      catch (e) { markError(e); return { rows: [], source: 'remote', page: q.page, pageSize: q.pageSize, offset: q.offset, hasMore: false, total: null, offline: true, error: lastError }; }
    },
    replayQuery: normalizeReplayQuery,

    // ---- two-player match contract (reserved) -----------------------------
    async createMatch(opts) {
      opts = opts || {};
      const id = String(opts.id || Wren.uid('match'));
      const mode = String(opts.mode || 'duel');
      if (!validMatchId(id)) return { ok: false, error: 'Invalid match id.' };
      if (!validMatchMode(mode)) return { ok: false, error: 'Invalid match mode.' };
      const res = await onlineCall('create_match', [id, Wren.playerId(), mode]);
      return res.ok ? Object.assign({ ok: true, id, mode }, res) : res;
    },
    async joinMatch(matchId) {
      const id = String(matchId == null ? '' : matchId).trim();
      if (!validMatchId(id)) return { ok: false, error: 'Invalid match id.' };
      return onlineCall('join_match', [id, Wren.playerId()]);
    },
    async submitMatchAction(opts) {
      opts = opts || {};
      const id = String(opts.matchId || opts.id || '').trim();
      if (!validMatchId(id)) return { ok: false, error: 'Invalid match id.' };
      const action = opts.action !== undefined ? opts.action : opts.state;
      let actionJson;
      if (typeof action === 'string') actionJson = action;
      else { try { actionJson = JSON.stringify(action == null ? {} : action); } catch (e) { return { ok: false, error: 'Match action is not serializable.' }; } }
      if (!actionJson || actionJson.length > MATCH_STATE_CAP) return { ok: false, error: 'Match action is empty or too large.' };
      const version = Math.max(0, Math.floor(Number(opts.version) || 0));
      return onlineCall('submit_match_action', [id, Wren.playerId(), actionJson, version]);
    },
    async finishMatch(opts) {
      opts = opts || {};
      const id = String(opts.matchId || opts.id || '').trim();
      if (!validMatchId(id)) return { ok: false, error: 'Invalid match id.' };
      const hostScore = Math.max(0, Math.min(10000000, Math.floor(Number(opts.hostScore) || 0)));
      const guestScore = Math.max(0, Math.min(10000000, Math.floor(Number(opts.guestScore) || 0)));
      const winner = opts.winnerPlayerId == null ? '' : String(opts.winnerPlayerId).trim();
      if (winner && !Wren.validPlayerId(winner)) return { ok: false, error: 'Invalid winner keeper id.' };
      return onlineCall('finish_match', [id, Wren.playerId(), hostScore, guestScore, winner]);
    },
    async leaveMatch(matchId) {
      const id = String(matchId == null ? '' : matchId).trim();
      if (!validMatchId(id)) return { ok: false, error: 'Invalid match id.' };
      return onlineCall('leave_match', [id, Wren.playerId()]);
    },
    async matchState(matchId) {
      const id = String(matchId == null ? '' : matchId).trim();
      if (!validMatchId(id) || this.mode() !== 'remote') return null;
      try { const out = await remoteMatch(id); markOnline(); return out; }
      catch (e) { markError(e); return null; }
    },
    async matches(query) {
      query = query || {};
      const page = Math.max(0, Math.floor(Number(query.page) || 0));
      const pageSize = Math.max(1, Math.min(20, Math.floor(Number(query.pageSize) || 10)));
      const status = ['open', 'playing', 'finished', 'abandoned'].indexOf(query.status) >= 0 ? query.status : '';
      const empty = { rows: [], page, pageSize, offset: page * pageSize, hasMore: false, total: 0, source: 'remote' };
      if (this.mode() !== 'remote') return Object.assign({}, empty, { offline: true, error: lastError });
      try {
        const where = status ? " WHERE status = '" + status + "'" : '';
        const sql = 'SELECT match_id, mode, host_player_id, guest_player_id, status, state_json, version,' +
          ' host_score, guest_score, winner_player_id, created_at, updated_at FROM match_room' + where +
          ' LIMIT ' + SQL_SCAN_LIMIT;
        const all = sqlRows(await runSql(sql)).map(matchRow).sort((a, b) =>
          (b.updatedAt - a.updatedAt) || (b.createdAt - a.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        const offset = page * pageSize;
        const rows = all.slice(offset, offset + pageSize);
        markOnline();
        return { rows, source: 'remote', page, pageSize, offset, hasMore: all.length > offset + pageSize, total: all.length };
      } catch (e) { markError(e); return Object.assign({}, empty, { offline: true, error: lastError }); }
    },

    async submitScore(entry) {
      if (!Wren.taEligible(entry)) return { ok: false, ineligible: true, error: 'Only eligible Time Attack records can be submitted.' };
      try { await sendScore(entry); markOnline(); Wren.emit('net:submitted', { kind: 'score' }); return { ok: true }; }
      catch (e) { markError(e); return { ok: false, offline: true, error: lastError }; }
    },
    async submitReplay(rec) {
      try { await sendReplay(rec); markOnline(); Wren.emit('net:submitted', { kind: 'replay' }); return { ok: true }; }
      catch (e) { markError(e); return { ok: false, offline: true, error: lastError }; }
    },
    async submitStats(stats) {
      try { await call('submit_stats', statsArgs(stats)); markOnline(); Wren.emit('net:submitted', { kind: 'stats' }); return { ok: true }; }
      catch (e) { markError(e); return { ok: false, offline: true, error: lastError }; }
    },
    async submitProfile(profile) {
      const p = profile || {};
      const description = String(p.description == null ? '' : p.description).slice(0, 160);
      const banner = String(p.banner == null ? '' : p.banner).slice(0, 24);
      const achievements = Array.isArray(p.achievements) ? p.achievements.map(String).slice(0, 128) : [];
      try {
        await call('set_profile', [
          Wren.playerId(), account.name || Wren.playerName(), description, banner,
          JSON.stringify(achievements)
        ]);
        markOnline();
        return { ok: true };
      } catch (e) { markError(e); return { ok: false, offline: true, error: lastError }; }
    },
    async taLeaderboard(query) {
      const q = normalizeTaQuery(query);
      if (this.mode() !== 'remote') return { rows: [], source: 'remote', page: q.page, pageSize: q.pageSize, offset: q.offset, hasMore: false, total: null, offline: true, error: lastError };
      try { const out = await remoteTaLeaderboard(q); markOnline(); return out; }
      catch (e) { markError(e); return { rows: [], source: 'remote', page: q.page, pageSize: q.pageSize, offset: q.offset, hasMore: false, total: null, offline: true, error: lastError }; }
    },
    taQuery: normalizeTaQuery,
    async leaderboard(query) {
      const q = query || {};
      if (this.mode() !== 'remote') return { rows: [], source: 'remote', offline: true, error: lastError };
      const where = [];
      if (q.scope === 'friends') {
        const ids = new Set((q.friends || []).map((f) => String(f && f.id != null ? f.id : f)).filter((x) => Wren.validPlayerId(x)));
        for (const f of this.friends()) ids.add(f.id);
        ids.add(Wren.playerId());
        const clause = idClause('player_id', Array.from(ids));
        if (!clause) return { rows: [], source: 'remote' };
        where.push(clause);
      }
      if (q.level == null) {
        try {
          if (q.since) where.push('updated_at >= ' + Math.round(q.since));
          const cols = 'player_id, player_name, levels_cleared, notes_found, shards_found, best_score, ta_levels, full_game_ms, replays, achievements, play_sec, deaths, runs, stomps, ranking_score, updated_at';
          const sql = 'SELECT ' + cols + ' FROM player_stats' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' LIMIT ' + SQL_SCAN_LIMIT;
          const rows = sqlRows(await runSql(sql));
          if (rows.length) {
            markOnline();
            const mapped = rows.map((r) => {
              const stats = {
                levelsCleared: col(r, 'levels_cleared', 2), notesFound: col(r, 'notes_found', 3),
                shardsFound: col(r, 'shards_found', 4), bestScore: col(r, 'best_score', 5),
                taLevels: col(r, 'ta_levels', 6), fullGameBest: Number(col(r, 'full_game_ms', 7) || 0) / 1000 || null,
                fullGameMs: col(r, 'full_game_ms', 7), replays: col(r, 'replays', 8),
                achievements: col(r, 'achievements', 9), playSec: col(r, 'play_sec', 10),
                deaths: col(r, 'deaths', 11), runs: col(r, 'runs', 12), stomps: col(r, 'stomps', 13)
              };
              return {
                playerId: col(r, 'player_id', 0), name: col(r, 'player_name', 1), mode: 'combined', level: -1,
                score: col(r, 'ranking_score', 14), time: Number(col(r, 'full_game_ms', 7) || 0) / 1000 || null,
                ts: col(r, 'updated_at', 15), stats, source: 'remote'
              };
            });
            mapped.sort((a, b) => (b.score - a.score) || (b.ts - a.ts) || (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0));
            return { rows: await attachProfiles(mapped.slice(0, 100)), source: 'remote' };
          }
        } catch (e) { lastError = friendly(e); }
      }
      try {
        const timeWhere = where.filter((w) => w.indexOf('updated_at') !== 0);
        if (q.since) timeWhere.push('client_ts >= ' + Math.round(q.since));
        const sql = 'SELECT player_id, player_name, mode, level, time_ms, score, deaths, client_ts FROM ta_score' +
          (timeWhere.length ? ' WHERE ' + timeWhere.join(' AND ') : '') + ' LIMIT ' + SQL_SCAN_LIMIT;
        const rows = sqlRows(await runSql(sql));
        markOnline();
        const mapped = rows.map((r) => ({
          playerId: col(r, 'player_id', 0), name: col(r, 'player_name', 1), mode: col(r, 'mode', 2),
          level: col(r, 'level', 3), time: (col(r, 'time_ms', 4) || 0) / 1000,
          score: col(r, 'score', 5), deaths: col(r, 'deaths', 6), ts: col(r, 'client_ts', 7), source: 'remote'
        }));
        mapped.sort((a, b) => (b.score - a.score) || (b.ts - a.ts) || (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0));
        return { rows: await attachProfiles(mapped.slice(0, 100)), source: 'remote' };
      } catch (e) { markError(e); return { rows: [], source: 'remote', offline: true, error: lastError }; }
    },
    async localLeaderboard() { return []; },
    async replay(id) {
      if (this.mode() !== 'remote') return null;
      const rid = String(id == null ? '' : id).trim();
      if (!validMatchId(rid)) return null;
      try {
        const sql = 'SELECT replay_id, player_name, level, mode, time_ms, frames, picks, shard_mask, note_mask, heart_mask, score' +
          " FROM replay WHERE replay_id = '" + rid + "' LIMIT 1";
        const row = firstRow(await runSql(sql));
        if (!row) return null;
        return {
          v: 1, id: String(col(row, 'replay_id', 0) || rid), author: { name: col(row, 'player_name', 1) },
          level: Number(col(row, 'level', 2)) || 0, mode: col(row, 'mode', 3) || 'story',
          time: (Number(col(row, 'time_ms', 4)) || 0) / 1000,
          frames: parseJsonArray(col(row, 'frames', 5)), picks: parseJsonArray(col(row, 'picks', 6)),
          shardMask: parseJsonArray(col(row, 'shard_mask', 7)), noteMask: parseJsonArray(col(row, 'note_mask', 8)),
          heartMask: parseJsonArray(col(row, 'heart_mask', 9)), score: Number(col(row, 'score', 10)) || 0
        };
      } catch (e) { markError(e); return null; }
    },
    async health() {
      if (!cfg.spacetimeUri) return { mode: 'offline', ok: false };
      try { await http('/schema', { method: 'GET' }); markOnline(); return { ok: true, mode: 'remote' }; }
      catch (e) { markError(e); return { ok: false, mode: 'offline', error: lastError }; }
    }
  };

  window.addEventListener('online', () => {
    setTimeout(() => { ensureSession().then(() => { if (!Store.isHydrated()) return hydrateState(); return flushState(); }).catch(() => {}); }, 500);
  });
  window.addEventListener('offline', () => { remoteOnline = false; setAccount(account.state === 'online' ? 'offline' : account.state); });
})();
