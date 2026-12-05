
/* =====================================================================
 * 1. Data + rules engine (pure logic, no DOM; unit-tested in Node)
 *
 *  - All rule numbers live in this section.
 *  - One job per slot: weapon = damage/control/repair, torso = HP/DEF and
 *    core element, head = DEF plus a rider bonus, legs = SPD (turn order).
 *  - Both sides settle through the same code; the UI only plays back events.
 * ===================================================================== */

const RULES_VERSION = '0.4';

/* ---------- Base tuning ---------- */
const TUNE = {
  enMax: 100,            // EN cap
  enStart: 30,           // EN at battle start
  ultMult: 2.5,          // OVERDRIVE damage multiplier
  guardMult: 0.5,        // GUARD: attack damage taken x0.5 (poison and hazards unaffected)
  guardEn: 30,           // GUARD: instant EN refund
  maxRounds: 25,         // hard cap; past it the higher HP% wins
  hazardEvery: 3,        // map hazard period (rounds)
  variance: 0.08,        // damage roll +/-8%
  overload: { from: 10, perRound: 0.15 },   // OVERLOAD: from round 10, attack damage +15%/round (poison and hazards unaffected)
  base: { hp: 650, def: 0, spd: 100, en: 20 },
  counter: 1.3,          // element counter multiplier
  resist: 0.85,          // resisted multiplier
  poison: { maxStacks: 5, turns: 3, dotPct: 0.025, vulnPerStack: 0.05, healMult: 0.5 },
  // Part growth: level is per part with a rarity cap
  level: {
    per: 0.04,                                  // +4% to the part's own stats per level
    xp: [0, 50, 130, 250, 420],                 // cumulative XP for levels 1..5
    cap: { common: 3, rare: 5 },
    gain: { win: 30, draw: 20, lose: 12, dealtDiv: 12, takenDiv: 14, maxBonus: 60 },   // XP per battle for the parts that fought
  },
  drop: { later: 0.7 },                         // first win vs a rival always drops; later wins roll this chance (commons only)
};

/* ---------- Elements: THERMAL > CHEM > ELECTRIC > THERMAL ---------- */
const ELEMENTS = {
  thermal:  { id: 'thermal',  name: 'THERMAL', beats: 'chem',    why: 'Heat burns organic plating',
              c: { main: '#e8472b', dark: '#9c2a18', light: '#ff8f70', glow: '#ffb347', sec: '#2d2a36' } },
  electric: { id: 'electric', name: 'ELECTRIC', beats: 'thermal', why: 'Surges overload cooling circuits',
              c: { main: '#f4c400', dark: '#a37f00', light: '#ffe96b', glow: '#5ee7ff', sec: '#1d2b5c' } },
  chem:     { id: 'chem',     name: 'CHEM', beats: 'electric', why: 'Acid eats exposed circuitry',
              c: { main: '#5ccf2c', dark: '#2f7c13', light: '#b9ff7d', glow: '#d6ff4d', sec: '#33224f' } },
};
const ELEMENT_IDS = ['thermal', 'electric', 'chem'];

function elementMult(attEl, defEl) {
  if (ELEMENTS[attEl].beats === defEl) return TUNE.counter;
  if (ELEMENTS[defEl].beats === attEl) return TUNE.resist;
  return 1;
}

/* ---------- Slots ---------- */
const SLOTS = ['weapon', 'head', 'torso', 'legs'];
const SLOT_INFO = {
  weapon: { name: 'WEAPON', role: 'Attack element, skills, DMG, control, repair' },
  head:   { name: 'HEAD', role: 'DEF + one bonus: ATK / EN / HP' },
  torso:  { name: 'TORSO', role: 'HP, DEF, core element' },
  legs:   { name: 'LEGS', role: 'SPD, round order' },
};
const KIND_NAME = { melee: 'MELEE', ranged: 'RANGED', special: 'SPECIAL' };

/* ---------- Parts (18) ----------
 * Weapons: atk + skill (effects are data, read by the engine)
 * Armour: stats = { hp, def, spd, en, atkPct } */
