/* Online server-backed state cache.
 *
 * All durable feature state lives in SpacetimeDB (`player_kv` table and the
 * domain tables). This module keeps an in-memory cache with the synchronous
 * Store API feature modules expect, hydrated from the server before boot.
 * Writes update the cache immediately and are sent to the authoritative
 * server; there is no localStorage feature persistence or offline save.
 * Only the guest identity/token/opt-out keys live in localStorage (net.js). */
(function () {
  'use strict';
  const Wren = window.Wren;
  const rows = Object.create(null);
  const pendingWrites = new Map();
  const pendingDeletes = new Set();
  let hydrated = false;

  function reserved(key) {
    return key === 'save' || key === 'save:meta' || key === 'save:sync' || key === 'net:friends' || key === 'net:queue';
  }
  function sendSet(key, raw) {
    if (reserved(key)) return;
    pendingDeletes.delete(key);
    pendingWrites.set(key, raw);
    try { if (window.WrenNet && typeof window.WrenNet.putState === 'function') window.WrenNet.putState(key, raw); } catch (e) { /* retried on next flush */ }
  }
  function sendDel(key) {
    if (reserved(key)) return;
    pendingWrites.delete(key);
    pendingDeletes.add(key);
    try { if (window.WrenNet && typeof window.WrenNet.deleteState === 'function') window.WrenNet.deleteState(key); } catch (e) { /* retried on next flush */ }
  }

  const Store = window.WrenStore = {
    available: true,
    isHydrated() { return hydrated; },
    hydrate(serverRows) {
      for (const k of Object.keys(rows)) delete rows[k];
      for (const k of Object.keys(serverRows || {})) {
        const raw = serverRows[k];
        if (typeof raw === 'string') rows[k] = raw;
        else { try { rows[k] = JSON.stringify(raw); } catch (e) { /* skip */ } }
      }
      hydrated = true;
      // Re-apply writes made during startup before hydration completed.
      for (const [k, raw] of pendingWrites) {
        rows[k] = raw;
        try { if (window.WrenNet && window.WrenNet.putState) window.WrenNet.putState(k, raw); } catch (e) { /* ignore */ }
      }
      for (const k of pendingDeletes) {
        delete rows[k];
        try { if (window.WrenNet && window.WrenNet.deleteState) window.WrenNet.deleteState(k); } catch (e) { /* ignore */ }
      }
    },
    pending() {
      return { writes: pendingWrites, deletes: pendingDeletes };
    },
    takePending() {
      const out = { writes: Array.from(pendingWrites.entries()), deletes: Array.from(pendingDeletes) };
      return out;
    },
    ackWrite(key, raw) {
      if (pendingWrites.get(key) === raw) pendingWrites.delete(key);
    },
    ackDelete(key) {
      if (pendingDeletes.has(key)) pendingDeletes.delete(key);
    },
    get(key, fallback) {
      const raw = rows[key];
      if (raw == null) return fallback;
      try { const v = JSON.parse(raw); return v == null ? fallback : v; } catch (e) { return fallback; }
    },
    set(key, value) {
      let raw;
      try { raw = JSON.stringify(value); } catch (e) { return false; }
      rows[key] = raw;
      sendSet(key, raw);
      return true;
    },
    del(key) { delete rows[key]; sendDel(key); },
    slot() {
      try { const p = Wren.game() && Wren.game().progress(); return p && Number.isInteger(p.slot) ? p.slot : 0; }
      catch (e) { return 0; }
    },
    skey(key) { return 'p' + this.slot() + ':' + key; },
    sget(key, fallback) { return this.get(this.skey(key), fallback); },
    sset(key, value) { return this.set(this.skey(key), value); },
    list(prefix) {
      const out = [];
      for (const k of Object.keys(rows)) {
        if (prefix && k.indexOf(prefix) !== 0) continue;
        try { out.push({ key: k, value: JSON.parse(rows[k]) }); } catch (e) { /* skip */ }
      }
      return out;
    },
    push(key, value, cap) {
      const arr = this.get(key, []);
      arr.unshift(value);
      if (cap && arr.length > cap) arr.length = cap;
      this.set(key, arr);
      return arr;
    },
    standalone: true,
    online: () => { try { return navigator.onLine !== false; } catch (e) { return true; } }
  };

  // Mirror the engine's arcade relays into the server-backed cache.
  const P = window.WhimcadePlatform;
  if (P && typeof P.post === 'function') {
    const origPost = P.post;
    P.post = function (type, fields) {
      try {
        if (type === 'whimcade:save' && fields && fields.data) {
          const updatedAt = Date.now();
          Store.set('save', fields.data);
          Store.set('save:meta', { updatedAt });
          Wren.emit('save', { data: fields.data, updatedAt });
        } else if (type === 'whimcade:purchase' && fields && fields.item) {
          const owned = Store.get('owned', []);
          if (owned.indexOf(fields.item) < 0) { owned.push(fields.item); Store.set('owned', owned); }
        } else if (type === 'whimcade:score' && fields && Number.isFinite(fields.score)) {
          Store.push('scores', { t: Date.now(), score: fields.score }, 50);
        }
      } catch (e) { /* persistence must never break the game */ }
      try { return origPost.call(P, type, fields); } catch (e) { /* no parent */ }
    };
  }

  window.addEventListener('online', () => Wren.emit('connectivity', { online: true }));
  window.addEventListener('offline', () => Wren.emit('connectivity', { online: false }));
})();
