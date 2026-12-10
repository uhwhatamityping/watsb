/* whimcade-music-kit v4 */
/* whimcade-music-kit v4 — a small composition engine for game bundles, done once.
 *
 * Paste this file VERBATIM into an inline <script> ahead of the game code (the
 * bundle stays one self-contained file; everything here is synthesized in
 * WebAudio, no audio files). You compose; the kit does the sound design.
 *
 *   const M = WhimcadeMusic.create({ bpm: 92, key: 'Bb', scale: 'mixolydian', fx: 'wide', swing: 0.12 });
 *   M.song({
 *     chords: ['I', 'bVII', 'IV', 'v'],     // one chord per bar: Roman numerals, symbols or scale degrees
 *     parts: {
 *       kick:  { voice: 'kick808', steps: 'x..x...x..x.x...' },
 *       rim:   { voice: 'rim',   steps: '...x..x....x.x..', min: 0.3 },
 *       shake: { voice: 'shaker', steps: 'x.xxx.xxx.xxx.xx', vel: '8.59.69.58.69.59', min: 0.5 },
 *       bass:  { voice: 'sub',   notes: '0.....0...4..2..', octave: 2 },
 *       keys:  { voice: 'keys',  chord: true, steps: '..x...x...x...x.', hold: 2, octave: 4 },
 *       lead:  { voice: 'pluck', notes: '4.2.0...b.4.2...', octave: 5, min: 0.4, delay: 0.4 },
 *     },
 *     sections: { intro: { bars: 2, only: ['keys'] }, main: { bars: 8, next: 'main' } },
 *   });
 * The example shows the syntax, not a score to reuse: every game on the arcade shares this kit,
 * so pick THIS game's tempo, key, scale, `fx`, voices and rhythms from what it is about.
 *   M.start();                 // on the first tap or key; M.mute(bool) / M.toggleMute()
 *   M.setIntensity(0.8);       // 0..1: opens the filter, brings parts in by their `min`
 *   M.section('main');         // switches at the next bar; M.stinger('win'); M.hit(2) (in-key sfx)
 *
 * PATTERNS. A step is a 16th note; a bar is 16 steps unless the song sets `stepsPerBar`
 * (12 = 3/4 or 6/8, 20 = 5/4, 14 = 7/8) or a section sets its own. Drums: 'x' hit, 'X' accent, '.' rest, '1'-'9' velocity.
 * Melodic parts: a digit is a scale degree relative to the bar's chord root ('0' = the
 * root, '2' = a third up, '4' = a fifth), '-' holds the previous note, '.' is a rest,
 * a letter a-g is that degree an octave up; `follow: false` makes digits absolute
 * scale degrees; `notes` may also be an array of [step, degree, lengthSteps, velocity].
 * `chord: true` plays the bar's chord (triad; `seventh: true` adds the 7th) for the whole bar, or
 * on each hit of its `steps`, ringing until the next hit (`hold: n` rings each hit n steps; `len: n`
 * holds every chord n bars).
 * `arp: [0, 2, 4, 7]` cycles those chord-relative degrees on every step of `steps`.
 *
 * CHORDS. An entry of `chords` is a degree (3), [root, ...tones], { root, tones | voicing,
 * inversion }, or a string: a one-digit root then a voicing and an optional '/inversion' —
 * '0', '5sus4', '3add9', '47', '0power/1', '-1triad'. Voicings (scale degrees above the root):
 * triad power sus2 sus4 add9 6 7 9 open octave root. A chord part may set its own `voicing`
 * and `inversion` (moves the lowest tones up an octave), overriding the bar's.
 * Named chords work too, by symbol in any key ('Am7', 'F#m7b5', 'Bbmaj9', 'E7#9', 'C/E', 'Db5') or as a
 * Roman numeral in the song's key ('ii7', 'V7', 'bVII', 'viio7', 'IVmaj7', 'bII5'; lowercase is minor):
 *   chords: ['ii7', 'V7', 'Imaj7', 'vi7']   // or ['Dm7', 'G7', 'Cmaj7', 'Am7'] in C
 * A named chord plays its own tones (a part's `voicing` takes those degrees from it instead), and parts
 * that follow it walk the song's scale with the chord's tones swapped in, so a V7 in a minor key
 * brings its leading tone and a bVII its flat seventh. Mix both kinds in one list.
 *
 * INTENSITY. A part plays only while the intensity is inside its `min`..`max` window, so a part whose
 * `min` the game never reaches is never heard (the default intensity is 0.6). Let ordinary play reach
 * most parts and keep the top of the range for real peaks: raise it with what is happening (wave, danger,
 * speed, combo), or let a section build on its own with `intensityTo`.
 *
 * PART OPTIONS. `min`/`max` intensity window; `gain`; `octave`; `transpose` (scale degrees);
 * `send` reverb (0..1) and `delay` echo amount; `prob` chance a step plays (0..1, or a string of
 * digits per step, '9' = always, '0' = never, e.g. '9.5.9.3.'); `humanize` timing jitter in
 * seconds; `fill: { steps | notes }` replaces the pattern on a section's last bar; `bars: [...]`
 * one pattern per bar. Tone: `pan` (-1..1), `cutoff` (Hz lowpass) with `res`, `drive` (0..1),
 * `decay` (envelope length x, 0.5 short .. 2 long), `detune` (cents), `wave` (sine square saw
 * tri pulse; replaces a melodic voice's non-sine oscillators) with `duty` (pulse width), `slide`
 * (semitones the pitch bends over the note: chip and synth), `attack`/`release` (synth, noise),
 * `glide` (lead). Effects on the part (0..1 each, one unit per part): `chorus` (wide, doubled), `phaser`
 * (sweeping notches), `tremolo` (volume wobble; eighth notes unless `rate` in Hz), with `rate` also
 * setting the phaser's sweep.
 *
 * SECTIONS. { bars, next, only: [...parts], without: [...], chords, stepsPerBar (this section's
 * meter; M.stepsPerBar reports the current bar's), bpm, bpmTo (tempo ramp across the section),
 * intensity, intensityTo (intensity ramp across the section, restarting when it loops, as bpmTo does),
 * transpose (semitones; a key change), fadeIn / fadeOut (bars) }.
 * `start: 'name'` on the song picks the first. M.setBpm(x) changes tempo now; M.fade(0..1, secs).
 * ONE INSTANCE PER GAME: switch themes on it with M.song() / M.usePreset(). Since v4 the kit holds the
 * line itself: once an instance has started, every later create() on the page returns THAT instance
 * (one console warning) instead of a second mixer and scheduler; a create() that brings its own
 * `context`, or passes `another: true`, is always fresh, and a disposed instance (M.dispose()) frees the slot. M.ctx exists only after
 * M.start() (the AudioContext is made inside it, on the player's first tap or key), so read it after
 * start() and guard your own start on the instance (`if (!MUS) { MUS = create(..); MUS.start(); }`),
 * never on the context: a guard on a context read too early rebuilt the whole kit on every key press.
 *
 * VOICES. Drums: kick kick808 snare snare2 clap rim hat ohat shaker ride crash cowbell tom.
 * Tonal: bass sub synth pluck lead chip keys organ strings brass pad bell choir drone noise.
 *
 * EFFECTS sit above the score: every stinger and hit ducks the music for a beat on its own;
 * when the game plays an effect it wrote itself (an engine tone, a hit outside the kit), call
 * M.duck() at the same moment so the cue is heard. Stingers: win lose levelup danger pickup
 * whoosh explode jump coin hurt shoot menu select countdown ({ go: true } for the last)
 * combo ({ n: comboCount }) powerup land start gameover. They are one design per name, shared by
 * every game on the arcade, so the cues a player hears most (pickup, jump, hit) are worth making
 * this game's own; keep the built-in ones for rare moments. Register your own, in key:
 *   M.defineStinger('door', (t, o, note) => { note('bell', 0, 5, 0.3, 0.7); note('keys', 4, 5, 0.3, 0.6, 0.08); });
 * where note(voice, degree, octave, seconds, velocity, delaySeconds, partOptions).
 * Sound design beyond the stingers: M.sfx([...]) plays a ZzFX effect, the 20-number arrays the ZzFX
 * designer exports (volume, randomness, frequency, attack, sustain, release, shape, shapeCurve, slide,
 * deltaSlide, pitchJump, pitchJumpTime, repeatTime, noise, modulation, bitCrush, delay, sustainVolume,
 * decay, tremolo, filter; holes take defaults), on the effects bus with the same duck:
 *   M.sfx([, , 1675, , .06, .24, 1, 1.82, , , 837, .06]);   // a pickup; M.sfx(p, { vol, pitch, pan })
 * Every M.sfx effect and built-in stinger comes out at one loudness (the array's own volume does not
 * change it); `vol` (default 1) scales it. Presets and fx flavours are levelled to one loudness too.
 * Stingers laser zap boom blip are ZzFX sounds.
 *
 * PRESETS. WhimcadeMusic.presets holds finished scores to start from: chase funk lofi platformer
 * puzzle shooter racing horror orchestral ambient jazz metal. M.usePreset('funk', { parts: { lead: null }, chords: [0, 3] })
 * loads one (tempo, scale, swing, parts, sections) with your changes merged part by part; then
 * make it THIS game's: new chords, new lead line, sections at the game's real moments.
 *
 * create() OPTIONS. bpm key scale swing humanize intensity stepsPerBar; `level` (default 0.42)
 * is the music bus; `fx: 'clean' | 'chip' (bit-crushed) | 'lofi' (crushed, dark, tape wobble) |
 * 'club' (harder sidechain and compression) | 'wide' (chorus) | 'dream' (chorus and phaser, soft top) |
 * 'grit' (saturated, lightly crushed)`; `delay: { time: '1/16'|'1/8'|'3/16'|'1/4'|'3/8'|'1/2'
 * or seconds, feedback, tone (Hz), level }` or `delay: false`.
 * Scales: major minor dorian mixolydian lydian phrygian harmonicMinor pentatonic minorPentatonic
 * blues wholeTone japanese, or any of Tonal's 90-odd scale names ('hungarian minor', 'phrygian dominant',
 * 'bebop', 'in-sen', 'persian', 'altered', 'lydian dominant'; WhimcadeMusic.Tonal.ScaleType.names()).
 * `key` is any note name ('F#', 'Bb', 'Cb') or a midi number.
 *
 * WhimcadeMusic.Tonal is the Tonal music-theory library (bundled at the end of this file): Chord, Scale,
 * Note, Interval, Key, Mode, RomanNumeral, Progression, Voicing. Use it when a score needs theory the
 * options above do not reach, e.g. Tonal.Key.minorKey('E').harmonic.chords for a key's chords.
 *
 * Pass `context: yourAudioContext` to create() to share the game's own AudioContext.
 * `reverb: 'hall' | 'light' | 'off'` picks the reverb; the default chooses 'light' on devices with
 * two cores or fewer (navigator.hardwareConcurrency) and 'hall' elsewhere. M.reverb says which ran.
 * A game that runs its own musical clock (a rhythm game) can drive the kit instead of
 * the transport: M.attach(); then M.stepAt(stepIndex, audioTime) for every 16th step
 * you schedule, and M.ctx / M.now() for your own one-shots. M.beat() (0..1 phase),
 * M.bar and M.onBar(fn) are there for visuals either way.
 */