const PARTS = [
  // weapons, melee
  { id: 'w1', slot: 'weapon', rarity: 'common', element: 'thermal',  kind: 'melee',   name: 'Plasma Cutter', atk: 145,
    blurb: 'Plasma edge. Slices layered plating.',
    skill: { name: 'Flame Combo', cost: 40, hits: [0.75, 0.75], desc: '2 hits · 150% DMG total' } },
  { id: 'w2', slot: 'weapon', rarity: 'common', element: 'electric', kind: 'melee',   name: 'Shock Hammer', atk: 140,
    blurb: 'Coils discharge on impact.',
    skill: { name: 'Thunder Smash', cost: 40, mult: 1.2, stun: 0.4, desc: '120% DMG · 40% STUN' } },
  { id: 'w3', slot: 'weapon', rarity: 'common', element: 'chem',     kind: 'melee',   name: 'Venom Cleaver', atk: 135,
    blurb: 'A cracked edge that seeps venom.',
    skill: { name: 'Corrode', cost: 40, mult: 0.9, poison: 1, desc: '90% DMG · +1 POISON' } },
  // weapons, ranged
  { id: 'w4', slot: 'weapon', rarity: 'rare', element: 'electric', kind: 'ranged',  name: 'Rail Sniper', atk: 145,
    blurb: 'Twin rails fire beyond sight.',
    skill: { name: 'Long Shot', cost: 40, mult: 1, crit: { p: 0.5, mult: 2 }, desc: '50% crit chance · DMG ×2' } },
  { id: 'w5', slot: 'weapon', rarity: 'rare', element: 'thermal',  kind: 'ranged',  name: 'Magma Cannon', atk: 145,
    blurb: 'Molten shells burn through cover.',
    skill: { name: 'Magma Barrage', cost: 40, mult: 1.5, desc: '150% DMG' } },
  { id: 'w6', slot: 'weapon', rarity: 'rare', element: 'chem',     kind: 'ranged',  name: 'Hive Missiles', atk: 140,
    blurb: 'Missile swarms carry nerve toxins.',
    skill: { name: 'Toxin Swarm', cost: 40, mult: 0.9, weaken: { pct: 0.4, turns: 2 }, desc: '90% DMG · WEAKEN -40% ATK until end of next round' } },
  // weapons, special
  { id: 'w7', slot: 'weapon', rarity: 'rare', element: 'chem',     kind: 'special', name: 'Nano Repair Unit', atk: 115,
    blurb: 'Nanobots seal torn armor.',
    skill: { name: 'Field Repair', cost: 45, heal: 0.3, desc: '30% max HP repair · POISON halves healing' } },
  { id: 'w8', slot: 'weapon', rarity: 'rare', element: 'electric', kind: 'special', name: 'EMP Pulser', atk: 135,
    blurb: 'Directed pulses jam control circuits.',
    skill: { name: 'EMP Pulse', cost: 50, mult: 0.8, stun: 1, desc: '80% DMG · STUN · 1 round immunity' } },
  { id: 'w9', slot: 'weapon', rarity: 'rare', element: 'thermal',  kind: 'special', name: 'Drain Core', atk: 125,
    blurb: 'Heat coils convert damage into repairs.',
    skill: { name: 'Energy Drain', cost: 40, mult: 1, lifesteal: 1, desc: '100% DMG · heal DMG dealt' } },
  // heads
  { id: 'h1', slot: 'head', rarity: 'common',  element: 'thermal',  name: 'Molten Helm', stats: { def: 8, atkPct: 0.04 },
    blurb: 'Thermal sights track targets through smoke.' },
  { id: 'h2', slot: 'head', rarity: 'common',  element: 'electric', name: 'Thunder Helm', stats: { def: 6, en: 8 },
    blurb: 'Signal processors reroute energy.' },
  { id: 'h3', slot: 'head', rarity: 'common',  element: 'chem',     name: 'Twin-Blade Helm', stats: { def: 10, hp: 40 },
    blurb: 'Twin horns crown a sealed toxin mask.' },
  // torsos
  { id: 't1', slot: 'torso', rarity: 'common', element: 'thermal',  name: 'Molten Core', stats: { hp: 140, def: 20, atkPct: 0.06 },
    blurb: 'An exposed reactor feeds the weapons.' },
  { id: 't2', slot: 'torso', rarity: 'rare', element: 'electric', name: 'Thunder Core', stats: { hp: 140, def: 18, en: 4 },
    blurb: 'Capacitor banks store reserve energy.' },
  { id: 't3', slot: 'torso', rarity: 'rare', element: 'chem',     name: 'Toxin Plate', stats: { hp: 190, def: 26 },
    blurb: 'Back vials feed glowing armor seams.' },
  // legs
  { id: 'l1', slot: 'legs', rarity: 'common',  element: 'thermal',  name: 'Molten Legs', stats: { hp: 90, def: 12, spd: 6 },
    blurb: 'Heavy thrusters brace the frame.' },
  { id: 'l2', slot: 'legs', rarity: 'common',  element: 'electric', name: 'Thunder Legs', stats: { hp: 90, def: 10, spd: 18 },
    blurb: 'Magnetic rings drive rapid movement.' },
  { id: 'l3', slot: 'legs', rarity: 'common',  element: 'chem',     name: 'Blacksteel Greaves', stats: { hp: 120, def: 14, spd: 4 },
    blurb: 'Blacksteel plates outlast blade and acid.' },
];
const PART_BY_ID = Object.assign(Object.create(null), Object.fromEntries(PARTS.map(p => [p.id, p])));
const RARITY_NAME = { common: 'COMMON', rare: 'RARE' };

