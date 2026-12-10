/* Global statistics.
 *
 * Aggregate numbers are derived from the canonical save (levels, bell notes,
 * best score) plus monotonic per-level maxima for shards and stomps, so opening
 * the screen or clearing a level twice never double-counts anything. Only
 * playtime, deaths and lifetime run counts are true counters. */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;

  const KEY = 'stats';
  const defaults = () => ({
    v: 1, playSec: 0, deaths: 0, runs: 0, stomps: 0,
    shardBest: {}, shardTotal: {}, noteBest: {}, noteTotal: {},
    firstSeen: Date.now(), lastPlayed: 0, sessions: 0
  });
  const data = () => Object.assign(defaults(), Store.sget(KEY, null) || {});
  let saveTimer = 0, dirty = false, lastTick = 0;

  function save() { Store.sset(KEY, data()); dirty = false; }
  function queueSave() {
    dirty = true;
    if (!saveTimer) saveTimer = setTimeout(() => { saveTimer = 0; if (dirty) save(); }, 2500);
  }

  function track(name, n) {
    const d = data();
    if (name === 'playSec') d.playSec = Math.max(0, d.playSec + (Number(n) || 0));
    else d[name] = Math.max(0, (d[name] || 0) + (Number(n) || 0));
    d.lastPlayed = Date.now();
    Store.sset(KEY, d);
  }

  function recordLevel(detail) {
    if (!detail) return;
    const d = data();
    const i = detail.level | 0;
    d.runs = (d.runs || 0) + 1;
    d.lastPlayed = Date.now();
    if (detail.shards != null) {
      d.shardBest[i] = Math.max(d.shardBest[i] || 0, detail.shards | 0);
      d.shardTotal[i] = Math.max(d.shardTotal[i] || 0, (detail.shardsTotal || detail.shards) | 0);
    }
    if (detail.notes != null) {
      d.noteBest[i] = Math.max(d.noteBest[i] || 0, detail.notes | 0);
      d.noteTotal[i] = Math.max(d.noteTotal[i] || 0, (detail.notesTotal || 3) | 0);
    }
    if (detail.stomps != null) d.stompsBest = Object.assign(d.stompsBest || {}, { [i]: Math.max((d.stompsBest || {})[i] || 0, detail.stomps | 0) });
    Store.sset(KEY, d);
    Wren.emit('stats:changed', collect());
  }

  // Sum of per-level maxima (progress-safe).
  function sumMax(obj) { let s = 0; for (const k of Object.keys(obj || {})) s += Number(obj[k]) || 0; return s; }

  function collect() {
    const d = data();
    const g = Wren.game();
    let p = null;
    try { p = g ? g.progress() : null; } catch (e) { p = null; }
    const cleared = (p && p.cleared) || [];
    const notes = (p && p.notes) || [];
    const levelsCleared = cleared.filter(Boolean).length;
    const notesFound = notes.reduce((a, m) => a + popc(m), 0);
    const notesTotal = (p ? p.levels : 15) * 3;
    let worlds = 0;
    const worldNames = ['Mossbell Meadow', 'Saltglass Dunes', 'Frostvane Peaks', 'Cloudloft Ruins'];
    for (let w = 0; w < 3; w++) if (cleared.slice(w * 5, w * 5 + 5).some(Boolean)) worlds++;
    if (g && g.levelInfo && g.levelInfo(15) && cleared[15]) worlds = Math.max(worlds, 4);
    const ach = window.WrenAchievements ? window.WrenAchievements.count() : 0;
    const achTotal = window.WrenAchievements ? window.WrenAchievements.total() : 0;
    const replays = window.WrenReplay ? window.WrenReplay.count() : 0;
    const ta = window.WrenTimeAttack ? window.WrenTimeAttack.bests() : {};
    const taRuns = window.WrenTimeAttack ? window.WrenTimeAttack.entries().length : 0;
    const stats = {
      levelsCleared, levelsTotal: p ? p.levels : 15,
      bells: levelsCleared, notesFound, notesTotal,
      shardsFound: sumMax(d.shardBest), shardsTotal: Math.max(sumMax(d.shardTotal), sumMax(d.shardBest)),
      bestScore: (p && p.best) || 0, worlds, worldNames,
      playSec: Math.round(d.playSec || 0), deaths: d.deaths || 0, runs: d.runs || 0,
      stomps: sumMax(d.stompsBest || {}), replays, achievements: ach, achievementsTotal: achTotal,
      taLevels: Object.keys(ta).filter((k) => k !== 'full').length,
      taFullBest: ta.full ? ta.full.time : null, taRuns,
      fullGameBest: ta.full ? ta.full.time : null,
      online: window.WrenNet ? window.WrenNet.status() : { mode: 'local' },
      slot: p ? p.slot : 0, firstSeen: d.firstSeen, lastPlayed: d.lastPlayed,
      completion: p ? Math.round((levelsCleared / Math.max(1, p.levels)) * 100) : 0
    };
    stats.rankScore = window.WrenRankings ? window.WrenRankings.scoreFor(stats, p) : 0;
    return stats;
  }

  function popc(m) { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; }

  // ---- playtime sampling ---------------------------------------------------
  function loop(now) {
    requestAnimationFrame(loop);
    if (!lastTick) { lastTick = now; return; }
    const dt = Math.min(0.25, (now - lastTick) / 1000);
    lastTick = now;
    let s = null;
    try { s = Wren.game() && Wren.game().sample(); } catch (e) { s = null; }
    if (s && (s.state === 'play' || s.state === 'ring' || s.state === 'road' || s.state === 'dying')) {
      const d = data();
      d.playSec = (d.playSec || 0) + dt;
      d.lastPlayed = Date.now();
      dirty = true;
      if ((d.playSec | 0) % 10 === 0) queueSave();
    }
  }

  // ---- screen --------------------------------------------------------------
  const ov = Wren.makeOverlay('wrStatsOv', 'Global Statistics');
  let body = null;

  function tile(label, value, sub) {
    const t = Wren.el('div', 'wrTile');
    t.innerHTML = '<span>' + Wren.esc(label) + '</span><b>' + Wren.esc(String(value)) + '</b>' + (sub ? '<small>' + Wren.esc(sub) + '</small>' : '');
    return t;
  }

  function render() {
    if (!body) return;
    const s = collect();
    body.innerHTML = '';
    const head = Wren.el('div', 'wrStatsHero');
    head.innerHTML = '<div><div class="wrEyebrow">LANTERN-KEEPER RECORD</div><h3>' + s.completion + '% of the road walked</h3>' +
      '<p class="wrHelp">Profile ' + (s.slot + 1) + ' · ' + s.levelsCleared + '/' + s.levelsTotal + ' bells · ' + s.notesFound + '/' + s.notesTotal + ' silver notes</p></div>' +
      '<div class="wrScoreBig"><b>' + s.rankScore + '</b><small>ranking score</small></div>';
    const bar = Wren.el('div', 'wrProgress'); bar.innerHTML = '<i style="width:' + s.completion + '%"></i>';
    head.appendChild(bar);
    body.appendChild(head);

    const grid = Wren.el('div', 'wrTiles');
    grid.append(
      tile('Bells rung', s.bells + '/' + s.levelsTotal),
      tile('Silver notes', s.notesFound + '/' + s.notesTotal),
      tile('Chime shards', s.shardsFound + (s.shardsTotal ? '/' + s.shardsTotal : '')),
      tile('Best score', s.bestScore),
      tile('Worlds visited', s.worlds + '/4'),
      tile('Time played', fmtDuration(s.playSec)),
      tile('Deaths', s.deaths),
      tile('Enemies stomped', s.stomps),
      tile('Replays saved', s.replays),
      tile('Achievements', s.achievements + '/' + s.achievementsTotal),
      tile('Time Attack records', s.taLevels + '/15'),
      tile('Full-game best', s.fullGameBest ? Wren.fmtTime(s.fullGameBest) : '—')
    );
    body.appendChild(grid);

    const foot = Wren.el('div', 'wrRow wrBetween wrFoot');
    const net = Wren.el('span', 'wrMeta');
    net.textContent = s.online.mode === 'remote' ? 'Online · connected to SpacetimeDB' : s.online.mode === 'offline' ? 'Offline · queued for later' : 'Offline-first · stored on this device';
    const reset = Wren.el('button', 'wrBtn wrDanger', 'Reset statistics');
    reset.type = 'button';
    reset.addEventListener('click', () => {
      if (reset.dataset.armed !== '1') { reset.dataset.armed = '1'; reset.textContent = 'Tap again to reset'; return; }
      Store.sset(KEY, defaults());
      render();
      Wren.toast('Statistics reset for this profile.', 2);
    });
    foot.append(net, reset);
    body.appendChild(foot);
  }

  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? h + 'h ' + m + 'm' : m ? m + 'm ' + s + 's' : s + 's';
  }

  function open() { render(); ov.open(); }

  ov.onClose(() => ov.close());
  body = ov.body;
  Wren.on('storyclear', recordLevel);
  Wren.on('death', () => track('deaths', 1));
  Wren.on('stats:changed', () => { if (ov.root.classList.contains('show')) render(); });

  window.WrenStats = {
    collect, track, open, recordLevel,
    reset() { Store.sset(KEY, defaults()); render(); },
    fmtDuration
  };

  requestAnimationFrame(loop);
})();
