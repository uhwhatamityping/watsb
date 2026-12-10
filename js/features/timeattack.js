/* Time Attack: per-level and full-game timers, with a shared leaderboard.
 *
 * Per-level: race one story level for the fastest time.
 * Full game: the fifteen campaign levels back to back; the clock is the sum of
 * every level, retries included, and deaths add no artificial penalty.
 * Runs are stored per profile and submitted to WrenNet (local or backend). */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;
  const MAX_ENTRIES = 200;

  const entriesKey = () => Store.skey('ta:entries');
  const bestsKey = () => Store.skey('ta:bests');
  let run = null, guard = false, bar = null, barRaf = 0, tab = 'level';

  const entries = () => Store.get(entriesKey(), []).filter((e) => e && Number.isFinite(e.time));
  const bests = () => Store.get(bestsKey(), {});
  const label = (i) => { const g = Wren.game(); return g ? g.levelCode(i) + ' ' + g.levelName(i) : 'Level ' + (i + 1); };

  function goldFor(i) {
    const g = Wren.game(); const info = g.levelInfo(i); const par = info.par || 100;
    return [par * 0.55, par * 0.75, par * 0.95];
  }
  function medal(i, t) {
    const m = goldFor(i);
    return t <= m[0] ? '🥇' : t <= m[1] ? '🥈' : t <= m[2] ? '🥉' : '◦';
  }
  function points(level, time) {
    const g = Wren.game(); const par = g.levelInfo(level).par || 100;
    return Math.max(50, Math.round(500 + Math.max(0, par * 3 - time) * 10));
  }

  function saveRun(res) {
    const list = entries();
    list.unshift(res);
    Store.set(entriesKey(), list.slice(0, MAX_ENTRIES));
    const b = bests();
    const k = res.mode === 'tafull' ? 'full' : String(res.level);
    if (!b[k] || res.time < b[k].time) {
      b[k] = { time: res.time, ts: res.ts, deaths: res.deaths, player: res.name };
      Store.set(bestsKey(), b);
      return true;
    }
    return false;
  }

  function start(level, mode) {
    const g = Wren.game();
    if (!g) return;
    stopRun(true);
    run = {
      mode: mode || 'ta', level: level | 0, startedAt: Date.now(), total: 0, deaths: 0,
      splits: [], score: 0, active: true
    };
    g.setLives(999);
    g.startMode(run.level, run.mode, { skipIntro: true, lives: 999 });
    showBar();
    render();
  }

  function startFull() { start(0, 'tafull'); }

  function stopRun(silent) {
    if (run && run.active && !silent) { /* quitting */ }
    run = null;
    guard = false;
    hideBar();
  }

  function onLevelClear() {
    if (!run || guard) return;
    guard = true;
    const g = Wren.game();
    let s = null;
    try { s = g.sample(); } catch (e) { s = null; }
    const time = s ? s.time : 0;
    const level = s ? s.level : run.level;
    const score = s ? s.score : 0;
    run.score += points(level, time);
    const detail = {
      level, time, score, deaths: run.deaths,
      shards: s ? s.shards : 0, notes: s ? s.notes : 0, total: run.total + time
    };
    Wren.emit('taclevel', detail);

    if (run.mode === 'tafull') {
      run.total += time;
      run.splits.push({ level, time });
      Wren.toast('Level ' + (level + 1) + ': ' + Wren.fmtTime(time) + ' · total ' + Wren.fmtTime(run.total), 1.8);
      if (level < g.levelCount() - 1) {
        run.level = level + 1;
        guard = false;
        g.startMode(run.level, 'tafull', { skipIntro: true, lives: 999 });
        return;
      }
      finishRun(run.total, run.score);
      return;
    }
    finishRun(time, points(level, time));
  }

  function finishRun(time, score) {
    const g = Wren.game();
    const res = {
      id: Wren.uid('ta'), playerId: Wren.playerId(), name: Wren.playerName(),
      mode: run.mode, level: run.mode === 'tafull' ? -1 : run.level,
      time: Math.round(time * 100) / 100, score: Math.round(score || 0),
      deaths: run.deaths, ts: Date.now(), splits: run.splits.slice(0, 15)
    };
    const pb = saveRun(res);
    Wren.emit('taclear', {
      level: res.level, mode: res.mode, time: res.time, score: res.score,
      deaths: res.deaths, total: res.time, pb
    });
    if (g) g.setState('taend');
    hideBar();
    if (window.WrenNet) window.WrenNet.submitScore(res).catch(() => {});
    if (window.WrenStats) window.WrenStats.track('taFinished', 1);
    run = { mode: res.mode, level: res.level, result: res, pb, done: true, active: false };
    guard = false;
    tab = res.mode === 'tafull' ? 'full' : 'level';
    render();
    open();
    Wren.emit('tafinished', { result: res });
  }

  // ---- timer bar ----------------------------------------------------------
  function showBar() {
    if (!bar) {
      bar = Wren.el('div', 'wrTaBar');
      bar.id = 'wrTaBar';
      bar.innerHTML = '<span class="wrTaLabel">⏱</span><span class="wrTaTime">0.00</span><button type="button" class="wrTaQuit" aria-label="Quit time attack">✕</button>';
      bar.querySelector('button').addEventListener('click', () => { stopRun(); const g = Wren.game(); if (g) g.exitToTitle(); open(); });
      document.body.appendChild(bar);
    }
    bar.classList.add('show');
    bar.querySelector('.wrTaLabel').textContent = run && run.mode === 'tafull' ? '⏱ FULL GAME' : '⏱ TIME ATTACK';
    const loop = () => {
      if (!run || run.done) return;
      const g = Wren.game();
      let s = null;
      try { s = g && g.sample(); } catch (e) { s = null; }
      if (s && run.active) {
        const shown = run.mode === 'tafull' ? run.total + (s.state === 'play' ? s.time : 0) : s.time;
        const el = bar && bar.querySelector('.wrTaTime');
        if (el) el.textContent = Wren.fmtTime(shown);
      }
      barRaf = requestAnimationFrame(loop);
    };
    if (barRaf) cancelAnimationFrame(barRaf);
    barRaf = requestAnimationFrame(loop);
  }
  function hideBar() {
    if (barRaf) { cancelAnimationFrame(barRaf); barRaf = 0; }
    if (bar) bar.classList.remove('show');
  }

  // ---- UI -----------------------------------------------------------------
  const ov = Wren.makeOverlay('wrTaOv', 'Time Attack');
  let bodyEl = null;

  function levelRows() {
    const wrap = Wren.el('div', 'wrGrid');
    const g = Wren.game();
    const b = bests();
    const n = g ? g.levelCount() : 15;
    for (let i = 0; i < n; i++) {
      const info = g.levelInfo(i);
      const locked = !info.unlocked && i > 0;
      const card = Wren.el('button', 'wrLevel' + (locked ? ' wrLocked' : ''));
      card.type = 'button';
      card.disabled = locked;
      const best = b[String(i)];
      card.innerHTML = '<b>' + Wren.esc(info.code) + '</b><span>' + Wren.esc(info.name) + '</span>' +
        '<small>' + (locked ? '🔒 Play the story to unlock' : best ? medal(i, best.time) + ' ' + Wren.fmtTime(best.time) : 'No time yet') + '</small>';
      if (!locked) card.addEventListener('click', () => { start(i, 'ta'); });
      wrap.appendChild(card);
    }
    return wrap;
  }

  function fullCard() {
    const b = bests().full;
    const box = Wren.el('div', 'wrFull');
    box.innerHTML = '<div><b>Full-game run</b><p>All fifteen campaign levels back to back. The clock includes every retry; there are no extra penalties.</p></div>' +
      '<div class="wrFullSide"><span>' + (b ? 'Best ' + Wren.fmtTime(b.time) : 'Not attempted') + '</span><button type="button" class="wrBtn wrPrimary">Start full game</button></div>';
    box.querySelector('button').addEventListener('click', startFull);
    return box;
  }

  function recent() {
    const list = entries().slice(0, 8);
    const box = Wren.el('div', 'wrRecent');
    if (!list.length) { box.innerHTML = '<p class="wrHelp">Your finished runs will be listed here.</p>'; return box; }
    for (const e of list) {
      const row = Wren.el('div', 'wrRecentRow');
      row.innerHTML = '<span>' + (e.mode === 'tafull' ? 'Full game' : Wren.esc(label(e.level))) + '</span><b>' + Wren.fmtTime(e.time) + '</b><small>' + Wren.fmtAgo(e.ts) + '</small>';
      box.appendChild(row);
    }
    return box;
  }

  function render() {
    if (!bodyEl) return;
    bodyEl.innerHTML = '';
    if (run && run.done) {
      const res = run.result;
      const banner = Wren.el('div', 'wrResult' + (run.pb ? ' wrPB' : ''));
      banner.innerHTML = '<div class="wrResultTitle">' + (run.pb ? '★ New personal best!' : 'Run complete') + '</div>' +
        '<div class="wrResultTime">' + Wren.fmtTime(res.time) + '</div>' +
        '<div class="wrMeta">' + (res.mode === 'tafull' ? 'Full game · 15 levels' : label(res.level) + ' ' + medal(res.level, res.time)) + ' · ' + res.deaths + ' deaths · score ' + res.score + '</div>';
      const row = Wren.el('div', 'wrRow wrCenter');
      const again = Wren.el('button', 'wrBtn wrPrimary', 'Race again');
      again.type = 'button';
      again.addEventListener('click', () => start(res.mode === 'tafull' ? 0 : res.level, res.mode));
      const board = Wren.el('button', 'wrBtn', 'Leaderboard');
      board.type = 'button';
      board.addEventListener('click', () => { ov.close(); if (window.WrenUI) window.WrenUI.open('rankings'); });
      const close = Wren.el('button', 'wrBtn', 'Back to title');
      close.type = 'button';
      close.addEventListener('click', () => { ov.close(); const g = Wren.game(); if (g) g.exitToTitle(); });
      row.append(again, board, close);
      banner.appendChild(row);
      bodyEl.appendChild(banner);
    }

    const tabs = Wren.el('div', 'wrTabs');
    for (const [k, name] of [['level', 'Per level'], ['full', 'Full game'], ['best', 'Records']]) {
      const b = Wren.el('button', 'wrTab' + (tab === k ? ' on' : ''), name);
      b.type = 'button';
      b.setAttribute('aria-pressed', tab === k);
      b.addEventListener('click', () => { tab = k; render(); });
      tabs.appendChild(b);
    }
    bodyEl.appendChild(tabs);

    if (tab === 'level') {
      const help = Wren.el('p', 'wrHelp', 'Race any unlocked level. The clock starts when the level does and stops at the bell.');
      bodyEl.append(help, levelRows(), Wren.el('h3', 'wrSub', 'Recent runs'), recent());
    } else if (tab === 'full') {
      bodyEl.append(fullCard(), Wren.el('h3', 'wrSub', 'Recent runs'), recent());
    } else {
      const b = bests();
      const box = Wren.el('div', 'wrRecords');
      for (let i = 0; i < (Wren.game() ? Wren.game().levelCount() : 15); i++) {
        const rec = b[String(i)];
        const row = Wren.el('div', 'wrRecentRow');
        row.innerHTML = '<span>' + Wren.esc(label(i)) + '</span><b>' + (rec ? medal(i, rec.time) + ' ' + Wren.fmtTime(rec.time) : '—') + '</b><small>' + (rec ? Wren.fmtAgo(rec.ts) : '') + '</small>';
        box.appendChild(row);
      }
      const full = b.full;
      const row = Wren.el('div', 'wrRecentRow wrRecordFull');
      row.innerHTML = '<span>Full game</span><b>' + (full ? Wren.fmtTime(full.time) : '—') + '</b><small>' + (full ? Wren.fmtAgo(full.ts) : '') + '</small>';
      box.appendChild(row);
      bodyEl.append(Wren.el('h3', 'wrSub', 'Personal records'), box);
    }
  }

  function open() { render(); ov.open(); }

  // ---- wiring -------------------------------------------------------------
  ov.onClose(() => ov.close());
  bodyEl = ov.body;
  Wren.on('death', () => { if (run && run.active) run.deaths++; });
  Wren.on('levelstart', (d) => {
    if (!run || !run.active) return;
    if (d.mode !== 'ta' && d.mode !== 'tafull') return;
    if (d.mode === 'tafull' && d.level === 0 && run.total > 0) { run.total = 0; run.splits = []; run.deaths = 0; }
    guard = false;
  });
  Wren.on('tafinished', () => { if (window.WrenStats) window.WrenStats.track('taRuns', 1); });

  window.WrenTimeAttack = {
    open, start, startFull, onLevelClear,
    entries,
    bests,
    best: (level) => bests()[String(level)] || null,
    fullBest: () => bests().full || null,
    isRunning: () => !!(run && run.active),
    quit: () => { stopRun(); const g = Wren.game(); if (g) g.exitToTitle(); },
    reset: () => { Store.set(entriesKey(), []); Store.set(bestsKey(), {}); render(); }
  };
})();