/* ---------- Part levels ---------- */
function levelCap(p) { return TUNE.level.cap[p.rarity] || 1; }
function levelFromXp(p, xp) {
  let lv = 1;
  for (let i = 1; i < TUNE.level.xp.length; i++) if (xp >= TUNE.level.xp[i]) lv = i + 1;
  return Math.min(lv, levelCap(p));
}
// display: current level, cap, progress in level (pct = 1 at cap)
function levelInfo(p, xp) {
  xp = xp || 0;
  const lv = levelFromXp(p, xp), cap = levelCap(p), T = TUNE.level.xp;
  if (lv >= cap) return { lv, cap, max: true, cur: 0, need: 0, pct: 1, xp };
  const cur = xp - T[lv - 1], need = T[lv] - T[lv - 1];
  return { lv, cap, max: false, cur, need, pct: Math.max(0, Math.min(1, cur / need)), xp };
}
function lvMult(lv) { return 1 + TUNE.level.per * (Math.max(1, lv) - 1); }
// put every part of one mech at the same level (clamped by caps); used for AI rivals
function levelsFor(build, lv) {
  const out = {};
  for (const id of Object.values(build)) out[id] = Math.min(lv, levelCap(PART_BY_ID[id]));
  return out;
}
// visual tier: 0 plain; 1 glow (level 3); 2 pulse + extra detail (max level)
function visualTier(p, lv) {
  const cap = levelCap(p);
  if (lv >= cap && lv >= 3) return 2;
  return lv >= 3 ? 1 : 0;
}

// card numbers: W01.. / H01.. / T01.. / L01..
(function numberParts() {
  const cnt = {};
  for (const p of PARTS) {
    const k = p.slot[0].toUpperCase();
    cnt[k] = (cnt[k] || 0) + 1;
    p.no = k + String(cnt[k]).padStart(2, '0');
  }
})();

/* ---------- Sets: head + torso + legs of one element ---------- */
const SETS = {
  thermal:  { name: 'MOLTEN', desc: '+25% attack DMG',         dmgPct: 0.25 },
  electric: { name: 'THUNDER', desc: '+15 EN / round',   enRegen: 15 },
  chem:     { name: 'BIO', desc: '+2% max HP / round', hpRegenPct: 0.02 },
};

/* ---------- Maps: boost one element; periodic hazard, matching core is immune and gains a bonus ---------- */
const MAPS = {
  acid: { id: 'acid', name: 'ACID RAIN DISTRICT', ico: 'rain', desc: 'Acid rain strips abandoned factories.',
          amp: { element: 'chem', mult: 1.25 },
          hazard: { name: 'ACID RAIN', every: TUNE.hazardEvery, dmgPct: 0.06, escalate: 0.5, immune: 'chem',
                    bonus: { type: 'heal', pct: 0.06 }, text: 'acid corrosion' } },
  storm: { id: 'storm', name: 'STORM GRID', ico: 'storm', desc: 'Lightning strikes beneath live power lines.',
          amp: { element: 'electric', mult: 1.25 },
          hazard: { name: 'LIGHTNING', every: TUNE.hazardEvery, dmgPct: 0.05, escalate: 0.5, immune: 'electric',
                    bonus: { type: 'energy', value: 25 }, text: 'lightning strike' } },
  lava: { id: 'lava', name: 'MAGMA FOUNDRY', ico: 'lava', desc: 'Lava erupts through the foundry floor.',
          amp: { element: 'thermal', mult: 1.25 },
          hazard: { name: 'ERUPTION', every: TUNE.hazardEvery, dmgPct: 0.05, escalate: 0.5, immune: 'thermal',
                    bonus: { type: 'empower', pct: 0.2, turns: 2 }, text: 'lava burn' } },
};
const MAP_IDS = ['acid', 'storm', 'lava'];

