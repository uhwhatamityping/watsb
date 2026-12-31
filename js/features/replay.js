/* Replay recording, playback and the Replay Theater.
 *
 * Recording is sample-based (20 Hz) and mode-agnostic: Adventure, Echo Trials,
 * per-level Time Attack, full-game Time Attack, Endless and custom levels all
 * record. Replays are stored per save profile and can be watched in the engine
 * (playback drives the real level and camera), shared as a link, or submitted
 * to the configured backend. The recorder never blocks the game loop. */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;
  const MAX_REPLAYS = 12;
  const MAX_FRAMES = 6000; // five minutes at 20 Hz

  const MODE_LABEL = {
    story: 'Adventure', trial: 'Echo Trial', ta: 'Time Attack',
    tafull: 'Full-game Time Attack', endless: 'Endless', custom: 'Custom level', replay: 'Replay'
  };
  const modeLabel = (m) => MODE_LABEL[m] || m || 'Adventure';

  const RECORD_MODES = { auto: 'Every run', best: 'Best runs', manual: 'Manual' };

  let rec = null, raf = 0, lastSample = 0, autoWatch = false;
  let armed = false, manualRun = false;

  const key = () => Store.skey('replays');
  const all = () => Store.get(key(), []).filter((r) => r && r.v === 1 && Array.isArray(r.frames));

  // ---- recording preferences and personal bests ---------------------------
  const prefsKey = () => Store.skey('replay:prefs');
  const bestsKey = () => Store.skey('replay:bests');
  const prefs = () => Object.assign({ mode: 'auto' }, Store.get(prefsKey(), {}));
  const savePrefs = (p) => {
    const next = Object.assign(prefs(), p);
    Store.set(prefsKey(), next);
    return next;
  };
  const bestKey = (r) => r.mode + ':' + (r.level | 0);
  const bestOf = (r) => Store.get(bestsKey(), {})[bestKey(r)] || null;
  const beatsBest = (r) => Wren.replayBetter(r.mode, r, bestOf(r));
  function rememberBest(r) {
    const bests = Store.get(bestsKey(), {});
    bests[bestKey(r)] = { score: r.score || 0, time: r.time || 0, ts: r.ts };
    Store.set(bestsKey(), bests);
  }

  function startRecording(detail) {
    stopTick();
    if (!detail || detail.mode === 'replay') { rec = null; return; }
    rec = {
      v: 1, id: Wren.uid('rep'), ts: Date.now(), mode: detail.mode || 'story', level: detail.level | 0,
      author: { id: Wren.playerId(), name: Wren.playerName() },
      frames: [], picks: [], score: 0, time: 0, shards: 0, notes: 0, deaths: 0, stomps: 0, public: false
    };
    lastSample = 0; lastMasks = null;
    raf = requestAnimationFrame(tick);
  }

  function stopTick() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  // collections are tiny: [seconds, kind, index] with kind 0 shard, 1 heart, 2 note.
  // The first sample is the baseline, so a manual recording that starts mid-level
  // keeps the pickups that were already gone out of the timeline.
  let lastMasks = null;
  function recordPicks(s) {
    if (!rec) return;
    const masks = [s.shardMask, s.heartMask, s.noteMask].map((m) => (Array.isArray(m) ? m : null));
    if (!lastMasks) { lastMasks = masks; return; }
    if (!Array.isArray(rec.picks)) rec.picks = [];
    for (let kind = 0; kind < 3; kind++) {
      const m = masks[kind], p = lastMasks[kind];
      if (!m || !p) { lastMasks[kind] = m; continue; }
      const n = Math.min(m.length, p.length);
      for (let i = 0; i < n; i++) {
        if (m[i] && !p[i] && rec.picks.length < 600) rec.picks.push([s.time, kind, i]);
      }
      lastMasks[kind] = m.slice();
    }
  }

  function tick(now) {
    raf = 0;
    if (!rec) return;
    const g = Wren.game();
    if (g) {
      let s = null;
      try { s = g.sample(); } catch (e) { s = null; }
      if (s && (s.state === 'play' || s.state === 'ring' || s.state === 'road')) {
        if (!lastSample || now - lastSample >= 49) {
          lastSample = now;
          const f = [
            Math.round(s.time * 100) / 100, s.x, s.y, s.face, s.frame, s.vis,
            s.enemies.map((e) => [e[0], e[1], e[2]])
          ];
          if (s.lost) f.push(s.lost);
          const prev = rec.frames[rec.frames.length - 1];
          if (!prev || prev[0] !== f[0] || prev[1] !== f[1] || prev[2] !== f[2] || (prev[6] && JSON.stringify(prev[6]) !== JSON.stringify(f[6]))) rec.frames.push(f);
          rec.score = Math.max(rec.score, s.score || 0);
          rec.time = s.time;
          rec.shards = s.shards;
          rec.notes = s.notes;
          rec.shardMask = s.shardMask;
          rec.noteMask = s.noteMask;
          rec.heartMask = s.heartMask;
          recordPicks(s);
        }
      }
      if (rec.frames.length > MAX_FRAMES) finishRecording(null);
    }
    if (rec) raf = requestAnimationFrame(tick);
  }

  function finishRecording(detail) {
    if (!rec || rec.frames.length < 2) { rec = null; stopTick(); return; }
    const g = Wren.game();
    if (detail) {
      if (Number.isFinite(detail.time)) rec.time = detail.time;
      if (Number.isFinite(detail.score)) rec.score = Math.max(rec.score, detail.score);
      if (Number.isFinite(detail.shards)) rec.shards = detail.shards;
      if (Number.isFinite(detail.notes)) rec.notes = detail.notes;
      if (Number.isFinite(detail.deaths)) rec.deaths = detail.deaths;
      if (Number.isFinite(detail.stomps)) rec.stomps = detail.stomps;
    }
    rec.name = g ? g.levelName(rec.level) : '';
    rec.code = g ? g.levelCode(rec.level) : '';
    // Best-run mode keeps only runs that improve the saved best for that
    // mode and level; every other mode still updates the best baseline.
    const personalBest = beatsBest(rec);
    if (prefs().mode === 'best' && !personalBest) {
      rec = null; stopTick();
      Wren.toast('Not a new best — replay discarded.', 2);
      renderRecording();
      return null;
    }
    if (personalBest) rememberBest(rec);
    // Avoid duplicates when a retry re-records the same level.
    const list = all().filter((r) => !(r.level === rec.level && r.mode === rec.mode && r.ts > rec.ts - 5000));
    list.unshift(rec);
    Store.set(key(), list.slice(0, MAX_REPLAYS));
    const saved = rec;
    rec = null; stopTick();
    renderRecording();
    Wren.emit('replay:recorded', { id: saved.id, mode: saved.mode, level: saved.level });
    if (autoWatch) { autoWatch = false; play(saved); }
    return saved;
  }

  // ---- sharing (URL hash + backend) ---------------------------------------
  function encode(obj) { return Wren.encodeReplay(obj); }
  function decode(code) { return Wren.decodeReplay(code); }
  function shareBlob(r) {
    // 10 Hz and no enemy detail keeps share links small enough for chat apps.
    const frames = r.frames.filter((f, i) => i % 2 === 0).map((f) => [f[0], f[1], f[2], f[3], f[4], f[5]]);
    return {
      v: 1, id: r.id, ts: r.ts, mode: r.mode, level: r.level, time: r.time, score: r.score,
      shards: r.shards, notes: r.notes, shardMask: r.shardMask, noteMask: r.noteMask, picks: r.picks || [],
      author: r.author, name: r.name, code: r.code, frames
    };
  }
  function shareLink(r) {
    const base = location.origin && location.origin !== 'null' ? location.origin + location.pathname : location.href.split('#')[0];
    return base + '#replay=' + encode(shareBlob(r));
  }
  function importFromHash() {
    const m = /(?:^|#|&)replay=([A-Za-z0-9_-]+)/.exec(location.hash || '');
    if (!m) return;
    const r = decode(m[1]);
    if (!r || !Array.isArray(r.frames) || !r.frames.length) return;
    r.v = 1;
    r.id = r.id || Wren.uid('shared');
    r.author = r.author || { name: 'A friend' };
    const list = all();
    if (!list.some((x) => x.id === r.id)) { list.unshift(r); Store.set(key(), list.slice(0, MAX_REPLAYS)); }
    Wren.emit('replay:imported', { id: r.id });
    setTimeout(() => { if (window.WrenUI) window.WrenUI.open('replay'); }, 650);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* file:// */ }
  }

  // ---- theater UI ---------------------------------------------------------
  const ov = Wren.makeOverlay('wrReplayOv', 'Replay Theater');
  let listEl = null, noteEl = null, recBox = null, sharedBtn = null;
  let sharedMode = false, sharedRows = [], sharedPage = 0, sharedHasMore = false, sharedBusy = false, sharedSource = 'local', sharedError = '';

  async function loadShared(page) {
    if (!window.WrenNet) return;
    sharedPage = Math.max(0, page | 0);
    sharedBusy = true; sharedError = '';
    render();
    let res = null;
    try { res = await window.WrenNet.replays({ page: sharedPage, pageSize: 8 }); }
    catch (e) { sharedError = 'Could not load the shared replay archive.'; }
    sharedRows = (res && res.rows) || [];
    sharedHasMore = !!(res && res.hasMore);
    sharedSource = (res && res.source) || 'local';
    sharedError = (res && res.error) || sharedError;
    sharedBusy = false;
    render();
  }

  async function resolveShared(r) {
    let full = null;
    if (window.WrenNet && window.WrenNet.mode() === 'remote' && r.source === 'remote') {
      try { full = await window.WrenNet.replay(r.id); } catch (e) { full = null; }
    }
    if (!full) full = all().find((x) => x.id === r.id) || null;
    if (!full) return null;
    full = Object.assign({}, full, {
      id: full.id || r.id,
      author: full.author || { id: r.playerId, name: r.name },
      level: full.level != null ? full.level : r.level,
      mode: full.mode || r.mode,
      time: full.time != null ? full.time : r.time,
      score: full.score != null ? full.score : r.score,
      ts: full.ts || r.ts
    });
    const g = Wren.game();
    if (!full.code && g && g.levelCode) full.code = g.levelCode(full.level);
    if (!full.name && g && g.levelName) full.name = g.levelName(full.level);
    return full;
  }

  async function watchShared(r) {
    sharedBusy = true; render();
    const full = await resolveShared(r);
    sharedBusy = false;
    if (!full || !Array.isArray(full.frames) || !full.frames.length) {
      Wren.toast('That shared replay could not be loaded.', 2.5);
      render();
      return;
    }
    play(full);
  }

  async function importShared(r) {
    if (all().some((x) => x.id === r.id)) { Wren.toast('That replay is already in your list.', 2); return; }
    const full = await resolveShared(r);
    if (!full || !Array.isArray(full.frames) || !full.frames.length) { Wren.toast('That shared replay could not be loaded.', 2.5); return; }
    const list = all();
    list.unshift(full);
    Store.set(key(), list.slice(0, MAX_REPLAYS));
    Wren.toast('Replay saved to this profile.', 2);
    render();
  }

  function sharedCard(r) {
    const row = Wren.el('div', 'wrCard');
    const info = Wren.el('div', 'wrCardMain');
    const title = Wren.el('div', 'wrCardTitle');
    title.textContent = modeLabel(r.mode) + ' · level ' + ((r.level | 0) + 1) + ' · ' + (r.name || 'Lantern-keeper');
    const meta = Wren.el('div', 'wrMeta');
    meta.textContent = Wren.fmtTime(r.time) + ' · score ' + (r.score || 0) + ' · ' + Wren.fmtAgo(r.ts) + (r.source === 'remote' ? ' · SpacetimeDB' : ' · this device');
    info.append(title, meta);
    const actions = Wren.el('div', 'wrRow');
    const watch = Wren.el('button', 'wrBtn wrPrimary', '▶ Watch');
    watch.type = 'button';
    watch.disabled = sharedBusy;
    watch.addEventListener('click', () => { watchShared(r); });
    const save = Wren.el('button', 'wrBtn', 'Save');
    save.type = 'button';
    save.disabled = sharedBusy;
    save.addEventListener('click', () => { importShared(r); });
    actions.append(watch, save);
    row.append(info, actions);
    return row;
  }

  function card(r) {
    const row = Wren.el('div', 'wrCard');
    const info = Wren.el('div', 'wrCardMain');
    const title = Wren.el('div', 'wrCardTitle');
    title.textContent = modeLabel(r.mode) + ' · ' + (r.code ? r.code + ' ' : '') + (r.name || ('Level ' + (r.level + 1)));
    const meta = Wren.el('div', 'wrMeta');
    meta.textContent = Wren.fmtTime(r.time) + ' · score ' + (r.score || 0) + ' · ' + (r.shards || 0) + '/' + (r.shardMask ? r.shardMask.length : '?') + ' shards · ' + (r.deaths ? r.deaths + ' deaths · ' : '') + Wren.fmtAgo(r.ts);
    info.append(title, meta);
    const actions = Wren.el('div', 'wrRow');
    const watch = Wren.el('button', 'wrBtn wrPrimary', '▶ Watch');
    watch.type = 'button';
    watch.addEventListener('click', () => play(r));
    const share = Wren.el('button', 'wrBtn', 'Share');
    share.type = 'button';
    share.addEventListener('click', () => share(r));
    const del = Wren.el('button', 'wrBtn wrDanger', 'Delete');
    del.type = 'button';
    del.addEventListener('click', () => {
      if (del.dataset.armed !== '1') { del.dataset.armed = '1'; del.textContent = 'Tap again'; return; }
      Store.set(key(), all().filter((x) => x.id !== r.id));
      Wren.toast('Replay deleted.', 1.6);
      render();
    });
    actions.append(watch, share, del);
    row.append(info, actions);
    return row;
  }

  // ---- recording controls -------------------------------------------------
  function renderRecording() {
    if (!recBox) return;
    recBox.innerHTML = '';
    const p = prefs();
    const head = Wren.el('div', 'wrRow wrRecHead');
    head.appendChild(Wren.el('span', 'wrEyebrow', 'RECORDING'));
    const seg = Wren.el('div', 'wrSeg');
    for (const k of Object.keys(RECORD_MODES)) {
      const b = Wren.el('button', 'wrBtn' + (p.mode === k ? ' wrPrimary' : ''), RECORD_MODES[k]);
      b.type = 'button';
      b.setAttribute('aria-pressed', p.mode === k ? 'true' : 'false');
      b.addEventListener('click', () => {
        savePrefs({ mode: k });
        if (k !== 'manual') { armed = false; manualRun = false; }
        renderRecording();
      });
      seg.appendChild(b);
    }
    head.appendChild(seg);
    recBox.appendChild(head);

    if (p.mode === 'manual') {
      const row = Wren.el('div', 'wrRow wrRecRow');
      const active = !!rec;
      const b = Wren.el('button', 'wrBtn ' + (active || armed ? 'wrDanger' : 'wrPrimary'),
        active ? '■ Stop & save' : armed ? 'Cancel armed recording' : '● Arm next run');
      b.type = 'button';
      b.addEventListener('click', () => { if (active || armed) stopManual(); else startManual(); });
      row.appendChild(b);
      row.appendChild(Wren.el('span', 'wrMeta', active
        ? 'Recording now · ' + rec.frames.length + ' frames'
        : armed ? 'Armed — the next run starts recording.' : 'Nothing records until you arm it.'));
      recBox.appendChild(row);
      return;
    }

    const bests = Object.keys(Store.get(bestsKey(), {})).length;
    recBox.appendChild(Wren.el('p', 'wrHelp', p.mode === 'best'
      ? 'Only runs that beat your saved best for that mode and level are kept (' + bests + ' bests tracked).'
      : 'Every finished run records automatically; the newest 12 are kept.'));
  }

  function currentSample() {
    const g = Wren.game();
    try { return g && g.sample ? g.sample() : null; }
    catch (e) { return null; }
  }

  function startManual() {
    if (rec) return false;
    const s = currentSample();
    const live = s && (s.state === 'play' || s.state === 'ring' || s.state === 'road');
    if (!live) {
      armed = !armed;
      renderRecording();
      Wren.toast(armed ? 'Recording armed for your next run.' : 'Manual recording cancelled.', 2);
      return armed;
    }
    armed = false;
    manualRun = true;
    startRecording({ mode: s.mode, level: s.level });
    renderRecording();
    Wren.toast('Recording started.', 1.6);
    return true;
  }

  function stopManual() {
    if (!rec) {
      armed = false; manualRun = false;
      renderRecording();
      return false;
    }
    const hadFrames = rec.frames.length >= 2;
    finishRecording(null);
    armed = false; manualRun = false;
    renderRecording();
    Wren.toast(hadFrames ? 'Recording saved.' : 'Recording was too short to keep.', 2);
    return true;
  }

  function render() {
    if (!listEl) return;
    renderRecording();
    if (sharedBtn) sharedBtn.textContent = sharedMode ? 'Back to my replays' : 'Shared archive';
    listEl.innerHTML = '';
    if (sharedMode) {
      const configured = !!(window.WrenNet && window.WrenNet.configured);
      if (noteEl) noteEl.textContent = sharedBusy
        ? 'Loading shared replays…'
        : sharedRows.length
          ? 'Shared replays · page ' + (sharedPage + 1) + ' · ' + (sharedSource === 'remote' ? 'SpacetimeDB' : configured ? 'connection unavailable' : 'this device (local)')
          : 'Shared archive · ' + (configured ? 'SpacetimeDB' : 'this device (local)');
      if (sharedBusy) {
        listEl.appendChild(Wren.el('div', 'wrEmpty', 'Loading the shared archive…'));
        return;
      }
      if (!sharedRows.length) {
        const empty = Wren.el('div', 'wrEmpty');
        empty.innerHTML = '<b>No shared replays yet.</b><br>'
          + (configured ? 'Share a run from your own list and it will appear here.' : 'Check the connection to Maincloud and refresh; replays still in the local cache remain available.')
          + (sharedError ? '<br>' + Wren.esc(sharedError) : '');
        listEl.appendChild(empty);
      } else {
        for (const r of sharedRows) listEl.appendChild(sharedCard(r));
      }
      const nav = Wren.el('div', 'wrRow wrToolbar');
      const prev = Wren.el('button', 'wrBtn', '← Newer');
      prev.type = 'button'; prev.disabled = sharedPage <= 0 || sharedBusy;
      prev.addEventListener('click', () => { loadShared(sharedPage - 1); });
      const next = Wren.el('button', 'wrBtn', 'Older →');
      next.type = 'button'; next.disabled = !sharedHasMore || sharedBusy;
      next.addEventListener('click', () => { loadShared(sharedPage + 1); });
      const refresh = Wren.el('button', 'wrBtn', 'Refresh');
      refresh.type = 'button'; refresh.disabled = sharedBusy;
      refresh.addEventListener('click', () => { loadShared(sharedPage); });
      nav.append(prev, next, refresh);
      listEl.appendChild(nav);
      return;
    }
    const list = all();
    if (noteEl) noteEl.textContent = list.length ? list.length + ' saved on this device · newest first' : 'No replays yet.';
    if (!list.length) {
      const empty = Wren.el('div', 'wrEmpty');
      empty.innerHTML = '<b>Nothing recorded yet.</b><br>Finish any level in Adventure, Echo Trials or Time Attack and the run appears here automatically.';
      listEl.appendChild(empty);
      return;
    }
    for (const r of list) listEl.appendChild(card(r));
  }

  function play(r) {
    const g = Wren.game();
    if (!g || !r) return;
    ov.close();
    if (!g.playReplay(r)) { Wren.toast('That replay could not be played.', 2); return; }
    Wren.emit('replay:watched', { id: r.id });
    if (window.WrenStats) window.WrenStats.track('replaysWatched', 1);
    showBar(r);
  }

  async function share(r) {
    const link = shareLink(r);
    let copied = false;
    try { await Wren.copy(link); copied = true; } catch (e) { copied = false; }
    r.public = true;
    Store.set(key(), all().map((x) => (x.id === r.id ? r : x)));
    let msg = copied ? 'Share link copied.' : 'Share link ready in the address bar.';
    Wren.emit('replay:shared', { id: r.id });
    if (window.WrenStats) window.WrenStats.track('replaysShared', 1);
    try {
      if (window.WrenNet) {
        const res = await window.WrenNet.submitReplay(r);
        if (res && res.ok) msg += ' Submitted online.';
        else if (res && res.error) msg += ' ' + res.error;
      }
    } catch (e) { /* offline */ }
    Wren.toast(msg, 3);
    render();
  }

  // ---- floating playback bar ---------------------------------------------
  let bar = null, barTimer = 0;
  function showBar(r) {
    if (!bar) {
      bar = Wren.el('div', 'wrReplayBar');
      bar.id = 'wrReplayBar';
      bar.innerHTML = '<span class="wrBarLabel">▶ REPLAY</span><div class="wrBarTrack"><i></i></div><button type="button" class="wrBtn wrDanger">Exit replay</button>';
      bar.querySelector('button').addEventListener('click', () => exitReplay());
      document.body.appendChild(bar);
    }
    bar.classList.add('show');
    bar.querySelector('.wrBarLabel').textContent = '▶ ' + modeLabel(r.mode) + ' · ' + (r.code || 'Level');
    const fill = bar.querySelector('i');
    const loop = () => {
      const g = Wren.game();
      const c = g && g.replayClock ? g.replayClock() : null;
      if (!c) { exitReplay(); return; }
      fill.style.width = (c.total ? Math.min(100, (c.t / c.total) * 100) : 0) + '%';
      if (!c.done) barTimer = requestAnimationFrame(loop);
    };
    if (barTimer) cancelAnimationFrame(barTimer);
    barTimer = requestAnimationFrame(loop);
  }
  function exitReplay() {
    if (barTimer) { cancelAnimationFrame(barTimer); barTimer = 0; }
    if (bar) bar.classList.remove('show');
    const g = Wren.game();
    if (g && g.sample && g.sample() && g.sample().state === 'replay') g.exitToTitle();
    if (window.WrenUI) window.WrenUI.refreshTitle();
  }

  function open() {
    render();
    ov.open();
  }

  function install() {
    ov.onClose(() => ov.close());
    const body = ov.body;
    body.innerHTML = '';
    const intro = Wren.el('p', 'wrHelp');
    intro.textContent = 'Watch a run back on the real level, or share a lightweight link that plays anywhere. Choose what gets recorded below.';
    recBox = Wren.el('div', 'wrRec');
    const toolbar = Wren.el('div', 'wrRow wrToolbar');
    const importBtn = Wren.el('button', 'wrBtn', 'Paste a share code');
    importBtn.type = 'button';
    importBtn.addEventListener('click', () => {
      const code = window.prompt('Paste a replay share code:');
      if (!code) return;
      const r = decode(code.trim().replace(/^.*#replay=/, ''));
      if (!r || !Array.isArray(r.frames) || !r.frames.length) { Wren.toast('That is not a valid replay code.', 2); return; }
      r.v = 1; r.id = r.id || Wren.uid('shared');
      const list = all(); list.unshift(r); Store.set(key(), list.slice(0, MAX_REPLAYS));
      render(); Wren.toast('Replay imported.', 1.8);
    });
    sharedBtn = Wren.el('button', 'wrBtn', 'Shared archive');
    sharedBtn.type = 'button';
    sharedBtn.addEventListener('click', () => {
      sharedMode = !sharedMode;
      if (sharedMode) loadShared(0);
      else { sharedRows = []; sharedPage = 0; sharedHasMore = false; sharedBusy = false; render(); }
    });
    const netBtn = Wren.el('button', 'wrBtn', 'Connection');
    netBtn.type = 'button';
    netBtn.addEventListener('click', () => { if (window.WrenUI) window.WrenUI.open('status'); });
    toolbar.append(importBtn, sharedBtn, netBtn);
    noteEl = Wren.el('p', 'wrHelp wrNote');
    listEl = Wren.el('div', 'wrList');
    body.append(intro, recBox, toolbar, noteEl, listEl);
  }

  // ---- wiring -------------------------------------------------------------
  function clearRun(detail) {
    finishRecording(detail);
    if (manualRun) { manualRun = false; armed = false; }
    renderRecording();
  }
  Wren.on('levelstart', (d) => {
    const mode = prefs().mode;
    // Manual mode waits for an explicit arm; an armed run keeps recording
    // across the level changes of a full-game Time Attack.
    if (mode === 'manual' && !armed && !manualRun) return;
    if (mode === 'manual') { armed = false; manualRun = true; }
    startRecording(d);
    renderRecording();
  });
  Wren.on('storyclear', clearRun);
  Wren.on('trialclear', clearRun);
  Wren.on('taclear', clearRun);
  Wren.on('taclevel', (d) => finishRecording(d)); // full-game: next level continues
  Wren.on('endlessclear', clearRun);
  Wren.on('customclear', clearRun);
  Wren.on('death', () => { if (rec) rec.deaths++; });
  Wren.on('replayend', () => { if (bar) bar.querySelector('.wrBarLabel').textContent = '✓ REPLAY FINISHED'; });

  const WrenReplay = window.WrenReplay = {
    open, all, play, share, shareLink, encode, decode, importFromHash,
    startManual, stopManual,
    remove(id) { Store.set(key(), all().filter((r) => r.id !== id)); },
    count: () => all().length,
    recording: () => !!rec,
    recordMode: () => prefs().mode,
    setMode(m) {
      if (!RECORD_MODES[m]) return prefs().mode;
      savePrefs({ mode: m });
      armed = false; manualRun = false;
      renderRecording();
      return m;
    },
    armed: () => armed,
    bestOf
  };

  function boot() {
    install();
    if (!Wren.ready()) { setTimeout(boot, 120); return; }
    importFromHash();
  }
  boot();
})();