window.WhimcadeMusic = (() => {
  // The instance that started on this page (v4): a later create() returns it (see the header).
  let live = null, warnedTwice = false;
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
    mixolydian: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], phrygian: [0, 1, 3, 5, 7, 8, 10],
    harmonicMinor: [0, 2, 3, 5, 7, 8, 11], pentatonic: [0, 2, 4, 7, 9], minorPentatonic: [0, 3, 5, 7, 10],
    blues: [0, 3, 5, 6, 7, 10], wholeTone: [0, 2, 4, 6, 8, 10], japanese: [0, 1, 5, 7, 8],
  };
  const KEYS = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  const VOICINGS = { triad: [0, 2, 4], power: [0, 4, 7], sus2: [0, 1, 4], sus4: [0, 3, 4], add9: [0, 2, 4, 8], 6: [0, 2, 4, 5], 7: [0, 2, 4, 6], 9: [0, 2, 4, 6, 8], open: [0, 4, 9], octave: [0, 7], root: [0] };
  const NOTE_VALUES = { '1/16': 0.25, '1/8': 0.5, '3/16': 0.75, '1/4': 1, '3/8': 1.5, '1/2': 2 };
  // Master-chain flavours: bits = crusher depth, tone = lowpass ceiling, wow = tape pitch wobble (s),
  // drive = extra saturation, duck = kick sidechain floor, ratio = compressor ratio.
  // chorus / phaser = the part effects of the same name across the whole score.
  const FX = { clean: {}, chip: { bits: 5, tone: 11000 }, lofi: { bits: 8, tone: 4200, wow: 0.0016 }, club: { drive: 1, duck: 0.35, ratio: 5 },
    wide: { chorus: 0.55 }, dream: { chorus: 0.4, phaser: 0.5, tone: 8000 }, grit: { drive: 0.55, bits: 9 } };
  // Loudness (owner, 2026-10-05: "normalize the sounds to a reasonable volume"), calibrated from offline renders
  // (docs/concept/music-kit.md, Loudness): FX_GAIN scales the final trim so a score under any flavour is as loud as
  // under 'clean' (after the compressor, so 'club' keeps its squeeze); PRESET_NORM trims every part of a preset to
  // one score loudness; STINGER_LEVEL puts every built-in cue at one loudness; M.sfx scales each ZzFX buffer to SFX_RMS.
  const FX_GAIN = { club: 0.49, grit: 0.55, wide: 1.16, dream: 1.11 };
  const PRESET_NORM = { chase: 0.48, funk: 0.63, lofi: 2.01, platformer: 2.12, puzzle: 3.01, shooter: 0.65, racing: 0.32, horror: 1.29, orchestral: 1.29, ambient: 1.13, jazz: 2.23, metal: 0.29 };
  const STINGER_LEVEL = { win: 0.54, lose: 0.4, levelup: 0.62, danger: 0.66, pickup: 1.36, whoosh: 1.95, explode: 0.67, jump: 1.42, coin: 0.95, hurt: 1.01, shoot: 3.63, menu: 1.97, select: 1.02, countdown: 1.92, combo: 2.46, powerup: 1.29, land: 1.05, start: 0.75, laser: 1.01, zap: 0.93, boom: 0.9, blip: 1.55, gameover: 0.33 };
  const SFX_RMS = 0.08;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // The arcade's volume control (the play page's speaker, kanban 8cbcfc08): the page cannot reach a game's
  // AudioContext across origins, so the kit tells its parent it can take a level and the page posts it back
  // ({ volume: 0..1, the slider's position }). Every instance applies it, squared for a perceptual taper, on
  // bus.vol after the trim, so the game's own mute, ducking and trims are untouched.
  const shell = { volume: 1, nodes: [] };
  const shellGain = () => shell.volume * shell.volume;
  function shellAdopt(node) {
    shell.nodes = shell.nodes.filter((r) => r.deref());
    shell.nodes.push(typeof WeakRef === 'function' ? new WeakRef(node) : { deref: () => node });
  }
  if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
    window.addEventListener('message', (e) => {
      const m = e.data;
      if (e.source !== window.parent || !m || typeof m !== 'object' || m.type !== 'whimcade:volume' || typeof m.volume !== 'number' || !isFinite(m.volume)) return;
      shell.volume = clamp(m.volume, 0, 1);
      for (const r of shell.nodes) { const n = r.deref(); if (n) n.gain.setTargetAtTime(shellGain(), n.context.currentTime, 0.03); }
    });
    try { window.parent.postMessage({ type: 'whimcade:volume', op: 'ready' }, '*'); } catch (e) { /* not framed by the arcade */ }
  }
  // 'auto' (the default) keeps the hall where the device can afford it and takes the light reverb on
  // two cores or fewer, where the audio thread shares a core with rendering.
  const reverbMode = (r) => (r === 'hall' || r === 'light' || r === 'off') ? r
    : (((typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4) <= 2 ? 'light' : 'hall');
  // Named harmony comes from Tonal (vendored at the end of this file, WhimcadeMusic.Tonal).
  const T = () => API.Tonal;
  // A scale is one of SCALES, any scale name Tonal knows ('hungarian minor', 'bebop', 'in-sen'), or semitones.
  function scaleOf(name) {
    if (Array.isArray(name)) return name; if (SCALES[name]) return SCALES[name];
    const t = T(); if (!t || typeof name !== 'string') return null;
    const st = t.ScaleType.get(name.trim().toLowerCase()); return st.empty ? null : st.intervals.map(t.Interval.semitones);
  }
  function keyOf(k) {
    if (typeof k === 'number') return ((k % 12) + 12) % 12; if (KEYS[k] != null) return KEYS[k];
    const t = T(), c = t && typeof k === 'string' ? t.Note.chroma(k) : NaN; return c >= 0 ? c : 0;
  }

  function create(opts) {
    opts = opts || {};
    if (live && !live.disposed && live.started && !opts.context && !opts.another) {
      if (!warnedTwice) { warnedTwice = true; try { console.warn('WhimcadeMusic.create called again after the kit started: one instance per game, returning the live one (pass { another: true } to override).'); } catch (e) {} }
      return live;
    }
    const M = { bpm: opts.bpm || 110, swing: clamp(opts.swing || 0, 0, 0.3), humanize: opts.humanize == null ? 0.004 : opts.humanize,
      key: keyOf(opts.key), scale: scaleOf(opts.scale) || SCALES.minor,
      ctx: null, muted: false, running: false, intensity: opts.intensity == null ? 0.6 : opts.intensity, bar: 0, step: 0, sectionName: null,
      stepsPerBar: opts.stepsPerBar || 16, shift: 0, fx: FX[opts.fx] ? opts.fx : 'clean' };
    const level = opts.level == null ? 0.25 : opts.level;    // music bus (sfx bus is separate; effects sit above the score)
    const fx = FX[M.fx], dOpt = opts.delay === false ? { level: 0 } : (opts.delay || {});
    let bus = {}, noiseBuf = null, revBuf = null, timer = null, nextStep = 0, nextTime = 0, songDef = null, section = null, secBar = 0, pending = null, barCbs = [], varMeter = false, barStep0 = -1, barNo = 0, barN = 16;
    let attached = false, lastNote = {}, cur = null, curDrum = false, sfxOut = null;
    const inserts = new WeakMap(), oscs = [], pulses = {}, drives = {}, named = new Map(), sfxBufs = new Map(), stingerBus = {};

    // ---------- graph ----------
    function delayTime() { const x = dOpt.time == null ? '3/16' : dOpt.time; return clamp(typeof x === 'number' ? x : (60 / M.bpm) * (NOTE_VALUES[x] || 0.75), 0.01, 2); }
    function ensure() {
      if (M.ctx) { if (M.ctx.state === 'suspended') M.ctx.resume().catch(() => {}); return M.ctx; }
      const C = opts.context || new (window.AudioContext || window.webkitAudioContext)(); M.ctx = C;
      const sr = C.sampleRate;
      noiseBuf = C.createBuffer(1, sr * 2, sr); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      bus.master = C.createGain(); bus.master.gain.value = M.muted ? 0 : 1;
      const shaper = C.createWaveShaper(); { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * 1.3) / Math.tanh(1.3); } shaper.curve = c; shaper.oversample = '2x'; }
      const comp = C.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = fx.ratio || 3; comp.attack.value = 0.004; comp.release.value = 0.12;
      // The compressor adds makeup gain on its own, so a trim after the limiter sets the ceiling the
      // mix actually reaches: a preset's steady state near -20.5 dBFS RMS, background level under play
      // (owner, 2026-10-06: "ALL the games are too loud, the music especially"; it was -14).
      bus.trim = C.createGain(); bus.trim.gain.value = (opts.trim == null ? 0.4 : opts.trim) * (FX_GAIN[M.fx] || 1);
      bus.vol = C.createGain(); bus.vol.gain.value = shellGain(); shellAdopt(bus.vol);   // the arcade's volume control
      bus.master.connect(comp); comp.connect(shaper); shaper.connect(bus.trim); bus.trim.connect(bus.vol); bus.vol.connect(C.destination);
      bus.music = C.createGain(); bus.music.gain.value = level;
      bus.duck = C.createGain(); bus.duck.gain.value = 1;                    // sidechain from the kick
      bus.tone = C.createBiquadFilter(); bus.tone.type = 'lowpass'; bus.tone.frequency.value = 16000; bus.tone.Q.value = 0.3;
      bus.fxDuck = C.createGain(); bus.fxDuck.gain.value = 1;                // effects duck the whole score (music, drums, reverb, delay)
      bus.fade = C.createGain(); bus.fade.gain.value = 1;                    // section fades and M.fade()
      bus.music.connect(bus.duck); bus.duck.connect(bus.tone); bus.tone.connect(bus.fxDuck);
      // The score's flavour (fx) sits between the effects duck and the fade; stingers bypass it.
      let head = bus.fxDuck; const chain = (n) => { head.connect(n); head = n; };
      if (fx.bits) { const q = Math.pow(2, fx.bits - 1), sh = C.createWaveShaper(), c = new Float32Array(4096); for (let i = 0; i < c.length; i++) c[i] = Math.round(((i / (c.length - 1)) * 2 - 1) * q) / q; sh.curve = c; chain(sh); }
      if (fx.tone) chain(filt('lowpass', fx.tone, 0.5));
      if (fx.drive) { const sh = C.createWaveShaper(); sh.curve = driveCurve(fx.drive); chain(sh); }
      if (fx.phaser) { const [a, b] = phaserUnit(fx.phaser, 0.22); head.connect(a); head = b; }
      if (fx.chorus) { const [a, b] = chorusUnit(fx.chorus); head.connect(a); head = b; }
      if (fx.wow) { const d = C.createDelay(0.05), l = C.createOscillator(), lg = C.createGain(); d.delayTime.value = 0.01; l.frequency.value = 0.55; lg.gain.value = fx.wow; l.connect(lg); lg.connect(d.delayTime); l.start(); oscs.push(l); chain(d); }
      chain(bus.fade); bus.fade.connect(bus.master);
      bus.drums = C.createGain(); bus.drums.gain.value = 1; bus.drums.connect(bus.tone);   // drums bypass the duck
      bus.sfx = C.createGain(); bus.sfx.gain.value = 1.15; bus.sfx.connect(bus.master); sfxOut = bus.sfx;
      // The reverb is the costliest fixed node once parts send to it: the 2.2 s stereo 'hall' convolver took
      // about 9% of a core under a six-part song (offline render, 1 vCPU); the 'light' combs about 3%, at the
      // same wet energy with a shorter tail; 'off' sends nowhere.
      M.reverb = reverbMode(opts.reverb);
      if (M.reverb === 'off') bus.rev = C.createGain();   // not connected onward, so the audio thread never pulls it
      else if (M.reverb === 'light') {
        // Four damped feedback combs, two per side: about 1 s of tail for a fraction of the convolver's cost.
        bus.rev = C.createGain(); bus.revG = C.createGain(); bus.revG.gain.value = 0.12; const lr = C.createChannelMerger(2); lr.connect(bus.revG); bus.revG.connect(bus.tone);
        [0.0297, 0.0371, 0.0411, 0.0437].forEach((dt, i) => {
          const d = C.createDelay(0.1), lp = C.createBiquadFilter(), fb = C.createGain(); d.delayTime.value = dt; lp.type = 'lowpass'; lp.frequency.value = 3400; lp.Q.value = 0.2;
          fb.gain.value = Math.pow(10, -3 * dt / 0.8); bus.rev.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(lr, 0, i % 2);
        });
      } else {
        revBuf = C.createBuffer(2, sr * 2.2, sr);
        for (let ch = 0; ch < 2; ch++) { const d = revBuf.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t / 2.2, 2.6) * (i < 400 ? i / 400 : 1); } }
        bus.rev = C.createConvolver(); bus.rev.buffer = revBuf; bus.revG = C.createGain(); bus.revG.gain.value = 0.35; bus.rev.connect(bus.revG); bus.revG.connect(bus.tone);
      }
      bus.dly = C.createDelay(2); bus.dly.delayTime.value = delayTime(); bus.dlyFb = C.createGain(); bus.dlyFb.gain.value = clamp(dOpt.feedback == null ? 0.32 : dOpt.feedback, 0, 0.85); bus.dlyF = C.createBiquadFilter(); bus.dlyF.type = 'lowpass'; bus.dlyF.frequency.value = dOpt.tone || 3200;
      bus.dlyG = C.createGain(); bus.dlyG.gain.value = dOpt.level == null ? 0.3 : dOpt.level; bus.dly.connect(bus.dlyF); bus.dlyF.connect(bus.dlyFb); bus.dlyFb.connect(bus.dly); bus.dlyF.connect(bus.dlyG); bus.dlyG.connect(bus.tone);
      applyIntensity(M.intensity, 0);
      return C;
    }
    const now = () => (M.ctx ? M.ctx.currentTime : 0);
    function applyIntensity(x, ramp) {
      M.intensity = clamp(x, 0, 1); if (!M.ctx) return;
      const f = 700 * Math.pow(16000 / 700, Math.pow(M.intensity, 0.6));
      bus.tone.frequency.cancelScheduledValues(now()); bus.tone.frequency.setTargetAtTime(f, now(), ramp == null ? 0.4 : ramp);
    }
    function setBpm(x) { if (!(x > 0)) return; M.bpm = x; if (bus.dly && typeof dOpt.time !== 'number') bus.dly.delayTime.setTargetAtTime(delayTime(), now(), 0.05); }
    function fadeTo(to, secs, at, from) {
      if (!bus.fade) return; const g = bus.fade.gain, t = at == null ? now() : at;
      g.cancelScheduledValues(t); g.setValueAtTime(from == null ? g.value : from, t); g.linearRampToValueAtTime(clamp(to, 0, 1), t + Math.max(0.01, secs || 0));
    }

    // ---------- voices ----------
    // each voice: (t, freq|null, dur, vel, o) -> schedules nodes; o.send = reverb amount, o.dest = bus.
    // Tone options (pan, cutoff, drive, effects) become one insert chain per destination and distinct
    // setting, shared by every note that asks for it: a part, or a game calling M.hit(d, { chorus })
    // on every pickup, reuses one chain instead of starting LFOs that never stop (the audio graph would
    // grow for the whole session). Decay, detune and wave are read while the voice builds its nodes (`cur`).
    function driveCurve(a) { const k = Math.round(clamp(a, 0, 1) * 20) / 20; if (drives[k]) return drives[k]; const n = 512, c = new Float32Array(n), g = 1 + k * 6; for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * g) / Math.tanh(g); } return (drives[k] = c); }
    function out(o, isDrum) {
      const d = o && o.dest ? o.dest : (isDrum ? bus.drums : bus.music);
      if (!o || (o.pan == null && o.cutoff == null && !o.drive && !o.chorus && !o.phaser && !o.tremolo)) return d;
      const key = [o.pan, o.cutoff, o.res, o.drive, o.tremolo, o.phaser, o.chorus, o.rate].join('|');
      let m = inserts.get(d); if (!m) { m = new Map(); inserts.set(d, m); } if (m.has(key)) return m.get(key);
      const C = M.ctx; let first = null, last = null; const link = (n, tail) => { if (last) last.connect(n); else first = n; last = tail || n; };
      if (o.cutoff != null) link(filt('lowpass', clamp(o.cutoff, 40, 20000), o.res == null ? 0.8 : o.res));
      if (o.drive) { const sh = C.createWaveShaper(); sh.curve = driveCurve(o.drive); link(sh); const mk = C.createGain(); mk.gain.value = 1 / (1 + o.drive); link(mk); }
      if (o.tremolo) link(...tremoloUnit(o.tremolo, o.rate));
      if (o.phaser) link(...phaserUnit(o.phaser, o.rate));
      if (o.chorus) link(...chorusUnit(o.chorus));
      if (o.pan != null && C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); link(p); }
      last.connect(d); m.set(key, first); return first;
    }
    // Modulation effects (designs after tuna.js, on native oscillator LFOs): each returns [input, output].
    // An LFO is one sub-audio oscillator per insert chain for the life of the context, not one per note.
    function lfo(rate, amount, param) { const C = M.ctx, l = C.createOscillator(), g = C.createGain(); l.frequency.value = rate; g.gain.value = amount; l.connect(g); g.connect(param); l.start(); oscs.push(l); return l; }
    // A +-1.2 ms sweep is about 8 cents of pitch movement; at 3.5 ms (23 cents) a judge heard detuning.
    function chorusUnit(amt) {   // two modulated delay lines panned apart, under the dry signal
      const C = M.ctx, i = C.createGain(), o = C.createGain(), w = clamp(amt, 0, 1); i.connect(o); o.gain.value = 1 / (1 + w * 0.35);
      for (const side of [-1, 1]) {
        const d = C.createDelay(0.05), g = C.createGain(); d.delayTime.value = side < 0 ? 0.012 : 0.017; lfo(side < 0 ? 0.6 : 0.77, 0.0012 * side, d.delayTime);
        g.gain.value = 0.5 * w; i.connect(d); let n = d; if (C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = 0.7 * side; d.connect(p); n = p; } n.connect(g); g.connect(o);
      }
      return [i, o];
    }
    function phaserUnit(amt, rate) {   // four swept all-pass stages mixed back against the dry signal
      const C = M.ctx, i = C.createGain(), o = C.createGain(), w = clamp(amt, 0, 1), l = C.createOscillator(); l.frequency.value = rate || 0.4; l.start(); oscs.push(l);
      i.connect(o); let n = i;
      for (const f of [440, 880, 1600, 2900]) { const a = filt('allpass', f, 0.6), g = C.createGain(); g.gain.value = f * 0.6; l.connect(g); g.connect(a.frequency); n.connect(a); n = a; }
      const wg = C.createGain(); wg.gain.value = w; n.connect(wg); wg.connect(o); o.gain.value = 1 / Math.sqrt(1 + w * w); return [i, o];
    }
    function tremoloUnit(amt, rate) {   // amplitude wobble; default rate is eighth notes at the tempo
      const g = M.ctx.createGain(), w = clamp(amt, 0, 1); g.gain.value = 1 - w / 2; lfo(rate || (M.bpm / 60) * 2, w / 2, g.gain); return [g, g];
    }
    function sendTo(node, amt, dlyAmt) { if (amt > 0 && M.reverb !== 'off') { const g = M.ctx.createGain(); g.gain.value = amt; node.connect(g); g.connect(bus.rev); } if (dlyAmt > 0) { const g = M.ctx.createGain(); g.gain.value = dlyAmt; node.connect(g); g.connect(bus.dly); } }
    const dk = (x) => x * (cur && cur.decay > 0 ? cur.decay : 1);   // part `decay` stretches envelopes
    function adsr(g, t, a, d, s, r, peak, dur) { d = dk(d); r = dk(r); const p = g.gain; p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a); p.setTargetAtTime(peak * s, t + a, d / 3); const rel = t + Math.max(a + 0.01, dur); p.setTargetAtTime(0.0001, rel, r / 4); return rel + r + 0.05; }
    function pulseWave(duty) {
      const k = Math.round(clamp(duty == null ? 0.25 : duty, 0.05, 0.5) * 40) / 40; if (pulses[k]) return pulses[k];
      const n = 48, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) re[i] = (2 / (i * Math.PI)) * Math.sin(i * Math.PI * k);
      return (pulses[k] = M.ctx.createPeriodicWave(re, im));
    }
    function setWave(o, w, duty) { if (w === 'pulse') { o.setPeriodicWave(pulseWave(duty)); return; } o.type = w === 'saw' ? 'sawtooth' : w === 'tri' ? 'triangle' : (w === 'sine' || w === 'square' || w === 'sawtooth' || w === 'triangle') ? w : 'sawtooth'; }
    function oscNode(type, f, t, detune) {
      const o = M.ctx.createOscillator(), tonal = cur && !curDrum;
      if (tonal && cur.wave && type !== 'sine') setWave(o, cur.wave, cur.duty); else o.type = type;
      o.frequency.setValueAtTime(f, t); const dt = (detune || 0) + (tonal && cur.detune ? cur.detune : 0); if (dt) o.detune.value = dt; return o;
    }
    function slide(osc, f, t, dur, o) { if (o && o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f * Math.pow(2, o.slide / 12)), t + Math.max(0.03, dur)); }
    function noiseNode(t, dur) { const s = M.ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.1); return s; }
    function filt(type, f, q) { const x = M.ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q == null ? 1 : q; return x; }
    function kickDuck(t, o) { if (o && o.noDuck) return; const d = bus.duck.gain, floor = fx.duck || 0.55; d.cancelScheduledValues(t); d.setValueAtTime(1, t); d.linearRampToValueAtTime(floor, t + 0.01); d.setTargetAtTime(1, t + 0.05, 0.09); }
    function metal(t, v, o, base, bpf, len, level) {
      const C = M.ctx, g = C.createGain(), bp = filt('bandpass', bpf, 1.2), hp = filt('highpass', bpf * 0.72, 0.7);
      for (const r of [1, 1.4471, 1.9523]) { const s = oscNode('square', base * r, t); s.connect(bp); s.start(t); s.stop(t + len + 0.02); }
      const nz = noiseNode(t, len - 0.08), ng = C.createGain(); ng.gain.value = 0.5; nz.connect(ng); ng.connect(bp);
      g.gain.setValueAtTime(level * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); bp.connect(hp); hp.connect(g); g.connect(out(o, true)); return g;
    }
    function burst(t, v, o, type, f, q, len, level, send) { const C = M.ctx, n = noiseNode(t, len), x = filt(type, f, q), g = C.createGain(); g.gain.setValueAtTime(level * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(x); x.connect(g); g.connect(out(o, true)); if (send) sendTo(g, send, 0); return g; }

    const V = {
      kick(t, f, dur, v, o) {
        const C = M.ctx, g = C.createGain(), b = oscNode('sine', 180, t); b.frequency.exponentialRampToValueAtTime(f || 46, t + 0.07); b.frequency.exponentialRampToValueAtTime(38, t + 0.35);
        g.gain.setValueAtTime(1.1 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dk(0.42));
        const sh = C.createWaveShaper(); { const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; c[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); } sh.curve = c; }
        b.connect(sh); sh.connect(g); g.connect(out(o, true)); b.start(t); b.stop(t + dk(0.42) + 0.08);
        const n = noiseNode(t, 0.03), nf = filt('highpass', 2500), ng = C.createGain(); ng.gain.setValueAtTime(0.35 * v, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.025); n.connect(nf); nf.connect(ng); ng.connect(out(o, true));
        kickDuck(t, o);
      },
      kick808(t, f, dur, v, o) {   // long, pitched sub kick
        const C = M.ctx, g = C.createGain(), b = oscNode('sine', 120, t), len = dk(0.9); b.frequency.exponentialRampToValueAtTime(f || 44, t + 0.06);
        g.gain.setValueAtTime(1.0 * v, t); g.gain.setTargetAtTime(0.0001, t + 0.08, len / 4); const sh = C.createWaveShaper(); sh.curve = driveCurve(0.2);
        b.connect(sh); sh.connect(g); g.connect(out(o, true)); b.start(t); b.stop(t + len + 0.1); kickDuck(t, o);
      },
      snare(t, f, dur, v, o) {
        const C = M.ctx, gA = C.createGain(), gB = C.createGain(), n1 = noiseNode(t, 0.25), n2 = noiseNode(t, 0.25), f1 = filt('bandpass', 1800, 0.9), f2 = filt('highpass', 5200, 0.7);
        gA.gain.setValueAtTime(0.55 * v, t); gA.gain.exponentialRampToValueAtTime(0.001, t + dk(0.19)); gB.gain.setValueAtTime(0.3 * v, t); gB.gain.exponentialRampToValueAtTime(0.001, t + dk(0.12));
        n1.connect(f1); f1.connect(gA); n2.connect(f2); f2.connect(gB); gA.connect(out(o, true)); gB.connect(out(o, true)); sendTo(gA, 0.25 + (o && o.send || 0), 0);
        const b = oscNode('triangle', 195, t), gb = C.createGain(); b.frequency.exponentialRampToValueAtTime(118, t + 0.06); gb.gain.setValueAtTime(0.5 * v, t); gb.gain.exponentialRampToValueAtTime(0.001, t + 0.1); b.connect(gb); gb.connect(out(o, true)); b.start(t); b.stop(t + 0.15);
      },
      snare2(t, f, dur, v, o) {   // tight, dry snare
        const g = burst(t, v, o, 'bandpass', 3200, 0.8, dk(0.1), 0.6, 0.12 + (o && o.send || 0)), C = M.ctx, b = oscNode('triangle', 240, t), gb = C.createGain(); void g;
        b.frequency.exponentialRampToValueAtTime(170, t + 0.04); gb.gain.setValueAtTime(0.4 * v, t); gb.gain.exponentialRampToValueAtTime(0.001, t + 0.06); b.connect(gb); gb.connect(out(o, true)); b.start(t); b.stop(t + 0.1);
      },
      clap(t, f, dur, v, o) { for (let i = 0; i < 4; i++) { const tt = t + i * 0.011, n = noiseNode(tt, 0.2), bf = filt('bandpass', 1400, 1.4), g = M.ctx.createGain(); g.gain.setValueAtTime(0.4 * v, tt); g.gain.exponentialRampToValueAtTime(0.001, tt + (i === 3 ? dk(0.22) : 0.02)); n.connect(bf); bf.connect(g); g.connect(out(o, true)); if (i === 3) sendTo(g, 0.4, 0); } },
      rim(t, f, dur, v, o) { const C = M.ctx, b = oscNode('triangle', 520, t), g = C.createGain(); g.gain.setValueAtTime(0.5 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dk(0.04)); b.connect(g); g.connect(out(o, true)); b.start(t); b.stop(t + 0.08); burst(t, v, o, 'bandpass', 2600, 2, 0.02, 0.3, 0.15); },
      hat(t, f, dur, v, o, open) { metal(t, v, o, 248, 9000, open ? dk(0.42) : dk(0.055), 0.16); },
      ohat(t, f, dur, v, o) { V.hat(t, f, dur, v, o, true); },
      ride(t, f, dur, v, o) { const g = metal(t, v, o, 190, 6000, dk(0.9), 0.1); sendTo(g, 0.2, 0); },
      crash(t, f, dur, v, o) { burst(t, v, o, 'highpass', 4200, 0.5, dk(1.6), 0.28, 0.3); },
      shaker(t, f, dur, v, o) { const C = M.ctx, n = noiseNode(t, 0.1), x = filt('highpass', 7000, 0.7), g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.18 * v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + dk(0.07)); n.connect(x); x.connect(g); g.connect(out(o, true)); },
      cowbell(t, f, dur, v, o) { const C = M.ctx, bp = filt('bandpass', 800, 1.5), g = C.createGain(); for (const fr of [540, 800]) { const s = oscNode('square', fr, t); s.connect(bp); s.start(t); s.stop(t + dk(0.35) + 0.05); } g.gain.setValueAtTime(0.3 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dk(0.35)); bp.connect(g); g.connect(out(o, true)); },
      tom(t, f, dur, v, o) { const C = M.ctx, b = oscNode('sine', (f || 160) * 1.6, t), g = C.createGain(); b.frequency.exponentialRampToValueAtTime(f || 160, t + 0.09); g.gain.setValueAtTime(0.8 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dk(0.32)); b.connect(g); g.connect(out(o, true)); b.start(t); b.stop(t + dk(0.32) + 0.08); sendTo(g, 0.2, 0); },
      bass(t, f, dur, v, o) {
        const C = M.ctx, sub = oscNode('sine', f, t), saw = oscNode('sawtooth', f, t), sq = oscNode('square', f * 0.5, t), lp = filt('lowpass', 200, 6), g = C.createGain(), gs = C.createGain();
        lp.frequency.setValueAtTime(clamp(f * 9, 300, 2600), t); lp.frequency.exponentialRampToValueAtTime(clamp(f * 2.2, 90, 500), t + Math.min(dk(0.35), dur));
        saw.connect(lp); sq.connect(lp); lp.connect(g); sub.connect(gs); gs.gain.value = 0.7; gs.connect(g);
        const end = adsr(g, t, 0.006, 0.12, 0.7, 0.08, 0.55 * v, dur); g.connect(out(o)); [sub, saw, sq].forEach(x => { x.start(t); x.stop(end); });
      },
      sub(t, f, dur, v, o) { const s = oscNode('sine', f, t), g = M.ctx.createGain(); const end = adsr(g, t, 0.02, 0.1, 0.9, 0.15, 0.6 * v, dur); s.connect(g); g.connect(out(o)); s.start(t); s.stop(end); },
      synth(t, f, dur, v, o) {   // one oscillator (`wave`, default saw) with a sub and a filter envelope: the general-purpose voice
        const C = M.ctx, a = oscNode('sawtooth', f, t), b = oscNode('sine', f * 0.5, t), lp = filt('lowpass', 1000, 2.5), g = C.createGain(), bg = C.createGain();
        slide(a, f, t, dur, o); slide(b, f * 0.5, t, dur, o);
        lp.frequency.setValueAtTime(clamp(f * 7, 500, 9000), t); lp.frequency.setTargetAtTime(clamp(f * 2.2, 200, 4000), t + 0.01, dk(0.12));
        bg.gain.value = 0.35; a.connect(lp); b.connect(bg); bg.connect(lp); lp.connect(g);
        const end = adsr(g, t, o && o.attack != null ? o.attack : 0.005, 0.2, 0.6, o && o.release != null ? o.release : 0.1, 0.3 * v, dur); g.connect(out(o));
        sendTo(g, o && o.send != null ? o.send : 0.2, o && o.delay != null ? o.delay : 0.1); [a, b].forEach(x => { x.start(t); x.stop(end); });
      },
      chip(t, f, dur, v, o) {   // pulse wave (`duty` 0.125 / 0.25 / 0.5), square envelope: 8-bit leads and bass
        const C = M.ctx, s = oscNode('square', f, t), g = C.createGain(); if (!(o && o.wave)) s.setPeriodicWave(pulseWave(o && o.duty)); slide(s, f, t, dur, o);
        const end = adsr(g, t, 0.002, 0.08, 0.75, 0.03, 0.2 * v, dur); s.connect(g); g.connect(out(o)); sendTo(g, o && o.send != null ? o.send : 0.08, o && o.delay != null ? o.delay : 0.1); s.start(t); s.stop(end);
      },
      pluck(t, f, dur, v, o) {
        const C = M.ctx, a = oscNode('triangle', f, t), b = oscNode('sawtooth', f, t, 4), lp = filt('lowpass', f * 6, 2), g = C.createGain(), len = dk(Math.max(0.18, Math.min(dur, 0.6)));
        lp.frequency.setValueAtTime(clamp(f * 8, 600, 9000), t); lp.frequency.exponentialRampToValueAtTime(clamp(f * 1.5, 200, 3000), t + 0.25);
        a.connect(lp); b.connect(lp); lp.connect(g); g.gain.setValueAtTime(0.42 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
        g.connect(out(o)); sendTo(g, o && o.send != null ? o.send : 0.25, o && o.delay != null ? o.delay : 0.15); a.start(t); b.start(t); a.stop(t + len + 0.1); b.stop(t + len + 0.1);
      },
      lead(t, f, dur, v, o) {
        const C = M.ctx, a = oscNode('sawtooth', f, t, -7), b = oscNode('sawtooth', f, t, 7), c = oscNode('square', f * 0.5, t), lp = filt('lowpass', 1200, 3), g = C.createGain(), vib = oscNode('sine', 5.5, t), vg = C.createGain();
        const prev = lastNote.lead; if (prev && o && o.glide) { a.frequency.setValueAtTime(prev, t); b.frequency.setValueAtTime(prev, t); a.frequency.exponentialRampToValueAtTime(f, t + 0.06); b.frequency.exponentialRampToValueAtTime(f, t + 0.06); } lastNote.lead = f;
        vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.006, t + 0.25); vib.connect(vg); vg.connect(a.frequency); vg.connect(b.frequency);
        lp.frequency.setValueAtTime(clamp(f * 4, 800, 6000), t); lp.frequency.exponentialRampToValueAtTime(clamp(f * 2, 500, 3500), t + 0.3);
        a.connect(lp); b.connect(lp); const cg = C.createGain(); cg.gain.value = 0.35; c.connect(cg); cg.connect(lp); lp.connect(g);
        const end = adsr(g, t, 0.02, 0.15, 0.75, 0.12, 0.26 * v, dur); g.connect(out(o)); sendTo(g, o && o.send != null ? o.send : 0.3, o && o.delay != null ? o.delay : 0.25); [a, b, c, vib].forEach(x => { x.start(t); x.stop(end); });
      },
      pad(t, f, dur, v, o) {
        const C = M.ctx, lp = filt('lowpass', 900, 0.8), g = C.createGain(), lfo = oscNode('sine', 0.18, t), lg = C.createGain();
        lg.gain.value = 320; lfo.connect(lg); lg.connect(lp.frequency); lp.frequency.value = clamp(f * 3.2, 500, 2400);
        const dl = C.createDelay(0.05), lf2 = oscNode('sine', 0.35, t), l2g = C.createGain(); dl.delayTime.value = 0.014; l2g.gain.value = 0.003; lf2.connect(l2g); l2g.connect(dl.delayTime); dl.connect(lp); lf2.start(t); lf2.stop(t + dur + dk(0.9) + 0.3);
        for (const d of [-8, 8]) { const s = oscNode('sawtooth', f, t, d); s.connect(dl); s.connect(lp); s.start(t); s.stop(t + dur + dk(0.9) + 0.3); }
        lp.connect(g); const end = adsr(g, t, Math.min(0.6, dur * 0.35), 0.3, 0.85, 0.9, 0.11 * v, dur); g.connect(out(o)); sendTo(g, o && o.send != null ? o.send : 0.5, 0); lfo.start(t); lfo.stop(end);
      },
      strings(t, f, dur, v, o) {   // bowed ensemble: slow attack, two detuned saws
        const C = M.ctx, lp = filt('lowpass', clamp(f * 4, 600, 5000), 0.6), g = C.createGain(); const stop = t + dur + dk(0.6) + 0.2;
        for (const d of [-10, 9]) { const s = oscNode('sawtooth', f, t, d); s.connect(lp); s.start(t); s.stop(stop); }
        lp.connect(g); adsr(g, t, Math.min(0.35, Math.max(0.05, dur * 0.4)), 0.3, 0.9, 0.6, 0.13 * v, dur); g.connect(out(o)); sendTo(g, o && o.send != null ? o.send : 0.45, 0);
      },
      brass(t, f, dur, v, o) {   // stabs and swells: the filter opens with the attack
        const C = M.ctx, lp = filt('lowpass', f, 1.5), g = C.createGain(); const stop = t + dur + dk(0.25) + 0.15;
        lp.frequency.setValueAtTime(clamp(f * 1.2, 150, 2000), t); lp.frequency.linearRampToValueAtTime(clamp(f * 6, 800, 7000), t + 0.06); lp.frequency.setTargetAtTime(clamp(f * 3, 500, 4000), t + 0.08, 0.2);
        for (const d of [-5, 5]) { const s = oscNode('sawtooth', f, t, d); s.connect(lp); s.start(t); s.stop(stop); }
        lp.connect(g); adsr(g, t, 0.03, 0.2, 0.75, 0.25, 0.22 * v, dur); g.connect(out(o)); sendTo(g, o && o.send != null ? o.send : 0.3, o && o.delay != null ? o.delay : 0);
      },
      organ(t, f, dur, v, o) {   // three drawbars (8', 4', 2'), no decay while held
        const C = M.ctx, g = C.createGain(); for (const [r, a] of [[1, 1], [2, 0.5], [4, 0.22]]) { const s = oscNode('sine', f * r, t), pg = C.createGain(); pg.gain.value = a; s.connect(pg); pg.connect(g); s.start(t); s.stop(t + dur + dk(0.1) + 0.1); }
        adsr(g, t, 0.006, 0.05, 1, 0.08, 0.16 * v, dur); g.connect(out(o)); sendTo(g, o && o.send != null ? o.send : 0.3, 0);
      },
      keys(t, f, dur, v, o) {
        const C = M.ctx, g = C.createGain(); const parts = [[1, 1, 'sine'], [2, 0.45, 'sine'], [3, 0.2, 'triangle'], [4, 0.1, 'sine']];
        for (const [r, a, ty] of parts) { const s = oscNode(ty, f * r, t), pg = C.createGain(); pg.gain.setValueAtTime(a, t); pg.gain.exponentialRampToValueAtTime(a * (r === 1 ? 0.4 : 0.05), t + dk(0.6)); s.connect(pg); pg.connect(g); s.start(t); s.stop(t + dur + dk(0.6)); }
        adsr(g, t, 0.004, 0.5, 0.35, 0.3, 0.3 * v, dur); g.connect(out(o)); sendTo(g, o && o.send != null ? o.send : 0.35, o && o.delay != null ? o.delay : 0.12);
      },
      bell(t, f, dur, v, o) {
        const C = M.ctx, car = oscNode('sine', f, t), mod = oscNode('sine', f * 3.5, t), mg = C.createGain(), g = C.createGain(), len = dk(Math.max(0.6, Math.min(dur * 2, 2.2)));
        mg.gain.setValueAtTime(f * 1.8 * v, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.5); mod.connect(mg); mg.connect(car.frequency);
        g.gain.setValueAtTime(0.35 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); car.connect(g); g.connect(out(o)); sendTo(g, o && o.send != null ? o.send : 0.55, o && o.delay != null ? o.delay : 0.2);
        car.start(t); mod.start(t); car.stop(t + len + 0.2); mod.stop(t + len + 0.2);
      },
      choir(t, f, dur, v, o) {
        const C = M.ctx, g = C.createGain(), mix = C.createGain();
        for (const [fc, q, a] of [[600, 6, 1], [1040, 8, 0.6], [2250, 10, 0.25]]) { const bp = filt('bandpass', fc, q), bg = C.createGain(); bg.gain.value = a; mix.connect(bp); bp.connect(bg); bg.connect(g); }
        for (const d of [-6, 5]) { const s = oscNode('sawtooth', f, t, d); s.connect(mix); s.start(t); s.stop(t + dur + dk(1.1) + 0.4); }
        const end = adsr(g, t, Math.min(0.8, dur * 0.4), 0.4, 0.9, 1.1, 0.5 * v, dur); g.connect(out(o)); sendTo(g, o && o.send != null ? o.send : 0.6, 0); void end;
      },
      drone(t, f, dur, v, o) {
        const C = M.ctx, g = C.createGain(), lp = filt('lowpass', 500, 2), a = oscNode('sawtooth', f, t, -4), b = oscNode('sine', f * 0.5, t), c = oscNode('sawtooth', f * 1.005, t, 4), lfo = oscNode('sine', 0.11, t), lg = C.createGain();
        lg.gain.value = 180; lfo.connect(lg); lg.connect(lp.frequency); a.connect(lp); c.connect(lp); lp.connect(g); const bg = C.createGain(); bg.gain.value = 0.6; b.connect(bg); bg.connect(g);
        const end = adsr(g, t, Math.min(1, dur * 0.3), 0.5, 0.9, 1.4, 0.3 * v, dur); g.connect(out(o)); sendTo(g, 0.35, 0); [a, b, c, lfo].forEach(x => { x.start(t); x.stop(end); });
      },
      noise(t, f, dur, v, o) { const n = noiseNode(t, dur + dk(0.15)), bp = filt(o && o.type || 'bandpass', f || 1200, o && o.q != null ? o.q : 0.8), g = M.ctx.createGain(); const end = adsr(g, t, o && o.attack != null ? o.attack : 0.01, 0.1, 0.8, o && o.release != null ? o.release : 0.15, 0.35 * v, dur); n.connect(bp); bp.connect(g); g.connect(out(o)); sendTo(g, o && o.send != null ? o.send : 0.2, 0); void end; },
    };
    const DRUMS = { kick: 1, kick808: 1, snare: 1, snare2: 1, clap: 1, rim: 1, hat: 1, ohat: 1, ride: 1, crash: 1, shaker: 1, cowbell: 1, tom: 1 };
    // Every voice is called through here so its tone options are in reach while it builds its nodes.
    function voice(name, t, f, dur, v, o) {
      const fn = V[name]; if (!fn) return; const pc = cur, pd = curDrum; cur = o || null; curDrum = !!DRUMS[name];
      try { fn(t, f, dur, v, o); } finally { cur = pc; curDrum = pd; }
    }

    // ---------- theory ----------
    // `sc` is the bar's scale: a named chord's (the song's scale fitted to its tones) or the song's.
    function degreeToMidi(deg, octave, rootDeg, sc) {
      sc = sc || M.scale; const n = sc.length, d = deg + (rootDeg || 0), oct = Math.floor(d / n), idx = ((d % n) + n) % n;
      return 12 * (octave + 1) + M.key + M.shift + sc[idx] + 12 * oct;
    }
    // A named chord: a chord symbol in any key ('Am7', 'F#m7b5', 'Bbmaj9', 'C/E', 'E7#9') or a Roman numeral
    // against the song's key ('ii7', 'V7', 'bVII', 'viio7'; lowercase is minor, as written on a lead sheet).
    // It plays its own tones; melodic parts that follow it walk the song's scale with the chord's tones
    // swapped in, so a V7 in a minor key brings its leading tone and a bVII its flat seventh.
    function namedChord(s) {
      const t = T(); if (!t) return null; const k = s + '|' + M.key + '|' + M.scale.join(','); if (named.has(k)) return named.get(k);
      let c = null, rel = 0; const rn = /^[b#]?(?:[iv]+|[IV]+)/.test(s) ? t.RomanNumeral.get(s) : { empty: true };
      if (!rn.empty) {
        let q = rn.chordType || ''; if (!rn.major && !/^(m(?!aj)|o|ø|dim|\+|aug|5|sus)/.test(q)) q = q.indexOf('maj') === 0 ? 'mMaj' + q.slice(3) : 'm' + q;
        c = t.Chord.get('C' + q); rel = ((t.Interval.semitones(rn.interval) % 12) + 12) % 12;
      } else { c = t.Chord.get(s); if (!c.empty && c.tonic) rel = (((t.Note.chroma(c.tonic) - M.key) % 12) + 12) % 12; else c = null; }
      if (!c || c.empty || !c.intervals.length) { named.set(k, null); return null; }
      const semis = c.intervals.map(t.Interval.semitones), pcs = semis.map((x) => (((rel + x) % 12) + 12) % 12), sc = M.scale.slice();
      for (const pc of pcs) { if (sc.indexOf(pc) >= 0) continue; for (const d of [1, -1]) { const n = (pc + d + 12) % 12, i = sc.indexOf(n); if (i >= 0 && pcs.indexOf(n) < 0) { sc[i] = pc; break; } } }
      sc.sort((a, b) => a - b); let root = sc.indexOf(rel); if (root < 0) { root = 0; for (let i = 0; i < sc.length; i++) if (sc[i] < rel) root = i; }
      const out = { root, semis, rel, scale: sc, name: s }; named.set(k, out); return out;
    }
    function chordDegrees(spec) {
      if (Array.isArray(spec)) return { root: spec[0], tones: spec.slice(1) };
      if (typeof spec === 'string') { const m = /^(-?\d)(?::?([a-z]+\d?|\d))?(?:\/(\d))?$/.exec(spec.trim()); if (!m) return namedChord(spec.trim()) || { root: 0, tones: [0, 2, 4] }; return { root: +m[1], tones: VOICINGS[m[2] || 'triad'] || VOICINGS.triad, inversion: m[3] ? +m[3] : 0 }; }
      if (typeof spec === 'object' && spec) return { root: spec.root || 0, tones: spec.tones || VOICINGS[spec.voicing] || [0, 2, 4], inversion: spec.inversion || 0 };
      return { root: spec | 0, tones: [0, 2, 4] };
    }
    // Inversion n lifts the n lowest tones an octave (by the scale's length in degrees).
    function invert(tones, n) { const a = tones.slice().sort((x, y) => x - y); for (let i = 0; i < (n || 0) && i < a.length; i++) a[i] += M.scale.length; return a; }
    // The MIDI notes a chord part plays this bar. A named chord plays its own tones from its root (a part's
    // `voicing` instead takes those degrees of the chord's fitted scale); `inversion` lifts the lowest notes.
    function chordMidis(chord, p) {
      if (!chord.semis) return chordTones(chord, p).map((d) => degreeToMidi(d + p.transpose, p.octave, chord.root));
      if (p.voicing && VOICINGS[p.voicing]) return invert(VOICINGS[p.voicing], p.inversion).map((d) => degreeToMidi(d + p.transpose, p.octave, chord.root, chord.scale));
      const base = degreeToMidi(p.transpose, p.octave, chord.root, chord.scale), a = chord.semis.map((x) => base + x).sort((x, y) => x - y);
      for (let i = 0; i < (p.inversion || 0) && i < a.length; i++) a[i] += 12; return a;
    }
    function chordTones(chord, p) { if (chord.semis) return chord.semis.slice(); let tones = p && p.voicing ? (VOICINGS[p.voicing] || chord.tones) : chord.tones; if (p && p.seventh) tones = tones.concat([6]); return invert(tones, p && p.inversion != null ? p.inversion : chord.inversion); }
    // Effects punch through: dip the whole score for a beat. Called by every stinger and hit;
    // a game that plays an effect of its own (an engine tone, a hit written outside the kit) calls M.duck().
    function duck(depth, ms, at) {
      const C = ensure(); const g = bus.fxDuck.gain, t = at == null ? C.currentTime : at, d = clamp(depth == null ? 0.5 : depth, 0, 1), hold = (ms == null ? 140 : ms) / 1000;
      g.cancelScheduledValues(t); g.setValueAtTime(Math.min(g.value, 1), t); g.linearRampToValueAtTime(d, t + 0.008); g.setValueAtTime(d, t + 0.008 + hold); g.setTargetAtTime(1, t + 0.008 + hold, 0.07);
    }
    function play(name, midi, dur, vel, o) {
      const C = ensure(); if (!V[name]) return; const t = (o && o.at) || C.currentTime + 0.01;
      if (o && o.dest && (o.dest === bus.sfx || o.dest === sfxOut) && !(o.noDuckMusic)) duck(o.duck, o.duckMs, t);
      voice(name, t, midi == null ? null : (name === 'noise' ? midi : mtof(midi)), dur || 0.25, vel == null ? 0.8 : vel, o);
    }

    // ---------- pattern parsing ----------
    function parseSteps(s) { const a = []; if (!s) return a; for (let i = 0; i < s.length; i++) { const c = s[i]; a.push(c === 'x' ? 0.8 : c === 'X' ? 1 : c >= '1' && c <= '9' ? (c.charCodeAt(0) - 48) / 9 : 0); } return a; }
    function parseProb(p) { if (p == null) return null; if (typeof p === 'number') return [clamp(p, 0, 1)]; const a = []; for (let i = 0; i < p.length; i++) { const c = p[i]; a.push(c >= '0' && c <= '9' ? (c.charCodeAt(0) - 48) / 9 : 1); } return a.length ? a : null; }
    function parseNotes(s, N) { // -> array per step: {deg, len} | 'hold' | null
      if (Array.isArray(s)) { const a = new Array(N).fill(null); for (const [st, deg, len, vel] of s) a[st % N] = { deg, len: len || 1, vel: vel == null ? 0.8 : vel }; return a; }
      const a = []; let i = 0; while (i < s.length) { const c = s[i]; if (c === '.') a.push(null); else if (c === '-') a.push('hold'); else if (c >= '0' && c <= '9') a.push({ deg: c.charCodeAt(0) - 48, len: 1, vel: 0.8 }); else if (c >= 'a' && c <= 'g') a.push({ deg: c.charCodeAt(0) - 97 + 7, len: 1, vel: 0.8 }); else a.push(null); i++; }
      for (let k = 0; k < a.length; k++) if (a[k] && a[k] !== 'hold') { let j = k + 1; while (j < a.length && a[j] === 'hold') { a[k].len++; j++; } }
      return a;
    }
    function compilePart(name, p, N) {
      const c = { name, voice: p.voice || 'pluck', octave: p.octave == null ? 4 : p.octave, min: p.min || 0, max: p.max == null ? 1.01 : p.max, follow: p.follow !== false, gain: p.gain == null ? 1 : p.gain,
        opts: { send: p.send, delay: p.delay, glide: p.glide, type: p.type, q: p.q, attack: p.attack, release: p.release, noDuck: p.noDuck, pan: p.pan, cutoff: p.cutoff, res: p.res, drive: p.drive, decay: p.decay, detune: p.detune, wave: p.wave, duty: p.duty, slide: p.slide, chorus: p.chorus, phaser: p.phaser, tremolo: p.tremolo, rate: p.rate },
        chord: !!p.chord, seventh: !!p.seventh, hold: p.hold, voicing: p.voicing, inversion: p.inversion, arp: p.arp || null, every: p.every || 1, transpose: p.transpose || 0, prob: parseProb(p.prob), humanize: p.humanize };
      c.steps = parseSteps(p.steps || (p.notes || p.chord || p.arp ? '' : 'x...x...x...x...'));
      c.vel = p.vel ? parseSteps(p.vel) : null; c.notes = p.notes ? parseNotes(p.notes, N) : null; c.stepLen = p.len || 1; c.bars = p.bars || null; // bars: array of step/notes per bar
      if (p.bars) c.barPatterns = p.bars.map(b => ({ steps: parseSteps(b.steps || ''), notes: b.notes ? parseNotes(b.notes, N) : null }));
      if (p.fill) c.fill = { steps: parseSteps(p.fill.steps || ''), notes: p.fill.notes ? parseNotes(p.fill.notes, N) : null };
      return c;
    }

    // ---------- song / sections ----------
    function song(def) {
      M.stepsPerBar = def.stepsPerBar || opts.stepsPerBar || 16; M.shift = 0;
      songDef = { chords: (def.chords || [0]).map(chordDegrees), parts: {}, sections: def.sections || null, bpm: def.bpm, stepsPerBar: M.stepsPerBar };
      varMeter = false; barStep0 = -1; for (const k in songDef.sections || {}) if (songDef.sections[k] && songDef.sections[k].stepsPerBar) varMeter = true;
      for (const k in def.parts) if (def.parts[k]) songDef.parts[k] = compilePart(k, def.parts[k], M.stepsPerBar);
      if (def.bpm) setBpm(def.bpm);
      section = null; secBar = 0; M.bar = 0;
      if (songDef.sections) { const first = def.start || Object.keys(songDef.sections)[0]; enterSection(first); }
    }
    function enterSection(name) {
      const s = songDef.sections && songDef.sections[name]; if (!s) return; section = Object.assign({ name }, s); M.sectionName = name; secBar = 0;
      if (s.bpm) setBpm(s.bpm); section.bpmFrom = M.bpm; M.shift = s.transpose || 0; if (s.intensity != null) applyIntensity(s.intensity, 0.5);
      section.intensityFrom = M.intensity;
    }
    function partActive(p) {
      if (M.intensity < p.min || M.intensity >= p.max) return false;
      if (section) { if (section.only && section.only.indexOf(p.name) < 0) return false; if (section.without && section.without.indexOf(p.name) >= 0) return false; }
      return true;
    }
    function chordAt(bar) { const list = (section && section.chords) ? section.chords.map(chordDegrees) : songDef.chords; return list[((bar % list.length) + list.length) % list.length]; }
    // Once per bar: tempo ramp, fades in and out.
    function barStart(t) {
      if (!section) return; const bars = section.bars, barSecs = (60 / M.bpm / 4) * barN;
      if (section.bpmTo && bars > 1) setBpm(section.bpmFrom + (section.bpmTo - section.bpmFrom) * Math.min(1, secBar / (bars - 1)));
      // intensityTo builds the section on its own: parts enter by their `min` as the ramp passes them.
      if (section.intensityTo != null && bars > 1) applyIntensity(section.intensityFrom + (section.intensityTo - section.intensityFrom) * Math.min(1, secBar / (bars - 1)), barSecs / 2);
      if (secBar === 0) { if (section.fadeIn) fadeTo(1, section.fadeIn * barSecs, t, 0); else if (bus.fade && bus.fade.gain.value < 0.999) fadeTo(1, 0.05, t); }
      if (section.fadeOut && bars && secBar === Math.max(0, bars - section.fadeOut)) fadeTo(0, section.fadeOut * barSecs, t, 1);
    }

    // A stab in a chord part's `steps` rings until the part's next hit (or the bar's end).
    function gapAfter(steps, s, N) { let j = s + 1; while (j < N && !(steps[j] > 0)) j++; return j - s; }
    // A section's own `stepsPerBar` changes the meter from its first bar. Songs that set none keep
    // the flat bar = step / stepsPerBar arithmetic; otherwise bars are counted as they are played.
    function meter() { return (section && section.stepsPerBar) || songDef.stepsPerBar; }
    function locate(stepIndex) {
      if (!varMeter) { const N = songDef.stepsPerBar; barN = N; return [N, Math.floor(stepIndex / N), stepIndex % N]; }
      if (barStep0 < 0 || stepIndex < barStep0) { barStep0 = 0; barNo = 0; barN = meter(); }
      while (stepIndex >= barStep0 + barN) { barStep0 += barN; barNo++; barN = meter(); }
      M.stepsPerBar = barN; return [barN, barNo, stepIndex - barStep0];
    }
    // schedule every part for one 16th step. `stepIndex` counts from song start; `t` is audio time.
    function stepAt(stepIndex, t) {
      if (!songDef || !M.ctx) return;
      const [N, bar, s] = locate(stepIndex), spb = 60 / M.bpm / 4, chord = chordAt(section ? secBar : bar);
      if (s === 0) { M.bar = bar; barStart(t); for (const cb of barCbs) { try { cb(bar, t); } catch (e) { /* visuals must not kill the music */ } } }
      const lastBar = !!(section && section.bars && secBar === section.bars - 1);
      for (const k in songDef.parts) {
        const p = songDef.parts[k]; if (!partActive(p)) continue;
        if (p.prob) { const pr = p.prob[s % p.prob.length]; if (pr < 1 && Math.random() >= pr) continue; }
        const bp = lastBar && p.fill ? p.fill : p.barPatterns ? p.barPatterns[(section ? secBar : bar) % p.barPatterns.length] : null;
        const steps = bp ? bp.steps : p.steps, notes = bp ? bp.notes : p.notes;
        const hz = p.humanize != null ? p.humanize : M.humanize, swing = (s % 2 === 1) ? M.swing * spb : 0, hum = hz ? (Math.random() - 0.5) * hz : 0, tt = t + swing + hum;
        const isDrum = DRUMS[p.voice];
        if (isDrum || (!notes && !p.chord && !p.arp)) { const v = steps[s] || 0; if (v > 0) voice(p.voice, tt, null, spb, v * p.gain * (p.vel ? (p.vel[s % p.vel.length] || 1) : 1), p.opts); continue; }
        if (p.chord) { if (s === 0 || (steps.length && steps[s] > 0)) { const len = (p.hold ? spb * p.hold : p.len || !steps.length ? spb * N * p.stepLen : spb * gapAfter(steps, s, N)) - 0.02; for (const m of chordMidis(chord, p)) voice(p.voice, tt, mtof(m), len, 0.8 * p.gain, p.opts); } continue; }
        if (p.arp) { const v = steps[s] || 0; if (v > 0) { const idx = Math.floor(stepIndex / p.every) % p.arp.length; voice(p.voice, tt, mtof(degreeToMidi(p.arp[idx] + p.transpose, p.octave, chord.root, chord.scale)), spb * p.stepLen, v * p.gain, p.opts); } continue; }
        if (!notes) continue; const n = notes[s % notes.length]; if (!n || n === 'hold') continue;
        voice(p.voice, tt, mtof(degreeToMidi(n.deg + p.transpose, p.octave, p.follow ? chord.root : 0, p.follow ? chord.scale : null)), spb * n.len - 0.01, n.vel * p.gain, p.opts);
      }
      if (s === N - 1 && section) { secBar++; if (section.bars && secBar >= section.bars) { const nxt = pending || section.next; pending = null; if (nxt && nxt !== section.name) enterSection(nxt); else { secBar = 0; section.bpmFrom = section.bpmTo ? section.bpmFrom : M.bpm; } } else if (pending) { enterSection(pending); pending = null; } }
    }

    // ---------- transport ----------
    function tick() {
      const C = M.ctx;
      while (nextTime < C.currentTime + 0.12) { stepAt(nextStep, nextTime); nextStep++; nextTime += 60 / M.bpm / 4; }
    }
    function start() { if (M.disposed) return; const C = ensure(); if (M.running) return; M.running = true; M.started = true; if (!opts.context && !opts.another) live = M; nextStep = 0; nextTime = C.currentTime + 0.05; M.bar = 0; secBar = 0; barStep0 = -1; if (songDef && songDef.sections && !section) enterSection(Object.keys(songDef.sections)[0]); timer = setInterval(tick, 25); }
    function stop() { M.running = false; clearInterval(timer); timer = null; }
    // stop() keeps the mixer (compressor, reverb, echo loop, effect LFOs) wired to the speakers, so a
    // second instance on the same context runs a second full graph. dispose() fades this instance out
    // over `secs` (default 0.08; 0 cuts now), unplugs it and stops its LFOs. It is final: start() is a no-op after it.
    function dispose(secs) {
      stop(); if (M.disposed) return; M.disposed = true; pending = null; if (live === M) live = null;
      if (!M.ctx || !bus.vol) return;
      const s = secs == null ? 0.08 : Math.max(0, secs), t = now(), g = bus.trim.gain, v = bus.vol;
      const cut = () => { try { v.disconnect(); } catch (e) { /* already unplugged */ } for (const l of oscs.splice(0)) { try { l.stop(); } catch (e) { /* never started */ } } };
      if (s === 0) return cut();
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + s);
      setTimeout(cut, s * 1000 + 50);
    }
    function attach() { ensure(); attached = true; M.running = false; }
    function mute(on) { M.muted = on == null ? !M.muted : !!on; if (bus.master) bus.master.gain.setTargetAtTime(M.muted ? 0 : 1, now(), 0.02); return M.muted; }
    function sectionSwitch(name, immediate) { if (!songDef || !songDef.sections || !songDef.sections[name]) return; if (immediate) enterSection(name); else pending = name; }
    function beat() { if (!M.ctx) return 0; const spb = 60 / M.bpm; const t = attached ? now() : (now() - (nextTime - nextStep * spb / 4)); return ((t / spb) % 1 + 1) % 1; }

    // ---------- in-key one-shots for games ----------
    function hit(deg, o) { o = o || {}; const chord = songDef ? chordAt(section ? secBar : M.bar) : { root: 0 }; play(o.voice || 'pluck', degreeToMidi(deg || 0, o.octave == null ? 5 : o.octave, o.follow === false ? 0 : chord.root, o.follow === false ? null : chord.scale), o.dur || 0.2, o.vel == null ? 0.7 : o.vel, Object.assign({ dest: bus.sfx, send: 0.2 }, o)); }
    // note(voice, degree, octave, seconds, velocity, delaySeconds, partOptions): one in-key effect note at t.
    const cueAt = (t) => (name, deg, oct, dur, vel, dt, x) => play(name, name === 'noise' ? deg : degreeToMidi(deg, oct), dur, vel, Object.assign({ at: t + (dt || 0), dest: sfxOut }, x));
    const STINGERS = {
      win: (t) => [0, 2, 4, 7, 9, 11].forEach((d, i) => play('bell', degreeToMidi(d, 5), 0.6, 0.8, { at: t + i * 0.09, dest: sfxOut })),
      lose: (t) => { [4, 2, 0].forEach((d, i) => play('lead', degreeToMidi(d, 3), 0.35, 0.6, { at: t + i * 0.22, dest: sfxOut })); play('drone', degreeToMidi(0, 2), 1.6, 0.8, { at: t, dest: sfxOut }); },
      levelup: (t) => [0, 4, 7, 12].forEach((d, i) => play('keys', degreeToMidi(d, 5), 0.3, 0.8, { at: t + i * 0.07, dest: sfxOut })),
      danger: (t) => { play('tom', 70, 0.3, 1, { at: t, dest: sfxOut }); play('tom', 70, 0.3, 1, { at: t + 0.18, dest: sfxOut }); play('noise', 400, 0.6, 0.6, { at: t, type: 'lowpass', dest: sfxOut }); },
      pickup: (t) => [0, 4].forEach((d, i) => play('bell', degreeToMidi(d, 6), 0.25, 0.5, { at: t + i * 0.06, dest: sfxOut })),
      whoosh: (t) => play('noise', 1800, 0.35, 0.6, { at: t, type: 'bandpass', q: 0.6, attack: 0.12, dest: sfxOut }),
      explode: (t) => { play('noise', 300, 0.6, 1, { at: t, type: 'lowpass', dest: sfxOut }); play('kick', 42, 0.5, 1, { at: t, dest: sfxOut, noDuck: true }); },
      jump: (t, o, n) => n('chip', 0, 5, 0.14, 0.7, 0, { slide: 7, duty: 0.25 }),
      coin: (t, o, n) => { n('chip', 4, 6, 0.06, 0.6, 0, { duty: 0.5 }); n('chip', 7, 6, 0.24, 0.6, 0.06, { duty: 0.5 }); },
      hurt: (t, o, n) => { n('chip', 2, 4, 0.2, 0.8, 0, { slide: -9, duty: 0.5 }); n('noise', 900, 0, 0.12, 0.6, 0, { type: 'lowpass' }); },
      shoot: (t, o, n) => { n('chip', 7, 6, 0.09, 0.55, 0, { slide: -14, duty: 0.125 }); n('noise', 4000, 0, 0.05, 0.3, 0, { type: 'highpass' }); },
      menu: (t, o, n) => n('keys', 4, 5, 0.1, 0.45, 0, { duck: 0.85 }),
      select: (t, o, n) => { n('keys', 0, 5, 0.1, 0.6); n('keys', 4, 5, 0.18, 0.6, 0.07); },
      countdown: (t, o, n) => (o && o.go) ? n('bell', 7, 5, 0.6, 0.85) : n('bell', 0, 5, 0.25, 0.7),
      combo: (t, o, n) => { const d = Math.max(0, ((o && o.n) || 1) - 1); n('pluck', d % 14, 5, 0.18, 0.7); n('bell', (d % 14) + 7, 5, 0.25, 0.35, 0.02); },
      powerup: (t, o, n) => [0, 2, 4, 7, 9, 11, 14].forEach((d, i) => n('chip', d, 5, 0.06, 0.55, i * 0.045, { duty: 0.25 })),
      land: (t, o, n) => { play('tom', 90, 0.15, 0.7, { at: t, dest: sfxOut, duck: 0.8 }); n('noise', 500, 0, 0.08, 0.35, 0, { type: 'lowpass' }); },
      start: (t, o, n) => { [0, 2, 4].forEach((d, i) => n('keys', d, 5, 0.5, 0.65, i * 0.04)); n('bell', 7, 5, 0.7, 0.7, 0.16); },
      laser: () => sfx([, , 590, 0.01, 0.06, 0.13, 2, 1.8, -14, , , , , , , , , 0.6, 0.02]),
      zap: () => sfx([, , 1050, 0.01, 0.07, 0.17, 3, 0.5, 23, , , , , 0.5, , 0.1, , 0.6, 0.03]),
      boom: () => sfx([1.4, , 90, 0.02, 0.18, 0.6, 4, 2.6, , , , , , 1.1, , 0.4, , 0.4, 0.1]),
      blip: () => sfx([0.8, , 980, , 0.02, 0.06, 1, 1.6, , , 420, 0.03, , , , , , 0.7]),
      gameover: (t, o, n) => { [4, 3, 2, 0].forEach((d, i) => n('lead', d, 4, 0.4, 0.6, i * 0.3)); n('drone', 0, 2, 2.4, 0.8); n('tom', 0, 2, 0.3, 0.8, 1.2); },
    };
    // ZzFX (vendored at the end of this file): one array of numbers describes a whole effect, the format
    // the ZzFX sound designer exports. The samples are built once per array and replayed from a buffer.
    // Scale a buffer so its sounding part (10 ms windows within 30 dB of the loudest) has RMS SFX_RMS, peak under 1:
    // a ZzFX array's own volume and shape no longer decide how loud the effect is; `vol` does.
    function normalize(d, sr) {
      const W = Math.max(1, Math.round(sr / 100)), win = []; let mx = 0, pk = 0;
      for (let k = 0; k < d.length; k += W) { const end = Math.min(d.length, k + W); let e = 0; for (let j = k; j < end; j++) { e += d[j] * d[j]; pk = Math.max(pk, Math.abs(d[j])); } e /= end - k; win.push(e); if (e > mx) mx = e; }
      let sum = 0, n = 0; for (const e of win) if (e > mx * 1e-3) { sum += e; n++; } if (!n || !(sum > 0) || !(pk > 0)) return;
      const g = Math.min(SFX_RMS / Math.sqrt(sum / n), 0.98 / pk); for (let k = 0; k < d.length; k++) d[k] *= g;
    }
    function sfx(params, o) {
      o = o || {}; const Z = API.ZZFX; if (!Z || !Array.isArray(params)) return null; const C = ensure();
      const p = Array.from(params, (v) => (v == null ? undefined : v)), rnd = p[1] == null ? 0.05 : p[1]; p[1] = 0; const k = p.join(',');
      let buf = sfxBufs.get(k);
      if (!buf) { const d = Z.buildSamples.apply({ sampleRate: C.sampleRate }, p); normalize(d, C.sampleRate); buf = C.createBuffer(1, Math.max(1, d.length), C.sampleRate); buf.getChannelData(0).set(d); sfxBufs.set(k, buf); }
      const t = o.at || C.currentTime + 0.01, src = C.createBufferSource(), g = C.createGain(); src.buffer = buf;
      src.playbackRate.value = (o.pitch || 1) * (1 + rnd * (Math.random() * 2 - 1)); g.gain.value = o.vol == null ? 1 : o.vol; src.connect(g);
      let tail = g; if (o.pan && C.createStereoPanner) { const pn = C.createStereoPanner(); pn.pan.value = clamp(o.pan, -1, 1); g.connect(pn); tail = pn; }
      tail.connect(sfxOut); if (!o.noDuckMusic) duck(o.duck, o.duckMs, t); src.start(t); return src;
    }
    // Each stinger plays through its own gain at its STINGER_LEVEL, so the built-in cues sit at one loudness.
    // The gain is made once per stinger name, so a stinger whose notes ask for effects keeps one chain.
    function stinger(name, o) {
      ensure(); const f = STINGERS[name]; if (!f) return; const t = now() + 0.01;
      let g = stingerBus[name]; if (!g) { g = stingerBus[name] = M.ctx.createGain(); g.gain.value = STINGER_LEVEL[name] || 1; g.connect(bus.sfx); }
      const prev = sfxOut; sfxOut = g; try { f(t, o || {}, cueAt(t)); } finally { sfxOut = prev; }
    }
    function defineStinger(name, fn) { if (typeof fn === 'function') STINGERS[name] = fn; }

    // A preset is a finished score to start from; `patch` changes it part by part (null drops a part).
    function usePreset(name, patch) {
      const P = PRESETS[name]; if (!P) return false; patch = patch || {};
      if (P.scale && !patch.scale) M.scale = scaleOf(P.scale) || M.scale; if (patch.scale) M.scale = scaleOf(patch.scale) || M.scale;
      M.swing = clamp(patch.swing != null ? patch.swing : (P.swing || 0), 0, 0.3);
      const parts = Object.assign({}, P.parts, patch.parts || {}), norm = PRESET_NORM[name] || 1;
      if (norm !== 1) for (const k in parts) if (parts[k]) parts[k] = Object.assign({}, parts[k], { gain: (parts[k].gain == null ? 1 : parts[k].gain) * norm });
      song(Object.assign({}, P, patch, { parts, bpm: patch.bpm || P.bpm }));
      return true;
    }

    Object.assign(M, { create, ensure, now, play, hit, sfx, stinger, defineStinger, stingers: () => Object.keys(STINGERS), duck, song, usePreset, start, stop, dispose, attach, stepAt, mute, toggleMute: () => mute(), setIntensity: applyIntensity, setBpm,
      fade: (to, secs) => fadeTo(to, secs == null ? 1 : secs), section: sectionSwitch, beat, onBar: (fn) => barCbs.push(fn),
      degreeToMidi, chordDegrees, chordTones, chordMidis, scaleOf, mtof, voices: V, bus, sfxBus: () => bus.sfx, musicBus: () => bus.music, setLevel: (x) => { if (bus.music) bus.music.gain.setTargetAtTime(x, now(), 0.05); } });
    return M;
  }

  // ---------- presets: finished scores to start from (then make them the game's own) ----------
  const PRESETS = {
    chase: { bpm: 150, scale: 'harmonicMinor', chords: [0, 5, 3, 4],
      parts: {
        kick: { voice: 'kick', steps: 'x..x..x...x..x..' }, snare: { voice: 'snare2', steps: '....x.......x...', min: 0.3 },
        hat: { voice: 'hat', steps: 'x.x.x.x.x.x.x.x.', min: 0.5, pan: 0.3 }, shaker: { voice: 'shaker', steps: '.x.x.x.x.x.x.x.x', min: 0.6, pan: -0.3 },
        bass: { voice: 'bass', notes: '0.0.0.0.0.0.4.0.', octave: 2 }, strings: { voice: 'strings', chord: true, octave: 4, min: 0.2 },
        lead: { voice: 'brass', notes: '0...2...4...3-..', octave: 4, min: 0.75 }, crash: { voice: 'crash', bars: [{ steps: 'x' }, {}, {}, {}], min: 0.6 },
      },
      sections: { intro: { bars: 2, only: ['strings', 'hat', 'bass'], next: 'main' }, main: { bars: 8, next: 'main' } } },
    funk: { bpm: 108, scale: 'dorian', swing: 0.12, chords: ['07', '37'],
      parts: {
        kick: { voice: 'kick', steps: 'x.....x...x..x..' }, snare: { voice: 'snare', steps: '....x..3....x.3.', min: 0.2, fill: { steps: '....x..3x.x.xxXX' } },
        hat: { voice: 'hat', steps: 'x.x.x.x.x.x.x.x.', vel: '9.6.9.6.9.6.9.6.', min: 0.4, pan: -0.25 }, shaker: { voice: 'shaker', steps: '...x...x...x..x.', min: 0.55, pan: 0.3 },
        clap: { voice: 'clap', steps: '....x.......x...', min: 0.6 },
        bass: { voice: 'bass', notes: '0..0.-4.6.4.0.2.', octave: 2, drive: 0.3 },
        keys: { voice: 'keys', chord: true, steps: '..x...x...x..x..', hold: 2, voicing: 'triad', octave: 4, pan: 0.2, decay: 0.5 },
        lead: { voice: 'synth', wave: 'square', notes: '....4.6.7-..6.4.', octave: 5, min: 0.7, cutoff: 3200, delay: 0.3 },
      },
      sections: { groove: { bars: 8, next: 'groove' } } },
    lofi: { bpm: 78, scale: 'major', swing: 0.18, chords: ['07', '57', '37', '47'],
      parts: {
        kick: { voice: 'kick', steps: 'x......x..x.....', decay: 0.8 }, snare: { voice: 'snare2', steps: '....x.......x...', send: 0.3 },
        shaker: { voice: 'shaker', steps: 'x.x.x.x.x.x.x.x.', vel: '9.5.7.5.9.5.7.5.', min: 0.35, pan: 0.35 },
        keys: { voice: 'keys', chord: true, steps: 'x.....x.........', hold: 5, octave: 4, cutoff: 2200, detune: -8, decay: 0.7 },
        bass: { voice: 'sub', notes: '0.......4.....2.', octave: 2 },
        bell: { voice: 'bell', notes: '4.......2...0...', octave: 5, min: 0.65, prob: 0.7, send: 0.6 },
      },
      sections: { main: { bars: 8, next: 'main', fadeIn: 1 } } },
    platformer: { bpm: 140, scale: 'major', chords: [0, 5, 3, 4],
      parts: {
        kick: { voice: 'kick', steps: 'x.......x.......' }, snare: { voice: 'snare2', steps: '....x.......x...' },
        hat: { voice: 'hat', steps: '..x...x...x...x.', min: 0.3 },
        bass: { voice: 'chip', duty: 0.5, notes: '0.4.7.4.0.4.7.4.', octave: 3 },
        arp: { voice: 'chip', duty: 0.125, arp: [0, 2, 4, 7], steps: 'x.x.x.x.x.x.x.x.', octave: 5, gain: 0.5, min: 0.4, pan: -0.3 },
        lead: { voice: 'chip', duty: 0.25, notes: '4.4.4-2.4-..7---', octave: 5, min: 0.6, pan: 0.2 },
      },
      sections: { main: { bars: 8, next: 'main' } } },
    puzzle: { bpm: 96, scale: 'lydian', chords: ['0add9', '4sus2', '5', '3add9'],
      parts: {
        pad: { voice: 'strings', chord: true, octave: 4, gain: 0.8 }, rim: { voice: 'rim', steps: '....x.......x..x', min: 0.35 },
        shaker: { voice: 'shaker', steps: 'x.x.x.x.x.x.x.x.', min: 0.5 }, kick: { voice: 'kick', steps: 'x.......x.......', min: 0.45, decay: 0.7 },
        arp: { voice: 'pluck', arp: [0, 2, 4, 6, 7, 4], steps: 'x.x.x.x.x.x.x.x.', octave: 5, gain: 0.6, delay: 0.3, pan: 0.25 },
        bell: { voice: 'bell', notes: '0.......4.......', octave: 6, min: 0.7 },
      },
      sections: { main: { bars: 8, next: 'main' } } },
    shooter: { bpm: 160, scale: 'minor', chords: [0, 0, 5, 6],
      parts: {
        kick: { voice: 'kick', steps: 'x...x...x...x...' }, ohat: { voice: 'ohat', steps: '..x...x...x...x.', min: 0.3 },
        clap: { voice: 'clap', steps: '....x.......x...', min: 0.4 },
        bass: { voice: 'synth', notes: '0.0.0.0.0.0.0.0.', octave: 2, decay: 0.5, cutoff: 1800, gain: 0.8 },
        pad: { voice: 'strings', chord: true, octave: 4, min: 0.2 },
        lead: { voice: 'lead', notes: '0.0.2.4.-.3.2.0.', octave: 5, min: 0.7, glide: true },
      },
      sections: { build: { bars: 4, without: ['lead', 'clap'], bpmTo: 160, next: 'main' }, main: { bars: 8, next: 'main' } } },
    racing: { bpm: 170, scale: 'mixolydian', chords: [0, 6, 3, 0],
      parts: {
        kick: { voice: 'kick808', steps: 'x...x...x...x...', decay: 0.4, gain: 0.8 }, snare: { voice: 'snare', steps: '....x.......x...', min: 0.25 },
        hat: { voice: 'hat', steps: 'x.x.x.x.x.x.x.x.', min: 0.45 }, shaker: { voice: 'shaker', steps: '.x.x.x.x.x.x.x.x', min: 0.6 },
        ride: { voice: 'ride', steps: 'x.......x.......', min: 0.85 },
        bass: { voice: 'bass', notes: '0.a.0.a.0.a.0.a.', octave: 2 },
        stab: { voice: 'brass', chord: true, steps: 'x.....x.....x...', hold: 3, voicing: 'power', octave: 4, min: 0.35, decay: 0.5 },
        lead: { voice: 'synth', wave: 'saw', notes: '4-5-7---6-5-4---', octave: 5, min: 0.7, drive: 0.4, gain: 0.8 },
      },
      sections: { main: { bars: 8, next: 'main' } } },
    horror: { bpm: 70, scale: 'phrygian', chords: ['0root', '1root', '0root', '-1root'],
      parts: {
        drone: { voice: 'drone', chord: true, octave: 2 }, choir: { voice: 'choir', chord: true, voicing: 'sus2', octave: 4, min: 0.4 },
        wind: { voice: 'noise', notes: [[0, 0, 16, 0.5]], follow: false, octave: 5, send: 0.6, min: 0.2 },
        bell: { voice: 'bell', notes: [[6, 1, 2], [13, 0, 3]], follow: false, octave: 5, prob: 0.5, send: 0.8 },
        tom: { voice: 'tom', steps: 'x.........x.....', min: 0.55, decay: 1.6 }, pulse: { voice: 'sub', notes: '0...0...0...0...', octave: 1, min: 0.7 },
      },
      sections: { dread: { bars: 8, next: 'dread', fadeIn: 2 } } },
    orchestral: { bpm: 92, scale: 'minor', chords: ['i', 'bVI', 'bIII', 'bVII'],
      parts: {
        strings: { voice: 'strings', chord: true, octave: 3, send: 0.5 }, low: { voice: 'strings', notes: '0-------0---4---', octave: 2, gain: 0.9 },
        timp: { voice: 'tom', steps: 'x.........x.x...', decay: 1.4, min: 0.3, gain: 0.9 }, crash: { voice: 'crash', bars: [{ steps: 'x' }, {}, {}, {}], min: 0.7 },
        horns: { voice: 'brass', notes: '0---2-4-7-----6-', octave: 4, min: 0.55, send: 0.4 },
        choir: { voice: 'choir', chord: true, voicing: 'open', octave: 4, min: 0.8, gain: 0.8 },
        glock: { voice: 'bell', notes: '4...2...0.......', octave: 6, min: 0.9, gain: 0.5 },
      },
      sections: { rise: { bars: 4, only: ['strings', 'low', 'timp'], next: 'theme' }, theme: { bars: 8, next: 'theme' } } },
    ambient: { bpm: 72, scale: 'lydian', chords: ['Imaj7', 'II', 'Imaj7', 'vi9'],
      parts: {
        pad: { voice: 'strings', chord: true, octave: 4, send: 0.7, gain: 1.2 },
        bells: { voice: 'bell', arp: [0, 4, 7, 9, 11, 7], steps: 'x.....x.....x...', octave: 5, delay: 0.5, prob: 0.8, gain: 0.8, pan: -0.3 },
        root: { voice: 'sub', notes: '0---------------', octave: 2, min: 0.2 },
        air: { voice: 'noise', notes: [[0, 0, 16, 0.3]], follow: false, octave: 6, min: 0.5, send: 0.6 },
        pulse: { voice: 'pluck', notes: '0.....4.....2...', octave: 4, min: 0.7, tremolo: 0.5, delay: 0.4, pan: 0.3 },
      },
      sections: { drift: { bars: 8, next: 'drift', fadeIn: 2 } } },
    jazz: { bpm: 124, scale: 'major', swing: 0.22, chords: ['ii7', 'V7', 'Imaj7', 'vi7'],
      parts: {
        ride: { voice: 'ride', steps: 'x...x.x.x...x.x.', decay: 0.5, pan: 0.3 }, foot: { voice: 'hat', steps: '....x.......x...', gain: 0.6, pan: 0.2 },
        brush: { voice: 'shaker', steps: 'x.x.x.x.x.x.x.x.', vel: '5.3.6.3.5.3.6.3.', min: 0.3, pan: -0.3 },
        kick: { voice: 'kick', steps: 'x.......x.......', gain: 0.45, noDuck: true, min: 0.4 },
        bass: { voice: 'bass', notes: '0...2...4...5...', octave: 2, decay: 0.6, cutoff: 1400 },
        comp: { voice: 'organ', chord: true, steps: '...x.....x......', hold: 2, octave: 4, tremolo: 0.35, rate: 5.5, chorus: 0.3, gain: 0.8 },
        vibes: { voice: 'bell', notes: '..4.2...0...-.7.', octave: 5, min: 0.6, tremolo: 0.4, rate: 4.5, gain: 0.7 },
      },
      sections: { head: { bars: 8, next: 'head' } } },
    metal: { bpm: 168, scale: 'phrygian', chords: ['I5', 'bII5', 'I5', 'bVII5'],
      parts: {
        kick: { voice: 'kick', steps: 'x.x.x.x.x.x.x.x.', min: 0.55 }, kickLow: { voice: 'kick', steps: 'x.....x.x.......', max: 0.55 },
        snare: { voice: 'snare', steps: '....x.......x...' }, crash: { voice: 'crash', bars: [{ steps: 'x' }, {}], min: 0.6 },
        hat: { voice: 'shaker', steps: 'x.x.x.x.x.x.x.x.', min: 0.3 },
        guitar: { voice: 'synth', wave: 'saw', chord: true, steps: 'x.xx.xx.x.xx.x..', octave: 3, drive: 0.9, cutoff: 2600, decay: 0.5, gain: 0.9 },
        bass: { voice: 'bass', notes: '0.00.00.0.00.0..', octave: 2, drive: 0.4 },
        lead: { voice: 'lead', notes: '0.1.0.-.4.3.1.0.', octave: 4, min: 0.75, drive: 0.5, send: 0.4 },
      },
      sections: { riff: { bars: 8, next: 'riff' } } },
  };
  const API = { create, SCALES, KEYS, VOICINGS, FX, presets: PRESETS, mtof, volume: () => shell.volume, Tonal: null, ZZFX: null };
  return API;
})();