/* ---------- Rivals (CPU) ---------- */
const OPPONENTS = {
  toxin: { id: 'toxin', name: 'VENOM BLADE', tag: 'POISON · EXPOSE',
           blurb: 'Claws stack poison. Each dose deepens the damage.',
           build: { weapon: 'w3', head: 'h3', torso: 't3', legs: 'l3' }, lv: 2, drops: ['w3', 'h3', 'l3'],
           ai: { skill: 0.85, defend: 0.05, ult: 0.9 } },
  medic: { id: 'medic', name: 'FIELD MEDIC', tag: 'REPAIR · SUSTAIN',
           blurb: 'Repairs damaged plating to outlast opponents.',
           build: { weapon: 'w7', head: 'h2', torso: 't1', legs: 'l2' }, lv: 2, drops: ['h2', 'l2'],
           ai: { skill: 0.6, defend: 0.15, ult: 0.9 } },
  fold: { id: 'fold', name: 'FOLD DOMAIN', tag: 'STUN · DISRUPT',
           blurb: 'Fast EMP strikes interrupt your next move.',
           build: { weapon: 'w8', head: 'h2', torso: 't2', legs: 'l2' }, lv: 2, drops: ['w2', 'h2', 'l2'],
           ai: { skill: 0.9, defend: 0.1, ult: 0.9 } },
  rookie: { id: 'rookie', name: 'TRAINING DRONE', tag: 'RANDOM BUILD',
           blurb: 'A training frame with random parts.',
           build: null, lv: 1, drops: null,
           ai: { skill: 0.45, defend: 0.1, ult: 0.9 } },
};
const OPPONENT_IDS = ['toxin', 'medic', 'fold', 'rookie'];
const AI_DEFAULT = { skill: 0.5, defend: 0.1, ult: 0.9 };

/* ---------- Helpers ---------- */
function opp(side) { return side === 'p' ? 'e' : 'p'; }

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBuild(rng) {
  const pick = slot => {
    const arr = PARTS.filter(p => p.slot === slot);
    return arr[Math.floor(rng() * arr.length)].id;
  };
  return { weapon: pick('weapon'), head: pick('head'), torso: pick('torso'), legs: pick('legs') };
}

// effective stat of one part at a level (weapons: atk; armour: hp / def / spd / en / atkPct)
function partVal(p, k, lv) {
  const base = p.slot === 'weapon' ? (k === 'atk' ? p.atk : 0) : ((p.stats && p.stats[k]) || 0);
  if (!base) return 0;
  const x = base * lvMult(Math.min(lv || 1, levelCap(p)));
  return k === 'atkPct' ? x : Math.round(x);
}
function statChips(p, lv) {
  const out = [];
  if (p.slot === 'weapon') { out.push('ATK ' + partVal(p, 'atk', lv)); return out; }
  const v = k => partVal(p, k, lv);
  if (v('hp')) out.push('HP +' + v('hp'));
  if (v('def')) out.push('DEF +' + v('def'));
  if (v('spd')) out.push('SPD +' + v('spd'));
  if (v('en')) out.push('EN +' + v('en'));
  if (v('atkPct')) out.push('ATK +' + Math.round(v('atkPct') * 100) + '%');
  return out;
}

/* ---------- Mech stats ---------- */
// lv: { part id: level }, missing = 1; each part clamps to its own cap
function computeStats(b, lv) {
  const w = PART_BY_ID[b.weapon], h = PART_BY_ID[b.head], t = PART_BY_ID[b.torso], l = PART_BY_ID[b.legs];
  const armor = [h, t, l];
  const L = p => Math.min((lv && lv[p.id]) || 1, levelCap(p));
  const sum = k => armor.reduce((a, p) => a + partVal(p, k, L(p)), 0);
  const set = (h.element === t.element && t.element === l.element) ? t.element : null;
  const si = set ? SETS[set] : null;
  const def = TUNE.base.def + sum('def');
  return {
    weapon: w, weaponElement: w.element, coreElement: t.element, set,
    maxHp: TUNE.base.hp + sum('hp'),
    def,
    spd: TUNE.base.spd + sum('spd'),
    enRegen: TUNE.base.en + sum('en') + ((si && si.enRegen) || 0),
    atkMult: 1 + sum('atkPct') + ((si && si.dmgPct) || 0),
    atk: Math.round(partVal(w, 'atk', L(w)) * (1 + sum('atkPct') + ((si && si.dmgPct) || 0))),
    lv: { weapon: L(w), head: L(h), torso: L(t), legs: L(l) },
    hpRegenPct: (si && si.hpRegenPct) || 0,
    mitigation: 100 / (100 + def),            // share of incoming damage taken
  };
}

