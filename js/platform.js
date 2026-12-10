/* whimcade-platform-kit v13 */
/* whimcade-platform-kit v13 — the plumbing every Whimcade game needs, done once.
 *
 * Paste this file VERBATIM into an inline <script> right after the flags and
 * tuning boot lines and before the game code (the bundle stays one
 * self-contained file). It holds no game logic and never touches storage or
 * the network; every piece is opt-in and does nothing until the game calls it,
 * except two reports to the arcade page (below): the device report and the
 * error relay (uncaught errors / unhandled rejections, at most 10 per load,
 * capped text, so the play's audit trail shows what broke; decision 0467).
 *
 *   const P = WhimcadePlatform;
 *   P.flag('pause')             // true only when the creator switched that feature on
 *   P.tuned('lives')            // the creator's value when it fits the head tuning
 *                               //   manifest row (type, range, options, max_chars,
 *                               //   #rrggbb), else that row's `default`
 *   P.tuning()                  // { key: P.tuned(key) } for every declared row
 *   P.input                     // 'touch' | 'mouse' | 'hybrid' from ?input= (a hint, never a lock)
 *   P.touchControls(el)         // hidden under ?input=mouse until a real touch arrives; a
 *                               //   thumb held on it never scrolls the page, selects text or
 *                               //   opens the long-press menu (touch-action: none unless the
 *                               //   game's CSS set one)
 *   P.fit(canvas, { width, height, maxDpr: 2, minBudget: 3e5, maxBudget: 4.5e6, onResize })
 *                               // sizes the backing store to its CSS box (or width x height)
 *                               //   under the dpr cap and a pixel budget that follows the
 *                               //   measured frame time (decision 0625): it starts at 1.5e6,
 *                               //   steps x0.7 after two windows averaging over 20 ms and
 *                               //   x1.15 while they stay under 17.5 ms (a 60 fps target),
 *                               //   at most one step per 0.7 s; one frame counts at most
 *                               //   50 ms, so a hitch is not a slow device, and growth after
 *                               //   a drop waits a hold that doubles each time (and halves
 *                               //   after every 20 s of fast frames). Two drops that
 *                               //   buy no frame time (a 30 Hz refresh cap) are undone and
 *                               //   state.capped stops further drops until a fast window or a
 *                               //   resize. Re-applies on
 *                               //   resize and fullscreenchange; returns { w, h, scale, budget }
 *                               //   (live object, also P.fitState). onResize(state) gets the
 *                               //   fit state on every size change (set the WebGL viewport
 *                               //   there); its first call runs after P.fit returns, so read
 *                               //   sizes from that argument. Call P.fit before the game's
 *                               //   first requestAnimationFrame: a step then resizes at the
 *                               //   start of a frame, before the game draws. Hidden-tab and
 *                               //   paused frames are not counted. The canvas gets
 *                               //   touch-action: none (unless the game's CSS set one), so a
 *                               //   swipe or drag on it reaches the game instead of scrolling
 *                               //   the page, and data-whimcade-fit so the self-test sees it
 *   P.fit(canvas, { budget: 1e6 })
 *                               // a set budget is the start AND the floor: frames under
 *                               //   17.5 ms grow it toward maxBudget, never below it; a canvas
 *                               //   the game draws pixelated (CSS image-rendering) holds it
 *   P.fit(canvas, { adaptive: false, budget: 2.5e6 })
 *                               // a fixed budget (v7 and older: every fit without adaptive)
 *                               // In the arcade, when the browser renders with a CPU
 *                               //   rasterizer (SwiftShader, llvmpipe), an adaptive fit
 *                               //   starts at 4e4 pixels drawn pixelated and grows from there.
 *   P.quality                   // 'low' | 'mid' | 'high': how far the adaptive fit had to
 *                               //   back off from the most this device has drawn (its start,
 *                               //   or its peak, up to what the canvas needs at the dpr cap).
 *                               //   'high' until a drop and again once growth wins it back;
 *                               //   'high' with no adaptive fit. Step detail tiers (shadows,
 *                               //   particles, draw distance) by it, never a timer of your own
 *   P.onQuality(fn)             // fn(quality) on every change; returns an unsubscribe
 *   P.fullscreenButton(el)      // click + F key, glyph swap, hidden when the API is missing;
 *                               //   stamps data-whimcade-fullscreen so the self-test finds it
 *   P.orientation               // 'portrait' | 'landscape' — the game's own box, kept live
 *   P.onOrientation(fn)         // fn(orientation) on every change; returns an unsubscribe
 *   P.rotateHint(el, { prefer })
 *                               // shows el (or a plain built-in card when el is null) only
 *                               //   on a touch screen whose shape is not `prefer`
 *                               //   ('portrait' | 'landscape'; default: the head
 *                               //   <meta name="whimcade-orientation"> content); hides it
 *                               //   otherwise. Never blocks play: a tap dismisses it.
 *   P.pause({ button, overlay, onPause, onResume })
 *                               // P / Escape + the button; P.paused, P.setPaused(bool)
 *   P.difficulty(el, { value: 'normal', onPick })
 *                               // an Easy / Normal / Hard picker; P.level
 *   P.highscores(el, { format, title })
 *                               // { add(score) -> true on a new best, best, runs,
 *                               //   snapshot(), restore(snap) } — best + last five
 *   P.tutorial(steps, { el, onStep, onDone, skipLabel })
 *                               // the first-play tutorial: steps are strings or { text,
 *                               //   touch, el } (touch = the wording on a touch screen, el =
 *                               //   the control to highlight). Shows one prompt at a time in
 *                               //   el (or a built-in bottom card) with a 44px Skip button.
 *                               //   Returns { next(), skip(), replay(), state }: call next()
 *                               //   when the player DOES the step; onStep(i), onDone(skipped).
 *                               //   P.tutorialState = { step, total, done } (live object) —
 *                               //   put it in getState().tutorial.
 *   P.post(type, fields)        // window.parent.postMessage({ type, ...fields }, '*')
 *   P.on(type, fn)              // fn(message) for each parent message of that type
 *   P.request(type, fn, { retryMs: 1200 })
 *                               // post { type }, fn(message) once on the reply (or never)
 *
 *   P.health                    // { fps, slow, reported } — the device watch below (read only)
 *   P.kit                       // 13, this file's version (the self-test reads it)
 *
 * The arcade's message types stay in the game's own code — write the literal
 * type string at the call (P.post('<type>', { score: n })). The kit names only
 * its own two reports, which no wiring detector reads: when the game runs inside
 * the arcade it watches its frames and posts 'whimcade:perf' (kind slow-frames |
 * gpu-lost | software-gpu | low-device, once each per load) so the page can tell
 * the player when their device, not the game, is the bottleneck, plus one
 * fps-summary per load (median and 5th-percentile fps of the play); and it posts
 * 'whimcade:error' for an uncaught error or rejection (decision 0467). Nothing
 * to call.
 */
