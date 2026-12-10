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
  Wren.playerId = function () {
    let id = null;
    try { id = localStorage.getItem('watsb18:playerId'); } catch (e) { /* private mode */ }
    if (!id || !/^[a-z0-9-]{8,64}$/i.test(id)) {
      id = Wren.uid('keeper');
      try { localStorage.setItem('watsb18:playerId', id); } catch (e) { /* ignore */ }
    }
    return id;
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

  /** Shared modal shell. Returns {root, body, open, close, setTitle}. */
  Wren.makeOverlay = function (id, title) {
    let root = document.getElementById(id);
    if (!root) {
      root = Wren.el('div', 'wrOv');
      root.id = id;
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-modal', 'true');
      root.setAttribute('aria-label', title || 'Wren');
      const panel = Wren.el('div', 'wrPanel');
      const head = Wren.el('div', 'wrHead');
      const h = Wren.el('h2', 'wrTitle', title || '');
      const close = Wren.el('button', 'wrClose', '✕');
      close.type = 'button';
      close.setAttribute('aria-label', 'Close');
      head.append(h, close);
      const body = Wren.el('div', 'wrBody');
      panel.append(head, body);
      root.appendChild(panel);
      document.body.appendChild(root);
      const api = {
        root, body, head, titleEl: h,
        setTitle(t) { h.textContent = t; root.setAttribute('aria-label', t); },
        open() {
          for (const o of document.querySelectorAll('.wrOv.show')) if (o !== root) o.classList.remove('show');
          root.classList.add('show');
          document.body.classList.add('wrModal');
          setTimeout(() => { const f = root.querySelector('button:not([disabled]), [href], input, select, textarea, [tabindex="0"]'); if (f) f.focus(); }, 30);
          Wren.emit('overlayopen', { id });
        },
        close() {
          root.classList.remove('show');
          if (!document.querySelector('.wrOv.show')) document.body.classList.remove('wrModal');
          Wren.emit('overlayclose', { id });
        },
        onClose(fn) { close.addEventListener('click', fn || (() => api.close())); }
      };
      close.addEventListener('click', () => { api.close(); Wren.emit('ui:close', { id }); });
      Wren._overlays = Wren._overlays || {};
      Wren._overlays[id] = api;
    }
    return Wren._overlays[id];
  };
})();