// a's weapon vs b's core element: 'strong' counters / 'weak' resisted / null even
function matchup(statsA, statsB) {
  const m = elementMult(statsA.weaponElement, statsB.coreElement);
  return m > 1 ? 'strong' : m < 1 ? 'weak' : null;
}

/* ---------- Battle state ---------- */
function makeFighter(side, name, build, lv) {
  const stats = computeStats(build, lv);
  return {
    side, name, build: { ...build }, stats,
    hp: stats.maxHp, en: TUNE.enStart,
    dealt: 0, taken: 0,
    st: { stun: 0, stunImmune: 0, guard: false, poison: null, weaken: null, empower: null },
  };
}

function newBattle(o) {
  return {
    round: 1, over: false, winner: null, reason: null,
    mapId: o.mapId, map: MAPS[o.mapId],
    rng: o.rng || Math.random,
    ai: o.ai || AI_DEFAULT, aiPlayer: o.aiPlayer || null,
    p: makeFighter('p', o.playerName || 'YOU', o.playerBuild, o.playerLevels),
    e: makeFighter('e', o.enemyName || 'Enemy', o.enemyBuild, o.enemyLevels),
  };
}

function snapF(f) {
  const c = x => (x ? { ...x } : null);
  return { hp: f.hp, maxHp: f.stats.maxHp, en: f.en,
           st: { stun: f.st.stun, stunImmune: f.st.stunImmune, guard: f.st.guard,
                 poison: c(f.st.poison), weaken: c(f.st.weaken), empower: c(f.st.empower) } };
}
function snap(S) { return { p: snapF(S.p), e: snapF(S.e) }; }

/* ---------- Damage ---------- */
function calcDamage(S, att, def, mult) {
  const el = att.stats.weaponElement;
  const em = elementMult(el, def.stats.coreElement);
  const amp = (S.map.amp && S.map.amp.element === el) ? S.map.amp.mult : 1;
  const weak = att.st.weaken ? 1 - att.st.weaken.pct : 1;
  const emp = att.st.empower ? 1 + att.st.empower.pct : 1;
  const vuln = def.st.poison ? 1 + TUNE.poison.vulnPerStack * def.st.poison.stacks : 1;
  const guard = def.st.guard ? TUNE.guardMult : 1;
  const variance = 1 - TUNE.variance + S.rng() * 2 * TUNE.variance;
  const ov = S.round >= TUNE.overload.from ? 1 + TUNE.overload.perRound * (S.round - TUNE.overload.from + 1) : 1;
  const raw = att.stats.atk * mult * em * amp * weak * emp * vuln * guard * ov * def.stats.mitigation * variance;
  return { dmg: Math.max(1, Math.round(raw)), counter: em > 1 ? 'strong' : em < 1 ? 'weak' : null };
}

function dealHit(S, push, side, mult, extra) {
  const att = S[side], def = S[opp(side)];
  const r = calcDamage(S, att, def, mult);
  const lost = Math.min(def.hp, r.dmg);                 // HP actually lost (overkill is not counted for lifesteal or stats)
  def.hp -= lost;
  att.dealt += lost; def.taken += lost;
  push(Object.assign({ type: 'hit', actor: side, target: def.side, dmg: r.dmg, lost, counter: r.counter }, extra || {}));
  return lost;
}

// all healing goes through here: while poisoned it is xhealMult (poison counters repair)
function healAmount(f, amount) {
  return f.st.poison ? Math.round(amount * TUNE.poison.healMult) : amount;
}
function healFighter(S, push, f, amount, src) {
  const real = Math.max(0, Math.min(f.stats.maxHp - f.hp, healAmount(f, amount)));
  f.hp += real;
  push({ type: 'heal', target: f.side, amount: real, src, reduced: !!f.st.poison });
  return real;
}

function tryStun(S, push, srcSide, target, p) {
  if (target.hp <= 0) return;
  if (target.st.stunImmune > 0) { push({ type: 'resist', target: target.side, what: 'stun' }); return; }
  if (p >= 1 || S.rng() < p) {
    target.st.stun = 1;
    push({ type: 'status', target: target.side, status: 'stun', src: srcSide });
  }
}
function addPoison(S, push, target, n) {
  const cur = target.st.poison;
  const stacks = Math.min(TUNE.poison.maxStacks, (cur ? cur.stacks : 0) + n);
  target.st.poison = { stacks, turns: TUNE.poison.turns };
  push({ type: 'status', target: target.side, status: 'poison', stacks });
}
function addWeaken(S, push, target, wk) {
  target.st.weaken = { pct: wk.pct, turns: wk.turns };
  push({ type: 'status', target: target.side, status: 'weaken', pct: wk.pct });
}

