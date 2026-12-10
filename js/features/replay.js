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

  let rec = null, raf = 0, lastSample = 0, autoWatch = false;

  const key = () => Store.skey('replays');
  const all = () => Store.get(key(), []).filter((r) => r && r.v === 1 && Array.isArray(r.frames));

  function startRecording(detail) {
    stopTick();
    if (!detail || detail.mode === 'replay') { rec = null; return; }
    rec = {
      v: 1, id: Wren.uid('rep'), ts: Date.now(), mode: detail.mode || 'story', level: detail.level | 0,
      author: { id: Wren.playerId(), name: Wren.playerName() },
      frames: [], score: 0, time: 0, shards: 0, notes: 0, deaths: 0, stomps: 0, public: false
    };
    lastSample = 0;
    raf = requestAnimationFrame(tick);
  }

  function stopTick() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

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
    // Avoid duplicates when a retry re-records the same level.
    const list = all().filter((r) => !(r.level === rec.level && r.mode === rec.mode && r.ts > rec.ts - 5000));
    list.unshift(rec);
    Store.set(key(), list.slice(0, MAX_REPLAYS));
    const saved = rec;
    rec = null; stopTick();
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
      shards: r.shards, notes: r.notes, shardMask: r.shardMask, noteMask: r.noteMask,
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
  let listEl = null, noteEl = null;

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

  function render() {
    if (!listEl) return;
    listEl.innerHTML = '';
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
        if (res && res.ok && !res.local) msg += ' Submitted online.';
        else if (res && res.queued) msg += ' Queued for when you are online.';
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
    intro.textContent = 'Every finished run is recorded automatically. Watch it back on the real level, or share a lightweight link that plays anywhere.';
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
    const netBtn = Wren.el('button', 'wrBtn', 'Connection');
    netBtn.type = 'button';
    netBtn.addEventListener('click', () => { if (window.WrenUI) window.WrenUI.open('status'); });
    toolbar.append(importBtn, netBtn);
    noteEl = Wren.el('p', 'wrHelp wrNote');
    listEl = Wren.el('div', 'wrList');
    body.append(intro, toolbar, noteEl, listEl);
  }

  // ---- wiring -------------------------------------------------------------
  Wren.on('levelstart', (d) => startRecording(d));
  Wren.on('storyclear', (d) => finishRecording(d));
  Wren.on('trialclear', (d) => finishRecording(d));
  Wren.on('taclear', (d) => finishRecording(d));
  Wren.on('taclevel', (d) => finishRecording(d));
  Wren.on('death', () => { if (rec) rec.deaths++; });
  Wren.on('replayend', () => { if (bar) bar.querySelector('.wrBarLabel').textContent = '✓ REPLAY FINISHED'; });

  const WrenReplay = window.WrenReplay = {
    open, all, play, share, shareLink, encode, decode,
    remove(id) { Store.set(key(), all().filter((r) => r.id !== id)); },
    count: () => all().length,
    recording: () => !!rec,
    importFromHash
  };

  function boot() {
    install();
    if (!Wren.ready()) { setTimeout(boot, 120); return; }
    importFromHash();
  }
  boot();
})();
