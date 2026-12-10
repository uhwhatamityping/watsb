/* Offline-first persistence.
 *
 * The arcade normally stores saves for the game through postMessage. Standalone
 * (file:// or any plain static host) there is no parent frame, so this module
 * mirrors every save, purchase and score into localStorage and replays the saved
 * data back into the engine on boot. It also namespaces all v0.18.0 feature data
 * per save profile so two keepers never share timers or replays. */
(function () {
  'use strict';
  const Wren = window.Wren;
  const NS = 'watsb18:';
  const hasLS = (() => {
    try { localStorage.setItem(NS + 'probe', '1'); localStorage.removeItem(NS + 'probe'); return true; }
    catch (e) { return false; }
  })();
  const mem = Object.create(null);

  function rawGet(k) {
    try { return hasLS ? localStorage.getItem(NS + k) : (mem[k] == null ? null : mem[k]); }
    catch (e) { return mem[k] == null ? null : mem[k]; }
  }
  function rawSet(k, raw) {
    mem[k] = raw;
    try { if (hasLS) localStorage.setItem(NS + k, raw); return true; }
    catch (e) { return false; }
  }
  function rawDel(k) {
    try { if (hasLS) localStorage.removeItem(NS + k); } catch (e) { /* ignore */ }
    delete mem[k];
  }

  const Store = window.WrenStore = {
    available: hasLS,
    get(key, fallback) {
      const raw = rawGet(key);
      if (raw == null) return fallback;
      try { const v = JSON.parse(raw); return v == null ? fallback : v; } catch (e) { return fallback; }
    },
    set(key, value) {
      try { return rawSet(key, JSON.stringify(value)); } catch (e) { return false; }
    },
    del(key) { rawDel(key); },
    /** Per-profile scoping: slot can change while the page is open. */
    slot() {
      try { const p = Wren.game() && Wren.game().progress(); return p && Number.isInteger(p.slot) ? p.slot : 0; }
      catch (e) { return 0; }
    },
    skey(key) { return 'p' + this.slot() + ':' + key; },
    sget(key, fallback) { return this.get(this.skey(key), fallback); },
    sset(key, value) { return this.set(this.skey(key), value); },
    list(prefix) {
      const out = [];
      const pre = NS + prefix;
      try {
        if (hasLS) {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.indexOf(pre) === 0) {
              try { out.push({ key: k.slice(NS.length), value: JSON.parse(localStorage.getItem(k)) }); } catch (e) { /* skip */ }
            }
          }
        }
      } catch (e) { /* ignore */ }
      for (const k of Object.keys(mem)) if (k.indexOf(prefix) === 0 && !out.some((o) => o.key === k)) {
        try { out.push({ key: k, value: JSON.parse(mem[k]) }); } catch (e) { /* skip */ }
      }
      return out;
    },
    /** Append with a cap, newest first. */
    push(key, value, cap) {
      const arr = this.get(key, []);
      arr.unshift(value);
      if (cap && arr.length > cap) arr.length = cap;
      this.set(key, arr);
      return arr;
    }
  };

  // ---- mirror the engine's arcade relays into local storage ----------------
  const P = window.WhimcadePlatform;
  if (P && typeof P.post === 'function') {
    const origPost = P.post;
    P.post = function (type, fields) {
      try {
        if (type === 'whimcade:save' && fields && fields.data) Store.set('save', fields.data);
        else if (type === 'whimcade:purchase' && fields && fields.item) {
          const owned = Store.get('owned', []);
          if (owned.indexOf(fields.item) < 0) { owned.push(fields.item); Store.set('owned', owned); }
        } else if (type === 'whimcade:score' && fields && Number.isFinite(fields.score)) {
          Store.push('scores', { t: Date.now(), score: fields.score }, 50);
        }
      } catch (e) { /* persistence must never break the game */ }
      try { return origPost.call(P, type, fields); } catch (e) { /* no parent */ }
    };
  }

  // ---- boot-time hydration (standalone only) -------------------------------
  const standalone = (() => { try { return window.parent === window; } catch (e) { return true; } })();
  function hydrate() {
    if (!standalone || !Wren.ready()) return;
    try {
      const save = Store.get('save', null);
      if (save) {
        window.dispatchEvent(new MessageEvent('message', {
          data: { type: 'whimcade:load', data: save },
          source: window,
          origin: location.origin || 'null'
        }));
      }
      const owned = Store.get('owned', []);
      if (owned.length) {
        window.dispatchEvent(new MessageEvent('message', {
          data: { type: 'whimcade:owned', items: owned, for_sale: [] },
          source: window,
          origin: location.origin || 'null'
        }));
      }
    } catch (e) { console.warn('[wren storage] hydrate', e); }
  }

  // The engine registers its relays before this script runs; defer one turn so
  // the boot sequence (and the intro) has finished wiring itself.
  setTimeout(hydrate, 0);
  window.addEventListener('online', () => Wren.emit('connectivity', { online: true }));
  window.addEventListener('offline', () => Wren.emit('connectivity', { online: false }));

  Store.standalone = standalone;
  Store.online = () => { try { return navigator.onLine !== false; } catch (e) { return true; } };
})();