/* ---------- Actions ---------- */
function sanitizeAction(f, action) {
  const sk = f.stats.weapon.skill;
  if (action === 'skill') return f.en >= sk.cost ? 'skill' : 'attack';
  if (action === 'ult') return f.en >= TUNE.enMax ? 'ult' : 'attack';
  if (action === 'defend') return 'defend';
  return 'attack';
}

function perform(S, push, side, action) {
  const f = S[side], t = S[opp(side)], w = f.stats.weapon;
  const base = { actor: side, kind: w.kind, element: w.element, weaponId: w.id };
  if (action === 'attack') {
    push(Object.assign({ type: 'act', action: 'attack', name: 'ATTACK' }, base));
    dealHit(S, push, side, 1, { kind: w.kind });
  } else if (action === 'ult') {
    f.en = 0;
    push(Object.assign({ type: 'act', action: 'ult', name: 'OVERDRIVE' }, base));
    dealHit(S, push, side, TUNE.ultMult, { kind: w.kind, big: true });
  } else if (action === 'skill') {
    const sk = w.skill;
    f.en -= sk.cost;
    push(Object.assign({ type: 'act', action: 'skill', name: sk.name, self: !!sk.heal && !sk.mult && !sk.hits }, base));
    let dealt = 0;
    if (sk.hits) {
      sk.hits.forEach((m, i) => { if (t.hp > 0) dealt += dealHit(S, push, side, m, { idx: i, total: sk.hits.length, kind: w.kind }); });
    } else if (sk.mult) {
      let m = sk.mult, crit = false;
      if (sk.crit && S.rng() < sk.crit.p) { crit = true; m *= sk.crit.mult; }
      dealt = dealHit(S, push, side, m, { crit, kind: w.kind });
    }
    if (t.hp > 0) {
      if (sk.stun) tryStun(S, push, side, t, sk.stun);
      if (sk.poison) addPoison(S, push, t, sk.poison);
      if (sk.weaken) addWeaken(S, push, t, sk.weaken);
    }
    if (sk.lifesteal && dealt > 0) healFighter(S, push, f, Math.round(dealt * sk.lifesteal), 'lifesteal');
    if (sk.heal) healFighter(S, push, f, Math.round(f.stats.maxHp * sk.heal), 'repair');
  }
}

/* ---------- CPU decisions ---------- */
function skillUseful(f, foe, sk) {
  if (sk.heal) return f.hp < f.stats.maxHp * 0.8;
  if (sk.stun && sk.stun >= 1 && (foe.st.stunImmune > 0 || foe.st.stun > 0)) return false;
  if (sk.poison && foe.st.poison && foe.st.poison.stacks >= TUNE.poison.maxStacks) return false;
  if (sk.weaken && foe.st.weaken) return false;
  return true;
}

function chooseAI(S, side) {
  const f = S[side], foe = S[opp(side)];
  const ai = (side === 'e' ? S.ai : S.aiPlayer) || AI_DEFAULT;
  const sk = f.stats.weapon.skill, r = S.rng;
  if (f.st.stun > 0) return 'attack';
  if (f.en >= TUNE.enMax && r() < (ai.ult == null ? 0.9 : ai.ult)) return 'ult';
  if (sk.heal && f.en >= sk.cost && f.hp <= f.stats.maxHp * 0.55) return 'skill';
  if (f.hp <= f.stats.maxHp * 0.3 && r() < ai.defend) return 'defend';
  if (f.en >= sk.cost && skillUseful(f, foe, sk) && r() < ai.skill) return 'skill';
  return 'attack';
}

/* ---------- Win / loss ---------- */
function checkKO(S, push) {
  const pd = S.p.hp <= 0, ed = S.e.hp <= 0;
  if (!pd && !ed) return false;
  S.over = true;
  S.winner = (pd && ed) ? 'draw' : (ed ? 'p' : 'e');
  if (pd) push({ type: 'ko', target: 'p' });
  if (ed) push({ type: 'ko', target: 'e' });
  push({ type: 'end', winner: S.winner, reason: 'ko' });
  return true;
}

