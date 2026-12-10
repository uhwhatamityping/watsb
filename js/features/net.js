/* Online services adapter.
 *
 * The game is offline-first: with no SpacetimeDB URI it runs entirely on the
 * local store. When a URI is configured it talks to the SpacetimeDB HTTP API,
 * and every failure degrades to the same local store while the write is queued
 * for a later retry. No screen blocks on the network. */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;
  const cfg = window.WREN_CONFIG || { spacetimeUri: '', module: 'wren_silent_bells', token: '', requestTimeoutMs: 3500 };
  let remoteOnline = !!cfg.spacetimeUri;
  let lastError = '';
  let busy = false;

  function base() {
    return String(cfg.spacetimeUri || '').replace(/\/+$/, '') + '/v1/database/' + encodeURIComponent(cfg.module || 'wren_silent_bells');
  }
  function token() {
    if (cfg.token) return cfg.token;
    try { return localStorage.getItem('watsb18:token') || ''; } catch (e) { return ''; }
  }
  async function http(path, opts) {
    if (!cfg.spacetimeUri) throw new Error('offline: no SpacetimeDB endpoint configured');
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), cfg.requestTimeoutMs || 3500) : null;
    try {
      const headers = { 'Content-Type': 'application/json' };
      const tk = token();
      if (tk) headers.Authorization = 'Bearer ' + tk;
      const res = await fetch(base() + path, Object.assign({ headers, signal: ctl ? ctl.signal : undefined }, opts || {}));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = await res.text();
      return text ? JSON.parse(text) : null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  function markError(e) {
    lastError = (e && e.message) || String(e);
    remoteOnline = false;
    Wren.emit('netstatus', WrenNet.status());
  }
  function markOnline() {
    if (!remoteOnline) { remoteOnline = true; Wren.emit('netstatus', WrenNet.status()); }
  }

  async function call(reducer, args) {
    // SpacetimeDB's HTTP call endpoint takes the reducer arguments as a JSON array.
    return http('/call/' + encodeURIComponent(reducer), { method: 'POST', body: JSON.stringify(args || []) });
  }

  /** Run a SQL query, tolerating the three shapes deployed servers accept. */
  async function runSql(query) {
    if (!cfg.spacetimeUri) throw new Error('offline: no SpacetimeDB endpoint configured');
    const path = base();
    const headers = { 'Content-Type': 'text/plain' };
    const tk = token();
    if (tk) headers.Authorization = 'Bearer ' + tk;
    const urls = [
      { url: path + '/sql', opts: { method: 'POST', headers, body: query } },
      { url: path + '/sql?query=' + encodeURIComponent(query), opts: { method: 'GET', headers } },
      { url: path + '/sql', opts: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) } }
    ];
    let last = null;
    for (const u of urls) {
      try {
        const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctl ? setTimeout(() => ctl.abort(), cfg.requestTimeoutMs || 3500) : null;
        let res;
        try { res = await fetch(u.url, Object.assign({ signal: ctl ? ctl.signal : undefined }, u.opts)); }
        finally { if (timer) clearTimeout(timer); }
        if (!res.ok) { last = new Error('HTTP ' + res.status); continue; }
        const text = await res.text();
        return text ? JSON.parse(text) : null;
      } catch (e) { last = e; }
    }
    throw last || new Error('SQL request failed');
  }

  const WrenNet = window.WrenNet = {
    configured: !!cfg.spacetimeUri,
    mode() {
      if (!cfg.spacetimeUri) return 'local';
      return remoteOnline && Store.online() ? 'remote' : 'offline';
    },
    status() {
      return {
        mode: this.mode(),
        configured: !!cfg.spacetimeUri,
        online: Store.online(),
        queued: this.queue().length,
        error: lastError
      };
    },
    queue() { return Store.get('net:queue', []); },
    enqueue(kind, payload) {
      const q = this.queue();
      q.push({ id: Wren.uid('q'), kind, payload, at: Date.now() });
      Store.set('net:queue', q.slice(-100));
      Wren.emit('netstatus', this.status());
    },
    async flush() {
      if (busy || this.mode() !== 'remote') return { sent: 0 };
      const q = this.queue();
      if (!q.length) return { sent: 0 };
      busy = true;
      const left = [];
      let sent = 0;
      for (const item of q) {
        try {
          if (item.kind === 'score') await this._sendScore(item.payload);
          else if (item.kind === 'replay') await this._sendReplay(item.payload);
          else left.push(item);
          sent++;
        } catch (e) { left.push(item); markError(e); break; }
      }
      Store.set('net:queue', left);
      busy = false;
      if (sent) markOnline();
      Wren.emit('netstatus', this.status());
      return { sent, left: left.length };
    },
    async submitScore(entry) {
      if (this.mode() !== 'remote') { this.enqueue('score', entry); return { ok: true, local: true }; }
      try { await this._sendScore(entry); markOnline(); Wren.emit('net:submitted', { kind: 'score' }); return { ok: true }; }
      catch (e) { markError(e); this.enqueue('score', entry); return { ok: false, error: lastError, queued: true }; }
    },
    async _sendScore(entry) {
      return call('submit_score', [
        entry.playerId || Wren.playerId(),
        entry.name || Wren.playerName(),
        entry.mode || 'ta',
        entry.level == null ? -1 : entry.level,
        Math.max(1, Math.round((entry.time || 0) * 1000)),
        Math.max(0, Math.round(entry.score || 0)),
        Math.max(0, Math.round(entry.deaths || 0)),
        Math.max(0, Math.round(entry.ts || Date.now()))
      ]);
    },
    async submitReplay(rec) {
      if (this.mode() !== 'remote') return { ok: true, local: true };
      try { await this._sendReplay(rec); markOnline(); Wren.emit('net:submitted', { kind: 'replay' }); return { ok: true }; }
      catch (e) { markError(e); this.enqueue('replay', rec); return { ok: false, error: lastError, queued: true }; }
    },
    async _sendReplay(rec) {
      return call('submit_replay', [
        rec.id,
        Wren.playerId(),
        rec.author ? rec.author.name : Wren.playerName(),
        rec.level | 0,
        rec.mode || 'story',
        Math.round((rec.time || 0) * 1000),
        Math.round(rec.score || 0),
        JSON.stringify(rec.frames || []),
        rec.ts || Date.now()
      ]);
    },
    async leaderboard(query) {
      const q = query || {};
      const local = await this.localLeaderboard(q);
      if (this.mode() !== 'remote') return { rows: local, source: 'local' };
      try {
        const where = [];
        if (q.scope === 'friends') {
          const ids = (q.friends || []).map((f) => String(f.id)).filter((x) => /^[a-z0-9_-]{1,64}$/i.test(x));
          ids.push(Wren.playerId());
          where.push('player_id IN (' + ids.map((x) => "'" + x + "'").join(',') + ')');
        }
        if (q.since) where.push('client_ts >= ' + Math.round(q.since));
        const sql = 'SELECT player_id, player_name, mode, level, time_ms, score, deaths, client_ts FROM ta_score' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY score DESC LIMIT 100';
        const res = await runSql(sql);
        markOnline();
        const rows = (Array.isArray(res) ? res[0] : res && res.rows) || [];
        const mapped = rows.map((r) => ({
          playerId: r.player_id || r[0], name: r.player_name || r[1], mode: r.mode || r[2],
          level: r.level != null ? r.level : r[3], time: (r.time_ms != null ? r.time_ms : r[4]) / 1000,
          score: r.score != null ? r.score : r[5], deaths: r.deaths != null ? r.deaths : r[6],
          ts: r.client_ts != null ? r.client_ts : r[7], source: 'remote'
        }));
        // never show a worse duplicate of the local keeper
        return { rows: mapped.length ? mapped : local, source: mapped.length ? 'remote' : 'local' };
      } catch (e) {
        markError(e);
        return { rows: local, source: 'local' };
      }
    },
    async localLeaderboard(q) {
      q = q || {};
      let rows = [];
      try { if (window.WrenTimeAttack) rows = window.WrenTimeAttack.entries() || []; } catch (e) { /* not ready */ }
      if (q.scope === 'friends') {
        const ids = new Set((q.friends || []).map((f) => String(f.id)));
        ids.add(Wren.playerId());
        rows = rows.filter((r) => ids.has(String(r.playerId)));
      }
      if (q.since) rows = rows.filter((r) => (r.ts || 0) >= q.since);
      if (q.level != null) rows = rows.filter((r) => r.level === q.level || r.level === -1);
      return rows.sort((a, b) => (b.score || 0) - (a.score || 0) || (a.time || 0) - (b.time || 0)).slice(0, 100);
    },
    async replay(id) {
      if (this.mode() !== 'remote') return null;
      try {
        const sql = 'SELECT replay_id, player_name, level, mode, time_ms, frames FROM replay WHERE replay_id = ' + JSON.stringify(String(id)).replace(/"/g, "'");
        const res = await runSql(sql);
        const row = ((Array.isArray(res) ? res[0] : res && res.rows) || [])[0];
        if (!row) return null;
        return {
          v: 1, id: row.replay_id || row[0], author: { name: row.player_name || row[1] }, level: row.level || row[2],
          mode: row.mode || row[3], time: (row.time_ms || row[4]) / 1000, frames: JSON.parse(row.frames || row[5] || '[]')
        };
      } catch (e) { markError(e); return null; }
    },
    async health() {
      if (!cfg.spacetimeUri) return { mode: 'local', ok: true };
      try { await http('/schema', { method: 'GET' }); markOnline(); return { ok: true, mode: 'remote' }; }
      catch (e) { markError(e); return { ok: false, mode: 'offline', error: lastError }; }
    }
  };

  window.addEventListener('online', () => { setTimeout(() => WrenNet.flush().catch(() => {}), 800); });
})();
