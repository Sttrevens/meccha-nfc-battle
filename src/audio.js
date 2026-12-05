/* =====================================================================
 * 2b. Audio: recorded sound effects and music (art/audio), played through WebAudio.
 * window.MECHA_AUDIO (art/audio/audio-data.js) holds base64 mp3 clips: layered CC0 / CC-BY recordings, see art/audio/SOURCES.md.
 * window.SFX is the live singleton; its AudioContext is created by the first user gesture (autoplay policy).
 * The engine decodes the clips once, plays one-shots with variant rotation, small pitch jitter and stereo placement,
 * keeps a polyphony cap by clip end time (no dependence on 'ended' events), ducks the music under heavy hits,
 * and crossfades two music beds: a calm one for menus and a driving one while combat sounds keep arriving.
 * window.SFX_LAB.createEngine({ctx}) builds an engine over any supplied BaseAudioContext (tools/audio-check.mjs).
 * ===================================================================== */
(function () {
'use strict';
var DATA = window.MECHA_AUDIO || { sfx: {}, music: {} };

var TRIM_DB = { scan_ok: 1, hit: 0, counter: 0, ko: 0, overdrive_hit: 0, levelup: 0, victory: 0, defeat: 0 };   // per-sound level on top of the clip's own normalisation
var RATE = { slash: 0.07, shot: 0.07, bolt: 0.07, hit: 0.07, poison: 0.12, heal: 0.12, counter: 0.1, resist: 0.1, guard: 0.1 };   // min seconds between two starts of one sound
var HEAVY = { counter: 0.5, ko: 0.4, overdrive_hit: 0.35, slash_big: 0.55, shot_big: 0.55, bolt_big: 0.55, victory: 0.5, defeat: 0.5 };           // sounds that duck the music (music gain factor)
var VIBE = { hit: [25], counter: [20, 30, 40], ko: [60, 40, 100], overdrive_hit: [40, 30, 110], overdrive_charge: [12, 12, 12, 12, 30] };
var COMBAT = /^(slash|shot|bolt|hit|counter|resist|guard|poison|heal|stun|ko|overdrive)/;
var MAX_VOICES = 16, MASTER = 0.9, MUSIC_LEVEL = 0.62, BATTLE_HOLD = 14;     // BATTLE_HOLD: seconds after the last combat sound the battle bed stays up
var PAN = { p: -0.22, e: 0.22 };
var POWERED = { hit: 1, counter: 1, resist: 1, overdrive_hit: 1 };      // sounds shaped by the strength of the blow (o.power 0..1): level, brightness, pitch
/* how much of each sound goes to the room: contact sounds and explosions sit in the space, interface sounds stay dry */
var SEND = { scan_ok: 0.1, equip: 0.25, reveal: 0.35, reveal_rare: 0.45, slash: 0.6, slash_big: 0.8, shot: 0.7, shot_big: 0.9, bolt: 0.7, bolt_big: 0.9, stun: 0.5,
  hit: 0.55, counter: 0.8, resist: 0.5, guard: 0.5, poison: 0.35, heal: 0.4, ko: 1, ko_pop: 0.9, overdrive_charge: 0.8, overdrive_hit: 1, levelup: 0.35, victory: 0.3, defeat: 0.3 };
/* algorithmic rooms: discrete early reflections [ms, gain] + a diffuse tail (rt60 seconds, high-frequency damping 0..1) + the wet level. The menus get a small room. */
var SPACES = {
  menu: { early: [[7, 0.4], [14, 0.3], [23, 0.2]], rt: 0.45, damp: 0.7, wet: 0.16 },
  acid: { early: [[11, 0.5], [23, 0.35], [41, 0.28], [67, 0.2]], rt: 0.95, damp: 0.55, wet: 0.24 },     // open city canyon: slap-back off the towers, wet air
  storm: { early: [[17, 0.45], [29, 0.4], [53, 0.3], [89, 0.25], [131, 0.18]], rt: 1.6, damp: 0.35, wet: 0.3 },   // a big metal hall
  lava: { early: [[9, 0.5], [19, 0.45], [37, 0.35], [61, 0.3], [97, 0.22], [149, 0.15]], rt: 1.3, damp: 0.5, wet: 0.28 }   // a foundry: hard walls, short echoes
};
function makeIR(ac, sp) {
  var sr = ac.sampleRate, n = Math.floor(sr * (sp.rt * 1.15 + 0.05)), ir = ac.createBuffer(2, n, sr), seed = 1234567;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; }     // seeded: the same room every time
  for (var c = 0; c < 2; c++) {
    var d = ir.getChannelData(c), lpf = 0, pre = Math.floor(0.008 * sr);
    for (var i = pre; i < n; i++) {
      var t = (i - pre) / sr, env = Math.exp(-6.91 * t / sp.rt);
      var k = 0.95 * Math.exp(-t * (2.2 + 5 * sp.damp)) + 0.07;       // the tail darkens as it decays, as real air and walls do
      lpf += (rnd() - lpf) * k;
      d[i] = lpf * env * (1 - Math.exp(-t * 60));                     // soft onset
    }
    sp.early.forEach(function (e) { var j = pre + Math.floor((e[0] + (c ? 1.7 : 0)) * 0.001 * sr); if (j < n) d[j] += e[1] * (rnd() > 0 ? 1 : -1); });
  }
  var e2 = 0; for (var c2 = 0; c2 < 2; c2++) { var dd = ir.getChannelData(c2); for (var q = 0; q < n; q++) e2 += dd[q] * dd[q]; }
  var g = 1 / Math.sqrt(e2 / 2 + 1e-9);                                // equal energy for every room
  for (var c3 = 0; c3 < 2; c3++) { var d3 = ir.getChannelData(c3); for (var z = 0; z < n; z++) d3[z] *= g * 0.35; }
  return ir;
}

function b64ToBuffer(b) {
  var s = atob(b), n = s.length, u = new Uint8Array(n);
  for (var i = 0; i < n; i++) u[i] = s.charCodeAt(i);
  return u.buffer;
}
function decode(ac, ab) {
  return new Promise(function (res, rej) {
    var p = ac.decodeAudioData(ab, res, rej);     // callback form works everywhere; promise form too where supported
    if (p && typeof p.then === 'function') p.then(res, rej);
  });
}

function createEngine(env) {
  env = env || {};
  var ac = env.ctx || null;
  var unlocked = !!ac, failed = false;
  var master, comp, sfxBus, musicBus, duckG, verb, verbOut, spaceKey = null, irCache = {};
  var clips = {}, tracks = {}, pending = 0, readyRes, readyP = new Promise(function (r) { readyRes = r; });
  var state = { sfx: true, music: true, haptics: true, muted: false };
  var voices = [];                      // end times of the clips currently sounding
  var lastPlay = {}, rot = {};
  var stats = { started: 0 };
  var music = { want: false, cur: null, src: null, g: null, lastCombat: -99, menuAt: 0, timer: null, mood: 'menu' };

  function buildGraph() {
    master = ac.createGain(); master.gain.value = state.muted ? 0 : MASTER;
    comp = ac.createDynamicsCompressor();                 // safety limiter: layered hits never clip
    comp.threshold.value = -9; comp.knee.value = 6; comp.ratio.value = 10; comp.attack.value = 0.003; comp.release.value = 0.14;
    sfxBus = ac.createGain(); sfxBus.gain.value = 1;
    duckG = ac.createGain(); duckG.gain.value = 1;
    musicBus = ac.createGain(); musicBus.gain.value = 0;
    verb = ac.createConvolver(); verbOut = ac.createGain(); verbOut.gain.value = 0;
    sfxBus.connect(master); verb.connect(verbOut); verbOut.connect(master); musicBus.connect(duckG); duckG.connect(master);
    setSpace('');
    var shaper = ac.createWaveShaper(), n = 2048, c = new Float32Array(n);   // last line of defence: a soft knee above 0.8 so a burst of layered hits can never clip
    for (var i = 0; i < n; i++) { var x = (i / (n - 1)) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2)); }
    shaper.curve = c; shaper.oversample = '2x';
    master.connect(comp); comp.connect(shaper); shaper.connect(ac.destination);
  }

  /* ---------- loading ---------- */
  function load() {
    var jobs = [];
    Object.keys(DATA.sfx || {}).forEach(function (name) {
      clips[name] = [];
      DATA.sfx[name].forEach(function (b, i) {
        pending++;
        jobs.push(decode(ac, b64ToBuffer(b)).then(function (buf) { clips[name][i] = buf; }, function () { /* a clip that fails to decode is skipped */ }));
      });
    });
    var order = ['menu', 'battle'].filter(function (k) { return DATA.music && DATA.music[k]; });
    var chain = Promise.all(jobs);
    order.forEach(function (k) {                          // the menu bed first, the battle bed while the menu is playing
      chain = chain.then(function () {
        var m = DATA.music[k];
        return decode(ac, b64ToBuffer(m.b)).then(function (buf) { tracks[k] = { buf: buf, ls: m.ls, le: m.le }; if (music.want) pump(); }, function () {});
      });
    });
    chain.then(function () { readyRes(true); }, function () { readyRes(false); });
  }

  /* ---------- sound effects ---------- */
  function resolve(name, o) {
    o = o || {};
    if (name === 'reveal' && o.rarity && o.rarity !== 'common') name = 'reveal_rare';
    var cand = [];
    if (o.big) cand.push(name + '_big');
    if (o.element) cand.push(name + '_' + o.element);
    cand.push(name);
    for (var i = 0; i < cand.length; i++) if (clips[cand[i]] && clips[cand[i]].length) return cand[i];
    return null;
  }
  function vibrate(name) {
    var p = VIBE[name];
    if (p && state.haptics && !state.muted) { try { if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(p); } catch (e) { /* ignore */ } }
  }
  function play(name, o) {
    vibrate(name);
    if (failed || !unlocked || !ac || !state.sfx || state.muted) return;
    var now = ac.currentTime;
    if (COMBAT.test(name)) { music.lastCombat = now; music.menuAt = 0; if (music.want) pump(); }
    if (name === 'victory' || name === 'defeat') music.menuAt = now + 4.5;
    var key = resolve(name, o);
    if (!key) return;
    var min = RATE[name] != null ? RATE[name] : 0.06;
    if (lastPlay[key] != null && now - lastPlay[key] < min) return;
    voices = voices.filter(function (t) { return t > now; });
    if (voices.length >= MAX_VOICES) return;
    var list = clips[key].filter(Boolean);
    if (!list.length) return;
    var i = ((rot[key] || 0) + 1 + (Math.random() * (list.length > 2 ? 2 : 1) | 0)) % list.length;    // never the same variant twice in a row
    rot[key] = i;
    var buf = list[i], src = ac.createBufferSource(), g = ac.createGain();
    var pw = o && o.power != null ? Math.max(0, Math.min(1, o.power)) : 0.55, powered = !!(POWERED[name] || POWERED[key]);
    var rate = 1 + (Math.random() - 0.5) * 0.06 + (powered ? 0.03 - 0.07 * pw : 0);           // a harder blow is a little lower
    var dbs = (TRIM_DB[name] || 0) + (Math.random() - 0.5) * 2 + (powered ? -4 + 7 * pw : 0);   // and louder
    src.buffer = buf; src.playbackRate.value = rate;
    g.gain.value = Math.pow(10, dbs / 20);
    var out = g;
    src.connect(g);
    if (powered) { var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600 * Math.pow(8, pw); lp.Q.value = 0.5; g.connect(lp); out = lp; }   // a light tap is duller
    if (o && PAN[o.side] != null && ac.createStereoPanner) { var pn = ac.createStereoPanner(); pn.pan.value = PAN[o.side] + (Math.random() - 0.5) * 0.12; out.connect(pn); out = pn; }
    out.connect(sfxBus);
    var send = SEND[key] != null ? SEND[key] : SEND[name];
    if (send && verb) { var sg = ac.createGain(); sg.gain.value = send; out.connect(sg); sg.connect(verb); }
    src.start(now + 0.004);
    lastPlay[key] = now; stats.started++;
    voices.push(now + buf.duration / rate);
    if (HEAVY[key] || HEAVY[name]) duck(now, HEAVY[key] || HEAVY[name], Math.min(1.2, buf.duration * 0.5));
  }
  function setSpace(key) {
    key = SPACES[key] ? key : 'menu';
    if (!ac || !verb || key === spaceKey) return;
    spaceKey = key;
    try {
      if (!irCache[key]) irCache[key] = makeIR(ac, SPACES[key]);
      verb.buffer = irCache[key];
      verbOut.gain.setTargetAtTime(SPACES[key].wet, ac.currentTime, 0.05);
    } catch (e) { /* a context without convolution keeps the dry mix */ }
  }
  function duck(t, f, hold) {
    try {
      duckG.gain.cancelScheduledValues(t);
      duckG.gain.setTargetAtTime(f, t, 0.02);
      duckG.gain.setTargetAtTime(1, t + hold, 0.35);
    } catch (e) { /* ignore */ }
  }

  /* ---------- music ---------- */
  function level() { return state.music && !state.muted ? MUSIC_LEVEL : 0; }
  function applyMusicLevel() { if (ac && musicBus) { try { musicBus.gain.setTargetAtTime(level(), ac.currentTime, 0.2); } catch (e) { /* ignore */ } } }
  function startTrack(label) {
    var tr = tracks[label];
    if (!tr || !ac) return;
    var now = ac.currentTime;
    var src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = tr.buf; src.loop = true; src.loopStart = tr.ls; src.loopEnd = tr.le;
    g.gain.value = 0; g.gain.setTargetAtTime(1, now, 0.35);
    src.connect(g); g.connect(musicBus);
    src.start(now + 0.01, tr.ls);                          // the loop body: the padding before it belongs to the codec
    if (music.src) {
      var old = music.src, og = music.g;
      try { og.gain.cancelScheduledValues(now); og.gain.setTargetAtTime(0, now, 0.3); old.stop(now + 1.6); } catch (e) { /* ignore */ }
    }
    music.src = src; music.g = g; music.cur = label;
  }
  function wantMood() {
    var now = ac.currentTime;
    if (music.menuAt && now > music.menuAt && music.lastCombat < music.menuAt) return 'menu';
    return now - music.lastCombat < BATTLE_HOLD ? 'battle' : 'menu';
  }
  function pump() {
    if (!music.want || !ac || !unlocked) return;
    var mood = wantMood(), label = tracks[mood] ? mood : (tracks.menu ? 'menu' : null);
    if (label && label !== music.cur) { startTrack(label); music.mood = mood; }
  }
  function startMusic() {
    if (!ac) return;
    music.want = true;
    applyMusicLevel();
    pump();
    if (!env.ctx && !music.timer && typeof setInterval === 'function') music.timer = setInterval(pump, 700);
  }
  function stopMusic() {
    music.want = false;
    if (music.timer) { clearInterval(music.timer); music.timer = null; }
    if (music.src) { try { music.src.stop(); } catch (e) { /* ignore */ } music.src = null; music.cur = null; }
  }

  /* ---------- lifecycle and settings ---------- */
  function unlock() {
    if (unlocked || failed) return;
    try {
      if (!ac) {
        var Ctor = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
        if (env.ctxFactory) ac = env.ctxFactory(); else if (Ctor) ac = new Ctor();
        if (!ac) { failed = true; return; }
      }
      buildGraph();
      unlocked = true;
      if (ac.state === 'suspended') ac.resume().catch(function () { /* blocked until a gesture: fine */ });
      load();
      if (state.music && !state.muted && !(typeof document !== 'undefined' && document.hidden)) startMusic();
    } catch (e) { failed = true; ac = null; }
  }
  function setSfx(on) { state.sfx = !!on; }
  function setMusic(on) { state.music = !!on; applyMusicLevel(); if (ac && unlocked && on && !music.want) startMusic(); }
  function setHaptics(on) { state.haptics = !!on; }
  function setMuted(on) {
    state.muted = !!on;
    if (ac && master) { try { master.gain.setTargetAtTime(state.muted ? 0 : MASTER, ac.currentTime, 0.03); } catch (e) { /* ignore */ } }
    applyMusicLevel();
  }
  function onVis() {
    if (!ac || !unlocked || env.ctx) return;
    if (document.hidden) { try { ac.suspend().catch(function () {}); } catch (e) { /* ignore */ } }
    else { try { ac.resume().catch(function () {}); } catch (e) { /* ignore */ } }
  }
  var api = {
    play: play, unlock: unlock,
    setSfx: setSfx, setMusic: setMusic, setHaptics: setHaptics, setMuted: setMuted,
    toggleMute: function () { setMuted(!state.muted); return state.muted; },
    ready: function () { return readyP; },
    state: function () {
      var n = 0; Object.keys(clips).forEach(function (k) { n += clips[k].filter(Boolean).length; });
      return {
        sfx: state.sfx, music: state.music, haptics: state.haptics, muted: state.muted,
        unlocked: unlocked, ctxState: ac ? ac.state : (failed ? 'unavailable' : 'idle'),
        mood: music.mood, musicPlaying: !!music.src, track: music.cur, voices: voices.filter(function (t) { return !ac || t > ac.currentTime; }).length,
        clips: n, tracks: Object.keys(tracks), started: stats.started
      };
    },
    startMusic: startMusic, stopMusic: stopMusic, pump: pump, setSpace: setSpace
  };
  if (ac) { buildGraph(); load(); }                      // lab engine: graph over the injected context immediately
  return { api: api, unlock: unlock, onVis: onVis };
}

if (typeof window !== 'undefined') {
  var live = createEngine({});
  window.SFX = live.api;
  window.SFX_LAB = { createEngine: function (env) { return createEngine(env || {}).api; } };
  var wake = function () { live.unlock(); };
  ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) { window.addEventListener(ev, wake, { capture: true, passive: true }); });
  document.addEventListener('visibilitychange', live.onVis);
}
})();