/* ---------- vendored libraries: nothing below is Whimcade code; leave it as it is ----------
 * tonal 6.5.0 (npm `tonal`, browser/tonal.min.js; github.com/tonaljs/tonal), MIT License,
 * Copyright (c) 2015 danigb. Verbatim but for its trailing sourceMappingURL comment. Music theory only (no
 * audio, no network). Exposed as WhimcadeMusic.Tonal.
 * ZzFX 1.4.0 (npm `zzfx`, ZzFX.js; github.com/KilledByAPixel/ZzFX), MIT License, Copyright (c) 2019 Frank
 * Force. ZZFX.buildSamples verbatim; the module's own AudioContext and players are left out (the kit plays
 * the samples on its effects bus). Exposed as WhimcadeMusic.ZZFX.
 * Both under the MIT License: Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
 * associated documentation files (the "Software"), to deal in the Software without restriction, including
 * without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
 * following conditions: The above copyright notice and this permission notice shall be included in all copies
 * or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
 * EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR
 * PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
 * DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
 * CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
(function (API) {
"use strict";var Tonal=(()=>{var kt=Object.defineProperty;var hr=Object.getOwnPropertyDescriptor;var yr=Object.getOwnPropertyNames;var br=Object.prototype.hasOwnProperty;var d=(t,n)=>{for(var e in n)kt(t,e,{get:n[e],enumerable:!0})},gr=(t,n,e,o)=>{if(n&&typeof n=="object"||typeof n=="function")for(let r of yr(n))!br.call(t,r)&&r!==e&&kt(t,r,{get:()=>n[r],enumerable:!(o=hr(n,r))||o.enumerable});return t};var Ar=t=>gr(kt({},"__esModule",{value:!0}),t);var bs={};d(bs,{AbcNotation:()=>Kt,Array:()=>Ht,Chord:()=>rn,ChordDictionary:()=>hs,ChordType:()=>lt,Collection:()=>Qt,Core:()=>Ft,DurationValue:()=>sn,Interval:()=>nn,Key:()=>yn,Midi:()=>cn,Mode:()=>Sn,Note:()=>dn,PcSet:()=>Ps,Pcset:()=>ut,Progression:()=>jn,Range:()=>Cn,RhythmPattern:()=>Tn,RomanNumeral:()=>pn,Scale:()=>wn,ScaleDictionary:()=>ys,ScaleType:()=>gt,TimeSignature:()=>On,Tonal:()=>Ms,VoiceLeading:()=>Fn,Voicing:()=>Gn,VoicingDictionary:()=>Vn,accToAlt:()=>q,altToAcc:()=>O,chroma:()=>Kn,coordToInterval:()=>V,coordToNote:()=>at,coordinates:()=>K,deprecate:()=>Un,distance:()=>g,fillStr:()=>lr,height:()=>Vt,interval:()=>f,isNamed:()=>fr,isNamedPitch:()=>C,isPitch:()=>w,midi:()=>Hn,note:()=>m,pitch:()=>H,stepToLetter:()=>Gt,tokenizeInterval:()=>Lt,tokenizeNote:()=>X,tonicIntervalsTransposer:()=>_,transpose:()=>p});var Kt={};d(Kt,{abcToScientificNotation:()=>tt,default:()=>_r,distance:()=>ie,scientificToAbcNotation:()=>Bt,tokenize:()=>Ut,transpose:()=>re});function C(t){return t!==null&&typeof t=="object"&&"name"in t&&typeof t.name=="string"}var Bn=[0,2,4,5,7,9,11],Kn=({step:t,alt:n})=>(Bn[t]+n+120)%12,Vt=({step:t,alt:n,oct:e,dir:o=1})=>o*(Bn[t]+n+12*(e===void 0?-100:e)),Hn=t=>{let n=Vt(t);return t.oct!==void 0&&n>=-12&&n<=115?n+12:null};function w(t){return t!==null&&typeof t=="object"&&"step"in t&&typeof t.step=="number"&&"alt"in t&&typeof t.alt=="number"&&!isNaN(t.step)&&!isNaN(t.alt)}var Xn=[0,2,4,-1,1,3,5],Qn=Xn.map(t=>Math.floor(t*7/12));function K(t){let{step:n,alt:e,oct:o,dir:r=1}=t,i=Xn[n]+7*e;if(o===void 0)return[r*i];let s=o-Qn[n]-4*e;return[r*i,r*s]}var vr=[3,0,4,1,5,2,6];function H(t){let[n,e,o]=t,r=vr[Nr(n)],i=Math.floor((n+1)/7);return e===void 0?{step:r,alt:i,dir:o}:{step:r,alt:i,oct:e+4*i+Qn[r],dir:o}}function Nr(t){let n=(t+1)%7;return n<0?7+n:n}var Jn=(t,n)=>Array(Math.abs(n)+1).join(t),qt=Object.freeze({empty:!0,name:"",num:NaN,q:"",type:"",step:NaN,alt:NaN,dir:NaN,simple:NaN,semitones:NaN,chroma:NaN,coord:[],oct:NaN}),Sr=new RegExp("^(?:([-+]?\\d+)(d{1,4}|m|M|P|A{1,4})|(AA|A|P|M|m|d|dd)([-+]?\\d+))$");function Lt(t){let n=Sr.exec(`${t}`);return n===null?["",""]:n[1]?[n[1],n[2]]:[n[4],n[3]]}var Wn=new Map;function f(t){return typeof t=="string"?jr(t):w(t)?f(Cr(t)):C(t)?f(t.name):qt}function jr(t){let n=Wn.get(t);return n||(n=Ir(t),n.empty||Wn.set(t,n)),n}var Zn=[0,2,4,5,7,9,11],Yn="PMMPPMM";function Ir(t){let n=Lt(t);if(n[0]==="")return qt;let e=+n[0],o=n[1],r=(Math.abs(e)-1)%7,i=Yn[r];if(i==="M"&&o==="P")return qt;let s=i==="M"?"majorable":"perfectable",a=""+e+o,c=e<0?-1:1,l=e===8||e===-8?e:c*(r+1),h=xr(s,o),M=Math.floor((Math.abs(e)-1)/7);return{empty:!1,name:a,num:e,q:o,step:r,alt:h,dir:c,type:s,simple:l,semitones:c*(Zn[r]+h+12*M),chroma:(c*(Zn[r]+h)%12+12)%12,coord:K({step:r,alt:h,oct:M,dir:c}),oct:M}}function V(t,n){let[e,o=0]=t,r=e*7+o*12<0;return f(H(n||r?[-e,-o,-1]:[e,o,1]))}function xr(t,n){return n==="M"&&t==="majorable"||n==="P"&&t==="perfectable"?0:n==="m"&&t==="majorable"?-1:/^A+$/.test(n)?n.length:/^d+$/.test(n)?-1*(t==="perfectable"?n.length:n.length+1):0}function Cr(t){let{step:n,alt:e,oct:o=0,dir:r}=t;if(!r)return"";let i=n+1+7*o,s=i===0?n+1:i,a=r<0?"-":"",c=Yn[n]==="M"?"majorable":"perfectable";return a+s+Tr(c,e)}function Tr(t,n){return n===0?t==="majorable"?"M":"P":n===-1&&t==="majorable"?"m":n>0?Jn("A",n):Jn("d",t==="perfectable"?n:n+1)}var te=(t,n)=>Array(Math.abs(n)+1).join(t),ee=Object.freeze({empty:!0,name:"",letter:"",acc:"",pc:"",step:NaN,alt:NaN,chroma:NaN,height:NaN,coord:[],midi:null,freq:null}),ne=new Map,Gt=t=>"CDEFGAB".charAt(t),O=t=>t<0?te("b",-t):te("#",t),q=t=>t[0]==="b"?-t.length:t.length;function m(t){let n=JSON.stringify(t),e=ne.get(n);if(e)return e;let o=typeof t=="string"?$r(t):w(t)?m(wr(t)):C(t)?m(t.name):ee;return o.empty||ne.set(n,o),o}var Dr=/^([a-gA-G]?)(#{1,}|b{1,}|x{1,}|)(-?\d*)\s*(.*)$/;function X(t){let n=Dr.exec(t);return n?[n[1].toUpperCase(),n[2].replace(/x/g,"##"),n[3],n[4]]:["","","",""]}function at(t){return m(H(t))}var Er=(t,n)=>(t%n+n)%n,zt=[0,2,4,5,7,9,11];function $r(t){let n=X(t);if(n[0]===""||n[3]!=="")return ee;let e=n[0],o=n[1],r=n[2],i=(e.charCodeAt(0)+3)%7,s=q(o),a=r.length?+r:void 0,c=K({step:i,alt:s,oct:a}),l=e+o+r,h=e+o,M=(zt[i]+s+120)%12,P=a===void 0?Er(zt[i]+s,12)-1188:zt[i]+s+12*(a+1),u=P>=0&&P<=127?P:null;return{empty:!1,acc:o,alt:s,chroma:M,coord:c,freq:a===void 0?null:Math.pow(2,(P-69)/12)*440,height:P,letter:e,midi:u,name:l,oct:a,pc:h,step:i}}function wr(t){let{step:n,alt:e,oct:o}=t,r=Gt(n);if(!r)return"";let i=r+O(e);return o||o===0?i+o:i}function p(t,n){let e=m(t),o=Array.isArray(n)?n:f(n).coord;if(e.empty||!o||o.length<2)return"";let r=e.coord;return at(r.length===1?[r[0]+o[0]]:[r[0]+o[0],r[1]+o[1]]).name}function _(t,n){let e=t.length;return o=>{if(!n)return"";let r=o<0?(e- -o%e)%e:o%e;return p(p(n,[0,Math.floor(o/e)]),t[r])}}function g(t,n){let e=m(t),o=m(n);if(e.empty||o.empty)return"";let r=e.coord,i=o.coord,s=i[0]-r[0],a=r.length===2&&i.length===2?i[1]-r[1]:-Math.floor(s*7/12),c=o.height===e.height&&o.midi!==null&&e.oct===o.oct&&e.step>o.step;return V([s,a],c).name}var oe=(t,n)=>Array(n+1).join(t),Or=/^(_{1,}|=|\^{1,}|)([abcdefgABCDEFG])([,']*)$/;function Ut(t){let n=Or.exec(t);return n?[n[1],n[2],n[3]]:["","",""]}function tt(t){let[n,e,o]=Ut(t);if(e==="")return"";let r=4;for(let s=0;s<o.length;s++)r+=o.charAt(s)===","?-1:1;let i=n[0]==="_"?n.replace(/_/g,"b"):n[0]==="^"?n.replace(/\^/g,"#"):"";return e.charCodeAt(0)>96?e.toUpperCase()+i+(r+1):e+i+r}function Bt(t){let n=m(t);if(n.empty||!n.oct&&n.oct!==0)return"";let{letter:e,acc:o,oct:r}=n,i=o[0]==="b"?o.replace(/b/g,"_"):o.replace(/#/g,"^"),s=r>4?e.toLowerCase():e,a=r===5?"":r>4?oe("'",r-5):oe(",",4-r);return i+s+a}function re(t,n){return Bt(p(tt(t),n))}function ie(t,n){return g(tt(t),tt(n))}var _r={abcToScientificNotation:tt,scientificToAbcNotation:Bt,tokenize:Ut,transpose:re,distance:ie};var Ht={};d(Ht,{compact:()=>qr,permutations:()=>ae,range:()=>kr,rotate:()=>Vr,shuffle:()=>zr,sortedNoteNames:()=>se,sortedUniqNoteNames:()=>Lr});function Fr(t,n){let e=[];for(;n--;e[n]=n+t);return e}function Rr(t,n){let e=[];for(;n--;e[n]=t-n);return e}function kr(t,n){return t<n?Fr(t,n-t+1):Rr(t,t-n+1)}function Vr(t,n){let e=n.length,o=(t%e+e)%e;return n.slice(o,e).concat(n.slice(0,o))}function qr(t){return t.filter(n=>n===0||n)}function se(t){return t.map(n=>m(n)).filter(n=>!n.empty).sort((n,e)=>n.height-e.height).map(n=>n.name)}function Lr(t){return se(t).filter((n,e,o)=>e===0||n!==o[e-1])}function zr(t,n=Math.random){let e,o,r=t.length;for(;r;)e=Math.floor(n()*r--),o=t[r],t[r]=t[e],t[e]=o;return t}function ae(t){return t.length===0?[[]]:ae(t.slice(1)).reduce((n,e)=>n.concat(t.map((o,r)=>{let i=e.slice();return i.splice(r,0,t[0]),i})),[])}var rn={};d(rn,{chord:()=>Le,chordScales:()=>Ge,default:()=>rt,degrees:()=>He,detect:()=>ft,extended:()=>Ue,get:()=>$,getChord:()=>ot,notes:()=>Ke,reduced:()=>Be,steps:()=>Xe,tokenize:()=>Z,transpose:()=>ze});var lt={};d(lt,{add:()=>Wt,addAlias:()=>Ne,all:()=>T,chordType:()=>he,default:()=>si,entries:()=>Ae,get:()=>et,keys:()=>ge,names:()=>ye,removeAll:()=>ve,symbols:()=>be});var ut={};d(ut,{EmptyPcset:()=>v,chroma:()=>mt,chromas:()=>pe,default:()=>Yr,filter:()=>Pe,get:()=>y,includes:()=>Zr,intervals:()=>le,isChroma:()=>nt,isEqual:()=>Me,isNoteIncludedIn:()=>ct,isSubsetOf:()=>L,isSupersetOf:()=>z,modes:()=>J,notes:()=>de,num:()=>fe,pcset:()=>ue});var Qt={};d(Qt,{compact:()=>Q,default:()=>Br,permutations:()=>Xt,range:()=>F,rotate:()=>D,shuffle:()=>me});function Gr(t,n){let e=[];for(;n--;e[n]=n+t);return e}function Ur(t,n){let e=[];for(;n--;e[n]=t-n);return e}function F(t,n){return t<n?Gr(t,n-t+1):Ur(t,t-n+1)}function D(t,n){let e=n.length,o=(t%e+e)%e;return n.slice(o,e).concat(n.slice(0,o))}function Q(t){return t.filter(n=>n===0||n)}function me(t,n=Math.random){let e,o,r=t.length;for(;r;)e=Math.floor(n()*r--),o=t[r],t[r]=t[e],t[e]=o;return t}function Xt(t){return t.length===0?[[]]:Xt(t.slice(1)).reduce((n,e)=>n.concat(t.map((o,r)=>{let i=e.slice();return i.splice(r,0,t[0]),i})),[])}var Br={compact:Q,permutations:Xt,range:F,rotate:D,shuffle:me};var v={empty:!0,name:"",setNum:0,chroma:"000000000000",normalized:"000000000000",intervals:[]},Jt=t=>Number(t).toString(2).padStart(12,"0"),Kr=t=>parseInt(t,2),Hr=/^[01]{12}$/;function nt(t){return Hr.test(t)}var Xr=t=>typeof t=="number"&&t>=0&&t<=4095,Qr=t=>t&&nt(t.chroma),ce={[v.chroma]:v};function y(t){let n=nt(t)?t:Xr(t)?Jt(t):Array.isArray(t)?ei(t):Qr(t)?t.chroma:v.chroma;return ce[n]=ce[n]||ni(n)}var ue=y,mt=t=>y(t).chroma,le=t=>y(t).intervals,fe=t=>y(t).setNum,Jr=["1P","2m","2M","3m","3M","4P","5d","5P","6m","6M","7m","7M"];function Wr(t){let n=[];for(let e=0;e<12;e++)t.charAt(e)==="1"&&n.push(Jr[e]);return n}function de(t){return y(t).intervals.map(n=>p("C",n))}function pe(){return F(2048,4095).map(Jt)}function J(t,n=!0){let e=y(t).chroma.split("");return Q(e.map((o,r)=>{let i=D(r,e);return n&&i[0]==="0"?null:i.join("")}))}function Me(t,n){return y(t).setNum===y(n).setNum}function L(t){let n=y(t).setNum;return e=>{let o=y(e).setNum;return n&&n!==o&&(o&n)===o}}function z(t){let n=y(t).setNum;return e=>{let o=y(e).setNum;return n&&n!==o&&(o|n)===o}}function ct(t){let n=y(t);return e=>{let o=m(e);return n&&!o.empty&&n.chroma.charAt(o.chroma)==="1"}}var Zr=ct;function Pe(t){let n=ct(t);return e=>e.filter(n)}var Yr={get:y,chroma:mt,num:fe,intervals:le,chromas:pe,isSupersetOf:z,isSubsetOf:L,isNoteIncludedIn:ct,isEqual:Me,filter:Pe,modes:J,notes:de,pcset:ue};function ti(t){return(t<<1|t>>>11)&4095}function ni(t){let n=Kr(t);if(n===0)return v;let e=1/0,o=n;for(let r=0;r<12;r++)o>=2048&&o<e&&(e=o),o=ti(o);return{empty:!1,name:"",setNum:n,chroma:t,normalized:Jt(e),intervals:Wr(t)}}function ei(t){if(t.length===0)return v.chroma;let n,e=[0,0,0,0,0,0,0,0,0,0,0,0];for(let o=0;o<t.length;o++)n=m(t[o]),n.empty&&(n=f(t[o])),n.empty||(e[n.chroma]=1);return e.join("")}var oi=[["1P 3M 5P","major","M ^  maj"],["1P 3M 5P 7M","major seventh","maj7 \u0394 ma7 M7 Maj7 ^7"],["1P 3M 5P 7M 9M","major ninth","maj9 \u03949 ^9"],["1P 3M 5P 7M 9M 11P","major eleventh","maj11 Maj11 M11 \u039411 ^11"],["1P 3M 5P 7M 9M 13M","major thirteenth","maj13 Maj13 ^13"],["1P 3M 5P 6M","sixth","6 add6 add13 M6"],["1P 3M 5P 6M 9M","sixth added ninth","6add9 6/9 69 M69"],["1P 3M 6m 7M","major seventh flat sixth","M7b6 ^7b6"],["1P 3M 5P 7M 11A","major seventh sharp eleventh","maj#4 \u0394#4 \u0394#11 M7#11 ^7#11 maj7#11"],["1P 3m 5P","minor","m min -"],["1P 3m 5P 7m","minor seventh","m7 min7 mi7 -7"],["1P 3m 5P 7M","minor/major seventh","m/ma7 m/maj7 mM7 mMaj7 m/M7 -\u03947 m\u0394 -^7 -maj7"],["1P 3m 5P 6M","minor sixth","m6 -6"],["1P 3m 5P 7m 9M","minor ninth","m9 -9"],["1P 3m 5P 7M 9M","minor/major ninth","mM9 mMaj9 -^9"],["1P 3m 5P 7m 9M 11P","minor eleventh","m11 -11"],["1P 3m 5P 7m 9M 13M","minor thirteenth","m13 -13"],["1P 3m 5d","diminished","dim \xB0 o"],["1P 3m 5d 7d","diminished seventh","dim7 \xB07 o7"],["1P 3m 5d 7m","half-diminished","m7b5 \xF8 -7b5 h7 h"],["1P 3M 5P 7m","dominant seventh","7 dom"],["1P 3M 5P 7m 9M","dominant ninth","9"],["1P 3M 5P 7m 9M 13M","dominant thirteenth","13"],["1P 3M 5P 7m 11A","lydian dominant seventh","7#11 7#4"],["1P 3M 5P 7m 9m","dominant flat ninth","7b9"],["1P 3M 5P 7m 9A","dominant sharp ninth","7#9"],["1P 3M 7m 9m","altered","alt7"],["1P 4P 5P","suspended fourth","sus4 sus"],["1P 2M 5P","suspended second","sus2"],["1P 4P 5P 7m","suspended fourth seventh","7sus4 7sus"],["1P 5P 7m 9M 11P","eleventh","11"],["1P 4P 5P 7m 9m","suspended fourth flat ninth","b9sus phryg 7b9sus 7b9sus4"],["1P 5P","fifth","5"],["1P 3M 5A","augmented","aug + +5 ^#5"],["1P 3m 5A","minor augmented","m#5 -#5 m+"],["1P 3M 5A 7M","augmented seventh","maj7#5 maj7+5 +maj7 ^7#5"],["1P 3M 5P 7M 9M 11A","major sharp eleventh (lydian)","maj9#11 \u03949#11 ^9#11"],["1P 2M 4P 5P","","sus24 sus4add9"],["1P 3M 5A 7M 9M","","maj9#5 Maj9#5"],["1P 3M 5A 7m","seventh augmented fifth","7#5 +7 7+ 7aug aug7"],["1P 3M 5A 7m 9A","","7#5#9 7#9#5 7alt"],["1P 3M 5A 7m 9M","","9#5 9+"],["1P 3M 5A 7m 9M 11A","","9#5#11"],["1P 3M 5A 7m 9m","","7#5b9 7b9#5"],["1P 3M 5A 7m 9m 11A","","7#5b9#11"],["1P 3M 5A 9A","","+add#9"],["1P 3M 5A 9M","","M#5add9 +add9"],["1P 3M 5P 6M 11A","","M6#11 M6b5 6#11 6b5"],["1P 3M 5P 6M 7M 9M","","M7add13"],["1P 3M 5P 6M 9M 11A","","69#11"],["1P 3m 5P 6M 9M","","m69 -69"],["1P 3M 5P 6m 7m","","7b6"],["1P 3M 5P 7M 9A 11A","","maj7#9#11"],["1P 3M 5P 7M 9M 11A 13M","","M13#11 maj13#11 M13+4 M13#4"],["1P 3M 5P 7M 9m","","M7b9"],["1P 3M 5P 7m 11A 13m","","7#11b13 7b5b13"],["1P 3M 5P 7m 13M","","7add6 67 7add13"],["1P 3M 5P 7m 9A 11A","","7#9#11 7b5#9 7#9b5"],["1P 3M 5P 7m 9A 11A 13M","","13#9#11"],["1P 3M 5P 7m 9A 11A 13m","","7#9#11b13"],["1P 3M 5P 7m 9A 13M","","13#9"],["1P 3M 5P 7m 9A 13m","","7#9b13"],["1P 3M 5P 7m 9M 11A","","9#11 9+4 9#4"],["1P 3M 5P 7m 9M 11A 13M","","13#11 13+4 13#4"],["1P 3M 5P 7m 9M 11A 13m","","9#11b13 9b5b13"],["1P 3M 5P 7m 9m 11A","","7b9#11 7b5b9 7b9b5"],["1P 3M 5P 7m 9m 11A 13M","","13b9#11"],["1P 3M 5P 7m 9m 11A 13m","","7b9b13#11 7b9#11b13 7b5b9b13"],["1P 3M 5P 7m 9m 13M","","13b9"],["1P 3M 5P 7m 9m 13m","","7b9b13"],["1P 3M 5P 7m 9m 9A","","7b9#9"],["1P 3M 5P 9M","","Madd9 2 add9 add2"],["1P 3M 5P 9m","","Maddb9"],["1P 3M 5d","","Mb5"],["1P 3M 5d 6M 7m 9M","","13b5"],["1P 3M 5d 7M","","M7b5"],["1P 3M 5d 7M 9M","","M9b5"],["1P 3M 5d 7m","","7b5"],["1P 3M 5d 7m 9M","","9b5"],["1P 3M 7m","","7no5"],["1P 3M 7m 13m","","7b13"],["1P 3M 7m 9M","","9no5"],["1P 3M 7m 9M 13M","","13no5"],["1P 3M 7m 9M 13m","","9b13"],["1P 3m 4P 5P","","madd4"],["1P 3m 5P 6m 7M","","mMaj7b6"],["1P 3m 5P 6m 7M 9M","","mMaj9b6"],["1P 3m 5P 7m 11P","","m7add11 m7add4"],["1P 3m 5P 9M","","madd9"],["1P 3m 5d 6M 7M","","o7M7"],["1P 3m 5d 7M","","oM7"],["1P 3m 6m 7M","","mb6M7"],["1P 3m 6m 7m","","m7#5"],["1P 3m 6m 7m 9M","","m9#5"],["1P 3m 5A 7m 9M 11P","","m11A"],["1P 3m 6m 9m","","mb6b9"],["1P 2M 3m 5d 7m","","m9b5"],["1P 4P 5A 7M","","M7#5sus4"],["1P 4P 5A 7M 9M","","M9#5sus4"],["1P 4P 5A 7m","","7#5sus4"],["1P 4P 5P 7M","","M7sus4"],["1P 4P 5P 7M 9M","","M9sus4"],["1P 4P 5P 7m 9M","","9sus4 9sus"],["1P 4P 5P 7m 9M 13M","","13sus4 13sus"],["1P 4P 5P 7m 9m 13m","","7sus4b9b13 7b9b13sus4"],["1P 4P 7m 10m","","4 quartal"],["1P 5P 7m 9m 11P","","11b9"]],ri={...v,name:"",quality:"Unknown",intervals:[],aliases:[]},W=[],G=Object.create(null);function et(t){return G[t]||ri}var he=et;function ye(){return W.map(t=>t.name).filter(t=>t)}function be(){return W.map(t=>t.aliases[0]).filter(t=>t)}function ge(){return Object.keys(G)}function T(){return W.slice()}var Ae=T;function ve(){W=[],G=Object.create(null)}function Wt(t,n,e){let o=ii(t),r={...y(t),name:e||"",quality:o,intervals:t,aliases:n};W.push(r),r.name&&(G[r.name]=r),G[r.setNum]=r,G[r.chroma]=r,r.aliases.forEach(i=>Ne(r,i))}function Ne(t,n){G[n]=t}function ii(t){let n=e=>t.indexOf(e)!==-1;return n("5A")?"Augmented":n("3M")?"Major":n("5d")?"Diminished":n("3m")?"Minor":"Unknown"}oi.forEach(([t,n,e])=>Wt(t.split(" "),e.split(" "),n));W.sort((t,n)=>t.setNum-n.setNum);var si={names:ye,symbols:be,get:et,all:T,add:Wt,removeAll:ve,keys:ge,entries:Ae,chordType:he};var ai=t=>{let n=t.reduce((e,o)=>{let r=m(o).chroma;return r!==void 0&&(e[r]=e[r]||m(o).name),e},{});return e=>n[e]};function ft(t,n={}){let e=t.map(o=>m(o).pc).filter(o=>o);return m.length===0?[]:pi(e,1,n).filter(o=>o.weight).sort((o,r)=>r.weight-o.weight).map(o=>o.name)}var dt={anyThirds:384,perfectFifth:16,nonPerfectFifths:40,anySeventh:3},pt=t=>n=>!!(n&t),mi=pt(dt.anyThirds),ci=pt(dt.perfectFifth),ui=pt(dt.anySeventh),li=pt(dt.nonPerfectFifths);function fi(t){let n=parseInt(t.chroma,2);return mi(n)&&ci(n)&&ui(n)}function di(t){let n=parseInt(t,2);return li(n)?t:(n|16).toString(2)}function pi(t,n,e){let o=t[0],r=m(o).chroma,i=ai(t),s=J(t,!1),a=[];return s.forEach((c,l)=>{let h=e.assumePerfectFifth&&di(c);T().filter(M=>e.assumePerfectFifth&&fi(M)?M.chroma===h:M.chroma===c).forEach(M=>{let P=M.aliases[0],u=i(l);l!==r?a.push({weight:.5*n,name:`${u}${P}/${o}`}):a.push({weight:1*n,name:`${u}${P}`})})}),a}var nn={};d(nn,{add:()=>Yt,addTo:()=>$e,default:()=>tn,distance:()=>Ee,fromSemitones:()=>De,get:()=>Zt,invert:()=>Te,name:()=>je,names:()=>Se,num:()=>Ce,quality:()=>xe,semitones:()=>Ie,simplify:()=>Mt,subtract:()=>Pt,transposeFifths:()=>ht});function Se(){return"1P 2M 3M 4P 5P 6m 7m".split(" ")}var Zt=f,je=t=>f(t).name,Ie=t=>f(t).semitones,xe=t=>f(t).q,Ce=t=>f(t).num;function Mt(t){let n=f(t);return n.empty?"":n.simple+n.q}function Te(t){let n=f(t);return n.empty?"":f({step:(7-n.step)%7,alt:n.type==="perfectable"?-n.alt:-(n.alt+1),oct:n.oct,dir:n.dir}).name}var Mi=[1,2,2,3,3,4,5,5,6,6,7,7],Pi="P m M m M P d P m M m M".split(" ");function De(t){let n=t<0?-1:1,e=Math.abs(t),o=e%12,r=Math.floor(e/12);return n*(Mi[o]+7*r)+Pi[o]}var Ee=g,Yt=we((t,n)=>[t[0]+n[0],t[1]+n[1]]),$e=t=>n=>Yt(t,n),Pt=we((t,n)=>[t[0]-n[0],t[1]-n[1]]);function ht(t,n){let e=Zt(t);if(e.empty)return"";let[o,r,i]=e.coord;return V([o+n,r,i]).name}var tn={names:Se,get:Zt,name:je,num:Ce,semitones:Ie,quality:xe,fromSemitones:De,distance:Ee,invert:Te,simplify:Mt,add:Yt,addTo:$e,subtract:Pt,transposeFifths:ht};function we(t){return(n,e)=>{let o=f(n).coord,r=f(e).coord;if(o&&r)return V(t(o,r)).name}}var gt={};d(gt,{NoScaleType:()=>Oe,add:()=>en,addAlias:()=>Ve,all:()=>E,default:()=>yi,entries:()=>Fe,get:()=>B,keys:()=>Re,names:()=>bt,removeAll:()=>ke,scaleType:()=>_e});var hi=[["1P 2M 3M 5P 6M","major pentatonic","pentatonic"],["1P 2M 3M 4P 5P 6M 7M","major","ionian"],["1P 2M 3m 4P 5P 6m 7m","minor","aeolian"],["1P 2M 3m 3M 5P 6M","major blues"],["1P 3m 4P 5d 5P 7m","minor blues","blues"],["1P 2M 3m 4P 5P 6M 7M","melodic minor"],["1P 2M 3m 4P 5P 6m 7M","harmonic minor"],["1P 2M 3M 4P 5P 6M 7m 7M","bebop"],["1P 2M 3m 4P 5d 6m 6M 7M","diminished","whole-half diminished"],["1P 2M 3m 4P 5P 6M 7m","dorian"],["1P 2M 3M 4A 5P 6M 7M","lydian"],["1P 2M 3M 4P 5P 6M 7m","mixolydian","dominant"],["1P 2m 3m 4P 5P 6m 7m","phrygian"],["1P 2m 3m 4P 5d 6m 7m","locrian"],["1P 3M 4P 5P 7M","ionian pentatonic"],["1P 3M 4P 5P 7m","mixolydian pentatonic","indian"],["1P 2M 4P 5P 6M","ritusen"],["1P 2M 4P 5P 7m","egyptian"],["1P 3M 4P 5d 7m","neapolitan major pentatonic"],["1P 3m 4P 5P 6m","vietnamese 1"],["1P 2m 3m 5P 6m","pelog"],["1P 2m 4P 5P 6m","kumoijoshi"],["1P 2M 3m 5P 6m","hirajoshi"],["1P 2m 4P 5d 7m","iwato"],["1P 2m 4P 5P 7m","in-sen"],["1P 3M 4A 5P 7M","lydian pentatonic","chinese"],["1P 3m 4P 6m 7m","malkos raga"],["1P 3m 4P 5d 7m","locrian pentatonic","minor seven flat five pentatonic"],["1P 3m 4P 5P 7m","minor pentatonic","vietnamese 2"],["1P 3m 4P 5P 6M","minor six pentatonic"],["1P 2M 3m 5P 6M","flat three pentatonic","kumoi"],["1P 2M 3M 5P 6m","flat six pentatonic"],["1P 2m 3M 5P 6M","scriabin"],["1P 3M 5d 6m 7m","whole tone pentatonic"],["1P 3M 4A 5A 7M","lydian #5p pentatonic"],["1P 3M 4A 5P 7m","lydian dominant pentatonic"],["1P 3m 4P 5P 7M","minor #7m pentatonic"],["1P 3m 4d 5d 7m","super locrian pentatonic"],["1P 2M 3m 4P 5P 7M","minor hexatonic"],["1P 2A 3M 5P 5A 7M","augmented"],["1P 2M 4P 5P 6M 7m","piongio"],["1P 2m 3M 4A 6M 7m","prometheus neapolitan"],["1P 2M 3M 4A 6M 7m","prometheus"],["1P 2m 3M 5d 6m 7m","mystery #1"],["1P 2m 3M 4P 5A 6M","six tone symmetric"],["1P 2M 3M 4A 5A 6A","whole tone","messiaen's mode #1"],["1P 2m 4P 4A 5P 7M","messiaen's mode #5"],["1P 2M 3M 4P 5d 6m 7m","locrian major","arabian"],["1P 2m 3M 4A 5P 6m 7M","double harmonic lydian"],["1P 2m 2A 3M 4A 6m 7m","altered","super locrian","diminished whole tone","pomeroy"],["1P 2M 3m 4P 5d 6m 7m","locrian #2","half-diminished","aeolian b5"],["1P 2M 3M 4P 5P 6m 7m","mixolydian b6","melodic minor fifth mode","hindu"],["1P 2M 3M 4A 5P 6M 7m","lydian dominant","lydian b7","overtone"],["1P 2M 3M 4A 5A 6M 7M","lydian augmented"],["1P 2m 3m 4P 5P 6M 7m","dorian b2","phrygian #6","melodic minor second mode"],["1P 2m 3m 4d 5d 6m 7d","ultralocrian","superlocrian bb7","superlocrian diminished"],["1P 2m 3m 4P 5d 6M 7m","locrian 6","locrian natural 6","locrian sharp 6"],["1P 2A 3M 4P 5P 5A 7M","augmented heptatonic"],["1P 2M 3m 4A 5P 6M 7m","dorian #4","ukrainian dorian","romanian minor","altered dorian"],["1P 2M 3m 4A 5P 6M 7M","lydian diminished"],["1P 2M 3M 4A 5A 7m 7M","leading whole tone"],["1P 2M 3M 4A 5P 6m 7m","lydian minor"],["1P 2m 3M 4P 5P 6m 7m","phrygian dominant","spanish","phrygian major"],["1P 2m 3m 4P 5P 6m 7M","balinese"],["1P 2m 3m 4P 5P 6M 7M","neapolitan major"],["1P 2M 3M 4P 5P 6m 7M","harmonic major"],["1P 2m 3M 4P 5P 6m 7M","double harmonic major","gypsy"],["1P 2M 3m 4A 5P 6m 7M","hungarian minor"],["1P 2A 3M 4A 5P 6M 7m","hungarian major"],["1P 2m 3M 4P 5d 6M 7m","oriental"],["1P 2m 3m 3M 4A 5P 7m","flamenco"],["1P 2m 3m 4A 5P 6m 7M","todi raga"],["1P 2m 3M 4P 5d 6m 7M","persian"],["1P 2m 3M 5d 6m 7m 7M","enigmatic"],["1P 2M 3M 4P 5A 6M 7M","major augmented","major #5","ionian augmented","ionian #5"],["1P 2A 3M 4A 5P 6M 7M","lydian #9"],["1P 2m 2M 4P 4A 5P 6m 7M","messiaen's mode #4"],["1P 2m 3M 4P 4A 5P 6m 7M","purvi raga"],["1P 2m 3m 3M 4P 5P 6m 7m","spanish heptatonic"],["1P 2M 3m 3M 4P 5P 6M 7m","bebop minor"],["1P 2M 3M 4P 5P 5A 6M 7M","bebop major"],["1P 2m 3m 4P 5d 5P 6m 7m","bebop locrian"],["1P 2M 3m 4P 5P 6m 7m 7M","minor bebop"],["1P 2M 3M 4P 5d 5P 6M 7M","ichikosucho"],["1P 2M 3m 4P 5P 6m 6M 7M","minor six diminished"],["1P 2m 3m 3M 4A 5P 6M 7m","half-whole diminished","dominant diminished","messiaen's mode #2"],["1P 3m 3M 4P 5P 6M 7m 7M","kafi raga"],["1P 2M 3M 4P 4A 5A 6A 7M","messiaen's mode #6"],["1P 2M 3m 3M 4P 5d 5P 6M 7m","composite blues"],["1P 2M 3m 3M 4A 5P 6m 7m 7M","messiaen's mode #3"],["1P 2m 2M 3m 4P 4A 5P 6m 6M 7M","messiaen's mode #7"],["1P 2m 2M 3m 3M 4P 5d 5P 6m 6M 7m 7M","chromatic"]],Oe={...v,intervals:[],aliases:[]},yt=[],U=Object.create(null);function bt(){return yt.map(t=>t.name)}function B(t){return U[t]||Oe}var _e=B;function E(){return yt.slice()}var Fe=E;function Re(){return Object.keys(U)}function ke(){yt=[],U=Object.create(null)}function en(t,n,e=[]){let o={...y(t),name:n,intervals:t,aliases:e};return yt.push(o),U[o.name]=o,U[o.setNum]=o,U[o.chroma]=o,o.aliases.forEach(r=>Ve(o,r)),o}function Ve(t,n){U[n]=t}hi.forEach(([t,n,...e])=>en(t.split(" "),n,e));var yi={names:bt,get:B,all:E,add:en,removeAll:ke,keys:Re,entries:Fe,scaleType:_e};var qe={empty:!0,name:"",symbol:"",root:"",bass:"",rootDegree:0,type:"",tonic:null,setNum:NaN,quality:"Unknown",chroma:"",normalized:"",aliases:[],notes:[],intervals:[]};function Z(t){let[n,e,o,r]=X(t);return n===""?on("",t):n==="A"&&r==="ug"?on("","aug"):on(n+e,o+r)}function on(t,n){let e=n.split("/");if(e.length===1)return[t,e[0],""];let[o,r,i,s]=X(e[1]);return o!==""&&i===""&&s===""?[t,e[0],o+r]:[t,n,""]}function $(t){if(Array.isArray(t))return ot(t[1]||"",t[0],t[2]);if(t==="")return qe;{let[n,e,o]=Z(t),r=ot(e,n,o);return r.empty?ot(t):r}}function ot(t,n,e){let o=et(t),r=m(n||""),i=m(e||"");if(o.empty||n&&r.empty||e&&i.empty)return qe;let s=g(r.pc,i.pc),a=o.intervals.indexOf(s),c=a>=0,l=c?i:m(""),h=a===-1?NaN:a+1,M=i.pc&&i.pc!==r.pc,P=Array.from(o.intervals);if(c)for(let k=1;k<h;k++){let pr=P[0][0],Mr=P[0][1],Pr=parseInt(pr,10)+7;P.push(`${Pr}${Mr}`),P.shift()}else if(M){let k=Pt(g(r.pc,i.pc),"8P");k&&P.unshift(k)}let u=r.empty?[]:P.map(k=>p(r.pc,k));t=o.aliases.indexOf(t)!==-1?t:o.aliases[0];let Rt=`${r.empty?"":r.pc}${t}${c&&h>1?"/"+l.pc:M?"/"+i.pc:""}`,dr=`${n?r.pc+" ":""}${o.name}${c&&h>1?" over "+l.pc:M?" over "+i.pc:""}`;return{...o,name:dr,symbol:Rt,tonic:r.pc,type:o.name,root:l.pc,bass:M?i.pc:"",intervals:P,rootDegree:h,notes:u}}var Le=$;function ze(t,n){let[e,o,r]=Z(t);if(!e)return t;let i=p(r,n),s=i?"/"+i:"";return p(e,n)+o+s}function Ge(t){let n=z($(t).chroma);return E().filter(e=>n(e.chroma)).map(e=>e.name)}function Ue(t){let n=$(t),e=z(n.chroma);return T().filter(o=>e(o.chroma)).map(o=>n.tonic+o.aliases[0])}function Be(t){let n=$(t),e=L(n.chroma);return T().filter(o=>e(o.chroma)).map(o=>n.tonic+o.aliases[0])}function Ke(t,n){let e=$(t),o=n||e.tonic;return!o||e.empty?[]:e.intervals.map(r=>p(o,r))}function He(t,n){let e=$(t),o=n||Qe(t)||e.tonic,r=_(e.intervals,o);return i=>i?r(i>0?i-1:i):""}function Xe(t,n){let e=$(t),o=n||Qe(t)||e.tonic;return _(e.intervals,o)}function Qe(t){return Array.isArray(t)&&t.length>1?t[0]:void 0}var rt={getChord:ot,get:$,detect:ft,chordScales:Ge,extended:Ue,reduced:Be,tokenize:Z,transpose:ze,degrees:He,steps:Xe,notes:Ke,chord:Le};var sn={};d(sn,{default:()=>vi,fraction:()=>Ye,get:()=>vt,names:()=>Je,shorthands:()=>We,value:()=>Ze});var bi=[[.125,"dl",["large","duplex longa","maxima","octuple","octuple whole"]],[.25,"l",["long","longa"]],[.5,"d",["double whole","double","breve"]],[1,"w",["whole","semibreve"]],[2,"h",["half","minim"]],[4,"q",["quarter","crotchet"]],[8,"e",["eighth","quaver"]],[16,"s",["sixteenth","semiquaver"]],[32,"t",["thirty-second","demisemiquaver"]],[64,"sf",["sixty-fourth","hemidemisemiquaver"]],[128,"h",["hundred twenty-eighth"]],[256,"th",["two hundred fifty-sixth"]]],At=[];bi.forEach(([t,n,e])=>Ni(t,n,e));var gi={empty:!0,name:"",value:0,fraction:[0,0],shorthand:"",dots:"",names:[]};function Je(){return At.reduce((t,n)=>(n.names.forEach(e=>t.push(e)),t),[])}function We(){return At.map(t=>t.shorthand)}var Ai=/^([^.]+)(\.*)$/;function vt(t){let[n,e,o]=Ai.exec(t)||[],r=At.find(a=>a.shorthand===e||a.names.includes(e));if(!r)return gi;let i=Si(r.fraction,o.length),s=i[0]/i[1];return{...r,name:t,dots:o,value:s,fraction:i}}var Ze=t=>vt(t).value,Ye=t=>vt(t).fraction,vi={names:Je,shorthands:We,get:vt,value:Ze,fraction:Ye};function Ni(t,n,e){At.push({empty:!1,dots:"",name:"",value:1/t,fraction:t<1?[1/t,1]:[1,t],shorthand:n,names:e})}function Si(t,n){let e=Math.pow(2,n),o=t[0]*e,r=t[1]*e,i=o;for(let s=0;s<n;s++)o+=i/Math.pow(2,s+1);for(;o%2===0&&r%2===0;)o/=2,r/=2;return[o,r]}var yn={};d(yn,{default:()=>Hi,majorKey:()=>Pn,majorKeyChords:()=>Bi,majorTonicFromKeySignature:()=>Oo,minorKey:()=>hn,minorKeyChords:()=>Ki});var dn={};d(dn,{accidentals:()=>mo,ascending:()=>xt,chroma:()=>fo,default:()=>S,descending:()=>No,distance:()=>ho,enharmonic:()=>Tt,freq:()=>lo,fromFreq:()=>po,fromFreqSharps:()=>Mo,fromMidi:()=>It,fromMidiSharps:()=>Po,get:()=>N,midi:()=>uo,name:()=>so,names:()=>io,octave:()=>co,pitchClass:()=>ao,simplify:()=>So,sortedNames:()=>fn,sortedUniqNames:()=>Ct,tr:()=>yo,trBy:()=>bo,trFifths:()=>Ao,trFrom:()=>go,transpose:()=>A,transposeBy:()=>un,transposeFifths:()=>Y,transposeFrom:()=>ln,transposeOctaves:()=>vo});var cn={};d(cn,{chroma:()=>St,default:()=>Ei,freqToMidi:()=>it,isMidi:()=>an,midiToFreq:()=>to,midiToNoteName:()=>j,pcset:()=>jt,pcsetDegrees:()=>eo,pcsetNearest:()=>no,pcsetSteps:()=>mn,toMidi:()=>Nt});function an(t){return+t>=0&&+t<=127}function Nt(t){if(an(t))return+t;let n=m(t);return n.empty?null:n.midi}function to(t,n=440){return Math.pow(2,(t-69)/12)*n}var ji=Math.log(2),Ii=Math.log(440);function it(t){let n=12*(Math.log(t)-Ii)/ji+69;return Math.round(n*100)/100}var xi="C C# D D# E F F# G G# A A# B".split(" "),Ci="C Db D Eb E F Gb G Ab A Bb B".split(" ");function j(t,n={}){if(isNaN(t)||t===-1/0||t===1/0)return"";t=Math.round(t);let e=(n.sharps===!0?xi:Ci)[t%12];return n.pitchClass?e:e+(Math.floor(t/12)-1)}function St(t){return t%12}function Ti(t){return t.split("").reduce((n,e,o)=>(o<12&&e==="1"&&n.push(o),n),[])}function Di(t){return t.map(St).sort((n,e)=>n-e).filter((n,e,o)=>e===0||n!==o[e-1])}function jt(t){return Array.isArray(t)?Di(t):Ti(t)}function no(t){let n=jt(t);return e=>{let o=St(e);for(let r=0;r<12;r++){let i=(o+r)%12,s=(o-r+12)%12;if(n.includes(i))return e+r;if(n.includes(s))return e-r}}}function mn(t,n){let e=jt(t),o=e.length;return r=>{let i=r<0?(o- -r%o)%o:r%o,s=Math.floor(r/o);return e[i]+s*12+n}}function eo(t,n){let e=mn(t,n);return o=>{if(o!==0)return e(o>0?o-1:o)}}var Ei={chroma:St,freqToMidi:it,isMidi:an,midiToFreq:to,midiToNoteName:j,pcsetNearest:no,pcset:jt,pcsetDegrees:eo,pcsetSteps:mn,toMidi:Nt};var $i=["C","D","E","F","G","A","B"],oo=t=>t.name,ro=t=>t.map(m).filter(n=>!n.empty);function io(t){return t===void 0?$i.slice():Array.isArray(t)?ro(t).map(oo):[]}var N=m,so=t=>N(t).name,ao=t=>N(t).pc,mo=t=>N(t).acc,co=t=>N(t).oct,uo=t=>N(t).midi,lo=t=>N(t).freq,fo=t=>N(t).chroma;function It(t){return j(t)}function po(t){return j(it(t))}function Mo(t){return j(it(t),{sharps:!0})}function Po(t){return j(t,{sharps:!0})}var ho=g,A=p,yo=p,un=t=>n=>A(n,t),bo=un,ln=t=>n=>A(t,n),go=ln;function Y(t,n){return A(t,[n,0])}var Ao=Y;function vo(t,n){return A(t,[0,n])}var xt=(t,n)=>t.height-n.height,No=(t,n)=>n.height-t.height;function fn(t,n){return n=n||xt,ro(t).sort(n).map(oo)}function Ct(t){return fn(t,xt).filter((n,e,o)=>e===0||n!==o[e-1])}var So=t=>{let n=N(t);return n.empty?"":j(n.midi||n.chroma,{sharps:n.alt>0,pitchClass:n.midi===null})};function Tt(t,n){let e=N(t);if(e.empty)return"";let o=N(n||j(e.midi||e.chroma,{sharps:e.alt<0,pitchClass:!0}));if(o.empty||o.chroma!==e.chroma)return"";if(e.oct===void 0)return o.pc;let r=e.chroma-e.alt,i=o.chroma-o.alt,s=r>11||i<0?-1:r<0||i>11?1:0,a=e.oct+s;return o.pc+a}var S={names:io,get:N,name:so,pitchClass:ao,accidentals:mo,octave:co,midi:uo,ascending:xt,descending:No,distance:ho,sortedNames:fn,sortedUniqNames:Ct,fromMidi:It,fromMidiSharps:Po,freq:lo,fromFreq:po,fromFreqSharps:Mo,chroma:fo,transpose:A,tr:yo,transposeBy:un,trBy:bo,transposeFrom:ln,trFrom:go,transposeFifths:Y,transposeOctaves:vo,trFifths:Ao,simplify:So,enharmonic:Tt};var pn={};d(pn,{default:()=>ki,get:()=>I,names:()=>Co,romanNumeral:()=>xo,tokenize:()=>To});var Io={empty:!0,name:"",chordType:""},jo=new Map;function I(t){return typeof t=="string"?wi(t):typeof t=="number"?I(Dt[t]||""):w(t)?Oi(t):C(t)?I(t.name):Io}function wi(t){let n=jo.get(t);return n||(n=Ri(t),n.empty||jo.set(t,n)),n}var xo=I;function Co(t=!0){return(t?Dt:Fi).slice()}function Oi(t){return I(O(t.alt)+Dt[t.step])}var _i=/^(#{1,}|b{1,}|x{1,}|)(IV|I{1,3}|VI{0,2}|iv|i{1,3}|vi{0,2})([^IViv]*)$/;function To(t){return _i.exec(t)||["","","",""]}var Do="I II III IV V VI VII",Dt=Do.split(" "),Fi=Do.toLowerCase().split(" ");function Ri(t){let[n,e,o,r]=To(t);if(!o)return Io;let i=o.toUpperCase(),s=Dt.indexOf(i),a=q(e),c=1;return{empty:!1,name:n,roman:o,interval:f({step:s,alt:a,dir:c}).name,acc:e,chordType:r,alt:a,step:s,major:o===i,oct:0,dir:c}}var ki={names:Co,get:I,romanNumeral:xo};var b=Object.freeze([]),$o={type:"major",tonic:"",alteration:0,keySignature:""},Et={tonic:"",grades:b,intervals:b,scale:b,triads:b,chords:b,chordsHarmonicFunction:b,chordScales:b,secondaryDominants:b,secondaryDominantSupertonics:b,substituteDominantsMinorRelative:b,substituteDominants:b,substituteDominantSupertonics:b,secondaryDominantsMinorRelative:b},Vi={...$o,...Et,type:"major",minorRelative:"",scale:b,substituteDominants:b,secondaryDominantSupertonics:b,substituteDominantsMinorRelative:b},qi={...$o,type:"minor",relativeMajor:"",natural:Et,harmonic:Et,melodic:Et},Mn=(t,n,e="")=>n.map((o,r)=>`${t[r]}${e}${o}`);function wt(t,n,e,o,r){return i=>{let s=t.map(u=>I(u).interval||""),a=s.map(u=>A(i,u)),c=Mn(a,e),l=a.map(u=>A(u,"5P")).map(u=>a.includes(u)&&!c.includes(u+"7")?u+"7":""),h=Eo(l,n),M=l.map(u=>u?A(u.slice(0,-1),"5d")+"7":""),P=Eo(M,n);return{tonic:i,grades:t,intervals:s,scale:a,triads:Mn(a,n),chords:c,chordsHarmonicFunction:o.slice(),chordScales:Mn(a,r," "),secondaryDominants:l,secondaryDominantSupertonics:h,substituteDominants:M,substituteDominantSupertonics:P,secondaryDominantsMinorRelative:h,substituteDominantsMinorRelative:P}}}var Eo=(t,n)=>t.map((e,o)=>{if(!e)return"";let r=A(e.slice(0,-1),"5P");return n[o].endsWith("m")?r+"m7":r+"m7b5"}),wo=(t,n)=>{let e=m(t),o=m(n);return e.empty||o.empty?0:o.coord[0]-e.coord[0]},Li=wt("I II III IV V VI VII".split(" ")," m m   m dim".split(" "),"maj7 m7 m7 maj7 7 m7 m7b5".split(" "),"T SD T SD D T D".split(" "),"major,dorian,phrygian,lydian,mixolydian,minor,locrian".split(",")),zi=wt("I II bIII IV V bVI bVII".split(" "),"m dim  m m  ".split(" "),"m7 m7b5 maj7 m7 m7 maj7 7".split(" "),"T SD T SD D SD SD".split(" "),"minor,locrian,major,dorian,phrygian,lydian,mixolydian".split(",")),Gi=wt("I II bIII IV V bVI VII".split(" "),"m dim aug m   dim".split(" "),"mMaj7 m7b5 +maj7 m7 7 maj7 o7".split(" "),"T SD T SD D SD D".split(" "),"harmonic minor,locrian 6,major augmented,lydian diminished,phrygian dominant,lydian #9,ultralocrian".split(",")),Ui=wt("I II bIII IV V VI VII".split(" "),"m m aug   dim dim".split(" "),"m6 m7 +maj7 7 7 m7b5 m7b5".split(" "),"T SD T SD D  ".split(" "),"melodic minor,dorian b2,lydian augmented,lydian dominant,mixolydian b6,locrian #2,altered".split(","));function Pn(t){let n=m(t).pc;if(!n)return Vi;let e=Li(n),o=wo("C",n);return{...e,type:"major",minorRelative:A(n,"-3m"),alteration:o,keySignature:O(o)}}function Bi(t){let n=Pn(t),e=[];return $t(n,e),e}function Ki(t){let n=hn(t),e=[];return $t(n.natural,e),$t(n.harmonic,e),$t(n.melodic,e),e}function $t(t,n){let e=(o,r)=>{if(!o)return;let i=n.find(s=>s.name===o);i||(i={name:o,roles:[]},n.push(i)),r&&!i.roles.includes(r)&&i.roles.push(r)};t.chords.forEach((o,r)=>e(o,t.chordsHarmonicFunction[r])),t.secondaryDominants.forEach((o,r)=>e(o,`V/${t.grades[r]}`)),t.secondaryDominantSupertonics.forEach((o,r)=>e(o,`ii/${t.grades[r]}`)),t.substituteDominants.forEach((o,r)=>e(o,`subV/${t.grades[r]}`)),t.substituteDominantSupertonics.forEach((o,r)=>e(o,`subii/${t.grades[r]}`))}function hn(t){let n=m(t).pc;if(!n)return qi;let e=wo("C",n)-3;return{type:"minor",tonic:n,relativeMajor:A(n,"3m"),alteration:e,keySignature:O(e),natural:zi(n),harmonic:Gi(n),melodic:Ui(n)}}function Oo(t){return typeof t=="number"?Y("C",t):typeof t=="string"&&/^b+|#+$/.test(t)?Y("C",q(t)):null}var Hi={majorKey:Pn,majorTonicFromKeySignature:Oo,minorKey:hn};var Sn={};d(Sn,{all:()=>vn,default:()=>Qi,distance:()=>Nn,entries:()=>Ro,get:()=>R,mode:()=>Fo,names:()=>ko,notes:()=>Vo,relativeTonic:()=>Go,seventhChords:()=>zo,triads:()=>Lo});var gn=[[0,2773,0,"ionian","","Maj7","major"],[1,2902,2,"dorian","m","m7"],[2,3418,4,"phrygian","m","m7"],[3,2741,-1,"lydian","","Maj7"],[4,2774,1,"mixolydian","","7"],[5,2906,3,"aeolian","m","m7","minor"],[6,3434,5,"locrian","dim","m7b5"]],_o={...v,name:"",alt:0,modeNum:NaN,triad:"",seventh:"",aliases:[]},An=gn.map(Xi),bn=Object.create(null);An.forEach(t=>{bn[t.name]=t,t.aliases.forEach(n=>{bn[n]=t})});function R(t){return typeof t=="string"?bn[t.toLowerCase()]||_o:t&&t.name?R(t.name):_o}var Fo=R;function vn(){return An.slice()}var Ro=vn;function ko(){return An.map(t=>t.name)}function Xi(t){let[n,e,o,r,i,s,a]=t,c=a?[a]:[],l=Number(e).toString(2);return{empty:!1,intervals:B(r).intervals,modeNum:n,chroma:l,normalized:l,name:r,setNum:e,alt:o,triad:i,seventh:s,aliases:c}}function Vo(t,n){return R(t).intervals.map(e=>p(n,e))}function qo(t){return(n,e)=>{let o=R(n);if(o.empty)return[];let r=D(o.modeNum,t),i=o.intervals.map(s=>p(e,s));return r.map((s,a)=>i[a]+s)}}var Lo=qo(gn.map(t=>t[4])),zo=qo(gn.map(t=>t[5]));function Nn(t,n){let e=R(n),o=R(t);return e.empty||o.empty?"":Mt(ht("1P",o.alt-e.alt))}function Go(t,n,e){return p(e,Nn(t,n))}var Qi={get:R,names:ko,all:vn,distance:Nn,relativeTonic:Go,notes:Vo,triads:Lo,seventhChords:zo,entries:Ro,mode:Fo};var jn={};d(jn,{default:()=>Ji,fromRomanNumerals:()=>Uo,toRomanNumerals:()=>Bo});function Uo(t,n){return n.map(I).map(e=>p(t,f(e))+e.chordType)}function Bo(t,n){return n.map(e=>{let[o,r]=Z(e);return I(f(g(t,o))).name+r})}var Ji={fromRomanNumerals:Uo,toRomanNumerals:Bo};var Cn={};d(Cn,{chromatic:()=>Ko,default:()=>xn,numeric:()=>In});function In(t){let n=Q(t.map(e=>typeof e=="number"?e:Nt(e)));return!t.length||n.length!==t.length?[]:n.reduce((e,o)=>{let r=e[e.length-1];return e.concat(F(r,o).slice(1))},[n[0]])}function Ko(t,n){return In(t).map(e=>j(e,n))}var xn={numeric:In,chromatic:Ko};var Tn={};d(Tn,{binary:()=>Wi,euclid:()=>os,hex:()=>Zi,onsets:()=>Yi,probability:()=>ns,random:()=>ts,rotate:()=>es});function Wi(...t){return t.reduce((n,e)=>(e.toString(2).split("").forEach(o=>{n.push(parseInt(o))}),n),[])}function Zi(t){let n=[];for(let e=0;e<t.length;e++){let o=parseInt("0x"+t[e]);(isNaN(o)?"0000":o.toString(2).padStart(4,"0")).split("").forEach(r=>{n.push(r==="1"?1:0)})}return n}function Yi(...t){return t.reduce((n,e)=>{n.push(1);for(let o=0;o<e;o++)n.push(0);return n},[])}function ts(t,n=.5,e=Math.random){let o=[];for(let r=0;r<t;r++)o.push(e()>=n?1:0);return o}function ns(t,n=Math.random){return t.map(e=>n()<=e?1:0)}function es(t,n){let e=t.length,o=[];for(let r=0;r<e;r++)o[r]=t[((r-n)%e+e)%e];return o}function os(t,n){let e=[],o=-1;for(let r=0;r<t;r++){let i=Math.floor(r*(n/t));e[r]=i!==o?1:0,o=i}return e}var wn={};d(wn,{default:()=>ss,degrees:()=>tr,detect:()=>Qo,extended:()=>En,get:()=>x,modeNames:()=>Zo,names:()=>Ho,rangeOf:()=>Yo,reduced:()=>Wo,scale:()=>Xo,scaleChords:()=>Jo,scaleNotes:()=>$n,steps:()=>nr,tokenize:()=>Dn});var rs={empty:!0,name:"",type:"",tonic:null,setNum:NaN,chroma:"",normalized:"",aliases:[],notes:[],intervals:[]};function Dn(t){if(typeof t!="string")return["",""];let n=t.indexOf(" "),e=m(t.substring(0,n));if(e.empty){let r=m(t);return r.empty?["",t.toLowerCase()]:[r.name,""]}let o=t.substring(e.name.length+1).toLowerCase();return[e.name,o.length?o:""]}var Ho=bt;function x(t){let n=Array.isArray(t)?t:Dn(t),e=m(n[0]).name,o=B(n[1]);if(o.empty)return rs;let r=o.name,i=e?o.intervals.map(a=>p(e,a)):[],s=e?e+" "+r:r;return{...o,name:s,type:r,tonic:e,notes:i}}var Xo=x;function Qo(t,n={}){let e=mt(t),o=m(n.tonic??t[0]??""),r=o.chroma;if(r===void 0)return[];let i=e.split("");i[r]="1";let s=D(r,i).join(""),a=E().find(l=>l.chroma===s),c=[];return a&&c.push(o.name+" "+a.name),n.match==="exact"||En(s).forEach(l=>{c.push(o.name+" "+l)}),c}function Jo(t){let n=L(x(t).chroma);return T().filter(e=>n(e.chroma)).map(e=>e.aliases[0])}function En(t){let n=z(nt(t)?t:x(t).chroma);return E().filter(e=>n(e.chroma)).map(e=>e.name)}function Wo(t){let n=L(x(t).chroma);return E().filter(e=>n(e.chroma)).map(e=>e.name)}function $n(t){let n=t.map(r=>m(r).pc).filter(r=>r),e=n[0],o=Ct(n);return D(o.indexOf(e),o)}function Zo(t){let n=x(t);if(n.empty)return[];let e=n.tonic?n.notes:n.intervals;return J(n.chroma).map((o,r)=>{let i=x(o).name;return i?[e[r],i]:["",""]}).filter(o=>o[0])}function is(t){let n=Array.isArray(t)?$n(t):x(t).notes,e=n.map(o=>m(o).chroma);return o=>{let r=typeof o=="number"?m(It(o)):m(o),i=r.height;if(i===void 0)return;let s=i%12,a=e.indexOf(s);if(a!==-1)return Tt(r.name,n[a])}}function Yo(t){let n=is(t);return(e,o)=>{let r=m(e).height,i=m(o).height;return r===void 0||i===void 0?[]:F(r,i).map(n).filter(s=>s)}}function tr(t){let{intervals:n,tonic:e}=x(t),o=_(n,e);return r=>r?o(r>0?r-1:r):""}function nr(t){let{intervals:n,tonic:e}=x(t);return _(n,e)}var ss={degrees:tr,detect:Qo,extended:En,get:x,modeNames:Zo,names:Ho,rangeOf:Yo,reduced:Wo,scaleChords:Jo,scaleNotes:$n,steps:nr,tokenize:Dn,scale:Xo};var On={};d(On,{default:()=>ls,get:()=>rr,names:()=>or,parse:()=>Ot});var as={empty:!0,name:"",upper:void 0,lower:void 0,type:void 0,additive:[]},ms=["4/4","3/4","2/4","2/2","12/8","9/8","6/8","3/8"];function or(){return ms.slice()}var cs=/^(\d*\d(?:\+\d)*)\/(\d+)$/,us=new Map([["C","4/4"],["c","4/4"],["C|","2/2"],["\xA2","2/2"]]),er=new Map;function rr(t){let n=JSON.stringify(t),e=er.get(n);if(e)return e;let o=ds(Ot(t));return o.empty||er.set(n,o),o}function Ot(t){if(typeof t=="string"){let[i,s,a]=cs.exec(us.get(t)??t)||[];return Ot([s,a])}let[n,e]=t,o=+e;if(typeof n=="number")return[n,o];if(typeof n!="string")return[0,0];let r=n.split("+").map(i=>+i);return r.length===1?[r[0],o]:[r,o]}var ls={names:or,parse:Ot,get:rr},fs=t=>Math.log(t)/Math.log(2)%1===0;function ds([t,n]){let e=Array.isArray(t)?t.reduce((s,a)=>s+a,0):t,o=n;if(e===0||o===0)return as;let r=Array.isArray(t)?`${t.join("+")}/${n}`:`${t}/${n}`,i=Array.isArray(t)?t:[];return{empty:!1,name:r,type:o===4||o===2?"simple":o===8&&e%3===0?"compound":fs(o)?"irregular":"irrational",upper:e,lower:o,additive:i}}var Fn={};d(Fn,{default:()=>_n,topNoteDiff:()=>ir});var ir=(t,n)=>{if(!n||!n.length)return t[0];let e=r=>S.midi(r[r.length-1])||0,o=r=>Math.abs(e(n)-e(r));return t.sort((r,i)=>o(r)-o(i))[0]},_n={topNoteDiff:ir};var Gn={};d(Gn,{default:()=>ps,get:()=>Ln,search:()=>zn,sequence:()=>ur});var Vn={};d(Vn,{all:()=>sr,default:()=>st,defaultDictionary:()=>kn,lefthand:()=>_t,lookup:()=>ar,triads:()=>Rn});var Rn={M:["1P 3M 5P","3M 5P 8P","5P 8P 10M"],m:["1P 3m 5P","3m 5P 8P","5P 8P 10m"],o:["1P 3m 5d","3m 5d 8P","5d 8P 10m"],aug:["1P 3M 5A","3M 5A 8P","5A 8P 10M"]},_t={m7:["3m 5P 7m 9M","7m 9M 10m 12P"],7:["3M 6M 7m 9M","7m 9M 10M 13M"],"^7":["3M 5P 7M 9M","7M 9M 10M 12P"],69:["3M 5P 6A 9M"],m7b5:["3m 5d 7m 8P","7m 8P 10m 12d"],"7b9":["3M 6m 7m 9m","7m 9m 10M 13m"],"7b13":["3M 6m 7m 9m","7m 9m 10M 13m"],o7:["1P 3m 5d 6M","5d 6M 8P 10m"],"7#11":["7m 9M 11A 13A"],"7#9":["3M 7m 9A"],mM7:["3m 5P 7M 9M","7M 9M 10m 12P"],m6:["3m 5P 6M 9M","6M 9M 10m 12P"]},sr={...Rn,..._t},kn=_t;function ar(t,n=kn){if(n[t])return n[t];let{aliases:e}=rt.get("C"+t),o=Object.keys(n).find(r=>e.includes(r))||"";if(o!==void 0)return n[o]}var st={lookup:ar,lefthand:_t,triads:Rn,all:sr,defaultDictionary:kn};var qn=["C3","C5"],mr=st.all,cr=_n.topNoteDiff;function Ln(t,n=qn,e=mr,o=cr,r){let i=zn(t,n,e);return!r||!r.length?i[0]:o(i,r)}function zn(t,n=qn,e=st.triads){let[o,r]=rt.tokenize(t),i=st.lookup(r,e);if(!i)return[];let s=i.map(c=>c.split(" ")),a=xn.chromatic(n);return s.reduce((c,l)=>{let h=l.map(u=>tn.subtract(u,l[0])||""),M=S.transpose(o,l[0]),P=a.filter(u=>S.chroma(u)===S.chroma(M)).filter(u=>(S.midi(S.transpose(u,h[h.length-1]))||0)<=(S.midi(n[1])||0)).map(u=>S.enharmonic(u,M)).map(u=>h.map(Rt=>S.transpose(u,Rt)));return c.concat(P)},[])}function ur(t,n=qn,e=mr,o=cr,r){let{voicings:i}=t.reduce(({voicings:s,lastVoicing:a},c)=>{let l=Ln(c,n,e,o,a);return a=l,s.push(l),{voicings:s,lastVoicing:a}},{voicings:[],lastVoicing:r});return i}var ps={get:Ln,search:zn,sequence:ur};var Ft={};d(Ft,{accToAlt:()=>q,altToAcc:()=>O,chroma:()=>Kn,coordToInterval:()=>V,coordToNote:()=>at,coordinates:()=>K,deprecate:()=>Un,distance:()=>g,fillStr:()=>lr,height:()=>Vt,interval:()=>f,isNamed:()=>fr,isNamedPitch:()=>C,isPitch:()=>w,midi:()=>Hn,note:()=>m,pitch:()=>H,stepToLetter:()=>Gt,tokenizeInterval:()=>Lt,tokenizeNote:()=>X,tonicIntervalsTransposer:()=>_,transpose:()=>p});var lr=(t,n)=>Array(Math.abs(n)+1).join(t);function Un(t,n,e){return function(...o){return console.warn(`${t} is deprecated. Use ${n}.`),e.apply(this,o)}}var fr=Un("isNamed","isNamedPitch",C);var Ms=Ft,Ps=ut,hs=lt,ys=gt;return Ar(bs);})();
API.Tonal = Tonal;
})(window.WhimcadeMusic);
(function (API) {
'use strict';
API.ZZFX = {
    sampleRate: 44100,

    buildSamples: function
    (
        volume = 1, 
        randomness = .05,
        frequency = 220,
        attack = 0,
        sustain = 0,
        release = .1,
        shape = 0,
        shapeCurve = 1,
        slide = 0, 
        deltaSlide = 0, 
        pitchJump = 0, 
        pitchJumpTime = 0, 
        repeatTime = 0, 
        noise = 0,
        modulation = 0,
        bitCrush = 0,
        delay = 0,
        sustainVolume = 1,
        decay = 0,
        tremolo = 0,
        filter = 0
    )
    {
        // init parameters
        let sampleRate = this.sampleRate,
            PI2 = Math.PI*2, 
            abs = Math.abs, 
            sign = v => v<0?-1:1, 
            startSlide = slide *= 500 * PI2 / sampleRate / sampleRate,
            startFrequency = frequency *= 
                (1 + randomness*2*Math.random() - randomness) * PI2 / sampleRate,
            modOffset = 0, // modulation offset  
            repeat = 0,    // repeat offset
            crush = 0,     // bit crush offset
            jump = 1,      // pitch jump timer
            length,        // sample length
            b,             // sample buffer
            t = 0,         // sample time
            i = 0,         // sample index 
            s = 0,         // sample value
        f,             // wave frequency

        // biquad LP/HP filter
        quality = 2, w = PI2 * abs(filter) * 2 / sampleRate,
        cos = Math.cos(w), alpha = Math.sin(w) / 2 / quality,
        a0 = 1 + alpha, a1 = -2*cos / a0, a2 = (1 - alpha) / a0,
        b0 = (1 + sign(filter) * cos) / 2 / a0, 
        b1 = -(sign(filter) + cos) / a0, b2 = b0,
        x2 = 0, x1 = 0, y2 = 0, y1 = 0;

        // scale by sample rate
        const minAttack = 9; // prevent pop if attack is 0
        attack = attack * sampleRate || minAttack;
        decay *= sampleRate;
        sustain *= sampleRate;
        release *= sampleRate;
        delay *= sampleRate;
        deltaSlide *= 500 * PI2 / sampleRate**3;
        modulation *= PI2 / sampleRate;
        pitchJump *= PI2 / sampleRate;
        pitchJumpTime *= sampleRate;
        repeatTime = repeatTime * sampleRate | 0;

        // allocate the full sample buffer up front, much faster than growing an array
        length = attack + decay + sustain + release + delay | 0;
        b = new Float32Array(length > 0 ? length : 0);

        // generate waveform
        for(; i < length; b[i++] = s * volume)                 // sample
        {
            if (!(++crush%(bitCrush*100|0)))                   // bit crush
            {
                s = shape? shape>1? shape>2? shape>3? shape>4? // wave shape
                    (t/PI2%1 < shapeCurve/2? 1 : -1) :         // 5 square duty
                    Math.sin(t**3) :                           // 4 noise
                    Math.max(Math.min(Math.tan(t),1),-1):      // 3 tan
                    1-(2*t/PI2%2+2)%2:                         // 2 saw
                    1-4*abs(Math.round(t/PI2)-t/PI2):          // 1 triangle
                    Math.sin(t);                               // 0 sin

                s = (repeatTime ?
                        1 - tremolo + tremolo*Math.sin(PI2*i/repeatTime) // tremolo
                        : 1) *
                    (shape>4?s:sign(s)*abs(s)**shapeCurve) * // shape curve
                    (i < attack ? i/attack :                 // attack
                    i < attack + decay ?                     // decay
                    1-((i-attack)/decay)*(1-sustainVolume) : // decay falloff
                    i < attack  + decay + sustain ?          // sustain
                    sustainVolume :                          // sustain volume
                    i < length - delay ?                     // release
                    (length - i - delay)/release *           // release falloff
                    sustainVolume :                          // release volume
                    0);                                      // post release

                s = delay ? s/2 + (delay > i ? 0 :           // delay
                    (i<length-delay? 1 : (length-i)/delay) * // release delay 
                    b[i-delay|0]/2/volume) : s;              // sample delay

                if (filter)                                  // apply filter
                    s = y1 = b2*x2 + b1*(x2=x1) + b0*(x1=s) - a2*y2 - a1*(y2=y1);
            }

            f = (frequency += slide += deltaSlide) *// frequency
                Math.cos(modulation*modOffset++);   // modulation
            t += f + f*noise*(i*i*PI2%2-1);         // noise

            if (jump && ++jump > pitchJumpTime)     // pitch jump
            { 
                frequency += pitchJump;             // apply pitch jump
                startFrequency += pitchJump;        // also apply to start
                jump = 0;                           // stop pitch jump time
            } 

            if (repeatTime && !(++repeat % repeatTime)) // repeat
            { 
                frequency = startFrequency;   // reset frequency
                slide = startSlide;           // reset slide
                jump ||= 1;                   // reset pitch jump time
            }
        }

        return b; // return sample buffer
    }
};
})(window.WhimcadeMusic);