/* ---------- Round settlement ---------- */
function endRound(S, push) {
  // 1) poison
  for (const side of ['p', 'e']) {
    const f = S[side];
    if (f.st.poison && f.hp > 0) {
      const dot = Math.max(1, Math.round(f.stats.maxHp * TUNE.poison.dotPct * f.st.poison.stacks));
      const real = Math.min(f.hp, dot);                    // count only HP actually lost (overkill excluded from damage stats and XP)
      f.hp -= real;
      f.taken += real; S[opp(side)].dealt += real;
      push({ type: 'dot', target: side, dmg: dot, lost: real, stacks: f.st.poison.stacks });
    }
  }
  if (checkKO(S, push)) return;

  // 2) status decay (before the hazard, so statuses the hazard just applied last their full duration)
  for (const side of ['p', 'e']) {
    const f = S[side];
    for (const k of ['poison', 'weaken', 'empower']) {
      if (f.st[k]) {
        f.st[k].turns -= 1;
        if (f.st[k].turns <= 0) { f.st[k] = null; push({ type: 'status-end', target: side, status: k }); }
      }
    }
    if (f.st.stunImmune > 0) f.st.stunImmune -= 1;
    f.st.guard = false;
  }

  // 3) map hazard
  const hz = S.map.hazard;
  if (hz && S.round % hz.every === 0) {
    const results = [];
    for (const side of ['p', 'e']) {
      const f = S[side];
      if (hz.immune === f.stats.coreElement) {
        const b = hz.bonus;
        if (b.type === 'heal') {
          const real = Math.min(f.stats.maxHp - f.hp, healAmount(f, Math.round(f.stats.maxHp * b.pct)));
          f.hp += real; results.push({ target: side, kind: 'heal', value: real });
        } else if (b.type === 'energy') {
          const real = Math.min(TUNE.enMax - f.en, b.value);
          f.en += real; results.push({ target: side, kind: 'energy', value: real });
        } else if (b.type === 'empower') {
          f.st.empower = { pct: b.pct, turns: b.turns };
          results.push({ target: side, kind: 'empower', value: Math.round(b.pct * 100) });
        }
      } else {
        const nth = Math.floor(S.round / hz.every);
        const dmg = Math.max(1, Math.round(f.stats.maxHp * hz.dmgPct * (1 + (hz.escalate || 0) * (nth - 1))));
        const real = Math.min(f.hp, dmg);
        f.hp -= real; f.taken += real;
        results.push({ target: side, kind: 'dmg', value: dmg, lost: real });
      }
    }
    push({ type: 'hazard', mapId: S.mapId, name: hz.name, text: hz.text, nth: Math.floor(S.round / hz.every), results });
    if (checkKO(S, push)) return;
  }

  // 4) regen
  const regen = {};
  for (const side of ['p', 'e']) {
    const f = S[side];
    const en = Math.min(TUNE.enMax - f.en, f.stats.enRegen); f.en += en;
    let hp = 0;
    if (f.stats.hpRegenPct && f.hp > 0) hp = Math.min(f.stats.maxHp - f.hp, healAmount(f, Math.round(f.stats.maxHp * f.stats.hpRegenPct)));
    f.hp += hp;
    regen[side] = { en, hp };
  }
  push({ type: 'regen', regen });

  // 5) hard cap on rounds
  if (S.round >= TUNE.maxRounds) {
    const a = S.p.hp / S.p.stats.maxHp, b = S.e.hp / S.e.stats.maxHp;
    S.over = true; S.winner = Math.abs(a - b) < 1e-9 ? 'draw' : (a > b ? 'p' : 'e'); S.reason = 'timeout';
    push({ type: 'end', winner: S.winner, reason: 'timeout' });
    return;
  }
  S.round += 1;
}

/* Play one round: both sides pick an action, SPD sets the order (ties go to the player).
 * Returns the event list; each event carries a snap (both sides' snapshot after it) so the UI can sync. */
