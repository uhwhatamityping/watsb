/* Player profiles: code-generated banners, a short description and the
 * unlocked achievements list.
 *
 * Profile metadata and unlocked achievement ids are published to the public
 * SpacetimeDB `player_profile` table so every leaderboard row opens a full
 * profile. Descriptions are capped at 160 characters and banners are chosen
 * from the generated palette below (no image files). */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;
  const KEY = 'profile:meta';
  const MAX_DESCRIPTION = 160;

  const BANNERS = [
    { id: 'mossbell', name: 'Mossbell', style: 'radial-gradient(circle at 18% 22%, rgba(255,224,138,0.42) 0 7%, transparent 8%), radial-gradient(circle at 82% 78%, rgba(142,229,90,0.35) 0 10%, transparent 11%), linear-gradient(135deg, #1f4d3a, #3d7a54 55%, #9fc46b)' },
    { id: 'saltglass', name: 'Saltglass', style: 'radial-gradient(circle at 78% 20%, rgba(255,244,200,0.45) 0 8%, transparent 9%), linear-gradient(135deg, #8a3a1c, #d8743a 50%, #ffd08a)' },
    { id: 'frostvane', name: 'Frostvane', style: 'radial-gradient(circle at 22% 24%, rgba(255,255,255,0.5) 0 6%, transparent 7%), radial-gradient(circle at 70% 70%, rgba(200,240,255,0.28) 0 9%, transparent 10%), linear-gradient(135deg, #1c2c64, #3a5a9a 55%, #a8d0f0)' },
    { id: 'cloudloft', name: 'Cloudloft', style: 'radial-gradient(circle at 75% 25%, rgba(255,255,255,0.48) 0 9%, transparent 10%), radial-gradient(circle at 25% 75%, rgba(255,210,245,0.35) 0 8%, transparent 9%), linear-gradient(135deg, #4b2c7a, #8a5ac8 52%, #ffc8e8)' },
    { id: 'ember', name: 'Ember', style: 'radial-gradient(circle at 20% 80%, rgba(255,180,80,0.45) 0 9%, transparent 10%), linear-gradient(135deg, #3a1212, #8a2a1c 52%, #ff8a3a)' },
    { id: 'aurora', name: 'Aurora', style: 'radial-gradient(circle at 30% 20%, rgba(75,224,192,0.45) 0 9%, transparent 10%), radial-gradient(circle at 78% 78%, rgba(176,122,255,0.42) 0 10%, transparent 11%), linear-gradient(135deg, #12264a, #2c5a7a 52%, #7ff6e8)' },
    { id: 'midnight', name: 'Midnight', style: 'radial-gradient(circle at 80% 20%, rgba(255,214,90,0.5) 0 5%, transparent 6%), radial-gradient(circle at 15% 35%, rgba(255,255,255,0.4) 0 2%, transparent 3%), linear-gradient(135deg, #17122b, #2f2440 55%, #5a477a)' },
    { id: 'hush', name: 'The Hush', style: 'radial-gradient(circle at 50% 15%, rgba(200,220,255,0.25) 0 12%, transparent 13%), linear-gradient(135deg, #14141c, #2a2a3a 52%, #5a5a70)' }
  ];

  function banners() { return BANNERS.map((b) => ({ id: b.id, name: b.name, style: b.style })); }
  function cleanBanner(id) {
    const s = String(id || '').trim();
    return BANNERS.some((b) => b.id === s) ? s : BANNERS[0].id;
  }
  function banner(id) {
    const s = cleanBanner(id);
    return banners().find((b) => b.id === s);
  }
  function cleanDescription(raw) {
    return Array.from(String(raw == null ? '' : raw))
      .map((c) => {
        const code = c.codePointAt(0) || 0;
        return code < 0x20 || code === 0x7f || (code >= 0x80 && code <= 0x9f) ? ' ' : c;
      })
      .join('')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_DESCRIPTION);
  }

  function meta() {
    const raw = Store ? Store.sget(KEY, {}) : {};
    const m = raw && typeof raw === 'object' ? raw : {};
    return {
      description: cleanDescription(m.description || ''),
      banner: cleanBanner(m.banner || '')
    };
  }

  function unlockedIds() {
    try {
      if (!window.WrenAchievements) return [];
      return window.WrenAchievements.list().filter((a) => a.unlocked).map((a) => a.id);
    } catch (e) { return []; }
  }

  function describe(row) {
    const r = row || {};
    const s = r.stats || null;
    if (s) {
      const bits = [];
      if (s.levelsCleared != null) bits.push(s.levelsCleared + (s.levelsTotal ? '/' + s.levelsTotal : '') + ' bells rung');
      if (s.achievements != null) bits.push(s.achievements + (s.achievementsTotal ? '/' + s.achievementsTotal : '') + ' achievements');
      if (bits.length) return 'A lantern-keeper on the road through the Hollows · ' + bits.join(' · ') + '.';
    }
    return 'A lantern-keeper on the road through the Hollows, chasing the dawn song.';
  }

  function profileFor(row) {
    const r = row || {};
    const m = meta();
    if (r.self) {
      return {
        description: m.description || describe(r),
        customDescription: m.description,
        banner: m.banner,
        achievementsList: unlockedIds(),
        knownAchievements: true
      };
    }
    const shared = Array.isArray(r.achievementsList) ? r.achievementsList.map(String) : null;
    return {
      description: cleanDescription(r.description || '') || describe(r),
      customDescription: cleanDescription(r.description || ''),
      banner: cleanBanner(r.banner || ''),
      achievementsList: shared || [],
      knownAchievements: !!shared
    };
  }

  function achievementsFor(row) {
    const all = window.WrenAchievements && window.WrenAchievements.list ? window.WrenAchievements.list() : [];
    const r = row || {};
    const got = new Set(r.self ? unlockedIds() : (Array.isArray(r.achievementsList) ? r.achievementsList.map(String) : []));
    return all.map((a) => Object.assign({}, a, { unlocked: got.has(a.id) }));
  }

  function save(patch) {
    const cur = meta();
    const p = patch && typeof patch === 'object' ? patch : {};
    const next = {
      description: cleanDescription(p.description != null ? p.description : cur.description),
      banner: cleanBanner(p.banner != null ? p.banner : cur.banner)
    };
    if (Store) Store.sset(KEY, next);
    lastSig = '';
    scheduleSync(20);
    return next;
  }

  // ---- server sync ---------------------------------------------------------
  let lastSig = '';
  let syncing = false;
  let again = false;
  let timer = 0;

  function sync(force) {
    if (!window.WrenNet || !window.WrenNet.configured || typeof window.WrenNet.submitProfile !== 'function') {
      return Promise.resolve({ ok: false, offline: true, error: 'SpacetimeDB is required.' });
    }
    const m = meta(), ids = unlockedIds();
    const sig = m.description + '|' + m.banner + '|' + ids.join(',');
    if (!force && sig === lastSig) return Promise.resolve({ ok: true, unchanged: true });
    if (syncing) { again = true; return Promise.resolve({ ok: true, deferred: true }); }
    syncing = true;
    return window.WrenNet.submitProfile({ description: m.description, banner: m.banner, achievements: ids })
      .then((res) => {
        if (res && res.ok) lastSig = sig;
        return res;
      }, (e) => ({ ok: false, offline: true, error: String((e && e.message) || e) }))
      .then((res) => {
        syncing = false;
        if (again) { again = false; scheduleSync(60); }
        return res;
      });
  }

  function scheduleSync(delay) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = 0; sync().catch(() => {}); }, delay == null ? 200 : delay);
    try { if (timer && typeof timer.unref === 'function') timer.unref(); } catch (e) { /* browser timer */ }
  }

  if (Wren && typeof Wren.on === 'function') {
    Wren.on('achievement', () => scheduleSync(120));
    Wren.on('account', (acc) => {
      if (acc && acc.state === 'online') { lastSig = ''; scheduleSync(150); }
    });
  }

  window.WrenProfiles = {
    maxDescription: MAX_DESCRIPTION,
    banners, banner, cleanBanner, cleanDescription,
    meta, save, describe, profileFor, achievementsFor, unlockedIds,
    sync, scheduleSync,
    key: KEY
  };
})();
