// Virtual clock for deterministic capture (injected before any page script).
// First principle: a frame of the video is a pure function of (game state, virtual time). The page never sees
// wall-clock time: performance.now / Date / timers / requestAnimationFrame / CSS + Web Animations / Math.random
// are all driven by window.__vc, which the recorder advances by exactly one frame step at a time.
(() => {
  const w = window, vc = (w.__vc = { now: 0, seq: 0, seed: 1 });
  const EPOCH = 1760000000000;                         // fixed wall-clock origin: Date is deterministic too
  const timers = new Map();
  let rafQ = [], nextId = 1;

  const RealDate = Date;
  w.Date = class extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(EPOCH + vc.now); }
    static now() { return EPOCH + vc.now; }
  };
  performance.now = () => vc.now + 1;

  let s = 1;                                           // mulberry32: seeded, so the engine's dice are reproducible
  vc.reseed = n => { s = n | 0; };
  Math.random = () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const add = (fn, ms, args, every) => {
    const id = nextId++;
    timers.set(id, { id, fn, args, t: vc.now + Math.max(0, +ms || 0), every, seq: vc.seq++ });
    return id;
  };
  w.setTimeout = (fn, ms, ...a) => add(fn, ms, a, 0);
  w.setInterval = (fn, ms, ...a) => add(fn, ms, a, Math.max(1, +ms || 1));
  w.clearTimeout = w.clearInterval = id => { timers.delete(id); };
  w.requestAnimationFrame = cb => { const id = nextId++; rafQ.push({ id, cb }); return id; };
  w.cancelAnimationFrame = id => { rafQ = rafQ.filter(r => r.id !== id); };
  w.requestIdleCallback = cb => add(() => cb({ didTimeout: false, timeRemaining: () => 8 }), 1, [], 0);
  w.cancelIdleCallback = w.clearTimeout;

  const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

  // CSS transitions/animations and WAAPI run on the document timeline (real time): take them over.
  function stepAnimations() {
    for (const a of document.getAnimations()) {
      if (a.__t0 === undefined) {
        a.__t0 = vc.now - (typeof a.currentTime === 'number' ? a.currentTime : 0);
        try { a.pause(); } catch (e) { /* ignore */ }
      }
      const t = vc.now - a.__t0, tm = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
      try {
        if (tm && Number.isFinite(tm.endTime) && t >= tm.endTime) a.finish(); else a.currentTime = t;
      } catch (e) { /* ignore */ }
    }
  }

  vc.step = async dt => {
    const target = vc.now + dt;
    for (;;) {
      let best = null;
      for (const tm of timers.values()) if (tm.t <= target && (!best || tm.t < best.t || (tm.t === best.t && tm.seq < best.seq))) best = tm;
      if (!best) break;
      vc.now = Math.max(vc.now, best.t);
      if (best.every) { best.t += best.every; best.seq = vc.seq++; } else timers.delete(best.id);
      try { if (typeof best.fn === 'function') best.fn(...best.args); } catch (e) { console.error('timer', e && e.message); }
      await flush();
    }
    vc.now = target;
    const q = rafQ; rafQ = [];
    for (const r of q) { try { r.cb(vc.now); } catch (e) { console.error('raf', e && e.message); } }
    await flush();
    stepAnimations();
    return vc.now;
  };
})();
