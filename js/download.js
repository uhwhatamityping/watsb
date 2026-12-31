/* Standalone-source helper.
 *
 * v0.18.0 splits the game into css/, js/ and data/ folders. The in-game source
 * viewer and the "download the game" button should still hand back a single,
 * self-contained HTML file, so this module rebuilds one at runtime:
 *
 *   1. prefer dist/wren.html (produced by tools/build.js), which is already
 *      self-contained;
 *   2. otherwise fetch every local stylesheet/script referenced by this page and
 *      inline it into a clone of the live document.
 *
 * The result lands in window.__WSRC, which is the hook the engine already uses.
 * Everything is cached, resolved once, and fails quietly: when the fetch fails
 * (for example on a file:// page) the viewer simply shows the page source. */
(function () {
  'use strict';

  if (window.__WREN_SOURCE_READY) return;

  let pending = null;
  let built = null;

  function isLocal(url) {
    if (!url) return false;
    try {
      const u = new URL(url, location.href);
      return u.origin === location.origin;
    } catch (e) { return false; }
  }

  async function fetchText(url) {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url);
    return res.text();
  }

  async function fromDist() {
    try {
      // The built single file already contains every script and style; don't
      // probe for dist/wren.html relative to itself (which 404s under /dist/).
      if (document.querySelector('style[data-from]')) return null;
      const text = await fetchText('dist/wren.html');
      if (text && /<html[\s>]/i.test(text) && text.length > 20000) return text;
    } catch (e) { /* not built, or fetch unavailable */ }
    return null;
  }

  async function inlineLive() {
    const clone = document.documentElement.cloneNode(true);
    // Drop runtime-only state that must not live in a downloaded copy.
    clone.querySelectorAll('.wrOv, .wrReplayBar, .wrTaBar, #wrTitleRow, #wrPauseRow').forEach((n) => n.remove());
    const body = clone.querySelector('body');
    if (body) body.className = '';

    const links = Array.from(clone.querySelectorAll('link[rel=stylesheet]'));
    for (const link of links) {
      const href = link.getAttribute('href');
      if (!isLocal(href)) continue;
      try {
        const css = await fetchText(href);
        const style = document.createElement('style');
        style.textContent = '\n/* ' + href + ' */\n' + css;
        link.replaceWith(style);
      } catch (e) { /* leave the link in place */ }
    }

    // Replace each external script with its text, preserving order.
    const scripts = Array.from(clone.querySelectorAll('script[src]'));
    for (const s of scripts) {
      const src = s.getAttribute('src');
      if (!isLocal(src)) continue;
      try {
        const js = await fetchText(src);
        const inline = document.createElement('script');
        inline.textContent = '\n/* ' + src + ' */\n' + js;
        s.replaceWith(inline);
      } catch (e) { /* leave the src in place */ }
    }

    // The version block and title must still be present.
    return '<!doctype html>\n' + clone.outerHTML;
  }

  async function build() {
    if (built) return built;
    if (pending) return pending;
    pending = (async () => {
      let text = await fromDist();
      if (!text) {
        try { text = await inlineLive(); } catch (e) { text = null; }
      }
      if (text) {
        built = text;
        window.__WSRC = text;
      }
      window.__WREN_SOURCE_READY = built ? Promise.resolve(built) : Promise.reject(new Error('source unavailable'));
      try { window.dispatchEvent(new CustomEvent('wren:source-ready', { detail: { bytes: built ? built.length : 0 } })); } catch (e) { /* ignore */ }
      return built;
    })();
    return pending;
  }

  window.__WREN_BUILD_SOURCE = build;
  window.__WREN_SOURCE_READY = null;

  // Prefetch after the engine has booted so the viewer and download are instant.
  const warm = () => { setTimeout(() => { build().catch(() => {}); }, 800); };
  if (document.readyState === 'complete') warm();
  else window.addEventListener('load', warm, { once: true });
})();
