#!/usr/bin/env node
/* Headless tests for the pure parts of the feature layer.
 *
 * js/features/bridge.js is a classic script that only *defines* helpers at load
 * time, so it can be evaluated in a Node vm with a tiny window shim. This keeps
 * the scoring rule and the share-code format honest without a browser.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js/features/bridge.js'), 'utf8');
const sourceAchievements = fs.readFileSync(path.join(root, 'js/features/achievements.js'), 'utf8');
const sourceShards = fs.readFileSync(path.join(root, 'js/features/shards.js'), 'utf8');
const sourceProfiles = fs.readFileSync(path.join(root, 'js/features/profiles.js'), 'utf8');
const sourceLore = fs.readFileSync(path.join(root, 'js/features/lore.js'), 'utf8');
const sourceReunions = fs.readFileSync(path.join(root, 'js/features/reunions.js'), 'utf8');
const sourceStory = fs.readFileSync(path.join(root, 'js/data/story.js'), 'utf8');

const listeners = {};
const window = {
  addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
  removeEventListener(type, fn) { const a = listeners[type] || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); },
  dispatchEvent(ev) { for (const fn of listeners[ev.type] || []) fn(ev); },
  matchMedia() { return { matches: false }; },
  localStorage: {
    _d: {},
    getItem(k) { return Object.prototype.hasOwnProperty.call(this._d, k) ? this._d[k] : null; },
    setItem(k, v) { this._d[k] = String(v); },
    removeItem(k) { delete this._d[k]; }
  },
  navigator: {},
  location: { origin: 'http://localhost', pathname: '/index.html', search: '', hash: '' }
};
window.window = window;

const ctx = {
  window,
  document: {
    createElement() { return { style: {}, classList: { add() {}, remove() {}, contains() { return false; } }, setAttribute() {}, appendChild() {}, addEventListener() {} }; },
    getElementById() { return null; },
    querySelectorAll() { return []; },
    body: { classList: { add() {}, remove() {} }, appendChild() {} }
  },
  navigator: window.navigator,
  location: window.location,
  localStorage: window.localStorage,
  console,
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  escape: global.escape,
  unescape: global.unescape,
  setTimeout,
  CustomEvent: class CustomEvent { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } },
  Date,
  Math,
  JSON,
  Promise,
  Number,
  String,
  Array,
  Object,
  Error
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(source, ctx, { filename: 'bridge.js' });

const Wren = window.Wren;
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.error('  ✗ ' + name); throw e; }
}

console.log('bridge helpers');

test('version', () => assert.strictEqual(Wren.VERSION, '0.18.0'));

test('clamp', () => {
  assert.strictEqual(Wren.clamp(-1, 0, 10), 0);
  assert.strictEqual(Wren.clamp(11, 0, 10), 10);
  assert.strictEqual(Wren.clamp(5, 0, 10), 5);
});

test('fmtTime under a minute', () => assert.strictEqual(Wren.fmtTime(9.5), '9.50s'));
test('fmtTime over a minute', () => assert.strictEqual(Wren.fmtTime(74.25), '1:14.25'));

test('esc neutralises markup', () => {
  assert.strictEqual(Wren.esc('<img src=x onerror="y">'), '&lt;img src=x onerror=&quot;y&quot;&gt;');
});

test('uid is unique and prefixed', () => {
  const a = Wren.uid('rep');
  const b = Wren.uid('rep');
  assert.ok(a.startsWith('rep-'));
  assert.notStrictEqual(a, b);
});

console.log('save merge helpers');

test('mergeSaves combines progress and takes preferences from the newer side', () => {
  const base = {
    v: 1, lay: 2, unlocked: 5, bonusCleared: false,
    notes: [1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    cleared: [true, true, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
    best: 4200, skin: 'wren', look: { hat: 'hat_leaf' }, trials: { '0': { t: 45, g: 'L0' }, '1': { t: 30, g: 'L1' } },
    custom: [{ name: 'Local level' }], hs: { best: 4200, runs: [] }, song: '', bpm: 120, msz: [16, 8], inf: 10, stomps: ['en_beetle'], bell: 'b1'
  };
  const remoteProfile = {
    v: 1, lay: 2, unlocked: 7, bonusCleared: true,
    notes: [0, 2, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    cleared: [false, false, false, false, false, true, false, false, false, false, false, false, false, false, false, false],
    best: 6000, skin: 'sable', look: { hat: 'hat_flower' }, trials: { '0': { t: 40, g: 'R0' }, '2': { t: 50, g: 'R2' } },
    custom: [{ name: 'Remote level' }], hs: { best: 6000, runs: [] }, song: 'abc', bpm: 132, msz: [20, 9], inf: 50, stomps: ['en_skink', 'en_beetle'], bell: 'b4'
  };
  const local = { v: 2, slot: 0, profiles: [base, null, null], opts: { shake: true, lang: 'en' } };
  const remote = { v: 2, slot: 1, profiles: [remoteProfile, null, { v: 1, lay: 2, unlocked: 1, notes: [], cleared: [], best: 10 }], opts: { shake: false, lang: 'es' } };
  const merged = Wren.mergeSaves(local, remote, true);
  const p = merged.profiles[0];
  assert.strictEqual(merged.slot, 1);
  assert.deepStrictEqual(merged.opts, { shake: false, lang: 'es' });
  assert.strictEqual(p.unlocked, 7);
  assert.strictEqual(p.bonusCleared, true);
  assert.strictEqual(p.best, 6000);
  assert.strictEqual(p.inf, 50);
  assert.deepStrictEqual(p.notes.slice(0, 4), [1, 2, 2, 4]);
  assert.deepStrictEqual(p.cleared.slice(0, 7), [true, true, false, false, false, true, false]);
  assert.strictEqual(p.trials['0'].t, 40);
  assert.strictEqual(p.trials['0'].g, 'R0');
  assert.strictEqual(p.trials['1'].t, 30);
  assert.strictEqual(p.trials['1'].g, 'L1');
  assert.strictEqual(p.trials['2'].t, 50);
  assert.strictEqual(p.trials['2'].g, 'R2');
  const customNames = []; for (let i = 0; i < p.custom.length; i++) customNames.push(p.custom[i].name);
  assert.deepStrictEqual(customNames, ['Remote level', 'Local level']);
  assert.strictEqual(p.skin, 'sable');
  assert.strictEqual(p.song, 'abc');
  assert.strictEqual(p.bell, 'b4');
  assert.deepStrictEqual(Array.from(p.stomps), ['en_beetle', 'en_skink']);
  assert.strictEqual(merged.profiles[2].unlocked, 1);
  // Inputs stay untouched.
  assert.strictEqual(local.profiles[0].unlocked, 5);
  assert.strictEqual(remote.profiles[0].best, 6000);
});

test('mergeSaves carries the last rung bell and rejects malformed bell values', () => {
  const withBell = (bell) => ({ v: 2, slot: 0, profiles: [{ v: 1, lay: 2, unlocked: 1, notes: [1], cleared: [true], best: 10, bell }], opts: {} });
  assert.strictEqual(Wren.mergeSaves(withBell(''), withBell('b7'), false).profiles[0].bell, 'b7');
  assert.strictEqual(Wren.mergeSaves(withBell('b7'), withBell(''), false).profiles[0].bell, 'b7');
  assert.strictEqual(Wren.mergeSaves(withBell('b3'), withBell('w2'), false).profiles[0].bell, 'b3');
  assert.strictEqual(Wren.mergeSaves(withBell('b3'), withBell('w2'), true).profiles[0].bell, 'w2');
  assert.strictEqual(Wren.mergeSaves(withBell('bad!'), withBell('nope'), false).profiles[0].bell, '');
  assert.strictEqual(Wren.mergeSaves(withBell(42), withBell(null), false).profiles[0].bell, '');
});

test('mergeSaves keeps local preferences when local is newer while keeping remote progress', () => {
  const local = { v: 2, slot: 2, profiles: [{ v: 1, lay: 2, unlocked: 3, notes: [1], cleared: [true], best: 100, skin: 'wren', look: { hat: 'local' } }], opts: { shake: true, breadcrumbs: false, lang: 'en' } };
  const remote = { v: 2, slot: 0, profiles: [{ v: 1, lay: 2, unlocked: 8, notes: [2], cleared: [false, true], best: 900, skin: 'sable', look: { hat: 'remote' } }], opts: { shake: false, breadcrumbs: true, lang: 'es' } };
  const merged = Wren.mergeSaves(local, remote, false);
  assert.strictEqual(merged.slot, 2);
  assert.strictEqual(merged.opts.lang, 'en');
  assert.strictEqual(merged.opts.breadcrumbs, false);
  assert.strictEqual(merged.profiles[0].unlocked, 8);
  assert.strictEqual(merged.profiles[0].best, 900);
  assert.strictEqual(merged.profiles[0].notes[0], 3);
  assert.strictEqual(merged.profiles[0].cleared[1], true);
  assert.strictEqual(merged.profiles[0].skin, 'wren');
  assert.strictEqual(merged.profiles[0].look.hat, 'local');
});

test('mergeSaves upgrades an old four-level profile into the 15-level layout', () => {
  const old = { v: 1, lay: 1, unlocked: 1, notes: [1, 2, 4, 0], cleared: [true, true, false, false] };
  const remote = { v: 2, slot: 0, profiles: [null, null, null], opts: { shake: true, lang: 'en' } };
  const merged = Wren.mergeSaves(old, remote, false);
  assert.strictEqual(merged.v, 2);
  assert.strictEqual(merged.profiles[0].lay, 2);
  assert.strictEqual(merged.profiles[0].unlocked, 5);
  assert.strictEqual(merged.profiles[0].notes[0], 1);
  assert.strictEqual(merged.profiles[0].notes[5], 2);
  assert.strictEqual(merged.profiles[0].notes[14], 4);
  assert.strictEqual(merged.profiles[0].cleared[5], true);
});

console.log('identity helpers');

test('validPlayerId accepts keeper labels and rejects junk', () => {
  assert.ok(Wren.validPlayerId('keeper-m1abc-xyz123'));
  assert.ok(Wren.validPlayerId('a_b-12'));
  assert.ok(!Wren.validPlayerId('short'));
  assert.ok(!Wren.validPlayerId('has space'));
  assert.ok(!Wren.validPlayerId(null));
});

test('normalizeIdentity strips the JSON 0x prefix', () => {
  const hex = 'c200' + 'ab'.repeat(30);
  assert.strictEqual(Wren.normalizeIdentity('0x' + hex.toUpperCase()), hex);
  assert.strictEqual(Wren.normalizeIdentity(' 0x' + hex + ' '), hex);
});

test('validIdentity requires 64 hex characters', () => {
  assert.ok(Wren.validIdentity('0x' + 'ab'.repeat(32)));
  assert.ok(!Wren.validIdentity('0x' + 'ab'.repeat(31)));
  assert.ok(!Wren.validIdentity('not-an-identity'));
});

test('shortIdentity is readable and stable', () => {
  const hex = 'c200' + 'ab'.repeat(30);
  assert.strictEqual(Wren.shortIdentity('0x' + hex.toUpperCase()), 'c200ab…abab');
  assert.strictEqual(Wren.shortIdentity(''), 'guest');
});

test('rankScoreFrom mirrors the client breakdown', () => {
  const stats = {
    levelsCleared: 15, notesFound: 45, shardsFound: 100, bestScore: 100000,
    taLevels: 15, fullGameBest: 120, replays: 12, achievements: 32
  };
  assert.strictEqual(Wren.rankScoreFrom(stats), Wren.scoreFor(stats, null));
});

test('rankScoreFrom applies the server caps', () => {
  assert.strictEqual(Wren.rankScoreFrom({ bestScore: 999999 }), Wren.scoreFor({ bestScore: 999999 }, null));
  assert.strictEqual(Wren.rankScoreFrom({ replays: 99 }), 360);
  assert.strictEqual(Wren.rankScoreFrom({ notesFound: 99999 }), 10000 * 40);
  assert.strictEqual(Wren.rankScoreFrom({ levelsCleared: 999 }), 64 * 250);
});

console.log('ranking score');

test('empty progress is zero', () => {
  assert.strictEqual(Wren.scoreFor({}, {}), 0);
});

test('components add up', () => {
  const b = Wren.breakdown({
    levelsCleared: 15, notesFound: 45, shardsFound: 100, bestScore: 100000,
    taLevels: 15, fullGameBest: 120, replays: 12, achievements: 32
  }, null);
  // 3750 + 1800 + 300 + 5000 + 2250 + 500 + 360 + 2400
  assert.strictEqual(b.total, 16360);
  assert.strictEqual(b.parts.length, 8);
});

test('best score is capped at 200k', () => {
  const a = Wren.scoreFor({ bestScore: 200000 }, {});
  const b = Wren.scoreFor({ bestScore: 999999 }, {});
  assert.strictEqual(a, b);
});

test('replays are capped at 12', () => {
  assert.strictEqual(Wren.scoreFor({ replays: 12 }, {}), Wren.scoreFor({ replays: 99 }, {}));
});

test('cleared levels override stats when larger', () => {
  const withProgress = Wren.scoreFor({ levelsCleared: 1 }, { cleared: [true, true, false] });
  assert.strictEqual(withProgress, 500);
});

console.log('replay share codes');

test('round-trips a replay blob', () => {
  const rec = {
    v: 1, id: 'rep-test-1', level: 4, mode: 'story', time: 12.5,
    frames: [[0, 10, 20, 1, 0, 1], [0.05, 12, 20, 1, 1, 1]],
    author: { name: 'Lantern-keeper 1' }
  };
  const code = Wren.encodeReplay(rec);
  assert.ok(/^[A-Za-z0-9_-]+$/.test(code), 'base64url alphabet only');
  assert.deepStrictEqual(Wren.decodeReplay(code), rec);
});

test('rejects garbage', () => {
  assert.strictEqual(Wren.decodeReplay('not-a-replay!!'), null);
});

console.log('replay recording modes');

test('timer modes prefer the lower time', () => {
  assert.strictEqual(Wren.replayBetter('ta', { time: 12 }, { time: 14 }), true);
  assert.strictEqual(Wren.replayBetter('ta', { time: 14 }, { time: 12 }), false);
  assert.strictEqual(Wren.replayBetter('tafull', { time: 120 }, null), true);
});

test('score modes prefer the higher score, then a faster tie', () => {
  assert.strictEqual(Wren.replayBetter('story', { score: 900, time: 40 }, { score: 800, time: 30 }), true);
  assert.strictEqual(Wren.replayBetter('story', { score: 800, time: 40 }, { score: 800, time: 30 }), false);
  assert.strictEqual(Wren.replayBetter('story', { score: 800, time: 29 }, { score: 800, time: 30 }), true);
});

console.log('time attack eligibility and ties');

test('taEligible accepts only campaign per-level and full-game records', () => {
  assert.strictEqual(Wren.taEligible({ mode: 'ta', level: 0, time: 12.3 }), true);
  assert.strictEqual(Wren.taEligible({ mode: 'ta', level: 14, time: 0.5 }), true);
  assert.strictEqual(Wren.taEligible({ mode: 'ta', level: 15, time: 12.3 }), false);
  assert.strictEqual(Wren.taEligible({ mode: 'ta', level: -1, time: 12.3 }), false);
  assert.strictEqual(Wren.taEligible({ mode: 'ta', level: 1.5, time: 12.3 }), false);
  assert.strictEqual(Wren.taEligible({ mode: 'tafull', level: -1, time: 180 }), true);
  assert.strictEqual(Wren.taEligible({ mode: 'tafull', level: null, time: 180 }), true);
  assert.strictEqual(Wren.taEligible({ mode: 'tafull', level: 0, time: 180 }), false);
  assert.strictEqual(Wren.taEligible({ mode: 'story', level: 0, time: 12.3 }), false);
  assert.strictEqual(Wren.taEligible({ mode: 'combined', level: -1, time: 12.3 }), false);
  assert.strictEqual(Wren.taEligible({ mode: 'ta', level: 0, time: 0 }), false);
  assert.strictEqual(Wren.taEligible({ mode: 'ta', level: 0, time: Infinity }), false);
  assert.strictEqual(Wren.taEligible({ mode: 'ta', level: 0, time: 90000 }), false);
  assert.strictEqual(Wren.taEligible(null), false);
});

test('taTieRanks gives competition ranks and supports page offsets', () => {
  const rows = [
    { playerId: 'a', time: 10.5 },
    { playerId: 'b', time: 10.5 },
    { playerId: 'c', time: 12.0 },
    { playerId: 'd', time: 12.0 },
    { playerId: 'e', time: 12.0 },
    { playerId: 'f', time: 14.0 }
  ];
  const ranked = Wren.taTieRanks(rows);
  assert.strictEqual(JSON.stringify(Array.from(ranked, (r) => r.rank)), '[1,1,3,3,3,6]');
  assert.strictEqual(JSON.stringify(Array.from(ranked, (r) => r.tied)), '[true,true,true,true,true,false]');
  const page = Wren.taTieRanks([{ time: 20 }, { time: 20 }, { time: 21 }], 20);
  assert.strictEqual(JSON.stringify(Array.from(page, (r) => r.rank)), '[21,21,23]');
  assert.strictEqual(JSON.stringify(Array.from(page, (r) => r.tied)), '[true,true,false]');
});

console.log('achievements');

test('achievements use the eight requested categories and keep stable ids', () => {
  const store = {};
  const emitted = [];
  const sandbox = {
    window: {
      Wren: {
        esc: (x) => String(x == null ? '' : x),
        el: () => ({ innerHTML: '', appendChild() {}, append() {}, setAttribute() {}, addEventListener() {}, classList: { toggle() {} } }),
        makeOverlay: () => ({ root: { classList: { contains() { return false; } } }, body: { innerHTML: '', appendChild() {} }, open() {}, close() {}, onClose() {}, setTitle() {} }),
        on: () => {},
        emit: (type, detail) => emitted.push([type, detail]),
        toast: () => {},
        fmtAgo: () => 'just now',
        game: () => null,
        uid: (p) => (p || 'id') + '-1',
        playerId: () => 'keeper-test',
        playerName: () => 'Tester'
      },
      WrenStore: {
        sget(k, f) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : f; },
        sset(k, v) { store[k] = v; }
      }
    },
    setInterval: () => 0,
    Date, Math, JSON, Object, Array, String, Number, Error
  };
  sandbox.window.window = sandbox.window;
  vm.runInNewContext(sourceAchievements, sandbox, { filename: 'achievements.js' });
  const A = sandbox.window.WrenAchievements;
  assert.strictEqual(JSON.stringify(Array.from(A.categories, (c) => c[1])), JSON.stringify([
    'Exploration', 'Progression', 'Challenges', 'Secrets',
    'Combat', 'Collection', 'Special Events', 'Speedrunning'
  ]));
  const list = A.list();
  assert.strictEqual(list.length, 32);
  const ids = list.map((a) => a.id);
  assert.strictEqual(new Set(ids).size, 32);
  for (const a of list) assert.ok(A.categories.some((c) => c[0] === a.cat), a.id);
  for (const c of A.categories) assert.ok(list.some((a) => a.cat === c[0]), c[1]);
  // An old unlock map keyed by achievement id survives the category move.
  store['ach:unlocked'] = { first_bell: 123456 };
  const first = A.list().find((a) => a.id === 'first_bell');
  assert.strictEqual(first.unlocked, true);
  assert.strictEqual(A.count(), 1);
});

console.log('shard wallet');

test('shard wallet seeds from stats, credits only new shards and spends safely', () => {
  const store = { stats: { shardBest: { 0: 10, 1: 5 } } };
  const listeners = {};
  const emitted = [];
  const sandbox = {
    window: {
      Wren: {
        on(type, fn) { listeners[type] = fn; },
        emit(type, detail) { emitted.push([type, detail]); }
      },
      WrenStore: {
        sget(k, f) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : f; },
        sset(k, v) { store[k] = JSON.parse(JSON.stringify(v)); }
      }
    },
    Math, JSON, Object, Array, String, Number
  };
  sandbox.window.window = sandbox.window;
  vm.runInNewContext(sourceShards, sandbox, { filename: 'shards.js' });
  const S = sandbox.window.WrenShards;
  assert.strictEqual(S.balance(), 15);
  const first = S.creditLevel({ mode: 'story', level: 0, shards: 12 });
  assert.strictEqual(first.awarded, 2);
  assert.strictEqual(S.balance(), 17);
  assert.strictEqual(S.creditLevel({ mode: 'story', level: 0, shards: 7 }).awarded, 0);
  assert.strictEqual(S.balance(), 17);
  assert.strictEqual(S.creditLevel({ mode: 'trial', level: 1, shards: 8 }).awarded, 3);
  assert.strictEqual(S.balance(), 20);
  assert.strictEqual(S.creditLevel({ mode: 'custom', level: 2, shards: 60 }).awarded, 0);
  assert.strictEqual(S.creditLevel({ mode: 'endless', level: 2, shards: 60 }).awarded, 0);
  assert.strictEqual(S.buy('not_a_skin').ok, false);
  const poor = S.buy('sable');
  assert.strictEqual(poor.ok, false);
  assert.strictEqual(poor.missing, 40);
  assert.strictEqual(S.balance(), 20);
  const look = S.buy('boots_red');
  assert.strictEqual(look.ok, true);
  assert.strictEqual(S.balance(), 5);
  assert.strictEqual(S.owns('boots_red'), true);
  const again = S.buy('boots_red');
  assert.strictEqual(again.ok, false);
  assert.strictEqual(S.balance(), 5);
  assert.strictEqual(S.creditLevel({ mode: 'story', level: 2, shards: 60 }).awarded, 60);
  const sable = S.buy('sable');
  assert.strictEqual(sable.ok, true);
  assert.strictEqual(S.balance(), 5);
  assert.strictEqual(S.owns('sable'), true);
  assert.ok(S.wallet().skins.includes('sable'));
  assert.ok(emitted.some((e) => e[0] === 'shards:unlocked' && e[1].key === 'sable'));
  S.reset();
  assert.strictEqual(S.balance(), 0);
  assert.strictEqual(S.owns('sable'), false);
});


console.log('player profiles');

test('profile banners and descriptions are sanitized and achievements are listed', () => {
  const store = {};
  const emitted = [];
  const sandbox = {
    window: {
      Wren: {
        on() {},
        emit(type, detail) { emitted.push([type, detail]); },
        playerId: () => 'keeper_test_1',
        playerName: () => 'Tester'
      },
      WrenStore: {
        sget(k, f) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : f; },
        sset(k, v) { store[k] = JSON.parse(JSON.stringify(v)); }
      },
      WrenAchievements: {
        list: () => [
          { id: 'first_bell', name: 'First bell', desc: 'Clear any level.', unlocked: true },
          { id: 'all_bells', name: 'Fifteen bells', desc: 'Ring all fifteen bells.', unlocked: false }
        ]
      }
    },
    setTimeout: () => 0,
    clearTimeout() {},
    Date, Math, JSON, Object, Array, String, Number, Promise, console
  };
  sandbox.window.window = sandbox.window;
  vm.runInNewContext(sourceProfiles, sandbox, { filename: 'profiles.js' });
  const P = sandbox.window.WrenProfiles;
  assert.strictEqual(P.banners().length, 8);
  assert.strictEqual(P.cleanBanner('unknown-banner'), 'mossbell');
  assert.strictEqual(P.cleanBanner('aurora'), 'aurora');
  assert.strictEqual(P.cleanDescription('  a\n\tb  '), 'a b');
  assert.strictEqual(P.cleanDescription('x'.repeat(300)).length, 160);
  const saved = P.save({ description: '  Lantern keeper  ', banner: 'aurora' });
  assert.strictEqual(saved.description, 'Lantern keeper');
  assert.strictEqual(saved.banner, 'aurora');
  assert.strictEqual(P.meta().banner, 'aurora');
  const selfPf = P.profileFor({ self: true, stats: { levelsCleared: 3, levelsTotal: 15, achievements: 1, achievementsTotal: 2 } });
  assert.strictEqual(selfPf.description, 'Lantern keeper');
  assert.deepStrictEqual(Array.from(selfPf.achievementsList), ['first_bell']);
  assert.strictEqual(selfPf.knownAchievements, true);
  const ach = P.achievementsFor({ self: true });
  assert.strictEqual(ach.length, 2);
  assert.strictEqual(ach[0].unlocked, true);
  assert.strictEqual(ach[1].unlocked, false);
  const remotePf = P.profileFor({ stats: { levelsCleared: 2, levelsTotal: 15 } });
  assert.strictEqual(remotePf.knownAchievements, false);
  assert.ok(remotePf.description.indexOf('lantern-keeper') >= 0);
  const sharedPf = P.profileFor({ description: 'Stone reader', banner: 'frostvane', achievementsList: ['all_bells'] });
  assert.strictEqual(sharedPf.description, 'Stone reader');
  assert.strictEqual(sharedPf.banner, 'frostvane');
  assert.deepStrictEqual(Array.from(sharedPf.achievementsList), ['all_bells']);
  assert.strictEqual(sharedPf.knownAchievements, true);
});

console.log('lore plaques');

test('every story level has a lore line and plaques read once per profile', () => {
  const dataWin = {};
  vm.runInNewContext(sourceStory, { window: dataWin, Date, Math, JSON, Object, Array, String, Number, Error }, { filename: 'story.js' });
  const story = dataWin.WREN_DATA.STORY;
  assert.strictEqual(story.levels.length, 16);
  for (const level of story.levels) {
    assert.strictEqual(typeof level.lore, 'string');
    assert.ok(level.lore.length > 20);
  }
  const store = {};
  const emitted = [];
  const sandbox = {
    window: {
      Wren: { emit(type, detail) { emitted.push([type, detail]); } },
      WrenStore: {
        sget(k, f) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : f; },
        sset(k, v) { store[k] = JSON.parse(JSON.stringify(v)); }
      },
      WREN_DATA: dataWin.WREN_DATA
    },
    Date, Math, JSON, Object, Array, String, Number
  };
  sandbox.window.window = sandbox.window;
  vm.runInNewContext(sourceLore, sandbox, { filename: 'lore.js' });
  const L = sandbox.window.WrenLore;
  assert.strictEqual(L.total(), 16);
  assert.strictEqual(L.list().length, 16);
  assert.strictEqual(L.isRead(0), false);
  const first = L.read(0);
  assert.strictEqual(first.ok, true);
  assert.strictEqual(first.text, story.levels[0].lore);
  assert.strictEqual(L.isRead(0), true);
  assert.strictEqual(L.count(), 1);
  assert.ok(store['lore:read'] && typeof store['lore:read']['0'] === 'number');
  const again = L.read(0);
  assert.strictEqual(again.ok, false);
  assert.strictEqual(again.already, true);
  assert.strictEqual(L.count(), 1);
  assert.strictEqual(L.read(1).ok, true);
  assert.strictEqual(L.count(), 2);
  assert.strictEqual(L.read(-1).ok, false);
  assert.strictEqual(L.read(99).ok, false);
  assert.ok(emitted.some((e) => e[0] === 'lore' && e[1].level === 0));
  L.reset();
  assert.strictEqual(L.count(), 0);
  assert.strictEqual(L.read(0).ok, true);
});

console.log('villager reunions');

test('rescued villagers persist per profile and respond to villagerescued', () => {
  const dataWin = {};
  vm.runInNewContext(sourceStory, { window: dataWin, Date, Math, JSON, Object, Array, String, Number, Error }, { filename: 'story.js' });
  const store = {};
  const emitted = [];
  let rescuedHandler = null;
  const sandbox = {
    window: {
      Wren: {
        emit(type, detail) { emitted.push([type, detail]); },
        on(type, fn) { if (type === 'villagerescued') rescuedHandler = fn; }
      },
      WrenStore: {
        sget(k, f) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : f; },
        sset(k, v) { store[k] = JSON.parse(JSON.stringify(v)); }
      },
      WREN_DATA: dataWin.WREN_DATA
    },
    Date, Math, JSON, Object, Array, String, Number
  };
  sandbox.window.window = sandbox.window;
  vm.runInNewContext(sourceReunions, sandbox, { filename: 'reunions.js' });
  const R = sandbox.window.WrenReunions;
  assert.strictEqual(R.total(), 16);
  assert.strictEqual(R.list().length, 16);
  assert.strictEqual(R.isRescued(0), false);
  assert.strictEqual(R.count(), 0);
  const first = R.rescue(0);
  assert.strictEqual(first.ok, true);
  assert.strictEqual(first.name, 'Pip');
  assert.strictEqual(R.isRescued(0), true);
  assert.strictEqual(R.count(), 1);
  assert.ok(store['reunions:rescued'] && typeof store['reunions:rescued']['0'] === 'number');
  const again = R.rescue(0);
  assert.strictEqual(again.ok, false);
  assert.strictEqual(again.already, true);
  assert.strictEqual(R.count(), 1);
  assert.strictEqual(R.rescue(-1).ok, false);
  assert.strictEqual(R.rescue(99).ok, false);
  assert.ok(emitted.some((e) => e[0] === 'reunions' && e[1].level === 0));
  assert.strictEqual(typeof rescuedHandler, 'function');
  rescuedHandler({ level: 2 });
  assert.strictEqual(R.isRescued(2), true);
  assert.strictEqual(R.count(), 2);
  assert.deepStrictEqual(Array.from(R.state().rescued), [0, 2]);
  R.reset();
  assert.strictEqual(R.count(), 0);
  assert.strictEqual(R.rescue(0).ok, true);
});

console.log('level data');

test('every campaign level builds without engine globals', () => {
  // js/data/levels.js runs before game.js and must not depend on its private helpers.
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'js/data/levels.js'), 'utf8'), sandbox, { filename: 'levels.js' });
  const data = sandbox.window.WREN_DATA;
  assert.ok(Array.isArray(data.LEVELS) && data.LEVELS.length >= 15);
  const A = new Proxy({}, { get: () => () => {} });
  for (const level of data.LEVELS) assert.doesNotThrow(() => level.build(A), level.name);
});

test('generated levels build deterministically', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'js/data/levels.js'), 'utf8'), sandbox, { filename: 'levels.js' });
  const data = sandbox.window.WREN_DATA;
  const collect = () => {
    const calls = [];
    const A = new Proxy({}, { get: (_, key) => (...args) => calls.push([key, ...args]) });
    data.genBuild(1, 2201, 0.5)(A);
    return JSON.stringify(calls);
  };
  assert.strictEqual(collect(), collect());
});

console.log('\n' + passed + ' tests passed');
