/* Achievements, grouped into eight categories: Exploration, Progression,
 * Challenges, Secrets, Combat, Collection, Special Events and Speedrunning.
 *
 * Unlocks are evaluated from the canonical save plus the feature stores, so a
 * profile restored from a save unlocks everything it has already earned.
 * Achievement ids are the stable unlock keys in `ach:unlocked`; moving an
 * achievement between categories never resets its progress. */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;

  const CATS = [
    ['exploration', 'Exploration', '🗺', 'Every world and the endless road.'],
    ['progression', 'Progression', '📖', 'Ring the bells and walk every lost traveller home.'],
    ['challenges', 'Challenges', '⚔', 'Clean clears, hard mode, big scores and ranking milestones.'],
    ['secrets', 'Secrets', '🔍', 'Hidden silver notes, the Cloudloft and unseen replays.'],
    ['combat', 'Combat', '🛡', 'Stand your ground against the Hollows’ creatures.'],
    ['collection', 'Collection', '🔔', 'Chime shards and the replay archive.'],
    ['events', 'Special Events', '🎉', 'Online rooms, friendships, sharing and community boards.'],
    ['speedrunning', 'Speedrunning', '⏱', 'Chase the clock, per level and across the whole campaign.']
  ];

  const CTX = (f) => {
    const g = Wren.game();
    const p = g ? g.progress() : null;
    const s = window.WrenStats ? window.WrenStats.collect() : { shardsFound: 0, notesFound: 0, stomps: 0, rankScore: 0, worlds: 0 };
    const ta = window.WrenTimeAttack ? {
      count: window.WrenTimeAttack.entries().length,
      levels: Object.keys(window.WrenTimeAttack.bests()).filter((k) => k !== 'full').length,
      full: window.WrenTimeAttack.fullBest()
    } : { count: 0, levels: 0, full: null };
    const rep = { count: window.WrenReplay ? window.WrenReplay.count() : 0 };
    const flags = Store.sget('ach:flags', {});
    const cleared = (p && p.cleared) || [];
    let gold = 0;
    if (window.WrenTimeAttack && g) {
      for (let i = 0; i < g.levelCount(); i++) {
        const b = window.WrenTimeAttack.best(i);
        if (b && b.time <= (g.levelInfo(i).par || 100) * 0.55) gold++;
      }
    }
    return { p, s, ta, rep, flags, cleared, gold, f };
  };

  const A = [
    // Story
    ['progression', 'first_bell', 'First bell', 'Clear any level.', (c) => c.cleared.some(Boolean)],
    ['progression', 'meadow_ringing', 'The meadow sings', 'Ring all five Mossbell bells.', (c) => c.cleared.slice(0, 5).every(Boolean) && c.cleared.slice(0, 5).length === 5],
    ['progression', 'all_bells', 'Fifteen bells', 'Ring all fifteen campaign bells.', (c) => c.cleared.slice(0, 15).every(Boolean) && c.cleared.length >= 15],
    ['progression', 'finale', 'The dawn song', 'Ring the Frostvane Castle bell.', (c) => !!c.cleared[14]],
    // Collection
    ['collection', 'shard_25', 'Shard hunter', 'Find 25 chime shards across cleared levels.', (c) => c.s.shardsFound >= 25],
    ['collection', 'shard_100', 'Shard keeper', 'Find 100 chime shards.', (c) => c.s.shardsFound >= 100],
    ['secrets', 'notes_10', 'Silver echo', 'Find 10 silver bell notes.', (c) => c.s.notesFound >= 10],
    ['secrets', 'notes_all', 'Every silver note', 'Find all 45 silver bell notes.', (c) => c.s.notesFound >= 45],
    // Time Attack
    ['speedrunning', 'ta_first', 'Against the clock', 'Finish a Time Attack run.', (c) => c.ta.count > 0],
    ['speedrunning', 'ta_gold', 'Gold split', 'Beat the gold time on any level.', (c) => c.gold > 0],
    ['speedrunning', 'ta_ten', 'Ten records', 'Set a per-level Time Attack record on ten levels.', (c) => c.ta.levels >= 10],
    ['speedrunning', 'ta_full', 'The long road', 'Finish a full-game Time Attack run.', (c) => !!c.ta.full],
    // Replays
    ['collection', 'rep_first', 'Caught on lantern-light', 'Save your first replay.', (c) => c.rep.count >= 1],
    ['collection', 'rep_five', 'The archive', 'Keep five replays.', (c) => c.rep.count >= 5],
    ['secrets', 'rep_watch', 'Second look', 'Watch a replay in the theater.', (c) => !!c.flags.watched],
    ['events', 'rep_share', 'Pass the lantern', 'Share a replay link.', (c) => !!c.flags.shared],
    // Rankings
    ['events', 'rank_view', 'Reading the board', 'Open Player Rankings.', (c) => !!c.flags.boardViewed],
    ['events', 'rank_submit', 'On the record', 'Submit a score to an online board.', (c) => !!c.flags.onlineSubmitted],
    ['challenges', 'rank_1k', 'Rising keeper', 'Reach a combined ranking score of 1,000.', (c) => c.s.rankScore >= 1000],
    ['challenges', 'rank_10k', 'Lantern legend', 'Reach a combined ranking score of 10,000.', (c) => c.s.rankScore >= 10000],
    // Exploration
    ['exploration', 'worlds_2', 'Two horizons', 'Visit two worlds.', (c) => c.s.worlds >= 2],
    ['exploration', 'worlds_4', 'Above the clouds', 'Visit all four worlds, Cloudloft included.', (c) => c.s.worlds >= 4],
    ['secrets', 'cloudloft', 'The sky bell', 'Clear the Cloudloft Ruins bonus level.', (c) => !!c.cleared[15]],
    ['exploration', 'endless_10', 'No end in sight', 'Reach level 10 in Endless Adventure.', (c) => (c.p && c.p.inf || 0) >= 10],
    // Mastery
    ['challenges', 'clean_clear', 'Not a scratch', 'Clear a level without losing a life.', (c) => !!c.flags.noDeath],
    ['challenges', 'hard_clear', 'The hard road', 'Clear a level on Hard.', (c) => !!c.flags.hardClear],
    ['combat', 'stomp_50', 'Beetle stomper', 'Stomp 50 creatures.', (c) => c.s.stomps >= 50],
    ['challenges', 'score_50k', 'Fifty thousand', 'Reach a best score of 50,000.', (c) => c.s.bestScore >= 50000],
    // Friendship
    ['events', 'room_1', 'Not alone', 'Play in an online room with a friend.', (c) => !!c.flags.onlineRoom || (c.f && c.f.length > 0)],
    ['events', 'friends_2', 'Lantern company', 'Have two friends on your list.', (c) => c.f && c.f.length >= 2],
    ['events', 'friends_board', 'Among friends', 'Open the Friends leaderboard.', (c) => !!c.flags.friendsBoard],
    ['events', 'friends_share', 'A gift of light', 'Share a replay with a friend.', (c) => !!c.flags.shared]
  ];

  function friends() {
    try { const g = Wren.game(); return g && g.friends ? g.friends() : []; } catch (e) { return []; }
  }
  function context() { const c = CTX(); c.f = friends(); return c; }

  function unlockedMap() { return Store.sget('ach:unlocked', {}); }

  function evaluate(quiet) {
    const have = unlockedMap();
    const ctx = context();
    const fresh = [];
    for (const a of A) {
      if (have[a[1]]) continue;
      let ok = false;
      try { ok = !!a[4](ctx); } catch (e) { ok = false; }
      if (ok) { have[a[1]] = Date.now(); fresh.push(a); }
    }
    if (fresh.length) {
      Store.sset('ach:unlocked', have);
      if (!quiet) for (const a of fresh) {
        Wren.toast('🏆 ' + a[2] + ' — ' + a[3], 3);
        Wren.emit('achievement', { id: a[1], name: a[2] });
      }
      if (window.WrenStats) window.WrenStats.track('achievements', fresh.length);
    }
    return fresh;
  }

  function flag(name, value) {
    const f = Store.sget('ach:flags', {});
    if (value === false) delete f[name]; else f[name] = value === undefined ? true : value;
    Store.sset('ach:flags', f);
    evaluate();
  }

  // ---- screen --------------------------------------------------------------
  const ov = Wren.makeOverlay('wrAchOv', 'Achievements');
  let body = null, cat = 'exploration';

  function render() {
    if (!body) return;
    const have = unlockedMap();
    const count = Object.keys(have).length;
    body.innerHTML = '';
    const hero = Wren.el('div', 'wrAchHero');
    hero.innerHTML = '<div><div class="wrEyebrow">COLLECTED LANTERNS</div><h3>' + count + ' / ' + A.length + ' achievements</h3></div>';
    const pct = Wren.el('div', 'wrProgress wrAchProgress');
    pct.innerHTML = '<i style="width:' + Math.round((count / A.length) * 100) + '%"></i>';
    hero.appendChild(pct);
    body.appendChild(hero);

    const tabs = Wren.el('div', 'wrTabs wrTabsWrap');
    for (const [id, name, icon] of CATS) {
      const got = A.filter((a) => a[0] === id && have[a[1]]).length;
      const b = Wren.el('button', 'wrTab' + (cat === id ? ' on' : ''), icon + ' ' + name + ' ' + got + '/' + A.filter((a) => a[0] === id).length);
      b.type = 'button'; b.setAttribute('aria-pressed', cat === id);
      b.addEventListener('click', () => { cat = id; render(); });
      tabs.appendChild(b);
    }
    body.appendChild(tabs);

    const meta = CATS.find((c) => c[0] === cat);
    body.appendChild(Wren.el('p', 'wrHelp', meta[3]));
    const grid = Wren.el('div', 'wrAchGrid');
    for (const a of A.filter((x) => x[0] === cat)) {
      const done = !!have[a[1]];
      const card = Wren.el('div', 'wrAch' + (done ? ' done' : ''));
      card.innerHTML = '<div class="wrAchIcon">' + (done ? '🏆' : '🔒') + '</div><div><b>' + Wren.esc(a[2]) + '</b><p>' + Wren.esc(a[3]) + '</p>' +
        (done ? '<small>Unlocked ' + Wren.fmtAgo(have[a[1]]) + '</small>' : '<small>Locked</small>') + '</div>';
      grid.appendChild(card);
    }
    body.appendChild(grid);
  }

  function open(category) { if (category && CATS.some((c) => c[0] === category)) cat = category; evaluate(true); render(); ov.open(); }

  ov.onClose(() => ov.close());
  body = ov.body;
  Wren.on('storyclear', (d) => {
    if (d && d.deaths === 0) flag('noDeath');
    if (d && d.difficulty === 'hard') flag('hardClear');
    evaluate();
  });
  for (const ev of ['trialclear', 'taclevel', 'taclear', 'replay:recorded', 'replay:watched', 'replay:shared', 'net:submitted']) {
    Wren.on(ev, () => evaluate());
  }
  Wren.on('overlayclose', () => { if (ov.root.classList.contains('show')) render(); });
  setInterval(() => evaluate(), 20000);

  window.WrenAchievements = {
    evaluate, open, flag, count: () => Object.keys(unlockedMap()).length, total: () => A.length,
    list: () => A.map((a) => ({ cat: a[0], id: a[1], name: a[2], desc: a[3], unlocked: !!unlockedMap()[a[1]] })),
    categories: CATS,
    reset: () => { Store.sset('ach:unlocked', {}); Store.sset('ach:flags', {}); render(); }
  };
})();
