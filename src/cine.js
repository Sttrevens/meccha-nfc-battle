/* Cinematic DOM layer for the battle (loaded before ui.js; every function is called at runtime, so it may use ui.js globals):
   intro name-plates, letterbox bars, speed lines, Overdrive title banner, halftone onomatopoeia, impact frames, DOM screen shake
   (the ?gl=0 equivalent of the 3D camera shake) and the ?demo=1 showcase loop. The 3D camera director lives in src/3d/stage.js. */
const CINE = (() => {
  const q = new URLSearchParams(location.search);
  const flag = k => ['1', 'true', 'yes', 'on'].includes((q.get(k) || '').toLowerCase());
  const demo = { on: flag('demo'), arena: ['acid', 'storm', 'lava'].includes(q.get('arena')) ? q.get('arena') : null };
  const sel = s => document.querySelector(s);
  const rm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const add = (cls, html, ms, parent) => {
    const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html;
    (parent || sel('#arena')).appendChild(d); setTimeout(() => d.remove(), ms); return d;
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---- intro: name plates slam in over the camera sweep (transparent, so the 3D move stays visible) ---- */
  function intro(o) {
    document.querySelectorAll('.cine-intro').forEach(x => x.remove());
    add('cine-intro vs-splash', `<div class="ci-p"><small>PILOT</small><b>${esc(o.p)}</b></div><div class="ci-vs">VS</div><div class="ci-e"><small>${esc(o.eTag || '')}</small><b>${esc(o.e)}</b></div><div class="ci-round">ROUND ${o.round || 1}<span>${esc(o.map || '')}</span></div>`, 1500, sel('#s-battle'));
  }
  /* ---- letterbox + HUD dim (the HUD agent dims on #s-battle.cine) ---- */
  let barsOn = 0;
  function bars(on) {
    barsOn = Math.max(0, barsOn + (on ? 1 : -1));
    const s = sel('#s-battle'); if (s) s.classList.toggle('cine', barsOn > 0);
  }
  function barsReset() { barsOn = 0; const s = sel('#s-battle'); if (s) s.classList.remove('cine'); }
  /* ---- speed lines radiating from the actor (skills, Overdrive) ---- */
  function speed(side, element, ms) {
    if (rm()) return;
    const p = posOf(side, 0.4), d = add('cine-speed el-' + (element || 'thermal'), '', ms || 650, sel('#fx'));
    d.style.setProperty('--cx', p.x.toFixed(1) + '%'); d.style.setProperty('--cy', p.y.toFixed(1) + '%');
  }
  /* ---- Overdrive / skill title banner ---- */
  function title(name, element, tag) {
    add('cine-title el-' + (element || 'thermal'), `<small>${esc(tag || 'OVERDRIVE')}</small><b>${esc(String(name).toUpperCase())}</b>`, 1400, sel('#fx'));
  }
  /* ---- halftone onomatopoeia: element word on a Ben-Day burst, smaller than and offset from the damage number ---- */
  const WORDS = { thermal: ['BOOM!', 'BURN!', 'FWOOSH!'], electric: ['ZAP!', 'CRACK!', 'ZZT!'], chem: ['SPLAT!', 'HISS!', 'SPLOSH!'] };
  const BIG = { thermal: 'KA-BOOM!', electric: 'KRAKA-ZAP!', chem: 'SPLATTT!' };
  function onom(side, element, power, big, at) {
    const el = WORDS[element] ? element : 'thermal';
    const word = big ? BIG[el] : WORDS[el][(Math.random() * WORDS[el].length) | 0];
    const p = posOf(side, big ? 0.06 : 0.12), out = side === 'p' ? -1 : 1;
    const d = add('onom el-' + el + (big ? ' big' : ''), `<i></i><b>${word}</b>`, 950, sel('#fx'));
    d.style.left = clamp(p.x + out * (big ? 8 : 7), 9, 91) + '%'; d.style.top = clamp(p.y, 20, 66) + '%';
    d.style.setProperty('--sz', (1.7 + Math.min(1.4, (power || 0) * 3.4) + (big ? 0.9 : 0)).toFixed(2) + 'rem');
    d.style.setProperty('--rot', (Math.random() * 14 - 7).toFixed(1) + 'deg');
    if (at) { d.style.left = clamp(at.x, 12, 88) + '%'; d.style.top = clamp(at.y, 20, 80) + '%'; }   // callers that know better (the KO word sits low, clear of the HUD and the damage number)
    return d;
  }
  /* ---- DOM impact frame and screen shake (3D uses the camera + post shader; these cover ?gl=0) ---- */
  let ifBusy = 0;
  function impactFrame() {
    if (rm() || Date.now() - ifBusy < 1400) return; ifBusy = Date.now();
    const d = add('cine-if', '', 160, sel('#arena')); d.style.opacity = 1;
    requestAnimationFrame(() => requestAnimationFrame(() => { d.style.opacity = 0; }));
  }
  function shake(amount) {
    if (rm()) return;
    const a = sel('#arena'); if (!a) return;
    a.style.setProperty('--a', (0.25 + Math.min(1.2, amount) * 0.9).toFixed(2) + 'rem');
    a.classList.remove('dshake'); void a.offsetWidth; a.classList.add('dshake');
    setTimeout(() => a.classList.remove('dshake'), 420);
  }
  /* damage number: size follows the share of max HP, drawn last (z-order in css) */
  function popSize(share, crit) { return (2.5 + Math.min(3.1, (share || 0) * 7.5) + (crit ? 0.4 : 0)).toFixed(2) + 'rem'; }

  /* ================== showcase (?demo=1): scripted looping fight, in-memory only ================== */
  const SHOW = {
    title: 3200,
    set: { weapon: 'w3', head: 'h3', torso: 't3', legs: 'l3' },
    foe: { id: 'showcase', name: 'MOLTEN GUARD', tag: 'SHOWCASE', blurb: '', build: { weapon: 'w1', head: 'h1', torso: 't1', legs: 'l1' }, lv: 5, drops: null, ai: { skill: 0, defend: 0, ult: 0 } },
    // player script: [action, prep(S)]; the enemy only throws basic thermal attacks, which counter the chem core
    script: [['attack'], ['skill', S => { S.p.en = Math.max(S.p.en, S.p.stats.weapon.skill.cost + 5); }], ['defend'],
      ['ult', S => { S.p.en = TUNE.enMax; S.e.hp = Math.min(S.e.hp, Math.round(S.e.stats.maxHp * 0.24)); }]],
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function until(fn, ms) { const t0 = Date.now(); while (!fn() && Date.now() - t0 < ms) await sleep(60); return fn(); }
  async function runDemo() {
    const M = window.__mecha; if (!M) return;
    document.body.classList.add('demo');
    OPPONENTS.showcase = SHOW.foe;
    M.G.settings.haptics = false; if (window.SFX && SFX.setHaptics) SFX.setHaptics(false);   // no vibrate calls while filming (in-memory only)
    const rot = ['acid', 'storm', 'lava']; let lap = demo.arena ? rot.indexOf(demo.arena) : 0;
    for (;;) {
      const arena = demo.arena || rot[lap % rot.length]; lap++;
      try {
        PARTS.forEach(p => M.G.owned.add(p.id));
        M.G.build = { ...SHOW.set }; M.G.xp = { w3: 450, h3: 450, t3: 450, l3: 450 }; M.G.oppId = 'showcase'; M.G.mapId = arena; M.G.fast = false;
        abortBattle(); showScreen('s-title'); NAV.cur = 's-title';
        await sleep(SHOW.title);
        M.startBattle();
        if (!await until(() => !M.BT.busy && M.BT.S, 9000)) continue;
        await sleep(350);
        for (const [act, prep] of SHOW.script) {
          const S = M.BT.S; if (!S || S.over) break;
          if (prep) { prep(S); applySnap(snap(S)); }
          const b = sel(`#action-bar [data-act="${act}"]`); if (b) { b.classList.add('demo-press'); setTimeout(() => b.classList.remove('demo-press'), 650); }
          await sleep(420);
          await M.doAction(act);
          await until(() => !M.BT.busy, 12000);
          await sleep(240);
        }
        for (let i = 0; i < 4 && M.BT.S && !M.BT.S.over; i++) { await M.doAction('attack'); await until(() => !M.BT.busy, 12000); }
        await sleep(2600);   // the 'end' event already holds the victory orbit; give the loop a final beat
      } catch (err) { console.error('demo loop error', err); await sleep(1500); }
    }
  }
  return { demo, intro, bars, barsReset, speed, title, onom, impactFrame, shake, popSize, runDemo };
})();
