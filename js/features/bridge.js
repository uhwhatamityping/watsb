/* v0.18.0 feature bridge — small DOM/format helpers shared by the feature modules.
 * The engine exposes its state through window.__game (see the QA hook in game.js);
 * nothing here reaches into engine internals directly. */
(function () {
  'use strict';
  const Wren = window.Wren = window.Wren || {};

  Wren.VERSION = '0.18.0';

  Wren.game = function () { return window.__game || null; };
  Wren.ready = function () { return !!window.__game; };

  Wren.el = function (tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  Wren.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  };
  Wren.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  Wren.now = function () { return Date.now(); };
  Wren.fmtTime = function (t) {
    t = Math.max(0, Number(t) || 0);
    const m = Math.floor(t / 60), s = t - m * 60;
    if (m > 0) return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
    return s.toFixed(2) + 's';
  };
  Wren.fmtDate = function (ts) {
    try { return new Date(ts).toLocaleString(); } catch (e) { return ''; }
  };
  Wren.fmtAgo = function (ts) {
    const d = Math.max(0, Date.now() - (Number(ts) || 0)) / 1000;
    if (d < 60) return 'just now';
    if (d < 3600) return Math.floor(d / 60) + 'm ago';
    if (d < 86400) return Math.floor(d / 3600) + 'h ago';
    return Math.floor(d / 86400) + 'd ago';
  };
  Wren.on = function (type, fn) {
    const h = (e) => { try { fn(e.detail || {}); } catch (err) { console.warn('[wren]', type, err); } };
    window.addEventListener('wren:' + type, h);
    return () => window.removeEventListener('wren:' + type, h);
  };
  Wren.emit = function (type, detail) {
    try { window.dispatchEvent(new CustomEvent('wren:' + type, { detail: detail || {} })); } catch (e) { /* ignore */ }
  };
  Wren.uid = function (prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  };
  Wren.playerName = function () {
    try {
      const p = Wren.game() && Wren.game().progress();
      return 'Lantern-keeper' + (p && p.slot != null ? ' ' + (p.slot + 1) : '');
    } catch (e) { return 'Lantern-keeper'; }
  };
  /** Keeper ids are client labels, validated on both sides. */
  Wren.validPlayerId = function (id) {
    return /^[a-z0-9_-]{6,64}$/i.test(String(id == null ? '' : id));
  };
  Wren.playerId = function () {
    let id = null;
    try { id = localStorage.getItem('watsb18:playerId'); } catch (e) { /* private mode */ }
    if (!Wren.validPlayerId(id)) {
      id = Wren.uid('keeper');
      try { localStorage.setItem('watsb18:playerId', id); } catch (e) { /* ignore */ }
    }
    return id;
  };

  /** SpacetimeDB JSON renders identities as 0x-prefixed hex; the module stores
   *  the bare lower-case form (ctx.sender.to_hex()). */
  Wren.normalizeIdentity = function (hex) {
    return String(hex == null ? '' : hex).trim().replace(/^0x/i, '').toLowerCase();
  };
  Wren.validIdentity = function (hex) {
    return /^[0-9a-f]{64}$/.test(Wren.normalizeIdentity(hex));
  };
  Wren.shortIdentity = function (hex) {
    const h = Wren.normalizeIdentity(hex);
    return h ? h.slice(0, 6) + '…' + h.slice(-4) : 'guest';
  };

  /** Merge two save envelopes for SpacetimeDB sync without losing progress.
   *  Monotonic campaign fields (cleared levels, note masks, best score, trial
   *  times, endless best, custom levels) are combined; preferences that cannot
   *  be meaningfully merged (active slot, skin, look, language, music) come
   *  from the newer side (`preferRemote`). Returns a fresh envelope or null. */
  Wren.mergeSaves = function (local, remote, preferRemote) {
    const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    const copy = (v) => { try { return JSON.parse(JSON.stringify(v)); } catch (e) { return null; } };
    const normalizeEnvelope = (d) => {
      if (!isObj(d)) return null;
      if (d.v === 2 && Array.isArray(d.profiles)) return copy(d);
      if (d.v === 1 && (Array.isArray(d.notes) || d.lay === 1 || d.lay === 2)) {
        return { v: 2, slot: 0, profiles: [copy(d), null, null], opts: { shake: true, breadcrumbs: true, lang: 'en' } };
      }
      return null;
    };
    const normalizeProfile = (p) => {
      if (!isObj(p)) return null;
      if (p.lay === 2) return copy(p);
      if (p.lay !== 1 && !Array.isArray(p.notes)) return null;
      const oldAt = [0, 5, 14, 15], notes = new Array(16).fill(0), cleared = new Array(16).fill(false);
      const N = Array.isArray(p.notes) ? p.notes : [], C = Array.isArray(p.cleared) ? p.cleared : [];
      oldAt.forEach((k, j) => {
        if (Number.isInteger(N[j])) notes[k] = N[j] & 7;
        cleared[k] = C[j] === true;
      });
      const q = copy(p);
      q.lay = 2; q.notes = notes; q.cleared = cleared;
      q.unlocked = [0, 5, 10][Wren.clamp(Number.isInteger(p.unlocked) ? p.unlocked : 0, 0, 2)];
      return q;
    };
    const mergeProfile = (left, right) => {
      const A = normalizeProfile(left), B = normalizeProfile(right);
      if (!A) return B || null;
      if (!B) return A;
      const base = preferRemote ? B : A, other = preferRemote ? A : B, out = copy(base);
      out.lay = 2;
      const an = Array.isArray(A.notes) ? A.notes : [], bn = Array.isArray(B.notes) ? B.notes : [];
      const ac = Array.isArray(A.cleared) ? A.cleared : [], bc = Array.isArray(B.cleared) ? B.cleared : [];
      const len = Math.max(16, an.length, bn.length, ac.length, bc.length);
      out.notes = new Array(len).fill(0);
      out.cleared = new Array(len).fill(false);
      for (let i = 0; i < len; i++) {
        out.notes[i] = ((Number(an[i]) || 0) | (Number(bn[i]) || 0)) & 7;
        out.cleared[i] = ac[i] === true || bc[i] === true;
      }
      out.unlocked = Math.max(Number(A.unlocked) || 0, Number(B.unlocked) || 0);
      out.bonusCleared = A.bonusCleared === true || B.bonusCleared === true;
      out.best = Math.max(Number(A.best) || 0, Number(B.best) || 0);
      out.inf = Math.max(Number(A.inf) || 0, Number(B.inf) || 0);

      out.trials = {};
      for (const src of (preferRemote ? [B, A] : [A, B])) {
        const tr = isObj(src.trials) ? src.trials : {};
        for (const k of Object.keys(tr)) {
          const t = tr[k];
          if (!isObj(t) || typeof t.t !== 'number' || !isFinite(t.t) || typeof t.g !== 'string') continue;
          const prev = out.trials[k];
          if (!prev || t.t < prev.t) out.trials[k] = { t: t.t, g: t.g };
        }
      }

      const customs = [], seen = new Set();
      for (const src of [base, other]) {
        for (const doc of (Array.isArray(src.custom) ? src.custom : [])) {
          if (!isObj(doc)) continue;
          const key = typeof doc.name === 'string' && doc.name.trim() ? 'n:' + doc.name : 'j:' + JSON.stringify(doc);
          if (seen.has(key)) continue;
          seen.add(key);
          if (customs.length < 6) customs.push(copy(doc));
        }
      }
      out.custom = customs;
      const stomps = new Set();
      for (const src of [A, B]) for (const k of (Array.isArray(src.stomps) ? src.stomps : [])) if (typeof k === 'string' && /^(en_|pr_)[a-z_]+$/.test(k)) stomps.add(k);
      if (stomps.size) out.stomps = Array.from(stomps).sort();
      else if (Array.isArray(out.stomps)) delete out.stomps;
      if (!isObj(out.look)) out.look = isObj(other.look) ? copy(other.look) : {};
      if (typeof out.bell !== 'string' || !/^(?:b(?:\d|1[0-5])|w[0-3])$/.test(out.bell)) {
        out.bell = typeof other.bell === 'string' && /^(?:b(?:\d|1[0-5])|w[0-3])$/.test(other.bell) ? other.bell : '';
      }
      return out;
    };
    const L = normalizeEnvelope(local), R = normalizeEnvelope(remote);
    if (!L && !R) return null;
    if (!L) return R;
    if (!R) return L;
    const base = preferRemote ? R : L, other = preferRemote ? L : R, out = copy(base);
    out.v = 2;
    out.slot = Wren.clamp(Number.isInteger(base.slot) ? base.slot : Number.isInteger(other.slot) ? other.slot : 0, 0, 2);
    out.profiles = [0, 1, 2].map((k) => mergeProfile(L.profiles[k], R.profiles[k]));
    out.opts = copy(isObj(base.opts) ? base.opts : isObj(other.opts) ? other.opts : {});
    return out;
  };

  /** Server-compatible ranking score (see docs/RANKING.md). The server computes
   *  this itself in submit_stats; this mirror is used for shared-board profiles
   *  and is unit-tested against the same caps. */
  Wren.rankScoreFrom = function (stats) {
    const n = (v, cap) => Math.min(cap, Math.max(0, Math.floor(Number(v) || 0)));
    const cleared = n(stats.levelsCleared, 64);
    const notes = n(stats.notesFound, 10000);
    const shards = n(stats.shardsFound, 10000);
    const best = n(stats.bestScore, 10000000);
    const ta = n(stats.taLevels, 64);
    const full = n(stats.fullGameMs != null ? stats.fullGameMs : stats.fullGameBest, 86400000);
    const replays = n(stats.replays, 1000);
    const ach = n(stats.achievements, 128);
    return cleared * 250 + notes * 40 + shards * 3 + Math.floor(Math.min(best, 200000) / 20) +
      ta * 150 + (full > 0 ? 500 : 0) + Math.min(replays, 12) * 30 + ach * 75;
  };
  Wren.reduceMotion = function () {
    try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  };
  Wren.copy = function (text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    } catch (e) { /* fall through */ }
    try {
      const t = document.createElement('textarea');
      t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
      return Promise.resolve(true);
    } catch (e) { return Promise.reject(e); }
  };
  Wren.toast = function (msg, t) {
    try { if (Wren.game()) { Wren.game().toast(msg, t); return; } } catch (e) { /* ignore */ }
  };

  /** Combined ranking score (see docs/RANKING.md). Pure, so it is testable. */
  Wren.breakdown = function (stats, progress) {
    stats = stats || {};
    const p = progress || {};
    const cleared = (p.cleared || []).filter(Boolean).length || stats.levelsCleared || 0;
    const notes = stats.notesFound || 0;
    const shards = stats.shardsFound || 0;
    const best = Math.min(200000, stats.bestScore || 0);
    const taLevels = stats.taLevels || 0;
    const full = stats.fullGameBest != null;
    const replays = Math.min(12, stats.replays || 0);
    const ach = stats.achievements || 0;
    const parts = [
      ['Levels cleared', cleared * 250],
      ['Silver notes', notes * 40],
      ['Chime shards', shards * 3],
      ['Best score', Math.round(best / 20)],
      ['Time Attack records', taLevels * 150],
      ['Full-game record', full ? 500 : 0],
      ['Replays kept', replays * 30],
      ['Achievements', ach * 75]
    ];
    return { parts, total: parts.reduce((a, x) => a + x[1], 0) };
  };
  Wren.scoreFor = function (stats, progress) { return Wren.breakdown(stats, progress).total; };

  /** True when a finished run is an eligible Time Attack record: a finite
   *  positive time on a campaign level, or a full-game run with level -1. */
  Wren.taEligible = function (entry) {
    if (!entry || typeof entry !== 'object') return false;
    const time = Number(entry.time);
    if (!isFinite(time) || time <= 0 || time > 86400) return false;
    if (entry.mode === 'tafull') return entry.level === -1 || entry.level == null || entry.level === undefined;
    if (entry.mode === 'ta') {
      const level = Number(entry.level);
      return Number.isInteger(level) && level >= 0 && level < 15;
    }
    return false;
  };

  /** Assign competition ranks (ties share the first place) to a time-sorted
   *  Time Attack list. Each row is returned as a copy with `rank` and `tied`.
   *  `offset` is the number of rows on earlier pages, so a page keeps 1-based
   *  global ranks (`offset + i + 1` unless it ties the row above it). */
  Wren.taTieRanks = function (rows, offset) {
    const list = Array.isArray(rows) ? rows : [];
    const base = Math.max(0, Math.floor(Number(offset) || 0));
    const out = [];
    let rank = 0, prev = null;
    for (let i = 0; i < list.length; i++) {
      const row = Object.assign({}, list[i]);
      if (i === 0 || row.time !== prev) { rank = base + i + 1; prev = row.time; }
      row.rank = rank;
      row.tied = false;
      out.push(row);
    }
    for (let i = 0; i < out.length; i++) {
      let j = i + 1;
      while (j < out.length && out[j].time === out[i].time) j++;
      const tied = j - i > 1;
      for (let k = i; k < j; k++) out[k].tied = tied;
      i = j - 1;
    }
    return out;
  };

  /** Replay share-code helpers (base64url JSON). */
  Wren.encodeReplay = function (obj) {
    const s = JSON.stringify(obj);
    let b;
    try { b = btoa(unescape(encodeURIComponent(s))); }
    catch (e) { b = Buffer.from(s, 'utf8').toString('base64'); }
    return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  Wren.decodeReplay = function (code) {
    try {
      const b = String(code).replace(/-/g, '+').replace(/_/g, '/');
      let s;
      try { s = decodeURIComponent(escape(atob(b))); }
      catch (e) { s = Buffer.from(b, 'base64').toString('utf8'); }
      return JSON.parse(s);
    } catch (e) { return null; }
  };

  /** True when `run` beats the stored `best` for the same mode and level.
   *  Timer modes rank on elapsed time; other modes rank on score, with a
   *  faster run breaking ties. A missing best always accepts the run. */
  Wren.replayBetter = function (mode, run, best) {
    if (!run) return false;
    if (!best) return true;
    const t = Number(run.time) || 0, bt = Number(best.time) || 0;
    const s = Number(run.score) || 0, bs = Number(best.score) || 0;
    if (mode === 'ta' || mode === 'tafull') return t < bt - 0.005;
    return s > bs || (s === bs && t < bt - 0.005);
  };

  /** Shared modal shell. Returns {root, body, open, close, setTitle}.
   *  Every feature screen uses this so keyboard users get the same dialog
   *  semantics: labelled heading, focus moved inside on open, Tab wraps
   *  inside the panel, Escape closes the top overlay, and focus returns to
   *  the control that opened it. */
  Wren.focusables = function (root) {
    if (!root) return [];
    const sel = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(root.querySelectorAll(sel)).filter((el) => {
      if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
      if (el.closest && el.closest('[hidden]')) return false;
      return true;
    });
  };
  Wren.makeOverlay = function (id, title) {
    let root = document.getElementById(id);
    if (!root) {
      root = Wren.el('div', 'wrOv');
      root.id = id;
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-modal', 'true');
      const headId = id + 'Title';
      const panel = Wren.el('div', 'wrPanel');
      panel.setAttribute('role', 'document');
      const head = Wren.el('div', 'wrHead');
      const h = Wren.el('h2', 'wrTitle', title || '');
      h.id = headId;
      root.setAttribute('aria-labelledby', headId);
      root.setAttribute('aria-label', title || 'Wren');
      const close = Wren.el('button', 'wrClose', '✕');
      close.type = 'button';
      close.setAttribute('aria-label', 'Close');
      head.append(h, close);
      const body = Wren.el('div', 'wrBody');
      panel.append(head, body);
      root.appendChild(panel);
      document.body.appendChild(root);
      let returnFocus = null;
      const api = {
        root, body, head, titleEl: h,
        setTitle(t) {
          h.textContent = t;
          root.setAttribute('aria-label', t);
          root.setAttribute('aria-labelledby', headId);
        },
        open() {
          try { returnFocus = document.activeElement && document.activeElement.focus ? document.activeElement : null; } catch (e) { returnFocus = null; }
          for (const o of document.querySelectorAll('.wrOv.show')) if (o !== root) o.classList.remove('show');
          root.classList.add('show');
          document.body.classList.add('wrModal');
          setTimeout(() => {
            if (!root.classList.contains('show')) return;
            const f = Wren.focusables(root)[0];
            if (f) { try { f.focus(); } catch (e) { /* ignore */ } }
          }, 30);
          Wren.emit('overlayopen', { id });
        },
        close() {
          const wasOpen = root.classList.contains('show');
          root.classList.remove('show');
          if (!document.querySelector('.wrOv.show')) document.body.classList.remove('wrModal');
          if (wasOpen) Wren.emit('overlayclose', { id });
          if (returnFocus && returnFocus.focus && document.contains(returnFocus)) {
            try { returnFocus.focus(); } catch (e) { /* ignore */ }
          }
          returnFocus = null;
        },
        onClose(fn) { close.addEventListener('click', fn || (() => api.close())); }
      };
      close.addEventListener('click', () => { api.close(); Wren.emit('ui:close', { id }); });
      // Focus trap: keep Tab / Shift+Tab inside the open dialog.
      root.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab' || !root.classList.contains('show')) return;
        const list = Wren.focusables(root);
        if (!list.length) { e.preventDefault(); return; }
        const first = list[0], last = list[list.length - 1], active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || !root.contains(active)) { e.preventDefault(); try { last.focus(); } catch (er) { /* ignore */ } }
        } else if (active === last || !root.contains(active)) {
          e.preventDefault(); try { first.focus(); } catch (er) { /* ignore */ }
        }
      });
      Wren._overlays = Wren._overlays || {};
      Wren._overlays[id] = api;
    } else if (!root.hasAttribute('aria-labelledby')) {
      const h = root.querySelector('.wrTitle');
      if (h) { h.id = id + 'Title'; root.setAttribute('aria-labelledby', h.id); }
    }
    return Wren._overlays[id];
  };
})();
