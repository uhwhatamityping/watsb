/* Online Player Rankings, built on one combined score.
 *
 * Combined score (documented in docs/RANKING.md):
 *   cleared levels × 250  +  silver notes × 40  +  chime shards × 3
 *   + min(best score, 200000) ÷ 20
 *   + per-level Time Attack records × 150  + full-game record × 500
 *   + min(replays kept, 12) × 30  + achievements × 75
 *
 * Rows come from the shared SpacetimeDB board, with friend filtering from the
 * shared `friend` table in the server-backed store plus keepers met in online
 * rooms. Every row opens a profile. When the connection fails the screen reports
 * the error; there is no local leaderboard fallback. */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;

  function breakdown(stats, progress) { return Wren.breakdown(stats, progress); }
  function scoreFor(stats, progress) { return Wren.scoreFor(stats, progress); }

  function friends() {
    const map = new Map();
    try {
      if (window.WrenNet) for (const f of window.WrenNet.friends() || []) {
        if (f && Wren.validPlayerId(f.id)) map.set(String(f.id), { id: String(f.id), name: f.name || 'Lantern-keeper', shared: true });
      }
    } catch (e) { /* server-backed friend list unavailable */ }
    try {
      const g = Wren.game();
      for (const f of (g && g.friends ? g.friends() : [])) {
        if (f && f.name && !map.has(String(f.id))) map.set(String(f.id), f);
      }
    } catch (e) { /* not in an online room */ }
    return Array.from(map.values());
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
    const acc = window.WrenNet ? window.WrenNet.account() : null;
    return {
      playerId: Wren.playerId(), name: (acc && acc.name) || Wren.playerName(), score: b.total, self: true,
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
        if (scope === 'friends') {
          try { await window.WrenNet.refreshFriends(); } catch (e) { /* keep the last server list */ }
        }
        const res = await window.WrenNet.leaderboard({ scope, period, since, friends: friends() });
        list = res.rows || [];
        source = res.offline || res.error ? 'offline' : res.source;
      }
    } catch (e) { list = []; }
    rows = decorate(list);
    loading = false;
    note = source === 'remote' ? 'Shared board · SpacetimeDB'
      : 'SpacetimeDB is unreachable — reconnect and refresh to load the shared board.';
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
    row.addEventListener('click', () => openProfile(r, 'rankings'));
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
      '<div class="wrNetPill ' + (online.mode === 'remote' ? 'ok' : 'warn') + '">' +
      (online.mode === 'remote' ? '● Online' : '● Offline · reconnect') + '</div>';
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
      fl.textContent = f.length
        ? 'Your shared friends: ' + f.map((x) => x.name).join(', ')
        : 'No friends yet. Link a keeper by id below; keepers you meet in an online room also appear here.';
      body.appendChild(fl);
      const addRow = Wren.el('div', 'wrRow');
      const input = Wren.el('input', 'wrInput');
      input.type = 'text'; input.maxLength = 64; input.placeholder = 'Keeper id (6–64 letters, digits, - or _)';
      input.setAttribute('aria-label', 'Friend keeper id');
      const add = Wren.el('button', 'wrBtn wrPrimary', 'Add friend');
      add.type = 'button';
      const canShare = !!(window.WrenNet && window.WrenNet.configured);
      input.disabled = !canShare;
      add.disabled = !canShare;
      add.addEventListener('click', async () => {
        if (!window.WrenNet) return;
        add.disabled = true;
        const res = await window.WrenNet.linkFriend(input.value.trim());
        add.disabled = false;
        if (res.ok) { input.value = ''; Wren.toast('Friend linked on SpacetimeDB.', 2.5); load(); }
        else Wren.toast(res.error || 'Could not add that friend. Reconnect and try again.', 3);
      });
      addRow.append(input, add);
      body.appendChild(addRow);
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
    const submit = Wren.el('button', 'wrBtn wrPrimary', 'Publish my record');
    submit.type = 'button';
    submit.addEventListener('click', async () => {
      submit.disabled = true;
      const entry = Object.assign({}, sr, { score: sr.score, time: sr.time || 0, mode: 'combined', level: -1 });
      const res = window.WrenNet ? await window.WrenNet.submitStats(entry.stats || sr.stats) : { ok: false };
      submit.disabled = false;
      if (res && res.ok) { Wren.toast('Record published to the shared board.', 2.5); if (window.WrenAchievements) WrenAchievements.flag('onlineSubmitted'); }
      else Wren.toast(res && res.error ? res.error : 'Could not publish this record. Reconnect and try again.', 3);
      load();
    });
    const refresh = Wren.el('button', 'wrBtn', 'Refresh');
    refresh.type = 'button';
    refresh.addEventListener('click', load);
    foot.append(submit, refresh);
    body.appendChild(foot);
  }

  // ---- player profile ------------------------------------------------------
  function openProfile(r, from) {
    if (from) profileReturn = from;
    const name = r.name || 'Lantern-keeper';
    profOv.setTitle(name);
    profOv.body.innerHTML = '';
    const s = r.stats || (r.self && window.WrenStats ? window.WrenStats.collect() : null);
    const b = r.breakdown || (s ? breakdown(s, r.self && Wren.game() ? Wren.game().progress() : null) : null);
    const P = window.WrenProfiles;
    const pf = P ? P.profileFor(r) : { description: '', customDescription: '', banner: 'mossbell', achievementsList: [], knownAchievements: false };
    const bn = P ? P.banner(pf.banner) : null;
    const head = Wren.el('div', 'wrProfileHead wrProfileBanner');
    if (bn) head.style.background = bn.style;
    head.innerHTML = '<div class="wrAvatar">' + Wren.esc((name || '?').slice(0, 1).toUpperCase()) + '</div>' +
      '<div><h3>' + Wren.esc(name) + (r.self ? ' <em>you</em>' : '') + '</h3>' +
      '<p class="wrMeta">' + (r.source === 'remote' ? 'Shared board' : 'This device') + (r.ts ? ' · ' + Wren.fmtAgo(r.ts) : '') + (bn ? ' · ' + Wren.esc(bn.name) + ' banner' : '') + '</p></div>' +
      '<div class="wrProfileScore"><b>' + Math.round(r.score || 0).toLocaleString() + '</b><small>combined score</small></div>';
    profOv.body.appendChild(head);

    if (pf.description) profOv.body.appendChild(Wren.el('p', 'wrProfileDesc', pf.description));

    if (r.self && P) {
      const editRow = Wren.el('div', 'wrRow');
      const editBtn = Wren.el('button', 'wrBtn', 'Edit profile');
      editBtn.type = 'button';
      editRow.appendChild(editBtn);
      profOv.body.appendChild(editRow);
      editBtn.addEventListener('click', () => {
        editRow.hidden = true;
        const box = Wren.el('div', 'wrCard wrProfileEdit');
        const label = Wren.el('p', 'wrMeta', 'Description · up to ' + P.maxDescription + ' characters');
        const input = Wren.el('textarea', 'wrInput wrProfileInput');
        input.maxLength = P.maxDescription;
        input.rows = 2;
        input.value = pf.customDescription || '';
        input.placeholder = P.describe(r);
        input.setAttribute('aria-label', 'Profile description');
        let picked = pf.banner;
        const swLabel = Wren.el('p', 'wrMeta', 'Banner');
        const sw = Wren.el('div', 'wrBannerPick');
        for (const item of P.banners()) {
          const swatch = Wren.el('button', 'wrBannerSwatch' + (item.id === picked ? ' on' : ''));
          swatch.type = 'button';
          swatch.title = item.name;
          swatch.setAttribute('aria-label', item.name + ' banner');
          swatch.setAttribute('aria-pressed', item.id === picked ? 'true' : 'false');
          swatch.style.background = item.style;
          swatch.addEventListener('click', () => {
            picked = item.id;
            for (const el of sw.children) {
              const on = el === swatch;
              el.classList.toggle('on', on);
              el.setAttribute('aria-pressed', on ? 'true' : 'false');
            }
          });
          sw.appendChild(swatch);
        }
        const actions = Wren.el('div', 'wrRow');
        const saveBtn = Wren.el('button', 'wrBtn wrPrimary', 'Save profile');
        saveBtn.type = 'button';
        const cancelBtn = Wren.el('button', 'wrBtn', 'Cancel');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', () => openProfile(r));
        saveBtn.addEventListener('click', () => {
          saveBtn.disabled = true;
          P.save({ description: input.value, banner: picked });
          P.sync().then((res) => {
            Wren.toast(res && res.ok ? 'Profile saved and published.' : (res && res.error ? res.error : 'Profile saved on this device; reconnect to publish.'), 2.8);
            openProfile(r);
          }).catch(() => { saveBtn.disabled = false; openProfile(r); });
        });
        actions.append(saveBtn, cancelBtn);
        box.append(label, input, swLabel, sw, actions);
        profOv.body.appendChild(box);
        input.focus();
      });
    }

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
      const bells = s.bells != null ? s.bells : s.levelsCleared;
      const achTotal = s.achievementsTotal || null;
      for (const [label, value] of [
        ['Bells', m(bells || 0, 15)], ['Silver notes', m(s.notesFound || 0, s.notesTotal || 45)],
        ['Best score', s.bestScore || 0], ['Time Attack', m(s.taLevels || 0, 15)],
        ['Achievements', achTotal ? m(s.achievements || 0, achTotal) : (s.achievements || 0)], ['Replays', s.replays || 0],
        ['Deaths', s.deaths || 0]
      ]) {
        const t = Wren.el('div', 'wrTile');
        t.innerHTML = '<span>' + label + '</span><b>' + value + '</b>';
        grid.appendChild(t);
      }
      profOv.body.appendChild(grid);
      const reps = r.self && window.WrenReplay ? window.WrenReplay.all().slice(0, 3) : [];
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

    const achList = P ? P.achievementsFor(r) : [];
    if (achList.length) {
      const got = achList.filter((a) => a.unlocked).length;
      const shown = pf.knownAchievements ? got : (s && s.achievements != null ? s.achievements : got);
      profOv.body.appendChild(Wren.el('h3', 'wrSub', 'Achievements · ' + shown + '/' + achList.length));
      if (!pf.knownAchievements && s && s.achievements) {
        profOv.body.appendChild(Wren.el('p', 'wrHelp', 'Their shared achievement list will appear after that keeper next syncs their profile.'));
      }
      const achGrid = Wren.el('div', 'wrAchGrid');
      for (const a of achList) {
        const card = Wren.el('div', 'wrAch' + (a.unlocked ? ' done' : ''));
        card.innerHTML = '<div class="wrAchIcon">' + (a.unlocked ? '🏆' : '🔒') + '</div><div><b>' + Wren.esc(a.name) + '</b><p>' + Wren.esc(a.desc) + '</p><small>' + (a.unlocked ? 'Unlocked' : 'Locked') + '</small></div>';
        achGrid.appendChild(card);
      }
      profOv.body.appendChild(achGrid);
    }

    const row = Wren.el('div', 'wrRow wrFoot');
    const fromRankings = profileReturn === 'rankings';
    const back = Wren.el('button', 'wrBtn wrPrimary', fromRankings ? 'Back to rankings' : 'Back');
    back.type = 'button';
    back.addEventListener('click', () => { profOv.close(); if (fromRankings) ov.open(); });
    row.appendChild(back);
    profOv.body.appendChild(row);
    profOv.open();
    if (r.self && P && typeof P.sync === 'function') P.sync().catch(() => {});
  }

  function openOwnProfile() {
    return openProfile(selfRow(), 'title');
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
    open, openOwnProfile, scoreFor, breakdown, friends, openProfile, refresh: load,
    rows: () => rows.slice(),
    setFilter: (s, p) => { if (s) scope = s; if (p) period = p; return load(); }
  };
})();
