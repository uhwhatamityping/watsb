/* Villager reunions: rescued villagers wait at the safe road on later visits.
 *
 * Walking a lost villager home to the safe road after the bell rings records
 * that reunion in the server-backed per-profile feature store. On subsequent
 * story visits the villager is no longer lost: they stand by the safe road and
 * wave when Wren passes. */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;
  const KEY = 'reunions:rescued';

  function villagers() {
    const data = window.WREN_DATA || {};
    const story = data.STORY || {};
    return Array.isArray(story.lost) ? story.lost : [];
  }
  function normalizeLevel(level) {
    const n = Number(level);
    return Number.isInteger(n) ? n : -1;
  }
  function rawMap() {
    if (!Store) return {};
    const m = Store.sget(KEY, {});
    return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
  }
  function isRescued(level) {
    const i = normalizeLevel(level);
    return i >= 0 && typeof rawMap()[String(i)] === 'number';
  }
  function rescue(level) {
    const i = normalizeLevel(level);
    if (i < 0 || i >= villagers().length) return { ok: false, error: 'No lost villager here.' };
    if (isRescued(i)) return { ok: false, already: true, level: i };
    const map = rawMap();
    map[String(i)] = Date.now();
    if (Store) Store.sset(KEY, map);
    const q = villagers()[i];
    if (Wren && typeof Wren.emit === 'function') {
      Wren.emit('reunions', { level: i, name: q[0], home: q[1], total: count() });
    }
    return { ok: true, level: i, name: q[0], home: q[1], total: count() };
  }
  function count() {
    const map = rawMap();
    let n = 0;
    for (let i = 0; i < villagers().length; i++) if (typeof map[String(i)] === 'number') n++;
    return n;
  }
  function list() {
    return villagers().map((row, index) => ({
      index, level: index, name: row[0], home: row[1], rescued: isRescued(index)
    }));
  }
  function state() {
    return { total: villagers().length, count: count(), rescued: list().filter((x) => x.rescued).map((x) => x.index) };
  }
  function reset() {
    if (Store) Store.sset(KEY, {});
  }

  if (Wren && typeof Wren.on === 'function') {
    Wren.on('villagerescued', (d) => { if (d && d.level != null) rescue(d.level); });
  }

  window.WrenReunions = {
    key: KEY,
    total: () => villagers().length,
    count,
    isRescued,
    rescue,
    list,
    state,
    reset
  };
})();