function playRound(S, pAction) {
  if (S.over) return [];
  const ev = [];
  const push = e => { e.snap = snap(S); ev.push(e); };
  const acts = { p: sanitizeAction(S.p, pAction), e: sanitizeAction(S.e, chooseAI(S, 'e')) };
  const first = S.p.stats.spd >= S.e.stats.spd ? 'p' : 'e';
  const order = [first, opp(first)];
  push({ type: 'round', round: S.round, first, mapId: S.mapId });

  // GUARD lands before any attack (like Protect): turn order does not matter
  for (const side of ['p', 'e']) {
    const f = S[side];
    if (acts[side] === 'defend' && f.st.stun === 0) {
      f.st.guard = true;
      f.en = Math.min(TUNE.enMax, f.en + TUNE.guardEn);
      push({ type: 'act', action: 'defend', actor: side, name: 'GUARD', element: f.stats.coreElement });
    }
  }
  for (const side of order) {
    if (S.over) break;
    const f = S[side];
    if (f.hp <= 0) continue;
    if (f.st.stun > 0) {                    // stunned: the next action is lost, whenever the stun landed
      f.st.stun = 0; f.st.stunImmune = 2;   // then immune to stun for a full round
      push({ type: 'skip', actor: side, reason: 'stun' });
      continue;
    }
    if (acts[side] === 'defend') continue;
    perform(S, push, side, acts[side]);
    checkKO(S, push);
  }
  if (!S.over) endRound(S, push);
  return ev;
}

/* ---------- Drops: CPU battles drop commons only; rares come from physical card packs ----------
 * Each rival has its own drop list (drops); without one the pool is all commons. First win drops the first unowned entry. */
function dropPool(oppId, owned) {
  const o = OPPONENTS[oppId];
  const list = (o && o.drops) ? o.drops : PARTS.filter(p => p.rarity === 'common').map(p => p.id);
  return list.filter(id => PART_BY_ID[id] && PART_BY_ID[id].rarity === 'common' && !owned.has(id));
}
function rollReward(oppId, owned, wins, rng) {
  const pool = dropPool(oppId, owned);
  if (!pool.length) return null;
  if (!wins[oppId]) return pool[0];
  return rng() < TUNE.drop.later ? pool[Math.floor(rng() * pool.length)] : null;
}

/* ---------- XP: parts that fought earn XP from this battle ----------
 * Weapon feeds on damage dealt, armour (head / torso / legs) on damage taken, result gives base XP. */
function xpGain(S, side) {
  const f = S[side], G = TUNE.level.gain;
  const base = S.winner === side ? G.win : S.winner === 'draw' ? G.draw : G.lose;
  const wb = Math.min(G.maxBonus, Math.round(f.dealt / G.dealtDiv));
  const ab = Math.min(G.maxBonus, Math.round(f.taken / G.takenDiv));
  return { weapon: base + wb, head: base + ab, torso: base + ab, legs: base + ab };
}
// add XP to xpMap ({part id: total XP}), return the change for each fighting part
function applyXp(xpMap, build, gains) {
  const out = [];
  for (const slot of SLOTS) {
    const id = build[slot], p = PART_BY_ID[id];
    const before = xpMap[id] || 0, after = before + gains[slot];
    xpMap[id] = after;
    const a = levelFromXp(p, before), b = levelFromXp(p, after);
    out.push({ id, slot, gain: gains[slot], from: a, to: b, up: b > a, max: b >= levelCap(p) });
  }
  return out;
}

/* ---------- Card reading: parse tag text into part ids ----------
 * Accepts a full link (...?card=w3,h2), mecha:w3, or bare ids. Invalid content returns []. */
function parseCardPayload(text) {
  if (typeof text !== 'string') return [];
  let raw = text.trim();
  const m = /[?&#]card=([^&#\s]+)/i.exec(raw);
  if (m) { try { raw = decodeURIComponent(m[1]); } catch (e) { raw = m[1]; } }
  else raw = raw.replace(/^mecha:/i, '');
  const ids = raw.split(/[,\s;]+/).map(x => x.trim().toLowerCase()).filter(x => Object.prototype.hasOwnProperty.call(PART_BY_ID, x));
  return [...new Set(ids)];
}

/* Power score (display only) */
function powerOf(b, lv) {
  const s = computeStats(b, lv);
  return Math.round(s.maxHp * 0.1 + s.atk * 0.8 + s.def * 1.2 + (s.spd - 100) * 0.8 + s.enRegen);
}

if (typeof module !== 'undefined') {
  module.exports = {
    RULES_VERSION, TUNE, ELEMENTS, ELEMENT_IDS, elementMult, SLOTS, SLOT_INFO, KIND_NAME,
    PARTS, PART_BY_ID, SETS, MAPS, MAP_IDS, OPPONENTS, OPPONENT_IDS, AI_DEFAULT, opp, mulberry32,
    randomBuild, statChips, computeStats, matchup, makeFighter, newBattle, calcDamage, playRound,
    chooseAI, rollReward, powerOf, snap,
    RARITY_NAME, levelCap, levelFromXp, levelInfo, lvMult, levelsFor, visualTier, partVal, dropPool, xpGain, applyXp, parseCardPayload,
  };
}

