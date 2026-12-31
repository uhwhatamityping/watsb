/* Level data, the seeded generator and the 15-level campaign layout. */
window.WREN_DATA = window.WREN_DATA || {};
// ================= LEVELS (hand-built: g = ground run, p = platform, o = shards, n = bell note ...) =================
const LEVELS = [
  { world: 0, par: 110, name: 'Mossbell Meadow', build(A) {
    [[14,3],[6,4],[3,0],[12,4],[4,5],[8,3],[4,0],[12,3],[4,4],[4,0],[12,3],[4,5],[4,7],[5,0],[13,7],[4,4],[10,3],[4,0],[14,3],[10,4],[4,0],[21,3]].forEach(([n, h]) => A.g(n, h));
    A.start(2, 3); A.sg(6, 3); A.o(8, 4, 4); A.o(15, 5, 4); A.o(24, 6, 3); A.b(28, 4); A.b(33, 4); A.o(36, 7, 3);
    A.f(43, 7); A.o(40, 5, 5); A.p(47, 5, 4, '-'); A.o(47, 7, 4);
    A.sg(53, 3); A.s(58, 3); A.p(55, 9, 6, '='); A.o(55, 11, 4); A.n(60, 11);
    A.p(68, 3, 2, '-'); A.o(68, 6, 2);
    A.l(72, 3); A.sg(74, 3); A.b(77, 3); A.b(81, 3); A.o(84, 6, 2); A.o(88, 8, 2);
    A.p(93, 6, 2, '-'); A.o(97, 8, 5); A.f(101, 10); A.h(104, 8); A.o(105, 9, 3);
    A.k(116, 3); A.p(115, 5, 4, '='); A.o(115, 7, 4); A.n(118, 8);
    A.l(128, 3); A.b(131, 3); A.f(135, 7); A.o(129, 4, 8);
    A.sg(142, 4); A.s(146, 4); A.p(144, 10, 5, '-'); A.n(147, 11); A.o(144, 12, 2);
    A.o(156, 4, 6); A.b(160, 3); A.f(158, 7); A.b(166, 3); A.o(163, 5, 4); A.goal(171, 3);
  } },
  { world: 1, par: 130, name: 'Saltglass Dunes', build(A) {
    [[12,3],[8,3],[5,0],[10,4],[6,0],[10,4],[4,6],[12,3],[3,0],[10,3],[7,0],[12,5],[6,0],[10,8],[4,0],[14,4],[5,0],[10,4],[4,0],[22,4]].forEach(([n, h]) => A.g(n, h));
    A.start(2, 3); A.sg(5, 3); A.o(6, 4, 4); A.v(15, 3); A.o(13, 6, 2); A.o(17, 4, 2);
    A.p(21, 3, 3, 'c'); A.o(21, 5, 3); A.b(30, 4); A.o(27, 5, 5);
    A.p(37, 3, 2, '-'); A.o(36, 6, 3);
    A.sg(42, 4); A.v(44, 4); A.v(47, 4); A.o(51, 7, 4);
    A.b(58, 3); A.b(64, 3); A.f(62, 7); A.o(56, 4, 5); A.k(60, 2);
    A.l(71, 3); A.sg(74, 3); A.b(77, 3); A.o(71, 5, 3);
    A.p(81, 3, 2, 'c'); A.p(84, 4, 2, 'c'); A.o(81, 5, 2); A.o(84, 6, 2); A.n(85, 7);
    A.v(90, 5); A.v(94, 5); A.k(95, 2); A.o(88, 6, 2); A.f(92, 9);
    A.p(100, 5, 2, '-'); A.p(102, 7, 2, '-'); A.n(101, 11);
    A.b(110, 8); A.f(108, 12); A.h(111, 9); A.o(106, 9, 3);
    A.p(116, 7, 2, '-'); A.o(116, 8, 2);
    A.l(120, 4); A.sg(122, 4); A.b(126, 4); A.b(130, 4); A.k(127, 1); A.o(121, 5, 3);
    A.p(134, 4, 3, 'c'); A.o(134, 6, 3); A.n(135, 8);
    A.v(141, 4); A.v(144, 4); A.f(143, 8); A.o(138, 5, 2);
    A.p(149, 3, 2, '-'); A.o(149, 6, 2);
    A.o(153, 5, 6); A.b(158, 4); A.b(164, 4); A.f(160, 8); A.o(166, 5, 3); A.goal(170, 4);
  } },
  { world: 2, par: 170, name: 'Frostvane Castle', build(A) {
    [[12,4],[10,4,1],[4,0],[8,5,1],[3,0],[10,5],[5,0],[10,6,1],[6,0],[12,6],[4,8],[5,0],[12,6,1],[4,0],[10,6],[6,0],[8,9,1],[6,6],[30,4]].forEach(([n, h, i]) => A.g(n, h, i));
    A.start(2, 4); A.sg(6, 4); A.o(8, 5, 3); A.o(14, 5, 6); A.b(18, 4);
    A.o(27, 6, 4); A.f(30, 9); A.b(30, 5);
    A.p(39, 9, 6, '='); A.ic(40, 8); A.ic(43, 8); A.o(38, 6, 6); A.b(44, 5);
    A.p(48, 5, 3, 'c'); A.o(48, 7, 3);
    A.l(53, 6); A.sg(56, 6); A.o(54, 7, 5); A.b(58, 6);
    A.p(63, 5, 3, '-'); A.f(66, 10); A.o(63, 8, 3);
    A.k(70, 2); A.b(73, 6); A.b(77, 6); A.f(75, 10); A.o(74, 7, 3);
    A.h(82, 9); A.o(80, 9, 2); A.p(85, 6, 2, '-');
    A.s(89, 6); A.p(91, 10, 8, '='); A.ic(92, 9); A.ic(95, 9); A.ic(98, 9); A.o(92, 11, 4); A.n(96, 11); A.b(94, 6);
    A.l(106, 6); A.sg(110, 6); A.b(113, 6); A.f(103, 10); A.o(106, 7, 4);
    A.p(116, 6, 2, '-'); A.p(118, 8, 2, '-'); A.n(118, 12);
    A.f(125, 13); A.o(122, 10, 5); A.sg(127, 9);
    A.k(131, 2); A.n(131, 9); A.l(133, 6);
    A.arena(136, 165, 139); A.boss(156, 4); A.p(141, 7, 3, '-'); A.p(157, 7, 3, '-'); A.o(142, 8, 3); A.o(158, 8, 3); A.goal(150, 4, true);
  } },
  { world: 3, par: 90, bonus: true, name: 'Cloudloft Ruins', build(A) {
    [[10,4],[8,0],[6,10],[10,0],[8,6],[12,0],[8,7],[6,0],[10,7],[8,0],[14,9]].forEach(([n, h]) => A.g(n, h));
    A.start(2, 4); A.sg(5, 4); A.u(10, 8, 15); A.p(12, 7, 3, '-'); A.o(11, 10, 6); A.o(19, 11, 4);
    A.p(25, 8, 3, '-'); A.p(30, 7, 3, '-'); A.f(29, 12); A.o(26, 10, 2); A.o(31, 9, 2);
    A.l(35, 6); A.sg(37, 6); A.o(35, 7, 5);
    A.u(42, 12, 14); A.p(45, 10, 3, '-'); A.p(50, 8, 3, '-'); A.n(48, 15); A.f(48, 11); A.o(44, 13, 8);
    A.l(56, 7); A.f(59, 10); A.o(55, 8, 5);
    A.p(63, 6, 3, '-'); A.o(63, 9, 3);
    A.n(73, 10); A.f(75, 11); A.o(70, 8, 6);
    A.u(78, 8, 13); A.p(81, 11, 3, '-'); A.o(80, 13, 4);
    A.l(87, 9); A.n(93, 12); A.o(88, 10, 4); A.goal(96, 9);
  } }
];
// ================= campaign: three worlds of five levels (the hand-built levels open or close their world) =================
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// seeded level from themed chunks; tier 0..1 runs across the whole campaign (wider gaps, more creatures and traps)
function genBuild(wi, seed, tier) {
  return (A) => {
    const R = rng(seed), ri = (a, b) => a + Math.floor(R() * (b - a + 1));
    const len = 150 + Math.round(tier * 45), gmax = 2 + Math.round(tier * 2.2);
    let x = 0, h = 4, notes = 0, lit = 0, hearts = 0, last = '';
    const run = (n, ice) => { A.g(n, h, !!ice && wi === 2); x += n; };
    const setH = (d) => { h = Math.max(2, Math.min(9, h + d)); };
    const W = [['gap', 3], ['step', 2], ['plats', 2], ['enemy', 3], ['spikes', 1 + tier * 2], ['stones', 1], ['flyer', tier * 2.5]];
    if (wi >= 1) W.push(['vents', 2], ['stair', 1]);
    if (wi >= 2) W.push(['icicles', 2], ['ice', 2]);
    const tot = W.reduce((a, w) => a + w[1], 0);
    const pickK = () => { let r = R() * tot; for (const [k, w] of W) { r -= w; if (r <= 0) return k; } return 'gap'; };
    run(10); A.start(2, h); A.sg(5, h); A.o(7, h + 1, 3);
    while (x < len) {
      if (lit < 2 && x > len * (lit + 1) / 3) { run(7); A.l(x - 4, h); if (!lit) A.sg(x - 2, h); lit++; if (hearts < 1 + Math.round(tier)) { A.h(x - 6, h + 2); hearts++; } continue; }
      let k = notes < 3 && x > len * (0.2 + notes * 0.27) ? 'spring' : pickK();
      if (k === last && k !== 'enemy' && k !== 'gap') k = 'step';
      last = k;
      switch (k) {
        case 'gap': { run(ri(3, 5)); const gw = ri(2, gmax), d = gw >= 4 ? ri(-2, 0) : ri(-2, 1); A.o(x, h + 2, gw); A.g(gw, 0); x += gw; setH(d); run(ri(4, 6)); if (tier > 0.25 && R() < tier * 0.6) A.b(x - 2, h); break; }
        case 'step': { setH(R() < 0.5 ? ri(1, 2) : -ri(1, 2)); run(ri(4, 7)); A.o(x - 3, h + 1, 2); break; }
        case 'plats': {
          run(3); const pw = ri(6, 6 + Math.round(tier * 3)), kind = wi === 1 && R() < 0.6 ? 'c' : wi === 2 && R() < 0.3 ? 'i' : '-', x0 = x;
          A.g(pw, 0); x += pw;
          if (pw <= 7) { A.p(x0 + 2, h, 3, kind); A.o(x0 + 2, h + 2, 3); }
          else { A.p(x0 + 2, h, 2, kind); A.p(x0 + 5, h + 1, 2, kind); A.o(x0 + 2, h + 2, 2); A.o(x0 + 5, h + 3, 2); }
          setH(ri(-1, 1)); run(ri(4, 5)); break;
        }
        case 'enemy': { const n = ri(7, 10); run(n); A.b(x - ri(2, 4), h); A.o(x - n + 1, h + 1, 3); if (tier > 0.4 && R() < tier) A.b(x - n + 2, h); break; }
        case 'spikes': { run(3); const n = ri(6, 8), s0 = x; run(n); A.k(s0 + 2, tier > 0.45 && R() < 0.6 ? 2 : 1); A.o(s0 + 2, h + 3, 2); break; }
        case 'stones': { run(3); A.g(6, 0); A.p(x + 2, h - 1, 2, '-'); A.o(x + 2, h + 1, 2); x += 6; run(ri(4, 5)); break; }
        case 'flyer': { const n = ri(8, 10); run(n); A.f(x - Math.round(n / 2), h + 3); A.o(x - n + 2, h + 1, 3); break; }
        case 'vents': { run(2); const n = ri(8, 10), s0 = x; run(n); A.v(s0 + 3, h); if (tier > 0.5) A.v(s0 + 6, h); A.o(s0 + 1, h + 1, 2); break; }
        case 'stair': { if (h > 5) { setH(-2); run(5); break; } run(4); A.g(2, 0); A.p(x, h + 1, 2, '-'); x += 2; setH(4); run(6); A.o(x - 5, h + 1, 3); break; }
        case 'icicles': { run(2); const s0 = x; run(9); A.p(s0 + 2, h + 4, 5, '='); A.ic(s0 + 3, h + 3); A.ic(s0 + 5, h + 3); if (tier > 0.8) A.ic(s0 + 6, h + 3); A.o(s0 + 2, h + 1, 5); break; }
        case 'ice': { const n = ri(8, 12); run(n, true); A.o(x - n + 2, h + 1, 3); if (R() < 0.5) A.b(x - 3, h); break; }
        case 'spring': { run(4); const s0 = x; run(6); A.s(s0 + 1, h); A.p(s0 + 2, h + 5, 4, '-'); A.n(s0 + 3, h + 6); notes++; A.o(s0 + 1, h + 3, 1); break; }
      }
    }
    run(14); A.goal(x - 7, h);
  };
}
function genDef(wi, pos, name, seed, sky) { const tier = (wi * 5 + pos) / 14, len = 150 + Math.round(tier * 45); return { world: wi, par: Math.round(len * 0.62 + 25), name, sky, build: genBuild(wi, seed, tier) }; }
{
  const O = LEVELS.splice(0);
  LEVELS.push(O[0],
    genDef(0, 1, 'Bramblewick Woods', 1201, ['#8cc8ff', '#e8f6ff']), genDef(0, 2, 'Millpond Steps', 1302, ['#6fb0f0', '#fff0b8']),
    genDef(0, 3, 'Thistle Ridge', 1403, ['#7a8fe0', '#ffc28a']), genDef(0, 4, 'Belltower Hill', 1504, ['#5a5cb8', '#ff9f7a']),
    O[1],
    genDef(1, 1, 'Cinder Flats', 2201, ['#ff9e5e', '#ffe4a0']), genDef(1, 2, 'Mirage Canyon', 2302, ['#e8704a', '#ffc070']),
    genDef(1, 3, 'Glasswind Spires', 2403, ['#c45a6a', '#ffb07a']), genDef(1, 4, 'The Sunken Belfry', 2504, ['#5a3a7a', '#ff8a5c']),
    genDef(2, 0, 'Frostvane Foothills', 3101, ['#3a5a9a', '#b8d0f0']), genDef(2, 1, 'Icefall Gorge', 3202, ['#2a427e', '#8faad8']),
    genDef(2, 2, 'Aurora Steps', 3303, ['#1c2c64', '#6a84c0']), genDef(2, 3, 'Rimewind Pass', 3404, ['#141f52', '#4f64a6']),
    O[2], O[3]);
}
window.WREN_DATA.LEVELS = LEVELS;
window.WREN_DATA.genBuild = genBuild;
window.WREN_DATA.genDef = genDef;