window.WhimcadePlatform = (() => {
  const P = {};
  const framed = window.parent !== window;
  const params = new URLSearchParams(location.search);
  const hint = params.get('input');
  P.input = hint === 'touch' || hint === 'mouse' || hint === 'hybrid' ? hint : 'hybrid';
  P.framed = framed;
  P.kit = 13;

  // ---- flags -------------------------------------------------------------
  P.flags = window.WHIMCADE_FLAGS || Object.freeze({});
  P.flag = (key) => P.flags[key] === true;

  // ---- tuning ------------------------------------------------------------
  let rows = null;
  const manifest = () => {
    if (rows) return rows;
    rows = {};
    const el = document.getElementById('whimcade-tuning');
    if (!el) return rows;
    try {
      const list = JSON.parse(el.textContent || '[]');
      if (Array.isArray(list)) for (const r of list) if (r && typeof r.key === 'string') rows[r.key] = r;
    } catch (e) { /* a broken manifest tunes nothing */ }
    return rows;
  };
  const fits = (r, v) => {
    switch (r.type) {
      case 'number': return typeof v === 'number' && isFinite(v) && v >= r.min && v <= r.max;
      case 'toggle': return typeof v === 'boolean';
      case 'choice': return Array.isArray(r.options) && r.options.indexOf(v) >= 0;
      case 'text': return typeof v === 'string' && v.trim().length > 0 && v.length <= (r.max_chars || 24);
      case 'color': return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
      default: return false;
    }
  };
  P.tuned = (key) => {
    const r = manifest()[key];
    if (!r) return undefined;
    const given = (window.WHIMCADE_TUNING || {})[key];
    return given !== undefined && fits(r, given) ? given : r.default;
  };
  P.tuning = () => {
    const out = {};
    for (const key of Object.keys(manifest())) out[key] = P.tuned(key);
    return out;
  };

  // ---- relays (the game names the type) ------------------------------------
  P.post = (type, fields) => {
    if (!framed) return;
    try { window.parent.postMessage(Object.assign({ type }, fields || {}), '*'); } catch (e) { /* fire-and-forget */ }
  };
  P.on = (type, fn) => {
    const listener = (e) => {
      if (e.source !== window.parent) return;
      const m = e.data;
      if (!m || typeof m !== 'object' || m.type !== type) return;
      try { fn(m); } catch (err) { console.warn(err); }
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  };
  P.request = (type, fn, opts) => {
    let answered = false;
    const off = P.on(type, (m) => { if (answered) return; answered = true; off(); fn(m); });
    P.post(type);
    const retryMs = opts && opts.retryMs != null ? opts.retryMs : 1200;
    if (retryMs > 0) setTimeout(() => { if (!answered) P.post(type); }, retryMs);
    return off;
  };

  // ---- error relay (decision 0467) --------------------------------------------
  // The page cannot see inside a cross-origin sandboxed frame, so the kit
  // reports what the game never caught. Telemetry only: it changes nothing in
  // the game, and a failure to post is ignored.
  if (framed) {
    let reported = 0;
    const cut = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);
    const whole = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
    const report = (origin, message, source, line, col, stack) => {
      if (reported >= 10) return;
      reported += 1;
      P.post('whimcade:error', {
        origin, message: cut(message, 500) || '', source: cut(source, 300),
        line: whole(line), col: whole(col), stack: cut(stack, 2048),
      });
    };
    window.addEventListener('error', (e) => {
      // Resource load failures do not bubble to window; runtime errors do.
      report('error', e.message, e.filename, e.lineno, e.colno, e.error && e.error.stack);
    });
    window.addEventListener('unhandledrejection', (e) => {
      const r = e.reason;
      let text = '';
      try { text = r && r.message ? r.message : String(r); } catch (err) { text = 'unprintable rejection'; }
      report('unhandledrejection', text, null, null, null, r && r.stack);
    });
  }

  // ---- input hint ----------------------------------------------------------
  const touchEls = [];
  let touched = false;
  const showTouch = () => { touched = true; for (const el of touchEls) el.style.display = ''; };
  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !touched) showTouch(); }, true);
  window.addEventListener('touchstart', () => { if (!touched) showTouch(); }, { capture: true, passive: true });
  // A held or dragged thumb belongs to the game: without touch-action the
  // browser pans the arcade page and cancels the pointer mid-gesture. A value
  // the game's own CSS chose is kept.
  const keepGesture = (el) => {
    const v = getComputedStyle(el).touchAction;
    if (!v || v === 'auto') el.style.touchAction = 'none';
  };
  P.touchControls = (el) => {
    touchEls.push(el);
    keepGesture(el);
    el.style.userSelect = el.style.webkitUserSelect = 'none';
    el.style.webkitTouchCallout = 'none';
    if (P.input === 'mouse' && !touched) el.style.display = 'none';
    return el;
  };

  // ---- canvas fit -----------------------------------------------------------
  const fitted = [];
  const applyFit = (f, stepped) => {
    const box = f.canvas.getBoundingClientRect();
    const cssW = f.opts.width || Math.max(1, Math.round(box.width || f.canvas.clientWidth || innerWidth));
    const cssH = f.opts.height || Math.max(1, Math.round(box.height || f.canvas.clientHeight || innerHeight));
    let scale = Math.min(window.devicePixelRatio || 1, f.opts.maxDpr || 2);
    const budget = f.state.budget;
    if (cssW * cssH * scale * scale > budget) scale = Math.sqrt(budget / (cssW * cssH));
    const w = Math.max(1, Math.floor(cssW * scale));
    const h = Math.max(1, Math.floor(cssH * scale));
    // A budget step that leaves the size alone (the dpr cap already binds) is not a resize.
    if (stepped && f.canvas.width === w && f.canvas.height === h) return;
    if (f.canvas.width !== w) f.canvas.width = w;
    if (f.canvas.height !== h) f.canvas.height = h;
    Object.assign(f.state, { w, h, scale, cssW, cssH });
    if (f.ready) resized(f);
  };
  // A throwing game callback must not take the kit's resize path down.
  const resized = (f) => {
    if (!f.opts.onResize) return;
    try { f.opts.onResize(f.state); } catch (err) { console.warn(err); }
  };
  const refit = () => {
    trial = null;
    if (capped) setCapped(false);
    for (const f of fitted) applyFit(f, false);
    rate();
  };
  window.addEventListener('resize', refit);
  document.addEventListener('fullscreenchange', () => requestAnimationFrame(refit));

  // Adaptive budget (decision 0625): one rAF watcher for every adaptive fit.
  // It sees the same frames the game draws; a gap over 1 s (a stall, a hidden
  // tab) restarts the window instead of reading as one slow frame. Frames
  // count at most 50 ms each, a drop needs two slow windows in a row, and
  // growth after a drop waits a hold that doubles on every drop (2 s .. 32 s),
  // so a device on the edge settles instead of flickering between sizes.
  // A drop has to buy frame time (0625, 2026-10-24 amendment): when two drops
  // in a row leave the raw frame time within 10% of what it was before them,
  // the frames are held by a refresh cap (Safari's 30 Hz cross-origin iframe,
  // Low Power Mode), not by pixels, so the budgets go back and no fit shrinks
  // again (state.capped) until a fast window or a resize. Every 20 s of fast
  // windows halves the hold, so drops early in a play do not slow growth for
  // the rest of it.
  const adaptive = [];
  let win = { ms: 0, raw: 0, n: 0 };
  let trial = null;
  let capped = false;
  const setCapped = (on) => { capped = on; for (const f of adaptive) f.state.capped = on; };
  let lastT = 0;
  let lastStep = 0;
  let slowWins = 0;
  let hold = 0;
  let holdUntil = 0;
  let fastSince = 0;
  // The shared detail tier (decision 0726): the largest adaptive fit's budget
  // against the most it has drawn (its start or peak, at most what its canvas
  // needs at the dpr cap). One x0.7 drop is 'mid', three are 'low'; growth back
  // to within 15% is 'high' again. Low climbs back at 0.45 so it does not flap.
  P.quality = 'high';
  const qualityFns = [];
  const rate = () => {
    let f = null;
    for (const g of adaptive) {
      g.peak = Math.max(g.peak, g.state.budget);
      if (!f || g.state.budget > f.state.budget) f = g;
    }
    if (!f) return;
    const cap = Math.min(window.devicePixelRatio || 1, f.opts.maxDpr || 2);
    const ref = Math.min(f.peak, f.max, Math.max(f.min, f.state.cssW * f.state.cssH * cap * cap));
    const r = f.state.budget / ref;
    const q = r >= 0.85 ? 'high' : r >= (P.quality === 'low' ? 0.45 : 0.4) ? 'mid' : 'low';
    if (q === P.quality) return;
    P.quality = q;
    for (const fn of qualityFns.slice()) { try { fn(q); } catch (err) { console.warn(err); } }
  };
  P.onQuality = (fn) => {
    qualityFns.push(fn);
    return () => { const i = qualityFns.indexOf(fn); if (i >= 0) qualityFns.splice(i, 1); };
  };
  // A canvas the game draws chunky on purpose keeps the budget it set.
  const pixelated = (canvas) => /pixelated|crisp-edges/.test(getComputedStyle(canvas).imageRendering || '');
  const watch = (now) => {
    const dt = lastT ? now - lastT : 0;
    lastT = now;
    if (document.hidden || P.paused || dt <= 0 || dt > 1000) {
      win = { ms: 0, raw: 0, n: 0 };
      if (dt > 1000) { lastStep = now; slowWins = 0; }
    } else {
      win.ms += Math.min(dt, 50); win.raw += dt; win.n += 1;
      if (win.n >= 3 && now - lastStep >= 700) {
        const mean = win.ms / win.n;
        const raw = win.raw / win.n;
        win = { ms: 0, raw: 0, n: 0 };
        lastStep = now;
        if (mean < 17.5) {
          trial = null;
          if (capped) setCapped(false);
          if (!fastSince) fastSince = now;
          else if (hold && now - fastSince >= 20000) {
            hold = hold > 2000 ? hold / 2 : 0;
            holdUntil = Math.min(holdUntil, now + hold);
            fastSince = now;
          }
        } else fastSince = 0;
        // The window after a drop judges it against the frame time before the first one.
        if (trial && trial.judge) {
          trial.judge = false;
          if (raw <= trial.ref * 0.9) trial = null;
          else if (trial.steps >= 2) {
            for (const [f, budget] of trial.snap) { f.state.budget = budget; applyFit(f, true); }
            trial = null;
            slowWins = 0;
            setCapped(true);
            rate();
          }
        }
        slowWins = mean > 20 ? slowWins + 1 : 0;
        const factor = slowWins >= 2 && !capped ? 0.7 : mean < 17.5 && now >= holdUntil ? 1.15 : 1;
        if (factor < 1) {
          slowWins = 0;
          hold = Math.min(32000, hold ? hold * 2 : 2000);
          holdUntil = now + hold;
          if (!trial) trial = { ref: raw, snap: adaptive.map((f) => [f, f.state.budget]), steps: 0, judge: false };
        }
        let moved = false;
        if (factor !== 1) {
          for (const f of adaptive) {
            // Growth stops at what the dpr cap needs, so a later shrink bites at once.
            const cap = Math.min(window.devicePixelRatio || 1, f.opts.maxDpr || 2);
            const need = f.state.cssW * f.state.cssH * cap * cap;
            let top = factor > 1 ? Math.min(f.max, Math.max(need, f.state.budget)) : f.max;
            if (factor > 1 && f.keep && pixelated(f.canvas)) top = Math.min(top, Math.max(f.keep, f.state.budget));
            const next = Math.min(top, Math.max(f.min, f.state.budget * factor));
            if (next === f.state.budget) continue;
            f.state.budget = next;
            moved = true;
            applyFit(f, true);
          }
        }
        // A drop that moved no fit (each at its floor) is not judged.
        if (factor < 1 && trial) {
          if (moved) { trial.steps += 1; trial.judge = true; } else if (!trial.steps) trial = null;
        }
        if (moved) rate();
      }
    }
    requestAnimationFrame(watch);
  };
  // In the arcade, a CPU rasterizer (the renderer string of a throwaway WebGL
  // context, read once) starts adaptive fits small and pixelated, as Vanta
  // Clash does by hand. Outside the arcade (the builder's lab, its screenshots)
  // nothing changes. The raw getContext keeps the device watch below from
  // counting the probe context as the game's.
  const rawGetContext = HTMLCanvasElement.prototype.getContext;
  let softGpu = null;
  const isSoftGpu = () => {
    if (softGpu !== null) return softGpu;
    softGpu = false;
    if (!framed) return softGpu;
    try {
      const gl = rawGetContext.call(document.createElement('canvas'), 'webgl');
      if (gl) {
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
        softGpu = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
        const lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      }
    } catch (e) { /* unknown: no tier */ }
    return softGpu;
  };
  P.fit = (canvas, opts) => {
    opts = opts || {};
    const on = opts.adaptive !== false;
    const f = { canvas, opts, state: { w: 0, h: 0, scale: 1, cssW: 0, cssH: 0, budget: 0, adaptive: on, capped: false } };
    if (on) {
      // v7 games that set a fixed budget keep it as their start and floor.
      const set = opts.adaptive === undefined && opts.budget > 0 ? opts.budget : 0;
      f.min = opts.minBudget || set || 3e5;
      // The ceiling sits above a 1440p window or the fold frame at 150% (decision 0725):
      // growth still needs frames under 17.5 ms, so only a fast device reaches it.
      f.max = Math.max(f.min, opts.maxBudget || 4.5e6);
      f.keep = set;
      f.state.budget = Math.min(f.max, Math.max(f.min, opts.budget || 1.5e6));
      // A CPU rasterizer's small start is a drop from the usual one, so it rates 'low'.
      f.peak = f.state.budget;
      if (isSoftGpu()) {
        f.min = Math.min(f.min, 1.5e4);
        f.state.budget = Math.min(f.state.budget, 4e4);
        if (!/pixelated|crisp-edges/.test(getComputedStyle(canvas).imageRendering || '')) canvas.style.imageRendering = 'pixelated';
      }
      if (!adaptive.length) requestAnimationFrame((t) => { lastT = t; lastStep = t; requestAnimationFrame(watch); });
      adaptive.push(f);
    } else {
      f.state.budget = opts.budget || 2.5e6;
    }
    fitted.push(f);
    keepGesture(canvas);
    canvas.setAttribute('data-whimcade-fit', '');
    // The backing store is sized now, before the caller's first draw; the first
    // onResize waits for a microtask so `const fit = P.fit(c, { onResize })` is
    // assigned when it runs (still before the next frame). Later calls are synchronous.
    applyFit(f, false);
    queueMicrotask(() => { f.ready = true; resized(f); });
    rate();
    P.fitState = f.state;
    return f.state;
  };
  P.refit = refit;

  // ---- orientation ----------------------------------------------------------
  // The game's own box decides, not the device: a phone held sideways in a
  // portrait-shaped arcade frame is still a portrait game box.
  const shape = () => (innerWidth > innerHeight ? 'landscape' : 'portrait');
  P.orientation = shape();
  const turners = [];
  const turned = () => {
    const now = shape();
    if (now === P.orientation) return;
    P.orientation = now;
    for (const fn of turners.slice()) { try { fn(now); } catch (err) { console.warn(err); } }
  };
  window.addEventListener('resize', turned);
  if (window.screen && screen.orientation && screen.orientation.addEventListener) {
    screen.orientation.addEventListener('change', () => requestAnimationFrame(() => { turned(); refit(); }));
  }
  P.onOrientation = (fn) => {
    turners.push(fn);
    return () => { const i = turners.indexOf(fn); if (i >= 0) turners.splice(i, 1); };
  };
  const declared = () => {
    const m = document.querySelector('meta[name="whimcade-orientation"]');
    const v = m && (m.getAttribute('content') || '').trim();
    return v === 'portrait' || v === 'landscape' ? v : null;
  };
  const coarse = () => P.input === 'touch' || touched ||
    !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  P.rotateHint = (el, opts) => {
    const prefer = (opts && opts.prefer) || declared();
    if (!el) {
      el = document.createElement('div');
      el.setAttribute('role', 'status');
      el.textContent = 'Rotate your phone to ' + (prefer || 'portrait') + ' for the best view (tap to dismiss)';
      el.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:99;' +
        'max-width:80%;padding:14px 18px;border-radius:12px;background:rgba(0,0,0,.82);color:#fff;' +
        'font:600 16px/1.35 system-ui,sans-serif;text-align:center';
      document.body.appendChild(el);
    }
    let dismissed = false;
    const show = () => {
      el.style.display = !dismissed && prefer && coarse() && P.orientation !== prefer ? '' : 'none';
    };
    el.addEventListener('click', (e) => { e.stopPropagation(); dismissed = true; show(); });
    P.onOrientation(show);
    show();
    return el;
  };

  // ---- fullscreen -----------------------------------------------------------
  const root = document.documentElement;
  const fsAvailable = () => !!(root.requestFullscreen && document.fullscreenEnabled !== false);
  const fsToggle = () => {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else root.requestFullscreen().catch(() => {});
    } catch (e) { /* refused outside a gesture */ }
  };
  P.fullscreenButton = (el) => {
    if (!fsAvailable()) { el.style.display = 'none'; return el; }
    el.dataset.whimcadeFullscreen = ''; // the self-test finds it however the game relabels it
    const glyph = () => { el.textContent = document.fullscreenElement ? '⤢' : '⛶'; el.setAttribute('aria-label', document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'); };
    el.addEventListener('click', (e) => { e.stopPropagation(); fsToggle(); });
    window.addEventListener('keydown', (e) => { if ((e.key === 'f' || e.key === 'F') && !e.repeat && !e.ctrlKey && !e.metaKey) fsToggle(); });
    document.addEventListener('fullscreenchange', glyph);
    glyph();
    return el;
  };

  // ---- pause ----------------------------------------------------------------
  P.paused = false;
  let pauseOpts = null;
  P.setPaused = (on) => {
    on = !!on;
    if (!pauseOpts || on === P.paused) return P.paused;
    P.paused = on;
    if (pauseOpts.overlay) pauseOpts.overlay.style.display = on ? '' : 'none';
    if (pauseOpts.button) pauseOpts.button.setAttribute('aria-pressed', on ? 'true' : 'false');
    const cb = on ? pauseOpts.onPause : pauseOpts.onResume;
    if (cb) cb();
    return P.paused;
  };
  P.pause = (opts) => {
    pauseOpts = opts || {};
    if (pauseOpts.overlay) pauseOpts.overlay.style.display = 'none';
    if (pauseOpts.button) pauseOpts.button.addEventListener('click', (e) => { e.stopPropagation(); P.setPaused(!P.paused); });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.key === 'p' || e.key === 'P') P.setPaused(!P.paused);
      else if (e.key === 'Escape' && P.paused) P.setPaused(false);
      else if (e.key === 'Escape') P.setPaused(true);
    });
    return P;
  };

  // ---- difficulty -------------------------------------------------------------
  const LEVELS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']];
  P.level = 'normal';
  P.difficulty = (el, opts) => {
    opts = opts || {};
    P.level = opts.value || 'normal';
    el.innerHTML = '';
    const buttons = LEVELS.map(([key, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.dataset.level = key;
      b.addEventListener('click', (e) => { e.stopPropagation(); pick(key); });
      el.appendChild(b);
      return b;
    });
    const mark = () => { for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.level === P.level ? 'true' : 'false'); };
    const pick = (key) => { P.level = key; mark(); if (opts.onPick) opts.onPick(key); };
    mark();
    return { pick, get value() { return P.level; } };
  };

  // ---- highscores ---------------------------------------------------------------
  P.highscores = (el, opts) => {
    opts = opts || {};
    const format = opts.format || ((n) => String(Math.round(n)));
    const board = { best: null, runs: [] };
    const render = (fresh) => {
      if (!el) return;
      el.innerHTML = '';
      const head = document.createElement('div');
      head.textContent = (opts.title || 'Best') + ': ' + (board.best == null ? '—' : format(board.best)) + (fresh ? '  ★ New best!' : '');
      el.appendChild(head);
      if (board.runs.length) {
        const list = document.createElement('div');
        list.textContent = 'Last runs: ' + board.runs.map(format).join(' · ');
        el.appendChild(list);
      }
    };
    board.add = (score) => {
      if (typeof score !== 'number' || !isFinite(score)) return false;
      const fresh = board.best == null || score > board.best;
      if (fresh) board.best = score;
      board.runs.unshift(score);
      board.runs.length = Math.min(board.runs.length, 5);
      render(fresh);
      return fresh;
    };
    board.snapshot = () => ({ best: board.best, runs: board.runs.slice() });
    board.restore = (snap) => {
      if (!snap || typeof snap !== 'object') return;
      if (typeof snap.best === 'number' && isFinite(snap.best)) board.best = snap.best;
      if (Array.isArray(snap.runs)) board.runs = snap.runs.filter((n) => typeof n === 'number' && isFinite(n)).slice(0, 5);
      render(false);
    };
    render(false);
    return board;
  };

  // ---- tutorial -----------------------------------------------------------------
  P.tutorialState = { step: 0, total: 0, done: true };
  P.tutorial = (steps, opts) => {
    opts = opts || {};
    steps = (steps || []).map((s) => (typeof s === 'string' ? { text: s } : s || { text: '' }));
    const state = P.tutorialState;
    state.step = 0; state.total = steps.length; state.done = steps.length === 0;
    let box = opts.el;
    if (!box) {
      box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);max-width:min(92vw,420px);'
        + 'z-index:2147483000;display:flex;gap:10px;align-items:center;padding:8px 10px 8px 14px;border-radius:12px;'
        + 'background:rgba(10,12,24,.88);color:#fff;font:600 15px/1.3 system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.4)';
      document.body.appendChild(box);
    }
    box.innerHTML = '';
    const label = document.createElement('span');
    label.style.flex = '1';
    const count = document.createElement('small');
    count.style.cssText = 'opacity:.7;white-space:nowrap';
    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.textContent = opts.skipLabel || 'Skip';
    skipBtn.style.cssText = 'min-width:44px;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(255,255,255,.4);'
      + 'background:transparent;color:inherit;font:inherit;cursor:pointer';
    box.append(label, count, skipBtn);
    let lit = null;
    const light = (el) => {
      if (lit) { lit.style.outline = lit.__wcOutline || ''; lit = null; }
      if (el && el.style) { el.__wcOutline = el.style.outline; el.style.outline = '3px solid #ffd54a'; lit = el; }
    };
    const show = () => {
      if (state.done) { box.style.display = 'none'; light(null); return; }
      const s = steps[state.step];
      label.textContent = ((P.input === 'touch' || touched) && s.touch) || s.text || '';
      count.textContent = (state.step + 1) + '/' + state.total;
      box.style.display = opts.el ? '' : 'flex';
      light(s.el);
      if (opts.onStep) opts.onStep(state.step);
    };
    const finish = (skipped) => {
      if (state.done) return;
      state.done = true;
      show();
      if (opts.onDone) opts.onDone(skipped);
    };
    const t = {
      state,
      next() { if (state.done) return state; if (state.step + 1 >= state.total) finish(false); else { state.step++; show(); } return state; },
      skip() { finish(true); return state; },
      replay() { state.step = 0; state.done = state.total === 0; show(); return state; },
    };
    skipBtn.addEventListener('click', (e) => { e.stopPropagation(); t.skip(); });
    skipBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    show();
    return t;
  };

  // ---- device health (decision 0466) -----------------------------------------
  // Only when framed (the arcade page listens; the builder self-test does not).
  // A frame cadence averaging under slowFps for sustainSeconds of visible,
  // unpaused play is reported once, with what the player's device looks like;
  // a hidden tab, a pause or a >1 s stall restarts the streak. ?perf=<fps>,<s>
  // carries the arcade's thresholds; a third value, the seconds of measured
  // play behind the fps-summary (decision 0659).
  P.health = { fps: null, slow: false, reported: {} };
  if (framed) {
    const perf = (params.get('perf') || '').split(',').map(Number);
    const slowMs = 1000 / (perf[0] >= 5 && perf[0] <= 60 ? perf[0] : 20);
    const sustainMs = (perf[1] >= 2 && perf[1] <= 60 ? perf[1] : 5) * 1000;
    const nav = window.navigator || {};
    const device = () => {
      let canvas = null;
      for (const c of document.querySelectorAll('canvas')) {
        if (!canvas || c.width * c.height > canvas.width * canvas.height) canvas = c;
      }
      return {
        dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
        w: canvas ? canvas.width : 0, h: canvas ? canvas.height : 0,
        mem: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
        cores: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
      };
    };
    let renderer = null;
    const report = (kind, fields) => {
      if (P.health.reported[kind]) return;
      P.health.reported[kind] = true;
      P.post('whimcade:perf', Object.assign({ kind, renderer }, device(), fields || {}));
    };
    // WebGL: the renderer string names a CPU rasterizer, and a lost context is
    // the GPU (or its driver) giving up. Hooked before the game's code runs.
    // A loss the game asked for (WEBGL_lose_context.loseContext(), e.g. on a
    // throwaway renderer probe) or one on a canvas that is not on the page is
    // not the device giving up, so neither is reported.
    const getContext = HTMLCanvasElement.prototype.getContext;
    const seen = new WeakSet();
    const markLoseContext = (ctx, onLose) => {
      const getExtension = ctx.getExtension;
      ctx.getExtension = function (name) {
        const ext = getExtension.apply(this, arguments);
        if (ext && /^webgl_lose_context$/i.test(String(name)) && !ext.loseContext.whimcade) {
          const lose = ext.loseContext;
          ext.loseContext = function () { onLose(); return lose.apply(this, arguments); };
          ext.loseContext.whimcade = true;
        }
        return ext;
      };
    };
    HTMLCanvasElement.prototype.getContext = function (type) {
      const ctx = getContext.apply(this, arguments);
      if (ctx && /webgl/i.test(String(type)) && !seen.has(this)) {
        seen.add(this);
        let meant = false;
        try { markLoseContext(ctx, () => { meant = true; }); } catch (e) { /* every loss counts */ }
        this.addEventListener('webglcontextlost', () => {
          if (meant) meant = false;
          else if (this.isConnected) report('gpu-lost');
        });
        try {
          const info = ctx.getExtension('WEBGL_debug_renderer_info');
          const name = String(ctx.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : ctx.RENDERER) || '');
          if (name) renderer = name.slice(0, 120);
          if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) report('software-gpu');
        } catch (e) { /* the renderer stays unknown */ }
      }
      return ctx;
    };
    const d = device();
    if ((d.mem !== null && d.mem <= 2) || (d.cores !== null && d.cores <= 2)) {
      setTimeout(() => report('low-device'), 0);
    }
    // Per-play smoothness (decision 0659): one fps-summary per load after
    // summaryMs of measured play, or sooner when the tab hides with at least
    // 5 s measured, so 25-45 fps choppiness that never trips slow-frames is
    // still read. Median and 5th-percentile fps over the same visible,
    // unpaused frames, how much was measured, and the largest adaptive fit's
    // budget and headroom facts (null when no fit adapts).
    const summaryMs = (perf[2] >= 5 && perf[2] <= 600 ? perf[2] : 30) * 1000;
    const frames = [];
    let measuredMs = 0;
    const summarize = () => {
      if (P.health.reported['fps-summary'] || measuredMs < 5000) return;
      const sorted = frames.slice().sort((a, b) => a - b);
      const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
      let fit = null;
      for (const f of adaptive) if (!fit || f.state.budget > fit.state.budget) fit = f;
      const budget = fit ? fit.state.budget : null;
      report('fps-summary', {
        fps: Math.round(10000 / at(0.5)) / 10,
        p5_fps: Math.round(10000 / at(0.95)) / 10,
        frames: sorted.length,
        secs: Math.round(measuredMs / 100) / 10,
        budget: budget === null ? null : Math.round(budget),
        // Headroom (kit v11): the fit's CSS box, its floor, ceiling and dpr
        // cap, and whether a refresh cap held it, so the arcade can tell a
        // fast play that reached its device's resolution from one a ceiling
        // or the controller held below it.
        css_w: fit ? fit.state.cssW : null,
        css_h: fit ? fit.state.cssH : null,
        fit_min: fit ? Math.round(fit.min) : null,
        fit_max: fit ? Math.round(fit.max) : null,
        fit_dpr: fit ? fit.opts.maxDpr || 2 : null,
        capped: fit ? fit.state.capped : null,
      });
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) summarize(); });
    window.addEventListener('pagehide', summarize);
    let streak = [];
    let streakMs = 0;
    let prev = 0;
    const health = (now) => {
      const dt = prev ? now - prev : 0;
      prev = now;
      if (document.hidden || P.paused || dt <= 0 || dt > 1000) {
        streak = []; streakMs = 0;
      } else {
        streak.push(dt); streakMs += dt;
        if (streak.length > 600) streakMs -= streak.shift();
        if (!P.health.reported['fps-summary']) {
          frames.push(dt); measuredMs += dt;
          if (measuredMs >= summaryMs) summarize();
        }
        const mean = streakMs / streak.length;
        P.health.fps = Math.round(1000 / mean);
        // A fast second clears the streak; only a sustained slow run counts.
        if (streak.length >= 10 && mean <= slowMs && streakMs >= 1000) { streak = []; streakMs = 0; }
        else if (streakMs >= sustainMs && mean > slowMs) {
          P.health.slow = true;
          const sorted = streak.slice().sort((a, b) => a - b);
          // t (seconds since load) and the JS heap (Chrome only) tell a game that
          // slows over minutes of play from a slow device (decision 0472).
          const mem = window.performance && window.performance.memory;
          report('slow-frames', {
            fps: Math.round(10000 / mean) / 10,
            p95_ms: Math.round(sorted[Math.floor(sorted.length * 0.95)] * 10) / 10,
            t: Math.round(now / 1000),
            heap_mb: mem && mem.usedJSHeapSize ? Math.round(mem.usedJSHeapSize / 104857.6) / 10 : null,
          });
        }
      }
      requestAnimationFrame(health);
    };
    requestAnimationFrame(health);
  }

  return P;
})();

