/* Online Player Rankings, built on one combined score.
 *
 * Combined score (documented in docs/RANKING.md):
 *   cleared levels × 250  +  silver notes × 40  +  chime shards × 3
 *   + min(best score, 200000) ÷ 20
 *   + per-level Time Attack records × 150  + full-game record × 500
 *   + min(replays kept, 12) × 30  + achievements × 75
 *
 * The local board is always available. When SpacetimeDB is configured the same
 * rows come from the shared board, with friend filtering from the game's own
 * online-room friend list. Every row opens a profile. */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;

  function breakdown(stats, progress) { return Wren.breakdown(stats, progress); }
  function scoreFor(stats, progress) { return Wren.scoreFor(stats, progress); }

  function friends() {
    try { const g = Wren.game(); return (g && g.friends ? g.friends() : []).filter((f) => f && f.name); } catch (e) { return []; }
  }
  function periodSince(period) {
    if (period === 'week') return Date.now() - 7 * 86400000;
    if (period === 'today') { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
    return 0;
  }

  // ---- screen --------------------------------------------------------------
  const ov = Wren.makeOverlay('wrRankOv', 'Player Rankings');
  const profOv = Wren.makeOverlay('wrProfileOv', 'Player Profile');
  let body = null, scope = 'global', period = 'all', loading = false, rows = [], note = '';
  let profileReturn = 'rankings';

  function selfRow() {
    const s = window.WrenStats ? window.WrenStats.collect() : { rankScore: 0 };
    const b = breakdown(s, Wren.game() ? Wren.game().progress() : null);
    return {
      playerId: Wren.playerId(), name: Wren.playerName(), score: b.total, self: true,
      time: s.taFullBest != null ? s.taFullBest : null, mode: 'combined',
      ts: Date.now(), source: 'local', stats: s, breakdown: b
    };
  }

  function decorate(list) {
    const me = Wren.playerId();
    const seen = new Set();
    const out = [];
    for (const r of list) {
      const id = String(r.playerId || r.name || '');
      if (!id) continue;
      const key = id + ':' + (r.mode || '') + ':' + (r.level != null ? r.level : '');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(Object.assign({}, r, { self: id === me }));
    }
    // The keeper's live combined score is always at least their best submitted run.
    const own = out.find((r) => r.self);
    const sr = selfRow();
    if (!own) out.push(sr);
    else if ((own.score || 0) < sr.score) Object.assign(own, { score: sr.score, stats: sr.stats, breakdown: sr.breakdown, source: 'local', ts: Date.now() });
    return out.sort((a, b) => (b.score || 0) - (a.score || 0) || (a.time || 1e9) - (b.time || 1e9));
  }

  async function load() {
    if (!body) return;
    loading = true; note = ''; render();
    const since = periodSince(period);
    let list = [];
    let source = 'local';
    try {
      if (window.WrenNet) {
        const res = await window.WrenNet.leaderboard({ scope, period, since, friends: friends() });
        list = res.rows || [];
        source = res.source;
      }
    } catch (e) { list = []; }
    rows = decorate(list);
    loading = false;
    note = source === 'remote' ? 'Shared board · SpacetimeDB' : window.WrenNet && window.WrenNet.configured
      ? 'SpacetimeDB unreachable — showing this device’s board'
      : 'Offline board · this device and your online-room friends';
    render();
  }

  function rowEl(r, i) {
    const row = Wren.el('button', 'wrRankRow' + (r.self ? ' me' : ''));
    row.type = 'button';
    const pos = i + 1;
    const medal = pos === 1 ? '🥇' : pos === 2 ? '🥈' : pos === 3 ? '🥉' : String(pos);
    row.innerHTML = '<span class="wrRankPos">' + medal + '</span>' +
      '<span class="wrRankName">' + Wren.esc(r.name || 'Lantern-keeper') + (r.self ? ' <em>you</em>' : '') + '</span>' +
      '<span class="wrRankScore">' + (r.score != null ? Math.round(r.score).toLocaleString() : '—') + '</span>' +
      '<span class="wrRankTime">' + (r.mode === 'tafull' && r.time ? Wren.fmtTime(r.time) : r.time ? Wren.fmtTime(r.time) : '') + '</span>';
    row.addEventListener('click', () => openProfile(r));
    return row;
  }

  function render() {
    if (!body) return;
    body.innerHTML = '';
    const sr = selfRow();
    const hero = Wren.el('div', 'wrRankHero');
    const online = window.WrenNet ? window.WrenNet.status() : { mode: 'local' };
    hero.innerHTML = '<div><div class="wrEyebrow">COMBINED SCORE</div><h3>' + Math.round(sr.score).toLocaleString() + '</h3>' +
      '<p class="wrHelp">' + sr.breakdown.parts.filter((p) => p[1] > 0).slice(0, 4).map((p) => p[0] + ' +' + p[1]).join(' · ') + '</p></div>' +
      '<div class="wrNetPill ' + (online.mode === 'remote' ? 'ok' : online.mode === 'offline' ? 'warn' : '') + '">' +
      (online.mode === 'remote' ? '● Online' : online.mode === 'offline' ? '● Offline · queued' : '● Local') + '</div>';
    body.appendChild(hero);

    const filters = Wren.el('div', 'wrFilters');
    const scopes = Wren.el('div', 'wrSeg');
    for (const [k, name] of [['global', 'Global'], ['friends', 'Friends']]) {
      const b = Wren.el('button', 'wrSegBtn' + (scope === k ? ' on' : ''), name);
      b.type = 'button'; b.setAttribute('aria-pressed', scope === k);
      b.addEventListener('click', () => { scope = k; if (k === 'friends') { if (window.WrenAchievements) WrenAchievements.flag('friendsBoard'); } load(); });
      scopes.appendChild(b);
    }
    const periods = Wren.el('div', 'wrSeg');
    for (const [k, name] of [['all', 'All time'], ['week', '7 days'], ['today', 'Today']]) {
      const b = Wren.el('button', 'wrSegBtn' + (period === k ? ' on' : ''), name);
      b.type = 'button'; b.setAttribute('aria-pressed', period === k);
      b.addEventListener('click', () => { period = k; load(); });
      periods.appendChild(b);
    }
    filters.append(scopes, periods);
    body.appendChild(filters);

    if (scope === 'friends') {
      const f = friends();
      const fl = Wren.el('p', 'wrHelp');
      fl.textContent = f.length ? 'Friends from your online rooms: ' + f.map((x) => x.name).join(', ') : 'No friends yet. Open an online room from the pause menu and play with someone to add them here.';
      body.appendChild(fl);
    }

    if (loading) {
      body.appendChild(Wren.el('div', 'wrEmpty', 'Loading the board…'));
      return;
    }
    if (note) body.appendChild(Wren.el('p', 'wrMeta wrNote', note));

    const list = Wren.el('div', 'wrRankList');
    if (!rows.length) list.appendChild(Wren.el('div', 'wrEmpty', 'No times on this board yet. Finish a Time Attack run to set the first one.'));
    const head = Wren.el('div', 'wrRankHead');
    head.innerHTML = '<span class="wrRankPos">#</span><span class="wrRankName">Keeper</span><span class="wrRankScore">Score</span><span class="wrRankTime">Time</span>';
    list.appendChild(head);
    rows.forEach((r, i) => list.appendChild(rowEl(r, i)));
    body.appendChild(list);

    const foot = Wren.el('div', 'wrRow wrBetween wrFoot');
    const submit = Wren.el('button', 'wrBtn wrPrimary', 'Submit my score');
    submit.type = 'button';
    submit.addEventListener('click', async () => {
      submit.disabled = true;
      const entry = Object.assign({}, sr, { score: sr.score, time: sr.time || 0, mode: 'combined', level: -1 });
      const res = window.WrenNet ? await window.WrenNet.submitScore(entry) : { ok: false };
      submit.disabled = false;
      if (res && res.ok && !res.local) { Wren.toast('Score submitted to the shared board.', 2.5); if (window.WrenAchievements) WrenAchievements.flag('onlineSubmitted'); }
      else if (res && res.queued) Wren.toast('Saved and queued — it will submit when you are online.', 3);
      else if (res && res.local) Wren.toast('Saved locally. Add a SpacetimeDB endpoint to share it.', 3);
      load();
    });
    const refresh = Wren.el('button', 'wrBtn', 'Refresh');
    refresh.type = 'button';
    refresh.addEventListener('click', load);
    foot.append(submit, refresh);
    body.appendChild(foot);
  }

  // ---- player profile ------------------------------------------------------
  function openProfile(r) {
    const name = r.name || 'Lantern-keeper';
    profOv.setTitle(name);
    profOv.body.innerHTML = '';
    const s = r.self && window.WrenStats ? window.WrenStats.collect() : null;
    const b = r.breakdown || (s ? breakdown(s, Wren.game().progress()) : null);
    const head = Wren.el('div', 'wrProfileHead');
    head.innerHTML = '<div class="wrAvatar">' + Wren.esc((name || '?').slice(0, 1).toUpperCase()) + '</div>' +
      '<div><h3>' + Wren.esc(name) + (r.self ? ' <em>you</em>' : '') + '</h3>' +
      '<p class="wrMeta">' + (r.source === 'remote' ? 'Shared board' : 'This device') + (r.ts ? ' · ' + Wren.fmtAgo(r.ts) : '') + '</p></div>' +
      '<div class="wrProfileScore"><b>' + Math.round(r.score || 0).toLocaleString() + '</b><small>combined score</small></div>';
    profOv.body.appendChild(head);

    if (b) {
      const parts = Wren.el('div', 'wrBreakdown');
      for (const [label, val] of b.parts) {
        const row = Wren.el('div', 'wrBreakdownRow');
        row.innerHTML = '<span>' + Wren.esc(label) + '</span><b>+' + val + '</b>';
        parts.appendChild(row);
      }
      profOv.body.appendChild(parts);
    }

    if (s) {
      const grid = Wren.el('div', 'wrTiles wrTilesSmall');
      const m = (a, b2) => a + '/' + b2;
      for (const [label, value] of [
        ['Bells', m(s.bells, 15)], ['Silver notes', m(s.notesFound, s.notesTotal)],
        ['Best score', s.bestScore], ['Time Attack', m(s.taLevels, 15)],
        ['Achievements', m(s.achievements, s.achievementsTotal)], ['Replays', s.replays]
      ]) {
        const t = Wren.el('div', 'wrTile');
        t.innerHTML = '<span>' + label + '</span><b>' + value + '</b>';
        grid.appendChild(t);
      }
      profOv.body.appendChild(grid);
      const reps = window.WrenReplay ? window.WrenReplay.all().slice(0, 3) : [];
      if (reps.length) {
        profOv.body.appendChild(Wren.el('h3', 'wrSub', 'Recent replays'));
        for (const rep of reps) {
          const row = Wren.el('button', 'wrRecentRow wrClickable');
          row.type = 'button';
          row.innerHTML = '<span>' + Wren.esc(rep.code + ' ' + (rep.name || '')) + '</span><b>' + Wren.fmtTime(rep.time) + '</b><small>' + Wren.fmtAgo(rep.ts) + '</small>';
          row.addEventListener('click', () => { profOv.close(); if (window.WrenReplay) window.WrenReplay.play(rep); });
          profOv.body.appendChild(row);
        }
      }
    } else {
      profOv.body.appendChild(Wren.el('p', 'wrHelp', 'This keeper has not shared their full record with this device — only their leaderboard run is visible.'));
    }

    const row = Wren.el('div', 'wrRow wrFoot');
    const back = Wren.el('button', 'wrBtn wrPrimary', 'Back to rankings');
    back.type = 'button';
    back.addEventListener('click', () => { profOv.close(); ov.open(); });
    row.appendChild(back);
    profOv.body.appendChild(row);
    profOv.open();
  }

  async function open() {
    if (window.WrenAchievements) WrenAchievements.flag('boardViewed');
    const f = friends();
    const g = Wren.game();
    if (f.length && g && g.online && g.online().online && window.WrenAchievements) WrenAchievements.flag('onlineRoom');
    ov.open();
    await load();
  }

  ov.onClose(() => ov.close());
  profOv.onClose(() => profOv.close());
  body = ov.body;
  Wren.on('taclear', () => { if (ov.root.classList.contains('show')) load(); });

  window.WrenRankings = {
    open, scoreFor, breakdown, friends, openProfile, refresh: load,
    rows: () => rows.slice(),
    setFilter: (s, p) => { if (s) scope = s; if (p) period = p; return load(); }
  };
})();
