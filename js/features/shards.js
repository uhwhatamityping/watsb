/* Chime shard wallet and shard-priced skins.
 *
 * Every campaign level hides chime shards. The wallet stores the best shard
 * count found on each level (the same per-level maximum rule as Statistics),
 * so replaying a level can only award the difference: no farming, no
 * double-counting, and old saves seed their balance from the statistics store.
 * Spending shards unlocks hero skins and wardrobe looks; the balance is always
 * derived from earned minus spent. */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;
  const KEY = 'shards:wallet';
  const MAX_LEVEL = 16;

  const HERO_SKINS = [
    { key: 'wren', kind: 'hero', name: 'Wren', desc: 'The lantern-keeper in the moss-green hood.', price: 0 },
    { key: 'sable', kind: 'hero', name: 'Sable', desc: "Wren's lantern-keeper cousin in the plum hood.", price: 60 }
  ];

  // Wardrobe looks share the shard wallet. Prices sit alongside the existing
  // coin purchases so every look can also be unlocked with shards in code.
  const LOOK_PRICES = Object.freeze({
    cloak_ember: 20, cloak_midnight: 25, cloak_snow: 30, cloak_sunflower: 25,
    cloak_violet: 25, cloak_ocean: 25, cloak_rosewood: 25, cloak_ash: 20,
    lantern_jade: 15, lantern_rose: 15, lantern_azure: 15, lantern_violet: 18,
    lantern_ember: 18, hat_leaf: 20, hat_flower: 22, hat_crown: 35, hat_wizard: 35,
    hat_pumpkin: 25, boots_red: 15, boots_sky: 15, boots_gold: 25,
    trail_petals: 18, trail_embers: 18, trail_snow: 18, starlight_trail: 40
  });

  function priceOf(key) {
    if (key === 'wren' || key === 'sable') {
      const hero = HERO_SKINS.find((s) => s.key === key);
      return hero ? hero.price : null;
    }
    return Object.prototype.hasOwnProperty.call(LOOK_PRICES, key) ? LOOK_PRICES[key] : null;
  }

  function int(v) { return Math.max(0, Math.floor(Number(v) || 0)); }
  function sumBest(best) { let s = 0; for (const k of Object.keys(best || {})) s += int(best[k]); return s; }

  function normalize(raw) {
    const best = {};
    const src = raw && raw.best && typeof raw.best === 'object' ? raw.best : {};
    for (const k of Object.keys(src)) {
      const lvl = Number(k);
      if (!Number.isInteger(lvl) || lvl < 0 || lvl >= MAX_LEVEL) continue;
      const n = int(src[k]);
      if (n > 0) best[String(lvl)] = n;
    }
    const floor = sumBest(best);
    const earned = Math.max(floor, int(raw && raw.earned));
    const spent = Math.min(earned, int(raw && raw.spent));
    const skins = {};
    const ss = raw && raw.skins && typeof raw.skins === 'object' ? raw.skins : {};
    for (const k of Object.keys(ss)) if (ss[k] === true && priceOf(k) != null) skins[k] = true;
    return { v: 1, best, earned, spent, skins };
  }

  function seedFromStats() {
    const stats = Store.sget('stats', null);
    const best = stats && stats.shardBest && typeof stats.shardBest === 'object' ? stats.shardBest : {};
    const data = normalize({ v: 1, best, earned: sumBest(best), spent: 0, skins: {} });
    if (data.earned > 0) return data;
    return { v: 1, best: {}, earned: 0, spent: 0, skins: {} };
  }

  function load() {
    const raw = Store.sget(KEY, null);
    if (raw && typeof raw === 'object' && raw.v === 1) return normalize(raw);
    return seedFromStats();
  }

  function save(d) { Store.sset(KEY, d); }
  function balanceOf(d) { return Math.max(0, int(d.earned) - int(d.spent)); }

  function owns(key) {
    const price = priceOf(key);
    if (price === 0) return true;
    if (price == null) return false;
    const d = load();
    return !!(d.skins && d.skins[key] === true);
  }

  function balance() { return balanceOf(load()); }
  function wallet() {
    const d = load();
    return {
      balance: balanceOf(d), earned: int(d.earned), spent: int(d.spent),
      best: Object.assign({}, d.best), skins: Object.keys(d.skins || {}).filter((k) => d.skins[k])
    };
  }

  function emit(name, detail) {
    if (Wren && Wren.emit) Wren.emit(name, detail || {});
  }

  /** Award only newly collected shards for a level (per-level maximum). */
  function creditLevel(detail) {
    if (!detail || typeof detail !== 'object') return { awarded: 0, balance: balance() };
    if (detail.mode && detail.mode !== 'story' && detail.mode !== 'trial') return { awarded: 0, balance: balance() };
    const level = Number(detail.level);
    if (!Number.isInteger(level) || level < 0 || level >= MAX_LEVEL) return { awarded: 0, balance: balance() };
    const got = int(detail.shards);
    const d = load();
    const k = String(level);
    const prev = int(d.best[k]);
    if (got <= prev) { return { awarded: 0, balance: balanceOf(d), earned: int(d.earned) }; }
    const delta = got - prev;
    d.best[k] = got;
    d.earned = int(d.earned) + delta;
    save(d);
    const result = { awarded: delta, balance: balanceOf(d), earned: int(d.earned), level };
    emit('shards:changed', result);
    return result;
  }

  /** Spend shards on a hero skin or wardrobe look. Atomic and idempotent. */
  function buy(key) {
    const price = priceOf(key);
    if (price == null) return { ok: false, error: 'That skin is not in the shard shop.' };
    if (owns(key)) return { ok: false, error: 'Already unlocked.', owned: true, balance: balance() };
    const d = load();
    const bal = balanceOf(d);
    if (bal < price) {
      const need = price - bal;
      return {
        ok: false, error: 'Need ' + need + ' more chime shard' + (need === 1 ? '' : 's') + '.',
        balance: bal, price, missing: need
      };
    }
    d.spent = int(d.spent) + price;
    d.skins = d.skins || {};
    d.skins[key] = true;
    save(d);
    const result = { ok: true, key, price, balance: balanceOf(d), earned: int(d.earned), spent: int(d.spent) };
    emit('shards:changed', result);
    emit('shards:unlocked', result);
    return result;
  }

  function reset() {
    const empty = { v: 1, best: {}, earned: 0, spent: 0, skins: {} };
    save(empty);
    emit('shards:changed', { balance: 0, earned: 0, spent: 0 });
    return empty;
  }

  if (Wren && Wren.on) {
    Wren.on('storyclear', creditLevel);
    Wren.on('trialclear', creditLevel);
  }

  window.WrenShards = {
    KEY, HERO_SKINS, LOOK_PRICES,
    price: priceOf,
    owns, balance, wallet,
    creditLevel, buy, reset,
    catalog: () => HERO_SKINS.map((s) => Object.assign({}, s, { owned: owns(s.key) }))
  };
})();
