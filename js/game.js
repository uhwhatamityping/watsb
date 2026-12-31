(() => {
'use strict';
const P = WhimcadePlatform, FLAGS = P.flags, TUNE = P.tuning();
const $ = (id) => document.getElementById(id);
const T = 32, ROWS = 18, LH = ROWS * T, EXTRA = 12, GRAV = 2200, JUMPV = 720, MAXFALL = 900;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; };
const hexRgba = (hex, a) => { const h = String(hex || '#ffffff').replace('#', ''); const r = parseInt(h.slice(0, 2), 16) || 255, g = parseInt(h.slice(2, 4), 16) || 255, b = parseInt(h.slice(4, 6), 16) || 255; return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; };

// ================= game data (js/data/*) =================
const { STORY, SPEAKER, ICE, WORLDS, LEVELS, BELL_COLORS, BELL_WORLD_COLORS } = window.WREN_DATA;

const LV_MAIN = 15, NLV = LEVELS.length;
const ORIG_MEDALS = { 0: [55, 75, 100], 5: [65, 85, 115], 14: [85, 110, 150], 15: [40, 55, 75] };
const PAR_MEDALS = LEVELS.map((L, i) => ORIG_MEDALS[i] || [Math.round(L.par * 0.5), Math.round(L.par * 0.68), Math.round(L.par * 0.9)]);
const lvCode = (i) => (runMode === 'endless' && i === li && INF ? '\u221e' + (INF.n + 1) : i >= LV_MAIN ? 'Bonus' : Math.floor(i / 5) + 1 + '-' + (i % 5 + 1));
const lvName = (i) => tr(runMode === 'endless' && i === li && INF ? INF.def.name : LEVELS[i] ? LEVELS[i].name : '');

// ================= state =================
let fitState = null, VW = 864, VH = 576;
const cv = $('c'), ctx = cv.getContext('2d');
const rainCv = $('coinRain'), rainCtx = rainCv ? rainCv.getContext('2d') : null;
const buf = document.createElement('canvas'), bx = buf.getContext('2d');
const IMG = {}, FLIP = {}, GHOSTI = {};
let assetsReady = false;
let lv = null, world = 0, li = 0, state = 'boot', runMode = 'story';
// Authoritative run recording: one input bitmask per fixed 60 Hz tick.
let RUN = null;
const RUN_MODES = { story: 1, ta: 1, tafull: 1, trial: 1, endless: 1, custom: 1 };
function runBegin() {
  runSubmit();
  if (!RUN_MODES[runMode] || !window.WrenNet || typeof window.WrenNet.startRun !== 'function' || !lv) { RUN = null; return; }
  const level = runMode === 'tafull' ? -1 : li;
  const id = 'run_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  RUN = { id, mode: runMode, level, inputs: [], sent: false };
  try {
    window.WrenNet.startRun(id, runMode, level).then((r) => {
      if (r && !r.ok && RUN && RUN.id === id) { RUN.failed = r.error || 'Could not start run'; }
    }).catch(() => {});
  } catch (e) { /* keep predicting locally; submit will report */ }
}
function runTick() {
  if (!RUN || RUN.sent) return;
  if (state !== 'play' && state !== 'ring' && state !== 'dying' && state !== 'story') return;
  const mask = (inp.left ? 1 : 0) | (inp.right ? 2 : 0) | (inp.jump ? 4 : 0) | (inp.down ? 8 : 0);
  RUN.inputs.push(mask);
}
function runSubmit() {
  if (!RUN || RUN.sent) return;
  const rec = RUN;
  RUN = null;
  if (!rec.inputs.length || !window.WrenNet || typeof window.WrenNet.submitRun !== 'function') return;
  rec.sent = true;
  Promise.resolve(window.WrenNet.submitRun(rec.id, rec.inputs)).then((r) => {
    if (r && r.ok && r.result) {
      try { window.dispatchEvent(new CustomEvent('wren:runverified', { detail: r.result })); } catch (e) { /* no listeners */ }
    }
  }).catch(() => {});
}
let camX = 0, camY = 0, shake = 0, gameTime = 0, timeScale = 1;
let score = 0, levelStartScore = 0, lives = 3, hearts = 3, levelTime = 0, checkpoint = null, lvToast = 0, ringT = 0, dyingT = 0, deathCount = 0;
let enemiesStomped = 0, signNear = -1, signShown = -1, loreNear = -1, musicIntensity = 0.5, intensityTimer = 0;
let atlas = null, skyC = null, hazeC = null, vigC = null, cacheKey = '';
// v0.18.0: replay playback (a recording is played back over its own level)
let REPLAY = null, replayT = 0, replayFrame = 0, replayPick = 0, replayDone = false;
let glowC = null, glowB = null, glowR = null, shadowC = null, auroraC = null;
const bellGlows = new Map();
// Lantern echo: the key of the last bell rung ('b0'..'b15' or 'w0'..'w3' for custom levels).
let lastBell = '';
let unlocked = 0, bonusCleared = false, noteMasks = new Array(NLV).fill(0), bestScore = 0, cleared = new Array(NLV).fill(false);
let stompKeys = new Set(); // enemy types stomped in gameplay; unlocks their Music maker voices
// wardrobe: paid cosmetic dyes (whimcade-extras), worn per slot
const LOOKS = [
  { key: 'cloak_ember', slot: 'cloak', name: 'Ember cloak', sw: '#c8402a', h: 6, s: 0.72, lk: 1.0, lb: 0.0 },
  { key: 'cloak_midnight', slot: 'cloak', name: 'Midnight cloak', sw: '#2c3f8a', h: 226, s: 0.55, lk: 0.85, lb: -0.02 },
  { key: 'cloak_snow', slot: 'cloak', name: 'Snowdrift cloak', sw: '#e8eef5', h: 205, s: 0.2, lk: 0.55, lb: 0.42 },
  { key: 'lantern_jade', slot: 'lantern', name: 'Jade lantern flame', sw: '#6dffa0', fh: 140, glow: 'rgba(110,255,160,0.8)' },
  { key: 'lantern_rose', slot: 'lantern', name: 'Rose lantern flame', sw: '#ff7ac8', fh: 325, glow: 'rgba(255,120,200,0.8)' },
  { key: 'cloak_sunflower', slot: 'cloak', name: 'Sunflower cloak', sw: '#e8b52a', h: 44, s: 0.78, lk: 1.05, lb: 0.04 },
  { key: 'cloak_violet', slot: 'cloak', name: 'Violet cloak', sw: '#7a4ad8', h: 262, s: 0.6, lk: 0.95, lb: 0.0 },
  { key: 'cloak_ocean', slot: 'cloak', name: 'Ocean cloak', sw: '#1f8fa8', h: 192, s: 0.66, lk: 0.95, lb: 0.0 },
  { key: 'cloak_rosewood', slot: 'cloak', name: 'Rosewood cloak', sw: '#a8335a', h: 338, s: 0.6, lk: 0.9, lb: 0.0 },
  { key: 'cloak_ash', slot: 'cloak', name: 'Ash-grey cloak', sw: '#77727f', h: 260, s: 0.07, lk: 0.95, lb: 0.03 },
  { key: 'hat_leaf', slot: 'hat', name: 'Leaf sprout', sw: '#6fc23a' },
  { key: 'hat_flower', slot: 'hat', name: 'Flower crown', sw: '#ff8ac8' },
  { key: 'hat_crown', slot: 'hat', name: 'Chime crown', sw: '#ffd65a' },
  { key: 'hat_wizard', slot: 'hat', name: 'Starry wizard hat', sw: '#3c4ab8' },
  { key: 'hat_pumpkin', slot: 'hat', name: 'Pumpkin cap', sw: '#ff8a1f' },
  { key: 'boots_red', slot: 'boots', name: 'Red boots', sw: '#d03a2a', h: 6, s: 0.7 },
  { key: 'boots_sky', slot: 'boots', name: 'Sky boots', sw: '#4aa8ff', h: 208, s: 0.7 },
  { key: 'boots_gold', slot: 'boots', name: 'Golden boots', sw: '#e8b33a', h: 42, s: 0.8 },
  { key: 'lantern_azure', slot: 'lantern', name: 'Azure lantern flame', sw: '#5ac8ff', fh: 200, glow: 'rgba(90,200,255,0.8)' },
  { key: 'lantern_violet', slot: 'lantern', name: 'Violet lantern flame', sw: '#b07aff', fh: 272, glow: 'rgba(176,122,255,0.8)' },
  { key: 'lantern_ember', slot: 'lantern', name: 'Ember lantern flame', sw: '#ff5a3a', fh: 6, glow: 'rgba(255,96,60,0.8)' },
  { key: 'trail_petals', slot: 'trail', name: 'Petal trail', sw: '#ff9ad0', cols: ['#ff9ad0', '#ffd0e8', '#ffffff'] },
  { key: 'trail_embers', slot: 'trail', name: 'Ember trail', sw: '#ff7a2a', cols: ['#ff7a2a', '#ffd65a', '#ff4a3a'] },
  { key: 'trail_snow', slot: 'trail', name: 'Snowflake trail', sw: '#e8f4ff', cols: ['#ffffff', '#d8f4ff', '#a8d8ff'] },
];
const SHOP = LOOKS.concat([{ key: 'starlight_trail', slot: 'trail', name: 'Starlight lantern trail', sw: '#fff3b0' }]);
const look = { cloak: '', lantern: '', hat: '', boots: '', trail: '' }, DYE = {};
let skin = 'wren', diffKey = 'normal', owned = new Set(), forSale = [], trials = {}, trialT = 0, ghostRec = null, ghostPlay = null, ghostAcc = 0;
// v0.18.0 shard shop bridge: shard unlocks live in the per-profile wallet; the
// platform's coin purchases keep working through `owned` alongside them.
const shardWallet = () => window.WrenShards || null;
const shardOwns = (key) => { const S = shardWallet(); return !!(S && S.owns(key)); };
const ownsLook = (key) => owned.has(key) || shardOwns(key);
const canUseSable = () => FLAGS.sable || shardOwns('sable');
let profiles = [null, null, null], slot = 0, shakeOn = true, breadcrumbsOn = true, cpNear = false, tCyc = 0, fadeA = 0, fadeC = null, armed = '';
// Breadcrumb trail: short-lived glow dots left behind Wren while moving.
const CRUMB_LIFE = 3.0, CRUMB_GAP = 0.07, CRUMB_MAX = 48;
const CRUMB_COLS = { meadow: ['#fff4c0', '#ffd65a'], dunes: ['#ffe8b0', '#ffc070'], peaks: ['#e0f8ff', '#9ee8ff'], cloud: ['#ffffff', '#d8e8ff'] };
const CRUMBS = []; let crumbClock = 0, crumbSeq = 0, crumbLastX = 0, crumbLastY = 0;
const TMENU = new Set(['title', 'playmenu', 'settings', 'profiles', 'quit', 'shop', 'mode', 'maker']), TCACHE = [];
let roadT = 0, VILL = null, trAcc = 0, trH = 0, ttN = 0, ttLast = 0, endClk = 0, gibT = 0, gibEls = [];
const TRN = 64, TRX = new Float32Array(TRN), TRY = new Float32Array(TRN), END_TL = [];
let audioOn = false, muted = false, M = null, hsBoard = null, touchedEver = false, lastTap = 0, saveLoaded = false;
const DIFF = { baby: { spd: 0.75, hearts: 1, vent: 1.3, boss: 3 }, easy: { spd: 0.75, hearts: 1, vent: 1.3, boss: 3 }, normal: { spd: 1, hearts: 0, vent: 1, boss: 3 }, hard: { spd: 1.25, hearts: -1, vent: 0.8, boss: 4 }, creative: { spd: 1, hearts: 0, vent: 1, boss: 3 } };
const D = () => DIFF[diffKey] || DIFF.normal;
// Easy and Baby clear creatures and every trap (thorn spikes, fire vents, icicles, crumbling ledges); Baby also fills every gap
// and never runs out of hearts; Hard adds the Hushwraith; Creative has infinite hearts, flying, jump height and the level maker
const hz = () => diffKey !== 'easy' && diffKey !== 'baby';
const noTraps = () => diffKey === 'easy' || diffKey === 'baby';
const creative = () => diffKey === 'creative' && runMode === 'custom'; // Creative tools exist only in the Level maker
const infHearts = () => (diffKey === 'baby' || diffKey === 'creative') && runMode !== 'trial';
let diffPick = null;
const DIFF_HELP = { baby: 'Baby: everything from Easy, plus no gaps to fall into anywhere, no crumbling ledges at all and infinite hearts.', easy: 'Easy: no creatures and no traps: no thorn spikes, fire vents, falling icicles or crumbling ledges. Just you and the path.', normal: 'Normal: creatures, thorn spikes, fire vents, falling icicles and crumbling ledges are all there.', hard: 'Hard: everything from Normal, and the Hushwraith follows you through every world.', creative: 'Creative (Level maker only): infinite hearts, pick your jump height, fly, teleport between levels and build your own. Nothing in Creative counts toward Adventure.' };
let introT = 0, setFromPause = false, tut = null, tutAgain = false;
function maybeTut() {
  if (li !== 0 || runMode !== 'story') return;
  if (tut) { if (tutAgain) { tutAgain = false; tut.replay(); } return; }
  tutAgain = false;
  const el = document.createElement('div'); el.id = 'tut'; $('wrap').appendChild(el);
  tut = P.tutorial([
    { text: 'Run with \u2190 \u2192 or A D', touch: 'Hold \u25c0 or \u25b6 to run', el: $('bR') },
    { text: 'Jump with Space, \u2191 or W (hold to jump higher)', touch: 'Tap \u2912 to jump (hold to jump higher)', el: $('bJ') },
    { text: 'Grab a golden chime shard', touch: 'Grab a golden chime shard', el: $('bR') },
    { text: 'Talk to the lost villager, then lead them to the bell', touch: 'Talk to the lost villager, then lead them to the bell', el: $('bR') }
  ], { el, skipLabel: 'Skip' });
}
function tutTick() {
  const st = tut.state; if (st.done || state !== 'play') return;
  if (st.step === 0 && Math.abs(pl.x - lv.start.x) > 100) tut.next();
  else if (st.step === 1 && pl.jumping) tut.next();
  else if (st.step === 2 && lv.shards.some((q) => q.got)) tut.next();
  else if (st.step === 3 && lv.lost && lv.lost.st !== 'wait') tut.next();
}
const S = () => TUNE.difficulty * D().spd;
const maxHearts = () => clamp(Math.round(TUNE.hearts) + D().hearts, 1, 8);
const heroName = () => (skin === 'sable' && canUseSable() ? 'Sable' : 'Wren');
const pl = { x: 0, y: 0, hw: 11, h: 52, vx: 0, vy: 0, onGround: false, gk: 0, gc: 0, gr: 0, coyote: 0, jbuf: 0, jumping: false, face: 1, inv: 0, sq: 0, wind: 0, anim: 0, prevY: 0, trailT: 0, visible: true };
const inp = { left: false, right: false, jump: false, down: false };
const keys = { left: false, right: false, jump: false, down: false };
const tbtn = { L: false, R: false, J: false, D: false };
const zones = new Map();

// ================= particles (fixed pool) =================
const PN = 320, PX = new Float32Array(PN), PY = new Float32Array(PN), PVX = new Float32Array(PN), PVY = new Float32Array(PN), PL = new Float32Array(PN), PM = new Float32Array(PN), PS = new Float32Array(PN), PG = new Float32Array(PN), PC = new Array(PN).fill('#fff');
let pHead = 0;
function spawn(x, y, vx, vy, life, size, color, grav) { const i = pHead; pHead = (pHead + 1) % PN; PX[i] = x; PY[i] = y; PVX[i] = vx; PVY[i] = vy; PL[i] = life; PM[i] = life; PS[i] = size; PC[i] = color; PG[i] = grav || 0; }
function burst(x, y, n, colors, spd, life, grav, size) { for (let k = 0; k < n; k++) { const a = Math.random() * Math.PI * 2, s = spd * (0.35 + Math.random() * 0.65); spawn(x, y, Math.cos(a) * s, Math.sin(a) * s - spd * 0.3, life * (0.6 + Math.random() * 0.6), size || (2 + (Math.random() * 3 | 0) * 2), colors[k % colors.length], grav == null ? 900 : grav); } }

// ================= coin rain (level-clear celebration) =================
// Coins fall from above the viewport, bounce off the floor and walls, then fade.
// They render on their own overlay canvas so the results panel stays readable.
const RAIN_GRAV = 1500, RAIN_DURATION = 4.2, RAIN_FLOOR = 10;
const RAIN = [];
let rainActive = false, rainT = 0, rainTotal = RAIN_DURATION, rainBounces = 0;
function startCoinRain() {
  if (!rainCv || !rainCtx) return;
  RAIN.length = 0; rainT = 0; rainBounces = 0; rainTotal = RAIN_DURATION; rainActive = true;
  const n = 52;
  for (let k = 0; k < n; k++) {
    const scale = 0.82 + Math.random() * 0.46;
    RAIN.push({
      x: 18 + Math.random() * Math.max(1, VW - 36),
      y: -28 - Math.random() * 80,
      vx: (Math.random() - 0.5) * 160,
      vy: 30 + Math.random() * 130,
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() < 0.5 ? -1 : 1) * (2.4 + Math.random() * 4.6),
      scale,
      delay: k < 14 ? 0 : ((k - 14) / (n - 14)) * 1.15 + Math.random() * 0.12,
      floor: VH - RAIN_FLOOR - Math.random() * 14,
      bounces: 0
    });
  }
  rainCv.classList.add('show');
}
function stopCoinRain() {
  rainActive = false; rainT = 0; rainBounces = 0; RAIN.length = 0;
  if (rainCv) { rainCv.classList.remove('show'); if (rainCtx) rainCtx.clearRect(0, 0, rainCv.width, rainCv.height); }
}
function updCoinRain(dt) {
  if (!rainActive) return;
  rainT += dt;
  if (rainT >= rainTotal) { stopCoinRain(); return; }
  for (const c of RAIN) {
    if (rainT < c.delay) continue;
    c.vy += RAIN_GRAV * dt;
    c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.spin * dt;
    const pad = 12 * c.scale;
    if (c.x < pad) { c.x = pad; if (c.vx < 0) c.vx = -c.vx * 0.72; }
    else if (c.x > VW - pad) { c.x = VW - pad; if (c.vx > 0) c.vx = -c.vx * 0.72; }
    if (c.y >= c.floor && c.vy > 0) {
      c.y = c.floor;
      if (c.vy * 0.58 > 90) { c.vy = -c.vy * 0.58; c.vx *= 0.86; c.spin *= 0.82; c.bounces++; rainBounces++; }
      else { c.vy = 0; c.vx *= 0.82; c.spin *= 0.7; }
    }
  }
}
function drawCoinRain() {
  if (!rainCv || !rainCtx || !rainActive) return;
  const g = rainCtx;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, rainCv.width, rainCv.height); g.imageSmoothingEnabled = false;
  const fade = clamp((rainTotal - rainT) / 0.85, 0, 1);
  if (fade <= 0) return;
  const im = coinSprite(), iw = imW(im) || 16, ih = imH(im) || 26;
  g.globalAlpha = fade;
  for (const c of RAIN) {
    if (rainT < c.delay) continue;
    const sx = 0.32 + 0.68 * Math.abs(Math.cos(c.rot)), w = Math.max(2, Math.round(iw * c.scale * sx)), h = Math.round(ih * c.scale);
    g.drawImage(im, Math.round(c.x - w / 2), Math.round(c.y - h), w, h);
  }
  g.globalAlpha = 1;
  // Let coins pass behind the visible panel instead of over its buttons and text.
  const panel = document.querySelector('.ov.show .panel');
  if (panel) {
    const r = panel.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      const sx = rainCv.width / Math.max(1, window.innerWidth), sy = rainCv.height / Math.max(1, window.innerHeight), pad = 8;
      g.clearRect(Math.floor((r.left - pad) * sx), Math.floor((r.top - pad) * sy), Math.ceil((r.width + pad * 2) * sx), Math.ceil((r.height + pad * 2) * sy));
    }
  }
}
function coinRainState() {
  let started = 0, minY = 0, maxY = 0;
  for (const c of RAIN) {
    if (rainT < c.delay) continue;
    if (!started) { minY = maxY = c.y; } else { if (c.y < minY) minY = c.y; if (c.y > maxY) maxY = c.y; }
    started++;
  }
  return { active: rainActive, elapsed: +rainT.toFixed(2), total: rainTotal, count: RAIN.length, falling: started, bounces: rainBounces, minY: started ? Math.round(minY) : 0, maxY: started ? Math.round(maxY) : 0 };
}

// ================= audio =================
function setupMusic() {
  try {
    M = WhimcadeMusic.create({ bpm: 128, key: 'F', scale: 'major', swing: 0.04, fx: 'clean', level: 0.22, reverb: 'light' });
    M.song({
      chords: [0, 5, 3, 4],
      parts: {
        kick: { voice: 'kick', steps: 'x...x...x...x...', min: 0.3 },
        snare: { voice: 'snare', steps: '....x.......x..x', min: 0.45 },
        hat: { voice: 'hat', steps: 'x.x.x.x.x.x.x.x.', vel: '6.3.5.3.6.3.5.4.', min: 0.55, gain: 0.6 },
        bass: { voice: 'bass', notes: '0...0.4.0...4.2.', octave: 2 },
        pad: { voice: 'pad', chord: true, octave: 4, gain: 0.42, cutoff: 2400 },
        lead: { voice: 'bell', notes: '4.2.0...2.4.5.-.', octave: 5, min: 0.35, send: 0.35, gain: 0.5 },
        arp: { voice: 'pluck', arp: [0, 2, 4, 7], steps: 'x.x.x.x.x.x.x.x.', octave: 4, min: 0.5, gain: 0.3, cutoff: 2600 }
      },
      sections: {
        menu: { bars: 4, only: ['pad', 'bass', 'lead'], chords: [0, 3, 4, 0], next: 'menu' },
        meadow: { bars: 8, chords: [0, 5, 3, 4], next: 'meadow' },
        dunes: { bars: 8, chords: [5, 3, 4, 4], transpose: -2, bpm: 120, next: 'dunes' },
        peaks: { bars: 8, chords: [5, 3, 0, 4], transpose: -4, bpm: 134, next: 'peaks' },
        cloud: { bars: 8, chords: [0, 4, 5, 3], transpose: 5, bpm: 124, next: 'cloud' },
        boss: { bars: 4, chords: [5, 5, 3, 4], bpm: 150, next: 'boss' },
        ending: { bars: 8, only: ['pad', 'bass', 'lead'], chords: [0, 3, 4, 0], bpm: 108, next: 'ending' }
      },
      start: 'menu'
    });
  } catch (e) { M = null; }
}
function startAudio() {
  if (audioOn || !M) return;
  try { M.start(); audioOn = true; M.mute(muted); if (!TUNE.music) M.fade(0, 0.05); } catch (e) { /* audio refused */ }
}
function sfx(name, o) { if (!audioOn || !M) return; try { M.stinger(name, o); } catch (e) { /* ignore */ } }
function section(name) { if (!M) return; try { M.section(name); } catch (e) { /* ignore */ } }
function buzz(ms) { if (!FLAGS.mobile) return; try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* no haptics */ } }

// ================= cached sprites =================
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
function buildStatic() {
  const mkGlow = (col) => { const c = mkCanvas(160, 160), g = c.getContext('2d'); const gr = g.createRadialGradient(80, 80, 0, 80, 80, 80); gr.addColorStop(0, col); gr.addColorStop(0.35, col.replace(/[\d.]+\)$/, '0.25)')); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 160, 160); return c; };
  glowC = mkGlow('rgba(255,200,90,0.8)'); glowB = mkGlow('rgba(120,200,255,0.8)'); glowR = mkGlow('rgba(255,90,110,0.75)'); for (const o of LOOKS) if (o.glow) o.gc = mkGlow(o.glow);
  bellGlows.clear();
  for (const col of BELL_COLORS.concat(BELL_WORLD_COLORS)) if (!bellGlows.has(col)) bellGlows.set(col, mkGlow(hexRgba(col, 0.82)));
  shadowC = mkCanvas(48, 12); const s = shadowC.getContext('2d'); const sg = s.createRadialGradient(24, 6, 0, 24, 6, 24); sg.addColorStop(0, 'rgba(10,0,20,0.45)'); sg.addColorStop(1, 'rgba(10,0,20,0)'); s.fillStyle = sg; s.scale(1, 0.25); s.beginPath(); s.arc(24, 24, 24, 0, Math.PI * 2); s.fill();
}
function buildViewCaches() {
  const W = WORLDS[world]; const key = world + ':' + li + ':' + VW + 'x' + VH; if (key === cacheKey) return; cacheKey = key;
  const sk = (LEVELS[li] && LEVELS[li].world === world && LEVELS[li].sky) || W.sky, pos = li >= 0 && li < LV_MAIN ? li % 5 : 2;
  skyC = mkCanvas(VW, VH); let g = skyC.getContext('2d'); let gr = g.createLinearGradient(0, 0, 0, VH); gr.addColorStop(0, sk[0]); gr.addColorStop(1, sk[1]); g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
  auroraC = null;
  if (W.key === 'dunes') { // a low desert sun with a soft halo, sinking as the dunes go on
    const sx = VW * 0.74, sy = VH * (0.2 + pos * 0.06), sr = VH * 0.07; gr = g.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 4); gr.addColorStop(0, 'rgba(255,240,190,0.55)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
    g.fillStyle = '#fff4cf'; g.beginPath(); g.arc(Math.round(sx), Math.round(sy), Math.round(sr), 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,170,90,0.45)'; for (let k = 0; k < 3; k++) g.fillRect(Math.round(sx - sr), Math.round(sy + sr * (0.15 + k * 0.28)), Math.round(sr * 2), 3);
  }
  if (W.key === 'peaks') { // stars, brighter the higher you climb, and the aurora ribbon drawn above them
    for (let k = 0; k < 120; k++) { g.globalAlpha = 0.25 + hash(k * 7 + 3) * 0.6 * (0.5 + pos * 0.12); g.fillStyle = k % 11 ? '#e8f0ff' : '#ffe9a8'; const z = k % 9 ? 2 : 3; g.fillRect(Math.round(hash(k * 31 + 1) * VW), Math.round(hash(k * 13 + 5) * VH * 0.55), z, z); }
    g.globalAlpha = 1;
    auroraC = mkCanvas(VW, Math.round(VH * 0.42)); const a = auroraC.getContext('2d'), AH = auroraC.height;
    for (const [col, off, amp, th] of [['80,255,190', 0, 0.22, 0.32], ['120,170,255', 2.1, 0.18, 0.24], ['210,130,255', 4.2, 0.12, 0.16]]) {
      const ag = a.createLinearGradient(0, 0, 0, AH); ag.addColorStop(0, 'rgba(' + col + ',0)'); ag.addColorStop(0.5, 'rgba(' + col + ',0.42)'); ag.addColorStop(1, 'rgba(' + col + ',0)'); a.fillStyle = ag;
      for (let x = 0; x < VW; x += 4) { const ph = x / VW * Math.PI * 4 + off, y = AH * (0.3 + amp * Math.sin(ph) + 0.06 * Math.sin(ph * 2.7)), hh = AH * th * (0.7 + 0.3 * Math.sin(ph * 1.3 + off)); a.fillRect(x, Math.round(y - hh / 2), 4, Math.round(hh)); }
    }
  }
  hazeC = mkCanvas(VW, VH); g = hazeC.getContext('2d'); gr = g.createLinearGradient(0, VH * 0.35, 0, VH); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, W.haze); g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
  vigC = mkCanvas(VW, VH); g = vigC.getContext('2d'); gr = g.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.max(VW, VH) * 0.75); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, W.night ? 'rgba(0,0,20,0.55)' : 'rgba(30,10,40,0.38)'); g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
}
// --- tile atlas: kinds 1 ground, 2 block, 3 one-way, 4 spikes, 5 crumble, 6 ice-capped ground; 16 masks x 2 variants ---
function buildAtlas() {
  const W = WORLDS[world]; atlas = mkCanvas(32 * T, 6 * T); const g = atlas.getContext('2d');
  for (let kind = 1; kind <= 6; kind++) for (let m = 0; m < 16; m++) for (let v = 0; v < 2; v++) paintTile(g, (m * 2 + v) * T, (kind - 1) * T, kind, m, v, W);
}
function paintTile(g, ox, oy, kind, m, v, W) {
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(ox + x, oy + y, w, h); };
  const seed = kind * 997 + m * 31 + v * 7 + world * 131;
  if (kind === 1 || kind === 6) {
    const d = W.dirt; R(0, 0, 32, 32, d[0]);
    for (let i = 0; i < 9; i++) { const hx = (hash(seed + i * 17) * 15 | 0) * 2, hy = (hash(seed + i * 29) * 15 | 0) * 2; R(hx, hy, i % 3 ? 2 : 4, 2, i % 4 === 0 ? W.speck : d[1]); }
    if (v === 1) { R(10, 16, 10, 6, d[1]); R(12, 14, 6, 2, d[1]); R(12, 16, 4, 2, W.speck); R(10, 22, 10, 2, d[2]); }
    if (m & 8) { R(0, 0, 4, 32, d[2]); R(4, 0, 2, 32, d[1]); }
    if (m & 2) { R(28, 0, 4, 32, d[2]); R(26, 0, 2, 32, d[1]); }
    if (m & 4) { R(0, 26, 32, 6, d[2]); for (let x = 0; x < 32; x += 6) R(x, 24, 3, 2, d[2]); }
    if (m & 1) {
      const t = kind === 6 ? ICE : W.top;
      R(0, 10, 32, 2, t[2]); R(0, 0, 32, 10, t[1]); R(0, 0, 32, 2, t[0]);
      for (let x = 0; x < 32; x += 4) { const hh = 2 + (hash(seed + x) * 3 | 0) * 2; R(x, 10, 2 + (x % 8 ? 0 : 2), hh, t[1]); if (hash(seed + x * 3) > 0.6) R(x + 2, 10 + hh - 2, 2, 2, t[2]); }
      for (let i = 0; i < 4; i++) R((hash(seed + i * 41) * 14 | 0) * 2, 4 + (i % 2) * 2, 2, 2, t[i % 2 ? 0 : 2]);
      if (kind === 6) { R(4, 2, 6, 2, '#ffffff'); R(18, 4, 4, 2, '#ffffff'); R(0, 8, 32, 2, ICE[2]); }
      if (m & 8) { g.clearRect(ox, oy, 4, 2); g.clearRect(ox, oy, 2, 4); }
      if (m & 2) { g.clearRect(ox + 28, oy, 4, 2); g.clearRect(ox + 30, oy, 2, 4); }
    }
    if ((m & 4) && (m & 8)) { g.clearRect(ox, oy + 30, 4, 2); g.clearRect(ox, oy + 28, 2, 4); }
    if ((m & 4) && (m & 2)) { g.clearRect(ox + 28, oy + 30, 4, 2); g.clearRect(ox + 30, oy + 28, 2, 4); }
  } else if (kind === 2 || kind === 5) {
    const p = W.plat; R(0, 0, 32, 32, p[1]); R(0, 0, 32, 4, p[0]); R(0, 28, 32, 4, p[2]); R(2, 4, 28, 2, p[0]);
    if (kind === 2) { R(15, 6, 2, 22, p[2]); R(4, 9, 2, 2, p[0]); R(26, 9, 2, 2, p[0]); R(4, 22, 2, 2, p[2]); R(26, 22, 2, 2, p[2]); R(0, 16, 15, 2, p[2]); }
    else { const c = '#3b2210'; R(8, 6, 2, 6, c); R(10, 12, 2, 4, c); R(12, 16, 2, 6, c); R(20, 8, 2, 4, c); R(22, 12, 4, 2, c); R(18, 20, 2, 6, c); R(26, 24, 2, 4, c); g.clearRect(ox + 28, oy, 4, 4); g.clearRect(ox, oy + 28, 4, 4); }
    if (m & 8) R(0, 0, 2, 32, p[2]); if (m & 2) R(30, 0, 2, 32, p[2]);
  } else if (kind === 3) {
    const p = W.plat; R(0, 0, 32, 4, p[0]); R(0, 4, 32, 6, p[1]); R(0, 10, 32, 2, p[2]); R(6, 4, 2, 6, p[2]); R(22, 4, 2, 6, p[2]);
    if (m & 8) { R(2, 12, 4, 10, p[2]); R(2, 12, 2, 10, p[1]); }
    if (m & 2) { R(26, 12, 4, 10, p[2]); R(28, 12, 2, 10, p[1]); }
  } else if (kind === 4) {
    for (let i = 0; i < 3; i++) {
      const x0 = ox + 1 + i * 10, y0 = oy + 32;
      g.fillStyle = '#3a3550'; g.beginPath(); g.moveTo(x0 - 1, y0); g.lineTo(x0 + 5, y0 - 22); g.lineTo(x0 + 11, y0); g.fill();
      g.fillStyle = '#e8e6f4'; g.beginPath(); g.moveTo(x0 + 1, y0); g.lineTo(x0 + 5, y0 - 18); g.lineTo(x0 + 5, y0); g.fill();
      g.fillStyle = '#8f8aac'; g.beginPath(); g.moveTo(x0 + 5, y0); g.lineTo(x0 + 5, y0 - 18); g.lineTo(x0 + 9, y0); g.fill();
    }
  }
}

// ================= level build =================
const SOLID = [0, 1, 1, 0, 0, 1, 1, 0, 0, 1];
function hitbox(key) { return ({ en_beetle: [16, 26], en_bee: [14, 22], en_skink: [20, 22], en_wisp: [14, 24], en_frost: [15, 34], en_bat: [18, 20], en_gale: [16, 28] })[key] || [16, 26]; }
function mkEnemy(kind, x, y, wi) {
  const W = WORLDS[wi]; const key = kind === 'walk' ? W.walk : W.fly; const hb = hitbox(key); const fly = kind === 'fly';
  const fy = fly ? y + hb[1] / 2 : y;
  return { kind, key, x, y: fy, x0: x, y0: fy, hw: hb[0], h: hb[1], dir: -1, t: hash(x | 0) * 6, alive: true, dead: 0, face: -1 };
}
function noGaps(gh, w) { // Baby: every pit becomes a gentle ramp between its two banks
  for (let x = 0; x < w; x++) { if (gh[x]) continue; let e = x; while (e < w && !gh[e]) e++; const hl = x > 0 ? gh[x - 1] : e < w ? gh[e] : 3, hr = e < w ? gh[e] : hl, n = e - x; for (let j = 0; j < n; j++) gh[x + j] = Math.max(1, Math.round(hl + (hr - hl) * (j + 1) / (n + 1))); x = e - 1; }
}
function buildLevel(i, doc, defOv) {
  const def = doc ? null : defOv || LEVELS[i]; let w = 0, grid, gh, later = [];
  if (doc) ({ w, grid, gh, later } = docParts(doc));
  else {
    const segs = [];
    const A = { g: (n, h, ice) => { segs.push([w, n, h, !!ice]); w += n; } };
    ['p', 'o', 'n', 'h', 'l', 'goal', 's', 'sg', 'b', 'f', 'v', 'ic', 'u', 'k', 'start', 'boss', 'arena'].forEach((k) => { A[k] = (...a) => later.push([k, a]); });
    def.build(A);
    grid = new Uint8Array(ROWS * w); gh = new Int16Array(w); const iced = new Uint8Array(w);
    for (const [x0, n, h, ice] of segs) for (let x = x0; x < x0 + n; x++) { gh[x] = h; iced[x] = ice ? 1 : 0; }
    if (diffKey === 'baby') noGaps(gh, w);
    for (let x = 0; x < w; x++) for (let y = 0; y < gh[x]; y++) grid[(ROWS - 1 - y) * w + x] = iced[x] && y === gh[x] - 1 ? 6 : 1;
  }
  const cx = (x) => (x + 0.5) * T, foot = (y) => (ROWS - y) * T, mid = (y) => (ROWS - y - 0.5) * T;
  const L = { i, def, w, grid, gh, world: doc ? doc.world : def.world, shards: [], notes: [], hearts: [], lanterns: [], springs: [], signs: [], lore: null, enemies: [], vents: [], icicles: [], ups: [], props: [], waves: [], goal: null, start: { x: cx(2), y: foot(gh[2]) }, boss: null, arena: null, crum: new Map(), masks: null, used: new Set(), cs: [], csp: [] };
  let si = 0, ni = 0;
  for (const [k, a] of later) {
    switch (k) {
      case 'p': { const [x, y, n, kind] = a; const code = { '=': 2, '-': 3, c: 5, i: 6 }[kind]; for (let j = 0; j < n; j++) grid[(ROWS - 1 - y) * w + x + j] = code; break; }
      case 'o': { const [x, y, n] = a; for (let j = 0; j < n; j++) L.shards.push({ x: cx(x + j), y: mid(y), got: false }); break; }
      case 'n': L.notes.push({ x: cx(a[0]), y: mid(a[1]), id: ni++, got: false }); break;
      case 'h': L.hearts.push({ x: cx(a[0]), y: mid(a[1]), got: false }); break;
      case 'l': L.lanterns.push({ x: cx(a[0]), y: foot(a[1]), lit: false }); L.used.add(a[0]); break;
      case 'goal': L.goal = { x: cx(a[0]), y: foot(a[1]), hidden: !!a[2], drop: 0, swing: 0 }; L.used.add(a[0]); break;
      case 's': L.springs.push({ x: cx(a[0]), y: foot(a[1]), t: 0 }); L.used.add(a[0]); break;
      case 'sg': L.signs.push({ x: cx(a[0]), y: foot(a[1]), i: si++ }); L.used.add(a[0]); break;
      case 'b': L.enemies.push(mkEnemy('walk', cx(a[0]), foot(a[1]), L.world)); break;
      case 'f': L.enemies.push(mkEnemy('fly', cx(a[0]), mid(a[1]), L.world)); break;
      case 'v': L.vents.push({ x: cx(a[0]), y: foot(a[1]), t: L.vents.length * 0.9 }); L.used.add(a[0]); break;
      case 'ic': L.icicles.push({ x: cx(a[0]), y: (ROWS - 1 - a[1]) * T, st: 0, t: 0, vy: 0 }); break;
      case 'u': { const [x, n, top] = a; L.ups.push({ x0: x * T, x1: (x + n) * T, top: foot(top) }); break; }
      case 'k': { if (noTraps()) break; const [x, n] = a; for (let j = 0; j < n; j++) { const c = x + j; grid[(ROWS - 1 - gh[c]) * w + c] = 4; L.used.add(c); } break; }
      case 'start': L.start = { x: cx(a[0]), y: foot(a[1]) }; break;
      case 'boss': L.boss = { x: cx(a[0]), y: foot(a[1]), gy: foot(a[1]), hw: 40, h: 118, hp: D().boss, st: 'walk', t: 1.2, vx: 0, vy: 0, inv: 0, face: -1, alive: true, dead: 0, sq: 0, active: false }; break;
      case 'arena': L.arena = { x0: a[0] * T, x1: a[1] * T, trig: a[2] * T, on: false }; break;
    }
  }
  if (doc && Array.isArray(doc.cs) && Array.isArray(doc.sp) && doc.sp.length) { L.csp = doc.sp; for (const [k, c, y] of doc.cs) { const sp = doc.sp[k]; if (!sp || c >= w || y >= ROWS) continue; L.cs.push({ k, x: cx(c), y: foot(y), x0: cx(c), dir: -1, at: 0, play: 0, sq: 0, alive: true, dead: 0 }); if (sp.t === 'solid' && !grid[(ROWS - 1 - y) * w + c]) grid[(ROWS - 1 - y) * w + c] = 18; } }
  if (!doc && i >= 0 && i < STORY.levels.length && STORY.levels[i] && STORY.levels[i].lore) {
    const lo = Math.max(4, Math.floor(L.start.x / T) + 4), hi = Math.min(w - 5, (L.goal ? Math.floor(L.goal.x / T) : w - 5) - 5);
    let best = -1, bestScore = -1;
    for (let c = lo; c <= hi; c++) {
      if (!gh[c] || gh[c] < 2 || gh[c - 1] !== gh[c] || gh[c + 1] !== gh[c]) continue;
      if (L.used.has(c) || L.used.has(c - 1) || L.used.has(c + 1) || L.used.has(c - 2) || L.used.has(c + 2)) continue;
      const r = ROWS - gh[c]; let clear = true;
      for (let rr = Math.max(0, r - 3); rr < r && clear; rr++) for (let cc = c - 1; cc <= c + 1; cc++) if (grid[rr * w + cc]) { clear = false; break; }
      if (!clear) continue;
      if (grid[r * w + c] === 4 || grid[r * w + c - 1] === 4 || grid[r * w + c + 1] === 4) continue;
      const sc = hash(c * 131 + i * 977 + 17);
      if (sc > bestScore) { bestScore = sc; best = c; }
    }
    if (best >= 0) { L.lore = { x: cx(best), y: foot(gh[best]), i, read: false }; L.used.add(best); }
  }
  if (!doc && diffKey === 'baby') for (let q = 0; q < grid.length; q++) if (grid[q] === 5) grid[q] = 3; // Baby: no crumbling ledges at all
  // a Block with a spring (trampoline) under it lets you bounce up through it and land on top
  L.pass = new Uint8Array(ROWS * w);
  for (const sp of L.springs) { const c0 = Math.floor(sp.x / T), r0 = Math.round(sp.y / T) - 1; for (let c = c0 - 1; c <= c0 + 1; c++) if (c >= 0 && c < w) for (let r = r0; r >= 0; r--) { const k = grid[r * w + c]; if (k === 2) L.pass[r * w + c] = 1; else if (k === 1 || k === 6) break; } }
  const masks = new Uint8Array(ROWS * w); const grp = (k) => (k === 1 || k === 6 ? 1 : k);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < w; c++) {
    const k = grid[r * w + c]; if (!k) continue; const g0 = grp(k);
    const nb = (cc, rr) => (cc < 0 || cc >= w ? k : rr < 0 ? 0 : rr >= ROWS ? (g0 === 1 ? k : 0) : grid[rr * w + cc]);
    let m = 0; if (grp(nb(c, r - 1)) !== g0) m |= 1; if (grp(nb(c + 1, r)) !== g0) m |= 2; if (grp(nb(c, r + 1)) !== g0) m |= 4; if (grp(nb(c - 1, r)) !== g0) m |= 8;
    masks[r * w + c] = m;
  }
  L.masks = masks;
  const W = WORLDS[L.world]; const plist = W.props ? Object.keys(IMG).filter((k) => k.indexOf(W.props + '_') === 0).sort() : [];
  L.propKeys = plist;
  for (let c = 4; c < w - 3; c++) {
    if (!gh[c] || L.used.has(c) || L.used.has(c - 1) || L.used.has(c + 1)) continue; const r = ROWS - gh[c]; if (r - 1 >= 0 && grid[(r - 1) * w + c]) continue;
    if (gh[c - 1] !== gh[c] || gh[c + 1] !== gh[c]) continue;
    if (hash(c * 13 + i * 101) < 0.17) L.props.push({ x: cx(c), y: foot(gh[c]) + 4, pick: hash(c * 7 + 3), flip: hash(c * 5) > 0.5 });
  }
  if (!doc && STORY.lost[i] && runMode !== 'trial') { // a lost villager waits by the first lantern post; the safe road home starts past the bell
    const gy = (x, d) => { const c = clamp(Math.floor(x / T), 0, w - 1); return gh[c] ? foot(gh[c]) : d; }, l0 = L.lanterns[0];
    L.lostI = defOv && defOv.lostI != null ? defOv.lostI : i;
    const vk = L.lostI % 8;
    if (L.goal) { const rx = Math.min(L.goal.x + 2.5 * T, (w - 1.5) * T); L.road = { x: rx, y: gy(rx, L.goal.y) }; }
    const rescued = runMode === 'story' && !!(window.WrenReunions && typeof window.WrenReunions.isRescued === 'function' && window.WrenReunions.isRescued(L.lostI));
    if (rescued && L.road) {
      const rx = L.road.x - 22;
      L.reunited = { x: rx, y: gy(rx, L.road.y), k: vk, t: hash(i) * 6, face: -1, waving: false, greet: false };
    } else {
      let vx = l0 ? l0.x + 44 : L.start.x + 8 * T; if (l0 && gy(vx, -1) !== l0.y) vx = l0.x - 40;
      L.lost = { x: vx, y: gy(vx, l0 ? l0.y : L.start.y), st: 'wait', t: hash(i) * 6, face: -1, a: 1, k: vk, walk: false };
    }
  }
  return L;
}
function tk(c, r) { if (c < 0 || c >= lv.w) return 9; if (r < 0 || r >= ROWS) return 0; const q = r * lv.w + c, k = lv.grid[q]; return k === 2 && lv.pass[q] ? 3 : k; }

// ================= physics =================
function moveX(e, dx) {
  if (!dx) return false; e.x += dx; const r0 = Math.floor((e.y - e.h + 2) / T), r1 = Math.floor((e.y - 2) / T);
  if (dx > 0) { const c = Math.floor((e.x + e.hw) / T); for (let r = r0; r <= r1; r++) if (SOLID[tk(c, r)]) { e.x = c * T - e.hw - 0.01; e.vx = 0; return true; } }
  else { const c = Math.floor((e.x - e.hw) / T); for (let r = r0; r <= r1; r++) if (SOLID[tk(c, r)]) { e.x = (c + 1) * T + e.hw + 0.01; e.vx = 0; return true; } }
  return false;
}
function moveY(e, dy) {
  e.onGround = false; if (!dy) return false; const l = Math.floor((e.x - e.hw + 1) / T), rr = Math.floor((e.x + e.hw - 1) / T);
  if (dy > 0) {
    const s = Math.ceil((e.y - 0.001) / T), n = Math.floor((e.y + dy) / T);
    for (let r = s; r <= n; r++) for (let c = l; c <= rr; c++) { const k = tk(c, r); if (r >= 0 && (SOLID[k] || k === 3)) { e.y = r * T; e.vy = 0; e.onGround = true; e.gk = k; e.gc = c; e.gr = r; return true; } }
    e.y += dy;
  } else {
    const top = e.y - e.h, s = Math.floor((top - 0.001) / T), n = Math.floor((top + dy) / T);
    for (let r = s; r >= n; r--) for (let c = l; c <= rr; c++) if (r >= 0 && SOLID[tk(c, r)]) { e.y = (r + 1) * T + e.h; e.vy = 0; return true; }
    e.y += dy;
  }
  return false;
}
const overlap = (ax0, ay0, ax1, ay1, bx0, by0, bx1, by1) => ax0 < bx1 && ax1 > bx0 && ay0 < by1 && ay1 > by0;

function resetPlayer(pos) { Object.assign(pl, { x: pos.x, y: pos.y, vx: 0, vy: 0, onGround: false, coyote: 0, jbuf: 0, jumping: false, face: 1, inv: 0, sq: 0, wind: 0, visible: true }); }
function hurt(fromX) {
  if (pl.inv > 0 || state !== 'play') return;
  if (!infHearts()) hearts--; pl.inv = 1.3; pl.vy = -460; pl.vx = (pl.x < fromX ? -1 : 1) * 240; addShake(7); sfx('hurt'); buzz(80);
  burst(pl.x, pl.y - 26, 12, ['#ff5a6e', '#ffd0d6', '#ffffff'], 260, 0.5);
  if (hearts <= 0) die();
}
function die() {
  if (state !== 'play') return; state = 'dying'; dyingT = 1.1; pl.vy = -560; pl.vx = 0; sfx('lose'); buzz(160); addShake(6); deathCount++;
  try { window.dispatchEvent(new CustomEvent('wren:death', { detail: { level: li, mode: runMode, time: levelTime } })); } catch (e) { /* no listeners */ }
}
function afterDeath() {
  if (runMode === 'trial' || runMode === 'custom' || runMode === 'ta' || runMode === 'tafull' || infHearts()) { respawn(); return; }
  lives--;
  if (lives <= 0) { gameOver(); return; }
  respawn();
}
function respawn() {
  resetPlayer(checkpoint || lv.start); lostSnap(); trailReset(); crumbReset(); hearts = maxHearts(); pl.inv = 1.5; state = 'play'; lv.stalker = null;
  if (lv.boss && lv.boss.alive && lv.arena && lv.arena.on && !checkpointInArena()) { lv.arena.on = false; lv.boss.active = false; lv.boss.x = lv.boss.x0 || lv.boss.x; lv.boss.hp = D().boss; lv.waves.length = 0; section(WORLDS[world].music); }
  snapCam();
}
const checkpointInArena = () => checkpoint && lv.arena && checkpoint.x > lv.arena.x0;
function addShake(n) { if (TUNE.screen_shake && shakeOn) shake = Math.max(shake, n); }
function crumbReset() { CRUMBS.length = 0; crumbClock = 0; crumbSeq = 0; crumbLastX = pl.x; crumbLastY = pl.y; }
function updCrumbs(dt) {
  let n = 0; for (let i = 0; i < CRUMBS.length; i++) { const c = CRUMBS[i]; c.age += dt; if (c.age < CRUMB_LIFE) CRUMBS[n++] = c; } CRUMBS.length = n;
  if (!breadcrumbsOn || state !== 'play' || !pl.visible) return;
  crumbClock = Math.max(-CRUMB_GAP, crumbClock - dt);
  const moved = Math.abs(pl.x - crumbLastX) > 6 || Math.abs(pl.y - crumbLastY) > 6;
  if (moved && crumbClock <= 0) {
    if (CRUMBS.length >= CRUMB_MAX) CRUMBS.shift();
    const j = (crumbSeq % 3) - 1;
    CRUMBS.push({ x: pl.x - pl.face * 3 + j * 1.6, y: pl.y - 4 + (crumbSeq % 2 ? -1 : 1), age: 0, big: crumbSeq % 5 === 0 });
    crumbSeq++; crumbClock = CRUMB_GAP; crumbLastX = pl.x; crumbLastY = pl.y;
  }
}
function drawCrumbs(cx, cy) {
  if (!breadcrumbsOn || !CRUMBS.length || (state !== 'play' && state !== 'dying' && state !== 'ring' && state !== 'story')) return;
  const cols = CRUMB_COLS[WORLDS[world].key] || CRUMB_COLS.meadow;
  bx.save();
  for (let i = 0; i < CRUMBS.length; i++) {
    const c = CRUMBS[i], fade = clamp(1 - c.age / CRUMB_LIFE, 0, 1); if (fade <= 0) continue;
    const x = Math.round(c.x - cx), y = Math.round(c.y - cy); if (x < -24 || x > VW + 24 || y < -24 || y > VH + 24) continue;
    const a = fade * fade, pulse = 0.78 + 0.22 * Math.sin(gameTime * 6 + c.x * 0.05);
    bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = a * 0.3 * pulse;
    if (glowC) bx.drawImage(glowC, x - 13, y - 13, 26, 26);
    bx.globalCompositeOperation = 'source-over'; bx.globalAlpha = a * (c.big ? 0.72 : 0.52);
    bx.fillStyle = c.big ? cols[0] : cols[1]; bx.beginPath(); bx.arc(x, y, c.big ? 2.2 : 1.5, 0, Math.PI * 2); bx.fill();
  }
  bx.restore(); bx.globalAlpha = 1; bx.globalCompositeOperation = 'source-over';
}

function updPlayer(dt) {
  const p = pl, maxV = 260 * TUNE.run_speed;
  if (flyOn && creative()) { flyStep(dt); return; }
  const ice = p.onGround && p.gk === 6;
  const acc = p.onGround ? (ice ? 650 : 2600) : 1700, fr = p.onGround ? (ice ? 240 : 2800) : 420;
  if (inp.left && !inp.right) { p.vx -= acc * dt; p.face = -1; } else if (inp.right && !inp.left) { p.vx += acc * dt; p.face = 1; }
  else { const d = fr * dt; p.vx = Math.abs(p.vx) <= d ? 0 : p.vx - Math.sign(p.vx) * d; }
  p.vx = clamp(p.vx, -maxV, maxV) + p.wind * dt; p.wind = 0;
  p.coyote = p.onGround ? 0.1 : p.coyote - dt; if (p.jbuf > 0) p.jbuf -= dt;
  if (p.jbuf > 0 && (p.onGround || p.coyote > 0)) { p.vy = -JUMPV * (creative() ? Math.sqrt(jumpMul) : 1); p.jbuf = 0; p.coyote = 0; p.jumping = true; p.onGround = false; p.sq = -0.25; sfx('jump'); burst(p.x, p.y, 5, ['#ffffff', WORLDS[world].top[1]], 120, 0.3, 300, 2); }
  if (!inp.jump && p.jumping && p.vy < -280) p.vy = -280;
  if (p.vy >= 0) p.jumping = false;
  p.vy += GRAV * dt;
  for (const u of lv.ups) if (p.x > u.x0 && p.x < u.x1 && p.y > u.top) { p.vy -= 3700 * dt; if (p.vy < -470) p.vy = -470; p.jumping = false; }
  p.vy = Math.min(p.vy, MAXFALL);
  const wasAir = !p.onGround, fallV = p.vy;
  p.prevY = p.y;
  moveX(p, p.vx * dt);
  p.x = clamp(p.x, p.hw, lv.w * T - p.hw);
  if (lv.arena && lv.arena.on) p.x = clamp(p.x, lv.arena.x0 + p.hw, lv.arena.x1 - p.hw);
  moveY(p, p.vy * dt);
  if (p.onGround && wasAir && fallV > 380) { p.sq = Math.min(0.3, fallV / 2600); burst(p.x, p.y, 6, ['#ffffff', WORLDS[world].speck], 140, 0.35, 400, 2); if (fallV > 700) sfx('land'); }
  if (p.onGround && p.gk === 5 && hz()) crumble(p.gc, p.gr);
  p.sq *= Math.pow(0.0005, dt); p.inv = Math.max(0, p.inv - dt);
  if (p.onGround && Math.abs(p.vx) > 20) p.anim += Math.abs(p.vx) * dt / 44;
  // spikes
  const c0 = Math.floor((p.x - p.hw) / T), c1 = Math.floor((p.x + p.hw) / T), r0 = Math.floor((p.y - p.h) / T), r1 = Math.floor((p.y - 1) / T);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (tk(c, r) === 4 && overlap(p.x - p.hw, p.y - p.h, p.x + p.hw, p.y, c * T + 5, r * T + 14, c * T + 27, r * T + 32)) { hurt(c * T + 16); if (state === 'play') p.vy = -620; }
  if (p.y > LH + 90) { pl.visible = false; die(); dyingT = 0.7; }
  // ghost recording
  if (runMode === 'trial' && ghostRec) { ghostAcc += dt; while (ghostAcc >= 0.125) { ghostAcc -= 0.125; if (ghostRec.length < 4000) ghostRec.push(Math.round(p.x / 2), Math.round(clamp(p.y, 0, 2000) / 2), frameIndex() * 2 + (p.face > 0 ? 1 : 0)); } }
  // starlight trail (paid cosmetic)
  const trw = trailWorn(); if (trw) { p.trailT -= dt; if (p.trailT <= 0 && (Math.abs(p.vx) > 30 || !p.onGround)) { p.trailT = 0.035; spawn(p.x + p.face * 14 + (Math.random() - 0.5) * 6, p.y - 24, -p.vx * 0.15 + (Math.random() - 0.5) * 40, -20 - Math.random() * 30, 0.7, 2 + (Math.random() < 0.3 ? 2 : 0), trw.cols ? trw.cols[(Math.random() * trw.cols.length) | 0] : Math.random() < 0.5 ? '#fff7b0' : '#9ee8ff', trw.key === 'trail_embers' ? -70 : trw.key === 'trail_snow' ? 30 : -20); } }
}
function frameIndex() { const p = pl; if (!p.onGround) return 3; if (Math.abs(p.vx) > 20) return 1 + (Math.floor(p.anim) % 2); return 0; }
// ---- lost villagers: wait by a lantern post, follow Wren's footsteps, walk the safe road home after the bell ----
function lostSnap() { const v = lv.lost; if (v && v.st === 'follow') { v.x = pl.x - 30; v.y = pl.y; TRX.fill(v.x); TRY.fill(v.y); trAcc = 0; } }
function joinLost(v) {
  v.st = 'follow'; TRX.fill(v.x); TRY.fill(v.y); trAcc = 0; const q = STORY.lost[lostIdx()];
  sfx('pickup'); burst(v.x, v.y - 30, 14, ['#ffe9a8', '#ffffff', '#8ee55a'], 180, 0.6, 200, 3); toast(trf('{0} follows you now', q[0]), 2);
}
function talkLost(v) { // walking up to a lost villager starts a conversation, then they follow
  v.st = 'talk'; v.face = pl.x < v.x ? -1 : 1; pl.vx = 0; const q = STORY.lost[lostIdx()]; sfx('select');
  dialog([['lost', q[2]], ['hero', fill(STORY.meet).replace(/\{name\}/g, q[0]).replace(/\{home\}/g, q[1])]], () => { state = 'play'; joinLost(v); });
}
function updLost(dt) {
  if (lv.reunited && vilMode()) updReunited(dt);
  const v = lv.lost; if (!v || !vilMode()) return; v.t += dt;
  if (v.st === 'wait') { v.face = pl.x < v.x ? -1 : 1; if (state === 'play' && Math.abs(pl.x - v.x) < 110 && Math.abs(pl.y - v.y) < 80) talkLost(v); return; }
  if (v.st !== 'follow') return;
  trAcc += dt; while (trAcc >= 1 / 60) { trAcc -= 1 / 60; TRX[trH] = pl.x - pl.face * 26; TRY[trH] = pl.y; trH = (trH + 1) % TRN; }
  const k = (trH + TRN - 22) % TRN, nx = TRX[k]; v.walk = Math.abs(nx - v.x) > 0.4; if (Math.abs(nx - v.x) > 0.4) v.face = nx > v.x ? 1 : -1; v.x = nx; v.y = TRY[k];
}
function updReunited(dt) { // a rescued villager waits by the safe road and waves when Wren passes
  const r = lv.reunited; if (!r) return; r.t += dt;
  const near = Math.abs(pl.x - r.x) < 190 && Math.abs(pl.y - r.y) < 150;
  r.waving = near;
  if (near) r.face = pl.x < r.x ? -1 : 1;
  if (near && !r.greet && state === 'play') {
    r.greet = true; const q = STORY.lost[lostIdx()];
    if (q) toast(trf('{0} waves from the safe road to {1}.', q[0], q[1]), 2.6);
  }
}
function groundAt(x, d) { const c = clamp(Math.floor(x / T), 0, lv.w - 1); return lv.gh[c] ? (ROWS - lv.gh[c]) * T : d; }
function startRoad() {
  const v = lv.lost; if (!v || !lv.road || !vilMode()) {
    const r = lv.reunited;
    if (r && lv.road && vilMode()) { r.st = 'wave'; r.face = -1; r.waving = true; roadT = 0; state = 'road'; sfx('powerup'); return; }
    finishStoryLevel(); return;
  }
  if (Math.abs(v.x - pl.x) > 160) { v.x = pl.x - 40 * pl.face; v.y = pl.y; }
  v.st = 'road'; v.a = 1; roadT = 0; state = 'road';
}
function updRoad(dt) { // Wren walks the villager to the safe road; they say goodbye and head home
  const v = lv.lost; roadT += dt;
  if (!v) { // rescued on an earlier visit: they wave hello again, then the level closes
    const r = lv.reunited; if (r) { r.t += dt; r.face = pl.x < r.x ? -1 : 1; r.waving = true; }
    if (roadT > 1.5) { if (r) { r.waving = false; r.st = 'done'; } finishStoryLevel(); }
    return;
  }
  if (v.st === 'road') {
    const tx = lv.road.x - 22, d = tx - v.x; v.face = d >= 0 ? 1 : -1; v.walk = Math.abs(d) > 2; v.x += clamp(d, -130 * dt, 130 * dt); v.y = groundAt(v.x, v.y); pl.face = v.x > pl.x ? 1 : -1;
    if (Math.abs(d) < 2 || roadT > 2.6) { v.x = tx; v.y = groundAt(v.x, v.y); v.walk = false; v.face = -1; const q = STORY.lost[lostIdx()]; dialog([['lost', q[3]], ['hero', q[4]]], () => { v.st = 'leave'; roadT = 0; state = 'road'; sfx('powerup'); }); }
  } else if (v.st === 'leave') {
    v.face = 1; v.walk = true; v.x += 110 * dt; v.y = groundAt(v.x, v.y); v.a = clamp(1 - roadT / 1.5, 0, 1);
    if (Math.random() < dt * 24) spawn(v.x + (Math.random() - 0.5) * 20, v.y - Math.random() * 40, 0, -40, 0.8, 2, Math.random() < 0.5 ? '#ffe9a8' : '#c8ffb0', 0);
    if (roadT > 1.6) {
      v.st = 'home';
      if (vilMode() && STORY.lost[lostIdx()]) {
        const q = STORY.lost[lostIdx()];
        try { window.dispatchEvent(new CustomEvent('wren:villagerescued', { detail: { level: lostIdx(), name: q[0], home: q[1] } })); } catch (e) { /* no listeners */ }
      }
      finishStoryLevel();
    }
  }
}
function crumble(c, r) { const key = r * lv.w + c; if (!lv.crum.has(key)) lv.crum.set(key, { c, r, t: 0, gone: false, rt: 0 }); }
function updCrumbles(dt) {
  for (const [key, cr] of lv.crum) {
    if (!cr.gone) { cr.t += dt; if (cr.t > 0.5) { cr.gone = true; cr.rt = 3.2; lv.grid[key] = 0; burst((cr.c + 0.5) * T, (cr.r + 0.5) * T, 10, WORLDS[world].plat, 160, 0.7, 1200, 4); sfx('blip'); } }
    else { cr.rt -= dt; if (cr.rt <= 0 && !overlap(pl.x - pl.hw, pl.y - pl.h, pl.x + pl.hw, pl.y, cr.c * T, cr.r * T, cr.c * T + T, cr.r * T + T)) { lv.grid[key] = 5; lv.crum.delete(key); } }
  }
}
function stompable(e, top) { return pl.vy > 40 && pl.prevY <= top + 14; }
function updEnemies(dt) {
  if (!hz()) return;
  const s = S(), p = pl;
  for (const e of lv.enemies) {
    if (!e.alive) { if (e.dead > 0) e.dead -= dt; continue; }
    if (Math.abs(e.x - p.x) > VW * 1.2) continue;
    e.t += dt * s; const ox = e.x;
    if (e.kind === 'walk') {
      e.x += e.dir * 55 * s * dt;
      const ahead = Math.floor((e.x + e.dir * (e.hw + 2)) / T), fk = tk(ahead, Math.floor((e.y + 4) / T));
      if (SOLID[tk(ahead, Math.floor((e.y - 6) / T))] || !(SOLID[fk] || fk === 3) || tk(ahead, Math.floor((e.y - 6) / T)) === 4) e.dir *= -1;
    } else if (e.key === 'en_bee') { e.x = e.x0 + Math.sin(e.t * 0.9) * 70; e.y = e.y0 + Math.sin(e.t * 2.6) * 12; }
    else if (e.key === 'en_wisp') {
      const dx = p.x - e.x, dy = (p.y - 26) - (e.y - e.h / 2);
      if (Math.abs(dx) < 260 && Math.abs(dy) < 220 && state === 'play') { e.x += Math.sign(dx) * Math.min(Math.abs(dx), 62 * s * dt); e.y += Math.sign(dy) * Math.min(Math.abs(dy), 44 * s * dt); }
      else { e.x += (e.x0 - e.x) * Math.min(1, dt * 0.8); e.y += (e.y0 + Math.sin(e.t * 2) * 10 - e.y) * Math.min(1, dt * 2); }
      if (Math.random() < 0.3) spawn(e.x + (Math.random() - 0.5) * 14, e.y - 8, 0, -40, 0.4, 2, Math.random() < 0.5 ? '#ff9a3c' : '#ff4fa0', -60);
    } else if (e.key === 'en_bat') { e.x = e.x0 + Math.sin(e.t * 1.2) * 90; e.y = e.y0 + (1 - Math.cos(e.t * 2.4)) * 30 - 10; }
    else { e.x = e.x0 + Math.sin(e.t * 0.8) * 50; e.y = e.y0 + Math.sin(e.t * 1.9) * 18; const dx = p.x - e.x; if (Math.abs(dx) < 230 && Math.abs(p.y - e.y) < 140) { p.wind += Math.sign(dx || 1) * 900; if (Math.random() < 0.4) spawn(e.x, e.y - 14 + (Math.random() - 0.5) * 20, Math.sign(dx || 1) * 260, 0, 0.5, 2, '#ffffff', 0); } }
    if (Math.abs(e.x - ox) > 0.01) e.face = e.x > ox ? 1 : -1;
    if (state !== 'play') continue;
    const top = e.y - e.h;
    if (overlap(p.x - p.hw + 2, p.y - p.h + 4, p.x + p.hw - 2, p.y, e.x - e.hw, top, e.x + e.hw, e.y)) {
      if (stompable(e, top)) { e.alive = false; e.dead = 0.45; if (netClient()) netKill.push(lv.enemies.indexOf(e)); p.vy = inp.jump ? -760 : -520; p.jumping = inp.jump; score += 50; enemiesStomped++; recordStomp(e.key); sfx('zap'); buzz(30); burst(e.x, e.y - e.h / 2, 14, ['#ffffff', '#ffe08a', '#c9b6ff'], 240, 0.5); }
      else hurt(e.x);
    }
  }
}
function updHazards(dt) {
  const p = pl, s = S() * (1 / D().vent);
  if (hz()) for (const v of lv.vents) {
    v.t += dt * s; const ph = v.t % 2.8; v.ph = ph;
    if (ph > 1.5 && ph < 2.0 && Math.random() < 0.5) spawn(v.x + (Math.random() - 0.5) * 16, v.y - 4, (Math.random() - 0.5) * 40, -120, 0.35, 2, '#ffb347', 0);
    if (ph >= 2.0 && Math.abs(v.x - p.x) < 600) { if (Math.random() < 0.8) spawn(v.x + (Math.random() - 0.5) * 18, v.y - 10, (Math.random() - 0.5) * 30, -280 - Math.random() * 120, 0.35, 4, Math.random() < 0.5 ? '#ff6a2a' : '#ffd25a', 0);
      if (state === 'play' && overlap(p.x - p.hw, p.y - p.h, p.x + p.hw, p.y, v.x - 12, v.y - 3 * T, v.x + 12, v.y)) hurt(v.x); }
  }
  if (hz()) for (const ic of lv.icicles) {
    if (ic.st === 0) { if (Math.abs(p.x - ic.x) < 46 && p.y > ic.y) { ic.st = 1; ic.t = 0.38; sfx('blip'); } }
    else if (ic.st === 1) { ic.t -= dt; if (ic.t <= 0) ic.st = 2; }
    else if (ic.st === 2) { ic.vy += GRAV * dt; ic.y += ic.vy * dt; const k = tk(Math.floor(ic.x / T), Math.floor((ic.y + 28) / T)); if (SOLID[k] || ic.y > LH) { ic.st = 3; burst(ic.x, ic.y + 26, 12, ICE, 200, 0.5, 900, 3); sfx('blip'); }
      if (state === 'play' && overlap(p.x - p.hw, p.y - p.h, p.x + p.hw, p.y, ic.x - 8, ic.y, ic.x + 8, ic.y + 28)) { hurt(ic.x); ic.st = 3; } }
  }
  for (const sp of lv.springs) { sp.t = Math.max(0, sp.t - dt); if (state === 'play' && p.vy > 0 && overlap(p.x - p.hw, p.y - 6, p.x + p.hw, p.y, sp.x - 16, sp.y - 16, sp.x + 16, sp.y)) { p.vy = -1050; p.jumping = false; p.sq = -0.35; sp.t = 0.3; sfx('whoosh'); burst(sp.x, sp.y - 14, 8, ['#ffffff', '#ff6b6b'], 180, 0.4, 400, 3); } }
  if (!hz()) lv.waves.length = 0;
  for (const w of lv.waves) { w.x += w.dir * 300 * S() * dt; w.t -= dt; if (Math.random() < 0.6) spawn(w.x, w.y - Math.random() * 22, -w.dir * 30, -30, 0.5, 4, Math.random() < 0.5 ? '#9a8ab8' : '#cbbde6', -30);
    if (state === 'play' && overlap(p.x - p.hw, p.y - p.h, p.x + p.hw, p.y, w.x - 14, w.y - 24, w.x + 14, w.y)) hurt(w.x); }
  lv.waves = lv.waves.filter((w) => w.t > 0 && w.x > lv.arena.x0 && w.x < lv.arena.x1);
}
function updBoss(dt) {
  const b = lv.boss, a = lv.arena; if (!b || !a) return;
  if (!hz()) { if (lv.goal && lv.goal.hidden) lv.goal.hidden = false; if (a.on) { a.on = false; b.active = false; camLock = false; section(WORLDS[world].music); } return; }
  if (!a.on && b.alive && pl.x > a.trig && state === 'play') {
    a.on = true; b.x0 = b.x; section('boss'); addShake(5); camLock = true;
    if (runMode === 'story') dialog(STORY.levels[li].boss, () => { state = 'play'; b.active = true; }); else b.active = true;
  }
  if (!b.alive) { if (b.dead > 0) { b.dead -= dt; if (Math.random() < 0.7) spawn(b.x + (Math.random() - 0.5) * 80, b.y - Math.random() * 120, (Math.random() - 0.5) * 120, -80, 0.8, 6, Math.random() < 0.5 ? '#b9a8d8' : '#ffffff', -40); } return; }
  if (!b.active || state !== 'play') return;
  const s = S(); b.inv = Math.max(0, b.inv - dt); b.sq *= Math.pow(0.01, dt);
  if (b.st === 'walk') { b.face = pl.x > b.x ? 1 : -1; b.x += b.face * 95 * s * dt; b.t -= dt; if (b.t <= 0) { b.st = 'crouch'; b.t = 0.45; } }
  else if (b.st === 'crouch') { b.t -= dt; b.sq = 0.18; if (b.t <= 0) { b.st = 'jump'; b.vy = -860; b.vx = clamp((pl.x - b.x) / 1.0, -330, 330) * Math.sqrt(s); b.sq = -0.2; } }
  else if (b.st === 'jump') { b.vy += GRAV * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y >= b.gy && b.vy > 0) { b.y = b.gy; b.st = 'rest'; b.t = 0.75; b.sq = 0.25; addShake(10); sfx('boom'); buzz(60); lv.waves.push({ x: b.x - 44, y: b.gy, dir: -1, t: 2.4 }, { x: b.x + 44, y: b.gy, dir: 1, t: 2.4 }); burst(b.x, b.gy, 18, ['#9a8ab8', '#e6dcff', '#ffffff'], 300, 0.6, 600, 4); } }
  else { b.t -= dt; if (b.t <= 0) { b.st = 'walk'; b.t = 1.3 + Math.random() * 0.7; } }
  b.x = clamp(b.x, a.x0 + b.hw, a.x1 - b.hw);
  const top = b.y - b.h, p = pl;
  if (overlap(p.x - p.hw + 2, p.y - p.h + 4, p.x + p.hw - 2, p.y, b.x - b.hw, top, b.x + b.hw, b.y)) {
    if (p.vy > 40 && p.prevY <= top + 22) {
      p.vy = -800; p.jumping = false;
      if (b.inv <= 0) { b.hp--; b.inv = 1.1; b.sq = 0.3; score += 300; addShake(9); sfx('explode'); buzz(70); burst(b.x, top + 10, 20, ['#ffd65a', '#ffffff', '#b9a8d8'], 320, 0.6);
        if (b.hp <= 0) { b.alive = false; b.dead = 1.6; score += 1500; lv.waves.length = 0; sfx('levelup'); burst(b.x, b.y - 60, 40, ['#ffffff', '#c9b6ff', '#ffe08a'], 420, 1.0, 200, 6); lv.goal.hidden = false; lv.goal.drop = 1; section(WORLDS[world].music); } }
    } else hurt(b.x);
  }
}
function updPickups(dt) {
  const p = pl, px = p.x, py = p.y - p.h / 2;
  for (const s of lv.shards) if (!s.got && Math.abs(s.x - px) < 22 && Math.abs(s.y - py) < 34) { s.got = true; if (netClient()) netGot.push(lv.shards.indexOf(s)); score += TUNE.shard_value; sfx('coin'); burst(s.x, s.y, 6, ['#ffe066', '#fff6c0'], 150, 0.35, 300, 2); }
  for (const n of lv.notes) if (!n.got && Math.abs(n.x - px) < 26 && Math.abs(n.y - py) < 38) { n.got = true; score += 500; if (runMode !== 'custom' && runMode !== 'endless' && !creative()) noteMasks[li] |= (1 << n.id); sfx('pickup'); buzz(40); burst(n.x, n.y, 18, ['#7ff6e8', '#ffffff', '#c0a8ff'], 230, 0.7, 100, 3); toast('Silver bell note found! (' + lv.notes.filter((q) => q.got).length + '/' + lv.notes.length + ')', 2.2); }
  for (const h of lv.hearts) if (!h.got && Math.abs(h.x - px) < 24 && Math.abs(h.y - py) < 34) { h.got = true; hearts = Math.min(maxHearts(), hearts + 1); score += 100; sfx('powerup'); burst(h.x, h.y, 10, ['#ff5a6e', '#ffffff'], 180, 0.5, 200, 3); }
  for (const l of lv.lanterns) if (!l.lit && Math.abs(l.x - px) < 26 && Math.abs(l.y - p.y) < 60) { l.lit = true; checkpoint = { x: l.x, y: l.y }; sfx('select'); burst(l.x, l.y - 58, 16, ['#ffd65a', '#fff6c0', '#ff9a3c'], 160, 0.6, -50, 3); toast('Lantern lit. You will return here if you fall.' + (shopItems().length ? ' Its shop is open: tap Shop or press E.' : ''), 2.6); }
  const g = lv.goal; if (g && !g.hidden && g.drop <= 0 && Math.abs(g.x - px) < 34 && p.y > g.y - 110 && p.y <= g.y + 4) levelClear();
  signNear = -1; for (const s of lv.signs) if (Math.abs(s.x - px) < 60 && Math.abs(s.y - p.y) < 90) signNear = s.i;
  loreNear = -1;
  if (loreReadable() && lv.lore && !loreIsRead(lv.lore.i) && Math.abs(lv.lore.x - px) < 58 && Math.abs(lv.lore.y - p.y) < 90) loreNear = lv.lore.i;
}
function loreReadable() {
  return state === 'play' && !!lv && !!lv.lore && li >= 0 && li < STORY.levels.length &&
    runMode !== 'custom' && runMode !== 'endless' && runMode !== 'replay';
}
function loreIsRead(i) {
  if (lv && lv.lore && lv.lore.i === i && lv.lore.read) return true;
  return !!(window.WrenLore && typeof window.WrenLore.isRead === 'function' && window.WrenLore.isRead(i));
}
function readLoreNear() {
  if (!loreReadable() || loreNear < 0 || !lv.lore || loreIsRead(lv.lore.i)) return false;
  const i = lv.lore.i;
  let res;
  if (window.WrenLore && typeof window.WrenLore.read === 'function') res = window.WrenLore.read(i);
  else { const line = STORY.levels[i] && STORY.levels[i].lore; res = line ? { ok: true, text: line } : { ok: false }; }
  if (!res || !res.ok) return false;
  lv.lore.read = true; loreNear = -1; signShown = -1;
  sfx('pickup'); buzz(40);
  burst(lv.lore.x, lv.lore.y - 28, 18, ['#9fe8c8', '#fff4dc', '#ffe08a'], 170, 0.7, -30, 3);
  toast('Stone plaque: ' + res.text, 4.6);
  return true;
}
function updSign() {
  const el = $('sign');
  if (toastT > 0) return;
  let want = -1, text = '';
  if (state === 'play' && runMode === 'story' && signNear >= 0) { want = signNear; text = fill(STORY.levels[li].signs[signNear] || ''); }
  else if (loreReadable() && loreNear >= 0 && !loreIsRead(loreNear)) { want = -3; text = 'Mossy stone plaque: press E or ↓ to read.'; }
  if (want !== signShown) { signShown = want; if (want !== -1) { el.textContent = text; el.style.display = 'block'; toastT = 0; } else if (toastT <= 0) el.style.display = 'none'; }
}
let toastT = 0;
function toast(msg, t) { const el = $('sign'); el.textContent = msg; el.style.display = 'block'; toastT = t; signShown = -2; }

// ================= Hard mode: the Hushwraith follows the player =================
function updStalker(dt) {
  if (diffKey !== 'hard' || state !== 'play') { if (diffKey !== 'hard') lv.stalker = null; return; }
  let m = lv.stalker;
  if (!m) { m = lv.stalker = { x: pl.x - 380, y: pl.y - 150, wake: 2.2, stun: 0, t: 0, face: 1 }; if (!lv.stalkerSeen) { lv.stalkerSeen = true; toast(STORY.stalker, 3); } sfx('boom'); }
  m.t += dt;
  if (m.wake > 0) { m.wake -= dt; return; }
  if (m.stun > 0) { m.stun -= dt; m.x -= m.face * 110 * dt; m.y -= 30 * dt; return; }
  const dx = pl.x - m.x, dy = (pl.y - 34 + Math.sin(m.t * 2.2) * 14) - m.y, d = Math.hypot(dx, dy) || 1;
  const sp = (d > 520 ? 300 : 150 + Math.min(1, m.t / 40) * 35) * TUNE.difficulty;
  m.x += dx / d * sp * dt; m.y += dy / d * sp * dt * 0.8; m.face = dx >= 0 ? 1 : -1;
  if (Math.random() < 0.3) spawn(m.x - m.face * 16 + (Math.random() - 0.5) * 20, m.y + 8 + (Math.random() - 0.5) * 24, -m.face * 40, -16, 0.6, Math.random() < 0.3 ? 4 : 2, Math.random() < 0.5 ? '#3a2856' : '#9a7ce0', -10);
  if (overlap(pl.x - pl.hw, pl.y - pl.h, pl.x + pl.hw, pl.y, m.x - 18, m.y - 24, m.x + 18, m.y + 18)) {
    if (pl.vy > 40 && pl.prevY <= m.y - 8) { pl.vy = inp.jump ? -760 : -560; pl.jumping = inp.jump; m.stun = 1.8; score += 25; sfx('zap'); buzz(30); addShake(4); burst(m.x, m.y - 6, 16, ['#c9b6ff', '#ff4fa0', '#ffffff'], 260, 0.5); }
    else { hurt(m.x); m.stun = 1.2; }
  }
}
function drawStalker(cx, cy) {
  const m = lv.stalker; if (!m) return; const t = gameTime, f = m.face;
  const x = Math.round(m.x - cx), y = Math.round(m.y - cy + Math.sin(t * 3) * 3);
  if (x < -30 || x > VW + 30) { const ex = x < 0 ? 10 : VW - 22, ey = clamp(y, 70, VH - 30); bx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 8); bx.fillStyle = '#1d1230'; bx.fillRect(ex - 2, ey - 12, 16, 24); bx.fillStyle = '#ff4fa0'; bx.fillRect(ex + 2, ey - 3, 4, 4); bx.fillRect(ex + 8, ey - 3, 4, 4); bx.globalAlpha = 1; return; }
  bx.globalAlpha = (m.wake > 0 ? 1 - m.wake / 2.2 : 1) * (m.stun > 0 && Math.floor(t * 16) % 2 ? 0.45 : 1);
  bx.fillStyle = 'rgba(120,80,200,0.16)'; bx.fillRect(x - 32, y - 38, 64, 66); bx.fillRect(x - 26, y - 44, 52, 78);
  bx.fillStyle = '#1b1030'; bx.fillRect(x - 16, y - 30, 32, 12); bx.fillRect(x - 20, y - 20, 40, 32);
  for (let k = 0; k < 5; k++) { const h = 6 + Math.round((Math.sin(t * 9 + k * 1.7) + 1) * 5); bx.fillRect(x - 20 + k * 8, y + 12, 6, h); }
  bx.fillStyle = '#3a2856'; bx.fillRect(x - 12, y - 26, 24, 26); bx.fillStyle = '#6a4c9c'; bx.fillRect(x - 16, y - 30, 32, 3); bx.fillRect(x - 20, y - 20, 3, 28); bx.fillRect(x + 17, y - 20, 3, 28);
  bx.fillStyle = '#07040d'; bx.fillRect(x - 9, y - 21, 18, 16);
  const blink = Math.sin(t * 1.3) > 0.97 ? 1 : 3; bx.fillStyle = '#ff4fa0'; bx.fillRect(x + f * 2 - 7, y - 16, 4, blink); bx.fillRect(x + f * 2 + 3, y - 16, 4, blink); bx.fillStyle = '#ffd0ea'; bx.fillRect(x + f * 2 - 6, y - 16, 2, 1); bx.fillRect(x + f * 2 + 4, y - 16, 2, 1);
  const reach = Math.round(Math.sin(t * 5) * 3); bx.fillStyle = '#1b1030'; bx.fillRect(f > 0 ? x + 18 : x - 30, y - 6 + reach, 12, 5); bx.fillStyle = '#c9b6ff'; for (let k = 0; k < 3; k++) bx.fillRect(f > 0 ? x + 30 : x - 32, y - 7 + reach + k * 3, 2, 2);
  bx.globalAlpha = 1;
}

// ================= startup animation: the lantern wakes the five bells =================
const INTRO_LEN = 6.4;
function startIntro() { document.body.classList.add('intro'); state = 'intro'; introT = 0; $('introSkip').hidden = false; $('pauseBtn').style.visibility = 'hidden'; }
function endIntro() {
  if (state !== 'intro') return; $('introSkip').hidden = true; document.body.classList.remove('intro');
  if (!fadeC || fadeC.width !== VW || fadeC.height !== VH) fadeC = mkCanvas(VW, VH);
  const g = fadeC.getContext('2d'); g.clearRect(0, 0, VW, VH); g.drawImage(buf, 0, 0);
  showTitle(); fadeA = 1; sfx('select');
}
const easeBack = (k) => { k = clamp(k, 0, 1) - 1; return 1 + k * k * (2.7 * k + 1.7); };
function introBell(x, y, s, lit) {
  const c = lit ? ['#ffd65a', '#c88a2a', '#fff6c0'] : ['#3a2c55', '#241a3a', '#5a4880'];
  bx.fillStyle = c[1]; bx.fillRect(x - 2 * s, y - 14 * s, 4 * s, 3 * s);
  bx.fillStyle = c[0]; bx.fillRect(x - 5 * s, y - 11 * s, 10 * s, 4 * s); bx.fillRect(x - 6 * s, y - 7 * s, 12 * s, 5 * s); bx.fillRect(x - 8 * s, y - 2 * s, 16 * s, 3 * s);
  bx.fillStyle = c[2]; bx.fillRect(x - 4 * s, y - 10 * s, 2 * s, 7 * s);
  bx.fillStyle = c[1]; bx.fillRect(x - 8 * s, y + s, 16 * s, s); bx.fillRect(x - s, y + 2 * s, 2 * s, 2 * s);
}
function drawIntro() {
  const t = introT, u = Math.min(VW, VH) / 576, cxm = VW / 2, cym = VH * 0.46;
  bx.fillStyle = '#0b0716'; bx.fillRect(0, 0, VW, VH);
  // night sky: stepped bands and twinkling stars
  for (let k = 0; k < 6; k++) { bx.fillStyle = ['#0b0716', '#110a20', '#170d2a', '#1d1133', '#24163c', '#2c1b46'][k]; bx.fillRect(0, Math.round(VH * (0.45 + k * 0.09)), VW, Math.ceil(VH * 0.09) + 1); }
  for (let k = 0; k < 70; k++) { const sx = hash(k * 31 + 7) * VW, sy = hash(k * 17 + 3) * VH * 0.7, tw = Math.sin(t * (2 + hash(k) * 3) + k); bx.globalAlpha = clamp(t * 0.8 - hash(k * 5) * 0.6, 0, 1) * (0.45 + 0.4 * tw); bx.fillStyle = k % 9 ? '#d8d0ff' : '#ffe9a8'; const z = k % 7 ? 2 : 3; bx.fillRect(Math.round(sx), Math.round(sy), z, z); }
  bx.globalAlpha = 1;
  // the Hush: rolling fog, pushed back once the bells ring
  const clear = clamp((t - 3.0) / 1.6, 0, 1);
  for (let k = 0; k < 14; k++) { const fy = VH * (0.52 + k * 0.035), off = Math.sin(t * 0.7 + k * 1.3) * 60 * u; const push = clear * VW * 0.6 * (k % 2 ? 1 : -1); bx.globalAlpha = (0.16 + 0.02 * k) * (1 - clear * 0.85); bx.fillStyle = k % 2 ? '#4a3a6a' : '#3a2c58'; bx.fillRect(Math.round(-80 + off + push), Math.round(fy), Math.round(VW + 160), Math.round(22 * u)); }
  bx.globalAlpha = 1;
  // the lantern flame wakes
  const la = clamp((t - 0.5) / 0.9, 0, 1);
  if (la > 0) {
    const ly = cym + 40 * u, fl = Math.sin(t * 17) * 1.5 + Math.sin(t * 7) * 1.2, gr = (40 + la * 70 + Math.sin(t * 5) * 6) * u;
    bx.globalCompositeOperation = 'lighter';
    for (let k = 4; k >= 1; k--) { bx.globalAlpha = 0.07 * la; bx.fillStyle = '#ffb347'; const r = Math.round(gr * k / 2.2); bx.beginPath(); bx.arc(Math.round(cxm), Math.round(ly), r, 0, Math.PI * 2); bx.fill(); }
    bx.globalCompositeOperation = 'source-over'; bx.globalAlpha = la;
    const q = Math.max(2, Math.round(3 * u));
    bx.fillStyle = '#2b1d3c'; bx.fillRect(cxm - 5 * q, ly - 9 * q, 10 * q, 2 * q); bx.fillRect(cxm - 4 * q, ly + 5 * q, 8 * q, 2 * q); bx.fillRect(cxm - 5 * q, ly - 7 * q, q, 12 * q); bx.fillRect(cxm + 4 * q, ly - 7 * q, q, 12 * q); bx.fillRect(cxm - q, ly - 12 * q, 2 * q, 3 * q);
    bx.fillStyle = '#ff7a2a'; bx.fillRect(Math.round(cxm - 2 * q), Math.round(ly - 4 * q - fl), 4 * q, Math.round(7 * q + fl));
    bx.fillStyle = '#ffd65a'; bx.fillRect(Math.round(cxm - q), Math.round(ly - 2 * q - fl), 2 * q, Math.round(5 * q + fl));
    bx.fillStyle = '#fff6c0'; bx.fillRect(cxm - Math.round(q / 2), ly, q, 2 * q);
    bx.globalAlpha = 1;
    if (Math.random() < 0.5) spawn(cxm + (Math.random() - 0.5) * 12 * u, ly - 10 * u, (Math.random() - 0.5) * 30, -60 - Math.random() * 50, 1, 2, Math.random() < 0.5 ? '#ffd65a' : '#ff9a3c', -20);
  }
  // five bells rise in an arc and ring one after another
  for (let k = 0; k < 5; k++) {
    const t0 = 1.5 + k * 0.28, rise = easeBack((t - t0) / 0.6); if (t < t0) continue;
    const ang = Math.PI * (1.15 + k * 0.175), R = Math.min(VW * 0.42, 250 * u);
    const bxp = Math.round(cxm + Math.cos(ang) * R), byp = Math.round(cym + 40 * u + Math.sin(ang) * R * 0.75 + (1 - rise) * VH * 0.5);
    const ring = 2.4 + k * 0.16, lit = t >= ring, sw = lit ? Math.sin((t - ring) * 14) * Math.max(0, 1 - (t - ring) * 0.8) * 4 * u : 0;
    if (lit && !introRung[k]) { introRung[k] = 1; sfx('coin'); burst(bxp, byp - 10 * u, 14, ['#ffd65a', '#fff6c0', '#ffffff'], 220, 0.7, 120, 3); }
    if (lit) { const rr = (t - ring) * 200 * u; if (rr < 260 * u) { bx.strokeStyle = 'rgba(255,214,90,' + (0.7 * (1 - rr / (260 * u))).toFixed(3) + ')'; bx.lineWidth = Math.max(2, 3 * u); bx.beginPath(); bx.arc(bxp, byp - 10 * u, rr, 0, Math.PI * 2); bx.stroke(); } }
    introBell(Math.round(bxp + sw), byp, Math.max(2, Math.round(3 * u)), lit);
  }
  // particles (screen space during the intro)
  for (let i = 0; i < PN; i++) if (PL[i] > 0) { const a = PL[i] / PM[i]; bx.globalAlpha = a > 0.5 ? 1 : a * 2; bx.fillStyle = PC[i]; const s = PS[i]; bx.fillRect(Math.round(PX[i] - s / 2), Math.round(PY[i] - s / 2), s, s); }
  bx.globalAlpha = 1;
  // title letters drop in
  const words = [['WREN AND THE', 0.42, 26], ['SILENT BELLS', 0.6, 54]];
  let n = 0;
  for (const [w, yy, sz] of words) {
    const fs = Math.round(Math.min(sz * u * 1.25, VW / (w.length * 0.66))), sp = fs * 0.64, x0 = cxm - (w.length - 1) * sp / 2;
    for (let k = 0; k < w.length; k++, n++) {
      const t0 = 3.3 + n * 0.05, e = easeBack((t - t0) / 0.45); if (t < t0 || w[k] === ' ') continue;
      bx.globalAlpha = clamp((t - t0) * 4, 0, 1);
      txt(w[k], Math.round(x0 + k * sp), Math.round(VH * (yy - 0.3) + e * VH * 0.3 - (1 - e) * 40), fs, 'center', sz > 30 ? '#ffd65a' : '#ffe9c8');
    }
  }
  bx.globalAlpha = clamp((t - 4.7) * 2, 0, 1);
  if (bx.globalAlpha > 0) txt('a lantern-keeper’s tale', cxm, Math.round(VH * 0.71), Math.round(18 * u + 6), 'center', '#c9b6ff');
  bx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 4); txt('tap or press any key to skip', cxm, VH > VW ? Math.round(VH * 0.82) : VH - Math.round(22 * u + 8), Math.round(12 * u + 6), 'center', '#9a8ab8');
  // closing flash
  const fl2 = clamp(1 - Math.abs(t - 5.1) * 3, 0, 1); if (fl2 > 0) { bx.globalAlpha = fl2 * 0.6; bx.fillStyle = '#fff6c0'; bx.fillRect(0, 0, VW, VH); }
  const out = clamp((t - (INTRO_LEN - 0.7)) / 0.7, 0, 1); if (out > 0) { bx.globalAlpha = out * 0.85; bx.fillStyle = '#140d22'; bx.fillRect(0, 0, VW, VH); }
  bx.globalAlpha = 1;
}
const introRung = [0, 0, 0, 0, 0];

// ================= camera =================
let camLock = false;
function camTarget() {
  let tx = pl.x - VW * 0.42 + pl.face * 30, ty;
  const a = lv.arena;
  if (a && a.on) { const aw = a.x1 - a.x0; tx = aw <= VW ? a.x0 + aw / 2 - VW / 2 : clamp(tx, a.x0, a.x1 - VW); }
  else tx = clamp(tx, 0, lv.w * T - VW);
  if (VH >= LH) ty = LH - VH * 0.82; else ty = clamp(pl.y - VH * 0.62, 0, LH - VH);
  return [tx, ty];
}
function snapCam() { const [x, y] = camTarget(); camX = x; camY = y; }
function updCam(dt) { const [x, y] = camTarget(); camX += (x - camX) * Math.min(1, dt * 7); camY += (y - camY) * Math.min(1, dt * 5); }

// ================= flow =================
function fill(s) { return String(tr(s)).replace(/\{hero\}/g, heroName()); }
let dq = null, di = 0, dcb = null, dChars = [], dShown = 0, dTyping = false, dTypeAcc = 0, dFull = '', bossBar = null;
const DIALOG_CPS = 46; // characters per second for the typewriter reveal
function dialogReveal() {
  $('dText').textContent = dChars.slice(0, dShown).join('');
  $('dlg').classList.toggle('typing', dTyping);
}
function finishTyping() {
  if (!dq || !dTyping) return false;
  dShown = dChars.length; dTyping = false; dTypeAcc = 0; dialogReveal(); return true;
}
function updDialog(dt) {
  if (!dq || !dTyping) return false;
  dTypeAcc += dt * DIALOG_CPS;
  const add = Math.floor(dTypeAcc);
  if (add > 0) {
    dTypeAcc -= add; dShown = Math.min(dChars.length, dShown + add);
    if (dShown >= dChars.length) dTyping = false;
    dialogReveal();
  }
  return true;
}
function dialog(lines, cb) {
  if (!lines || !lines.length) { if (cb) cb(); return; }
  dq = lines; di = 0; dcb = cb; state = 'story'; $('sign').style.display = 'none'; signShown = -1; showLine(); $('dlg').classList.add('show');
}
function showLine() {
  const [who, text] = dq[di];
  const hero = who === 'hero'; const sp = hero ? [heroName(), skin === 'sable' && canUseSable() ? 'pr_sable' : 'pr_wren'] : who === 'lost' ? [trf('{0} of {1}', STORY.lost[lostIdx()][0], STORY.lost[lostIdx()][1]), '', villagerPortrait(lv.lost ? lv.lost.k : li % 8)] : SPEAKER[who];
  $('dName').textContent = sp[0]; dFull = fill(text); dChars = Array.from(dFull); dShown = 0; dTypeAcc = 0; dTyping = dChars.length > 0; dialogReveal();
  const por = $('dPor'); if (sp[2]) { por.src = sp[2]; por.style.visibility = 'visible'; } else if (window.ASSETS && window.ASSETS[sp[1]]) { const dp = hero ? dyed(sp[1]) : null; por.src = dp && dp.tagName === 'CANVAS' ? (dp._u || (dp._u = dp.toDataURL())) : window.ASSETS[sp[1]]; por.style.visibility = 'visible'; } else por.style.visibility = 'hidden';
  por.style.transform = hero ? '' : 'scaleX(1)';
}
function closeDialog() { $('dlg').classList.remove('show', 'typing'); dq = null; dTyping = false; dChars = []; dShown = 0; dTypeAcc = 0; }
function advance(all) {
  if (!dq) return;
  if (!all && finishTyping()) { sfx('select'); return; } // any press/hold during the reveal finishes the line
  sfx('select'); di = all ? dq.length : di + 1;
  if (di >= dq.length) { closeDialog(); const cb = dcb; dcb = null; pl.jbuf = 0; if (cb) cb(); } else showLine();
}
function showOv(id) { if (cpNear) { cpNear = false; $('cpShop').hidden = true; } for (const o of ['titleOv', 'playOv', 'setOv', 'profOv', 'quitOv', 'clearOv', 'overOv', 'finOv', 'trialOv', 'trialEndOv', 'shopOv', 'modeOv', 'makerOv', 'crOv', 'punOv', 'cdOv', 'srcOv', 'codeOv', 'sprOv', 'lvlOv']) $(o).classList.toggle('show', o === id); $('pauseBtn').style.visibility = id ? 'hidden' : 'visible'; }
function startRun(i) { swUsed = false; score = 0; lives = Math.round(TUNE.lives); startLevel(i, 'story', false); }
function startLevel(i, mode, skipIntro, L) {
  stopCoinRain();
  if (mode !== 'custom') leaveEditor();
  if (mode !== 'custom' && diffKey === 'creative') setDiff('normal'); // Creative tools stay in the Level maker
  runMode = mode; li = i; fadeA = 0; lv = L || buildLevel(i); trailReset(); if (mode !== 'custom') CODE = null; world = lv.world; buildAtlas(); cacheKey = '';
  resetPlayer(lv.start); hearts = maxHearts(); checkpoint = null; levelTime = 0; levelStartScore = score; camLock = false; enemiesStomped = 0; deathCount = 0; loreNear = -1; signNear = -1; signShown = -1;
  for (const n of lv.notes) n.had = mode !== 'custom' && !!(noteMasks[i] & (1 << n.id));
  pl.visible = true; if (creative()) crLabels();
  crumbReset(); showOv(null); section(WORLDS[world].music); lvToast = 2.8; snapCam(); closeDialog();
  if (mode === 'trial') { trialT = 0; ghostRec = []; ghostAcc = 0; ghostPlay = trials[i] && trials[i].g ? decodeGhost(trials[i].g) : null; state = 'play'; }
  else if (skipIntro) { state = 'play'; crHint(); }
  else dialog(STORY.levels[i].intro, () => { state = 'play'; maybeTut(); crHint(); });
  REPLAY = null; replayDone = false;
  runBegin();
  try { window.dispatchEvent(new CustomEvent('wren:levelstart', { detail: { level: i, mode } })); } catch (e) { /* no listeners */ }
}
function levelClear() {
  if (creative() && runMode === 'story' && li === LV_MAIN - 1) { punish(); return; }
  if (netOn()) { if (NET.isHost) netSeq++; else netWin = 1; }
  if (lv.lost && (lv.lost.st === 'wait' || lv.lost.st === 'talk') && vilMode()) { lv.lost.st = 'follow'; lv.lost.x = pl.x - 40; lv.lost.y = pl.y; }
  const key = bellKeyForLevel(), bc = currentBellColor();
  if (lastBell !== key) { lastBell = key; saveGame(); }
  state = 'ring'; ringT = 1.9; lv.goal.swing = 1; sfx('win'); buzz(90); addShake(4); burst(lv.goal.x, lv.goal.y - 70, 30, [bc, '#ffffff', hexRgba(bc, 0.75)], 340, 0.9, 200, 4); startCoinRain(); M && M.setIntensity && M.setIntensity(0.9); }
function afterRing() {
  if (runMode === 'ta' || runMode === 'tafull') { runSubmit(); if (window.WrenTimeAttack) window.WrenTimeAttack.onLevelClear(); else { state = 'clear'; } startCoinRain(); return; }
  if (runMode === 'trial') { trialFinish(); return; }
  if (runMode === 'custom') { customDone(); return; }
  if (runMode === 'endless') { startRoad(); return; }
  dialog(STORY.levels[li].outro, startRoad);
}
function finishStoryLevel() {
  if (runMode === 'endless') { infClear(); return; }
  runSubmit(); startCoinRain();
  const L = LEVELS[li]; const got = lv.shards.filter((s) => s.got).length, ng = lv.notes.filter((n) => n.got).length;
  if (creative()) { // creative runs never save, score or reach the ending
    state = 'clear'; $('clTitle').textContent = lvCode(li) + ' ' + lvName(li) + ' cleared!';
    $('clStats').innerHTML = `Chime shards: <b>${got}/${lv.shards.length}</b><br>Time: <b>${fmtT(levelTime)}</b><br>Creative run: nothing is saved or scored.`;
    setBtn($('clNext'), L.bonus ? 'star' : 'next', L.bonus ? 'Back to the title' : 'Next level'); showOv('clearOv'); section('menu'); return;
  }
  const timeBonus = Math.max(0, Math.round(L.par - levelTime)) * 10, clearBonus = 1000;
  score += timeBonus + clearBonus; cleared[li] = true;
  if (li < LV_MAIN - 1) unlocked = Math.max(unlocked, li + 1); if (L.bonus) bonusCleared = true;
  bestScore = Math.max(bestScore, score); P.post('whimcade:score', { score });
  saveGame();
  try { window.dispatchEvent(new CustomEvent('wren:storyclear', { detail: { level: li, mode: runMode, difficulty: diffKey, time: levelTime, score, shards: got, shardsTotal: lv.shards.length, notes: ng, notesTotal: lv.notes.length, deaths: deathCount, stomps: enemiesStomped } })); } catch (e) { /* no listeners */ }
  if (li === LV_MAIN - 1) { showFinale(); return; }
  state = 'clear';
  $('clTitle').textContent = lvCode(li) + ' ' + lvName(li) + ' cleared!';
  $('clStats').innerHTML = `Chime shards: <b>${got}/${lv.shards.length}</b><br>Silver bell notes: <b>${ng}/${lv.notes.length}</b><br>Time: <b>${fmtT(levelTime)}</b> · time bonus <b>+${timeBonus}</b><br>Bell bonus: <b>+${clearBonus}</b><br>Score: <b>${score}</b>`;
  setBtn($('clNext'), L.bonus ? 'star' : 'next', L.bonus ? 'Back to the title' : netClient() ? 'Next level (the host leads)' : 'Next level');
  showOv('clearOv'); section('menu');
}
// ================= v0.18.0 replay playback =================
function startReplay(rec) {
  if (!rec || !Array.isArray(rec.frames) || !rec.frames.length) return false;
  stopCoinRain();
  const idx = clamp(rec.level | 0, 0, LEVELS.length - 1);
  runMode = 'replay'; li = idx; lv = buildLevel(idx); world = lv.world; buildAtlas(); cacheKey = '';
  resetPlayer(lv.start); pl.visible = true; hearts = maxHearts(); checkpoint = null; camLock = false;
  levelTime = typeof rec.time === 'number' ? rec.time : 0;
  REPLAY = rec; replayT = 0; replayFrame = 0; replayPick = 0; replayDone = false;
  // Pickups start where the run started: everything still on the level. Collecting
  // is then replayed from the recording's `picks` timeline, so a shard vanishes when
  // the runner took it instead of being hidden from the first frame by the final mask.
  // Older replays have no timeline, so their pickups stay visible for the whole watch.
  for (const s of lv.shards) s.got = false;
  for (const h of lv.hearts) h.got = false;
  for (const n of lv.notes) { n.had = false; n.got = false; }
  applyReplayPicks(0);
  showOv(null); state = 'replay'; section(WORLDS[world].music); snapCam(); toast('Replay: ' + lvCode(li) + ' ' + lvName(li), 1.8);
  return true;
}
// picks: [seconds, kind, index] with kind 0 = chime shard, 1 = heart apple, 2 = silver note.
function applyReplayPicks(t) {
  const list = REPLAY && REPLAY.picks; if (!Array.isArray(list) || !lv) return;
  while (replayPick < list.length) {
    const e = list[replayPick];
    if (!Array.isArray(e) || e[0] > t) break;
    const arr = e[1] === 0 ? lv.shards : e[1] === 1 ? lv.hearts : lv.notes;
    const o = arr && arr[e[2]];
    if (o) { o.got = true; if (e[1] === 2) o.had = true; }
    replayPick++;
  }
}
function stopReplay() { REPLAY = null; replayDone = false; state = 'title'; showTitle(); }
// Playback-side collection: a pickup also vanishes when the recorded runner passes
// through it. Replays saved before the `picks` timeline existed only have the final
// masks, so this is what makes their shards and heart apples disappear on contact.
function replayTouch(a, b) {
  if (!lv || !a || !b) return;
  // a respawn teleports the runner; never sweep pickups between the two points
  if (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) > 240) return;
  const rec = REPLAY || {};
  const groups = [[lv.shards, 22, 34, rec.shardMask], [lv.hearts, 24, 34, rec.heartMask], [lv.notes, 26, 38, rec.noteMask]];
  for (const [arr, rx, ry, mask] of groups) for (let i = 0; i < arr.length; i++) {
    const o = arr[i]; if (o.got) continue;
    if (Array.isArray(mask) && mask[i] === 0) continue; // the run left this one behind
    for (let k = 0; k <= 4; k++) {
      const z = k / 4, px = a[0] + (b[0] - a[0]) * z, py = a[1] + (b[1] - a[1]) * z - pl.h / 2;
      if (Math.abs(o.x - px) < rx && Math.abs(o.y - py) < ry) { o.got = true; if (arr === lv.notes) o.had = true; break; }
    }
  }
}
function applyReplayEndMasks() {
  const rec = REPLAY; if (!rec || !lv) return;
  if (Array.isArray(rec.shardMask)) for (let k = 0; k < Math.min(rec.shardMask.length, lv.shards.length); k++) if (rec.shardMask[k]) lv.shards[k].got = true;
  if (Array.isArray(rec.heartMask)) for (let k = 0; k < Math.min(rec.heartMask.length, lv.hearts.length); k++) if (rec.heartMask[k]) lv.hearts[k].got = true;
  if (Array.isArray(rec.noteMask)) for (let k = 0; k < Math.min(rec.noteMask.length, lv.notes.length); k++) if (rec.noteMask[k]) { lv.notes[k].got = true; lv.notes[k].had = true; }
}
function updateReplay(dt) {
  if (!REPLAY) { state = 'title'; showTitle(); return; }
  const fr = REPLAY.frames; replayT += dt;
  const cur = fr[replayFrame];
  let prev = cur ? [cur[1], cur[2], cur[5] !== 0 ? 1 : 0] : [pl.x, pl.y, pl.visible ? 1 : 0];
  while (replayFrame < fr.length - 1 && fr[replayFrame + 1][0] <= replayT) {
    replayFrame++;
    const nf = fr[replayFrame];
    if (nf) { if (prev[2] && nf[5] !== 0) replayTouch(prev, [nf[1], nf[2]]); prev = [nf[1], nf[2], nf[5] !== 0 ? 1 : 0]; }
  }
  const f = fr[replayFrame];
  if (f) {
    pl.x = f[1]; pl.y = f[2]; pl.face = f[3] || 1; pl.anim = f[4] || 0; pl.visible = f[5] !== 0;
    if (Array.isArray(f[6]) && lv.enemies) for (let k = 0; k < Math.min(f[6].length, lv.enemies.length); k++) { const e = lv.enemies[k], s = f[6][k]; if (s) { e.x = s[0]; e.y = s[1]; e.alive = !!s[2]; } }
    if (Array.isArray(f[7]) && lv.lost) { lv.lost.x = f[7][0]; lv.lost.y = f[7][1]; }
  }
  applyReplayPicks(replayT);
  updCam(dt);
  if (!replayDone && replayT >= fr[fr.length - 1][0] + 0.6) {
    replayDone = true; applyReplayEndMasks();
    try { window.dispatchEvent(new CustomEvent('wren:replayend', { detail: { id: REPLAY && REPLAY.id } })); } catch (e) { /* no listeners */ }
  }
}
function showFinale() {
  section('ending'); sfx('levelup');
  if (window.ASSETS && window.ASSETS.ending) { $('finImg').src = window.ASSETS.ending; $('finImg').hidden = false; }
  $('finText').innerHTML = STORY.ending.map((pg) => '<p style="margin:6px 0">' + pg.map((s) => esc(fill(s)).replace(/\{gib\}/g, '<span class="gib"></span>')).join('<br>') + '</p>').join('');
  const notes = noteMasks.slice(0, LV_MAIN).reduce((a, m) => a + popc(m), 0);
  $('finStats').innerHTML = `Final score: <b>${score}</b><br>Silver bell notes found: <b>${notes}/${LV_MAIN * 3}</b>`;
  P.post('whimcade:complete'); P.post('whimcade:score', { score });
  if (hsBoard && hsBoard.add(score)) celebrate();
  $('hsFin').appendChild($('hsBox')); showOv(null); saveGame(); startEnding();
}
const GIB = 'ΨЖѮ§¥ƺΔΩ#%&@ҖЯ¿ʘ░▒▓█ϞϠҨ';
const gibStr = (seed, n) => { let o = ''; for (let k = 0; k < n; k++) o += GIB[Math.floor(hash(seed * 31 + k * 7 + 1) * GIB.length)]; return o; };
function startEnding() {
  END_TL.length = 0; let t = 0.9;
  STORY.ending.forEach((pg, p) => { const last = p === STORY.ending.length - 1, lines = pg.map((s) => { const r = { s, t }; t += 1.8; return r; }); END_TL.push({ lines, t0: lines[0].t, t1: t + 1.4, last }); t += 1.4 + (last ? 0 : 1.0); });
  END_TL.fade = t + 0.8; END_TL.total = END_TL.fade + 3.6;
  state = 'ending'; endClk = 0; document.body.classList.add('ending'); $('endSkip').hidden = false; $('dlg').classList.remove('show'); $('sign').style.display = 'none';
}
function endEnding() { if (state !== 'ending') return; state = 'fin'; document.body.classList.remove('ending'); $('endSkip').hidden = true; showOv('finOv'); gibEls = Array.from($('finText').querySelectorAll('.gib')); gibT = 0; }
function wrapLine(s, maxW) { const out = []; let cur = ''; for (const w of s.split(' ')) { const nx = cur ? cur + ' ' + w : w; if (cur && bx.measureText(nx).width > maxW) { out.push(cur); cur = w; } else cur = nx; } if (cur) out.push(cur); return out; }
function drawEnding() {
  const t = endClk; bx.globalAlpha = 1; bx.fillStyle = '#06030e'; bx.fillRect(0, 0, VW, VH);
  for (let k = 0; k < 90; k++) { bx.globalAlpha = 0.35 + 0.35 * Math.sin(t * (1 + hash(k) * 2) + k); bx.fillStyle = k % 7 ? '#ffffff' : '#ffd9a0'; const z = k % 5 ? 2 : 3; bx.fillRect(Math.floor(hash(k * 13 + 5) * VW), Math.floor(hash(k * 29 + 1) * VH), z, z); }
  const pr = VH * 0.55, px = VW * 0.8, py = VH * 1.2; bx.globalAlpha = 1; bx.fillStyle = '#6a4c9c'; bx.beginPath(); bx.arc(px, py, pr + 4, 0, Math.PI * 2); bx.fill(); bx.fillStyle = '#21143d'; bx.beginPath(); bx.arc(px, py, pr, 0, Math.PI * 2); bx.fill();
  bx.fillStyle = '#2f1d52'; bx.beginPath(); bx.arc(px - pr * 0.35, py - pr * 0.62, pr * 0.16, 0, Math.PI * 2); bx.arc(px + pr * 0.12, py - pr * 0.8, pr * 0.1, 0, Math.PI * 2); bx.fill();
  const lp = END_TL[END_TL.length - 1];
  if (t > lp.t0 - 0.3) { const m = clamp((t - lp.t0 + 0.3) / 2.2, 0, 1), mx = VW * 0.06 + (px - pr * 0.3 - VW * 0.06) * m, my = VH * 0.06 + (py - pr * 0.95 - VH * 0.06) * m;
    if (m < 1) for (let k = 0; k < 14; k++) { bx.globalAlpha = 1 - k / 14; bx.fillStyle = k < 3 ? '#fff6c0' : '#ff9a3c'; const z = 7 - (k >> 1) / 2; bx.fillRect(Math.round(mx - k * 10), Math.round(my - k * 6), z, z); }
    else { const f = clamp(1 - (t - lp.t0 - 1.9) / 1.4, 0, 1); bx.globalAlpha = f * 0.7; bx.fillStyle = '#ffd9a0'; bx.fillRect(0, 0, VW, VH); }
  }
  const fs = Math.round(clamp(VW / 26, 16, 26)), lh = Math.round(fs * 1.35); bx.font = 'bold ' + fs + 'px "Courier New",monospace';
  for (const pg of END_TL) {
    if (t < pg.t0) continue; const out = pg.last ? 1 : clamp(1 - (t - pg.t1) / 1.0, 0, 1); if (out <= 0) continue;
    const rows = []; for (const ln of pg.lines) { const a = clamp((t - ln.t) / 0.9, 0, 1) * out, gib = ln.s.indexOf('{gib}') >= 0; let q = 0; const str = fill(ln.s).replace(/\{gib\}/g, () => gibStr(Math.floor(t * 11) + (q++) * 97, 9)); for (const w of wrapLine(str, VW * 0.86)) rows.push([w, a, gib]); }
    let y = Math.round(VH * 0.4 - rows.length * lh / 2);
    for (const r of rows) { y += lh; if (r[1] <= 0) continue; if (r[2]) { bx.globalAlpha = r[1] * 0.8; txt(r[0], VW / 2 + ((Math.floor(t * 20) % 3) - 1) * 2, y, fs, 'center', '#ff4fa0'); } bx.globalAlpha = r[1]; txt(r[0], VW / 2, y, fs, 'center', '#f4ecff'); }
  }
  bx.globalAlpha = 1; if (t > END_TL.fade) { bx.globalAlpha = clamp((t - END_TL.fade) / 3.2, 0, 1); bx.fillStyle = '#000000'; bx.fillRect(0, 0, VW, VH); bx.globalAlpha = 1; }
}
function gameOver() {
  state = 'over'; section('menu'); sfx('gameover');
  $('ovStats').innerHTML = `Score: <b>${score}</b><br>Reached: <b>${lvCode(li)} ${esc(lvName(li))}</b>`;
  P.post('whimcade:score', { score }); bestScore = Math.max(bestScore, score);
  if (hsBoard && hsBoard.add(score)) celebrate();
  $('hsOver').appendChild($('hsBox')); showOv('overOv'); saveGame(); swSync();
}
function celebrate() { toast('★ New best score!', 2.5); burst(pl.x, pl.y - 40, 30, ['#ffd65a', '#ffffff', '#8ee55a'], 360, 1, 300, 4); }
function retryLevel() { lives = Math.round(TUNE.lives); score = levelStartScore; if (runMode === 'endless' && INF) { startInf(INF.n); return; } startLevel(li, 'story', true); }
function popc(m) { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmtT = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };

// title backdrop: the worlds in turn, Mossbell Meadow to Frostvane Peaks, cross-faded
function titleWorld(i) {
  li = i; world = LEVELS[i].world;
  if (!TCACHE[i]) { const L = buildLevel(i); buildAtlas(); TCACHE[i] = { lv: L, atlas }; }
  lv = TCACHE[i].lv; atlas = TCACHE[i].atlas; cacheKey = '';
}
function nextTitleWorld() {
  if (!fadeC || fadeC.width !== VW || fadeC.height !== VH) fadeC = mkCanvas(VW, VH);
  const g = fadeC.getContext('2d'); g.clearRect(0, 0, VW, VH); g.drawImage(buf, 0, 0); fadeA = 1;
  tCyc = 0; titleWorld((li + 1) % LV_MAIN);
}
function showTitle(to) {
  stopCoinRain();
  const fresh = !TMENU.has(state) || !lv || runMode !== 'story';
  if (tut && !tut.state.done) tut.skip();
  leaveEditor(); document.body.classList.remove('music'); MU.play = false; state = { playOv: 'playmenu', modeOv: 'mode', makerOv: 'maker', lvlOv: 'lvlmenu' }[to] || 'title'; runMode = 'story'; pl.visible = false; flyOn = false; crLabels();
  if (fresh) { tCyc = 0; fadeA = 0; titleWorld(0); camX = 0; camY = VH >= LH ? LH - VH * 0.82 : LH - VH; }
  $('dlg').classList.remove('show'); closeDialog(); $('sign').style.display = 'none';
  crumbReset();
  $('blurb').textContent = fill(STORY.blurb);
  levelGrid($('lvRow'), (i) => startRun(i), true);
  renderModeRow(); $('netHelp').hidden = !P.framed; if (to === 'makerOv') renderMaker();
  setBtn($('playBtn'), 'play', unlocked > 0 ? 'Continue: ' + lvCode(unlocked) + ' ' + lvName(unlocked) : 'Start the journey');
  $('tProfLbl').textContent = 'Profile ' + (slot + 1) + ' \u00b7 ' + profSummary(snap());
  watchTitleCoins(); updateTitleCoins();
  if (canUseSable()) { $('skinBox').hidden = false; $('skWren').setAttribute('aria-pressed', skin === 'wren'); $('skSable').setAttribute('aria-pressed', skin === 'sable'); } else $('skinBox').hidden = true;
  $('hsHome').appendChild($('hsBox'));
  updBuy(); skinIconOk = false; $('tHtmlMsg').hidden = true; showOv(to || 'titleOv'); section('menu'); if (!to) htmlLink();
}
// Title coin counter: lifetime chime shards collected (earned, not the spendable
// balance), so spending coins in the wardrobe never lowers the total.
function totalCoins() {
  const S = shardWallet();
  if (S) { try { const w = S.wallet(); return Math.max(0, Math.floor(Number(w && w.earned) || 0)); } catch (e) { /* fall back to stats */ } }
  const st = window.WrenStore && window.WrenStore.sget('stats', null), b = st && st.shardBest;
  let n = 0; if (b) for (const k of Object.keys(b)) n += Math.max(0, Math.floor(Number(b[k]) || 0));
  return n;
}
function updateTitleCoins() {
  const el = $('tCoinTxt'), n = totalCoins(); if (!el) return n;
  const label = trf('Coins collected: {0}', n);
  el.textContent = label;
  const box = $('tCoinLbl'); if (box) box.setAttribute('aria-label', label);
  return n;
}
let coinWatch = false;
function watchTitleCoins() {
  if (coinWatch || !window.Wren || typeof window.Wren.on !== 'function') return;
  coinWatch = true; window.Wren.on('shards:changed', updateTitleCoins);
}
function showMenu(id, st) { state = st; showOv(id); }
function setLabels() { setBtn($('setSnd'), 'sound', 'Sound: ' + (muted ? 'off' : 'on')); setBtn($('setShk'), 'shake', 'Screen shake: ' + (shakeOn ? 'on' : 'off')); setBtn($('setCrumb'), 'crumbs', 'Breadcrumb trail: ' + (breadcrumbsOn ? 'on' : 'off')); $('diffHelp').textContent = DIFF_HELP[diffKey] || ''; }
function showSettings() { renderLangRow(); setLabels(); setBtn($('setBack'), 'back', 'Back'); showMenu('setOv', 'settings'); }
function pauseSettings() { setFromPause = true; setLabels(); setBtn($('setBack'), 'back', 'Back to pause menu'); $('pauseOv').style.display = 'none'; $('setOv').classList.add('show', 'overPause'); }
function closePauseSettings(toPause) { if (!setFromPause) return; setFromPause = false; $('setOv').classList.remove('show', 'overPause'); setBtn($('setBack'), 'back', 'Back'); if (toPause && P.paused) $('pauseOv').style.display = ''; }
function showQuit() {
  saveGame(); $('qText').textContent = 'Your progress is saved in Profile ' + (slot + 1) + '. The bells will wait for you. Come back any time to ring the rest.';
  showMenu('quitOv', 'quit'); if (M && audioOn && M.ctx) M.ctx.suspend().catch(() => {});
}
// ================= profiles (three save slots, one relay envelope) =================
function profSummary(p) {
  if (!p) return 'empty';
  const q = layout(p), w = q.cleared.slice(0, LV_MAIN).filter((x) => x).length, n = q.notes.slice(0, LV_MAIN).reduce((a, m) => a + popc(m), 0);
  return 'Levels ' + w + '/' + LV_MAIN + ' \u00b7 Bell notes ' + n + '/' + LV_MAIN * 3 + ' \u00b7 Best ' + (typeof p.best === 'number' ? p.best : 0);
}
function profAct(kind, k) {
  const key = kind + k;
  if ((kind === 'erase' || (kind === 'save' && k !== slot && profiles[k])) && armed !== key) { armed = key; renderProfiles(); return; }
  armed = ''; sfx('select'); let msg = '';
  if (kind === 'load') { const had = !!profiles[k]; saveGame(); slot = k; applyProfile(profiles[k]); saveGame(); msg = 'Profile ' + (k + 1) + (had ? ' loaded.' : ' started fresh.'); }
  else if (kind === 'save') { profiles[k] = snap(); slot = k; saveGame(); msg = 'Progress saved to Profile ' + (k + 1) + '.'; }
  else { profiles[k] = null; if (k === slot) { resetProgress(); saveGame(); } else saveGame(); msg = 'Profile ' + (k + 1) + ' erased.'; }
  $('profMsg').textContent = msg; renderProfiles();
}
function renderProfiles() {
  const L = $('profList'); L.innerHTML = '';
  for (let k = 0; k < 3; k++) {
    const p = k === slot ? snap() : profiles[k], row = document.createElement('div'), nm = document.createElement('div'), sm = document.createElement('div'), bt = document.createElement('div');
    row.className = 'prof' + (k === slot ? ' on' : ''); nm.className = 'pn'; sm.className = 'ps'; bt.className = 'row';
    nm.textContent = 'Profile ' + (k + 1) + (k === slot ? '  (playing)' : ''); sm.textContent = profSummary(p);
    const mk = (cls, ic, label, fn) => { const b = document.createElement('button'); b.className = 'btn sm ' + cls; setBtn(b, ic, label); onTap(b, fn); bt.appendChild(b); };
    if (k !== slot) mk('c-blue', 'load', p ? 'Load' : 'Start new', () => profAct('load', k));
    mk('c-green', 'save', armed === 'save' + k ? 'Tap to overwrite' : k === slot ? 'Save now' : 'Save here', () => profAct('save', k));
    if (p) mk('c-red', 'trash', armed === 'erase' + k ? 'Tap to erase' : 'Erase', () => profAct('erase', k));
    row.append(nm, sm, bt); L.appendChild(row);
  }
}
function showProfiles() { armed = ''; $('profMsg').textContent = ''; renderProfiles(); showMenu('profOv', 'profiles'); }
// ================= checkpoint shop (lit lantern posts) =================
function updCpShop() {
  let near = false;
  if (runMode === 'story' && shopItems().length) for (const l of lv.lanterns) if (l.lit && Math.abs(l.x - pl.x) < 70 && Math.abs(l.y - pl.y) < 90) near = true;
  if (near !== cpNear) { cpNear = near; $('cpShop').hidden = !near; }
}
function openCpShop() {
  if (!cpNear || state !== 'play') return;
  keys.left = keys.right = keys.jump = false; tbtn.L = tbtn.R = tbtn.J = false; zones.clear(); recompute();
  sfx('select'); state = 'cpshop'; renderShop(); showOv('shopOv'); setBtn($('shBack'), 'back', 'Back to the lantern');
}
function closeShop() {
  setBtn($('shBack'), 'back', 'Back');
  if (state === 'cpshop') { state = 'play'; showOv(null); last = performance.now(); } else showTitle(shopFrom === 'title' ? undefined : 'playOv');
}
function showTrials() {
  state = 'trials'; const l = $('trList'); l.innerHTML = '';
  const list = LEVELS.map((_, i) => i).filter((i) => i < LV_MAIN || FLAGS.cloudloft);
  for (const i of list) {
    const lock = i < LV_MAIN ? i > unlocked : !cleared[LV_MAIN - 1]; const best = trials[i] && trials[i].t; const md = best ? medal(i, best) : '';
    const b = document.createElement('button'); b.className = 'btn sm'; b.disabled = lock;
    b.textContent = (lock ? '🔒 ' : '') + lvCode(i) + ' ' + lvName(i) + (best ? '  ' + md + ' ' + fmtT(best) : '  · no echo yet');
    onTap(b, () => { startAudio(); startLevel(i, 'trial', true); }); l.appendChild(b);
  }
  showOv('trialOv'); section('menu');
}
function medal(i, t) { const m = PAR_MEDALS[i]; return t <= m[0] ? '🥇' : t <= m[1] ? '🥈' : t <= m[2] ? '🥉' : '◦'; }
function trialFinish() {
  runSubmit(); startCoinRain();
  state = 'trialEnd'; const t = trialT; const prev = trials[li] && trials[li].t; const better = !prev || t < prev;
  if (better) trials[li] = { t: Math.round(t * 100) / 100, g: encodeGhost(ghostRec) };
  const m = PAR_MEDALS[li];
  try { window.dispatchEvent(new CustomEvent('wren:trialclear', { detail: { level: li, mode: 'trial', time: t, score, shards: lv.shards.filter((s) => s.got).length, notes: lv.notes.filter((n) => n.got).length, deaths: deathCount, stomps: enemiesStomped } })); } catch (e) { /* no listeners */ }
  $('teTitle').textContent = better ? (prev ? 'New fastest echo!' : 'First echo recorded!') : 'Trial complete';
  $('teStats').innerHTML = `${lvCode(li)} ${esc(lvName(li))}<br>Your time: <b>${fmtT(t)}</b> ${medal(li, t)}<br>Fastest echo: <b>${fmtT(trials[li].t)}</b><br><span class="help">🥇 ${m[0]}s · 🥈 ${m[1]}s · 🥉 ${m[2]}s</span>`;
  showOv('trialEndOv'); section('menu'); saveGame();
}
function encodeGhost(arr) { const n = Math.min(arr.length, 12000); const b = new Uint8Array(n * 2); for (let k = 0; k < n; k++) { const v = clamp(arr[k] | 0, 0, 65535); b[k * 2] = v >> 8; b[k * 2 + 1] = v & 255; } let s = ''; for (let k = 0; k < b.length; k++) s += String.fromCharCode(b[k]); return btoa(s); }
function decodeGhost(str) { try { const s = atob(str); const out = new Uint16Array(s.length >> 1); for (let k = 0; k < out.length; k++) out[k] = (s.charCodeAt(k * 2) << 8) | s.charCodeAt(k * 2 + 1); return out; } catch (e) { return null; } }

// ================= save relay =================
function saveGame() {
  profiles[slot] = snap();
  P.post('whimcade:save', { data: { v: 2, slot, profiles: profiles.slice(), opts: { shake: shakeOn, lang, breadcrumbs: breadcrumbsOn } } });
}
function resetProgress() {
  unlocked = 0; infBest = 0; MU.g.fill(0); MU.bpm = 120; bonusCleared = false; noteMasks = new Array(NLV).fill(0); bestScore = 0; cleared = new Array(NLV).fill(false); stompKeys = new Set(); customs = []; skin = 'wren'; look.cloak = ''; look.lantern = ''; look.hat = ''; look.boots = ''; look.trail = ''; trials = {}; lastBell = '';
  if (hsBoard) hsBoard.restore({ best: 0, runs: [] });
}
function refreshMenus() { if (state === 'title' || state === 'playmenu') showTitle(state === 'playmenu' ? 'playOv' : undefined); else if (state === 'profiles') renderProfiles(); }
function snap() {
  return { v: 1, lay: 2, unlocked, bonusCleared, notes: noteMasks.slice(), best: bestScore, cleared: cleared.slice(), stomps: Array.from(stompKeys), skin, look: Object.assign({}, look), trials, custom: customs.slice(), hs: hsBoard ? hsBoard.snapshot() : null, song: MU_CTX ? MU_CTX.song.g : muEnc(), bpm: MU_CTX ? MU_CTX.song.b : MU.bpm, msz: MU_CTX ? [MU_CTX.song.s, MU_CTX.song.p] : [MU_STEPS, MU_P], inf: infBest, bell: lastBell };
}
function applySave(d) {
  if (!d || typeof d !== 'object') return;
  if (d.v === 2 && Array.isArray(d.profiles)) {
    profiles = [0, 1, 2].map((k) => { const p = d.profiles[k]; return p && typeof p === 'object' && p.v === 1 ? p : null; });
    slot = Number.isInteger(d.slot) ? clamp(d.slot, 0, 2) : 0;
    if (d.opts && typeof d.opts === 'object') { shakeOn = d.opts.shake !== false; breadcrumbsOn = d.opts.breadcrumbs !== false; if (!breadcrumbsOn) crumbReset(); if (typeof d.opts.lang === 'string' && d.opts.lang !== lang) setLang(d.opts.lang, true); }
    applyProfile(profiles[slot]);
  } else if (d.v === 1) { profiles[0] = d; slot = 0; applyProfile(d); }
}
function applyProfile(d) {
  resetProgress();
  if (!d || typeof d !== 'object' || d.v !== 1) { refreshMenus(); return; }
  const q = layout(d); unlocked = q.unlocked; noteMasks = q.notes; cleared = q.cleared;
  if (Array.isArray(d.custom)) customs = d.custom.map(validDoc).filter(Boolean).slice(0, 6);
  if (typeof d.best === 'number' && isFinite(d.best)) bestScore = d.best;
  bonusCleared = d.bonusCleared === true;
  if (d.skin === 'wren' || (d.skin === 'sable' && canUseSable())) skin = d.skin;
  if (d.look && typeof d.look === 'object') for (const sl of ['cloak', 'lantern', 'hat', 'boots', 'trail']) { const v = d.look[sl]; if (v === '' || (sl === 'trail' && v === 'none') || SHOP.some((o) => o.key === v && o.slot === sl)) look[sl] = v; }
  if (d.trials && typeof d.trials === 'object') for (const k of Object.keys(q.tmap)) { const t = d.trials[q.tmap[k]]; if (t && typeof t.t === 'number' && isFinite(t.t) && typeof t.g === 'string' && t.g.length < 40000) trials[k] = { t: t.t, g: t.g }; }
  if (Array.isArray(d.stomps)) for (const k of d.stomps) if (typeof k === 'string' && /^(en_|pr_)[a-z_]+$/.test(k)) stompKeys.add(k);
  if (typeof d.bell === 'string' && (bellColorFor(d.bell) || d.bell === '')) lastBell = d.bell;
  if (hsBoard && d.hs) hsBoard.restore(d.hs);
  muResize(Array.isArray(d.msz) && MU_LENS.includes(d.msz[0]) && MU_ROWS.includes(d.msz[1]) ? d.msz[0] : 16, Array.isArray(d.msz) && MU_LENS.includes(d.msz[0]) && MU_ROWS.includes(d.msz[1]) ? d.msz[1] : 8, true); if (!muDec(d.song)) MU.g.fill(0); if (MU_TEMPOS.includes(d.bpm)) MU.bpm = d.bpm; if (Number.isInteger(d.inf) && d.inf >= 0) infBest = d.inf;
  refreshMenus();
}
// save layout: lay 2 is the 15-level campaign; older saves had 4 levels (meadow, dunes, peaks, bonus) at 0..3
const OLD_AT = [0, 5, 14, 15];
function layout(d) {
  const lay2 = d.lay === 2, notes = new Array(NLV).fill(0), cl = new Array(NLV).fill(false), tmap = {};
  const N = Array.isArray(d.notes) ? d.notes : [], C = Array.isArray(d.cleared) ? d.cleared : [];
  if (lay2) for (let k = 0; k < NLV; k++) { notes[k] = Number.isInteger(N[k]) ? N[k] & 7 : 0; cl[k] = C[k] === true; tmap[k] = String(k); }
  else OLD_AT.forEach((k, j) => { notes[k] = Number.isInteger(N[j]) ? N[j] & 7 : 0; cl[k] = C[j] === true; tmap[k] = String(j); });
  const u = Number.isInteger(d.unlocked) ? d.unlocked : 0;
  return { notes, cleared: cl, tmap, unlocked: clamp(lay2 ? u : [0, 5, 10][clamp(u, 0, 2)], 0, LV_MAIN - 1) };
}
function updBuy() {
  const sale = forSale.find((f) => f && f.key === 'starlight_trail');
  for (const id of ['buyT', 'buyT2']) { const b = $(id); b.hidden = !sale || ownsLook('starlight_trail'); if (sale) setBtn(b, 'star', 'Unlock Starlight lantern trail' + (salePrice(sale) != null ? ' · ' + salePrice(sale) + ' coins' : '')); }
  $('shopBtn').hidden = !shopItems().length; if ($('shopOv').classList.contains('show')) renderShop(); swSync();
}
const salePrice = (f) => (f.price_coins != null ? f.price_coins : f.price != null ? f.price : null);
const saleOf = (k) => forSale.find((f) => f && f.key === k);
const shopItems = () => SHOP;
const worn = (sl) => LOOKS.find((o) => o.slot === sl && o.key === look[sl] && ownsLook(o.key)) || null;
function bellKeyForLevel() {
  if (runMode === 'custom' || li < 0 || li >= BELL_COLORS.length) return 'w' + clamp(world, 0, BELL_WORLD_COLORS.length - 1);
  return 'b' + li;
}
function bellColorFor(key) {
  if (typeof key !== 'string') return '';
  let m = /^b(\d+)$/.exec(key);
  if (m) { const i = Number(m[1]); return i >= 0 && i < BELL_COLORS.length ? BELL_COLORS[i] : ''; }
  m = /^w([0-3])$/.exec(key);
  if (m) return BELL_WORLD_COLORS[Number(m[1])] || BELL_WORLD_COLORS[0];
  return '';
}
function bellGlowFor(key) { const c = bellColorFor(key); return c ? bellGlows.get(c) || null : null; }
function currentBellColor() { return bellColorFor(bellKeyForLevel()) || BELL_COLORS[0]; }
function lanternGlow() {
  const echo = lastBell ? bellGlowFor(lastBell) : null;
  if (echo) return echo;
  const lg = worn('lantern');
  if (lg) return lg.gc || glowC;
  return skin === 'sable' && canUseSable() ? glowB : glowC;
}
// ================= wardrobe dyes =================
function rgb2hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; }
function hsl2rgb(h, s, l) { const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, f = (t) => { t = ((t % 1) + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; h /= 360; return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255]; }
function dyed(k) {
  const im = IMG[k], c1 = worn('cloak'), c2 = worn('lantern'), c3 = worn('boots');
  if (!ok(im) || (!c1 && !c2 && !c3)) return im;
  const ck = k + '|' + (c1 ? c1.key : '') + '|' + (c2 ? c2.key : '') + '|' + (c3 ? c3.key : ''); if (DYE[ck]) return DYE[ck];
  const Wd = im.naturalWidth, Hd = im.naturalHeight, c = mkCanvas(Wd, Hd), g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, Wd, Hd), a = d.data, sab = /sable/.test(k);
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] < 20) continue; const [h, s, l] = rgb2hsl(a[i], a[i + 1], a[i + 2]); const px = (i >> 2) % Wd, py = ((i >> 2) / Wd) | 0;
    if (c3 && py > Hd * 0.84 && l >= 0.12 && l <= 0.66 && s >= 0.06 && (h < 45 || h >= 330)) { const o3 = hsl2rgb(c3.h, c3.s, clamp(l * 1.05 + 0.03, 0.08, 0.9)); a[i] = o3[0]; a[i + 1] = o3[1]; a[i + 2] = o3[2]; continue; }
    if (s < 0.2 || l < 0.1) continue; let o = null;
    if (c1 && (sab ? h >= 255 && h < 345 : h >= 50 && h < 150)) o = hsl2rgb(c1.h, s * 0.4 + c1.s * 0.6, clamp(l * c1.lk + c1.lb, 0.05, 0.96));
    else if (c2 && l > 0.58 && px > Wd * 0.66 && py > Hd * 0.4 && (sab ? h >= 165 && h < 220 : h >= 25 && h < 65)) o = hsl2rgb(c2.fh, s, l);
    if (o) { a[i] = o[0]; a[i + 1] = o[1]; a[i + 2] = o[2]; }
  }
  g.putImageData(d, 0, 0); DYE[ck] = c; return c;
}
function mysteryDye() {
  const keysFor = (slot) => SHOP.filter((o) => o.slot === slot && ownsLook(o.key)).map((o) => o.key);
  const cloakKeys = keysFor('cloak'), lanternKeys = keysFor('lantern');
  if (!cloakKeys.length && !lanternKeys.length) {
    sfx('select');
    toast(tr('Unlock a cloak or lantern look first, then Mystery dye mixes the ones you own.'), 2.8);
    return { ok: false, cloak: look.cloak, lantern: look.lantern };
  }
  const pick = (slot, keys) => {
    if (!keys.length) return '';
    const options = [''].concat(keys), fresh = options.filter((k) => k !== look[slot]);
    return fresh[Math.floor(Math.random() * fresh.length)];
  };
  look.cloak = pick('cloak', cloakKeys); look.lantern = pick('lantern', lanternKeys);
  const nameOf = (slot, key) => {
    if (!key) return tr(slot === 'cloak' ? (skin === 'sable' ? 'Plum cloak' : 'Moss cloak') : 'Everyday flame');
    const o = SHOP.find((x) => x.key === key); return tr(o ? o.name : key);
  };
  renderShop(); sfx('select');
  toast(tr('Mystery dye') + ': ' + nameOf('cloak', look.cloak) + ' · ' + nameOf('lantern', look.lantern), 2.6);
  saveGame();
  return { ok: true, cloak: look.cloak, lantern: look.lantern };
}
function capturePausePreview() {
  const pv = $('pausePrev'); if (!pv || !cv.width || !cv.height) return false;
  const w = 480, h = Math.max(1, Math.round(w * cv.height / cv.width));
  if (pv.width !== w || pv.height !== h) { pv.width = w; pv.height = h; }
  const g = pv.getContext('2d'); if (!g) return false;
  g.imageSmoothingEnabled = false; g.clearRect(0, 0, w, h); g.drawImage(cv, 0, 0, w, h);
  return true;
}
function drawLook(cv0) {
  const cv = cv0 || $('lookCv'), g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = false;
  const k = heroFrames()[0], im = dyed(k); if (!im || !(im.tagName === 'CANVAS' || ok(im))) return;
  const gl = lanternGlow();
  if (gl) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.7; g.drawImage(gl, 36, 52, 64, 64); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  g.drawImage(im, 0, 0, 84, 128); drawHat(k, 42, 128, false, 2, 2, g);
}
function buyWithShards(key, name) {
  const S = shardWallet(); if (!S) return false;
  const res = S.buy(key);
  if (!res.ok) { sfx('select'); toast(res.error || 'Could not unlock that skin.', 2.6); renderShop(); return false; }
  sfx('levelup');
  toast((name || 'Skin') + ' unlocked with chime shards!', 2.4);
  if (key === 'sable') skin = 'sable';
  const o = SHOP.find((x) => x.key === key); if (o) look[o.slot] = key;
  updBuy(); renderShop(); saveGame();
  return true;
}
function renderShop() {
  const L = $('shList'); L.innerHTML = ''; const have = shopItems(), sab = skin === 'sable' && canUseSable();
  const S = shardWallet(), bal = S ? S.balance() : 0;
  if ($('shBal')) $('shBal').textContent = S ? 'Chime shards: ' + bal + ' · found in levels and spent on skins.' : '';
  { const hd = document.createElement('div'), row = document.createElement('div'); hd.className = 'shSlot'; hd.textContent = 'Lantern-keeper'; row.className = 'row';
    for (const [k2, nm] of [['wren', 'Wren (boy)'], ['sable', 'Sable (girl)']]) {
      const b = document.createElement('button'); b.className = 'btn sm';
      const unlocked = k2 === 'wren' || k2 === 'sable' && (FLAGS.sable || shardOwns('sable'));
      const price = S ? S.price(k2) : null;
      if (!unlocked) { b.classList.add('c-pink'); b.textContent = nm + (price != null ? ' · ' + price + ' shards' : ' · locked'); onTap(b, () => buyWithShards(k2, nm)); }
      else { b.textContent = nm; b.setAttribute('aria-pressed', skin === k2); onTap(b, () => { if (!canUseSable() && k2 === 'sable') return; skin = k2; sfx('select'); renderShop(); saveGame(); }); }
      row.appendChild(b);
    }
    L.append(hd, row);
  }
  if (!have.length) { const p = document.createElement('p'); p.className = 'help'; p.style.margin = '0'; p.textContent = 'Hats, boots, cloaks, lantern flames and trails show up here when they are on sale.'; L.appendChild(p); }
  for (const [sl, title] of [['cloak', 'Cloaks'], ['hat', 'Hats'], ['boots', 'Boots'], ['lantern', 'Lantern flames'], ['trail', 'Trails']]) {
    const items = have.filter((o) => o.slot === sl); if (!items.length) continue;
    const hd = document.createElement('div'); hd.className = 'shSlot'; hd.textContent = title; L.appendChild(hd);
    items.unshift(sl === 'trail' ? { key: 'none', slot: sl, name: 'No trail', sw: '#e9d6ad' } : sl === 'hat' ? { key: '', slot: sl, name: 'No hat (just the hood)', sw: sab ? '#7a4a8a' : '#5f7f3a' } : sl === 'boots' ? { key: '', slot: sl, name: 'Everyday boots', sw: sab ? '#8a7a80' : '#8a5a3a' } : { key: '', slot: sl, name: sl === 'cloak' ? (sab ? 'Plum cloak' : 'Moss cloak') + ' (yours)' : 'Everyday flame', sw: sl === 'cloak' ? (sab ? '#7a4a8a' : '#5f7f3a') : (sab ? '#78c8ff' : '#ffc85a') });
    for (const o of items) {
      const row = document.createElement('div'), sw = document.createElement('span'), nm = document.createElement('span'), b = document.createElement('button');
      row.className = 'shIt'; sw.className = 'sw'; sw.style.background = o.sw; nm.className = 'nm'; nm.textContent = o.name; b.className = 'btn sm';
      const mine = !o.key || o.key === 'none' || ownsLook(o.key), sale = saleOf(o.key), price = S ? S.price(o.key) : null;
      if (!mine) {
        b.classList.add('c-pink');
        if (price != null) { b.textContent = 'Buy · ' + price + ' shards'; onTap(b, () => buyWithShards(o.key, o.name)); }
        else if (sale) { b.textContent = 'Buy' + (salePrice(sale) != null ? ' · ' + salePrice(sale) + ' coins' : ''); onTap(b, () => { sfx('select'); P.post('whimcade:purchase', { item: o.key }); }); }
        else continue;
      }
      else { const wn = sl === 'trail' ? trailWorn() : worn(sl), on = o.key && o.key !== 'none' ? wn === o : !wn; b.textContent = on ? 'Wearing ✓' : 'Wear'; b.setAttribute('aria-pressed', on); row.classList.toggle('on', on); onTap(b, () => { look[sl] = o.key; sfx('select'); renderShop(); saveGame(); }); }
      row.append(sw, nm, b); L.appendChild(row);
    }
  }
  drawLook();
}
function showShop(from) { shopFrom = from === 'title' ? 'title' : ''; $('shTitle').textContent = tr(shopFrom ? 'Your skin' : 'Wardrobe & shop'); state = 'shop'; renderShop(); showOv('shopOv'); setBtn($('shBack'), 'back', 'Back'); section('menu'); }

// ================= button icons (inline SVG, drawn in the button's text colour) =================
const ICONS = {
  pencil: '<path d="M4 20l1.2-5.2L16.5 3.5l4 4L9.2 18.8z" fill="currentColor"/><path d="M3.5 20.5l5-1.2-3.8-3.8z" fill="#1d1230" opacity=".35"/>',
  globe: '<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M2.5 12h19M12 2.5c-3.2 3-3.2 16 0 19M12 2.5c3.2 3 3.2 16 0 19" fill="none" stroke="currentColor" stroke-width="2"/>',
  download: '<path d="M12 3v11m-5-5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 16.5v4h16v-4" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>',
  undo: '<path d="M9 5L4 10l5 5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 10H14a6 6 0 010 12h-3" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  music: '<path d="M9 18V5l11-2.5v13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="3.2" fill="currentColor"/><circle cx="17.5" cy="15.5" r="3.2" fill="currentColor"/>',
  loop: '<path d="M12 12c-2-3-4-4.5-6-4.5a4.5 4.5 0 000 9c2 0 4-1.5 6-4.5zm0 0c2 3 4 4.5 6 4.5a4.5 4.5 0 000-9c-2 0-4 1.5-6 4.5z" fill="none" stroke="currentColor" stroke-width="2.8"/>',
  stop: '<rect x="5.5" y="5.5" width="13" height="13" rx="2" fill="currentColor"/>',
  play: '<path d="M8 4.5v15l12-7.5z" fill="currentColor"/>',
  next: '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
  back: '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
  prof: '<circle cx="12" cy="7.5" r="4.2" fill="currentColor"/><path d="M3.5 21.5c0-5 3.8-7.5 8.5-7.5s8.5 2.5 8.5 7.5z" fill="currentColor"/>',
  gear: '<path fill="currentColor" fill-rule="evenodd" d="M10 1.5h4l.6 3.1 2.1.9 2.6-1.8 2.9 2.9-1.8 2.6.9 2.1 3.1.6v4l-3.1.6-.9 2.1 1.8 2.6-2.9 2.9-2.6-1.8-2.1.9-.6 3.1h-4l-.6-3.1-2.1-.9-2.6 1.8-2.9-2.9 1.8-2.6-.9-2.1-3.1-.6v-4l3.1-.6.9-2.1-1.8-2.6 2.9-2.9 2.6 1.8 2.1-.9zM12 8.3a3.7 3.7 0 100 7.4 3.7 3.7 0 000-7.4z"/>',
  quit: '<path d="M12 2.5v9" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><path d="M6.4 6.4a8 8 0 1011.2 0" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>',
  home: '<path d="M2.5 11.5L12 3l9.5 8.5H19v9.5h-5v-6h-4v6H5v-9.5z" fill="currentColor"/>',
  retry: '<path d="M19.5 12a7.5 7.5 0 11-2.2-5.3" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M20 3.5V9h-5.5z" fill="currentColor"/>',
  shop: '<path d="M4.5 8h15l-1.2 13.5H5.7z" fill="currentColor"/><path d="M8.5 10V6.5a3.5 3.5 0 017 0V10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  save: '<path d="M3.5 3.5h13l4 4v13h-17z" fill="currentColor"/><path d="M7 3.5h8v5H7zM6.5 13h11v7.5h-11z" fill="#1d1230" opacity=".35"/>',
  load: '<path d="M2.5 5.5h7.5l2 2.5h9.5v12.5h-19z" fill="currentColor"/><path d="M12 18v-6m-3 3l3-3 3 3" fill="none" stroke="#1d1230" stroke-opacity=".45" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  trash: '<path d="M5.5 7.5h13l-1.2 14H6.7z" fill="currentColor"/><path d="M3 6.5h18M9 6V3.5h6V6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  star: '<path d="M12 1.8l3 6.7 7.2.7-5.4 4.9 1.6 7.1L12 17.5l-6.4 3.7 1.6-7.1L1.8 9.2 9 8.5z" fill="currentColor"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="11" rx="2" fill="currentColor"/><path d="M8 10.5V7.5a4 4 0 018 0v3" fill="none" stroke="currentColor" stroke-width="2.8"/>',
  sound: '<path d="M2.5 8.5h4.5l5.5-4.5v16l-5.5-4.5H2.5z" fill="currentColor"/><path d="M16 8a5.5 5.5 0 010 8M18.8 5a9.5 9.5 0 010 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  shake: '<path d="M2.5 12l3-5 3.5 10 3-10 3.5 10 3-10 3 5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  build: '<path d="M3.5 17.5l9-9 3 3-9 9h-3z" fill="currentColor"/><path d="M12 4.5l3.5-2 6 6-2 3.5-3-1-3.5-3.5z" fill="currentColor"/>',
  fly: '<path d="M12 13c-3-5-7-7-10.5-6.5 1 4 4.5 7 10.5 7.5zM12 13c3-5 7-7 10.5-6.5-1 4-4.5 7-10.5 7.5z" fill="currentColor"/><circle cx="12" cy="15.5" r="3" fill="currentColor"/>',
  code: '<path d="M8 6l-6 6 6 6M16 6l6 6-6 6M14 3.5l-4 17" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  crumbs: '<circle cx="5" cy="18" r="2.3" fill="currentColor"/><circle cx="11" cy="13" r="2.1" fill="currentColor" opacity=".85"/><circle cx="16" cy="9" r="1.9" fill="currentColor" opacity=".7"/><circle cx="20" cy="5.5" r="1.6" fill="currentColor" opacity=".5"/>'
};
function setBtn(el, ic, label) { el.innerHTML = (ICONS[ic] ? '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[ic] + '</svg>' : '') + '<span>' + esc(label) + '</span>'; }

// ================= render =================
const ok = (im) => im && im.complete && im.naturalWidth > 0;
function drawImg(im, x, y, flip, sx, sy) {
  const w = (imW(im) || 1) * (sx || 1), h = (imH(im) || 1) * (sy || 1);
  if (flip) { bx.save(); bx.translate(Math.round(x), Math.round(y)); bx.scale(-1, 1); bx.drawImage(im, -w / 2, -h, w, h); bx.restore(); }
  else bx.drawImage(im, Math.round(x - w / 2), Math.round(y - h), w, h);
}
const imW = (im) => (im ? im.naturalWidth || im.width || 0 : 0);
const imH = (im) => (im ? im.naturalHeight || im.height || 0 : 0);
const isCanvas = (im) => !!(im && im.tagName === 'CANVAS');
// A pickup picture can be absent, still decoding, or a 1x1 placeholder in a host that
// injects its own asset bundle. One bad file must never leave an invisible coin or heart
// apple, so anything unusable is replaced by a sprite drawn here.
const BAD_IMG = new WeakSet();
function spriteHasPixels(im) {
  try {
    const c = mkCanvas(32, 32), g = c.getContext('2d');
    g.drawImage(im, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data;
    let n = 0;
    for (let k = 3; k < d.length; k += 4) if (d[k] > 16) n++;
    return n >= 20; // under ~2% ink means the file decoded to (near) nothing
  } catch (e) { return true; } // inspection blocked: trust the file rather than hide a real sprite
}
const usable = (im, min) => !!im && (isCanvas(im) || (ok(im) && !BAD_IMG.has(im))) && imW(im) >= (min || 8) && imH(im) >= (min || 8);
let coinC = null, heartC = null;
function coinSprite() {
  if (coinC) return coinC;
  const c = coinC = mkCanvas(16, 26), g = c.getContext('2d'), R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  g.beginPath(); g.moveTo(8, 0); g.lineTo(13, 6); g.lineTo(15, 12); g.lineTo(11, 21); g.lineTo(8, 26); g.lineTo(5, 18); g.lineTo(2, 11); g.lineTo(4, 4); g.closePath();
  g.fillStyle = '#ffcf3a'; g.fill();
  g.lineWidth = 2; g.lineJoin = 'round'; g.strokeStyle = '#6b3306'; g.stroke();
  R(5, 5, 5, 9, '#ffe884'); R(4, 8, 6, 6, '#fff6c0'); R(10, 12, 3, 6, '#e09018'); R(9, 18, 3, 3, '#b8640e');
  R(1, 3, 2, 2, '#fff6c0'); R(12, 1, 2, 2, '#ffe884'); R(14, 16, 2, 2, '#ffe884');
  return c;
}
function heartSprite() {
  if (heartC) return heartC;
  const c = heartC = mkCanvas(20, 26), g = c.getContext('2d'), R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  g.beginPath(); g.moveTo(10, 25.5);
  g.bezierCurveTo(3, 19, 0.5, 14, 0.5, 9.5); g.bezierCurveTo(0.5, 5, 4, 2.5, 7, 2.5);
  g.bezierCurveTo(9, 2.5, 10, 4, 10, 5.5); g.bezierCurveTo(10, 4, 11, 2.5, 13, 2.5);
  g.bezierCurveTo(16, 2.5, 19.5, 5, 19.5, 9.5); g.bezierCurveTo(19.5, 14, 17, 19, 10, 25.5);
  g.closePath();
  g.fillStyle = '#ff4a5e'; g.fill();
  g.lineWidth = 2; g.lineJoin = 'round'; g.strokeStyle = '#7a0f22'; g.stroke();
  R(3, 7, 4, 5, '#ff8a96'); R(2, 11, 3, 3, '#c81f3a'); R(13, 9, 4, 5, '#c81f3a'); R(11, 16, 4, 3, '#c81f3a'); R(4, 7, 2, 3, '#ffffff');
  R(10, 0, 2, 4, '#2c7f22');
  g.fillStyle = '#8ee55a'; g.beginPath(); g.ellipse(15, 2, 4.5, 2.5, -0.55, 0, Math.PI * 2); g.fill();
  R(13, 1, 4, 1, '#3f9b2c');
  return c;
}
function drawLayer(key, par, yBottom, cx) {
  const im = IMG[key]; if (!ok(im)) return false;
  const ih = imH(im), s = Math.max(VH / ih, 1), w = Math.round(imW(im) * s), h = Math.round(ih * s);
  let ox = -((cx * par) % (2 * w)); if (ox > 0) ox -= 2 * w;
  const y = yBottom == null ? 0 : Math.round(yBottom - h);
  for (let x = ox, i = 0; x < VW; x += w, i++) { const src = i % 2 && FLIP[key] ? FLIP[key] : im; bx.drawImage(src, Math.round(x), y, w, h); }
  return true;
}
function render() {
  bossBar = null;
  if (state === 'ending') { bx.imageSmoothingEnabled = false; drawEnding(); ctx.imageSmoothingEnabled = false; ctx.drawImage(buf, 0, 0, cv.width, cv.height); return; }
  if (state === 'music') { bx.imageSmoothingEnabled = false; drawMusic(); ctx.imageSmoothingEnabled = false; ctx.drawImage(buf, 0, 0, cv.width, cv.height); return; }
  if (state === 'intro') { bx.imageSmoothingEnabled = false; drawIntro(); ctx.imageSmoothingEnabled = false; ctx.drawImage(buf, 0, 0, cv.width, cv.height); return; }
  buildViewCaches(); bx.imageSmoothingEnabled = false;
  let cx = camX, cy = camY;
  if (shake > 0) { cx += (Math.random() - 0.5) * shake * 2; cy += (Math.random() - 0.5) * shake * 2; }
  cx = Math.round(cx); cy = Math.round(cy);
  const W = WORLDS[world];
  bx.drawImage(skyC, 0, 0);
  if (auroraC) { // Frostvane aurora: one wrapped blit of the cached ribbon, drifting and breathing
    const aw = auroraC.width, ah = auroraC.height, ox = Math.floor((cx * 0.04 + gameTime * 12) % aw); bx.globalAlpha = 0.5 + 0.25 * Math.sin(gameTime * 0.6);
    bx.drawImage(auroraC, ox, 0, aw - ox, ah, 0, 0, aw - ox, ah); if (ox > 0) bx.drawImage(auroraC, 0, 0, ox, ah, aw - ox, 0, ox, ah); bx.globalAlpha = 1;
  }
  if (!drawLayer(W.far, 0.08, null, cx)) { bx.fillStyle = W.dirt[2]; bx.globalAlpha = 0.25; bx.fillRect(0, VH * 0.6, VW, VH * 0.4); bx.globalAlpha = 1; }
  const yb = Math.round(VH + (LH - VH - cy) * 0.3);
  drawLayer(W.mid, 0.3, yb, cx);
  if (W.key === 'dunes') { bx.fillStyle = 'rgba(255,240,200,0.08)'; for (let k = 0; k < 4; k++) bx.fillRect(0, Math.round(VH * (0.5 + k * 0.07) + Math.sin(gameTime * 1.3 + k * 1.7) * 7), VW, 3 + (k & 1) * 2); }
  bx.drawImage(hazeC, 0, 0);
  // updrafts
  for (const u of lv.ups) { const x = u.x0 - cx; if (x > VW || u.x1 - cx < 0) continue; bx.fillStyle = 'rgba(255,255,255,0.10)'; bx.fillRect(x, u.top - cy, u.x1 - u.x0, LH + 400 - u.top); }
  // props
  for (const pr of lv.props) { const x = pr.x - cx; if (x < -80 || x > VW + 80 || !lv.propKeys.length) continue; const im = IMG[lv.propKeys[Math.floor(pr.pick * lv.propKeys.length)]]; if (ok(im)) drawImg(im, x, pr.y - cy, pr.flip); }
  drawTiles(cx, cy);
  drawThings(cx, cy);
  drawCS(cx, cy);
  drawFriends(cx, cy);
  drawTrail(cx, cy);
  drawCrumbs(cx, cy);
  drawLost(cx, cy);
  drawPlayer(cx, cy);
  if (state === 'edit') { drawEditor(); drawEdExtras(cx, cy); }
  for (let i = 0; i < PN; i++) if (PL[i] > 0) { const a = PL[i] / PM[i]; bx.globalAlpha = a > 0.5 ? 1 : a * 2; bx.fillStyle = PC[i]; const s = PS[i]; bx.fillRect(Math.round(PX[i] - cx - s / 2), Math.round(PY[i] - cy - s / 2), s, s); }
  bx.globalAlpha = 1;
  if (W.night) { bx.globalCompositeOperation = 'source-over'; }
  bx.drawImage(vigC, 0, 0);
  if (state === 'punish' || state === 'punished') { bx.globalAlpha = state === 'punish' ? clamp(1 - punT / 2.6, 0, 1) * 0.5 : 0.5; bx.fillStyle = '#140820'; bx.fillRect(0, 0, VW, VH); bx.globalAlpha = 1; drawStalker(cx, cy); }
  if (fadeA > 0 && fadeC) { bx.globalAlpha = fadeA; bx.drawImage(fadeC, 0, 0, VW, VH); bx.globalAlpha = 1; }
  if (TMENU.has(state) && state !== 'shop') { bx.globalAlpha = clamp(Math.min(tCyc * 1.5, (7 - tCyc) * 1.5), 0, 1); txt('\u266a ' + lvCode(li) + ' ' + lvName(li), 16, VH - 18, 22, 'left', '#ffe9a8'); bx.globalAlpha = 1; }
  if (!TMENU.has(state) && state !== 'boot' && state !== 'edit' && state !== 'src' && state !== 'sprites' && state !== 'replay') drawHUD();
  ctx.imageSmoothingEnabled = false; ctx.drawImage(buf, 0, 0, cv.width, cv.height);
}
function drawTiles(cx, cy) {
  if (!atlas) return; const w = lv.w, g = lv.grid, m = lv.masks;
  const c0 = Math.max(0, Math.floor(cx / T)), c1 = Math.min(w - 1, Math.floor((cx + VW) / T));
  const r0 = Math.max(0, Math.floor(cy / T)), r1 = Math.min(ROWS + EXTRA - 1, Math.floor((cy + VH) / T));
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      let k, mk;
      if (r < ROWS) { k = g[r * w + c]; if (!k) continue; mk = m[r * w + c]; }
      else { const kb = g[(ROWS - 1) * w + c]; if (kb !== 1 && kb !== 6) continue; k = 1; mk = (m[(ROWS - 1) * w + c] & 10); }
      let x = c * T - cx, y = r * T - cy;
      if (k >= 10) { if (k < 18) drawDecor(k, x, y, c); continue; }
      if (k === 5) { const cr = lv.crum.get(r * w + c); if (cr && !cr.gone) x += Math.round((Math.random() - 0.5) * 4); }
      const v = (c * 7 + r * 3) % 5 === 0 ? 1 : 0;
      const ps = k === 2 && r < ROWS && lv.pass[r * w + c]; if (ps) bx.globalAlpha = 0.72;
      bx.drawImage(atlas, (mk * 2 + v) * T, (k - 1) * T, T, T, x, y, T, T);
      if (ps) passMark(x, y);
    }
  }
  // pit glow below level
  if (cy + VH > LH) { bx.fillStyle = 'rgba(10,4,24,0.5)'; for (let c = c0; c <= c1; c++) { if (g[(ROWS - 1) * w + c]) continue; bx.fillRect(c * T - cx, LH - cy + 8, T, VH); } }
}
function passMark(x, y) { // spring-through Block: glowing frame and rising chevrons
  bx.globalAlpha = 0.6 + 0.3 * Math.sin(gameTime * 5 + x * 0.05); bx.fillStyle = '#7ff6e8'; bx.fillRect(x + 2, y + 2, T - 4, 2); bx.fillRect(x + 2, y + T - 4, T - 4, 2);
  const o = Math.floor(gameTime * 6) % 3; for (let k = 0; k < 2; k++) { const yy = y + 20 - k * 9 - o; bx.fillRect(x + 9, yy, 5, 3); bx.fillRect(x + 13, yy - 3, 6, 3); bx.fillRect(x + 18, yy, 5, 3); }
  bx.globalAlpha = 1;
}
function drawThings(cx, cy) {
  const W = WORLDS[world], t = gameTime, vis = (x) => x > -120 && x < VW + 120;
  // vents
  if (hz()) for (const v of lv.vents) { const x = Math.round(v.x - cx), y = Math.round(v.y - cy); if (!vis(x)) continue; bx.fillStyle = '#3b2a2a'; bx.fillRect(x - 14, y - 6, 28, 6); bx.fillStyle = '#7a5a4a'; bx.fillRect(x - 14, y - 6, 28, 2); bx.fillStyle = v.ph > 1.5 ? '#ff7a2a' : '#1e1414'; for (let i = -10; i <= 6; i += 6) bx.fillRect(x + i, y - 4, 3, 3);
    if (v.ph >= 2.0) { const f = Math.sin(t * 40) * 3; bx.fillStyle = '#ff5a1f'; bx.fillRect(x - 11 - f / 2, y - 3 * T, 22 + f, 3 * T - 6); bx.fillStyle = '#ffb23a'; bx.fillRect(x - 7, y - 3 * T + 10, 14, 3 * T - 16); bx.fillStyle = '#fff3b0'; bx.fillRect(x - 3, y - 3 * T + 24, 6, 3 * T - 30); bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = 0.5; bx.drawImage(glowC, x - 50, y - 3 * T - 20, 100, 3 * T + 40); bx.globalAlpha = 1; bx.globalCompositeOperation = 'source-over'; } }
  // icicles
  if (hz()) for (const ic of lv.icicles) { if (ic.st === 3) continue; const x = Math.round(ic.x - cx + (ic.st === 1 ? (Math.random() - 0.5) * 3 : 0)), y = Math.round(ic.y - cy); if (!vis(x)) continue;
    bx.fillStyle = '#5aa6dc'; bx.beginPath(); bx.moveTo(x - 9, y); bx.lineTo(x + 9, y); bx.lineTo(x, y + 30); bx.fill(); bx.fillStyle = '#d8f4ff'; bx.beginPath(); bx.moveTo(x - 6, y); bx.lineTo(x + 1, y); bx.lineTo(x - 1, y + 22); bx.fill(); bx.fillStyle = '#ffffff'; bx.fillRect(x - 4, y + 2, 2, 8); }
  // springs
  for (const sp of lv.springs) { const x = Math.round(sp.x - cx), y = Math.round(sp.y - cy); if (!vis(x)) continue; const sq = sp.t > 0 ? 0.6 + 0.4 * (1 - sp.t / 0.3) : 1 + Math.sin(t * 4) * 0.04; drawSpring(x, y, sq); }
  // signs
  for (const s of lv.signs) { const x = Math.round(s.x - cx), y = Math.round(s.y - cy); if (!vis(x)) continue; const p = W.plat; bx.fillStyle = p[2]; bx.fillRect(x - 3, y - 30, 6, 30); bx.fillStyle = p[2]; bx.fillRect(x - 18, y - 46, 36, 22); bx.fillStyle = p[1]; bx.fillRect(x - 16, y - 44, 32, 18); bx.fillStyle = p[0]; bx.fillRect(x - 16, y - 44, 32, 4); bx.fillStyle = '#3b2210'; for (let i = 0; i < 3; i++) bx.fillRect(x - 11, y - 38 + i * 4, 22 - i * 6, 2);
    if (signNear === s.i) { const by = y - 66 + Math.sin(t * 6) * 3; bx.fillStyle = '#fff4dc'; bx.fillRect(x - 9, by, 18, 16); bx.fillStyle = '#2b1d3c'; bx.fillRect(x - 1, by + 3, 3, 7); bx.fillRect(x - 1, by + 12, 3, 2); } }
  // hidden lore plaques
  if (lv.lore) {
    const lo = lv.lore, x = Math.round(lo.x - cx), y = Math.round(lo.y - cy);
    if (vis(x)) {
      const read = loreIsRead(lo.i), near = state === 'play' && loreNear === lo.i && !read;
      bx.fillStyle = 'rgba(20,12,36,0.35)'; bx.fillRect(x - 20, y - 4, 40, 5);
      bx.fillStyle = '#3f4b56'; bx.fillRect(x - 18, y - 31, 36, 29);
      bx.fillStyle = '#697784'; bx.fillRect(x - 16, y - 29, 32, 24);
      bx.fillStyle = '#8a99a4'; bx.fillRect(x - 16, y - 29, 32, 4);
      bx.fillStyle = '#4f8a3a'; bx.fillRect(x - 18, y - 10, 11, 8); bx.fillRect(x - 18, y - 25, 5, 7); bx.fillRect(x + 13, y - 12, 5, 5);
      bx.fillStyle = '#7bbf58'; bx.fillRect(x - 15, y - 11, 6, 2); bx.fillRect(x - 17, y - 27, 3, 3);
      bx.fillStyle = read ? '#ffe08a' : '#2b3440';
      for (let k = 0; k < 3; k++) bx.fillRect(x - 10, y - 22 + k * 6, 20 - k * 5, 2);
      bx.fillStyle = read ? '#ffd65a' : '#93a6b5';
      bx.fillRect(x - 3, y - 32, 6, 2); bx.fillRect(x - 5, y - 18, 2, 8);
      if (!read && glowC) { bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = 0.22 + 0.12 * Math.sin(t * 4 + lo.x * 0.03); bx.drawImage(glowC, x - 40, y - 60, 80, 80); bx.globalAlpha = 1; bx.globalCompositeOperation = 'source-over'; }
      if (near) { const by = y - 70 + Math.sin(t * 6) * 3; bx.fillStyle = '#fff4dc'; bx.fillRect(x - 20, by, 40, 18); bx.fillStyle = '#2b1d3c'; bx.fillRect(x - 13, by + 4, 3, 9); bx.fillRect(x - 10, by + 4, 8, 3); bx.fillRect(x - 10, by + 12, 8, 2); bx.fillRect(x + 5, by + 4, 3, 9); bx.fillRect(x + 8, by + 4, 8, 3); bx.fillRect(x + 8, by + 12, 8, 2); }
    }
  }
  // lanterns
  for (const l of lv.lanterns) { const x = Math.round(l.x - cx), y = Math.round(l.y - cy); if (!vis(x)) continue; const im = IMG.it_lantern; if (ok(im)) drawImg(im, x, y + 2); else { bx.fillStyle = '#5b3a1e'; bx.fillRect(x - 3, y - 70, 6, 70); }
    if (l.lit) { bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = 0.75 + Math.sin(t * 8 + l.x) * 0.1; bx.drawImage(glowC, x + 6 - 50, y - 50 - 50, 100, 100); bx.globalAlpha = 1; bx.globalCompositeOperation = 'source-over'; bx.fillStyle = '#ffe680'; bx.fillRect(x + 4, y - 52, 6, 8); } }
  // goal bell
  const g = lv.goal; if (g && !g.hidden) { const x = Math.round(g.x - cx), y = Math.round(g.y - cy - (g.drop > 0 ? g.drop * 500 : 0)); if (vis(x)) { const im = IMG.it_bell; const sw = Math.sin(t * (g.swing ? 14 : 2)) * (g.swing ? 0.25 : 0.04);
    const bg = bellGlowFor(bellKeyForLevel()) || glowC, bhex = currentBellColor();
    bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 3); bx.drawImage(bg, x - 90, y - 150, 180, 180); bx.globalAlpha = 1; bx.globalCompositeOperation = 'source-over';
    bx.save(); bx.translate(x, y - 100); bx.rotate(sw); if (usable(im)) bx.drawImage(im, -imW(im) / 2, -12, imW(im), imH(im)); else { bx.fillStyle = '#c88a2a'; bx.fillRect(-20, 0, 40, 50); }
    if (g.cracked) { bx.fillStyle = '#1d1230'; for (let k = 0; k < 7; k++) bx.fillRect((k % 2 ? 3 : -3) - 1, -4 + k * 7, 4, 9); bx.fillRect(-10, 30, 8, 3); bx.fillRect(4, 18, 9, 3); } bx.restore();
    if (g.swing) { bx.strokeStyle = hexRgba(bhex, 0.6 * (ringT / 1.9)); bx.lineWidth = 3; for (let k = 0; k < 3; k++) { bx.beginPath(); bx.arc(x, y - 70, ((1.9 - ringT) * 220 + k * 50) % 260, 0, Math.PI * 2); bx.stroke(); } } } }
  // pickups
  for (const s of lv.shards) { if (s.got) continue; const x = s.x - cx; if (!vis(x)) continue; const y = s.y - cy + Math.sin(t * 4 + s.x * 0.05) * 3; const im = usable(IMG.it_shard) ? IMG.it_shard : coinSprite();
    if (glowC) { bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = 0.22 + Math.sin(t * 6 + s.x * 0.05) * 0.05; bx.drawImage(glowC, Math.round(x) - 26, Math.round(y) - 26, 52, 52); bx.globalAlpha = 1; bx.globalCompositeOperation = 'source-over'; }
    drawImg(im, x, y + imH(im) / 2); }
  for (const n of lv.notes) { if (n.got) continue; const x = n.x - cx; if (!vis(x)) continue; const y = n.y - cy + Math.sin(t * 3 + n.x) * 4; const im = IMG.it_note; bx.globalAlpha = n.had ? 0.45 : 1;
    bx.globalCompositeOperation = 'lighter'; bx.globalAlpha *= 0.55; bx.drawImage(glowB, Math.round(x) - 34, Math.round(y) - 34, 68, 68); bx.globalCompositeOperation = 'source-over'; bx.globalAlpha = n.had ? 0.45 : 1;
    if (usable(im, 1)) drawImg(im, x, y + imH(im) / 2); else { bx.fillStyle = '#c8f0ff'; bx.fillRect(Math.round(x) - 8, Math.round(y) - 10, 16, 20); } bx.globalAlpha = 1;
    if (Math.random() < 0.08) spawn(n.x + (Math.random() - 0.5) * 30, n.y + (Math.random() - 0.5) * 30, 0, -20, 0.6, 2, '#ffffff', 0); }
  for (const h of lv.hearts) { if (h.got) continue; const x = h.x - cx; if (!vis(x)) continue; const y = h.y - cy + Math.sin(t * 5) * 3; const im = usable(IMG.it_heart) ? IMG.it_heart : heartSprite(); const pu = 1 + Math.sin(t * 8) * 0.05;
    if (glowR) { bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = 0.2 + Math.sin(t * 6) * 0.05; bx.drawImage(glowR, Math.round(x) - 30, Math.round(y) - 30, 60, 60); bx.globalAlpha = 1; bx.globalCompositeOperation = 'source-over'; }
    drawImg(im, x, y + imH(im) / 2, false, pu, pu); }
  // enemies
  if (hz()) for (const e of lv.enemies) {
    if (!e.alive && e.dead <= 0) continue; const x = e.x - cx; if (!vis(x)) continue; const y = e.y - cy; const im = IMG[e.key];
    const fly = e.kind === 'fly'; if (!fly) bx.drawImage(shadowC, Math.round(x - 20), Math.round(y - 5), 40, 10);
    let sx = 1, sy = 1; if (!e.alive) { sx = 1.4; sy = Math.max(0.1, e.dead / 0.45) * 0.4; } else if (!fly) { const b = Math.abs(Math.sin(e.t * 9)); sx = 1 + b * 0.06; sy = 1 - b * 0.06; } else { sy = 1 + Math.sin(e.t * 14) * 0.04; }
    if (ok(im)) drawImg(im, x, y + 2, e.face > 0, sx, sy); else { bx.fillStyle = '#7a3a8a'; bx.fillRect(Math.round(x - e.hw), Math.round(y - e.h * sy), e.hw * 2, Math.round(e.h * sy)); }
  }
  drawStalker(cx, cy);
  // boss
  const b = lv.boss; if (b && hz() && (b.alive || b.dead > 0)) { const x = b.x - cx, y = b.y - cy; const im = IMG.boss;
    bx.drawImage(shadowC, Math.round(x - 60), Math.round(b.gy - cy - 8), 120, 16);
    const sx = 1 + b.sq, sy = 1 - b.sq; bx.globalAlpha = !b.alive ? Math.max(0, b.dead / 1.6) : (b.inv > 0 && Math.floor(t * 20) % 2 ? 0.5 : 1);
    if (ok(im)) drawImg(im, x, y + 4, b.face > 0, sx, sy); else { bx.fillStyle = '#6a5a8a'; bx.fillRect(Math.round(x - 44), Math.round(y - 120 * sy), 88, Math.round(120 * sy)); }
    bx.globalAlpha = 1;
    if (b.active && b.alive) {
      const mx = Math.max(1, D().boss), hp = clamp(b.hp, 0, mx), bw = 64, bh = 8;
      const x0 = Math.round(x - bw / 2), y0 = Math.round(y - b.h - 46), fw = Math.round(bw * hp / mx);
      bx.fillStyle = '#1d1230'; bx.fillRect(x0 - 2, y0 - 2, bw + 4, bh + 4);
      bx.fillStyle = '#4a3a5a'; bx.fillRect(x0, y0, bw, bh);
      if (fw > 0) {
        bx.fillStyle = hp <= 1 && mx > 1 ? '#ff8a8a' : '#c9b6ff'; bx.fillRect(x0, y0, fw, bh);
        bx.fillStyle = 'rgba(255,255,255,0.35)'; bx.fillRect(x0, y0, fw, 2);
      }
      bx.fillStyle = '#1d1230';
      for (let k = 1; k < mx; k++) bx.fillRect(x0 + Math.round(bw * k / mx) - 1, y0, 2, bh);
      bossBar = { x: x0, y: y0, w: bw, h: bh, hp, max: mx };
    } }
  for (const w of lv.waves) { const x = Math.round(w.x - cx), y = Math.round(w.y - cy); bx.fillStyle = '#6f5f93'; bx.fillRect(x - 14, y - 18, 28, 18); bx.fillStyle = '#b9a8d8'; bx.fillRect(x - 10, y - 24, 20, 10); bx.fillStyle = '#efe8ff'; bx.fillRect(x - 6, y - 24, 8, 4); }
}
function drawSpring(x, y, sq) {
  const W = WORLDS[world];
  if (world === 0) { bx.fillStyle = '#f2e6c8'; bx.fillRect(x - 6, y - 14 * sq, 12, 14 * sq); bx.fillStyle = '#c9b48a'; bx.fillRect(x + 2, y - 14 * sq, 4, 14 * sq); const cy = y - 14 * sq; bx.fillStyle = '#7a1420'; bx.fillRect(x - 18, cy - 12, 36, 12); bx.fillStyle = '#e8394a'; bx.fillRect(x - 16, cy - 16, 32, 12); bx.fillStyle = '#ff8a8a'; bx.fillRect(x - 12, cy - 18, 20, 4); bx.fillStyle = '#ffffff'; bx.fillRect(x - 10, cy - 12, 4, 4); bx.fillRect(x + 6, cy - 14, 4, 4); }
  else { const h = 18 * sq; bx.fillStyle = '#444a5e'; bx.fillRect(x - 14, y - 4, 28, 4); bx.fillStyle = '#9aa6c8'; for (let i = 0; i < 3; i++) bx.fillRect(x - 10, y - 4 - (i + 1) * h / 4, 20, 2); bx.fillStyle = W.plat[2]; bx.fillRect(x - 16, y - 4 - h - 6, 32, 6); bx.fillStyle = W.plat[0]; bx.fillRect(x - 16, y - 4 - h - 6, 32, 2); }
}
const VPAL = [
  { coat: '#e0564a', dark: '#9a2e2a', hat: '#6a3a1e', hair: '#5a3214', skin: '#ffd2a8', legs: '#4a3a6a', kind: 1 },
  { coat: '#6a8a3a', dark: '#3e5a20', hat: '#8a5a2a', hair: '#d8d8d8', skin: '#f0c090', legs: '#5a4030', kind: 1 },
  { coat: '#f2c14e', dark: '#b5862a', hat: '#ffffff', hair: '#c0602a', skin: '#ffd8b8', legs: '#6a4a8a', kind: 2 },
  { coat: '#8a7a6a', dark: '#5a4a3a', hat: '#e8e0d0', hair: '#3a2a1a', skin: '#e8b890', legs: '#3a3a5a', kind: 0 },
  { coat: '#a05ab8', dark: '#6a3080', hat: '#e8e0f0', hair: '#e0e0e0', skin: '#ffd2b0', legs: '#4a2a5a', kind: 2 },
  { coat: '#3aa8a0', dark: '#1f6a64', hat: '#f6e2b0', hair: '#2a1a10', skin: '#c88a5a', legs: '#7a4a2a', kind: 0 },
  { coat: '#c86a2a', dark: '#7a3a14', hat: '#5a5a6a', hair: '#1a1a1a', skin: '#d89a6a', legs: '#3a3030', kind: 3 },
  { coat: '#4a7ae0', dark: '#284a9a', hat: '#ffffff', hair: '#2a1a10', skin: '#b87a4a', legs: '#5a3a2a', kind: 3 }
];
function mkVillager(P, walk) { // 2px pixel art with a 1px ink outline
  const c = mkCanvas(28, 46), g = c.getContext('2d'), u = 2, parts = [], R = (x, y, w, h, col) => parts.push([x, y, w, h, col]), a = walk ? -1 : 0, b = walk ? 1 : 0;
  R(4 + a, 18, 2, 4, P.legs); R(8 + b, 18, 2, 4, P.legs); R(4 + a, 21, 3, 1, '#3b2a1e'); R(8 + b, 21, 3, 1, '#3b2a1e');
  R(3, 11, 8, 8, P.coat); R(3, 11, 1, 8, P.dark); R(3, 16, 8, 1, P.dark); R(7, 12, 1, 4, P.dark);
  R(2, 12 + b, 1, 5, P.dark); R(11, 12 + a + 1, 1, 5, P.dark); R(2, 17 + b, 1, 1, P.skin); R(11, 18 + a, 1, 1, P.skin);
  R(4, 4, 6, 7, P.skin); R(5, 7, 1, 1, '#2b1d3c'); R(8, 7, 1, 1, '#2b1d3c'); R(4, 8, 1, 1, '#ff9a9a'); R(9, 8, 1, 1, '#ff9a9a'); R(6, 9, 2, 1, '#b05a4a');
  if (P.kind === 0) { R(3, 2, 8, 3, P.coat); R(3, 4, 1, 6, P.coat); R(10, 4, 1, 6, P.coat); R(4, 2, 6, 1, P.dark); }
  else if (P.kind === 1) { R(4, 2, 6, 2, P.hat); R(3, 4, 9, 1, P.hat); R(4, 5, 1, 2, P.hair); R(9, 5, 1, 2, P.hair); }
  else if (P.kind === 2) { R(4, 3, 6, 2, P.hair); R(3, 4, 1, 4, P.hair); R(10, 4, 1, 4, P.hair); R(6, 1, 2, 2, P.hair); R(4, 3, 6, 1, P.hat); }
  else { R(4, 1, 6, 3, P.hat); R(6, 0, 2, 1, '#ffffff'); R(4, 10, 6, 2, P.dark); R(9, 11, 2, 3, P.dark); }
  g.fillStyle = '#2b1d3c'; for (const [x, y, w, h] of parts) g.fillRect(x * u - 1, y * u - 1, w * u + 2, h * u + 2);
  for (const [x, y, w, h, col] of parts) { g.fillStyle = col; g.fillRect(x * u, y * u, w * u, h * u); }
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(8, 24, 2, 8); g.fillRect(10, 10, 4, 2);
  return c;
}
function villagers() { if (!VILL) VILL = VPAL.map((p) => ({ f: [mkVillager(p, false), mkVillager(p, true)], por: '' })); return VILL; }
function villagerPortrait(k) { const v = villagers()[k]; if (!v.por) { const c = mkCanvas(48, 48), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(v.f[0], 2, 0, 24, 24, 0, 0, 48, 48); v.por = c.toDataURL(); } return v.por; }
function drawReunited(cx, cy) {
  const r = lv.reunited; if (!r) return;
  const x = Math.round(r.x - cx), y = Math.round(r.y - cy); if (x < -70 || x > VW + 70) return;
  const S = villagers()[r.k], P = VPAL[r.k], bob = r.waving ? Math.round(Math.sin(gameTime * 9) * 1.5) : 0;
  bx.globalAlpha = 0.6; bx.drawImage(shadowC, x - 16, y - 5, 32, 10); bx.globalAlpha = 1;
  drawImg(S.f[0], x, y + 1 + bob, r.face < 0);
  if (r.waving) { // raised arm and hand, swinging as Wren passes
    const side = r.face < 0 ? -1 : 1, ang = side * (0.62 + Math.sin(gameTime * 11) * 0.28);
    bx.save(); bx.translate(x + side * 10, y - 19 + bob); bx.rotate(ang);
    bx.fillStyle = '#2b1d3c'; bx.fillRect(-3, -16, 6, 17);
    bx.fillStyle = P.coat; bx.fillRect(-2, -14, 4, 12);
    bx.fillStyle = '#2b1d3c'; bx.fillRect(-4, -21, 8, 8);
    bx.fillStyle = P.skin; bx.fillRect(-3, -20, 6, 5);
    bx.restore();
  }
}
function drawLost(cx, cy) {
  const v = lv.lost, r = lv.reunited, g = lv.goal, rd = lv.road; if (!v && !r) return;
  if (rd && g && !g.hidden) { const sx = Math.round(rd.x - cx), sy = Math.round(rd.y - cy); if (sx > -60 && sx < VW + 340) {
    const lit = state === 'road' || !!r || (v && (v.st === 'home' || (state === 'story' && v.st === 'road'))), p = WORLDS[world].plat;
    for (let k = 0; k < 12; k++) { const rx = sx + 14 + k * 26; if (rx > VW + 20) break; bx.fillStyle = lit ? '#fff3b0' : 'rgba(255,233,168,0.5)'; bx.fillRect(rx, sy - 3, 14, 3); if (lit) { bx.fillStyle = 'rgba(255,243,176,0.35)'; bx.fillRect(rx - 2, sy - 6, 18, 2); } }
    bx.fillStyle = '#2b1d3c'; bx.fillRect(sx - 4, sy - 46, 8, 46); bx.fillStyle = p[1]; bx.fillRect(sx - 2, sy - 46, 4, 46);
    bx.fillStyle = '#2b1d3c'; bx.fillRect(sx - 22, sy - 50, 40, 18); bx.fillRect(sx + 18, sy - 47, 4, 12); bx.fillRect(sx + 22, sy - 44, 4, 6);
    bx.fillStyle = '#8ee55a'; bx.fillRect(sx - 20, sy - 48, 36, 14); bx.fillRect(sx + 16, sy - 45, 4, 8); bx.fillRect(sx + 20, sy - 42, 2, 2); bx.fillStyle = '#c8ffb0'; bx.fillRect(sx - 20, sy - 48, 36, 3);
    bx.fillStyle = '#2c7f22'; for (let k = 0; k < 3; k++) bx.fillRect(sx - 15 + k * 10, sy - 42, 7, 3);
    const q = STORY.lost[lostIdx()];
    if (q && (r || lit || Math.abs(pl.x - rd.x) < 260)) txt(trf('Safe road to {0}', q[1]), clamp(sx, 110, VW - 110), sy - 58, 12, 'center', '#c8ffb0');
  } }
  if (r) drawReunited(cx, cy);
  if (!v || v.st === 'home') return; const x = Math.round(v.x - cx), y = Math.round(v.y - cy); if (x < -60 || x > VW + 60) return;
  const S = villagers()[v.k], im = S.f[v.walk && Math.floor(gameTime * 8) % 2 ? 1 : 0], sh = v.st === 'wait' ? Math.round(Math.sin(v.t * 22) * 0.8) : 0;
  bx.globalAlpha = 0.6 * v.a; bx.drawImage(shadowC, x - 16, y - 5, 32, 10); bx.globalAlpha = v.a; drawImg(im, x + sh, y + 1, v.face < 0); bx.globalAlpha = 1;
  if (v.st === 'wait' && vilMode() && Math.abs(pl.x - v.x) < 460) { const by = y - 66 + Math.round(Math.sin(gameTime * 6) * 3); bx.fillStyle = '#2b1d3c'; bx.fillRect(x - 11, by - 2, 22, 20); bx.fillStyle = '#fff4dc'; bx.fillRect(x - 9, by, 18, 16); bx.fillStyle = '#e0564a'; bx.fillRect(x - 1, by + 3, 3, 7); bx.fillRect(x - 1, by + 12, 3, 2); txt('Help!', x, by - 8, 12, 'center', '#ffe9a8'); }
}
function heroFrames() { const pre = skin === 'sable' && canUseSable() ? 'sable_' : 'hero_'; return [pre + 'idle', pre + 'run1', pre + 'run2', pre + 'jump']; }
function drawPlayer(cx, cy) {
  const W = WORLDS[world], t = gameTime, fr = heroFrames();
  // ghost (Echo Trials)
  if (runMode === 'trial' && ghostPlay && state !== 'title') { const k = Math.min(Math.floor(trialT * 8), ghostPlay.length / 3 - 1) * 3; if (k >= 0) { const gx = ghostPlay[k] * 2 - cx, gy = ghostPlay[k + 1] * 2 - cy, code = ghostPlay[k + 2]; const gi = GHOSTI[fr[code >> 1]]; bx.globalAlpha = 0.5; if (gi) drawImg(gi, gx, gy + 2, !(code & 1)); else { bx.fillStyle = '#7fe8ff'; bx.fillRect(Math.round(gx - 10), Math.round(gy - 50), 20, 50); } bx.globalAlpha = 1; } }
  if (!pl.visible || state === 'title' || state === 'edit') return;
  const p = pl, x = p.x - cx, y = p.y - cy;
  // shadow on the ground below
  let gy = null; const c = Math.floor(p.x / T); for (let r = Math.max(0, Math.floor(p.y / T)); r < Math.min(ROWS, Math.floor(p.y / T) + 7); r++) { const k = tk(c, r); if (SOLID[k] || k === 3) { gy = r * T; break; } }
  if (gy != null && state !== 'dying') { const d = clamp((gy - p.y) / 200, 0, 1); bx.globalAlpha = 1 - d * 0.7; bx.drawImage(shadowC, Math.round(x - 22 + d * 6), Math.round(gy - cy - 6), Math.round(44 - d * 12), 12); bx.globalAlpha = 1; }
  if (p.inv > 0 && state === 'play' && Math.floor(t * 16) % 2) return;
  const im = dyed(fr[frameIndex()]);
  const sx = 1 + p.sq * 0.8, sy = 1 - p.sq; const rot = state === 'dying' ? t * 10 : 0;
  // lantern glow
  bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = W.night ? 0.9 : 0.45; const gl = lanternGlow(); const gz = 110 + Math.sin(t * 7) * 6; bx.drawImage(gl, Math.round(x + p.face * 16 - gz / 2), Math.round(y - 26 - gz / 2), gz, gz); bx.globalAlpha = 1; bx.globalCompositeOperation = 'source-over';
  if (ok(im) || im.tagName === 'CANVAS') { if (rot) { bx.save(); bx.translate(x, y - 30); bx.rotate(rot); drawImg(im, 0, 30, p.face < 0, sx, sy); bx.restore(); } else { drawImg(im, x, y + 2, p.face < 0, sx, sy); drawHat(fr[frameIndex()], x, y + 2, p.face < 0, sx, sy); } }
  else { bx.fillStyle = '#4f8a3a'; bx.fillRect(Math.round(x - 11 * sx), Math.round(y - 52 * sy), Math.round(22 * sx), Math.round(52 * sy)); bx.fillStyle = '#ffcf9a'; bx.fillRect(Math.round(x - 6), Math.round(y - 44 * sy), 12, 10); }
}
function drawHUD() {
  const compact = FLAGS.mobile && P.orientation === 'portrait' && coarse();
  const sz = compact ? 20 : 24, gap = sz + 2, x0 = 12, y0 = P.framed ? 44 : 10, inf = infHearts();
  const mh = inf ? 1 : maxHearts(); const hi = usable(IMG.it_heart) ? IMG.it_heart : heartSprite();
  const hw0 = imW(hi) || 1, hh0 = imH(hi) || 1;
  for (let i = 0; i < mh; i++) { bx.globalAlpha = inf || i < hearts ? 1 : 0.25; if (hi) bx.drawImage(hi, x0 + i * gap, y0, sz, Math.round(sz * hh0 / hw0)); else { bx.fillStyle = '#ff4a5e'; bx.fillRect(x0 + i * gap + 3, y0 + 3, sz - 6, sz - 6); } }
  bx.globalAlpha = 1;
  const fs = compact ? 16 : 20;
  if (inf) txt('\u221e', x0 + mh * gap + 4, y0 + sz - 2, fs + 6, 'left', '#ffd0d6');
  else if (runMode !== 'trial' && runMode !== 'custom') txt('×' + lives, x0 + mh * gap + 4, y0 + sz - 4, fs);
  const y1 = y0 + sz + 8; const si = usable(IMG.it_shard) ? IMG.it_shard : coinSprite();
  if (si) bx.drawImage(si, x0, y1, Math.round(sz * (imW(si) || 1) / (imH(si) || 1)), sz);
  const got = lv.shards.reduce((a, s) => a + (s.got ? 1 : 0), 0);
  txt(got + '/' + lv.shards.length, x0 + sz + 4, y1 + sz - 4, fs);
  const ni = IMG.it_note; const nx = x0 + sz + 4 + (compact ? 64 : 78);
  for (let k = 0; k < lv.notes.length; k++) { bx.globalAlpha = lv.notes[k].got ? 1 : 0.25; if (ok(ni)) bx.drawImage(ni, nx + k * (sz + 2), y1, Math.round(sz * ni.width / ni.height), sz); else { bx.fillStyle = '#c8f0ff'; bx.fillRect(nx + k * (sz + 2), y1, sz - 6, sz); } }
  bx.globalAlpha = 1;
  if (runMode === 'trial') txt('⏱ ' + fmtT(trialT), VW / 2, 34, compact ? 20 : 24, 'center', '#bff6ff');
  else if (compact) txt('Score ' + score, x0, y1 + sz + 24, fs);
  else txt('Score ' + score, VW / 2, 30, 22, 'center');
  if ((FLAGS.difficulty || diffKey === 'baby' || diffKey === 'creative') && runMode !== 'trial') {
    const dl = diffKey.toUpperCase() + (creative() ? (flyOn ? ' \u00b7 FLYING' : '') + (jumpMul !== 1 ? ' \u00b7 JUMP \u00d7' + jumpMul : '') : ''), dc = { easy: '#8ee55a', baby: '#ffb3e6', hard: '#ff6f8a', creative: '#7ff6e8' }[diffKey] || '#ffe9a8';
    if (compact) txt(dl, x0, y1 + sz + 46, 14, 'left', dc); else txt(dl, VW / 2, 52, 15, 'center', dc);
  }
  if (lvToast > 0) { bx.globalAlpha = Math.min(1, lvToast); const L = LEVELS[li]; txt(runMode === 'custom' && ED ? 'Custom: ' + ED.doc.name : runMode === 'endless' ? trf('Infinite adventure {0}', lvCode(li)) + ': ' + lvName(li) : L.bonus ? 'Bonus: ' + L.name : 'World ' + lvCode(li) + ': ' + L.name, VW / 2, VH * 0.3, compact ? 24 : 34, 'center', '#ffe9a8'); bx.globalAlpha = 1; }
}
function txt(s, x, y, size, align, col) { s = tr(s); bx.font = 'bold ' + size + 'px "Courier New",monospace'; bx.textAlign = align || 'left'; bx.lineJoin = 'round'; bx.lineWidth = 5; bx.strokeStyle = '#1d1230'; bx.strokeText(s, x, y); bx.fillStyle = col || '#ffffff'; bx.fillText(s, x, y); }

// ================= main loop =================
function ambient(dt) {
  const W = WORLDS[world]; const n = W.key === 'peaks' ? 3 : 1;
  for (let k = 0; k < n; k++) if (Math.random() < dt * 14) {
    const x = camX + Math.random() * VW, y = camY + Math.random() * VH;
    if (W.key === 'meadow') spawn(x, y, 10 + Math.random() * 20, -10 - Math.random() * 15, 3, 2, W.amb, 0);
    else if (W.key === 'dunes') spawn(camX + VW + 10, y, -260 - Math.random() * 120, 10, 3, 2, W.amb, 0);
    else if (W.key === 'peaks') spawn(x, camY - 10, -20 + Math.random() * 20, 50 + Math.random() * 40, 6, Math.random() < 0.3 ? 4 : 2, '#ffffff', 0);
    else spawn(camX + VW + 10, y, -60 - Math.random() * 40, 0, 6, 4, 'rgba(255,255,255,0.8)', 0);
  }
  for (const u of lv.ups) if (Math.random() < dt * 10 && u.x1 > camX && u.x0 < camX + VW) spawn(u.x0 + Math.random() * (u.x1 - u.x0), camY + VH, 0, -300 - Math.random() * 100, 2, 2, 'rgba(255,255,255,0.7)', 0);
}
function update(dt) {
  gameTime += dt; shake = Math.max(0, shake - dt * 30); if (toastT > 0) { toastT -= dt; if (toastT <= 0) { $('sign').style.display = 'none'; signShown = -1; } }
  for (let i = 0; i < PN; i++) if (PL[i] > 0) { PL[i] -= dt; PVY[i] += PG[i] * dt; PX[i] += PVX[i] * dt; PY[i] += PVY[i] * dt; }
  updCrumbs(dt); updCoinRain(dt);
  if (state === 'story') updDialog(dt);
  if (state === 'intro') { introT += dt; if (introT >= INTRO_LEN) endIntro(); return; }
  if (state === 'ending') { endClk += dt; if (endClk >= END_TL.total) endEnding(); return; }
  if (state === 'music') { updMusic(dt); return; }
  if (state === 'replay') { updateReplay(dt); return; }
  if (state === 'sprites') spTick(dt);
  if (LS) { if (runMode === 'custom' && (state === 'play' || state === 'dying' || state === 'ring' || state === 'story')) lsTick(); else lsStop(); }
  if (state === 'fin' && gibEls.length) { gibT -= dt; if (gibT <= 0) { gibT = 0.09; const sd = Math.floor(gameTime * 11); gibEls.forEach((el, k) => { el.textContent = gibStr(sd + k * 97, 9); }); } }
  if (!lv) return;
  const crWant = state === 'play' && creative(); if (crWant !== crShown) { crShown = crWant; $('crBtn').hidden = !crWant; }
  if (state === 'edit') return;
  ambient(dt);
  if (state !== 'play' && cpNear) { cpNear = false; $('cpShop').hidden = true; }
  if (TMENU.has(state)) { if (!skinIconOk && state === 'title') drawSkinIcon(); tCyc += dt; fadeA = Math.max(0, fadeA - dt * 0.8); if (tCyc > 7) nextTitleWorld(); camX = (120 + tCyc * 60) % Math.max(1, lv.w * T - VW); camY = VH >= LH ? LH - VH * 0.82 : LH - VH; updEnemies(dt); return; }
  if (lvToast > 0 && state === 'play') lvToast -= dt;
  if (state === 'play') {
    levelTime += dt; if (runMode === 'trial') trialT += dt;
    updPlayer(dt); updTrail(dt); codeTick(dt); updLost(dt); updCrumbles(dt); updEnemies(dt); updCS(dt); updHazards(dt); updStalker(dt); if (lv.boss) updBoss(dt); if (state === 'play') updPickups(dt);
    if (lv.goal && lv.goal.drop > 0) lv.goal.drop = Math.max(0, lv.goal.drop - dt);
    updCam(dt); updSign(); if (state === 'play') updCpShop(); if (tut) tutTick();
    intensityTimer -= dt; if (intensityTimer <= 0 && M && audioOn) { intensityTimer = 0.25; let danger = 0; if (hz()) for (const e of lv.enemies) if (e.alive && Math.abs(e.x - pl.x) < 220) danger = 1; if (lv.stalker && Math.abs(lv.stalker.x - pl.x) < 260) danger = 1.2; if (lv.arena && lv.arena.on && lv.boss.alive) danger = 1.3; const want = clamp(0.4 + 0.3 * Math.min(1, Math.abs(pl.vx) / 260) + 0.22 * danger, 0, 1); musicIntensity += (want - musicIntensity) * 0.5; try { M.setIntensity(musicIntensity); } catch (e) { /* ignore */ } }
  } else if (state === 'dying') {
    dyingT -= dt; pl.vy += GRAV * dt; pl.y += pl.vy * dt; updEnemies(dt);
    if (dyingT <= 0) afterDeath();
  } else if (state === 'ring') {
    ringT -= dt; if (Math.random() < 0.5) spawn(lv.goal.x + (Math.random() - 0.5) * 120, lv.goal.y - 60 - Math.random() * 80, 0, -60, 1, 3, '#ffe08a', 0);
    if (ringT <= 0) { lv.goal.swing = 0; afterRing(); }
  } else if (state === 'story') updCam(dt);
  else if (state === 'road') { updRoad(dt); updCam(dt); }
  else if (state === 'punish') {
    punT -= dt; const m = lv.stalker; if (m) { m.t += dt; m.x += (pl.x - m.x) * Math.min(1, dt * 1.6); m.y += (pl.y - 60 - m.y) * Math.min(1, dt * 1.6); m.face = pl.x > m.x ? 1 : -1; }
    if (Math.random() < 0.6) spawn(pl.x + (Math.random() - 0.5) * 300, pl.y - Math.random() * 200, (Math.random() - 0.5) * 40, -20, 1.2, 4, Math.random() < 0.5 ? '#3a2856' : '#6a4c9c', -10);
    if (punT <= 0) punished();
  }
}
let last = performance.now(), simAcc = 0;
const SIM_STEP = 1 / 60;
function frame(now) {
  if (quitDone) return; // the quit page: the game is over for good
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (document.hidden || P.paused) return;
  simAcc += dt * timeScale;
  let steps = 0;
  while (simAcc >= SIM_STEP && steps < 4) {
    if (state !== 'boot') runTick();
    update(SIM_STEP);
    simAcc -= SIM_STEP;
    steps++;
  }
  if (steps === 4) simAcc = 0;
  render();
  drawCoinRain();
}

// ================= input =================
const coarse = () => P.input === 'touch' || touchedEver || !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
function recompute() {
  let zl = false, zr = false, zj = false; for (const z of zones.values()) { if (z === 'L') zl = true; else if (z === 'R') zr = true; else zj = true; }
  const j = keys.jump || tbtn.J || zj; if (j && !inp.jump && state === 'play') pl.jbuf = 0.13;
  inp.jump = j; inp.left = keys.left || tbtn.L || zl; inp.right = keys.right || tbtn.R || zr;
  const dn = keys.down || tbtn.D;
  if (dn && !inp.down && state === 'play' && loreNear >= 0 && !cpNear && !(flyOn && creative())) readLoreNear();
  inp.down = dn;
  for (const [id, k] of [['bL', 'L'], ['bR', 'R'], ['bJ', 'J'], ['bD', 'D']]) $(id).classList.toggle('on', tbtn[k]);
}
let lastDlgTap = 0;
function dlgTap(fn) { const now = performance.now(); if (now - lastDlgTap < 90) return; lastDlgTap = now; fn(); }
function onDlgTap(el, fn) {
  el.addEventListener('click', (e) => { e.stopPropagation(); dlgTap(fn); });
  el.addEventListener('touchstart', (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); touchedEver = true; startAudio(); dlgTap(fn); }, { passive: false });
}
function tapOnce(fn) { const now = performance.now(); if (now - lastTap < 350) return; lastTap = now; fn(); }
function onTap(el, fn) {
  el.addEventListener('click', (e) => { e.stopPropagation(); tapOnce(fn); });
  el.addEventListener('touchstart', (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); touchedEver = true; startAudio(); tapOnce(fn); }, { passive: false });
}
const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyZ: 'jump', KeyK: 'jump', ArrowDown: 'down', KeyS: 'down' };
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) return;
  startAudio();
  if (state === 'intro') { if (!e.repeat && e.key !== 'Escape' && e.key !== 'p' && e.key !== 'P') endIntro(); return; }
  const k = KEYMAP[e.code];
  if (k) e.preventDefault();
  if (state === 'edit') { const pan = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code]; if (pan) camX = edClampX(camX + pan * T * 3); else if (e.code === 'Enter' && !e.repeat) playCustom(); else if (!e.repeat && (e.code === 'BracketLeft' || e.code === 'Comma' || e.code === 'KeyQ')) edStep(-1); else if (!e.repeat && (e.code === 'BracketRight' || e.code === 'Period' || e.code === 'KeyE')) edStep(1); else if (!e.repeat && (e.code === 'Equal' || e.code === 'NumpadAdd')) edZoomStep(1); else if (!e.repeat && (e.code === 'Minus' || e.code === 'NumpadSubtract')) edZoomStep(-1); else if (!e.repeat && e.code === 'KeyZ') edUndo(); return; }
  if (state === 'music') { if (!e.repeat && e.code === 'Space') { e.preventDefault(); muToggle(); } else if (!e.repeat && e.code === 'Escape') leaveMusic(); return; }
  if (state === 'play' && creative() && !e.repeat) {
    if (e.code === 'KeyF') { toggleFly(); return; }
    if (e.code === 'BracketRight' || e.code === 'Equal') { jumpStep(1); return; }
    if (e.code === 'BracketLeft' || e.code === 'Minus') { jumpStep(-1); return; }
    if (e.code === 'KeyT') { openCr(); return; }
  }
  if (state === 'story' && !e.repeat && (k || e.code === 'Enter')) { e.preventDefault(); advance(false); return; }
  if ((e.code === 'KeyE' || e.code === 'ArrowDown') && !e.repeat && state === 'play' && !(flyOn && creative())) {
    if (cpNear) { openCpShop(); return; }
    if (loreNear >= 0 && readLoreNear()) return;
  }
  if (e.code === 'Enter' && !e.repeat) { primary(); return; }
  if (e.code === 'KeyM' && !e.repeat) { toggleMute(); return; }
  if (k) { keys[k] = true; recompute(); }
});
window.addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) { keys[k] = false; recompute(); } });
window.addEventListener('blur', () => { keys.left = keys.right = keys.jump = keys.down = false; tbtn.L = tbtn.R = tbtn.J = tbtn.D = false; zones.clear(); tfing.clear(); mouseB.L = mouseB.R = mouseB.J = mouseB.D = false; recompute(); });
function primary() {
  if (P.paused) { P.setPaused(false); return; }
  const map = { intro: 'introSkip', title: 'tPlay', playmenu: 'playBtn', settings: 'setBack', profiles: 'profBack', quit: 'qBack', shop: 'shBack', cpshop: 'shBack', clear: 'clNext', over: 'ovRetry', fin: 'finAgain', ending: 'endSkip', trials: 'trBack', trialEnd: 'teRetry', mode: 'mAdv', lvlmenu: 'lvMake', sprites: 'spDone', maker: 'mkBack', ctools: 'crBack', punished: 'punGo', cdone: 'cdEdit', src: 'srcDl', code: 'codeRun', music: 'muPlay' };
  const id = map[state]; if (id) $(id).click();
}
function zoneOf(clientX) { const r = cv.getBoundingClientRect(); const f = (clientX - r.left) / Math.max(1, r.width); return f < 0.25 ? 'L' : f < 0.5 ? 'R' : 'J'; }
cv.addEventListener('pointerdown', (e) => { startAudio(); if (e.pointerType === 'touch') touchedEver = true; if (state === 'music') { if (e.pointerType === 'touch') muTouchT = performance.now(); muTap(e.clientX, e.clientY); return; } if (state === 'edit') { edDown(e.clientX, e.clientY, e.pointerId, e.button); return; } if (state === 'intro') { tapOnce(endIntro); return; } if (state === 'story') { dlgTap(() => advance(false)); return; } zones.set('p' + e.pointerId, zoneOf(e.clientX)); recompute(); });
const endP = (e) => { if (zones.delete('p' + e.pointerId)) recompute(); };
cv.addEventListener('pointerup', endP); cv.addEventListener('pointercancel', endP); cv.addEventListener('pointerleave', endP);
cv.addEventListener('touchstart', (e) => { touchedEver = true; startAudio(); if (e.cancelable) e.preventDefault(); if (state === 'music') { if (performance.now() - muTouchT > 500) for (const t of e.changedTouches) muTap(t.clientX, t.clientY); return; } if (state === 'edit') return; if (state === 'intro') { tapOnce(endIntro); return; } if (state === 'story') { dlgTap(() => advance(false)); return; } for (const t of e.changedTouches) zones.set('t' + t.identifier, zoneOf(t.clientX)); recompute(); }, { passive: false });
const endT = (e) => { let ch = false; for (const t of e.changedTouches) ch = zones.delete('t' + t.identifier) || ch; if (ch) recompute(); };
cv.addEventListener('touchend', endT); cv.addEventListener('touchcancel', endT);
window.addEventListener('pointermove', (e) => {
  if (state !== 'edit' || !ED) return; edMove(e.clientX, e.clientY, e.pointerId);
});
window.addEventListener('pointerup', (e) => { if (state === 'edit' && ED) edPtrUp(e); else edPtr.clear(); });
window.addEventListener('pointercancel', (e) => { edPtr.delete(e.pointerId); if (edPtr.size < 2) edPinch = null; });
cv.addEventListener('wheel', (e) => { if (state !== 'edit') return; e.preventDefault(); if (e.ctrlKey || e.metaKey) { edSetZoom(edZoom * Math.exp(-e.deltaY * 0.0025), e.clientX, e.clientY); return; } camX = edClampX(camX + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY)); }, { passive: false });
// thumb buttons: each finger keeps its button, a finger on ◀ or ▶ slides between them without lifting; mouse uses pointer events
const TB = [['bL', 'L'], ['bR', 'R'], ['bJ', 'J'], ['bD', 'D']], tfing = new Map(), mouseB = { L: false, R: false, J: false, D: false };
function tbSync() { for (const [, k] of TB) { let on = mouseB[k]; for (const v of tfing.values()) if (v === k) on = true; tbtn[k] = on; } recompute(); }
function lrAt(x) { const a = $('bL').getBoundingClientRect(), b = $('bR').getBoundingClientRect(); return Math.abs(x - (a.left + a.width / 2)) <= Math.abs(x - (b.left + b.width / 2)) ? 'L' : 'R'; }
for (const [id, k] of TB) {
  const el = $(id);
  el.addEventListener('touchstart', (e) => { touchedEver = true; e.stopPropagation(); if (e.cancelable) e.preventDefault(); startAudio(); if (state === 'story') { dlgTap(() => advance(false)); return; } for (const t of e.changedTouches) tfing.set(t.identifier, k === 'L' || k === 'R' ? lrAt(t.clientX) : k); tbSync(); }, { passive: false });
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') return; e.stopPropagation(); startAudio(); if (state === 'story') { dlgTap(() => advance(false)); return; } try { el.setPointerCapture(e.pointerId); } catch (er) { /* synthetic */ } mouseB[k] = true; tbSync(); });
  const mup = (e) => { if (e && e.pointerType === 'touch') return; if (mouseB[k]) { mouseB[k] = false; tbSync(); } };
  el.addEventListener('pointerup', mup); el.addEventListener('pointercancel', mup); el.addEventListener('lostpointercapture', mup);
}
window.addEventListener('touchmove', (e) => { if (!tfing.size) return; let ch = false; for (const t of e.changedTouches) { const v = tfing.get(t.identifier); if (v === 'L' || v === 'R') { const n = lrAt(t.clientX); if (n !== v) { tfing.set(t.identifier, n); ch = true; } } } if (ch) tbSync(); }, { passive: true });
const tbEnd = (e) => { let ch = false; for (const t of e.changedTouches) ch = tfing.delete(t.identifier) || ch; if (ch) tbSync(); };
window.addEventListener('touchend', tbEnd); window.addEventListener('touchcancel', tbEnd);
const fsSync = () => document.body.classList.toggle('fs', !!(document.fullscreenElement || document.webkitFullscreenElement));
document.addEventListener('fullscreenchange', fsSync); document.addEventListener('webkitfullscreenchange', fsSync);
const dlgEl = $('dlg');
dlgEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target.closest('button')) return; startAudio(); dlgTap(() => advance(false)); });
dlgEl.addEventListener('touchstart', (e) => { e.stopPropagation(); if (e.target.closest('button')) return; if (e.cancelable) e.preventDefault(); startAudio(); dlgTap(() => advance(false)); }, { passive: false });
onDlgTap($('dNext'), () => advance(false)); onDlgTap($('dSkip'), () => advance(true));
function toggleMute() { muted = !muted; $('muteBtn').textContent = muted ? '🔇' : '🔊'; if (state === 'settings' || setFromPause) setBtn($('setSnd'), 'sound', 'Sound: ' + (muted ? 'off' : 'on')); if (M && audioOn) { try { M.mute(muted); } catch (e) { /* ignore */ } } }
onTap($('muteBtn'), () => { startAudio(); toggleMute(); });
onTap($('playBtn'), () => { startAudio(); startRun(unlocked); });
onTap($('clNext'), () => { if (runMode === 'endless' && INF) { startInf(INF.n + 1); return; } if (LEVELS[li].bonus) showTitle(); else if (netClient()) toast('Waiting for the host to pick the next level\u2026', 2); else startLevel(li + 1, 'story', false); });
onTap($('clHome'), showTitle); onTap($('ovRetry'), retryLevel); onTap($('ovHome'), showTitle); onTap($('finAgain'), showTitle);
onTap($('trialBtn'), showTrials); onTap($('trBack'), () => showTitle('playOv')); onTap($('teRetry'), () => startLevel(li, 'trial', true)); onTap($('teList'), showTrials);
onTap($('skWren'), () => { skin = 'wren'; showTitle('playOv'); saveGame(); }); onTap($('skSable'), () => { if (!canUseSable()) { showShop('title'); return; } skin = 'sable'; showTitle('playOv'); saveGame(); });
onTap($('shopBtn'), showShop); onTap($('shBack'), closeShop); onTap($('cpShop'), openCpShop); onTap($('shMystery'), () => { startAudio(); mysteryDye(); });
onTap($('tPlay'), () => { startAudio(); showTitle('modeOv'); }); onTap($('pBack'), () => showTitle('modeOv'));
onTap($('mAdv'), () => { startAudio(); if (diffKey === 'creative') setDiff('normal'); showTitle('playOv'); });
onTap($('mBaby'), () => { startAudio(); setDiff('baby'); showTitle('playOv'); toast('Baby mode: no gaps, no traps, no crumbling ledges, endless hearts.', 2.6); }); onTap($('mBack'), () => showTitle());
onTap($('mkBack'), () => showTitle('lvlOv'));
onTap($('crBtn'), openCr); onTap($('crBack'), closeCr); onTap($('crJm'), () => jumpStep(-1)); onTap($('crJp'), () => jumpStep(1)); onTap($('crFly'), toggleFly);
onTap($('crEdit'), () => { if (runMode === 'custom' && ED) resumeEditor(); else openEditor(toDoc(buildLevel(li), 'My ' + lvName(li), li), 'play'); });
onTap($('punGo'), () => startLevel(0, 'story', true));
onTap($('cdEdit'), () => { if (ED) resumeEditor(); else showTitle('makerOv'); }); onTap($('cdAgain'), () => { if (ED) playCustom(); });
onTap($('edExit'), exitEditor); onTap($('edPlay'), playCustom); onTap($('edSave'), saveCustom);
onTap($('finSrc'), () => showSource('fin')); onTap($('srcBack'), closeSource); onTap($('srcDl'), downloadHtml);
onTap($('tLang'), () => { startAudio(); showSettings(); });
onTap($('mInf'), () => { startAudio(); if (diffKey === 'creative') setDiff('normal'); startInf(0, true); });
onTap($('mMusic'), () => { showMusic(); }); onTap($('muBack'), leaveMusic); onTap($('muPlay'), muToggle); onTap($('muPg'), () => { MU.page = MU.L && MU.L.pages > 1 ? (MU.page + 1) % MU.L.pages : 0; MU.L = null; sfx('select'); });
onTap($('edMode'), () => { ED.mode = { auto: 'tap', tap: 'paint', paint: 'area', area: 'auto' }[ED.mode] || 'auto'; ED.sel = null; edLabels(); sfx('select'); toast(tr({ auto: 'Auto: every tap places a whole row of blocks, and dragging paints rows as you go.', tap: 'Tap: place one brush at a time, drag to scroll.', paint: 'Paint: drag to place or replace many blocks at once.', area: 'Area: drag a box, then Fill, Replace or Clear it.' }[ED.mode]), 2.4); });
onTap($('edBrush'), () => { if (ED.mode === 'auto') ED.row = { 3: 5, 5: 7, 7: 3 }[ED.row] || 3; else ED.brush = { 1: 2, 2: 3, 3: 5, 5: 1 }[ED.brush] || 1; edLabels(); sfx('select'); });
onTap($('edUndo'), () => edUndo()); onTap($('edCode'), showCode);
onTap($('eaFill'), () => edAreaDo('fill')); onTap($('eaRep'), () => edAreaDo('replace')); onTap($('eaClr'), () => edAreaDo('clear')); onTap($('eaNo'), () => edAreaDo('cancel'));
onTap($('codeRun'), codeRunBtn); onTap($('codeBack'), () => { ED.doc.js = $('codeTx').value.slice(0, 8000); resumeEditor(); });
onTap($('codeEx'), () => { $('codeTx').value = CODE_EXAMPLE; sfx('select'); }); onTap($('codeClr'), () => { $('codeTx').value = ''; sfx('whoosh'); });
function titleTap() { // five quick taps on the title open the source viewer
  const now = performance.now(); if (now - ttLast < 60) return; ttN = now - ttLast < 1500 ? ttN + 1 : 1; ttLast = now;
  const h = $('tTitle'); h.classList.remove('tw'); void h.offsetWidth; h.classList.add('tw'); sfx('blip');
  if (ttN >= 5 && state === 'title') { ttN = 0; showSource('title'); downloadHtml(); }
}
$('tTitle').addEventListener('pointerdown', (e) => { e.stopPropagation(); startAudio(); titleTap(); });
$('tTitle').addEventListener('touchstart', (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); touchedEver = true; startAudio(); titleTap(); }, { passive: false });
onTap($('endSkip'), () => { if (state !== 'ending') return; if (endClk < END_TL.fade) endClk = END_TL.fade; else endEnding(); });
onTap($('srcSel'), () => { const tx = $('srcTx'); tx.focus(); tx.select(); try { tx.setSelectionRange(0, tx.value.length); } catch (er) { /* old browsers */ } let okc = false; try { okc = document.execCommand('copy'); } catch (er) { /* sandboxed */ } toast(okc ? 'Source code copied!' : 'All selected: press Ctrl+C (or Copy) to copy it.', 2.2); });
onTap($('tProf'), () => { startAudio(); showProfiles(); }); onTap($('profBack'), () => showTitle());
onTap($('tSet'), () => { startAudio(); showSettings(); }); onTap($('tTut'), () => { startAudio(); tutAgain = true; startRun(0); }); onTap($('introSkip'), endIntro); onTap($('setBack'), () => { if (setFromPause) closePauseSettings(true); else showTitle(); });
onTap($('tQuit'), showQuitPage); onTap($('qBack'), () => { if (M && audioOn && M.ctx) M.ctx.resume().catch(() => {}); showTitle(); });
onTap($('setSnd'), () => { startAudio(); toggleMute(); }); onTap($('setShk'), () => { shakeOn = !shakeOn; if (setFromPause) setLabels(); else showSettings(); saveGame(); if (shakeOn) addShake(8); });
onTap($('setCrumb'), () => { breadcrumbsOn = !breadcrumbsOn; if (!breadcrumbsOn) crumbReset(); else crumbReset(); sfx('select'); if (setFromPause) setLabels(); else showSettings(); saveGame(); });
const buy = () => P.post('whimcade:purchase', { item: 'starlight_trail' });
onTap($('buyT'), buy); onTap($('buyT2'), buy);

// ================= platform features =================
function onResize(st) {
  lastFit = st; const a = st.cssW / Math.max(1, st.cssH);
  VH = 576; VW = Math.round(VH * a);
  if (VW < 448) { VW = 448; VH = Math.round(VW / a); }
  if (VW > 1100) { VW = 1100; VH = Math.round(VW / a); }
  zoomApplied = edZoom !== 1 && document.body.classList.contains('edit'); if (zoomApplied) { VW = Math.round(VW / edZoom); VH = Math.round(VH / edZoom); }
  buf.width = VW; buf.height = VH; cacheKey = ''; MU.L = null;
  if (rainCv) { rainCv.width = VW; rainCv.height = VH; }
  if (lv && state !== 'title' && state !== 'edit') snapCam();
}
function setupFeatures() {
  if (TUNE.show_touch_controls) P.touchControls($('tc')); else $('tc').classList.add('off');
  if (FLAGS.mobile) { document.body.classList.add('mob'); const upd = () => document.body.classList.toggle('coarse', coarse()); upd(); window.addEventListener('touchstart', () => { touchedEver = true; upd(); }, { capture: true, passive: true }); }
  if (FLAGS.fullscreen) { const b = $('fsBtn'); b.hidden = false; P.fullscreenButton(b); }
  if (FLAGS.pause) {
    const b = $('pauseBtn'); b.hidden = false;
    P.pause({ button: b, overlay: $('pauseOv'), onPause: () => { capturePausePreview(); if (M && audioOn && M.ctx) M.ctx.suspend().catch(() => {}); }, onResume: () => { closePauseSettings(false); last = performance.now(); if (M && audioOn && M.ctx) M.ctx.resume().catch(() => {}); } });
    onTap($('psResume'), () => P.setPaused(false)); onTap($('psSet'), pauseSettings); onTap($('psHome'), () => { P.setPaused(false); saveGame(); showTitle(); }); // only the title's Quit opens the quit page
  }
  if (FLAGS.difficulty) { $('diffBox').hidden = false; diffPick = P.difficulty($('diffEl'), { value: 'normal', onPick: (k) => { diffKey = k; $('diffHelp').textContent = DIFF_HELP[k]; renderModeRow(); } }); }
  if (P.framed) document.body.classList.add('framed');
  const box = document.createElement('div'); box.id = 'hsBox'; $('hsHome').appendChild(box);
  if (FLAGS.highscores) hsBoard = P.highscores(box, { title: 'Best score' });
  if (FLAGS.echo_trials) $('trialBtn').hidden = false;
  P.on('whimcade:owned', (m) => { owned = new Set(Array.isArray(m.items) ? m.items.filter((x) => typeof x === 'string') : []); forSale = Array.isArray(m.for_sale) ? m.for_sale : []; updBuy(); });
  P.on('whimcade:purchased', (m) => { if (m.ok === true && m.item === 'starlight_trail') { owned.add('starlight_trail'); updBuy(); toast('Starlight trail unlocked!', 2); } else if (m.ok === true) { const o = LOOKS.find((x) => x.key === m.item); if (o) { owned.add(o.key); look[o.slot] = o.key; updBuy(); toast(o.name + ' unlocked and worn!', 2); saveGame(); } } });
  P.on('whimcade:load', (m) => { if (!saveLoaded) { saveLoaded = true; applySave(m.data); } });
  P.post('whimcade:load'); P.post('whimcade:owned');
}

// ================= assets =================
function tintCopy(im, col) { const c = mkCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); return c; }
function flipCopy(im) { const c = mkCanvas(im.width, im.height), g = c.getContext('2d'); g.translate(im.width, 0); g.scale(-1, 1); g.drawImage(im, 0, 0); return c; }
function onAssets() {
  if (assetsReady || !window.ASSETS) return; assetsReady = true; const A = window.ASSETS;
  for (const k of Object.keys(A)) {
    const im = new Image();
    im.onload = () => { if (k === 'inf_card') { $('infImg').src = A[k]; $('infImg').hidden = false; } if (/_far$|_mid$/.test(k)) FLIP[k] = flipCopy(im); if (/^(hero|sable)_/.test(k)) GHOSTI[k] = tintCopy(im, 'rgba(127,232,255,0.85)'); if (k === 'title') $('quitOv').style.backgroundImage = 'url(' + A.title + ')'; if (/^it_(shard|heart|note|lantern|bell)$/.test(k) && !spriteHasPixels(im)) BAD_IMG.add(im); };
    im.src = A[k]; IMG[k] = im;
  }
  $('loading').style.display = 'none';
  if (lv && lv.i >= 0) { const keep = lv; const L = buildLevel(keep.i); keep.props = L.props; keep.propKeys = L.propKeys; }
}

// ================= modes: Baby, Easy, Normal, Hard, Creative =================
const MODE_LIST = () => ['baby'].concat(FLAGS.difficulty ? ['easy'] : [], ['normal'], FLAGS.difficulty ? ['hard'] : []); // Adventure modes; Creative is the Level maker's
const MODE_NAME = { baby: 'Baby', easy: 'Easy', normal: 'Normal', hard: 'Hard', creative: 'Creative' };
function setDiff(k) {
  if (!DIFF[k]) return;
  if (diffPick) diffPick.pick(k); else { diffKey = k; P.level = k; }
  if (!creative()) { flyOn = false; jumpMul = 1; }
  if (lv && noTraps()) for (let q = 0; q < lv.grid.length; q++) if (lv.grid[q] === 4) lv.grid[q] = 0;
  if (lv && k === 'baby' && state !== 'edit') for (let q = 0; q < lv.grid.length; q++) if (lv.grid[q] === 5) lv.grid[q] = 3;
  renderModeRow(); crLabels();
}
function renderModeRow() {
  const row = $('modeRow'); if (!row) return; row.innerHTML = '';
  for (const k of MODE_LIST()) { const b = document.createElement('button'); b.textContent = MODE_NAME[k]; b.setAttribute('aria-pressed', diffKey === k); onTap(b, () => { sfx('select'); setDiff(k); }); row.appendChild(b); }
  $('modeHelp').textContent = DIFF_HELP[diffKey] || '';
}
// level picker shared by the play menu, creative teleport and the level maker
function levelGrid(el, onPick, lock) {
  el.innerHTML = '';
  for (let wv = 0; wv < 3; wv++) {
    const lb = document.createElement('div'), row = document.createElement('div'); lb.className = 'lbl'; lb.textContent = 'World ' + (wv + 1) + ' · ' + WORLDS[wv].name; row.className = 'row lvg';
    for (let p = 0; p < 5; p++) {
      const i = wv * 5 + p, b = document.createElement('button'), lk = lock && i > unlocked, nm = popc(noteMasks[i]);
      b.className = 'btn sm cw' + wv; b.disabled = lk; b.title = lvName(i); b.setAttribute('aria-label', lvCode(i) + ' ' + lvName(i));
      b.innerHTML = '<span>' + (lk ? '🔒' : lvCode(i)) + '</span><small>' + (cleared[i] ? '✓' : '') + (nm ? ' ♪' + nm : '') + '</small>';
      onTap(b, () => { startAudio(); onPick(i); }); row.appendChild(b);
    }
    el.append(lb, row);
  }
  if (FLAGS.cloudloft) { const b = document.createElement('button'); b.className = 'btn sm cw3'; const bl = lock && !cleared[LV_MAIN - 1]; b.disabled = bl; setBtn(b, bl ? 'lock' : 'star', 'Bonus: ' + lvName(LV_MAIN) + (bl ? ' (ring all 15 bells first)' : cleared[LV_MAIN] ? '  ✓' : '')); onTap(b, () => { startAudio(); onPick(LV_MAIN); }); el.appendChild(b); }
}

// ================= creative tools: jump height, flying, teleport, edit =================
let flyOn = false, jumpMul = 1, crShown = false, punT = 0;
const JUMP_STEPS = [0.5, 0.75, 1, 1.5, 2, 3, 4];
function crLabels() {
  $('crJv').textContent = '×' + jumpMul; setBtn($('crFly'), 'fly', 'Fly: ' + (flyOn ? 'on' : 'off')); $('crFly').setAttribute('aria-pressed', flyOn);
  $('bD').hidden = !(creative() && flyOn);
}
function jumpStep(d) { const k = JUMP_STEPS.indexOf(jumpMul); jumpMul = JUMP_STEPS[clamp((k < 0 ? 2 : k) + d, 0, JUMP_STEPS.length - 1)]; crLabels(); toast('Jump height ×' + jumpMul, 1.2); }
function toggleFly() { flyOn = !flyOn; pl.vy = 0; pl.vx = 0; crLabels(); sfx('whoosh'); toast(flyOn ? 'Flying! Arrows or WASD to move, Space rises, S sinks. F to land.' : 'Back on your feet.', 2); }
function crHint() { if (creative() && runMode !== 'trial') toast('Creative: F to fly, [ and ] for jump height, T (or Creative tools) to teleport and edit.', 3.2); }
function openCr() {
  if (state !== 'play' || !creative()) return;
  keys.left = keys.right = keys.jump = keys.down = false; tbtn.L = tbtn.R = tbtn.J = tbtn.D = false; zones.clear(); recompute();
  sfx('select'); state = 'ctools'; crLabels();
  levelGrid($('crTp'), (i) => { openEditor(toDoc(buildLevel(i), 'My ' + lvName(i), i), 'maker'); playCustom(); }, false);
  setBtn($('crEdit'), 'build', runMode === 'custom' && ED ? 'Back to the editor' : 'Edit this level');
  showOv('crOv');
}
function closeCr() { if (state !== 'ctools') return; state = 'play'; showOv(null); last = performance.now(); }
function flyStep(dt) {
  const p = pl, sp = 420, tx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0), ty = (inp.down ? 1 : 0) - (inp.jump ? 1 : 0), k = Math.min(1, dt * 10);
  p.vx += (tx * sp - p.vx) * k; p.vy += (ty * sp - p.vy) * k; if (tx) p.face = tx;
  p.prevY = p.y; p.x = clamp(p.x + p.vx * dt, p.hw, lv.w * T - p.hw); p.y = clamp(p.y + p.vy * dt, p.h + 4, LH + 40);
  p.onGround = false; p.jumping = false; p.inv = Math.max(0, p.inv - dt); p.sq *= Math.pow(0.0005, dt);
  if (Math.random() < dt * 30) spawn(p.x - p.face * 10 + (Math.random() - 0.5) * 10, p.y - 18, -p.vx * 0.2, 30, 0.5, 2, Math.random() < 0.5 ? '#7ff6e8' : '#ffffff', 0);
}
// trying to win in Creative: the Hush catches the cheat
function punish() {
  state = 'punish'; punT = 2.6; flyOn = false; crLabels(); sfx('gameover'); buzz(220); addShake(14); section('boss');
  const g = lv.goal; g.cracked = true;
  lv.stalker = { x: g.x + 90, y: g.y - 170, wake: 0, stun: 0, t: 0, face: -1 };
  toast('The Hush saw that! No bell rings for a cheat.', 2.6);
  burst(g.x, g.y - 80, 30, ['#3a2856', '#9a7ce0', '#1b1030'], 300, 1, 200, 5);
}
function punished() {
  score = 0; jumpMul = 1; flyOn = false; crLabels(); state = 'punished'; section('menu');
  $('punText').textContent = 'You tried to ring the last bell in Creative mode. Cheaters get no ending: the castle bell cracks, your score drops to 0, your wings and jump boots are taken away, and the lantern blows you all the way back to World 1-1.';
  showOv('punOv');
}

// ================= level maker (Creative): edit any level or a blank one, then play it =================
let ED = null, edP = null, edArm = 0, customs = [];
const TOOLS = [ // [id, label, tile code or thing code, palette page]; chime shards are never placeable
  ['ground', 'Ground', 1, 0], ['block', 'Block', 2, 0], ['ledge', 'Ledge', 3, 0], ['ice', 'Ice', 6, 0], ['crumble', 'Crumble', 5, 0], ['spikes', 'Spikes', 4, 0], ['erase', 'Erase', null, 0],
  ['flowers', 'Flowers', 10, 1], ['grass', 'Tall grass', 11, 1], ['bush', 'Bush', 12, 1], ['fence', 'Fence', 13, 1], ['bricks', 'Brick wall', 14, 1], ['vines', 'Vines', 15, 1], ['crystal', 'Crystals', 16, 1], ['torch', 'Torch', 17, 1],
  ['note', 'Bell note', 'n', 2], ['heart', 'Heart', 'h', 2], ['spring', 'Spring', 's', 2], ['lantern', 'Lantern', 'l', 2], ['vent', 'Fire vent', 'v', 2], ['icicle', 'Icicle', 'ic', 2],
  ['walker', 'Walker', 'b', 3], ['flyer', 'Flyer', 'f', 3], ['start', 'Start', null, 3], ['goal', 'Bell', null, 3], ['wider', '+ Wider', null, 3]
];
const ENT_T = new Set(['o', 'n', 'h', 'b', 'f', 's', 'l', 'v', 'ic']);
function gridOf(d) { if (d.grid) return Uint8Array.from(d.grid); const g = new Uint8Array(d.w * ROWS); for (let k = 0; k < g.length; k++) g[k] = d.g.charCodeAt(k) - 48; return g; }
function toDoc(L, name, base) {
  const fy = (py) => ROWS - Math.round(py / T), my = (py) => ROWS - 1 - Math.floor(py / T), c = (px) => Math.floor(px / T), e = [];
  for (const s of L.shards) e.push(['o', c(s.x), my(s.y)]);
  for (const n of L.notes) e.push(['n', c(n.x), my(n.y)]);
  for (const q of L.hearts) e.push(['h', c(q.x), my(q.y)]);
  for (const q of L.lanterns) e.push(['l', c(q.x), fy(q.y)]);
  for (const q of L.springs) e.push(['s', c(q.x), fy(q.y)]);
  for (const q of L.vents) e.push(['v', c(q.x), fy(q.y)]);
  for (const q of L.icicles) e.push(['ic', c(q.x), ROWS - 1 - Math.round(q.y / T)]);
  for (const q of L.enemies) e.push(q.kind === 'walk' ? ['b', c(q.x0), fy(q.y0)] : ['f', c(q.x0), my(q.y0 - q.h / 2)]);
  const g = L.goal || { x: (L.w - 4) * T, y: foot0(L) };
  return { v: 1, name: String(name || 'My level').slice(0, 24), world: L.world, base: base == null ? L.i : base, w: L.w, g: Array.from(L.grid).join(''), e,
    s: [c(L.start.x), fy(L.start.y)], goal: [c(g.x), fy(g.y), g.hidden ? 1 : 0],
    u: L.ups.map((u) => [Math.round(u.x0 / T), Math.round((u.x1 - u.x0) / T), fy(u.top)]),
    boss: L.boss ? [c(L.boss.x), fy(L.boss.gy)] : null, arena: L.arena ? [Math.round(L.arena.x0 / T), Math.round(L.arena.x1 / T), Math.round(L.arena.trig / T)] : null };
}
const foot0 = (L) => (ROWS - 3) * T;
function docParts(d) {
  const w = d.w, grid = d.grid || gridOf(d), gh = new Int16Array(w), later = [];
  for (let x = 0; x < w; x++) { let y = 0; while (y < ROWS && (grid[(ROWS - 1 - y) * w + x] === 1 || grid[(ROWS - 1 - y) * w + x] === 6)) y++; gh[x] = y; }
  for (const [t, c, y] of d.e) later.push([t, [c, y]]);
  for (const u of d.u || []) later.push(['u', u]);
  later.push(['start', d.s], ['goal', [d.goal[0], d.goal[1], !!d.goal[2] && !!d.boss]]);
  if (d.arena && d.boss) later.push(['arena', d.arena], ['boss', d.boss]);
  return { w, grid, gh, later };
}
function validDoc(d) {
  const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  if (!d || typeof d !== 'object' || !int(d.w, 20, 400) || !int(d.world, 0, 3) || !int(d.base, 0, NLV - 1) || typeof d.g !== 'string' || d.g.length !== d.w * ROWS || !/^[0-6\x3a-\x41]*$/.test(d.g)) return null;
  const pt = (p, n) => Array.isArray(p) && p.length >= n && int(p[0], 0, d.w - 1) && int(p[1], 0, ROWS);
  if (!pt(d.s, 2) || !pt(d.goal, 2) || !Array.isArray(d.e) || d.e.length > 800) return null;
  const e = d.e.filter((q) => Array.isArray(q) && ENT_T.has(q[0]) && int(q[1], 0, d.w - 1) && int(q[2], 0, ROWS - 1)).map((q) => [q[0], q[1], q[2]]);
  const u = (Array.isArray(d.u) ? d.u : []).filter((m) => Array.isArray(m) && int(m[0], 0, d.w) && int(m[1], 1, 60) && int(m[2], 0, ROWS)).slice(0, 20).map((m) => m.slice(0, 3));
  const boss = Array.isArray(d.boss) && pt(d.boss, 2) ? [d.boss[0], d.boss[1]] : null, arena = Array.isArray(d.arena) && d.arena.length === 3 && d.arena.every((v) => int(v, 0, d.w)) ? d.arena.slice() : null;
  return { v: 1, name: String(d.name || 'My level').slice(0, 24), world: d.world, base: d.base, w: d.w, g: d.g, e, s: [d.s[0], d.s[1]], goal: [d.goal[0], d.goal[1], d.goal[2] ? 1 : 0], u, boss: boss && arena ? boss : null, arena: boss && arena ? arena : null, js: typeof d.js === 'string' ? d.js.slice(0, 8000) : undefined, sp: validSp(d.sp), cs: validCs(d.cs, d.w, Math.min(8, Array.isArray(d.sp) ? d.sp.length : 0)), mu: validMu(d.mu) };
}
function blankDoc(wi) {
  const w = 64, g = new Uint8Array(w * ROWS); for (let x = 0; x < w; x++) for (let y = 0; y < 3; y++) g[(ROWS - 1 - y) * w + x] = 1;
  return { v: 1, name: 'My ' + ['meadow', 'dunes', 'peaks'][wi] + ' level', world: wi, base: wi * 5, w, g: Array.from(g).join(''), e: [['n', 11, 5]], s: [2, 3], goal: [58, 3, 0], u: [], boss: null, arena: null };
}
function docOut() { const d = ED.doc; return { v: 1, name: d.name, world: d.world, base: d.base, w: d.w, g: Array.from(ED.grid).join(''), e: d.e.map((q) => q.slice()), s: d.s.slice(), goal: d.goal.slice(), u: d.u.map((m) => m.slice()), boss: d.boss, arena: d.arena, js: d.js, sp: (d.sp || []).map((q) => ({ n: q.n, t: q.t, a: q.a, s: q.s, f: q.f.slice() })), cs: (d.cs || []).map((q) => q.slice()), mu: d.mu }; }
function edRebuild() { const d = ED.doc; d.grid = ED.grid; lv = buildLevel(-1, d); lv.base = d.base; }
const edClampX = (x) => clamp(x, -T * 2, Math.max(0, ED.doc.w * T - VW + T * 2));
const edClampY = (y) => clamp(y, Math.min(-100, LH - VH - 100), Math.max(-100, LH - VH) + 140);
function openEditor(doc, from, idx) {
  if (diffKey !== 'creative') setDiff('creative');
  const d = JSON.parse(JSON.stringify(Object.assign({}, doc, { grid: null })));
  delete d.mp; d.u = d.u || []; d.sp = validSp(d.sp); d.cs = validCs(d.cs, d.w, d.sp.length);
  ED = { doc: d, grid: gridOf(d), tool: ED && ED.tool !== 'shard' ? ED.tool : 'ground', from: from || 'maker', idx: idx == null ? -1 : idx, dirty: false, mode: ED ? ED.mode : 'auto', brush: ED ? ED.brush : 1, row: ED ? ED.row : 3, undo: [], page: 0 }; trailReset();
  resumeEditor(); camX = 0; camY = edClampY(LH + 90 - VH);
  toast(tr('Mode: Auto places a whole row of blocks with every tap and paints as you drag. Scroll with two fingers, a right-drag or the mouse wheel; zoom with + and −, a pinch or Ctrl + wheel. Press Play to test your level.'), 4.2);
}
function resumeEditor() {
  if (tut && !tut.state.done) tut.skip();
  ED.mode = ED.mode || 'auto'; ED.brush = ED.brush || 1; ED.row = ED.row || 3; ED.doc.sp = ED.doc.sp || []; ED.doc.cs = ED.doc.cs || []; ED.undo = ED.undo || []; ED.sel = null; ED.last = null; edP = null; edPinch = null; edPtr.clear(); { const t = edTools().find((q) => q[0] === ED.tool); if (!t) ED.tool = 'ground'; ED.page = (t || TOOLS[0])[3]; }
  li = ED.doc.base; world = ED.doc.world; runMode = 'custom'; CODE = null; edRebuild(); buildAtlas(); cacheKey = ''; pl.visible = false; edArm = 0;
  state = 'edit'; showOv(null); $('dlg').classList.remove('show'); dq = null; document.body.classList.add('edit'); buildPalette(); section(WORLDS[world].music);
  $('edName').textContent = ED.doc.name + (ED.idx >= 0 ? '' : ' ' + tr('(not saved)')); if (edZoom !== 1 || zoomApplied) edView(); edLabels();
}
function leaveEditor() { document.body.classList.remove('edit'); if (zoomApplied) edView(); }
function edCell(clientX, clientY) { const r = cv.getBoundingClientRect(); return [Math.floor((camX + (clientX - r.left) * VW / Math.max(1, r.width)) / T), Math.floor((camY + (clientY - r.top) * VH / Math.max(1, r.height)) / T)]; }
function edWider() {
  const d = ED.doc; if (d.w >= 400) { toast('That is as wide as a level can be.', 1.6); return; }
  const nw = d.w + 16, ng = new Uint8Array(nw * ROWS);
  for (let r = 0; r < ROWS; r++) for (let x = 0; x < nw; x++) ng[r * nw + x] = x < d.w ? ED.grid[r * d.w + x] : r >= ROWS - 3 ? 1 : 0;
  d.w = nw; ED.grid = ng;
  if (d.goal) { const gc = Math.min(nw - 1, d.goal[0] + 16); let gy = 0; while (gy < ROWS && (ng[(ROWS - 1 - gy) * nw + gc] === 1 || ng[(ROWS - 1 - gy) * nw + gc] === 6)) gy++; d.goal = [gc, gy, d.goal[2]]; } // the bell keeps its place at the end
  ED.dirty = true; edRebuild(); sfx('select');
  if (lv.goal) { camX = edClampX(lv.goal.x - VW * 0.65); burst(lv.goal.x, lv.goal.y - 60, 26, ['#ffd65a', '#ffffff', '#ffb347'], 240, 0.9, 120, 3); }
  toast(tr('Level is now ' + nw + ' tiles wide.') + ' ' + tr('The bell moved along to the new end.'), 2.2);
}
function buildPalette() {
  const pal = $('edPal');
  if (!pal.childElementCount) {
    const mk = (id, cls, html, fn) => { const b = document.createElement('button'); b.id = id; b.className = 'tool ' + cls; b.innerHTML = html; onTap(b, fn); return b; }, box = document.createElement('div'); box.id = 'edTools';
    pal.append(mk('edPrev', 'nav', '<b>\u25c0</b>Back', () => edStep(-1)), mk('edPg', 'pg', '', () => edPage(1)), box, mk('edNext', 'nav', '<b>\u25b6</b>Forward', () => edStep(1)));
  }
  renderTools();
}
function markPalette() {
  const box = $('edTools'); if (!box) return;
  for (const b of box.children) {
    const id = b.dataset.tool; b.setAttribute('aria-pressed', ED && ED.tool === id);
    const g = b.firstChild.getContext('2d'); g.clearRect(0, 0, 26, 26); g.imageSmoothingEnabled = false; paintToolIcon(g, id);
  }
}
function paintToolIcon(g, id) {
  if (paintSpTool(g, id)) return;
  const dk = DECOR.find((q) => q[1] === id); if (dk) { if (!decorC || decorW !== world) buildDecor(); g.drawImage(decorC, (dk[0] - 10) * T, 0, T, T, 1, 1, 24, 24); return; }
  const tile = { ground: [1, 1], block: [2, 15], ledge: [3, 10], ice: [6, 1], crumble: [5, 15], spikes: [4, 15] }[id];
  if (tile && atlas) { g.drawImage(atlas, tile[1] * 2 * T, (tile[0] - 1) * T, T, T, 1, 1, 24, 24); return; }
  const W = WORLDS[world], key = { shard: 'it_shard', note: 'it_note', heart: 'it_heart', lantern: 'it_lantern', goal: 'it_bell', walker: W.walk, flyer: W.fly, start: heroFrames()[0] }[id];
  const im = usable(IMG[key]) ? IMG[key] : id === 'shard' ? coinSprite() : id === 'heart' ? heartSprite() : null;
  if (im && usable(im, 1)) { const iw = imW(im), ih = imH(im), s = Math.min(24 / iw, 24 / ih); g.drawImage(im, 13 - iw * s / 2, 25 - ih * s, iw * s, ih * s); return; }
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  if (id === 'erase') { g.strokeStyle = '#d8344a'; g.lineWidth = 4; g.beginPath(); g.moveTo(5, 5); g.lineTo(21, 21); g.moveTo(21, 5); g.lineTo(5, 21); g.stroke(); }
  else if (id === 'spring') { R(10, 14, 6, 10, '#f2e6c8'); R(3, 7, 20, 8, '#e8394a'); R(6, 5, 12, 3, '#ff8a8a'); R(7, 9, 3, 3, '#fff'); R(16, 8, 3, 3, '#fff'); }
  else if (id === 'vent') { R(3, 18, 20, 6, '#3b2a2a'); R(8, 4, 10, 14, '#ff5a1f'); R(11, 8, 4, 10, '#ffd25a'); }
  else if (id === 'icicle') { g.fillStyle = '#5aa6dc'; g.beginPath(); g.moveTo(5, 2); g.lineTo(21, 2); g.lineTo(13, 25); g.fill(); R(9, 4, 3, 9, '#fff'); }
  else if (id === 'wider') { R(2, 11, 22, 4, '#2b1d3c'); g.fillStyle = '#2b1d3c'; g.beginPath(); g.moveTo(24, 13); g.lineTo(17, 6); g.lineTo(17, 20); g.fill(); g.beginPath(); g.moveTo(2, 13); g.lineTo(9, 6); g.lineTo(9, 20); g.fill(); }
  else R(6, 6, 14, 14, '#8a3b12');
}
function drawEditor() {
  const cx = Math.round(camX), cy = Math.round(camY), w = lv.w, c0 = Math.max(0, Math.floor(cx / T)), c1 = Math.min(w - 1, Math.floor((cx + VW) / T));
  bx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let c = c0; c <= c1 + 1; c++) bx.fillRect(c * T - cx, -cy, 1, LH);
  for (let r = 0; r <= ROWS; r++) bx.fillRect(c0 * T - cx, r * T - cy, (c1 - c0 + 1) * T, 1);
  bx.fillStyle = 'rgba(255,90,110,0.55)'; bx.fillRect(w * T - cx - 2, -cy, 3, LH); bx.fillRect(-cx - 1, -cy, 3, LH);
  const s = lv.start, im = IMG[heroFrames()[0]];
  bx.globalAlpha = 0.75; if (ok(im)) drawImg(im, s.x - cx, s.y - cy + 2, false); bx.globalAlpha = 1;
  txt('START', Math.round(s.x - cx), Math.round(s.y - cy - 64), 13, 'center', '#8ee55a');
}

// ================= saved custom levels =================
function renderMaker() {
  const mine = $('mkMine'); mine.innerHTML = '';
  if (!customs.length) { const p = document.createElement('p'); p.className = 'help'; p.style.margin = '0'; p.textContent = MK === 'play' ? 'No saved levels yet: make one first, then press Save in the editor.' : 'No saved levels yet. Edit one below and press Save.'; mine.appendChild(p); }
  customs.forEach((d, k) => {
    const box = document.createElement('div'), nm = document.createElement('div'), row = document.createElement('div');
    box.className = 'prof'; nm.className = 'pn'; nm.textContent = d.name + ' · ' + WORLDS[d.world].name; row.className = 'row';
    const mk = (cls, ic, label, fn) => { const b = document.createElement('button'); b.className = 'btn sm ' + cls; setBtn(b, ic, label); onTap(b, fn); row.appendChild(b); };
    if (MK !== 'edit') mk('c-green', 'play', 'Play', () => { setDiff('creative'); ED = { doc: Object.assign({}, d, { grid: null }), grid: gridOf(d), tool: 'ground', from: 'maker', idx: k, dirty: false, mode: 'auto', brush: 1, row: 3, undo: [], page: 0 }; ED.doc.e = d.e.map((q) => q.slice()); ED.doc.u = (d.u || []).map((m) => m.slice()); ED.doc.sp = validSp(d.sp); ED.doc.cs = validCs(d.cs, d.w, ED.doc.sp.length); playCustom(); });
    if (MK !== 'play') mk('c-orange', 'build', 'Edit', () => openEditor(d, 'maker', k));
    if (MK !== 'play') mk('c-red', 'trash', armed === 'cdel' + k ? 'Tap to delete' : 'Delete', () => { if (armed !== 'cdel' + k) { armed = 'cdel' + k; renderMaker(); return; } armed = ''; customs.splice(k, 1); saveGame(); renderMaker(); });
    box.append(nm, row); mine.appendChild(box);
  });
  const bl = $('mkBlank'); bl.innerHTML = '';
  for (let wv = 0; wv < 3; wv++) { const b = document.createElement('button'); b.className = 'btn sm cw' + wv; setBtn(b, 'build', 'Blank ' + ['meadow', 'dunes', 'peaks'][wv]); onTap(b, () => openEditor(blankDoc(wv), 'maker')); bl.appendChild(b); }
  levelGrid($('mkList'), (i) => { setDiff('creative'); openEditor(toDoc(buildLevel(i), 'My ' + lvName(i), i), 'maker'); }, false);
  $('mkMineBox').hidden = MK === 'make'; $('mkBlankBox').hidden = MK !== 'make'; $('mkListBox').hidden = MK !== 'edit'; $('mkTitle').textContent = tr(MK_TEXT[MK][0]); $('mkHelp').textContent = tr(MK_TEXT[MK][1]);
}
function saveCustom() {
  const d = docOut();
  if (ED.idx >= 0 && ED.idx < customs.length) customs[ED.idx] = d;
  else { if (customs.length >= 6) { toast('All 6 level slots are full. Delete one in the Level maker first.', 2.6); return; } customs.push(d); ED.idx = customs.length - 1; }
  ED.dirty = false; saveGame(); sfx('pickup'); toast('Level saved: ' + d.name, 1.8); $('edName').textContent = d.name;
}
function playCustom() {
  const d = docOut(); leaveEditor();
  const L = buildLevel(-1, Object.assign({}, d, { grid: Uint8Array.from(ED.grid) })); L.base = d.base;
  score = 0; startLevel(d.base, 'custom', true, L); lvToast = 2.4; codeStart(d.js); lsStart(d.mu);
}
function customDone() {
  startCoinRain();
  state = 'cdone';
  try { window.dispatchEvent(new CustomEvent('wren:customclear', { detail: { level: li, mode: 'custom', time: levelTime, score, shards: lv.shards.filter((s) => s.got).length, shardsTotal: lv.shards.length, notes: lv.notes.filter((n) => n.got).length, notesTotal: lv.notes.length, deaths: deathCount, stomps: enemiesStomped } })); } catch (e) { /* no listeners */ }
  $('cdStats').innerHTML = 'Chime shards: <b>' + lv.shards.filter((q) => q.got).length + '/' + lv.shards.length + '</b><br>Time: <b>' + fmtT(levelTime) + '</b>'; showOv('cdOv'); section('menu');
}
function exitEditor() {
  if (ED.dirty && edArm < 1) { edArm = 1; toast('Unsaved changes! Tap Exit again to leave without saving.', 2.4); return; }
  leaveEditor();
  if (ED.from === 'play' && ED.doc.base < NLV) { startLevel(ED.doc.base, 'story', true); return; }
  showTitle('makerOv');
}

// ================= source code viewer (the finale publishes the game's own source) =================
function showSource(back) {
  const tx = $('srcTx'); if (!tx.value) tx.value = window.__WSRC || ('<!doctype html>\n' + document.documentElement.outerHTML);
  srcSprites(); srcBack = back || state; state = 'src'; showOv('srcOv'); $('srcLen').textContent = trf('{0} KB of HTML, CSS and JavaScript', Math.round(tx.value.length / 1024));
}
let srcBack = 'fin';
function srcSprites() { // every sprite: the painted ones from window.ASSETS and the ones drawn in code
  const box = $('srcSpr'); if (box.childElementCount) return;
  const add = (name, url, wide) => { const f = document.createElement('figure'), im = document.createElement('img'), c = document.createElement('figcaption'); if (wide) f.className = 'wide'; im.src = url; im.alt = name; c.textContent = name; f.append(im, c); box.appendChild(f); };
  const A = window.ASSETS || {}; for (const k of Object.keys(A)) add(k, A[k]);
  villagers().forEach((v, k) => add('villager_' + (k + 1) + ' (code)', v.f[0].toDataURL()));
  if (atlas) add('tiles_' + WORLDS[world].key + ' (code)', atlas.toDataURL(), true);
}
function closeSource() { if (srcBack === 'fin') { state = 'fin'; showOv('finOv'); } else showTitle(); }

// ================= online rooms: the host runs the level, friends play it alongside =================
const RP = new Map(); let NET = null, netSeq = 0, netSeen = 0, netWin = 0; const netGot = [], netKill = [];
const netOn = () => !!(NET && NET.online), netClient = () => netOn() && !NET.isHost;
function netLevel() { return lv && runMode === 'story' && !TMENU.has(state) && state !== 'edit' && li >= 0 ? li : -1; }
function myPose() { return [Math.round(pl.x), Math.round(pl.y), pl.face, frameIndex(), skin === 'sable' && canUseSable() ? 1 : 0, pl.visible && (state === 'play' || state === 'ring') ? 1 : 0, netLevel()]; }
function setupNet() {
  if (!window.WhimcadeNet) return;
  NET = WhimcadeNet.start({
    minPeers: 2, maxPeers: 4, hz: 12, roomScreen: { corner: 'tl' },
    snapshot: () => {
      const L = netLevel(), s = { lv: L, d: diffKey, c: netSeq, p: {} }; s.p[NET.self] = myPose();
      for (const [id, r] of RP) if (r.pose) s.p[id] = r.pose;
      if (L >= 0) { let sh = ''; for (const q of lv.shards) sh += q.got ? '1' : '0'; s.sh = sh; s.en = lv.enemies.map((e) => (e.alive ? [Math.round(e.x), Math.round(e.y)] : 0)); }
      return s;
    },
    applyInput: (peer, m) => {
      if (!m || typeof m !== 'object') return;
      const r = RP.get(peer) || {}; if (Array.isArray(m.p) && m.p.length === 7) r.pose = m.p.map((v) => +v || 0); RP.set(peer, r);
      const L = netLevel(); if (L < 0 || m.lv !== L) return;
      if (Array.isArray(m.g)) for (const k of m.g.slice(0, 64)) { const q = lv.shards[k]; if (q) q.got = true; }
      if (Array.isArray(m.k)) for (const k of m.k.slice(0, 32)) { const e = lv.enemies[k]; if (e && e.alive) { e.alive = false; e.dead = 0.45; } }
      if (m.w && state === 'play') levelClear();
    },
    input: () => { const m = { lv: netLevel(), p: myPose(), g: netGot.splice(0), k: netKill.splice(0) }; if (netWin) { m.w = 1; netWin = 0; } return m; },
    onSnapshot: (s) => netFollow(s),
    onRoster: (peers, self, host, info) => {
      for (const id of Array.from(RP.keys())) if (!peers.includes(id)) RP.delete(id);
      if (!info) return;
      if (info.event === 'join' && info.peer !== self) toast((info.name || 'A friend') + ' joined the room!', 2.2);
      if (info.event === 'joined') toast(NET.isHost ? 'Room open! Pick a level and your friends play it with you.' : 'Joined! You will follow the host into their level.', 3);
    },
    onStart: () => { if (NET.isHost && (TMENU.has(state) || state === 'boot')) { startAudio(); startRun(Math.min(unlocked, LV_MAIN - 1)); } },
    onClosed: (reason) => { RP.clear(); netGot.length = 0; netKill.length = 0; if (reason !== 'moved') toast('The room closed. You are playing solo again.', 2.5); }
  });
}
function netFollow(s) {
  if (!s || typeof s !== 'object') return;
  if (s.p && typeof s.p === 'object') for (const id of Object.keys(s.p)) if (id !== NET.self && Array.isArray(s.p[id])) { const r = RP.get(id) || {}; r.pose = s.p[id]; RP.set(id, r); }
  const L = s.lv | 0; if (L < 0 || L >= NLV || state === 'edit' || runMode === 'custom' || state === 'src') return;
  if (li !== L || runMode !== 'story' || TMENU.has(state) || state === 'clear' || state === 'over' || state === 'boot' || state === 'punished') {
    if (state === 'ring' || state === 'story' || state === 'fin' || state === 'intro' || state === 'punish' || P.paused) return;
    if (DIFF[s.d] && s.d !== diffKey) setDiff(s.d);
    netSeen = s.c | 0; if (runMode !== 'story' || TMENU.has(state) || state === 'over') { score = 0; lives = Math.round(TUNE.lives); }
    startLevel(L, 'story', true); toast('Following the host to ' + lvCode(L) + ' ' + lvName(L), 2.4); return;
  }
  if (typeof s.sh === 'string') for (let k = 0; k < lv.shards.length && k < s.sh.length; k++) if (s.sh[k] === '1') lv.shards[k].got = true;
  if (Array.isArray(s.en) && hz()) s.en.forEach((v, k) => { const e = lv.enemies[k]; if (!e) return; if (!v) { if (e.alive) { e.alive = false; e.dead = 0.45; } } else if (e.alive && Array.isArray(v)) { e.x += (v[0] - e.x) * 0.5; e.y += (v[1] - e.y) * 0.5; } });
  if ((s.c | 0) > netSeen) { netSeen = s.c | 0; if (state === 'play') levelClear(); }
}
function drawFriends(cx, cy) {
  if (!RP.size || !lv) return; const L = netLevel(); if (L < 0) return;
  for (const [id, r] of RP) {
    const q = r.pose; if (!q || q[6] !== L || !q[5]) { r.x = null; continue; }
    if (r.x == null || Math.abs(r.x - q[0]) > 300 || Math.abs(r.y - q[1]) > 300) { r.x = q[0]; r.y = q[1]; } else { r.x += (q[0] - r.x) * 0.3; r.y += (q[1] - r.y) * 0.3; }
    const x = r.x - cx, y = r.y - cy; if (x < -60 || x > VW + 60) continue;
    const im = IMG[(q[4] ? 'sable_' : 'hero_') + ['idle', 'run1', 'run2', 'jump'][q[3] & 3]];
    bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = 0.35; bx.drawImage(glowB, Math.round(x - 45), Math.round(y - 70), 90, 90); bx.globalCompositeOperation = 'source-over';
    bx.globalAlpha = 0.9; if (ok(im)) drawImg(im, x, y + 2, q[2] < 0); else { bx.fillStyle = '#7fe8ff'; bx.fillRect(Math.round(x - 10), Math.round(y - 50), 20, 50); } bx.globalAlpha = 1;
    txt(String((NET && NET.names && NET.names[id]) || 'Friend').slice(0, 12), Math.round(x), Math.round(y - 66), 13, 'center', '#bff6ff');
  }
}

// ================= languages: English, Azərbaycanca, Türkçe, Español (text nodes, canvas text and the story) =================
const LANGS = [['en', 'English'], ['az', 'Azərbaycanca'], ['tr', 'Türkçe'], ['es', 'Español']];
let lang = 'en';
const TRD = {}, TRC = new Map(), TXO = new WeakMap();
{
  let J = null; try { J = JSON.parse($('i18n').textContent); } catch (e) { J = null; }
  if (J && Array.isArray(J.en)) for (const [k] of LANGS) {
    if (k === 'en' || !Array.isArray(J[k])) continue; const map = new Map(), pats = [];
    J.en.forEach((en, n) => { const v = J[k][n]; if (typeof v !== 'string' || !v) return; map.set(en, v); if (/\{\d\}/.test(en)) pats.push([new RegExp('^' + en.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{(\d)\\?\}/g, '(.+?)') + '$'), v, en.length]); });
    pats.sort((a, b) => b[2] - a[2]); TRD[k] = { map, pats };
  }
}
function tr(s) {
  if (lang === 'en' || typeof s !== 'string') return s;
  const D = TRD[lang]; if (!D) return s;
  let v = D.map.get(s); if (v !== undefined) return v;
  v = TRC.get(s); if (v !== undefined) return v;
  v = s;
  for (const [re, out] of D.pats) { const m = re.exec(s); if (m) { v = out.replace(/\{(\d)\}/g, (_, n) => tr(m[+n + 1] || '')); break; } }
  if (v === s && s.indexOf(' · ') > 0) v = s.split(' · ').map(tr).join(' · ');
  if (TRC.size > 900) TRC.clear(); TRC.set(s, v); return v;
}
const trf = (k, ...a) => tr(k).replace(/\{(\d)\}/g, (_, n) => (a[+n] == null ? '' : a[+n]));
function trNode(n) {
  const v = n.nodeValue, rec = TXO.get(n);
  if (rec && rec.out === v && rec.lang === lang) return;
  if (!rec && lang === 'en') return;
  const en = rec && rec.out === v ? rec.en : v, core = en.trim();
  if (!core || !/[A-Za-z]/.test(core)) { TXO.delete(n); return; }
  const t = tr(core), out = t === core ? en : en.replace(core, t);
  TXO.set(n, { en, out, lang }); if (out !== v) n.nodeValue = out;
}
function trWalk(root) {
  if (!root) return; if (root.nodeType === 3) { trNode(root); return; }
  if (root.nodeType !== 1 || root.tagName === 'SCRIPT' || root.tagName === 'TEXTAREA' || root.tagName === 'STYLE') return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentNode && /^(SCRIPT|STYLE|TEXTAREA|CODE)$/.test(n.parentNode.tagName) ? 2 : 1) });
  for (let n = w.nextNode(); n; n = w.nextNode()) trNode(n);
}
new MutationObserver((ms) => { for (const m of ms) { if (m.type === 'characterData') { if (!m.target.parentNode || !/^(SCRIPT|STYLE|TEXTAREA|CODE)$/.test(m.target.parentNode.tagName)) trNode(m.target); } else for (const n of m.addedNodes) trWalk(n); } }).observe($('wrap'), { subtree: true, childList: true, characterData: true });
function setLang(k, quiet) {
  if (!LANGS.some((l) => l[0] === k)) return;
  lang = k; document.documentElement.lang = k; TRC.clear(); trWalk($('wrap')); renderLangRow();
  if (state === 'title' || state === 'playmenu' || state === 'mode' || state === 'maker' || state === 'lvlmenu') showTitle({ playmenu: 'playOv', mode: 'modeOv', maker: 'makerOv', lvlmenu: 'lvlOv' }[state]);
  if (!quiet) { sfx('select'); saveGame(); }
}
function renderLangRow() {
  const row = $('langRow'); if (!row) return; row.innerHTML = '';
  for (const [k, name] of LANGS) { const b = document.createElement('button'); b.textContent = name; b.lang = k; b.setAttribute('aria-pressed', lang === k); onTap(b, () => setLang(k)); row.appendChild(b); }
}

// ================= download: five taps on the title save the whole game as one HTML file =================
function cleanSource() {
  if (window.__WSRC) return window.__WSRC;
  return '<!doctype html>\n' + document.documentElement.outerHTML;
}
let dlInfo = null;
function downloadHtml() {
  let okd = false;
  try {
    const url = URL.createObjectURL(new Blob([cleanSource()], { type: 'text/html' })), a = document.createElement('a');
    a.href = url; a.download = 'wren-and-the-silent-bells.html'; a.rel = 'noopener'; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 120000); okd = true;
  } catch (e) { okd = false; }
  let copied = false; // inside the arcade frame a browser may refuse downloads, so the whole file also goes to the clipboard
  if (P.framed) try { const tx = $('srcTx'); if (!tx.value) tx.value = cleanSource(); tx.focus(); tx.select(); tx.setSelectionRange(0, tx.value.length); copied = document.execCommand('copy'); tx.blur(); tx.scrollTop = 0; tx.setSelectionRange(0, 0); const sc = $('srcOv').querySelector('.scroll'); if (sc) sc.scrollTop = 0; } catch (e) { copied = false; }
  dlInfo = { tried: okd, copied, framed: P.framed };
  const msg = tr(copied ? 'Downloading wren-and-the-silent-bells.html. If no file appears, the whole game is also copied: paste it into a text file named wren.html and host it on a static server.' : okd ? 'Downloading wren-and-the-silent-bells.html — host it on any static server (it still connects to Maincloud).' : 'This page blocked the download. Use Select all (then copy) below instead.');
  toast(msg, 4.2); $('srcStat').textContent = msg; $('srcStat').hidden = false;
  sfx(okd ? 'levelup' : 'hurt'); return okd;
}

// ================= decorative blocks (level maker): drawn in the world's colours, never solid =================
const DECOR = [[10, 'flowers', 'Flowers'], [11, 'grass', 'Tall grass'], [12, 'bush', 'Bush'], [13, 'fence', 'Fence'], [14, 'bricks', 'Brick wall'], [15, 'vines', 'Vines'], [16, 'crystal', 'Crystals'], [17, 'torch', 'Torch']];
let decorC = null, decorW = -1;
function buildDecor() {
  const W = WORLDS[world]; decorC = mkCanvas(8 * T, T); decorW = world; const g = decorC.getContext('2d');
  for (let k = 0; k < 8; k++) paintDecor(g, k * T, k, W);
}
function paintDecor(g, ox, k, W) {
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(ox + x, y, w, h); }, t = W.top, p = W.plat, d = W.dirt, ink = '#2b1d3c';
  if (k === 0) { // flowers
    for (let x = 0; x < 32; x += 4) R(x, 26 + (x % 8 ? 2 : 0), 2, 6, t[1]);
    for (const [x, y, c] of [[6, 14, '#ff6fb5'], [16, 10, '#ffd65a'], [25, 16, '#ffffff']]) { R(x + 1, y + 4, 2, 28 - y, t[2]); R(x + 3, y + 10, 3, 2, t[1]); R(x - 1, y, 6, 2, c); R(x + 1, y - 2, 2, 6, c); R(x + 1, y, 2, 2, '#ffe08a'); }
  } else if (k === 1) { // tall grass
    for (let x = 1; x < 32; x += 3) { const h = 10 + ((x * 7) % 13); R(x, 32 - h, 2, h, x % 2 ? t[1] : t[2]); R(x, 32 - h, 2, 2, t[0]); }
  } else if (k === 2) { // bush with berries
    R(3, 14, 26, 18, t[2]); R(5, 10, 22, 6, t[2]); R(9, 6, 14, 4, t[2]); R(5, 12, 22, 16, t[1]); R(9, 8, 14, 6, t[1]); R(9, 10, 8, 4, t[0]); R(7, 16, 4, 2, t[0]);
    R(12, 20, 3, 3, '#e0564a'); R(20, 15, 3, 3, '#e0564a'); R(17, 24, 3, 3, '#e0564a'); R(12, 20, 1, 1, '#ffd0d6');
  } else if (k === 3) { // wooden fence
    for (const x of [3, 15, 27]) { R(x - 1, 8, 6, 24, ink); R(x, 9, 4, 23, p[1]); R(x, 9, 2, 23, p[0]); R(x, 6, 4, 3, p[0]); }
    R(0, 12, 32, 5, ink); R(0, 13, 32, 3, p[1]); R(0, 13, 32, 1, p[0]); R(0, 22, 32, 5, ink); R(0, 23, 32, 3, p[1]); R(0, 23, 32, 1, p[0]);
  } else if (k === 4) { // background brick wall
    R(0, 0, 32, 32, d[2]);
    for (let r = 0; r < 4; r++) for (let c = -1; c < 3; c++) { const x = c * 16 + (r % 2 ? 8 : 0); R(Math.max(0, x + 1), r * 8 + 1, Math.min(14, 31 - x), 6, d[1]); R(Math.max(0, x + 1), r * 8 + 1, Math.min(14, 31 - x), 2, d[0]); }
  } else if (k === 5) { // hanging vines
    for (const [x, n] of [[4, 26], [13, 18], [22, 29], [28, 14]]) { R(x, 0, 2, n, t[2]); for (let y = 3; y < n; y += 6) { R(x - 3, y, 3, 3, t[1]); R(x + 2, y + 3, 3, 3, t[1]); R(x - 2, y, 1, 1, t[0]); } R(x - 1, n, 4, 3, '#ff6fb5'); }
  } else if (k === 6) { // crystal cluster
    const cr = (x, h, w, c0, c1) => { R(x, 32 - h, w, h, c0); R(x, 32 - h, Math.max(2, w >> 1), h, c1); R(x + 2, 30 - h, w - 4, 2, c1); };
    cr(4, 14, 8, '#7a5ad8', '#c0a8ff'); cr(12, 24, 10, '#2fc7b5', '#9ff7ec'); cr(22, 12, 7, '#d8558a', '#ffb3d6'); R(15, 10, 2, 2, '#ffffff'); R(7, 20, 2, 2, '#ffffff');
  } else { // standing torch
    R(14, 14, 4, 18, ink); R(15, 14, 2, 18, p[1]); R(11, 12, 10, 4, ink); R(12, 12, 8, 3, '#7a5a4a'); R(12, 4, 8, 8, '#ff7a2a'); R(13, 2, 6, 6, '#ffb347'); R(14, 5, 4, 5, '#fff3b0');
  }
}
function drawDecor(k, x, y, c) {
  if (!decorC || decorW !== world) buildDecor();
  bx.drawImage(decorC, (k - 10) * T, 0, T, T, x, y, T, T);
  if (k === 17) { bx.globalAlpha = 0.22 + 0.12 * Math.sin(gameTime * 9 + c); bx.fillStyle = '#ffd65a'; bx.fillRect(x + 6, y - 4, 20, 18); bx.globalAlpha = 1; }
  else if (k === 16) { bx.globalAlpha = 0.5 + 0.5 * Math.sin(gameTime * 3 + c * 1.7); bx.fillStyle = '#ffffff'; bx.fillRect(x + 15, y + 8, 2, 2); bx.globalAlpha = 1; }
}

// ================= level maker: pages with Back / Forward, paint and area tools, undo =================
const PAGES = ['Blocks', 'Decorations', 'Things', 'Creatures & level'];
const MAX_TALL = 15; // blocks stack at most 15 tall (rows 0..14 from the bottom)
const isTile = (tool) => tool && (typeof tool[2] === 'number' || tool[0] === 'erase');
function edTool() { return edTools().find((t) => t[0] === ED.tool); }
function edPick(id) { const t = edTools().find((q) => q[0] === id); if (!t || id === 'wider' || id === 'spnew') return; ED.tool = id; ED.page = t[3]; renderTools(); sfx('select'); }
function edStep(d) {
  const list = edTools().filter((t) => t[0] !== 'wider' && t[0] !== 'spnew'), n = list.length; let k = list.findIndex((t) => t[0] === ED.tool); if (k < 0) k = 0;
  edPick(list[(k + d + n) % n][0]); toast(trf('{0}: {1}', tr(PAGES[ED.page]), tr(edTool()[1])), 1);
}
function edPage(d) { ED.page = (ED.page + d + PAGES.length) % PAGES.length; renderTools(); sfx('select'); }
function renderTools() {
  const box = $('edTools'); if (!box) return; box.innerHTML = '';
  $('edPg').innerHTML = '<b>' + (ED.page + 1) + '/' + PAGES.length + '</b>' + esc(tr(PAGES[ED.page]));
  for (const t of edTools()) {
    if (t[3] !== ED.page) continue; const id = t[0], b = document.createElement('button'), c = mkCanvas(26, 26);
    b.className = 'tool'; b.dataset.tool = id; b.append(c, document.createTextNode(t[1]));
    onTap(b, () => { if (id === 'wider') { edUndoPush(); edWider(); return; } if (id === 'spnew') { openSprites(-1); return; } edPick(id); });
    box.appendChild(b);
  }
  markPalette();
  const on = box.querySelector('[aria-pressed=true]'); if (on && on.scrollIntoView) try { on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* old browsers */ }
}
function edLabels() {
  if (!ED) return;
  $('edMode').textContent = tr({ auto: 'Mode: Auto', tap: 'Mode: Tap', paint: 'Mode: Paint', area: 'Mode: Area' }[ED.mode]);
  $('edBrush').textContent = ED.mode === 'auto' ? tr('Row of ' + (ED.row || 3)) : tr('Brush ' + ED.brush + '×' + ED.brush);
  setBtn($('edMu'), 'music', tr(validMu(ED.doc.mu) ? 'Level song ♪' : 'Music')); edZoomLbl();
  $('edTools0').hidden = !!ED.sel; $('edArea').hidden = !ED.sel;
  if (ED.sel) { const s = selBox(); $('eaInfo').textContent = trf('{0} × {1} area', s.c1 - s.c0 + 1, s.r1 - s.r0 + 1); }
}
function edUndoPush() { const d = ED.doc; ED.undo.push({ g: ED.grid.slice(), w: d.w, e: d.e.map((q) => q.slice()), s: d.s.slice(), goal: d.goal.slice(), cs: (d.cs || []).map((q) => q.slice()) }); if (ED.undo.length > 40) ED.undo.shift(); }
function edUndo() {
  const u = ED.undo.pop(); if (!u) { toast(tr('Nothing to undo.'), 1.2); return; }
  const d = ED.doc; ED.grid = u.g; d.w = u.w; d.e = u.e; d.s = u.s; d.goal = u.goal; if (u.cs) d.cs = u.cs; ED.dirty = true; ED.sel = null; edRebuild(); edLabels(); sfx('select'); toast(tr('Undone.'), 0.9);
}
function edPut(c, row) { // one cell, no rebuild: 0 placed, 1 over the height limit, 2 outside, 3 full, 4 not allowed
  const d = ED.doc, w = d.w, g = ED.grid, tool = edTool();
  if (!tool || c < 0 || c >= w || row < 0 || row >= ROWS) return 2;
  const y = ROWS - 1 - row, notHere = (q) => !(q[1] === c && q[2] === y), id = tool[0], v = tool[2];
  if (typeof v === 'number' && y >= MAX_TALL) return 1;
  if (id !== 'start' && id !== 'goal') d.cs = (d.cs || []).filter(notHere); // one sprite per cell, and blocks or things replace it
  if (v === 'cs') { if (d.cs.length >= 400) return 3; d.cs.push([+id.slice(2), c, y]); g[row * w + c] = 0; d.e = d.e.filter(notHere); return 0; }
  if (typeof v === 'number') {
    if (y >= MAX_TALL) return 1;
    if (id === 'ground' || id === 'ice') { for (let r = row; r < ROWS; r++) if (!g[r * w + c] || g[r * w + c] === 6 || g[r * w + c] >= 10) g[r * w + c] = 1; g[row * w + c] = v; } else g[row * w + c] = v;
    if (v < 10) d.e = d.e.filter(notHere);
  } else if (id === 'erase') { g[row * w + c] = 0; d.e = d.e.filter(notHere); }
  else if (id === 'start') { d.s = [c, y]; g[row * w + c] = 0; }
  else if (id === 'goal') { d.goal = [c, y, d.goal ? d.goal[2] : 0]; g[row * w + c] = 0; }
  else if (typeof v === 'string') { if (v === 'o') return 4; d.e = d.e.filter(notHere); if (d.e.length >= 800) return 3; d.e.push([v, c, y]); g[row * w + c] = 0; }
  else return 2;
  return 0;
}
function edBrushAt(c, row, st) {
  if (ED.mode === 'auto' && isTile(edTool())) { const n = ED.row || 3, o = (n - 1) >> 1; for (let dx = 0; dx < n; dx++) { const r = edPut(c - o + dx, row); st[r] = (st[r] || 0) + 1; } return; } // Auto: a whole row at once
  const tool = edTool(), n = isTile(tool) ? ED.brush : 1, o = (n - 1) >> 1;
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) { const r = edPut(c - o + dx, row - o + dy); st[r] = (st[r] || 0) + 1; }
}
function edReport(st) {
  if (st[0]) { ED.dirty = true; edArm = 0; edRebuild(); }
  if (st[1] && !st[0]) toast(trf('Blocks stack at most {0} tall: the shaded rows at the top stay empty.', MAX_TALL), 2);
  else if (st[3]) toast(tr('This level is full of things already!'), 1.6);
  return st[0] > 0;
}
function edPlace(c, row) { // a tap (or the QA hook): the brush around one cell
  const tool = edTool(); if (!tool) return false; edUndoPush();
  const st = {}; edBrushAt(c, row, st); const okp = edReport(st); if (okp) sfx('blip'); else ED.undo.pop();
  return okp;
}
function edPaintTo(c, row) { // a painting drag: every cell on the line from the last one
  let [x0, y0] = ED.last || [c, row]; const st = {}, n = Math.max(Math.abs(c - x0), Math.abs(row - y0));
  for (let k = n ? 1 : 0; k <= n; k++) edBrushAt(Math.round(x0 + (c - x0) * (n ? k / n : 0)), Math.round(y0 + (row - y0) * (n ? k / n : 0)), st);
  ED.last = [c, row]; if (edReport(st) && gameTime - (ED.blipT || 0) > 0.08) { ED.blipT = gameTime; sfx('blip'); }
}
const selBox = () => { const s = ED.sel; return { c0: Math.max(0, Math.min(s.a[0], s.b[0])), c1: Math.min(ED.doc.w - 1, Math.max(s.a[0], s.b[0])), r0: Math.max(0, Math.min(s.a[1], s.b[1])), r1: Math.min(ROWS - 1, Math.max(s.a[1], s.b[1])) }; };
function edAreaDo(kind) {
  if (!ED.sel) return; const s = selBox(), tool = edTool(), d = ED.doc, w = d.w, g = ED.grid;
  if (kind === 'cancel') { ED.sel = null; edLabels(); return; }
  if ((kind === 'fill' || kind === 'replace') && !isTile(tool)) { toast(tr('Pick a block or a decoration first, then fill the area with it.'), 2.4); return; }
  edUndoPush(); const st = {}; let n = 0;
  if (kind === 'clear') { for (let r = s.r0; r <= s.r1; r++) for (let c = s.c0; c <= s.c1; c++) g[r * w + c] = 0; d.e = d.e.filter((q) => { const r = ROWS - 1 - q[2]; return !(q[1] >= s.c0 && q[1] <= s.c1 && r >= s.r0 && r <= s.r1); }); d.cs = (d.cs || []).filter((q) => { const r = ROWS - 1 - q[2]; return !(q[1] >= s.c0 && q[1] <= s.c1 && r >= s.r0 && r <= s.r1); }); st[0] = 1; n = (s.c1 - s.c0 + 1) * (s.r1 - s.r0 + 1); }
  else if (kind === 'fill') { for (let r = s.r1; r >= s.r0; r--) for (let c = s.c0; c <= s.c1; c++) { const q = edPut(c, r); st[q] = (st[q] || 0) + 1; } n = st[0] || 0; }
  else { const from = g[ED.sel.a[1] * w + ED.sel.a[0]]; for (let r = s.r1; r >= s.r0; r--) for (let c = s.c0; c <= s.c1; c++) if (g[r * w + c] === from) { const q = edPut(c, r); st[q] = (st[q] || 0) + 1; } n = st[0] || 0; }
  if (!edReport(st) && kind !== 'clear') { ED.undo.pop(); return; }
  ED.sel = null; edLabels(); sfx('pickup');
  toast(trf(kind === 'clear' ? 'Cleared {0} cells.' : kind === 'fill' ? 'Filled {0} cells.' : 'Replaced {0} cells.', n) + (st[1] ? ' ' + trf('(Rows above {0} blocks stay empty.)', MAX_TALL) : ''), 1.8);
}
function edDown(x, y, id, btn) {
  if (!edP && !edPinch) edPtr.clear(); edPtr.set(id, [x, y]); if (edPtr.size >= 2) { edGesture(); return; } if (edPinch) return;
  edP = { id, x, y, cx: camX, cy: camY, moved: false };
  if (btn === 1 || btn === 2) { edP.pan = true; return; } // middle or right drag scrolls the level
  const [c, r] = edCell(x, y);
  if (ED.mode === 'paint' || ED.mode === 'auto') { edUndoPush(); ED.last = null; edPaintTo(c, r); edP.paint = true; }
  else if (ED.mode === 'area') { ED.sel = { a: [c, r], b: [c, r] }; edP.area = true; edLabels(); }
}
function edMove(x, y, id) {
  if (edPtr.has(id)) edPtr.set(id, [x, y]); if (edPinch) { if (edPtr.size >= 2) edPinchMove(); return; } if (edP && id != null && id !== edP.id) return;
  ED.hover = edCell(x, y); if (!edP) return;
  if (edP.paint) { const [c, r] = ED.hover; if (!ED.last || c !== ED.last[0] || r !== ED.last[1]) edPaintTo(c, r); return; }
  if (edP.area) { ED.sel.b = ED.hover; edLabels(); return; }
  const rr = cv.getBoundingClientRect(), k = VW / Math.max(1, rr.width), dx = x - edP.x, dy = y - edP.y;
  if (Math.abs(dx) + Math.abs(dy) > 8) edP.moved = true; if (edP.moved) { camX = edClampX(edP.cx - dx * k); camY = edClampY(edP.cy - dy * k); }
}
function edUp(x, y) {
  if (!edP) return;
  if (edP.paint) { ED.last = null; }
  else if (edP.area) { ED.sel.b = edCell(x, y); edLabels(); sfx('select'); }
  else if (!edP.moved && !edP.pan) { const [c, r] = edCell(x, y); edPlace(c, r); }
  edP = null;
}
function drawEdExtras(cx, cy) {
  const w = lv.w, lim = (ROWS - MAX_TALL) * T - cy; // rows above the 15-block limit
  bx.globalAlpha = 0.28; bx.fillStyle = '#ff5a6e'; bx.fillRect(-cx, -cy, w * T, lim + cy); bx.globalAlpha = 1;
  bx.fillStyle = '#ff5a6e'; for (let x = (-cx % 16) - 16; x < VW; x += 16) bx.fillRect(x, lim - 1, 9, 3);
  txt(trf('Height limit: {0} blocks', MAX_TALL), 12, Math.max(18, lim - 8), 12, 'left', '#ffd0d6');
  if (ED.sel) {
    const s = selBox(), x = s.c0 * T - cx, y = s.r0 * T - cy, sw = (s.c1 - s.c0 + 1) * T, sh = (s.r1 - s.r0 + 1) * T;
    bx.globalAlpha = 0.22; bx.fillStyle = '#7ff6e8'; bx.fillRect(x, y, sw, sh); bx.globalAlpha = 1;
    bx.fillStyle = '#7ff6e8'; const o = Math.floor(gameTime * 20) % 12;
    for (let k = -o; k < sw; k += 12) { bx.fillRect(x + Math.max(0, k), y, Math.min(6, sw - k), 2); bx.fillRect(x + Math.max(0, k), y + sh - 2, Math.min(6, sw - k), 2); }
    for (let k = -o; k < sh; k += 12) { bx.fillRect(x, y + Math.max(0, k), 2, Math.min(6, sh - k)); bx.fillRect(x + sw - 2, y + Math.max(0, k), 2, Math.min(6, sh - k)); }
  }
  if (ED.hover && ED.mode !== 'area') { const tool = edTool(), au = ED.mode === 'auto' && isTile(tool), n = au ? ED.row || 3 : isTile(tool) ? ED.brush : 1, nh = au ? 1 : n, o = (n - 1) >> 1, oh = (nh - 1) >> 1, [hc, hr] = ED.hover; bx.globalAlpha = 0.22; bx.fillStyle = '#ffd65a'; bx.fillRect((hc - o) * T - cx, (hr - oh) * T - cy, n * T, nh * T); bx.globalAlpha = 1; bx.strokeStyle = '#ffd65a'; bx.lineWidth = 2; bx.strokeRect((hc - o) * T - cx + 1, (hr - oh) * T - cy + 1, n * T - 2, nh * T - 2); }
}

// ================= level code: JavaScript with game helper functions =================
const KINDS = { air: 0, empty: 0, ground: 1, block: 2, ledge: 3, spikes: 4, crumble: 5, ice: 6, flowers: 10, grass: 11, bush: 12, fence: 13, bricks: 14, vines: 15, crystal: 16, torch: 17 };
const KIND_OF = {}; for (const k of Object.keys(KINDS)) if (k !== 'empty') KIND_OF[KINDS[k]] = k;
const THINGS = { note: 'n', heart: 'h', spring: 's', lantern: 'l', vent: 'v', icicle: 'ic', walker: 'b', flyer: 'f' };
const CODE_EXAMPLE = [
  '// x counts columns from the left, y counts rows from the bottom (0 = bottom row).',
  '// Press "Run code" to build. Blocks stack at most 15 tall.',
  'clear();',
  'ground(0, W - 1, 3);                    // flat ground, 3 blocks tall',
  'for (let x = 10; x < W - 12; x += 7) {',
  '  fill(x, 3, x + 1, 3 + rand(1, 4), "block");   // a little tower',
  '  put("note", x, 10);',
  '}',
  'fill(4, 3, 9, 3, "flowers");             // decorations never block you',
  'block(14, 3, "torch");',
  'put("walker", 30, 3);',
  'start(2, 3);',
  'bell(W - 5, 3);',
  '',
  '// These run while you play the level:',
  'every(5, () => game.say("The bells are listening..."));',
  'onTouch(24, 3, () => { game.spawn("heart", 26, 6); game.sound("powerup"); });'
].join('\n');
let CODE = null;
function remask(c, r) {
  const w = lv.w, g = lv.grid, grp = (k) => (k === 1 || k === 6 ? 1 : k);
  for (let rr = r - 1; rr <= r + 1; rr++) for (let cc = c - 1; cc <= c + 1; cc++) {
    if (cc < 0 || cc >= w || rr < 0 || rr >= ROWS) continue; const k = g[rr * w + cc]; if (!k) { lv.masks[rr * w + cc] = 0; continue; }
    const g0 = grp(k), nb = (x, y) => (x < 0 || x >= w ? k : y < 0 ? 0 : y >= ROWS ? (g0 === 1 ? k : 0) : g[y * w + x]);
    let m = 0; if (grp(nb(cc, rr - 1)) !== g0) m |= 1; if (grp(nb(cc + 1, rr)) !== g0) m |= 2; if (grp(nb(cc, rr + 1)) !== g0) m |= 4; if (grp(nb(cc - 1, rr)) !== g0) m |= 8; lv.masks[rr * w + cc] = m;
  }
  let y = 0; while (y < ROWS && (g[(ROWS - 1 - y) * w + c] === 1 || g[(ROWS - 1 - y) * w + c] === 6)) y++; lv.gh[c] = y; if (lv.pass) lv.pass[r * w + c] = 0;
}
function spawnThing(code, x, y) {
  const cx = (x + 0.5) * T, foot = (ROWS - y) * T, mid = (ROWS - y - 0.5) * T;
  if (code === 'h') lv.hearts.push({ x: cx, y: mid, got: false });
  else if (code === 'n') lv.notes.push({ x: cx, y: mid, id: lv.notes.length, got: false, had: false });
  else if (code === 's') lv.springs.push({ x: cx, y: foot, t: 0 });
  else if (code === 'l') lv.lanterns.push({ x: cx, y: foot, lit: false });
  else if (code === 'v') lv.vents.push({ x: cx, y: foot, t: 0 });
  else if (code === 'ic') lv.icicles.push({ x: cx, y: (ROWS - 1 - y) * T, st: 0, t: 0, vy: 0 });
  else if (code === 'b') lv.enemies.push(mkEnemy('walk', cx, foot, lv.world));
  else if (code === 'f') lv.enemies.push(mkEnemy('fly', cx, mid, lv.world));
}
function levelCodeApi(live, hooks, stat) {
  let top = true, ops = 0, spawns = 0;
  const step = () => { if (++ops > 300000) throw new Error(tr('Too many steps: is there an endless loop?')); };
  const W = () => (live ? lv.w : ED.doc.w);
  const kindOf = (k) => { if (typeof k === 'number' && KIND_OF[k] != null) return k; const v = KINDS[String(k == null ? 'block' : k).toLowerCase()]; if (v == null) throw new Error(trf('Unknown block kind: {0}', k)); return v; };
  const inside = (x, y) => x >= 0 && x < W() && y >= 0 && y < ROWS;
  const setCell = (x, y, v) => {
    step(); x = Math.round(x); y = Math.round(y); if (!inside(x, y)) { stat.out++; return; } if (v && y >= MAX_TALL) { stat.high++; return; }
    const row = ROWS - 1 - y, w = W();
    if (live) { if (lv.grid[row * w + x] === v) return; lv.grid[row * w + x] = v; remask(x, row); }
    else { ED.grid[row * w + x] = v; if (v && v < 10) ED.doc.e = ED.doc.e.filter((q) => !(q[1] === x && q[2] === y)); }
    stat.blocks++;
  };
  const skip = () => live && top;
  const api = {
    get W() { return W(); }, H: MAX_TALL,
    rand: (a, b) => { if (b == null) { b = a; a = 0; } a = Math.round(+a || 0); b = Math.round(+b || 0); return a + Math.floor(Math.random() * (b - a + 1)); },
    chance: (p) => Math.random() < +p,
    log: (...a) => { stat.log.push(a.map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v))).join(' ')); },
    block: (x, y, kind) => { if (!skip()) setCell(x, y, kindOf(kind)); },
    fill: (x1, y1, x2, y2, kind) => { if (skip()) return; const v = kindOf(kind); for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) setCell(x, y, v); },
    column: (x, h, kind) => { if (skip()) return; const v = kindOf(kind || 'ground'); for (let y = 0; y < h; y++) setCell(x, y, v); },
    ground: (x1, x2, h) => { if (skip()) return; const g = live ? lv.grid : ED.grid, w = W(); for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) for (let y = 0; y < ROWS; y++) { const k = inside(x, y) ? g[(ROWS - 1 - y) * w + x] : 0; if (y < h) setCell(x, y, 1); else if (k === 1 || k === 6) setCell(x, y, 0); } },
    remove: (x, y) => { if (skip()) return; setCell(x, y, 0); if (!live) ED.doc.e = ED.doc.e.filter((q) => !(q[1] === x && q[2] === y)); },
    clear: () => { if (live) return; ED.grid.fill(0); ED.doc.e = []; stat.blocks++; },
    put: (thing, x, y) => {
      if (skip()) return; step(); const t = String(thing).toLowerCase();
      if (t === 'shard' || t === 'shards' || t === 'chime shard') throw new Error(tr('Chime shards can’t be placed in the level maker.'));
      const code = THINGS[t]; if (!code) throw new Error(trf('Unknown thing: {0}', thing)); x = Math.round(x); y = Math.round(y); if (!inside(x, y)) { stat.out++; return; }
      if (live) { if (++spawns > 300) return; spawnThing(code, x, y); }
      else { const d = ED.doc; d.e = d.e.filter((q) => !(q[1] === x && q[2] === y)); if (d.e.length >= 800) { stat.full++; return; } d.e.push([code, x, y]); }
      stat.things++;
    },
    start: (x, y) => { if (!live && inside(x, y)) ED.doc.s = [Math.round(x), Math.round(y)]; },
    bell: (x, y) => { if (!live && inside(x, y)) ED.doc.goal = [Math.round(x), Math.round(y), 0]; },
    width: (n) => { if (live) return; n = clamp(Math.round(+n || 64), 20, 400); const d = ED.doc, ng = new Uint8Array(n * ROWS); for (let r = 0; r < ROWS; r++) for (let x = 0; x < n; x++) ng[r * n + x] = x < d.w ? ED.grid[r * d.w + x] : 0; const ow = d.w; d.w = n; ED.grid = ng; d.e = d.e.filter((q) => q[1] < n); d.cs = (d.cs || []).filter((q) => q[1] < n); d.s[0] = Math.min(d.s[0], n - 1); d.goal[0] = clamp(d.goal[0] + (n > ow ? n - ow : 0), 0, n - 1); },
    get: (x, y) => { const g = live ? lv.grid : ED.grid; return inside(x, y) ? KIND_OF[g[(ROWS - 1 - Math.round(y)) * W() + Math.round(x)]] || 'air' : 'air'; },
    onStart: (fn) => { if (typeof fn === 'function') hooks.start.push(fn); },
    onTick: (fn) => { if (typeof fn === 'function') hooks.tick.push(fn); },
    every: (s, fn) => { if (typeof fn === 'function') hooks.every.push({ s: Math.max(0.1, +s || 1), t: 0, fn }); },
    onTouch: (x, y, fn) => { if (typeof fn === 'function') hooks.touch.push({ x: +x, y: +y, fn, done: false }); },
    game: {
      player: () => ({ x: +(pl.x / T - 0.5).toFixed(2), y: +((LH - pl.y) / T).toFixed(2), vx: +(pl.vx / T).toFixed(2), vy: +(-pl.vy / T).toFixed(2), onGround: pl.onGround }),
      say: (s) => toast(String(s).slice(0, 160), 2.6),
      time: () => +levelTime.toFixed(2),
      jump: (p) => { if (state !== 'play') return; pl.vy = -JUMPV * clamp(+p || 1, 0.3, 3); pl.onGround = false; pl.jumping = false; },
      heal: () => { hearts = maxHearts(); },
      hurt: () => hurt(pl.x + 1),
      win: () => { if (state === 'play' && lv.goal) levelClear(); },
      sound: (n) => sfx(String(n)),
      shake: (n) => addShake(+n || 6),
      spawn: (t, x, y) => api.put(t, x, y),
      setBlock: (x, y, k) => api.block(x, y, k),
      getBlock: (x, y) => api.get(x, y)
    },
    _live: () => { top = false; }
  };
  return api;
}
function runLevelCode(src, live) {
  const hooks = { start: [], tick: [], every: [], touch: [] }, stat = { blocks: 0, things: 0, high: 0, out: 0, full: 0, log: [] };
  const api = levelCodeApi(live, hooks, stat);
  try { MJ.run(src, api, { tooMany: tr('Too many steps: is there an endless loop?') }); } catch (e) { return { err: (e && e.message) || String(e), stat }; }
  api._live(); return { hooks, stat };
}
function codeErr(e) { CODE = null; toast(trf('Level code stopped: {0}', (e && e.message) || String(e)), 3); }
function codeTick(dt) {
  if (!CODE || runMode !== 'custom') return;
  try {
    for (const f of CODE.tick) f(dt);
    for (const q of CODE.every) { q.t += dt; if (q.t >= q.s) { q.t -= q.s; q.fn(); } }
    const px = pl.x / T - 0.5, py = (LH - pl.y) / T;
    for (const q of CODE.touch) { const near = Math.abs(px - q.x) < 0.9 && py >= q.y - 0.5 && py < q.y + 1.6; if (near && !q.done) { q.done = true; q.fn(); } else if (!near) q.done = false; }
  } catch (e) { codeErr(e); }
}
function codeStart(src) {
  CODE = null; if (!src) return;
  const r = runLevelCode(src, true); if (r.err) { toast(trf('Level code error: {0}', r.err), 3); return; }
  CODE = r.hooks; try { for (const f of CODE.start) f(); } catch (e) { codeErr(e); }
}
function showCode() {
  leaveEditor(); state = 'code'; showOv('codeOv'); const tx = $('codeTx'); tx.value = ED.doc.js != null ? ED.doc.js : CODE_EXAMPLE; $('codeMsg').textContent = ''; $('codeMsg').className = 'help';
}
function codeRunBtn() {
  const src = $('codeTx').value.slice(0, 8000); ED.doc.js = src; edUndoPush();
  const r = runLevelCode(src, false), m = $('codeMsg');
  if (r.err) { ED.undo.pop(); edRebuild(); m.className = 'help err'; m.textContent = trf('Error: {0}', r.err); sfx('hurt'); return; }
  ED.dirty = true; edRebuild();
  let s = trf('Done: {0} blocks and {1} things placed.', r.stat.blocks, r.stat.things);
  if (r.stat.high) s += ' ' + trf('{0} blocks above the {1}-block height limit were skipped.', r.stat.high, MAX_TALL);
  if (r.stat.log.length) s += ' · log: ' + r.stat.log.slice(-4).join(' | ');
  sfx('pickup'); resumeEditor(); toast(s, 3.2);
}

// ================= Wren's movement trail in level-maker levels, with Wren sprites following it =================
const TLN = 1800, TLX = new Float32Array(TLN), TLY = new Float32Array(TLN), TLF = [1, 1, 1, 1];
let tlH = 0, tlN = 0, tlAcc = 0;
function trailReset() { tlH = 0; tlN = 0; tlAcc = 0; }
function updTrail(dt) {
  if (runMode !== 'custom' || !pl.visible) return; tlAcc += dt;
  while (tlAcc >= 1 / 30) { tlAcc -= 1 / 30; const q = (tlH + TLN - 1) % TLN; if (tlN && Math.abs(TLX[q] - pl.x) < 0.5 && Math.abs(TLY[q] - pl.y) < 0.5) continue; TLX[tlH] = pl.x; TLY[tlH] = pl.y; tlH = (tlH + 1) % TLN; if (tlN < TLN) tlN++; }
}
function drawTrail(cx, cy) {
  if (state !== 'edit' || tlN < 2) return; // Wren's path from the last test run shows only while you edit the level
  for (let k = 1; k < tlN; k += 2) { const q = (tlH - k + TLN) % TLN, a = 1 - k / tlN; bx.globalAlpha = a * 0.9; bx.fillStyle = k % 8 < 2 ? '#fff3b0' : '#ffb347'; const s = k % 8 < 2 ? 7 : 4; bx.fillRect(Math.round(TLX[q] - cx - s / 2), Math.round(TLY[q] - cy - 4 - s / 2), s, s); }
  const fr = heroFrames();
  for (let j = 1; j <= 3; j++) {
    const dly = j * 18; if (dly >= tlN) break; const q = (tlH - dly + TLN) % TLN, q2 = (q - 3 + TLN) % TLN, dx = TLX[q] - TLX[q2], dy = TLY[q] - TLY[q2];
    if (Math.abs(dx) > 0.6) TLF[j] = dx < 0 ? -1 : 1; const f = Math.abs(dy) > 4 ? 3 : Math.abs(dx) > 1 ? 1 + (Math.floor(gameTime * 9 + j) % 2) : 0, im = IMG[fr[f]];
    const s = 0.82 - j * 0.1, x = TLX[q] - cx, y = TLY[q] - cy;
    bx.globalAlpha = 0.45; bx.drawImage(shadowC, Math.round(x - 14), Math.round(y - 4), 28, 8);
    bx.globalAlpha = 0.95 - j * 0.15; if (ok(im)) drawImg(im, x, y + 2, TLF[j] < 0, s, s); else { bx.fillStyle = '#4f8a3a'; bx.fillRect(Math.round(x - 8), Math.round(y - 40 * s), 16, Math.round(40 * s)); }
    if (j === 1) { bx.globalAlpha = 0.9; txt(tr('Your last test run'), Math.round(x), Math.round(y - 62), 12, 'center', '#ffe9a8'); }
    if (Math.floor(gameTime * 4 + j) % 3 === 0) { bx.globalAlpha = 0.6; bx.fillStyle = '#fff3b0'; bx.fillRect(Math.round(x + TLF[j] * 10), Math.round(y - 26 * s), 3, 3); }
  }
  bx.globalAlpha = 1;
}

// ================= Infinite adventure: endless random levels through the three worlds =================
const INF_NAMES = ['Wild Meadow', 'Endless Dunes', 'Boundless Peaks'];
let INF = null, infBest = 0;
function infDef(n) {
  const wi = n % 3, tier = Math.min(1, 0.06 + n * 0.065), len = 150 + Math.round(tier * 45), seed = (INF.seed + n * 7919) >>> 0;
  return { world: wi, par: Math.round(len * 0.62 + 25), name: INF_NAMES[wi] + ' #' + (n + 1), build: genBuild(wi, seed, tier), lostI: Math.floor(hash(seed) * STORY.lost.length) };
}
function startInf(n, fresh) {
  if (fresh || !INF) { INF = { n: 0, seed: (Math.random() * 4e9) >>> 0 }; score = 0; lives = Math.round(TUNE.lives); }
  INF.n = n; INF.def = infDef(n); const base = INF.def.world * 5;
  runMode = 'endless'; const L = buildLevel(base, null, INF.def);
  startLevel(base, 'endless', true, L); toast(trf('Infinite adventure · level {0}. Every level is new: find the lost villager and ring the bell!', n + 1), 2.8);
}
function infClear() {
  startCoinRain();
  const got = lv.shards.filter((s) => s.got).length, timeBonus = Math.max(0, Math.round(INF.def.par - levelTime)) * 10;
  score += timeBonus + 1000; infBest = Math.max(infBest, INF.n + 1); bestScore = Math.max(bestScore, score);
  P.post('whimcade:score', { score }); saveGame();
  try { window.dispatchEvent(new CustomEvent('wren:endlessclear', { detail: { level: li, mode: 'endless', time: levelTime, score, shards: got, shardsTotal: lv.shards.length, notes: lv.notes.filter((n) => n.got).length, notesTotal: lv.notes.length, deaths: deathCount, stomps: enemiesStomped, furthest: infBest } })); } catch (e) { /* no listeners */ }
  state = 'clear'; $('clTitle').textContent = trf('Infinite adventure: level {0} cleared!', INF.n + 1);
  $('clStats').innerHTML = esc(tr('Chime shards')) + `: <b>${got}/${lv.shards.length}</b><br>` + esc(tr('Time')) + `: <b>${fmtT(levelTime)}</b> · +${timeBonus}<br>` + esc(tr('Score')) + `: <b>${score}</b><br>` + esc(tr('Furthest level')) + `: <b>${infBest}</b>`;
  setBtn($('clNext'), 'next', tr('Next random level')); showOv('clearOv'); section('menu');
}
const vilMode = () => runMode === 'story' || runMode === 'endless';
const lostIdx = () => (lv && lv.lostI != null ? lv.lostI : li);

// ================= Music maker: put sprites on the staff, each one sings with its own voice =================
const MSPR = [ // asset, name, sound, kit voice, octave, length, velocity, voice options
  ['hero_idle', 'Wren', 'bell', 'bell', 5, 0.5, 0.75, {}],
  ['pr_ondi', 'Old Ondi', 'keys', 'keys', 4, 0.35, 0.7, {}],
  ['en_beetle', 'Thornbeetle', 'drum', 'kick', 2, 0.3, 0.95, {}],
  ['en_skink', 'Spiny skink', 'snare', 'snare', 3, 0.2, 0.75, {}],
  ['en_bat', 'Ice bat', 'shaker', 'shaker', 5, 0.1, 0.65, {}],
  ['en_bee', 'Puff-bee', 'buzz', 'chip', 5, 0.16, 0.5, { duty: 0.25 }],
  ['en_wisp', 'Cinder wisp', 'synth', 'synth', 4, 0.3, 0.55, { cutoff: 2400 }],
  ['en_frost', 'Frostling', 'pluck', 'pluck', 5, 0.3, 0.7, {}],
  ['en_gale', 'Gale sprite', 'choir', 'choir', 4, 0.6, 0.55, {}],
  ['pr_hush', 'The Hush', 'bass', 'bass', 2, 0.4, 0.85, {}],
  ['it_bell', 'Great bell', 'gong', 'bell', 3, 1.2, 0.8, {}],
  ['it_shard', 'Chime shard', 'chime', 'bell', 6, 0.6, 0.8, {}]
];
const MS_LOCKS = [ // unlock rules for each MSPR entry; Wren is always available
  () => true,
  () => cleared.some(Boolean),
  () => stompKeys.has('en_beetle'),
  () => stompKeys.has('en_skink'),
  () => stompKeys.has('en_bat'),
  () => stompKeys.has('en_bee'),
  () => stompKeys.has('en_wisp'),
  () => stompKeys.has('en_frost'),
  () => stompKeys.has('en_gale'),
  () => cleared[14] === true,
  () => [0, 1, 2, 3, 4].every((i) => cleared[i]),
  () => shardEarned()
];
const MS_LOCK_HINT = [
  '',
  'Ring a bell to unlock Old Ondi.',
  'Stomp a Thornbeetle in a level to unlock this note.',
  'Stomp a Spiny skink in a level to unlock this note.',
  'Stomp an Ice bat in a level to unlock this note.',
  'Stomp a Puff-bee in a level to unlock this note.',
  'Stomp a Cinder wisp in a level to unlock this note.',
  'Stomp a Frostling in a level to unlock this note.',
  'Stomp a Gale sprite in a level to unlock this note.',
  'Ring the Frostvane Castle bell to unlock The Hush.',
  'Ring all five Mossbell Meadow bells to unlock the Great bell.',
  'Collect a chime shard in a level to unlock this note.'
];
function shardEarned() {
  const S = shardWallet();
  if (S && typeof S.wallet === 'function') { try { return (S.wallet().earned || 0) > 0; } catch (e) { /* fall through */ } }
  try {
    const st = window.WrenStore && window.WrenStore.sget('stats', null), b = st && st.shardBest;
    if (b && typeof b === 'object') for (const k of Object.keys(b)) if ((Number(b[k]) || 0) > 0) return true;
  } catch (e) { /* ignore */ }
  return false;
}
function muUnlocked(s) { const f = MS_LOCKS[s]; if (!f) return false; try { return !!f(); } catch (e) { return false; } }
function muLockHint(s) { return MS_LOCK_HINT[s] || 'Keep playing to unlock this note.'; }
function recordStomp(key) {
  if (!key || stompKeys.has(key)) return;
  let name = ''; for (const S of MSPR) if (S[0] === key) { name = S[1]; break; }
  if (!name) return;
  stompKeys.add(key); saveGame();
  toast(trf('Music maker note unlocked: {0}!', tr(name)), 2.4);
}
let MU_STEPS = 16, MU_P = 8; const MU_TEMPOS = [80, 100, 120, 140, 160], MU_LENS = [8, 16, 24, 32, 48, 64], MU_ROWS = [5, 8, 12];
const MU = { g: new Uint8Array(MU_STEPS * MU_P), bpm: 120, play: false, step: 0, next: 0, sel: 1, page: 0, T: new Float64Array(MU_STEPS).fill(-1), L: null, thumbs: {}, ts: 0, dirty: false, saveT: 0, clr: 0 };
let muTouchT = 0;
const MU_DEMO = [[0, 0, 3], [0, 2, 1], [0, 4, 9], [1, 6, 5], [2, 5, 1], [3, 6, 5], [4, 2, 4], [4, 4, 1], [5, 6, 5], [6, 4, 1], [6, 0, 10], [7, 6, 5], [8, 0, 3], [8, 2, 1], [8, 5, 2], [9, 6, 5], [10, 7, 1], [11, 6, 5], [12, 2, 4], [12, 4, 1], [12, 3, 8], [13, 6, 5], [14, 2, 1], [14, 0, 10], [15, 6, 5], [15, 7, 6], [0, 7, 11]];
const muEnc = () => Array.from(MU.g, (v) => String.fromCharCode(48 + v)).join('');
function muDec(s) { if (typeof s !== 'string' || s.length !== MU_STEPS * MU_P || !/^[0-<]+$/.test(s)) return false; for (let k = 0; k < s.length; k++) MU.g[k] = s.charCodeAt(k) - 48; return true; }
function muThumb(s, S) {
  const key = s + ':' + S; if (MU.thumbs[key]) return MU.thumbs[key]; const im = IMG[MSPR[s][0]]; if (!ok(im)) return null;
  const c = mkCanvas(S, S), g = c.getContext('2d'), k = Math.min(S / im.width, S / im.height); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(im, Math.round((S - im.width * k) / 2), Math.round(S - im.height * k), Math.round(im.width * k), Math.round(im.height * k)); MU.thumbs[key] = c; return c;
}
function muLayout() {
  const r = cv.getBoundingClientRect(), k = VH / Math.max(1, r.height), top = ($('muTop').getBoundingClientRect().bottom - r.top) * k + 8, bot = (r.bottom - $('muPal').getBoundingClientRect().top) * k + 22;
  const fit = Math.max(4, Math.floor((VW - 24) / 40)), nv = MU_STEPS <= fit ? MU_STEPS : Math.max(4, fit - fit % 4), pages = Math.ceil(MU_STEPS / nv), cw = Math.floor(Math.min(76, (VW - 24) / nv)), ch = Math.floor(Math.min(66, Math.max(MU_P > 8 ? 18 : 24, (VH - top - bot) / MU_P)));
  MU.L = { nv, pages, cw, ch, x0: Math.round((VW - cw * nv) / 2), y0: Math.round(top), S: Math.max(14, Math.round(Math.min(cw, ch) * 0.86)) };
  if (MU.page >= pages) MU.page = 0; $('muPg').hidden = pages < 2; $('muPg').textContent = trf('Page {0}/{1}', MU.page + 1, pages) + ' ▶'; $('muPg').title = trf('Steps {0}–{1}', MU.page * nv + 1, Math.min(MU_STEPS, (MU.page + 1) * nv));
}
function renderMuPal() {
  const pal = $('muPal'); pal.innerHTML = '';
  const add = (idx, label, sub, paint, locked, hint) => {
    const b = document.createElement('button'), c = mkCanvas(26, 26), sp = document.createElement('small');
    b.className = 'tool' + (locked ? ' locked' : ''); b.setAttribute('aria-pressed', MU.sel === idx);
    b.setAttribute('aria-disabled', locked ? 'true' : 'false'); if (locked && hint) b.title = hint;
    sp.textContent = locked ? 'locked' : sub; b.append(c, document.createTextNode(label), sp); paint(c.getContext('2d'));
    onTap(b, () => {
      if (locked) { sfx('blip'); toast(hint || tr('Keep playing to unlock this note.'), 2.8); return; }
      MU.sel = idx; renderMuPal(); if (idx) muVoice(idx - 1, 2, 0); else sfx('select');
    });
    pal.appendChild(b);
  };
  add(0, 'Eraser', 'silence', (g) => { g.strokeStyle = '#d8344a'; g.lineWidth = 4; g.beginPath(); g.moveTo(5, 5); g.lineTo(21, 21); g.moveTo(21, 5); g.lineTo(5, 21); g.stroke(); });
  MSPR.forEach((S, i) => {
    const locked = !muUnlocked(i), hint = tr(muLockHint(i));
    add(i + 1, S[1], S[2], (g) => {
      const t = muThumb(i, 26); if (t) g.drawImage(t, 0, 0); else { g.fillStyle = '#8a3b12'; g.fillRect(6, 6, 14, 14); }
      if (locked) { // padlock badge over the sprite
        g.fillStyle = 'rgba(20,12,30,0.58)'; g.fillRect(0, 0, 26, 26);
        g.strokeStyle = '#ffe9a8'; g.lineWidth = 2; g.beginPath(); g.arc(13, 11, 4, Math.PI, 0); g.stroke();
        g.fillStyle = '#ffe9a8'; g.fillRect(8, 11, 10, 9); g.fillStyle = '#2b1d3c'; g.fillRect(12, 14, 2, 4);
      }
    }, locked, hint);
  });
  const tb = (id, cls, label, fn) => { const b = document.createElement('button'); b.id = id; b.className = 'btn sm ' + cls; b.textContent = label; onTap(b, fn); pal.appendChild(b); };
  tb('muTempo', 'c-blue', trf('Tempo {0}', MU.bpm), () => { MU.bpm = MU_TEMPOS[(MU_TEMPOS.indexOf(MU.bpm) + 1) % MU_TEMPOS.length]; MU.dirty = true; $('muTempo').textContent = trf('Tempo {0}', MU.bpm); sfx('select'); });
  tb('muLen', 'c-teal', '↔ ' + trf('{0} steps', MU_STEPS), () => { muResize(MU_LENS[(MU_LENS.indexOf(MU_STEPS) + 1) % MU_LENS.length], MU_P); sfx('select'); toast(trf('Music canvas: {0} steps × {1} notes', MU_STEPS, MU_P), 1.6); });
  tb('muRows', 'c-orange', '↕ ' + trf('{0} notes', MU_P), () => { muResize(MU_STEPS, MU_ROWS[(MU_ROWS.indexOf(MU_P) + 1) % MU_ROWS.length]); sfx('select'); toast(trf('Music canvas: {0} steps × {1} notes', MU_STEPS, MU_P), 1.6); });
  tb('muDemo', 'c-purple', 'Demo song', () => { MU.g.fill(0); for (const [s, p, v] of MU_DEMO) if (s < MU_STEPS && p < MU_P && v > 0 && muUnlocked(v - 1)) MU.g[s * MU_P + p] = v; MU.dirty = true; sfx('levelup'); if (!MU.play) muToggle(); });
  tb('muClear', 'c-red', 'Clear', () => { if (MU.clr <= 0) { MU.clr = 2.5; toast(tr('Tap Clear again to wipe the song.'), 2); return; } MU.clr = 0; MU.g.fill(0); MU.dirty = true; sfx('whoosh'); });
}
function muVoice(s, p, at) { if (!M || !audioOn) return; const S = MSPR[s]; try { M.play(S[3], M.degreeToMidi(p, S[4]), S[5], S[6], Object.assign({ at: at || undefined, dest: M.sfxBus(), send: 0.22, noDuckMusic: true }, S[7])); } catch (e) { /* audio refused */ } }
function muToggle() {
  startAudio(); MU.play = !MU.play; if (MU.play) { MU.step = 0; MU.next = 0; MU.T.fill(-1); }
  setBtn($('muPlay'), MU.play ? 'stop' : 'play', tr(MU.play ? 'Stop' : 'Play')); if (muted && MU.play) toast(tr('Sound is off: tap 🔊 to hear your song.'), 2.4);
}
function showMusic() {
  startAudio(); state = 'music'; showOv(null); document.body.classList.add('music'); MU.play = false; MU.page = 0;
  if (MU.sel && !muUnlocked(MU.sel - 1)) MU.sel = 1;
  renderMuPal(); setBtn($('muPlay'), 'play', tr('Play'));
  if (M && audioOn) try { M.fade(0, 0.4); } catch (e) { /* ignore */ }
  muLayout(); setBtn($('muBack'), 'back', tr(MU_CTX ? 'Back to the editor' : 'Back')); toast(tr(MU_CTX ? 'This song plays while your level is played. Pick a sprite, tap the canvas to place it, and use ↔ and ↕ to resize the canvas.' : 'Pick a sprite below, then tap the staff to place it. Higher rows sing higher notes. Tap Play!'), 3);
}
function leaveMusic() {
  MU.play = false; document.body.classList.remove('music');
  if (MU_CTX) { const m = validMu(muPack()); ED.doc.mu = m; ED.dirty = true; muUnpack(MU_CTX.song); MU_CTX = null; MU.dirty = false; if (M && audioOn) try { M.fade(TUNE.music ? 1 : 0, 0.6); } catch (e) { /* ignore */ } resumeEditor(); toast(tr(m ? 'Level song saved: it plays when you press Play.' : 'This level has no song yet, so it plays the world music.'), 2.6); return; }
  if (MU.dirty) { MU.dirty = false; saveGame(); }
  if (M && audioOn) try { M.fade(TUNE.music ? 1 : 0, 0.6); } catch (e) { /* ignore */ }
  showTitle('modeOv');
}
function muTap(clientX, clientY) {
  const r = cv.getBoundingClientRect(), x = (clientX - r.left) * VW / Math.max(1, r.width), y = (clientY - r.top) * VH / Math.max(1, r.height), L = MU.L; if (!L) return;
  const col = Math.floor((x - L.x0) / L.cw), row = Math.floor((y - L.y0) / L.ch); if (col < 0 || col >= L.nv || MU.page * L.nv + col >= MU_STEPS || row < 0 || row >= MU_P) return;
  if (MU.sel && !muUnlocked(MU.sel - 1)) { MU.sel = 1; renderMuPal(); toast(tr('That note is still locked.'), 2); return; }
  const st = MU.page * L.nv + col, p = MU_P - 1 - row, i = st * MU_P + p, cur = MU.g[i];
  if (!MU.sel || cur === MU.sel) { MU.g[i] = 0; sfx('blip'); } else { MU.g[i] = MU.sel; muVoice(MU.sel - 1, p, 0); MU.pop = [i, gameTime]; }
  MU.dirty = true; startAudio();
}
function updMusic(dt) {
  if (MU.clr > 0) MU.clr -= dt;
  if (MU.dirty && gameTime - MU.saveT > 4) { MU.saveT = gameTime; MU.dirty = false; saveGame(); }
  if (!MU.play || !M || !M.ctx) return;
  const C = M.ctx, spb = 15 / MU.bpm; if (MU.next < C.currentTime) MU.next = C.currentTime + 0.05;
  while (MU.next < C.currentTime + 0.12) { const s = MU.step; for (let p = 0; p < MU_P; p++) { const v = MU.g[s * MU_P + p]; if (v) muVoice(v - 1, p, MU.next); } MU.T[s] = MU.next; MU.next += spb; MU.step = (s + 1) % MU_STEPS; }
}
function drawMusic() {
  if (!MU.L || MU.L.vw !== VW || MU.L.vh !== VH) { muLayout(); MU.L.vw = VW; MU.L.vh = VH; }
  const L = MU.L, now = M && M.ctx ? M.ctx.currentTime : 0, st = IMG.mu_stage;
  if (ok(st)) { const s = Math.max(VW / st.width, VH / st.height); bx.drawImage(st, Math.round((VW - st.width * s) / 2), Math.round((VH - st.height * s) / 2), Math.round(st.width * s), Math.round(st.height * s)); }
  else { bx.fillStyle = '#2a1840'; bx.fillRect(0, 0, VW, VH); }
  const nvis = Math.min(L.nv, MU_STEPS - MU.page * L.nv), gw = L.cw * nvis, gh = L.ch * MU_P;
  bx.fillStyle = 'rgba(29,18,48,0.55)'; bx.fillRect(L.x0 - 8, L.y0 - 8, gw + 16, gh + 16);
  bx.fillStyle = '#fff4dc'; bx.globalAlpha = 0.9; bx.fillRect(L.x0, L.y0, gw, gh); bx.globalAlpha = 1;
  for (let r = 0; r < MU_P; r++) { if (r % 2) { bx.fillStyle = 'rgba(232,179,58,0.16)'; bx.fillRect(L.x0, L.y0 + r * L.ch, gw, L.ch); } bx.fillStyle = 'rgba(43,29,60,0.25)'; bx.fillRect(L.x0, L.y0 + r * L.ch + (L.ch >> 1), gw, 1); }
  let cur = -1, best = -1; for (let s = 0; s < MU_STEPS; s++) if (MU.T[s] >= 0 && MU.T[s] <= now && MU.T[s] > best) { best = MU.T[s]; cur = s; }
  for (let c = 0; c <= nvis; c++) { const s = MU.page * L.nv + c; bx.fillStyle = s % 4 === 0 ? 'rgba(43,29,60,0.6)' : 'rgba(43,29,60,0.18)'; bx.fillRect(L.x0 + c * L.cw - (s % 4 === 0 ? 1 : 0), L.y0, s % 4 === 0 ? 2 : 1, gh); }
  if (MU.play && cur >= MU.page * L.nv && cur < (MU.page + 1) * L.nv) { const c = cur - MU.page * L.nv; bx.fillStyle = 'rgba(142,229,90,0.35)'; bx.fillRect(L.x0 + c * L.cw, L.y0, L.cw, gh); bx.fillStyle = '#3c9a2c'; bx.fillRect(L.x0 + c * L.cw, L.y0 - 6, L.cw, 4); }
  for (let c = 0; c < nvis; c++) {
    const s = MU.page * L.nv + c, age = MU.play && MU.T[s] >= 0 ? now - MU.T[s] : 9;
    for (let p = 0; p < MU_P; p++) {
      const v = MU.g[s * MU_P + p]; if (!v) continue; const row = MU_P - 1 - p, x = L.x0 + c * L.cw + (L.cw >> 1), y = L.y0 + row * L.ch + L.ch - 2;
      const pop = MU.pop && MU.pop[0] === s * MU_P + p ? gameTime - MU.pop[1] : 9, hop = age >= 0 && age < 0.22 ? Math.sin(age / 0.22 * Math.PI) * L.ch * 0.3 : pop < 0.25 ? Math.sin(pop / 0.25 * Math.PI) * L.ch * 0.25 : 0;
      if (hop > 2) { bx.globalAlpha = 0.5; bx.fillStyle = '#ffd65a'; bx.fillRect(x - L.S / 2, y - 3, L.S, 3); bx.globalAlpha = 1; }
      const th = muThumb(v - 1, L.S); if (th) bx.drawImage(th, Math.round(x - L.S / 2), Math.round(y - L.S - hop)); else { bx.fillStyle = '#8a3b12'; bx.fillRect(x - 8, y - 16 - hop, 16, 16); }
    }
  }
  const sel = MU.sel ? MSPR[MU.sel - 1] : null;
  txt((MU_CTX ? tr('Level song') + ' · ' : '') + (sel ? trf('{0} sings {1}', tr(sel[1]), tr(sel[2])) : tr('Eraser')) + ' · ' + trf('Tempo {0}', MU.bpm) + ' · ' + MU_STEPS + '×' + MU_P, VW / 2, Math.min(VH - 8, L.y0 + gh + 22), 15, 'center', '#ffe9a8');
  for (let i = 0; i < PN; i++) if (PL[i] > 0) { const a = PL[i] / PM[i]; bx.globalAlpha = a > 0.5 ? 1 : a * 2; bx.fillStyle = PC[i]; const s = PS[i]; bx.fillRect(Math.round(PX[i] - s / 2), Math.round(PY[i] - s / 2), s, s); }
  bx.globalAlpha = 1;
}

const QUIT_ICON = 'data:image/webp;base64,UklGRp4BAABXRUJQVlA4IJIBAABQCwCdASpAAEsAPkkejUQioaGb+qzMKASEtIAJyhXS/3dPKJn0HI8qkzmmN/sUnucDHr320edGqs/ZyR12T8/f45TSdrBLctfQepEsyUWX5l76jEmsWjZZi0bAbm9K/6VWAcAA/v8ipP4bj7my9hDyQeZSAnEf/Fv6n4uCXW6NARYz4DAIEbRrjVl7axnwGa4at5h4Byjtzhs1fjuuoQkkJK6xDcZoOY/wCUkWP1HX0MBILLo6e23q4ROT+VYRJ0WaZB0dKvY/rn9h2w9vg4+bu8dCj+1c6fCohoz4qop+h2wj/3zEvn/WodQzhtP38epa7INe1v6RGJGbmti8v8d5AIiX5IfP9ucxcgPP6H5m/kToTL/dMH9tjq/EYPBEf+noC3PAMn117M3Co7N9yYRiYU5urxY+Z+0Qor839jP/n1+CR9QtokRgP4g1ziZ2H7uua73CdWjXWsf8X/PzQ/us2Y9wSWMU6KHhZ/8O6fQGJGs1B7rQDQg60CtDKqhmjGAvwoEUF1Bv9Uw3ML33DjWgAAA='; // the creator's @asset:iframe-error
// ================= level code interpreter: runs the level's JavaScript without eval (the arcade's page forbids eval) =================
const MJ = (() => {
  const KW = new Set(['var', 'let', 'const', 'function', 'return', 'if', 'else', 'for', 'while', 'do', 'break', 'continue', 'new', 'typeof', 'instanceof', 'in', 'true', 'false', 'null', 'this', 'switch', 'case', 'default', 'throw', 'try', 'catch', 'finally', 'delete', 'void', 'class']);
  const PUN = ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=', '??=', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>'];
  const SINGLE = '{}()[];,.<>+-*/%&|^!~?:=';
  const fail = (line, m) => { const e = new SyntaxError('line ' + line + ': ' + m); e.mjLine = true; return e; };
  function esc(src, j) {
    const d = src[j + 1], m = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };
    if (d === 'u') { if (src[j + 2] === '{') { const e = src.indexOf('}', j); return [String.fromCodePoint(parseInt(src.slice(j + 3, e), 16) || 0), e + 1]; } return [String.fromCharCode(parseInt(src.substr(j + 2, 4), 16) || 0), j + 6]; }
    if (d === 'x') return [String.fromCharCode(parseInt(src.substr(j + 2, 2), 16) || 0), j + 4];
    if (d === '\n') return ['', j + 2];
    return [m[d] != null ? m[d] : d, j + 2];
  }
  function lex(src, line0) {
    const out = [], n = src.length; let i = 0, line = line0 || 1, nl = false;
    while (i < n) {
      const c = src[i];
      if (c === '\n') { line++; nl = true; i++; continue; }
      if (c === ' ' || c === '\t' || c === '\r' || c === ' ' || c === '﻿' || c === ' ') { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); if (e < 0) throw fail(line, 'a /* comment is never closed'); for (let k = i; k < e; k++) if (src[k] === '\n') { line++; nl = true; } i = e + 2; continue; }
      const t = { line, nl }; nl = false;
      if ((c >= '0' && c <= '9') || (c === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
        const m = /^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][+-]?\d+)?)/.exec(src.slice(i, i + 80));
        t.t = 'num'; t.v = Number(m[0].replace(/_/g, '')); i += m[0].length; out.push(t); continue;
      }
      if (/[A-Za-z_$]/.test(c)) { let j = i + 1; while (j < n && /[\w$]/.test(src[j])) j++; const w = src.slice(i, j); t.t = KW.has(w) ? 'kw' : 'id'; t.v = w; i = j; out.push(t); continue; }
      if (c === '"' || c === "'") {
        let j = i + 1, s = '';
        for (;;) { if (j >= n || src[j] === '\n') throw fail(line, 'a text in quotes is never closed'); const d = src[j]; if (d === c) break; if (d === '\\') { const r = esc(src, j); s += r[0]; j = r[1]; continue; } s += d; j++; }
        t.t = 'str'; t.v = s; i = j + 1; out.push(t); continue;
      }
      if (c === '`') {
        let j = i + 1, s = ''; const q = [], ex = [];
        for (;;) {
          if (j >= n) throw fail(line, 'a `template` is never closed'); const d = src[j];
          if (d === '`') break;
          if (d === '\\') { const r = esc(src, j); s += r[0]; j = r[1]; continue; }
          if (d === '$' && src[j + 1] === '{') { q.push(s); s = ''; let dep = 1, k = j + 2; const l0 = line; while (k < n && dep) { if (src[k] === '{') dep++; else if (src[k] === '}') dep--; else if (src[k] === '\n') line++; k++; } if (dep) throw fail(line, 'a ${ is never closed'); ex.push([src.slice(j + 2, k - 1), l0]); j = k; continue; }
          if (d === '\n') line++;
          s += d; j++;
        }
        q.push(s); t.t = 'tpl'; t.q = q; t.ex = ex; i = j + 1; out.push(t); continue;
      }
      let p = null; for (const q of PUN) if (src.startsWith(q, i)) { p = q; break; }
      if (p === '?.' && src[i + 2] >= '0' && src[i + 2] <= '9') p = null;
      if (!p) { if (SINGLE.indexOf(c) >= 0) p = c; else throw fail(line, 'unexpected character ' + JSON.stringify(c)); }
      t.t = 'p'; t.v = p; i += p.length; out.push(t);
    }
    out.push({ t: 'eof', v: '', line, nl: true }); return out;
  }
  const PREC = { '??': 1, '||': 2, '&&': 3, '|': 4, '^': 5, '&': 6, '==': 7, '!=': 7, '===': 7, '!==': 7, '<': 8, '>': 8, '<=': 8, '>=': 8, instanceof: 8, in: 8, '<<': 9, '>>': 9, '>>>': 9, '+': 10, '-': 10, '*': 11, '/': 11, '%': 11, '**': 12 };
  const ASG = new Set(['=', '+=', '-=', '*=', '/=', '%=', '**=', '<<=', '>>=', '>>>=', '&=', '|=', '^=', '&&=', '||=', '??=']);
  function parse(src, asExpr, line0) {
    const tk = lex(src, line0); let i = 0;
    const peek = (o) => tk[Math.min(tk.length - 1, i + (o || 0))], nx = () => tk[i++];
    const is = (v, o) => { const t = peek(o); return (t.t === 'p' || t.t === 'kw') && t.v === v; };
    const say = (t) => (t.t === 'eof' ? 'the end of the code' : t.t === 'str' ? 'the text ' + JSON.stringify(t.v) : JSON.stringify(t.t === 'tpl' ? '`' : String(t.v)));
    const err = (t, m) => { throw fail(t.line, m || 'unexpected ' + say(t)); };
    const eat = (v) => { if (is(v)) return nx(); err(peek(), 'expected ' + JSON.stringify(v) + ' but found ' + say(peek())); };
    const opt = (v) => (is(v) ? nx() : null);
    const semi = () => { if (opt(';')) return; const t = peek(); if (t.t === 'eof' || is('}') || t.nl) return; err(t, 'expected ";" or a new line before ' + say(t)); };
    const ident = () => { const t = nx(); if (t.t !== 'id') err(t, 'expected a name but found ' + say(t)); return t.v; };
    function block() { eat('{'); const b = []; while (!is('}')) { if (peek().t === 'eof') err(peek(), 'a { is never closed with }'); b.push(stmt()); } nx(); return { k: 'blk', b }; }
    function propKey() { const t = nx(); if (t.t === 'id' || t.t === 'kw' || t.t === 'str') return { v: t.v }; if (t.t === 'num') return { v: String(t.v) }; if (t.t === 'p' && t.v === '[') { const e = assign(); eat(']'); return { c: e }; } err(t); }
    function pattern() {
      if (opt('[')) { const el = []; while (!opt(']')) { if (is(',')) { nx(); el.push(null); continue; } if (opt('...')) el.push({ rest: pattern() }); else { const p = pattern(); el.push(opt('=') ? { p, def: assign() } : { p }); } if (!is(']')) eat(','); } return { pk: 'arr', el }; }
      if (opt('{')) { const ps = []; while (!opt('}')) { if (opt('...')) ps.push({ rest: pattern() }); else { const kt = peek(), key = propKey(); let p; if (opt(':')) p = pattern(); else { if (key.c || kt.t !== 'id') err(kt); p = { pk: 'id', n: key.v }; } ps.push(opt('=') ? { key, p, def: assign() } : { key, p }); } if (!is('}')) eat(','); } return { pk: 'obj', ps }; }
      return { pk: 'id', n: ident() };
    }
    function decl() { const t = nx(), ds = []; do { const id = pattern(); const init = opt('=') ? assign() : null; ds.push({ id, init }); } while (opt(',')); return { k: 'decl', kind: t.v, ds, line: t.line }; }
    function params() { const ps = []; while (!opt(')')) { if (opt('...')) ps.push({ p: pattern(), rest: true }); else { const p = pattern(); ps.push(opt('=') ? { p, def: assign() } : { p }); } if (!is(')')) eat(','); } return ps; }
    function fnRest(name, L) { eat('('); const ps = params(); return { k: 'fn', ps, body: block(), arrow: false, name, line: L }; }
    function arrowBody(ps, L) { if (is('{')) return { k: 'fn', ps, body: block(), arrow: true, line: L }; return { k: 'fn', ps, body: { k: 'blk', b: [{ k: 'ret', a: assign(), line: L }] }, arrow: true, line: L }; }
    function forStmt() {
      const L = nx().line; eat('('); let init = null;
      if (is('var') || is('let') || is('const')) {
        const save = i, kind = nx().v, p = pattern();
        if ((peek().t === 'id' && peek().v === 'of') || is('in')) { const of = nx().v === 'of', rhs = of ? assign() : expr(); eat(')'); return { k: of ? 'forof' : 'forin', kind, p, rhs, b: stmt(), line: L }; }
        i = save; init = decl();
      } else if (!is(';')) {
        if (peek().t === 'id' && ((peek(1).t === 'id' && peek(1).v === 'of') || is('in', 1))) { const p = { pk: 'id', n: nx().v }, of = nx().v === 'of', rhs = of ? assign() : expr(); eat(')'); return { k: of ? 'forof' : 'forin', kind: null, p, rhs, b: stmt(), line: L }; }
        init = { k: 'expr', e: expr(), line: L };
      }
      eat(';'); const c = is(';') ? null : expr(); eat(';'); const u = is(')') ? null : expr(); eat(')');
      return { k: 'for', init, c, u, b: stmt(), line: L };
    }
    function stmt() {
      const t = peek(), L = t.line;
      if (t.t === 'p') { if (t.v === '{') return block(); if (t.v === ';') { nx(); return { k: 'nop' }; } }
      if (t.t === 'kw') switch (t.v) {
        case 'var': case 'let': case 'const': { const d = decl(); semi(); return d; }
        case 'function': { nx(); const name = ident(); return { k: 'fdecl', name, f: fnRest(name, L), line: L }; }
        case 'if': { nx(); eat('('); const c = expr(); eat(')'); const a = stmt(); const e = opt('else') ? stmt() : null; return { k: 'if', c, a, e, line: L }; }
        case 'while': { nx(); eat('('); const c = expr(); eat(')'); return { k: 'while', c, b: stmt(), line: L }; }
        case 'do': { nx(); const b = stmt(); eat('while'); eat('('); const c = expr(); eat(')'); opt(';'); return { k: 'do', c, b, line: L }; }
        case 'for': return forStmt();
        case 'break': case 'continue': { nx(); semi(); return { k: t.v, line: L }; }
        case 'return': { nx(); let a = null; if (!is(';') && !is('}') && peek().t !== 'eof' && !peek().nl) a = expr(); semi(); return { k: 'ret', a, line: L }; }
        case 'throw': { nx(); const a = expr(); semi(); return { k: 'throw', a, line: L }; }
        case 'try': { nx(); const b = block(); let p = null, h = null, f = null; if (opt('catch')) { if (opt('(')) { p = pattern(); eat(')'); } h = block(); } if (opt('finally')) f = block(); if (!h && !f) err(peek(), 'try needs a catch or a finally'); return { k: 'try', b, p, h, f, line: L }; }
        case 'switch': { nx(); eat('('); const d = expr(); eat(')'); eat('{'); const cs = []; while (!opt('}')) { let test = null; if (!opt('default')) { eat('case'); test = expr(); } eat(':'); const b = []; while (!is('case') && !is('default') && !is('}')) { if (peek().t === 'eof') err(peek()); b.push(stmt()); } cs.push({ test, b }); } return { k: 'switch', d, cs, line: L }; }
        case 'class': err(t, '"class" is not supported in level code: use functions and objects instead');
      }
      const e = expr(); semi(); return { k: 'expr', e, line: L };
    }
    function expr() { const L = peek().line; let e = assign(); if (is(',')) { const s = [e]; while (opt(',')) s.push(assign()); e = { k: 'seq', s, line: L }; } return e; }
    function arrowAhead() { let d = 0, j = i; for (; j < tk.length; j++) { const t = tk[j]; if (t.t === 'eof') return false; if (t.t === 'p') { if (t.v === '(' || t.v === '[' || t.v === '{') d++; else if (t.v === ')' || t.v === ']' || t.v === '}') { d--; if (!d) break; } } } const a = tk[j + 1]; return !!a && a.t === 'p' && a.v === '=>'; }
    function assign() {
      const t = peek(), L = t.line;
      if (t.t === 'id' && is('=>', 1)) { nx(); nx(); return arrowBody([{ p: { pk: 'id', n: t.v } }], L); }
      if (is('(') && arrowAhead()) { nx(); const ps = params(); eat('=>'); return arrowBody(ps, L); }
      const left = cond(), o = peek();
      if (o.t === 'p' && ASG.has(o.v)) { if (left.k !== 'id' && left.k !== 'mem') err(o, 'the left side of ' + o.v + ' cannot be changed'); nx(); return { k: 'asg', op: o.v, l: left, r: assign(), line: L }; }
      return left;
    }
    function cond() { const L = peek().line, c = bin(0); if (opt('?')) { const a = assign(); eat(':'); return { k: 'cond', c, a, b: assign(), line: L }; } return c; }
    function bin(minP) {
      let l = unary();
      for (;;) {
        const o = peek(); if (o.t !== 'p' && o.t !== 'kw') break; const p = Object.prototype.hasOwnProperty.call(PREC, o.v) ? PREC[o.v] : 0; if (!p || p <= minP) break;
        nx(); const r = bin(o.v === '**' ? p - 1 : p);
        l = { k: o.v === '&&' || o.v === '||' || o.v === '??' ? 'log' : 'bin', op: o.v, l, r, line: o.line };
      }
      return l;
    }
    function unary() {
      const t = peek(), L = t.line;
      if ((t.t === 'p' && (t.v === '!' || t.v === '-' || t.v === '+' || t.v === '~')) || (t.t === 'kw' && (t.v === 'typeof' || t.v === 'void' || t.v === 'delete'))) { nx(); return { k: 'un', op: t.v, a: unary(), line: L }; }
      if (t.t === 'p' && (t.v === '++' || t.v === '--')) { nx(); const a = unary(); if (a.k !== 'id' && a.k !== 'mem') err(t, t.v + ' needs a name to change'); return { k: 'upd', op: t.v, pre: true, a, line: L }; }
      const e = call(), q = peek();
      if (q.t === 'p' && (q.v === '++' || q.v === '--') && !q.nl) { if (e.k !== 'id' && e.k !== 'mem') err(q, q.v + ' needs a name to change'); nx(); return { k: 'upd', op: q.v, pre: false, a: e, line: q.line }; }
      return e;
    }
    function args() { const a = []; while (!opt(')')) { a.push(opt('...') ? { k: 'spread', a: assign() } : assign()); if (!is(')')) eat(','); } return a; }
    const dotName = () => { const n = nx(); if (n.t !== 'id' && n.t !== 'kw') err(n, 'expected a name after "." but found ' + say(n)); return { k: 'lit', v: n.v }; };
    function call() {
      let e;
      if (is('new')) { const L = nx().line; let c = primary(); for (;;) { if (opt('.')) c = { k: 'mem', o: c, p: dotName(), line: L }; else if (opt('[')) { const p = expr(); eat(']'); c = { k: 'mem', o: c, p, line: L }; } else break; } e = { k: 'new', c, a: opt('(') ? args() : [], line: L }; }
      else e = primary();
      for (;;) {
        const t = peek();
        if (is('.')) { nx(); e = { k: 'mem', o: e, p: dotName(), line: t.line }; }
        else if (is('?.')) { nx(); if (opt('(')) e = { k: 'call', f: e, a: args(), opt: true, line: t.line }; else if (opt('[')) { const p = expr(); eat(']'); e = { k: 'mem', o: e, p, opt: true, line: t.line }; } else e = { k: 'mem', o: e, p: dotName(), opt: true, line: t.line }; }
        else if (is('[')) { nx(); const p = expr(); eat(']'); e = { k: 'mem', o: e, p, line: t.line }; }
        else if (is('(')) { nx(); e = { k: 'call', f: e, a: args(), line: t.line }; }
        else break;
      }
      return e;
    }
    function primary() {
      const t = nx(), L = t.line;
      if (t.t === 'num' || t.t === 'str') return { k: 'lit', v: t.v };
      if (t.t === 'tpl') return { k: 'tpl', q: t.q, ex: t.ex.map(([s, l]) => parse(s, true, l)), line: L };
      if (t.t === 'id') return { k: 'id', n: t.v, line: L };
      if (t.t === 'kw') switch (t.v) {
        case 'true': return { k: 'lit', v: true }; case 'false': return { k: 'lit', v: false }; case 'null': return { k: 'lit', v: null };
        case 'this': return { k: 'this' };
        case 'function': { const name = peek().t === 'id' ? nx().v : null; return fnRest(name, L); }
        case 'class': err(t, '"class" is not supported in level code: use functions and objects instead');
      }
      if (t.t === 'p') {
        if (t.v === '(') { const e = expr(); eat(')'); return e; }
        if (t.v === '[') { const el = []; while (!opt(']')) { if (is(',')) { nx(); el.push({ k: 'lit', v: undefined }); continue; } el.push(opt('...') ? { k: 'spread', a: assign() } : assign()); if (!is(']')) eat(','); } return { k: 'arr', el, line: L }; }
        if (t.v === '{') {
          const ps = [];
          while (!opt('}')) {
            if (opt('...')) ps.push({ spread: assign() });
            else { const kt = peek(), key = propKey(); if (is('(')) ps.push({ key, v: fnRest(key.v || null, kt.line) }); else if (opt(':')) ps.push({ key, v: assign() }); else { if (key.c || kt.t !== 'id') err(kt); ps.push({ key, v: { k: 'id', n: key.v, line: kt.line } }); } }
            if (!is('}')) eat(',');
          }
          return { k: 'obj', ps, line: L };
        }
        if (t.v === '/') err(t, 'regular expressions (/.../) are not supported in level code');
      }
      err(t);
    }
    if (asExpr) { const e = expr(); if (peek().t !== 'eof') err(peek()); return e; }
    const b = []; while (peek().t !== 'eof') b.push(stmt()); return { k: 'blk', b };
  }

  const BAD = new Set(['__proto__', 'constructor', 'prototype', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__']);
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const BRK = { s: 'b' }, CNT = { s: 'c' };
  const copyOf = (src) => { const o = {}; for (const k of Object.getOwnPropertyNames(src)) o[k] = src[k]; return Object.freeze(o); };
  const SAFE_MATH = copyOf(Math), SAFE_OBJECT = Object.freeze({ keys: Object.keys, values: Object.values, entries: Object.entries, assign: (t, ...s) => Object.assign(t, ...s), fromEntries: Object.fromEntries });
  const NOWRITE = new Set([Math, Number, String, Boolean, Array, JSON, Map, Set, Object, Error, SAFE_MATH, SAFE_OBJECT]);
  function Scope(up, fn) { this.v = new Map(); this.c = null; this.up = up; this.fn = fn; this.hasSelf = false; this.self = undefined; }

  function run(src, api, opts) {
    const prog = parse(String(src), false), LIMIT = (opts && opts.limit) || 3000000, tooMany = (opts && opts.tooMany) || 'Too many steps: is there an endless loop?';
    let steps = 0, depth = 0, active = false;
    const BUILT = { Math: SAFE_MATH, Number, String, Boolean, Array, Object: SAFE_OBJECT, JSON, Map, Set, Error, parseInt, parseFloat, isNaN, isFinite, Infinity, NaN, undefined: void 0, console: Object.freeze({ log: (...a) => api.log(...a), warn: (...a) => api.log(...a), error: (...a) => api.log(...a) }) };
    const fatal = (m) => { const e = new Error(m); e.mjFatal = true; return e; };
    const tick = () => { if (++steps > LIMIT) throw fatal(tooMany); };
    const atLine = (line, m) => { const e = new Error(line ? 'line ' + line + ': ' + m : m); e.mjLine = !!line; return e; };
    const key = (k, line) => { if (typeof k !== 'symbol') k = String(k); if (BAD.has(k)) throw atLine(line, '"' + k + '" cannot be used in level code'); return k; };
    const G = new Scope(null, true); G.hasSelf = true;
    function lookup(S, n) { for (let s = S; s; s = s.up) if (s.v.has(n)) return s; return null; }
    function getVar(S, n, line, soft) {
      const s = lookup(S, n); if (s) return s.v.get(n);
      if (hasOwn(api, n)) return api[n]; if (hasOwn(BUILT, n)) return BUILT[n];
      if (soft) return undefined; throw atLine(line, n + ' is not defined');
    }
    function setVar(S, n, v, line) {
      const s = lookup(S, n);
      if (s) { if (s.c && s.c.has(n)) throw atLine(line, n + ' is a const and cannot change'); s.v.set(n, v); return v; }
      if (hasOwn(api, n) || hasOwn(BUILT, n)) throw atLine(line, n + ' is built in and cannot be replaced');
      G.v.set(n, v); return v;
    }
    function declare(S, n, v, kind) { let s = S; if (kind === 'var') while (!s.fn) s = s.up; s.v.set(n, v); if (kind === 'const') (s.c || (s.c = new Set())).add(n); else if (s.c) s.c.delete(n); }
    function getThis(S) { for (let s = S; s; s = s.up) if (s.hasSelf) return s.self; return undefined; }
    function bind(p, v, S, kind, line) {
      if (p.pk === 'id') { if (kind) declare(S, p.n, v, kind); else setVar(S, p.n, v, line); return; }
      if (v == null) throw atLine(line, 'cannot unpack ' + v);
      if (p.pk === 'arr') { const a = Array.from(v); p.el.forEach((e, k) => { if (!e) return; if (e.rest) { bind(e.rest, a.slice(k), S, kind, line); return; } let x = a[k]; if (x === undefined && e.def) x = ev(e.def, S); bind(e.p, x, S, kind, line); }); return; }
      const used = [];
      for (const e of p.ps) {
        if (e.rest) { const o = {}; for (const k of Object.keys(v)) if (used.indexOf(k) < 0) o[k] = v[k]; bind(e.rest, o, S, kind, line); continue; }
        const k = key(e.key.c ? ev(e.key.c, S) : e.key.v, line); used.push(k); let x = v[k]; if (x === undefined && e.def) x = ev(e.def, S); bind(e.p, x, S, kind, line);
      }
    }
    function mkFn(f, S) { const fn = function (...a) { return callUser(f, S, this, a, fn); }; return fn; }
    function callUser(f, S, thisv, a, self) {
      if (depth > 160) throw fatal('Too much recursion: a function keeps calling itself');
      const outer = !active; if (outer) { active = true; steps = 0; }
      depth++;
      try {
        const F = new Scope(S, true);
        if (!f.arrow) { F.hasSelf = true; F.self = thisv; F.v.set('arguments', a); if (f.name) F.v.set(f.name, self); }
        f.ps.forEach((q, k) => { let v = q.rest ? a.slice(k) : a[k]; if (v === undefined && q.def) v = ev(q.def, F); bind(q.p, v, F, 'let', f.line); });
        const r = execList(f.body.b, F);
        return r && r.s === 'r' ? r.v : undefined;
      } finally { depth--; if (outer) active = false; }
    }
    function execList(list, S) {
      for (const s of list) if (s.k === 'fdecl') declare(S, s.name, mkFn(s.f, S), 'let');
      for (const s of list) { const r = exec(s, S); if (r) return r; }
      return null;
    }
    const loopBody = (r) => (r === CNT ? null : r);
    function exec(s, S) {
      tick();
      try { return exec0(s, S); } catch (e) { if (e && typeof e === 'object' && e instanceof Error && !e.mjLine && s.line) { e.message = 'line ' + s.line + ': ' + e.message; e.mjLine = true; } throw e; }
    }
    function exec0(s, S) {
      switch (s.k) {
        case 'expr': ev(s.e, S); return null;
        case 'decl': for (const d of s.ds) bind(d.id, d.init ? ev(d.init, S) : undefined, S, s.kind, s.line); return null;
        case 'fdecl': case 'nop': return null;
        case 'blk': return execList(s.b, new Scope(S, false));
        case 'if': return ev(s.c, S) ? exec(s.a, S) : s.e ? exec(s.e, S) : null;
        case 'while': while (ev(s.c, S)) { const r = loopBody(exec(s.b, S)); if (r) { if (r === BRK) break; return r; } } return null;
        case 'do': do { const r = loopBody(exec(s.b, S)); if (r) { if (r === BRK) break; return r; } } while (ev(s.c, S)); return null;
        case 'for': {
          let L = new Scope(S, false); if (s.init) exec(s.init, L);
          const lets = s.init && s.init.k === 'decl' && s.init.kind !== 'var' ? Array.from(L.v.keys()) : null;
          for (;;) {
            tick();
            if (s.c && !ev(s.c, L)) break;
            const r = loopBody(exec(s.b, L)); if (r) { if (r === BRK) break; return r; }
            if (lets) { const N = new Scope(S, false); for (const k of lets) N.v.set(k, L.v.get(k)); N.c = L.c; L = N; }
            if (s.u) ev(s.u, L);
          }
          return null;
        }
        case 'forof': case 'forin': {
          const o = ev(s.rhs, S); if (o == null) throw atLine(s.line, 'cannot loop over ' + o);
          for (const x of s.k === 'forof' ? o : Object.keys(o)) { const L = new Scope(S, false); bind(s.p, x, L, s.kind, s.line); const r = loopBody(exec(s.b, L)); if (r) { if (r === BRK) break; return r; } }
          return null;
        }
        case 'break': return BRK;
        case 'continue': return CNT;
        case 'ret': return { s: 'r', v: s.a ? ev(s.a, S) : undefined };
        case 'throw': { const v = ev(s.a, S); if (v instanceof Error) v.mjLine = true; throw v; }
        case 'try': {
          let r = null;
          try { r = execList(s.b.b, new Scope(S, false)); }
          catch (e) { if (!s.h || (e && e.mjFatal)) throw e; const C = new Scope(S, false); if (s.p) bind(s.p, e, C, 'let', s.line); r = execList(s.h.b, C); }
          finally { if (s.f) { const fr = execList(s.f.b, new Scope(S, false)); if (fr) r = fr; } }
          return r;
        }
        case 'switch': {
          const d = ev(s.d, S), C = new Scope(S, false); let on = false;
          for (let pass = 0; pass < 2 && !on; pass++) for (const c of s.cs) {
            if (!on && (pass === 0 ? c.test && ev(c.test, C) === d : !c.test)) on = true;
            if (on) for (const st of c.b) { const r = exec(st, C); if (r) return r === BRK ? null : r; }
          }
          return null;
        }
      }
      throw atLine(s.line, 'this statement is not supported');
    }
    function ref(e, S) { if (e.k === 'id') return { n: e.n }; const o = ev(e.o, S); if (o == null) throw atLine(e.line, 'cannot change a property of ' + o); return { o, k: key(ev(e.p, S), e.line) }; }
    function rget(r, S, line) { return r.n != null ? getVar(S, r.n, line) : r.o[r.k]; }
    function rput(r, v, S, line) { if (r.n != null) return setVar(S, r.n, v, line); if (NOWRITE.has(r.o)) throw atLine(line, 'built-in objects cannot be changed'); r.o[r.k] = v; return v; }
    function evArgs(list, S) { const a = []; for (const x of list) { if (x.k === 'spread') a.push(...ev(x.a, S)); else a.push(ev(x, S)); } return a; }
    const describe = (e) => (e.k === 'id' ? e.n : e.k === 'mem' && e.p.k === 'lit' ? describe(e.o) + '.' + e.p.v : 'that');
    function binop(op, a, b) {
      switch (op) {
        case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b; case '%': return a % b; case '**': return Math.pow(a, b);
        case '==': return a == b; case '!=': return a != b; case '===': return a === b; case '!==': return a !== b; // eslint-disable-line eqeqeq
        case '<': return a < b; case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b;
        case '<<': return a << b; case '>>': return a >> b; case '>>>': return a >>> b; case '&': return a & b; case '|': return a | b; case '^': return a ^ b;
        case 'in': return key(a) in Object(b); case 'instanceof': return a instanceof b;
      }
    }
    function ev(e, S) {
      switch (e.k) {
        case 'lit': return e.v;
        case 'id': return getVar(S, e.n, e.line);
        case 'this': return getThis(S);
        case 'tpl': { let s = e.q[0]; for (let k = 0; k < e.ex.length; k++) s += String(ev(e.ex[k], S)) + e.q[k + 1]; return s; }
        case 'arr': { const a = []; for (const x of e.el) { if (x.k === 'spread') a.push(...ev(x.a, S)); else a.push(ev(x, S)); } return a; }
        case 'obj': { const o = {}; for (const p of e.ps) { if (hasOwn(p, 'spread')) { Object.assign(o, ev(p.spread, S)); continue; } o[key(p.key.c ? ev(p.key.c, S) : p.key.v, e.line)] = ev(p.v, S); } return o; }
        case 'fn': return mkFn(e, S);
        case 'seq': { let v; for (const x of e.s) v = ev(x, S); return v; }
        case 'cond': return ev(e.c, S) ? ev(e.a, S) : ev(e.b, S);
        case 'log': { const l = ev(e.l, S); if (e.op === '&&') return l ? ev(e.r, S) : l; if (e.op === '||') return l || ev(e.r, S); return l != null ? l : ev(e.r, S); }
        case 'bin': return binop(e.op, ev(e.l, S), ev(e.r, S));
        case 'un': {
          if (e.op === 'typeof') return typeof (e.a.k === 'id' ? getVar(S, e.a.n, e.line, true) : ev(e.a, S));
          if (e.op === 'delete') { if (e.a.k !== 'mem') return true; const o = ev(e.a.o, S); if (NOWRITE.has(o)) throw atLine(e.line, 'built-in objects cannot be changed'); return delete o[key(ev(e.a.p, S), e.line)]; }
          const v = ev(e.a, S); return e.op === '!' ? !v : e.op === '-' ? -v : e.op === '+' ? +v : e.op === '~' ? ~v : undefined;
        }
        case 'upd': { const r = ref(e.a, S), old = +rget(r, S, e.line), nv = e.op === '++' ? old + 1 : old - 1; rput(r, nv, S, e.line); return e.pre ? nv : old; }
        case 'asg': {
          const r = ref(e.l, S);
          if (e.op === '=') return rput(r, ev(e.r, S), S, e.line);
          const cur = rget(r, S, e.line);
          if (e.op === '&&=') return cur ? rput(r, ev(e.r, S), S, e.line) : cur;
          if (e.op === '||=') return cur || rput(r, ev(e.r, S), S, e.line);
          if (e.op === '??=') return cur != null ? cur : rput(r, ev(e.r, S), S, e.line);
          return rput(r, binop(e.op.slice(0, -1), cur, ev(e.r, S)), S, e.line);
        }
        case 'mem': { const o = ev(e.o, S); if (o == null) { if (e.opt) return undefined; throw atLine(e.line, 'cannot read ' + JSON.stringify(String(ev(e.p, S))) + ' of ' + o + ' (' + describe(e.o) + ')'); } return o[key(ev(e.p, S), e.line)]; }
        case 'call': {
          let f, th;
          if (e.f.k === 'mem') { th = ev(e.f.o, S); if (th == null) { if (e.f.opt) return undefined; throw atLine(e.line, 'cannot call ' + describe(e.f) + ': ' + describe(e.f.o) + ' is ' + th); } f = th[key(ev(e.f.p, S), e.line)]; }
          else f = ev(e.f, S);
          if (f == null && e.opt) return undefined;
          if (typeof f !== 'function') throw atLine(e.line, describe(e.f) + ' is not a function');
          const a = evArgs(e.a, S); tick(); return f.apply(th, a);
        }
        case 'new': { const f = ev(e.c, S); if (typeof f !== 'function') throw atLine(e.line, describe(e.c) + ' cannot be used with new'); return Reflect.construct(f, evArgs(e.a, S)); }
      }
      throw atLine(e.line, 'this is not supported in level code');
    }
    active = true; steps = 0;
    try { execList(prog.b, G); } finally { active = false; }
    return true;
  }
  return { run, parse };
})();

// ================= level maker zoom: + / − buttons, Ctrl + mouse wheel, + and − keys, or a two-finger pinch =================
let edZoom = 1, lastFit = null, zoomApplied = false, edPinch = null;
const edPtr = new Map(), ZOOMS = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 2];
function edView() { if (lastFit) onResize(lastFit); } // the zoom only applies while the editor is open
function edSetZoom(z, clientX, clientY) {
  z = clamp(Math.round(z * 100) / 100, 0.5, 2); if (!lastFit || !ED || state !== 'edit' || Math.abs(z - edZoom) < 0.005) return;
  const r = cv.getBoundingClientRect(), fx = clientX == null ? 0.5 : clamp((clientX - r.left) / Math.max(1, r.width), 0, 1), fy = clientY == null ? 0.5 : clamp((clientY - r.top) / Math.max(1, r.height), 0, 1);
  const wx = camX + fx * VW, wy = camY + fy * VH; edZoom = z; edView();
  camX = edClampX(wx - fx * VW); camY = edClampY(wy - fy * VH); edZoomLbl();
}
function edZoomStep(d) { let k = 0; ZOOMS.forEach((v, i) => { if (Math.abs(v - edZoom) < Math.abs(ZOOMS[k] - edZoom)) k = i; }); edSetZoom(ZOOMS[clamp(k + d, 0, ZOOMS.length - 1)]); sfx('select'); }
function edZoomLbl() { $('edZv').textContent = Math.round(edZoom * 100) + '%'; }
function edGesture() { // a second finger turns the touch into a pinch: undo the stroke the first finger started
  if (edP && edP.paint) { const u = ED.undo.pop(); if (u) { const d = ED.doc; ED.grid = u.g; d.w = u.w; d.e = u.e; d.s = u.s; d.goal = u.goal; if (u.cs) d.cs = u.cs; edRebuild(); } }
  if (edP && edP.area) { ED.sel = null; edLabels(); }
  edP = null; const [a, b] = Array.from(edPtr.values());
  edPinch = { d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z0: edZoom, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
}
function edPinchMove() {
  const [a, b] = Array.from(edPtr.values()); if (!b) return;
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; edSetZoom(edPinch.z0 * (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1) / edPinch.d0, m[0], m[1]);
  const k = VW / Math.max(1, cv.getBoundingClientRect().width); camX = edClampX(camX - (m[0] - edPinch.m[0]) * k); camY = edClampY(camY - (m[1] - edPinch.m[1]) * k); edPinch.m = m;
}
function edPtrUp(e) {
  edPtr.delete(e.pointerId);
  if (edPinch) { if (edPtr.size < 2) edPinch = null; return; }
  if (edP && e.pointerId === edP.id) edUp(e.clientX, e.clientY);
}
cv.addEventListener('contextmenu', (e) => { if (state === 'edit') e.preventDefault(); });
onTap($('edZi'), () => edZoomStep(1)); onTap($('edZo'), () => edZoomStep(-1));

// ================= sprite maker (level maker): draw your own sprites, animate them, pick when they animate and what they are =================
SOLID[18] = 1; // grid code 18: the cell under a Solid-block sprite (drawn by the sprite, not the tile atlas)
PAGES.push('My sprites');
const SP_PAL = ['', '#2b1d3c', '#ffffff', '#ff5a6e', '#ffa13a', '#ffd65a', '#8ee55a', '#2c7f22', '#4aa8ff', '#1f5fb0', '#a07bff', '#ff6fb5', '#8a5a3a', '#ffcf9a', '#9aa6c8', '#2fc7b5'];
const SP_TYPES = [['deco', 'Decoration', 'Decoration: just for looks, Wren walks past it.'], ['solid', 'Solid block', 'Solid block: Wren stands on it and bumps into it, like a Block.'], ['enemy', 'Enemy', 'Enemy: walks back and forth. Stomp it from above; touching its sides hurts.'], ['hazard', 'Hazard', 'Hazard: hurts Wren on touch, like thorn spikes.'], ['pickup', 'Pickup', 'Pickup: Wren collects it for 100 points.'], ['bounce', 'Bouncy', 'Bouncy: land on it to bounce up high, like a spring.']];
const SP_WHEN = [['always', 'Always'], ['near', 'When Wren is near'], ['touch', 'When touched'], ['jump', 'When Wren jumps'], ['never', 'Never (stays still)']];
const SP_FPS = [[2, 'Slow'], [5, 'Normal'], [10, 'Fast']];
const SPC = new Map();
function spFrame(f) { // one 16×16 frame (a string of palette digits) -> a cached canvas
  let c = SPC.get(f); if (c) return c; if (SPC.size > 240) SPC.clear();
  c = mkCanvas(16, 16); const g = c.getContext('2d');
  for (let k = 0; k < 256; k++) { const v = parseInt(f[k], 16); if (v) { g.fillStyle = SP_PAL[v]; g.fillRect(k & 15, k >> 4, 1, 1); } }
  SPC.set(f, c); return c;
}
function spDefault(n) { // a new sprite starts as a little slime that squashes and blinks, so its animation shows at once
  const fr = (y0, ry, eye, blink) => { let s = ''; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const dx = (x - 7.5) / 7, dy = (y - y0) / ry, r = dx * dx + dy * dy; let v = 0; if (r <= 1 && y <= 15) { v = r > 0.7 ? 1 : 6; if ((x === 5 || x === 10) && (y === eye || (!blink && y === eye + 1))) v = 1; else if (v === 6 && y < y0 - ry * 0.35 && x > 3 && x < 7) v = 2; } s += v.toString(16); } return s; };
  return { n: tr('Sprite') + ' ' + n, t: 'deco', a: 'always', s: 5, f: [fr(10.5, 5.5, 9, false), fr(11.6, 4.6, 10, true)] };
}
function validSp(a) {
  return (Array.isArray(a) ? a : []).slice(0, 8).map((s, k) => {
    if (!s || typeof s !== 'object') return spDefault(k + 1);
    const f = (Array.isArray(s.f) ? s.f : []).filter((x) => typeof x === 'string' && /^[0-9a-f]{256}$/.test(x)).slice(0, 4);
    return { n: String(s.n || 'Sprite').slice(0, 16), t: SP_TYPES.some((q) => q[0] === s.t) ? s.t : 'deco', a: SP_WHEN.some((q) => q[0] === s.a) ? s.a : 'always', s: SP_FPS.some((q) => q[0] === s.s) ? s.s : 5, f: f.length ? f : spDefault(k + 1).f };
  });
}
function validCs(a, w, n) { const ok2 = (v, b) => Number.isInteger(v) && v >= 0 && v < b; return (Array.isArray(a) ? a : []).filter((q) => Array.isArray(q) && ok2(q[0], n) && ok2(q[1], w) && ok2(q[2], ROWS)).slice(0, 400).map((q) => [q[0], q[1], q[2]]); }
function edTools() { // the fixed tools plus a tool for every sprite of this level (page 5, "My sprites")
  const out = TOOLS.slice(); if (ED && ED.doc.sp) ED.doc.sp.forEach((s, k) => out.push(['sp' + k, s.n, 'cs', 4]));
  out.push(['spnew', 'Sprite maker', null, 4]); return out;
}
function paintSpTool(g, id) {
  if (id === 'spnew') { g.fillStyle = '#2b1d3c'; g.fillRect(2, 2, 22, 22); for (let k = 0; k < 16; k++) { g.fillStyle = SP_PAL[[6, 5, 3, 8][(k + (k >> 2)) % 4]]; g.fillRect(4 + (k & 3) * 4, 4 + (k >> 2) * 4, 3, 3); } g.fillStyle = '#ffffff'; g.fillRect(17, 10, 8, 3); g.fillRect(19.5, 7.5, 3, 8); return true; }
  const sp = ED && ED.doc.sp && /^sp\d$/.test(id) ? ED.doc.sp[+id.slice(2)] : null; if (!sp) return false;
  g.drawImage(spFrame(sp.f[0]), 1, 1, 24, 24); return true;
}
// sprites in play: what each type does, and when its animation runs
function updCS(dt) {
  if (!lv.cs.length) return;
  const p = pl, top = p.y - p.h;
  for (const q of lv.cs) {
    const sp = lv.csp[q.k]; if (!sp) continue;
    if (!q.alive) { if (q.dead > 0) q.dead -= dt; continue; }
    if (q.sq > 0) q.sq = Math.max(0, q.sq - dt * 3);
    if (sp.t === 'enemy') { // patrols, turning at walls, ledges and two and a half tiles from home
      const nx = q.x + q.dir * 55 * dt, fc = Math.floor((nx + q.dir * 12) / T), fr = Math.floor((q.y - 6) / T), bl = Math.floor((q.y + 4) / T), kb = tk(fc, bl);
      if (Math.abs(nx - q.x0) > 2.5 * T || SOLID[tk(fc, fr)] || (!SOLID[kb] && kb !== 3)) q.dir = -q.dir; else q.x = nx;
    }
    const hit = Math.abs(q.x - p.x) < 13 + p.hw && p.y > q.y - 28 && top < q.y - 2, near = Math.abs(q.x - p.x) < 3.5 * T && Math.abs(q.y - p.y) < 3.5 * T;
    if (hit && sp.a === 'touch' && q.play <= 0) q.play = Math.max(0.4, sp.f.length / sp.s);
    if (q.play > 0) q.play -= dt;
    const anim = sp.a === 'always' || (sp.a === 'near' && near) || (sp.a === 'jump' && !p.onGround) || (sp.a === 'touch' && q.play > 0);
    q.at = anim ? q.at + dt : 0;
    if (!hit || state !== 'play' || !pl.visible) continue;
    if (sp.t === 'enemy') {
      if (stompable(null, q.y - 30)) { q.alive = false; q.dead = 0.45; p.vy = inp.jump ? -760 : -520; p.jumping = inp.jump; score += 50; enemiesStomped++; sfx('zap'); buzz(30); burst(q.x, q.y - 16, 12, ['#ffffff', '#ffe08a', '#c9b6ff'], 220, 0.5); }
      else hurt(q.x);
    } else if (sp.t === 'hazard') hurt(q.x);
    else if (sp.t === 'pickup') { q.alive = false; q.dead = 0.35; score += 100; sfx('coin'); burst(q.x, q.y - 16, 10, ['#ffe066', '#ffffff', SP_PAL[5]], 170, 0.45, 200, 3); }
    else if (sp.t === 'bounce' && p.vy > 0 && p.prevY <= q.y - 18) { p.vy = -JUMPV * 1.45; p.onGround = false; p.jumping = false; q.sq = 1; q.play = Math.max(q.play, 0.4); sfx('jump'); burst(q.x, q.y - 8, 8, ['#ffffff', '#7ff6e8'], 160, 0.4, 300, 2); }
  }
}
function drawCS(cx, cy) {
  if (!lv.cs.length) return;
  for (const q of lv.cs) {
    const sp = lv.csp[q.k]; if (!sp || (!q.alive && q.dead <= 0)) continue;
    const bob = sp.t === 'pickup' ? Math.round(Math.sin(gameTime * 3 + q.x * 0.05) * 3) : 0, x = Math.round(q.x - cx), y = Math.round(q.y - cy) + bob; if (x < -40 || x > VW + 40 || y < -40 || y > VH + 60) continue;
    const fi = sp.f.length > 1 && q.at > 0 ? Math.floor(q.at * sp.s) % sp.f.length : 0, im = spFrame(sp.f[fi]);
    const sq = q.sq > 0 ? Math.sin(q.sq * Math.PI) * 0.35 : 0, w = Math.round(32 * (1 + sq)), h = Math.round(32 * (1 - sq));
    bx.globalAlpha = q.alive ? 1 : clamp(q.dead / 0.45, 0, 1);
    if (sp.t !== 'deco' && sp.t !== 'solid') bx.drawImage(shadowC, x - 14, y - 4 - bob, 28, 8);
    if (sp.t === 'enemy' && q.dir > 0) { bx.save(); bx.translate(x, 0); bx.scale(-1, 1); bx.drawImage(im, -w / 2, y - h, w, h); bx.restore(); } else bx.drawImage(im, x - w / 2, y - h, w, h);
    if (sp.t === 'pickup' && q.alive && Math.floor(gameTime * 3 + q.x) % 4 === 0) { bx.fillStyle = '#ffffff'; bx.fillRect(x + 8, y - 26, 3, 3); }
    if (state === 'edit') { bx.globalAlpha = 0.85; bx.fillStyle = { solid: '#ffd65a', enemy: '#ff5a6e', hazard: '#ff8a3a', pickup: '#8ee55a', bounce: '#7ff6e8' }[sp.t] || 'rgba(255,255,255,0.5)'; bx.fillRect(x - 16, y - 2, 32, 2); }
    bx.globalAlpha = 1;
  }
}
// the sprite maker screen
let SPE = null, spArm = '';
function openSprites(k) {
  const d = ED.doc; d.sp = d.sp || []; d.cs = d.cs || [];
  if (k < 0 || !d.sp[k]) { if (d.sp.length >= 8) { k = d.sp.length - 1; toast(tr('A level holds up to 8 sprites.'), 2); } else { d.sp.push(spDefault(d.sp.length + 1)); k = d.sp.length - 1; ED.dirty = true; } }
  SPE = { k, fr: 0, col: 1, down: false, t: 0 }; spArm = ''; leaveEditor(); state = 'sprites'; showOv('sprOv'); renderSprites(); sfx('select');
}
function closeSprites() { if (!SPE) return; if (ED.doc.sp[SPE.k]) { ED.tool = 'sp' + SPE.k; ED.page = 4; } SPE = null; resumeEditor(); toast(tr('Pick your sprite on the "My sprites" page and tap the level to place it.'), 2.6); }
function spCur() { return ED.doc.sp[SPE.k]; }
function choiceRow(el, list, cur, pick) {
  el.innerHTML = '';
  for (const [v, label] of list) { const b = document.createElement('button'); b.textContent = label; b.setAttribute('aria-pressed', v === cur); onTap(b, () => { pick(v); ED.dirty = true; sfx('select'); renderSprites(); }); el.appendChild(b); }
}
function renderSprites() {
  const d = ED.doc, sp = spCur(); if (!sp) return;
  const L = $('spList'); L.innerHTML = '';
  d.sp.forEach((s, k) => { const b = document.createElement('button'), c = mkCanvas(26, 26), g = c.getContext('2d'); b.className = 'tool'; b.setAttribute('aria-pressed', k === SPE.k); g.imageSmoothingEnabled = false; g.drawImage(spFrame(s.f[0]), 1, 1, 24, 24); b.append(c, document.createTextNode(s.n)); onTap(b, () => { SPE.k = k; SPE.fr = 0; spArm = ''; renderSprites(); sfx('select'); }); L.appendChild(b); });
  if (d.sp.length < 8) { const b = document.createElement('button'), c = mkCanvas(26, 26); b.className = 'tool nav'; paintSpTool(c.getContext('2d'), 'spnew'); b.append(c, document.createTextNode(tr('+ New sprite'))); onTap(b, () => { d.sp.push(spDefault(d.sp.length + 1)); SPE.k = d.sp.length - 1; SPE.fr = 0; ED.dirty = true; renderSprites(); sfx('pickup'); }); L.appendChild(b); }
  const pal = $('spPal'); pal.innerHTML = '';
  SP_PAL.forEach((col, i) => { const b = document.createElement('button'); b.className = 'spc' + (i ? '' : ' er'); if (i) b.style.background = col; b.setAttribute('aria-pressed', SPE.col === i); b.setAttribute('aria-label', i ? trf('Colour {0}', i) : tr('Eraser')); onTap(b, () => { SPE.col = i; renderSprites(); }); pal.appendChild(b); });
  const F = $('spFrames'); F.innerHTML = '';
  sp.f.forEach((f, i) => { const b = document.createElement('button'), c = mkCanvas(26, 26), g = c.getContext('2d'); b.className = 'tool'; b.setAttribute('aria-pressed', i === SPE.fr); g.imageSmoothingEnabled = false; g.drawImage(spFrame(f), 1, 1, 24, 24); b.append(c, document.createTextNode(trf('Frame {0}', i + 1))); onTap(b, () => { SPE.fr = i; renderSprites(); sfx('select'); }); F.appendChild(b); });
  const fb = (label, cls, on, fn) => { const b = document.createElement('button'); b.className = 'btn sm ' + cls; b.textContent = tr(label); b.disabled = !on; onTap(b, () => { fn(); ED.dirty = true; renderSprites(); sfx('select'); }); F.appendChild(b); };
  fb('+ Frame', 'c-green', sp.f.length < 4, () => { sp.f.splice(SPE.fr + 1, 0, sp.f[SPE.fr]); SPE.fr++; });
  fb('Clear frame', 'c-orange', true, () => { sp.f[SPE.fr] = '0'.repeat(256); });
  fb('Delete frame', 'c-red', sp.f.length > 1, () => { sp.f.splice(SPE.fr, 1); SPE.fr = Math.max(0, SPE.fr - 1); });
  choiceRow($('spFps'), SP_FPS, sp.s, (v) => { sp.s = v; });
  choiceRow($('spWhen'), SP_WHEN, sp.a, (v) => { sp.a = v; });
  choiceRow($('spType'), SP_TYPES, sp.t, (v) => { sp.t = v; });
  $('spTypeHelp').textContent = tr(SP_TYPES.find((q) => q[0] === sp.t)[2]);
  if (document.activeElement !== $('spName')) $('spName').value = sp.n;
  setBtn($('spDel'), 'trash', spArm === 'del' + SPE.k ? 'Tap again to delete it' : 'Delete this sprite');
  drawSpEdit();
}
function drawSpEdit() {
  const c = $('spCv'), g = c.getContext('2d'), sp = spCur(); if (!sp) return; g.imageSmoothingEnabled = false;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.fillStyle = (x + y) & 1 ? '#efe3c8' : '#fff4dc'; g.fillRect(x * 16, y * 16, 16, 16); }
  if (SPE.fr > 0) { g.globalAlpha = 0.25; g.drawImage(spFrame(sp.f[SPE.fr - 1]), 0, 0, 256, 256); g.globalAlpha = 1; } // onion skin: the frame before
  g.drawImage(spFrame(sp.f[SPE.fr]), 0, 0, 256, 256);
  g.fillStyle = 'rgba(43,29,60,0.22)'; for (let k = 1; k < 16; k++) { g.fillRect(k * 16, 0, 1, 256); g.fillRect(0, k * 16, 256, 1); }
  g.fillStyle = 'rgba(43,29,60,0.5)'; g.fillRect(128, 0, 1, 256); g.fillRect(0, 128, 256, 1);
}
function spPaint(clientX, clientY) {
  const r = $('spCv').getBoundingClientRect(), x = Math.floor((clientX - r.left) / Math.max(1, r.width) * 16), y = Math.floor((clientY - r.top) / Math.max(1, r.height) * 16);
  if (x < 0 || y < 0 || x > 15 || y > 15) return; const sp = spCur(), f = sp.f[SPE.fr], k = y * 16 + x, ch = SPE.col.toString(16);
  if (f[k] === ch) return; sp.f[SPE.fr] = f.slice(0, k) + ch + f.slice(k + 1); ED.dirty = true; drawSpEdit();
}
function spTick(dt) { // the animated preview, cycling the frames at the chosen speed
  if (!SPE || !spCur()) return; SPE.t += dt; const sp = spCur(), c = $('spPrev'), g = c.getContext('2d');
  g.imageSmoothingEnabled = false; g.clearRect(0, 0, 64, 64); g.drawImage(spFrame(sp.f[Math.floor(SPE.t * sp.s) % sp.f.length]), 0, 0, 64, 64);
}
{
  const cvs = $('spCv'); let spMouse = false;
  const end = () => { if (SPE && SPE.down) { SPE.down = false; renderSprites(); } spMouse = false; };
  cvs.addEventListener('pointerdown', (e) => { if (!SPE) return; e.preventDefault(); spMouse = e.pointerType !== 'touch'; SPE.down = true; spPaint(e.clientX, e.clientY); });
  window.addEventListener('pointermove', (e) => { if (SPE && SPE.down && (spMouse || e.pointerType === 'touch')) spPaint(e.clientX, e.clientY); });
  window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  cvs.addEventListener('touchstart', (e) => { if (!SPE) return; touchedEver = true; if (e.cancelable) e.preventDefault(); SPE.down = true; for (const t of e.changedTouches) spPaint(t.clientX, t.clientY); }, { passive: false });
  cvs.addEventListener('touchmove', (e) => { if (!SPE || !SPE.down) return; if (e.cancelable) e.preventDefault(); for (const t of e.changedTouches) spPaint(t.clientX, t.clientY); }, { passive: false });
  cvs.addEventListener('touchend', end); cvs.addEventListener('touchcancel', end);
  $('spName').addEventListener('input', () => { const sp = SPE && spCur(); if (!sp) return; sp.n = $('spName').value.replace(/[\r\n]/g, '').slice(0, 16) || tr('Sprite'); ED.dirty = true; });
  $('spName').addEventListener('change', () => { if (SPE) renderSprites(); });
  onTap($('spDone'), closeSprites);
  onTap($('spDel'), () => {
    if (!SPE) return; const k = SPE.k, d = ED.doc;
    if (spArm !== 'del' + k) { spArm = 'del' + k; renderSprites(); return; }
    spArm = ''; d.sp.splice(k, 1); d.cs = (d.cs || []).filter((q) => q[0] !== k).map((q) => (q[0] > k ? [q[0] - 1, q[1], q[2]] : q)); ED.dirty = true; sfx('whoosh');
    if (!d.sp.length) { SPE = null; resumeEditor(); return; }
    SPE.k = Math.max(0, k - 1); SPE.fr = 0; renderSprites();
  });
}

// ================= Music maker: a resizable canvas, and a song for every level-maker level =================
let MU_CTX = null, LS = null;
function muResize(S, Pn, quiet) { // keeps every note that still fits on the new canvas
  const g = new Uint8Array(S * Pn);
  for (let s = 0; s < Math.min(S, MU_STEPS); s++) for (let p = 0; p < Math.min(Pn, MU_P); p++) g[s * Pn + p] = MU.g[s * MU_P + p];
  MU_STEPS = S; MU_P = Pn; MU.g = g; MU.T = new Float64Array(S).fill(-1); MU.step %= S; MU.page = 0; MU.L = null;
  if (!quiet) { MU.dirty = true; renderMuPal(); }
}
const muPack = () => ({ s: MU_STEPS, p: MU_P, b: MU.bpm, g: muEnc() });
function validMu(m) { return m && typeof m === 'object' && MU_LENS.includes(m.s) && MU_ROWS.includes(m.p) && MU_TEMPOS.includes(m.b) && typeof m.g === 'string' && m.g.length === m.s * m.p && /^[0-<]*$/.test(m.g) && /[1-<]/.test(m.g) ? { s: m.s, p: m.p, b: m.b, g: m.g } : undefined; }
function muUnpack(m) { const v = validMu(m); muResize(v ? v.s : 16, v ? v.p : 8, true); if (v) muDec(v.g); else MU.g.fill(0); MU.bpm = v ? v.b : 120; }
function edMusic() { MU_CTX = { song: muPack() }; muUnpack(ED.doc.mu); leaveEditor(); showMusic(); }
function lsStart(m) { // the level's own song replaces the world music while the level is played
  lsStop(); const v = validMu(m); if (!v || !M) return;
  const g = new Uint8Array(v.s * v.p); for (let k = 0; k < g.length; k++) g[k] = v.g.charCodeAt(k) - 48;
  LS = { g, S: v.s, P: v.p, bpm: v.b, step: 0, next: 0 }; if (audioOn) try { M.fade(0, 0.5); } catch (e) { /* ignore */ }
}
function lsStop() { if (!LS) return; LS = null; if (M && audioOn) try { M.fade(TUNE.music ? 1 : 0, 0.6); } catch (e) { /* ignore */ } }
function lsTick() {
  if (!LS || !M || !M.ctx || !audioOn) return; const C = M.ctx, spb = 15 / LS.bpm; if (LS.next < C.currentTime) LS.next = C.currentTime + 0.05;
  while (LS.next < C.currentTime + 0.12) { const s = LS.step; for (let p = 0; p < LS.P; p++) { const v = LS.g[s * LS.P + p]; if (v) muVoice(v - 1, p, LS.next); } LS.next += spb; LS.step = (s + 1) % LS.S; }
}
onTap($('edMu'), () => { if (ED) edMusic(); });

// ================= title screen: Play triangle, Level editor (wrench and hammer), Skin, Settings cog =================
TMENU.add('lvlmenu');
let MK = 'edit', shopFrom = '', skinIconOk = false, swUsed = false, htmlUrl = null, quitDone = false;
const MK_TEXT = { make: ['Make a level', 'Pick a world for your new level. Tap the level to build, then press Play to try it.'], edit: ['Edit a level', 'Edit one of your saved levels, or any story level. Save keeps up to 6 levels. Put a Spring under a Block and you can bounce up through that Block.'], play: ['Play a level', 'Play the levels you made and saved.'] };
function drawSkinIcon() { const c = $('tSkinCv'), im = IMG[heroFrames()[0]]; if (!ok(im)) return; drawLook(c); skinIconOk = true; }
function htmlLink() { if (htmlUrl) return; try { htmlUrl = URL.createObjectURL(new Blob([cleanSource()], { type: 'text/html' })); $('tHtml').href = htmlUrl; } catch (e) { htmlUrl = null; } }
function copyText(s) { // a framed page may refuse downloads; the copy still works during the tap
  let okc = false; const tx = document.createElement('textarea'); tx.value = s; tx.setAttribute('readonly', ''); tx.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;opacity:0';
  document.body.appendChild(tx); try { tx.focus(); tx.select(); tx.setSelectionRange(0, s.length); okc = document.execCommand('copy'); } catch (e) { okc = false; } tx.remove();
  if (!okc && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(() => { $('tHtmlMsg').textContent = tr('Copied! If no download starts, paste it into a text file named wren.html and host it on a static server.'); }).catch(() => { /* clipboard refused */ });
  return okc;
}
{
  const a = $('tHtml');
  a.addEventListener('click', (e) => {
    e.stopPropagation(); startAudio(); htmlLink(); if (!htmlUrl) e.preventDefault();
    const copied = P.framed ? copyText(cleanSource()) : false, m = $('tHtmlMsg');
    m.textContent = tr(copied ? 'Copied! If no download starts, paste it into a text file named wren.html and host it on a static server.' : P.framed ? 'Downloading wren.html. If nothing downloads, open the game on its own page and click again.' : 'Downloading wren.html: host it on any static server (it still connects to Maincloud).');
    m.hidden = false; sfx('levelup'); dlInfo = { tried: !!htmlUrl, copied, framed: P.framed, from: 'title-text' };
  });
  a.addEventListener('touchstart', (e) => { e.stopPropagation(); touchedEver = true; }, { passive: true });
  a.addEventListener('pointerdown', (e) => e.stopPropagation());
}
function showQuitPage() { // the end: the creator's icon on #eeeeee, nothing else, no way back
  if (quitDone) return; saveGame(); quitDone = true; state = 'quitpage'; MU.play = false; LS = null;
  try { if (M && audioOn && M.ctx) M.ctx.suspend(); } catch (e) { /* ignore */ }
  for (const el of Array.from(document.body.children)) if (el.tagName !== 'SCRIPT') el.style.setProperty('display', 'none', 'important');
  const q = document.createElement('div'), im = new Image(); q.id = 'quitPg'; q.style.cssText = 'position:fixed;inset:0;background:#eeeeee;display:flex;align-items:center;justify-content:center;z-index:2147483647'; im.alt = ''; im.width = 64; im.height = 75; im.draggable = false; im.src = QUIT_ICON; q.appendChild(im); document.body.appendChild(q);
  document.documentElement.style.background = '#eeeeee'; document.body.style.background = '#eeeeee';
  const stop = (e) => { e.stopImmediatePropagation(); if (e.cancelable && e.type !== 'keyup') e.preventDefault(); };
  for (const t of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend', 'click', 'dblclick', 'wheel', 'contextmenu']) window.addEventListener(t, stop, { capture: true, passive: false });
}
function secondWind() { // paid extra: once per run, carry on from the level where the last life went out
  if (!owned.has('second_wind') || swUsed || state !== 'over') return; swUsed = true; lives = 3; sfx('levelup');
  if (runMode === 'endless' && INF) startInf(INF.n); else startLevel(li, 'story', true);
  toast(tr('Second wind! Three more lives, right where you were.'), 2.4);
}
function swSync() {
  $('ovSw').hidden = !owned.has('second_wind') || swUsed || runMode === 'trial' || runMode === 'custom';
  const sw = saleOf('second_wind'); $('buySw').hidden = !sw || owned.has('second_wind');
  if (sw) setBtn($('buySw'), 'star', tr('Unlock Second wind') + (salePrice(sw) != null ? ' · ' + salePrice(sw) + ' coins' : ''));
}
onTap($('tEdit'), () => { startAudio(); showTitle('lvlOv'); });
onTap($('tSkin'), () => { startAudio(); showShop('title'); });
onTap($('lvBack'), () => showTitle());
onTap($('lvMake'), () => { startAudio(); setDiff('creative'); MK = 'make'; showTitle('makerOv'); });
onTap($('lvEdit'), () => { startAudio(); setDiff('creative'); MK = 'edit'; showTitle('makerOv'); });
onTap($('lvPlay'), () => { startAudio(); setDiff('creative'); MK = 'play'; showTitle('makerOv'); });
onTap($('ovSw'), secondWind); onTap($('buySw'), () => { sfx('select'); P.post('whimcade:purchase', { item: 'second_wind' }); });

// ================= wardrobe: hats drawn in code, boots dyes and trails =================
const HATC = {}, HATA = {};
function hatCanvas(k) {
  if (HATC[k]) return HATC[k]; const c = mkCanvas(24, 20), g = c.getContext('2d'), ink = '#2b1d3c';
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  if (k === 'hat_leaf') {
    R(11, 9, 3, 11, ink); R(12, 9, 1, 11, '#5a8a2a');
    R(3, 5, 9, 6, ink); R(4, 6, 7, 4, '#6fc23a'); R(5, 6, 4, 1, '#b8f07a'); R(11, 7, 1, 2, ink);
    R(13, 1, 9, 7, ink); R(14, 2, 7, 5, '#6fc23a'); R(15, 2, 4, 1, '#b8f07a'); R(13, 6, 2, 2, '#4a8a22');
  } else if (k === 'hat_flower') {
    R(1, 15, 22, 5, ink); R(2, 16, 20, 3, '#5aa63a'); R(2, 16, 20, 1, '#8ee55a');
    for (const [x, col] of [[2, '#ff6fb5'], [9, '#ffd65a'], [16, '#ffffff']]) { R(x, 9, 7, 7, ink); R(x + 1, 10, 5, 5, col); R(x + 3, 9, 1, 1, col); R(x + 3, 12, 1, 1, '#ffb347'); R(x + 1, 10, 1, 1, '#ffffff'); }
  } else if (k === 'hat_crown') {
    R(2, 12, 20, 8, ink); R(3, 13, 18, 6, '#ffd65a'); R(3, 17, 18, 2, '#d99a22');
    for (const x of [2, 9, 16]) { R(x, 4, 6, 9, ink); R(x + 1, 5, 4, 8, '#ffd65a'); R(x + 2, 2, 2, 3, ink); R(x + 2, 3, 2, 1, '#fff3b0'); }
    R(10, 14, 4, 3, '#ff5a6e'); R(4, 14, 3, 3, '#4aa8ff'); R(17, 14, 3, 3, '#8ee55a'); R(4, 13, 14, 1, '#fff3b0');
  } else if (k === 'hat_wizard') {
    R(0, 16, 24, 4, ink); R(1, 17, 22, 2, '#3c4ab8'); R(1, 17, 22, 1, '#6a7aff');
    g.fillStyle = ink; g.beginPath(); g.moveTo(4, 17); g.lineTo(13, 1); g.lineTo(20, 17); g.fill();
    g.fillStyle = '#3c4ab8'; g.beginPath(); g.moveTo(6, 16); g.lineTo(13, 4); g.lineTo(18, 16); g.fill();
    R(13, 1, 4, 2, ink); R(16, 2, 3, 3, ink); R(17, 3, 1, 1, '#ffd65a');
    R(10, 11, 2, 2, '#ffd65a'); R(14, 8, 1, 1, '#ffffff'); R(13, 13, 2, 2, '#ffd65a'); R(9, 14, 1, 1, '#ffffff');
  } else if (k === 'hat_pumpkin') {
    R(2, 7, 20, 13, ink); R(3, 8, 18, 11, '#ff8a1f'); R(7, 8, 2, 11, '#d0601a'); R(15, 8, 2, 11, '#d0601a'); R(4, 9, 3, 2, '#ffb36a'); R(1, 10, 1, 7, ink); R(22, 10, 1, 7, ink);
    R(11, 2, 3, 6, ink); R(12, 3, 1, 5, '#5a8a2a'); R(14, 3, 5, 3, ink); R(15, 4, 3, 1, '#6fc23a');
  }
  HATC[k] = c; return c;
}
function hatAnchor(k) { // top of the hood, read once from the sprite's pixels
  if (HATA[k]) return HATA[k]; const im = IMG[k], w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, c = mkCanvas(w, h), g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, w, h).data, row = (y) => { let a = -1, b = -1; for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { if (a < 0) a = x; b = x; } return [a, b]; };
  let top = 0; while (top < h - 1 && row(top)[0] < 0) top++;
  const r = row(Math.min(h - 1, top + 3)); HATA[k] = [(r[0] + r[1]) / 2, top]; return HATA[k];
}
function drawHat(k, x, y, flip, sx, sy, g0) {
  const hw = worn('hat'), im = IMG[k]; if (!hw || !ok(im)) return;
  sx = sx || 1; sy = sy || 1; const an = hatAnchor(k), w = im.width * sx, h = im.height * sy, hc = hatCanvas(hw.key), g = g0 || bx;
  const ax = flip ? w - an[0] * sx : an[0] * sx, hx = Math.round(x - w / 2 + ax - hc.width * sx / 2), hy = Math.round(y - h + (an[1] + 7) * sy - hc.height * sy);
  if (flip) { g.save(); g.translate(hx + hc.width * sx, hy); g.scale(-1, 1); g.drawImage(hc, 0, 0, hc.width * sx, hc.height * sy); g.restore(); }
  else g.drawImage(hc, hx, hy, hc.width * sx, hc.height * sy);
}
function trailWorn() {
  if (look.trail === 'none') return null;
  const o = SHOP.find((x) => x.slot === 'trail' && x.key === look.trail && ownsLook(x.key)); if (o) return o;
  return ownsLook('starlight_trail') ? SHOP.find((x) => x.key === 'starlight_trail') : null;
}

// ================= QA hook =================
window.__game = {
  getState: () => ({ state, tutorial: { step: P.tutorialState.step, total: P.tutorialState.total, done: P.tutorialState.done }, difficulty: diffKey, introT: +introT.toFixed(2), mode: runMode, level: li, levelName: lv ? WORLDS[lv.world].name : '', world, x: Math.round(pl.x), y: Math.round(pl.y), vx: Math.round(pl.vx), vy: Math.round(pl.vy), onGround: pl.onGround, hearts, lives, score, shards: lv ? lv.shards.filter((s) => s.got).length : 0, shardsTotal: lv ? lv.shards.length : 0, notes: lv ? lv.notes.filter((n) => n.got).length : 0, enemiesAlive: lv && hz() ? lv.enemies.filter((e) => e.alive).length : 0, boss: lv && lv.boss ? { hp: lv.boss.hp, maxHp: D().boss, alive: lv.boss.alive, active: lv.boss.active, arena: lv.arena.on, bar: bossBar ? Object.assign({}, bossBar) : null } : null, checkpoint, unlocked, cleared: cleared.slice(), goalX: lv && lv.goal ? lv.goal.x : null, levelWidth: lv ? lv.w * T : 0, dialog: dq ? di : -1, dialogTyping: !!(dq && dTyping), dialogShown: dShown, dialogTotal: dChars.length, dialogFull: dFull, breadcrumbsOn, crumbs: CRUMBS.length, trialT, flags: Object.assign({}, FLAGS), tuning: Object.assign({}, TUNE), extras: Array.from(owned), skin, look: Object.assign({}, look), worn: { cloak: worn('cloak') ? look.cloak : '', lantern: worn('lantern') ? look.lantern : '' }, lastBell, lastBellColor: bellColorFor(lastBell), lanternEcho: lastBell ? bellColorFor(lastBell) : '', difficulty: diffKey, paused: !!P.paused, view: [VW, VH], assets: assetsReady, levelCode: lv ? lvCode(li) : '', levelsTotal: LV_MAIN, infiniteHearts: infHearts(), creative: creative(), fly: flyOn, jumpMul, gaps: lv ? Array.from(lv.gh).filter((v) => !v).length : 0, spikes: lv ? Array.from(lv.grid).filter((v) => v === 4).length : 0, editor: ED && state === 'edit' ? { tool: ED.tool, w: ED.doc.w, things: ED.doc.e.length, dirty: ED.dirty, saved: customs.length } : null, customs: customs.length, online: NET ? { online: NET.online, host: NET.isHost, peers: NET.peers.length } : null, friends: RP.size, shardBalance: window.WrenShards ? window.WrenShards.balance() : 0, coinsCollected: totalCoins(), coinRain: coinRainState(), shardSkins: window.WrenShards ? window.WrenShards.wallet().skins : [] }),
  start: (i) => { startAudio(); if (state === 'intro') endIntro(); startRun(i || 0); },
  difficulty: (k) => { if (DIFF[k]) { diffKey = k; P.level = k; } return diffKey; },
  stalker: () => (lv && lv.stalker ? { x: Math.round(lv.stalker.x), y: Math.round(lv.stalker.y), wake: +lv.stalker.wake.toFixed(2), stun: +lv.stalker.stun.toFixed(2) } : null),
  skipIntro: () => endIntro(),
  replayTutorial: () => { tutAgain = true; startRun(0); return P.tutorialState; },
  skipTutorial: () => { if (tut) tut.skip(); else { tut = { state: P.tutorialState, skip() {}, next() {} }; P.tutorialState.done = true; } return P.tutorialState; },
  menu: () => ({ state, slot, profiles: profiles.map((p) => (p ? profSummary(p) : null)), titleWorld: WORLDS[world].name, fade: +fadeA.toFixed(2), cpShop: cpNear, shakeOn }),
  openShop: () => openCpShop(),
  setTimeScale: (n) => { timeScale = clamp(+n || 1, 0.05, 8); },
  advance: (all) => advance(all !== false),
  warp: (col, row) => { pl.x = (col + 0.5) * T; pl.y = (ROWS - row) * T; pl.vx = pl.vy = 0; snapCam(); },
  hurt: () => hurt(pl.x + 1),
  killBoss: () => { if (lv.boss) { lv.boss.hp = 1; lv.boss.inv = 0; pl.x = lv.boss.x; pl.y = lv.boss.y - lv.boss.h - 30; pl.prevY = pl.y; pl.vy = 300; } },
  key: (name, down) => { keys[name] = !!down; recompute(); },
  primary,
  setMode: (k) => { setDiff(k); return diffKey; },
  fly: (on) => { if (creative() && !!on !== flyOn) toggleFly(); return flyOn; },
  jump: (d) => { jumpStep(d | 0); return jumpMul; },
  teleport: (i) => { startLevel(i | 0, 'story', true); return li; },
  tools: () => { openCr(); return state; },
  clear: () => { if (state === 'play') levelClear(); return state; },
  editor: { open: (i) => { setDiff('creative'); openEditor(i == null ? blankDoc(0) : toDoc(buildLevel(i), 'My ' + lvName(i), i), 'maker'); return state; }, tool: (t) => { ED.tool = t; markPalette(); }, place: (c, row) => edPlace(c, row), play: () => playCustom(), save: () => saveCustom(), exit: () => exitEditor(), doc: () => docOut() },
  source: () => { showSource(state); return $('srcTx').value.length; },
  sim: { pl, inp, lv: () => lv, step: (dt) => { updPlayer(dt); }, setState: (s) => { state = s; } }
};

{ const gs0 = window.__game.getState; window.__game.getState = () => Object.assign(gs0(), { villager: lv && lv.lost ? { st: lv.lost.st, x: Math.round(lv.lost.x), name: STORY.lost[lostIdx()] ? STORY.lost[lostIdx()][0] : '' } : null, reunion: lv && lv.reunited ? { x: Math.round(lv.reunited.x), y: Math.round(lv.reunited.y), st: lv.reunited.st || 'wait', waving: !!lv.reunited.waving, name: STORY.lost[lostIdx()] ? STORY.lost[lostIdx()][0] : '' } : null, road: lv && lv.road ? Math.round(lv.road.x) : null, passBlocks: lv && lv.pass ? lv.pass.reduce((a, v) => a + v, 0) : 0, crumbles: lv ? lv.grid.reduce((a, v) => a + (v === 5 ? 1 : 0), 0) : 0, ending: state === 'ending' ? { t: +endClk.toFixed(2), total: +END_TL.total.toFixed(2) } : null, titleTaps: ttN, touchHeld: Object.assign({}, tbtn) }); }
window.__game.titleTap = () => { titleTap(); return state; };
window.__game.download = () => dlInfo;
window.__game.lang = (k) => { if (k) setLang(k); return lang; };
window.__game.tr = (s) => tr(s);
window.__game.infinite = (n) => { startAudio(); if (state === 'intro') endIntro(); startInf(n | 0, !INF || !n); return { n: INF.n, name: INF.def.name, world: INF.def.world }; };
window.__game.music = { open: () => { if (state === 'intro') endIntro(); showMusic(); return state; }, tap: (step, pitch) => { if (MU.sel && !muUnlocked(MU.sel - 1)) return 0; MU.g[step * MU_P + pitch] = MU.g[step * MU_P + pitch] === MU.sel ? 0 : MU.sel; return MU.g[step * MU_P + pitch]; }, pick: (i) => { const want = i | 0; if (want === 0 || (want > 0 && want <= MSPR.length && muUnlocked(want - 1))) MU.sel = want; renderMuPal(); return MU.sel; }, unlocked: () => MSPR.map((_, i) => muUnlocked(i)), locks: () => MSPR.map((S, i) => ({ id: S[0], name: S[1], unlocked: muUnlocked(i), hint: muLockHint(i) })), toggle: () => { muToggle(); return MU.play; }, demo: () => { $('muDemo').click(); return muEnc(); }, state: () => ({ play: MU.play, bpm: MU.bpm, notes: MU.g.reduce((a, v) => a + (v ? 1 : 0), 0), song: muEnc(), layout: MU.L, selected: MU.sel, unlocked: MSPR.map((_, i) => muUnlocked(i)) }), exit: () => { leaveMusic(); return state; } };
Object.assign(window.__game.editor, { mode: (m) => { ED.mode = m; ED.sel = null; edLabels(); return ED.mode; }, brush: (n) => { ED.brush = n; edLabels(); return ED.brush; }, step: (d) => { edStep(d); return ED.tool; }, page: () => ED.page, select: (c0, r0, c1, r1) => { ED.sel = { a: [c0, r0], b: [c1, r1] }; edLabels(); return selBox(); }, area: (k) => { edAreaDo(k); return ED.sel; }, undo: () => { edUndo(); return ED.undo.length; }, paint: (cells) => { edUndoPush(); ED.last = null; for (const [c, r] of cells) edPaintTo(c, r); ED.last = null; return docOut().g; }, code: (src, run) => { showCode(); if (src != null) $('codeTx').value = src; if (run) codeRunBtn(); return { state, msg: $('codeMsg').textContent }; }, cell: (c, r) => ED.grid[r * ED.doc.w + c] });
{ const gs1 = window.__game.getState; window.__game.getState = () => Object.assign(gs1(), { lang, infinite: runMode === 'endless' && INF ? { n: INF.n, best: infBest, name: INF.def.name } : null, trail: runMode === 'custom' ? { points: tlN, followers: Math.min(3, Math.floor((tlN - 1) / 18)) } : null, levelCode: !!CODE, music: state === 'music' ? { play: MU.play, notes: MU.g.reduce((a, v) => a + (v ? 1 : 0), 0), selected: MU.sel, unlocked: MSPR.map((_, i) => muUnlocked(i)) } : null, editorMode: ED && state === 'edit' ? { mode: ED.mode, brush: ED.brush, page: ED.page, tool: ED.tool, sel: ED.sel ? selBox() : null, undo: ED.undo.length } : null }); }
{ const gs2 = window.__game.getState; window.__game.getState = () => Object.assign(gs2(), { zoom: edZoom, view: [VW, VH], trailVisible: state === 'edit' && tlN > 1, editorRow: ED ? ED.row : null, sprites: ED && ED.doc.sp ? ED.doc.sp.map((s) => ({ name: s.n, type: s.t, when: s.a, frames: s.f.length, fps: s.s })) : [], placedSprites: lv && lv.cs ? lv.cs.map((q) => ({ k: q.k, x: Math.round(q.x), y: Math.round(q.y), alive: q.alive, frame: lv.csp[q.k] && q.at > 0 ? Math.floor(q.at * lv.csp[q.k].s) % lv.csp[q.k].f.length : 0 })) : [], musicSize: [MU_STEPS, MU_P], levelSong: !!LS, quit: quitDone, look: Object.assign({}, look), goal: ED ? ED.doc.goal.slice() : null, width: ED ? ED.doc.w : null }); }
window.__game.zoom = (z) => { edSetZoom(+z || 1); return edZoom; };
window.__game.sprites = { open: (k) => { openSprites(k == null ? -1 : k | 0); return state; }, paint: (x, y, col) => { const sp = spCur(), k = y * 16 + x; sp.f[SPE.fr] = sp.f[SPE.fr].slice(0, k) + (col | 0).toString(16) + sp.f[SPE.fr].slice(k + 1); drawSpEdit(); return sp.f[SPE.fr][k]; }, set: (o) => { Object.assign(spCur(), o); renderSprites(); return Object.assign({}, spCur()); }, frame: (i) => { SPE.fr = i | 0; renderSprites(); return SPE.fr; }, done: () => { closeSprites(); return state; } };
window.__game.levelMusic = { open: () => { edMusic(); return state; }, back: () => { leaveMusic(); return state; } };
window.__game.musicSize = (st, p) => { muResize(st, p); return [MU_STEPS, MU_P]; };
window.__game.quit = () => { if (state === 'title') showQuitPage(); return state; }; // same rule as the player: Quit exists on the title screen only
window.__game.wear = (slot, key) => { owned.add(key); look[slot] = key; skinIconOk = false; return Object.assign({}, look); };
window.__game.mysteryDye = () => mysteryDye();
window.__game.ending = () => { if (state === 'ending') endClk = END_TL.fade; return state; };
window.__game.lore = {
  state: () => (window.WrenLore ? window.WrenLore.state() : null),
  list: () => (window.WrenLore ? window.WrenLore.list() : []),
  near: () => ({ near: loreNear, plaque: lv && lv.lore ? { i: lv.lore.i, x: Math.round(lv.lore.x), y: Math.round(lv.lore.y), read: loreIsRead(lv.lore.i) } : null }),
  readNear: () => { readLoreNear(); return !!(lv && lv.lore && loreIsRead(lv.lore.i)); },
  reset: () => { if (window.WrenLore) window.WrenLore.reset(); if (lv && lv.lore) lv.lore.read = false; return true; }
};
{ const gsLore = window.__game.getState; window.__game.getState = () => Object.assign(gsLore(), { lorePlaque: lv && lv.lore ? { i: lv.lore.i, x: Math.round(lv.lore.x), y: Math.round(lv.lore.y), near: loreNear === lv.lore.i, read: loreIsRead(lv.lore.i) } : null, loreRead: window.WrenLore ? window.WrenLore.count() : 0 }); }
window.__game.reunions = {
  state: () => (window.WrenReunions ? window.WrenReunions.state() : null),
  list: () => (window.WrenReunions ? window.WrenReunions.list() : []),
  near: () => (lv && lv.reunited ? { x: Math.round(lv.reunited.x), y: Math.round(lv.reunited.y), waving: !!lv.reunited.waving, name: STORY.lost[lostIdx()] ? STORY.lost[lostIdx()][0] : '' } : null),
  rescue: (level) => (window.WrenReunions ? window.WrenReunions.rescue(level) : { ok: false }),
  reset: () => { if (window.WrenReunions) window.WrenReunions.reset(); return true; }
};

// ================= v0.18.0 feature bridge =================
Object.assign(window.__game, {
  version: '0.18.0',
  fmtT: (t) => fmtT(t),
  levelCode: (i) => lvCode(i),
  levelName: (i) => lvName(i),
  levelCount: () => LV_MAIN,
  levelInfo: (i) => ({ index: i, code: lvCode(i), name: lvName(i), world: LEVELS[i] ? LEVELS[i].world : 0, par: LEVELS[i] ? LEVELS[i].par : 0, unlocked: i <= unlocked }),
  progress: () => ({
    unlocked, cleared: cleared.slice(), notes: noteMasks.slice(), best: bestScore, trials: JSON.parse(JSON.stringify(trials)),
    levels: LV_MAIN, skin, slot, bonusCleared, customs: customs.length, inf: infBest
  }),
  sample: () => {
    if (!lv || !pl) return null;
    return {
      mode: runMode, level: li, state, time: +levelTime.toFixed(2), score,
      x: Math.round(pl.x), y: Math.round(pl.y), face: pl.face, frame: frameIndex(), vis: pl.visible ? 1 : 0,
      enemies: lv.enemies ? lv.enemies.map((e) => [Math.round(e.x), Math.round(e.y), e.alive ? 1 : 0]) : [],
      lost: lv.lost ? [Math.round(lv.lost.x), Math.round(lv.lost.y)] : null,
      shards: lv.shards ? lv.shards.filter((s) => s.got).length : 0,
      shardsTotal: lv.shards ? lv.shards.length : 0,
      notes: lv.notes ? lv.notes.filter((n) => n.got).length : 0,
      shardMask: lv.shards ? lv.shards.map((s) => (s.got ? 1 : 0)) : [],
      heartMask: lv.hearts ? lv.hearts.map((h) => (h.got ? 1 : 0)) : [],
      noteMask: lv.notes ? lv.notes.map((n) => (n.got ? 1 : 0)) : []
    };
  },
  startMode: (i, mode, opts) => {
    if (state === 'intro') endIntro();
    if (opts && opts.lives != null) lives = opts.lives | 0;
    startLevel(clamp(i | 0, 0, LEVELS.length - 1), mode || 'story', !!(opts && opts.skipIntro), opts && opts.level);
    return state;
  },
  setLives: (n) => { lives = clamp(n | 0, 1, 999); return lives; },
  setState: (s) => { state = s; return state; },
  playReplay: (rec) => startReplay(rec),
  stopReplay: () => { stopReplay(); return state; },
  replayClock: () => (REPLAY ? { id: REPLAY.id, t: +replayT.toFixed(2), total: REPLAY.frames.length ? REPLAY.frames[REPLAY.frames.length - 1][0] : 0, done: replayDone } : null),
  exitToTitle: () => { if (state === 'intro') endIntro(); showTitle(); },
  saveNow: () => { saveGame(); return true; },
  toast: (m, t) => { toast(String(m), t || 2); return true; },
  sound: (n, o) => { sfx(n, o); return true; },
  friends: () => {
    const out = [];
    if (NET && NET.names) for (const id of Object.keys(NET.names)) out.push({ id: String(id), name: String(NET.names[id] || 'Friend') });
    return out;
  },
  online: () => (NET ? { online: !!NET.online, host: !!NET.isHost, peers: NET.peers.length } : { online: false, host: false, peers: 0 }),
  difficulty: () => diffKey,
  applySave: (d) => { saveLoaded = true; applySave(d); return true; },
  pause: (on) => { try { P.setPaused(!!on); } catch (e) { /* platform without pause */ } return !!P.paused; }
});

// ================= boot =================
function bootGame() {
  for (const b of document.querySelectorAll('[data-ic]')) setBtn(b, b.dataset.ic, b.textContent.trim());
  buildStatic(); setupMusic(); setupFeatures(); setupNet(); renderModeRow(); renderLangRow();
  fitState = P.fit(cv, { onResize });
  startIntro();
  requestAnimationFrame(frame);
  if (window.ASSETS) onAssets(); else window.addEventListener('whimcade-assets', onAssets);
}
function bootOnline() {
  if (!window.WrenNet || typeof window.WrenNet.ready !== 'function') {
    const l = document.getElementById('loading');
    if (l) { l.style.display = ''; l.textContent = 'Online services failed to load. Reload to reconnect.'; }
    return;
  }
  WrenNet.ready().then(() => (window.WrenSaveSync ? window.WrenSaveSync.syncNow() : null)).then(() => {
    if (!saveLoaded) saveLoaded = true;
    bootGame();
  }).catch((e) => {
    const l = document.getElementById('loading');
    if (l) { l.style.display = ''; l.textContent = 'Online services unavailable: ' + String((e && e.message) || e || 'reconnect to play') + ' — reload when online.'; }
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootOnline, { once: true });
else setTimeout(bootOnline, 0);
})();
