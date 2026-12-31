/* Lore plaques: one hidden stone plaque per level.
 *
 * Each level's plaque carries a short line of world history from the canon.
 * A plaque is readable once per profile; the read state lives in the
 * server-backed feature store so it follows the keeper across devices. */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;
  const KEY = 'lore:read';

  function story() {
    const data = window.WREN_DATA || {};
    const story = data.STORY || {};
    return Array.isArray(story.levels) ? story.levels : [];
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
  function text(level) {
    const i = normalizeLevel(level);
    const row = story()[i];
    return row && typeof row.lore === 'string' ? row.lore.trim() : '';
  }
  function isRead(level) {
    const i = normalizeLevel(level);
    return i >= 0 && typeof rawMap()[String(i)] === 'number';
  }
  function read(level) {
    const i = normalizeLevel(level);
    const line = text(i);
    if (i < 0 || !line) return { ok: false, error: 'No lore plaque here.' };
    if (isRead(i)) return { ok: false, already: true, level: i, text: line };
    const map = rawMap();
    map[String(i)] = Date.now();
    if (Store) Store.sset(KEY, map);
    if (Wren && typeof Wren.emit === 'function') Wren.emit('lore', { level: i, text: line, total: count() });
    return { ok: true, level: i, text: line, total: count() };
  }
  function count() {
    const map = rawMap();
    let n = 0;
    for (let i = 0; i < story().length; i++) if (typeof map[String(i)] === 'number') n++;
    return n;
  }
  function list() {
    return story().map((row, index) => {
      const line = typeof row.lore === 'string' ? row.lore.trim() : '';
      return { index, level: index, text: line, read: isRead(index) };
    }).filter((item) => !!item.text);
  }
  function state() {
    return { total: list().length, count: count(), read: list().filter((x) => x.read).map((x) => x.index) };
  }
  function reset() {
    if (Store) Store.sset(KEY, {});
  }

  window.WrenLore = {
    key: KEY,
    levels: () => list().length,
    total: () => list().length,
    count,
    text,
    isRead,
    read,
    list,
    state,
    reset
  };
})();
