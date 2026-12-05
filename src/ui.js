
/* =====================================================================
 * 3. UI and interaction (landscape)
 * ===================================================================== */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const isPart = id => own(PART_BY_ID, id);
// Sound hook: audio.js defines window.SFX; combat code calls emitSfx(name, {side, element, big}) at each moment.
const setSpace = k => { try { if (window.SFX && window.SFX.setSpace) window.SFX.setSpace(k); } catch (e) { /* audio must never break play */ } };   // room sound of the current screen: an arena id, or '' for the menus
const emitSfx = (name, o) => { try { if (window.SFX) window.SFX.play(name, o || {}); } catch (e) { /* audio must never break play */ } };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- icons ---------- */
const IC = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.6M12 18.4V21M3 12h2.6M18.4 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  nfc: '<path d="M8.5 8a6 6 0 0 1 0 8"/><path d="M12 5.3a10 10 0 0 1 0 13.4"/><path d="M15.6 2.8a14 14 0 0 1 0 18.4"/><rect x="2.5" y="9" width="3" height="6" rx="1.2"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2l-5.7 5.7a2 2 0 0 0 2.8 2.8l5.7-5.7a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  sword: '<path d="M5 19l9-9M14 10l5-5V3h-2l-5 5M7 13l4 4M4 20l2-2"/>',
  shield: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
  spark: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>',
  star: '<path d="M12 2l3 7 7 .7-5.3 4.7 1.7 7.1L12 17.6 5.6 21.5l1.7-7.1L2 9.7 9 9z"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3 3.2 15 0 18M12 3c-3.2 3-3.2 15 0 18"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="M5 12.5l5 5 9-10.5"/>',
  card: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9.5 17h5"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  helmet: '<path d="M5 15a7 7 0 0 1 14 0v3H5zM8.5 12.5h7M9 18v2.5M15 18v2.5"/>',
  armor: '<path d="M6.5 4h11l2 4-2.8 2v9.5H7.3V10L4.5 8z"/><circle cx="12" cy="11.5" r="2.2"/><path d="M9.5 16h5"/>',
  legs: '<path d="M7.5 3h3.8l.5 7.5-1 7H8.2zM12.7 3h3.8l-.7 7.5 1 7h-2.6z"/><path d="M5.5 20.8h5.8M12.7 20.8h5.8"/>',
  home: '<path d="M4 11.5l8-7.5 8 7.5"/><path d="M6.5 9.5V20h11V9.5"/>',
  flame: '<path d="M12 2c1.2 3.8 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2.2 1-3.5 2.2-4.5 0 1.8.8 3 2 3.4C10.3 8.6 10.6 5 12 2z"/>',
  bolt: '<path d="M13.5 2L5 13.5h6L10 22l9-12h-6z"/>',
  drop: '<path d="M12 2.5c3 3.8 7 7.6 7 11.5a7 7 0 0 1-14 0c0-3.9 4-7.7 7-11.5z"/>',
  burst: '<path d="M12 2l2.2 5.6L20 5.6l-2 5.8L22 14l-5.8.8L18 21l-6-3-6 3 1.8-6.2L2 14l4-2.6-2-5.8 5.8 2z"/>',
  chev: '<path d="M6 7l5 5-5 5M13 7l5 5-5 5"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  swap: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
  reset: '<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4.5h4.5"/>',
  fast: '<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z"/>',
  rain: '<path d="M7 14a4 4 0 0 1 .8-7.9A5 5 0 0 1 17.5 7.5 3.5 3.5 0 0 1 17 14z"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/>',
  storm: '<path d="M7 13a4 4 0 0 1 .8-7.9A5 5 0 0 1 17.5 6.5 3.5 3.5 0 0 1 17 13z"/><path d="M12.5 11l-2.5 4.5h3L11 20"/>',
  lava: '<path d="M3 20l5-9h8l5 9z"/><path d="M9 11l1.5-3h3L15 11"/><path d="M12 8V4M9.5 5.5L8 3.5M14.5 5.5L16 3.5"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><circle cx="9" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="15" r="1" fill="currentColor"/><circle cx="15" cy="9" r="1" fill="currentColor"/><circle cx="9" cy="15" r="1" fill="currentColor"/>',
  snd: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5"/><path d="M18 7a7 7 0 0 1 0 10"/>',
  sndOff: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
  flee: '<path d="M14 4h6v16h-6"/><path d="M4 12h11M11 8l4 4-4 4"/>',
};
const IC_FILL = new Set(['flame', 'bolt', 'drop', 'star', 'burst']);
function icon(n, cls) { return `<svg class="ic${IC_FILL.has(n) ? ' fill' : ''}${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`; }
/* NFC mark: a tag (the square) and its waves (three arcs). One idea, one colour, a magenta misregistration behind it as the only comic touch.
 * nfcEmblem(true) is the card back: the mark and the wordmark; the card's own border and offset shadow are the frame. nfcEmblem(false) is the mark alone. */
function nfcEmblem(card) {
  const radii = [27, 46, 65], stroke = 8, tag = 18, offset = 2.6, half = 42 * Math.PI / 180, f = n => n.toFixed(2);
  const arc = r => `M${f(r * Math.cos(half))} ${f(-r * Math.sin(half))}A${r} ${r} 0 0 1 ${f(r * Math.cos(half))} ${f(r * Math.sin(half))}`;
  const mark = (dx, dy, col) => `<g transform="translate(${dx} ${dy})" fill="none" stroke="${col}" stroke-linecap="round">
      <rect x="${-tag / 2}" y="${-tag / 2}" width="${tag}" height="${tag}" rx="4" fill="${col}" stroke="none"/>
      ${radii.map((r, i) => `<path class="nw nw${i}" d="${arc(r)}" stroke-width="${stroke}"/>`).join('')}</g>`;
  // Balance the silhouette centre with its painted area: the long outer waves pull the visual weight right.
  const sumR = radii.reduce((s, r) => s + r, 0), sumR2 = radii.reduce((s, r) => s + r * r, 0);
  const boundsX = (-tag / 2 + Math.max(...radii) + stroke / 2 + offset) / 2;
  const inkX = stroke * 2 * Math.sin(half) * sumR2 / (tag * tag + stroke * 2 * half * sumR) + offset / 2;
  const opticalX = (boundsX + inkX) / 2;
  const glyph = `<g transform="translate(${-opticalX} ${-offset / 2})">${mark(offset, offset, '#ff2bd6')}${mark(0, 0, '#19f0ff')}</g>`;
  if (!card) return `<svg class="nfce core" viewBox="-52 -52 104 104" aria-hidden="true">${glyph}</svg>`;
  // Centre one compact mark/wordmark lockup. The label compensates for trailing tracking and the italic font.
  return `<svg class="nfce card" viewBox="0 0 200 290" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g transform="translate(100 132) scale(.9)">${glyph}</g>
    <text class="nf-word" x="104" y="201" text-anchor="middle">MECHA NFC</text></svg>`;
}
const EL_ICON = { thermal: 'flame', electric: 'bolt', chem: 'drop' };
const SLOT_ICON = { weapon: 'sword', head: 'helmet', torso: 'armor', legs: 'legs' };
const elIconChip = (el, ico) => `<span class="tag el-${el}">${icon(ico)}${icon(EL_ICON[el])}</span>`;
const elChip = (el, txt) => `<span class="tag el-${el}">${icon(EL_ICON[el])}${txt || ELEMENTS[el].name}</span>`;
const rarChip = p => `<span class="tag ${p.rarity === 'rare' ? 'rare' : 'dim'}">${RARITY_NAME[p.rarity]}</span>`;
const mapIcon = id => icon(id === 'random' ? 'dice' : MAPS[id].ico);

/* ---------- save ---------- */
const SAVE_KEY = 'mecha_nfc_demo_v3', OLD_KEY = 'mecha_nfc_demo_v2';
const STARTER = ['w1', 'h1', 't1', 'l1'];
const MAP_CHOICES = [...MAP_IDS, 'random'];
const validMap = id => id === 'random' || own(MAPS, id);
const G = {
  owned: new Set(STARTER), xp: {},
  build: { weapon: 'w1', head: 'h1', torso: 't1', legs: 'l1' },
  mapId: 'acid', oppId: 'toxin', wins: {}, fast: false,
  slotTab: 'weapon', focus: null,
  settings: { sfx: true, music: true, haptics: true, muted: false },
};
function readSaveRaw() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY) || localStorage.getItem(OLD_KEY) || 'null'); } catch (e) { return null; }
}
function save(replace) {
  if (CINE.demo.on) return;               // ?demo=1 showcase runs on in-memory state only
  try {
    const out = { owned: [...G.owned], xp: { ...G.xp }, build: G.build, mapId: G.mapId, oppId: G.oppId, wins: { ...G.wins }, fast: G.fast, settings: { ...G.settings } };
    if (!replace) {                       // another tab (NFC link) may just have written: merge, never overwrite wholesale
      const p = readSaveRaw();
      if (p && typeof p === 'object') {
        const owned = new Set(out.owned);
        if (Array.isArray(p.owned)) p.owned.filter(isPart).forEach(id => owned.add(id));
        out.owned = [...owned];
        if (p.xp && typeof p.xp === 'object') for (const k of Object.keys(p.xp)) if (isPart(k) && Number.isFinite(p.xp[k]) && p.xp[k] > 0) out.xp[k] = Math.max(out.xp[k] || 0, Math.floor(p.xp[k]));
        if (p.wins && typeof p.wins === 'object' && !Array.isArray(p.wins)) for (const k of Object.keys(p.wins)) if (own(OPPONENTS, k) && Number.isFinite(p.wins[k]) && p.wins[k] > 0) out.wins[k] = Math.max(out.wins[k] || 0, Math.floor(p.wins[k]));
      }
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(out));
  } catch (e) { /* private mode etc: ignore */ }
}
function load() {
  try {
    const r = CINE.demo.on ? null : readSaveRaw();
    if (!r || typeof r !== 'object') return;
    const owned = new Set((Array.isArray(r.owned) ? r.owned : []).filter(isPart));
    STARTER.forEach(id => owned.add(id));
    G.owned = owned;
    const b = r.build && typeof r.build === 'object' ? r.build : {};
    for (const s of SLOTS) if (isPart(b[s]) && PART_BY_ID[b[s]].slot === s && owned.has(b[s])) G.build[s] = b[s];
    if (validMap(r.mapId)) G.mapId = r.mapId;
    if (own(OPPONENTS, r.oppId)) G.oppId = r.oppId;
    G.wins = {};                          // accept only plain objects with known rivals and positive integer win counts
    if (r.wins && typeof r.wins === 'object' && !Array.isArray(r.wins)) for (const k of Object.keys(r.wins)) {
      const v = r.wins[k];
      if (own(OPPONENTS, k) && Number.isFinite(v) && v > 0) G.wins[k] = Math.min(9999, Math.floor(v));
    }
    G.xp = {};                            // XP clamps to what the part needs for max level
    if (r.xp && typeof r.xp === 'object') for (const k of Object.keys(r.xp)) {
      const v = r.xp[k];
      if (isPart(k) && Number.isFinite(v) && v > 0 && owned.has(k)) G.xp[k] = Math.min(TUNE.level.xp[levelCap(PART_BY_ID[k]) - 1], Math.floor(v));
    }
    G.fast = r.fast === true;
    G.settings = { sfx: true, music: true, haptics: true, muted: false };   // validated booleans only; defaults keep sound on
    const st = r.settings;
    if (st && typeof st === 'object' && !Array.isArray(st)) for (const k of Object.keys(G.settings)) if (typeof st[k] === 'boolean') G.settings[k] = st[k];
  } catch (e) { /* ignore */ }
  syncAudio();
}
/* push the persisted settings into the audio engine + refresh the header mute button (safe before boot: no-ops without SFX) */
function syncAudio() {
  const S = window.SFX, s = G.settings;
  if (S) { S.setSfx(s.sfx); S.setMusic(s.music); S.setHaptics(s.haptics); S.setMuted(s.muted); }
  renderMuteBtn();
}
function renderMuteBtn() {
  const b = $('#btn-mute'); if (!b) return;
  const off = G.settings.muted || (!G.settings.sfx && !G.settings.music);
  b.innerHTML = icon(off ? 'sndOff' : 'snd');
  b.classList.toggle('off', off);
  b.setAttribute('aria-pressed', off ? 'true' : 'false');
  b.setAttribute('aria-label', off ? 'UNMUTE' : 'MUTE');
}
const T = ms => Math.max(30, Math.round(ms * (G.fast ? 0.45 : 1)));
const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/* ---------- levels and looks ---------- */
const lvOf = id => levelFromXp(PART_BY_ID[id], G.xp[id] || 0);
function lvMap(b) { const o = {}; for (const id of Object.values(b)) o[id] = lvOf(id); return o; }
// the 3D tier must match core.visualTier (rig tierFor: lv>=5->2, lv>=3->1, else 0); convert in one place
function lvMap3D(b, lv) {
  const o = {};
  for (const s of SLOTS) {
    const id = b[s]; if (!id || !PART_BY_ID[id]) continue;
    const t = visualTier(PART_BY_ID[id], (lv && lv[id]) || 1);
    o[id] = t === 2 ? 5 : t === 1 ? 3 : 1;
  }
  return o;
}
function tiersOf(b, lv) { const o = {}; for (const s of SLOTS) o[s] = visualTier(PART_BY_ID[b[s]], (lv && lv[b[s]]) || 1); return o; }
function mechHTML(b, lv) { return `<div class="bob">${mechaSVG(b, lv ? { tiers: tiersOf(b, lv) } : {})}</div>`; }
const calm = html => html.replace('class="bob"', 'class="bob" style="animation:none"');

/* ---------- shoot mode (director tools) + scripted online modes ---------- */
const SHOOT_KEY = 'mecha_shoot_v1';
const RANK_TIERS = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND'], RANK_DIVS = ['III', 'II', 'I'];
const rankDefault = () => ({ tier: 'SILVER', div: 1, pts: 80 });
const SHOOT_DEF = { on: false, cues: [], reveal: 'NEW CARD', delay: 2, chain: false, friends: [], names: { player: 'HARRY', mate: 'ALEX', o1: 'JAY', o2: 'MIA' } };
const SHOOT = { ...SHOOT_DEF, names: { ...SHOOT_DEF.names }, rank: rankDefault(), waiting: false, timer: 0, chainT: 0 };
const DUO = { mate: false };
const NET = { token: 0, timer: 0 };
const BOARD = { pending: null, t: 0 };
function closeNet() {
  NET.token++;
  FR.wait = false; if (FR.t) { clearTimeout(FR.t); FR.t = 0; }
  if (NET.timer) { clearInterval(NET.timer); NET.timer = 0; }
  const fr = $('#ov-friend'), du = $('#ov-duo');
  if (fr) fr.classList.remove('show');
  if (du) { du.classList.remove('show'); du.classList.remove('vs'); }
}
// fixed friend builds; the friend names come from the shoot panel
const FRIEND_BUILDS = [
  { key: 'mate', build: { weapon: 'w2', head: 'h2', torso: 't2', legs: 'l2' } },
  { key: 'o1', build: { weapon: 'w4', head: 'h1', torso: 't3', legs: 'l3' } },
  { key: 'o2', build: { weapon: 'w6', head: 'h3', torso: 't1', legs: 'l1' } },
];
const RANK_BUILD = { weapon: 'w8', head: 'h2', torso: 't2', legs: 'l2' };
const cleanName = v => String(v == null ? '' : v).replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
const nameOf = k => cleanName(SHOOT.names[k] || SHOOT_DEF.names[k]) || SHOOT_DEF.names[k];
const friendRoster = () => FRIEND_BUILDS.map((f, i) => ({ ...f, i, name: nameOf(f.key), lv: friendLv() }));
const friendList = () => friendRoster().filter(f => SHOOT.friends.includes(f.key));   // only friends added by a phone tap
const FR = { wait: false, t: 0, just: '' };
function friendLv() { const lv = lvMap(G.build); return Math.max(2, Math.max(...Object.values(lv))); }
function saveShoot() {
  try { localStorage.setItem(SHOOT_KEY, JSON.stringify({ on: SHOOT.on, cues: SHOOT.cues, reveal: SHOOT.reveal, delay: SHOOT.delay, chain: SHOOT.chain, friends: SHOOT.friends, names: SHOOT.names, rank: SHOOT.rank })); } catch (e) { /* private mode */ }
}
function loadShoot() {
  try {
    const r = JSON.parse(localStorage.getItem(SHOOT_KEY) || 'null');
    if (!r || typeof r !== 'object') return;
    SHOOT.on = r.on === true;
    if (Array.isArray(r.cues)) SHOOT.cues = r.cues.filter(isPart);
    if (r.reveal === 'TRADED IN' || r.reveal === 'NEW CARD') SHOOT.reveal = r.reveal;
    SHOOT.chain = r.chain === true;
    if (Array.isArray(r.friends)) SHOOT.friends = r.friends.filter(k => FRIEND_BUILDS.some(f => f.key === k));
    if ([0, 1, 1.5, 2, 3].includes(r.delay)) SHOOT.delay = r.delay;
    if (r.names && typeof r.names === 'object') for (const k of Object.keys(SHOOT_DEF.names)) if (typeof r.names[k] === 'string' && cleanName(r.names[k])) SHOOT.names[k] = cleanName(r.names[k]);
    const k = r.rank;
    if (k && RANK_TIERS.includes(k.tier) && [1, 2, 3].includes(k.div) && Number.isFinite(k.pts)) SHOOT.rank = { tier: k.tier, div: k.div, pts: Math.max(0, Math.min(100, Math.floor(k.pts))) };
  } catch (e) { /* ignore */ }
}
const rankIdx = r => RANK_TIERS.indexOf(r.tier) * 3 + (3 - r.div);
const rankAt = i => { i = Math.max(0, Math.min(14, i)); return { tier: RANK_TIERS[Math.floor(i / 3)], div: 3 - (i % 3), pts: 0 }; };
const rankLabel = r => r.tier + ' ' + RANK_DIVS[3 - r.div];
function rankBadgeHTML(r, big) {
  return `<div class="rank-badge t-${r.tier.toLowerCase()}${big ? ' big' : ''}"><span class="rb-tier">${r.tier}</span><b class="rb-div">${RANK_DIVS[3 - r.div]}</b></div>`;
}
const rankPillHTML = r => `<span class="rank-pill t-${r.tier.toLowerCase()}">${rankLabel(r)}</span>`;
function addRankPoints(n) {
  const from = { ...SHOOT.rank };
  let idx = rankIdx(from), pts = from.pts + n, promoted = false;
  while (pts >= 100 && idx < 14) { pts -= 100; idx++; promoted = true; }
  const to = { ...rankAt(idx), pts: Math.max(0, Math.min(100, Math.floor(pts))) };
  SHOOT.rank = to; saveShoot();
  return { from, to, promoted };
}
function resetRank() { SHOOT.rank = rankDefault(); saveShoot(); }
function resetCollection() {
  G.owned = new Set(STARTER); G.xp = {}; G.build = { weapon: 'w1', head: 'h1', torso: 't1', legs: 'l1' }; G.wins = {}; G.focus = null; save(true);
}
function syncShoot() {
  const t = $('#shoot-tap'); if (t) t.classList.toggle('on', !!SHOOT.on);
  if (SHOOT.on) { if (NFC.active || NFC.ctl) stopNfc(); }
  else { stopShootWait(); hideInvite(); }
}


/* ---------- 3D integration (no WebGL / ?gl=0: full SVG fallback, same behaviour) ---------- */
const has3D = () => !!(window.MECHA3D && MECHA3D.supported);
const G3 = { mounted: null, mechaKey: '', anchorRaf: 0 };
const glSpeed = () => (G.fast ? 5 : 1);
const g3stage = () => (G3.mounted && G3.mounted.screen === 's-battle' && has3D() ? G3.mounted.stage : null);
function glStageEl(id) {
  return id === 's-title' ? $('#gl-title-bg') : id === 's-hub' ? $('.hub-stage') : id === 's-hangar' ? $('#hg-mecha') : id === 's-battle' ? $('#arena') : null;
}
function mount3D(id) {
  unmount3D();
  if (!has3D()) return;
  const el = glStageEl(id); if (!el) return;
  const kind = id === 's-battle' ? 'arena' : id === 's-title' ? 'title' : 'studio';
  const st = MECHA3D.stage(kind);
  if (!st) { if (id === 's-battle' && BT.S) battleArt2D(); return; }   // no stage: battle falls back to 2D rather than playing blind
  if (id === 's-hangar') el.innerHTML = '';               // drop the old SVG so the canvas can mount
  if (!st.mount(el)) { if (id === 's-battle' && BT.S) battleArt2D(); return; }
  G3.mounted = { screen: id, stage: st, paused: false };
  if (id === 's-battle') {
    st.clear(); st.setArena(BT.mapId);
    for (const side of ['p', 'e']) {                    // context restore / remount: clear the 2D mechs first so they never stack with 3D
      const mw = $('#mw-' + side);
      mw.innerHTML = ''; mw.style.cssText = ''; mw.classList.add('gl3');
    }
    if (BT.build) st.setMecha('p', BT.build, lvMap3D(BT.build, BT.pl));
    if (BT.ebuild) st.setMecha('e', BT.ebuild, lvMap3D(BT.ebuild, BT.el));
    if (BT.S) for (const side of ['p', 'e']) if (BT.S[side].hp <= 0) st.anim(side, 'ko', { speed: glSpeed() });   // rebuilt rigs must lie back down
    glSafeArea(st);
    st.camera('battle', { duration: 0 });
    startAnchors();
  } else {
    soloMecha3D(kind, id);
    st.camera(id === 's-hangar' ? 'hangar' : 'hero', { duration: 0 });
    if (id === 's-hangar') bindSpinDrag(el, st);
  }
  syncStagePause();
}
function unmount3D() {
  stopAnchors();
  if (G3.mounted) { G3.mounted.stage.unmount(); G3.mounted = null; }
}
/* hangar: drag left/right to spin the mech; release restores the slow idle spin */
function bindSpinDrag(el, st) {
  if (el.dataset.b2spin) return;
  el.dataset.b2spin = '1';
  el.style.touchAction = 'pan-y';
  let drag = false, lx = 0;
  el.addEventListener('pointerdown', e => {
    const r = st.rigs.get('solo'); if (!r) return;
    drag = true; lx = e.clientX; r.spin = 0;
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  el.addEventListener('pointermove', e => {
    if (!drag) return;
    const r = st.rigs.get('solo'); if (!r) { drag = false; return; }
    const dx = e.clientX - lx; lx = e.clientX;
    r.object.rotation.y += dx * 0.014;
  });
  const up = () => {
    if (!drag) return;
    drag = false;
    const r = st.rigs.get('solo');
    if (r && G3.mounted && G3.mounted.screen === 's-hangar') r.spin = 0.3;
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}
/* pause rendering while a full-screen overlay (reveal / result / modal) covers the stage; resume on close */
function overlayHidesStage() {
  return $('#ov-reveal').classList.contains('show') || $('#ov-result').classList.contains('show') ||
    ($('#modal').classList.contains('show') && NAV.cur !== 's-battle');
}
function syncStagePause() {
  const m = G3.mounted; if (!m) return;
  const hide = overlayHidesStage();
  if (hide && !m.paused) { m.paused = true; m.stage.unmount(); }
  else if (!hide && m.paused) {
    m.paused = false;
    const el = glStageEl(m.screen);
    if (el && has3D()) m.stage.mount(el);
  }
}
const stageOvWatch = new MutationObserver(syncStagePause);
['#ov-reveal', '#ov-result', '#modal'].forEach(s => { const el = $(s); if (el) stageOvWatch.observe(el, { attributes: true, attributeFilter: ['class'] }); });
function soloMecha3D(kind, screen) {
  if (!has3D()) return;
  const lv3 = lvMap3D(G.build, lvMap(G.build));
  const key = JSON.stringify([kind, G.build, lv3]);
  if (G3.mechaKey !== key) {
    G3.mechaKey = key;
    const st = MECHA3D.stage(kind); if (st) st.setMecha('solo', G.build, lv3, { spin: false });
  }
  tuneSoloRig(kind, screen || NAV.cur);
}
/* the stage recomputes camera framing per frame; only the rig is adjusted here: title mech on the left third, hangar mech spins slowly */
function tuneSoloRig(kind, screen) {
  const st = MECHA3D.stage(kind); if (!st) return;
  const r = st.rigs.get('solo'); if (!r) return;
  if (kind === 'title') { r.object.position.x = -3.0; r.spin = false; }
  else if (screen === 's-hangar') { r.object.position.x = 0; r.spin = 0.3; }
  else { r.object.position.x = 0; r.spin = true; }
}
function glSafeArea(st) {                         // battle safe area from real DOM rects (between HUD and bottom bar)
  if (!st || !$('#arena')) return;
  const ar = $('#arena').getBoundingClientRect();
  if (!ar.width) return;
  const bot = sel => { const el = $(sel); const r = el && el.getBoundingClientRect(); return r && r.height > 0 ? r : null; };   // hidden / empty elements have a 0 rect: skip them
  const tops = ['#hud-p', '#hud-e'].map(s => bot(s)).filter(Boolean).map(r => r.bottom - ar.top);   // only the fighter plates stand over the mech columns; the centre module (.bt-top, coach) and the matchup tabs (outer plate ends) sit beside them
  const bots = ['#action-bar', '#battle-skill'].map(s => bot(s)).filter(Boolean).map(r => ar.bottom - r.top);
  st.setSafeArea({ top: Math.max(0, ...tops) + 6, bottom: Math.max(0, ...bots) + 6, left: 0, right: 0 });
}
function startAnchors() {
  stopAnchors();
  let tick = 0;
  const loop = () => {
    G3.anchorRaf = 0;
    if (!G3.mounted || G3.mounted.screen !== 's-battle') return;
    placeAnchors();
    if (++tick % 15 === 0) glSafeArea(G3.mounted.stage);   // low-frequency safe-area refresh (follows rotation / font-size changes)
    G3.anchorRaf = requestAnimationFrame(loop);
  };
  G3.anchorRaf = requestAnimationFrame(loop);
}
function stopAnchors() { if (G3.anchorRaf) cancelAnimationFrame(G3.anchorRaf); G3.anchorRaf = 0; }
function placeAnchors() {
  const st = G3.mounted && G3.mounted.stage; if (!st) return;
  const ar = $('#arena').getBoundingClientRect();
  for (const side of ['p', 'e', 'p2', 'e2']) {
    const mw = $('#mw-' + side), fr = $('#f-' + side); if (!mw || !fr) continue;
    const r = st.screenRect(side);
    if (!r.w) continue;
    const fb = fr.getBoundingClientRect();
    mw.style.left = (ar.left + r.x - fb.left) + 'px';
    mw.style.top = (ar.top + r.y - fb.top) + 'px';
    mw.style.width = r.w + 'px'; mw.style.height = r.h + 'px';
  }
}
function battleArt2D() {                                  // GL lost mid-battle: swap the live battle back to 2D mechs
  stopAnchors();
  for (const side of ['p', 'e']) {
    const mw = $('#mw-' + side);
    mw.classList.remove('gl3'); mw.style.cssText = '';
    const b = side === 'p' ? BT.build : BT.ebuild, lv = side === 'p' ? BT.pl : BT.el;
    mw.innerHTML = b ? `<div class="mecha">${mechHTML(b, lv)}</div>` : '';
    const mech = mw.querySelector('.mecha');
    if (mech && BT.S && BT.S[side].hp <= 0) mech.classList.add('dead');
  }
}
function glImg(id, tier, size, aspect) { return has3D() ? `<img class="gl-img" data-pimg="${id}" data-tier="${tier}" data-size="${size || 256}" data-aspect="${aspect || 1}" alt="">` : ''; }
function glMimg(build, lv, size, aspect) {
  if (!has3D()) return '';
  return `<img class="gl-img gl-mimg" data-build='${esc(JSON.stringify(build))}' data-lv='${esc(JSON.stringify(lvMap3D(build, lv || {})))}' data-size="${size || 256}" data-aspect="${aspect || 1}" alt="">`;
}
/* 3D image URL cache: synchronous hits on re-render; generated images do not fade in again */
const imgUrlCache = new Map();
function imgCacheGet(k) { const u = imgUrlCache.get(k); if (u) { imgUrlCache.delete(k); imgUrlCache.set(k, u); } return u; }
function imgCachePut(k, u) { if (!u) return; imgUrlCache.set(k, u); if (imgUrlCache.size > 240) imgUrlCache.delete(imgUrlCache.keys().next().value); }
function hydrateImgs(root) {
  if (!has3D()) return;
  $$('img.gl-img', root).forEach(img => {
    if (img.dataset.ok) return;
    img.dataset.ok = '1';
    const size = +img.dataset.size || 256;
    // The picture is generated for the window it will fill; the caller states that window's aspect (a pure function of the markup, so the cache key is stable across re-renders).
    const aspect = Math.max(.4, Math.min(3, +img.dataset.aspect || 1));
    const key = img.dataset.pimg ? `p:${img.dataset.pimg}:${+img.dataset.tier || 0}:${size}:${aspect}` : `m:${img.dataset.build}:${img.dataset.lv}:${size}:${aspect}`;
    const hit = imgCacheGet(key);
    if (hit) {                            // cache hit: show directly, skip the fade-in
      img.src = hit; img.classList.add('on');
      if (img.parentElement) img.parentElement.classList.add('gl3');
      return;
    }
    const done = url => {
      if (!url || !img.isConnected) return;
      imgCachePut(key, url);
      img.addEventListener('load', () => { img.classList.add('on'); if (img.parentElement) img.parentElement.classList.add('gl3'); }, { once: true });
      img.src = url;
    };
    if (img.dataset.pimg) MECHA3D.partImage(img.dataset.pimg, +img.dataset.tier || 0, { size, aspect }).then(done);
    else if (img.dataset.build) {
      let b = null, l = {};
      try { b = JSON.parse(img.dataset.build); l = JSON.parse(img.dataset.lv || '{}'); } catch (e) { return; }
      MECHA3D.mechaImage(b, l, { size, aspect }).then(done);
    }
  });
}

/* ---------- navigation ---------- */
const NAV = { cur: null, stack: [] };
const RENDER = {};
function showScreen(id) {
  if (id !== 's-battle' && DUOB.on) duoCleanup();
  if (id !== 's-scan') stopNfc();
  if (id !== 's-battle') setSpace('');
  closeNet();
  closeRank();
  hideInvite();
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  NAV.cur = id;
  if (id !== 's-battle' && REV.deferred.length) { const d = REV.deferred.splice(0); setTimeout(() => d.forEach(x => queueReveal(x.id, x.title)), T(350)); }
  mount3D(id);
}
function go(name) {
  if (NAV.cur === 's-battle') abortBattle();
  if (NAV.cur && NAV.cur !== 's-title') NAV.stack.push(NAV.cur);
  if (RENDER[name]) RENDER[name]();
  showScreen('s-' + name);
}
function goRoot(name) { if (NAV.cur === 's-battle') abortBattle(); NAV.stack = []; if (RENDER[name]) RENDER[name](); showScreen('s-' + name); }
function back() {
  if (NAV.cur === 's-battle') { if (BT.S && !BT.S.over) return askFlee(); abortBattle(); }
  const prev = NAV.stack.pop() || 's-hub';
  const name = prev.slice(2);
  if (RENDER[name]) RENDER[name]();
  showScreen(prev);
}
let toastTimer = null;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
}
function openSheet(html, cls) { $('#sheet').className = 'sheet pn' + (cls ? ' ' + cls : ''); $('#sheet').innerHTML = html; $('#modal').classList.add('show'); }
function closeSheet() { $('#modal').classList.remove('show'); }

function askFlee() {
  openSheet(`<h3>${icon('shield')}RETREAT?</h3><p>No result, loot or XP.</p><div class="rowbtn"><button class="btn small ghost" data-close>RESUME</button><button class="btn small warn" data-flee-yes>RETREAT</button></div>`);
}

/* ---------- shared rendering ---------- */
function cardHTML(id, o) {
  o = o || {};
  const p = PART_BY_ID[id], shown = !o.locked;
  const lv = lvOf(id), li = levelInfo(p, G.xp[id] || 0), tier = shown ? visualTier(p, lv) : 0;
  const cls = ['pcard', 'el-' + p.element, 'sl-' + p.slot, p.rarity === 'rare' ? 'rare' : '', o.locked ? 'locked' : 'owned', o.equipped ? 'equipped' : '', o.big ? 'big' : '', o.locked && has3D() ? 'b2-lock' : '', o.big && has3D() ? 'b2-holo' : ''].join(' ');
  const kind = p.slot === 'weapon' ? KIND_NAME[p.kind] : SLOT_INFO[p.slot].name;
  const meta = `<span class="tag dim">${kind}</span>${rarChip(p)}${o.big ? elChip(p.element) : ''}`;
  const lvTag = shown ? `<span class="pc-lvtag${li.max ? ' max' : ''}">${li.max ? 'MAX' : 'LV ' + lv}</span>` : '';
  const xp = shown && !o.big ? `<div class="pc-xp${li.max ? ' max' : ''}"><i style="width:${Math.round(li.pct * 100)}%"></i></div>` : '';
  const big = o.big ? `<div class="pc-blurb">${p.blurb}</div>${p.skill ? `<div class="pc-skill"><b>${p.skill.name}</b> (${p.skill.cost} EN) · ${p.skill.desc}</div>` : ''}` : '';
  return `<div class="${cls}" data-id="${id}">
    <div class="pc-head"><span class="pc-name">${esc(p.name)}</span></div>
    <div class="pc-art"><span class="pc-no">${p.no}</span><span class="pc-el">${icon(EL_ICON[p.element])}</span>${partArtSVG(id, tier)}${glImg(id, tier, o.big ? 512 : 256, o.big ? 4 / 3 : 3 / 2)}${lvTag}</div>
    <div class="pc-foot"><div class="pc-meta">${meta}</div><div class="pc-stats">${statChips(p, lv).map(c => `<i>${c}</i>`).join('')}</div>${big}</div>
    ${xp}
    ${o.locked ? `<div class="pc-lock">${icon('lock')}<span>LOCKED</span></div>` : ''}
  </div>`;
}
function statsPanelHTML(s) {
  const bar = (cls, lab, val, max, txt, tip) => `<div class="bar-row"${tip ? ` title="${tip}"` : ''}><span class="l">${lab}</span><div class="mini-bar ${cls}"><i style="width:${Math.max(4, Math.min(100, val / max * 100))}%"></i></div><span class="v">${txt}</span></div>`;
  return `<div class="hg-els">${elChip(s.weaponElement, 'WEAPON · ' + ELEMENTS[s.weaponElement].name)}${elChip(s.coreElement, 'CORE · ' + ELEMENTS[s.coreElement].name)}</div>
    ${bar('hp', 'HP', s.maxHp, 1000, s.maxHp)}
    ${bar('atk', 'ATK', s.atk, 260, s.atk)}
    ${bar('def', 'DEF', s.def, 70, s.def + ' (−' + Math.round((1 - s.mitigation) * 100) + '%)')}
    ${bar('spd', 'SPD', s.spd - 95, 30, s.spd, 'Higher SPD acts first · ties: you first')}
    ${bar('en', 'EN', s.enRegen, 50, '+' + s.enRegen + ' / round')}`;
}
function setInfoHTML(b) {
  const arm = ['torso', 'head', 'legs'].map(s => PART_BY_ID[b[s]].element);
  const cnt = {}; arm.forEach(e => { cnt[e] = (cnt[e] || 0) + 1; });
  const [el, n] = Object.entries(cnt).sort((a, c) => c[1] - a[1])[0];
  const set = SETS[el];
  if (n === 3) return `<div class="s1"><span class="ok">${icon('check')}</span>${elChip(el, set.name + ' 3/3')}</div><div class="ok">${set.desc}</div>`;
  const missing = ['head', 'torso', 'legs'].filter(s => PART_BY_ID[b[s]].element !== el).map(s => SLOT_INFO[s].name).join(' / ');
  return `<div class="s1"><span class="no">SET</span>${elChip(el, set.name + ' ' + n + '/3')}</div><div class="no">NEED ${missing} → ${set.desc}</div>`;
}
function mu(kind, label) { return `<span class="mu ${kind}">${label}</span>`; }
function matchupLabel(m, who) {   // m: 'strong'|'weak'|null; who: 'me' = our attack / 'foe' = their attack
  if (who === 'me') return m === 'strong' ? mu('strong', 'COUNTER ×' + TUNE.counter) : m === 'weak' ? mu('weak', 'RESISTED ×' + TUNE.resist) : mu('even', 'EVEN');
  return m === 'strong' ? mu('weak', 'INCOMING ×' + TUNE.counter) : m === 'weak' ? mu('strong', 'RESISTED ×' + TUNE.resist) : mu('even', 'EVEN');
}

/* ====================== hub ====================== */
const TILES = [['scan', 'nfc', 'SCAN'], ['hangar', 'wrench', 'HANGAR'], ['rules', 'book', 'HOW TO PLAY'], ['lobby', 'globe', 'VERSUS']];
RENDER.hub = function () {
  const lv = lvMap(G.build), s = computeStats(G.build, lv);
  if (has3D()) { $('#hub-mecha').innerHTML = ''; soloMecha3D('studio', 's-hub'); }
  else $('#hub-mecha').innerHTML = mechHTML(G.build, lv);
  $('#hub-count').innerHTML = `${icon('card')}${G.owned.size}/${PARTS.length}`;
  $('#hub-badges').innerHTML = elChip(s.weaponElement, 'WEAPON · ' + ELEMENTS[s.weaponElement].name) + elChip(s.coreElement, 'CORE · ' + ELEMENTS[s.coreElement].name) +
    (s.set ? `<span class="tag el-${s.set}">${icon('check')}${SETS[s.set].name}</span>` : '');
  $('#hub-power').innerHTML = `<b>${powerOf(G.build, lv)}</b><span>POWER</span>`;
  $('#hub-lv').innerHTML = SLOTS.map(sl => {
    const id = G.build[sl], p = PART_BY_ID[id], li = levelInfo(p, G.xp[id] || 0);
    return `<span class="lvb el-${p.element}${li.max ? ' max' : ''}">${icon(SLOT_ICON[sl])}${li.max ? 'MAX' : 'LV ' + li.lv}</span>`;
  }).join('');
  const w = s.weapon;
  $('#hub-brief').innerHTML = `<div class="l1">${esc(w.name)}</div><div class="l2"><span>${KIND_NAME[w.kind]} · ${w.skill.name} · ${w.skill.cost} EN</span></div><div class="l2">${s.set ? `<span class="ok">${SETS[s.set].name} 3/3</span><span>${SETS[s.set].desc}</span>` : '<span>3 matching armor parts: set bonus</span>'}</div>`;
  $('#hub-stats').innerHTML = [['HP', s.maxHp], ['ATK', s.atk], ['DEF', s.def], ['SPD', s.spd], ['EN', '+' + s.enRegen]].map(([l, v]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
  $('#hub-sortie').innerHTML = icon('sword') + 'SORTIE';
  $('#btn-settings').innerHTML = icon('gear');
  const locked = PARTS.length - G.owned.size;
  $$('.tile').forEach((t, i) => {
    const [, ic, lab] = TILES[i];
    t.innerHTML = icon(ic) + lab + (i === 0 && locked > 0 ? `<span class="dot">${locked}</span>` : '');
  });
};

/* ====================== NFC (web) ====================== */
const NFC = { ctl: null, active: false };
function setNfcState(txt, on) { const el = $('#nfc-state'); if (el) { el.textContent = txt || ''; el.classList.toggle('on', !!on); } }
function stopNfc() {
  if (NFC.ctl) { try { NFC.ctl.abort(); } catch (e) { /* ignore */ } }
  NFC.ctl = null;
  if (NFC.active) { NFC.active = false; setNfcState(''); const b = $('#btn-nfc'); if (b) b.innerHTML = icon('nfc') + 'SCAN'; }
  if (SHOOT.waiting) stopShootWait();
}
/* fake NFC wait: same emblem + state line as a real read, fired by a cue/timeout/trigger */
function stopShootWait() {
  SHOOT.waiting = false;
  if (SHOOT.timer) { clearTimeout(SHOOT.timer); SHOOT.timer = 0; }
  setNfcState('');
  const b = $('#btn-nfc'); if (b) b.innerHTML = icon('nfc') + 'SCAN';
}
function shootStartWait() {
  if (NFC.active) stopNfc();
  SHOOT.waiting = true;
  setNfcState('SCANNING · HOLD CARD TO THE BACK OF THE PHONE', true);
  const b = $('#btn-nfc'); if (b) b.innerHTML = icon('nfc') + 'STOP';
  if (SHOOT.delay > 0) SHOOT.timer = setTimeout(fireShoot, SHOOT.delay * 1000);
}
function nextShootCard() {
  if (SHOOT.cues.length) { const id = SHOOT.cues.shift(); saveShoot(); return id; }
  const p = PARTS.find(x => !G.owned.has(x.id));
  return p ? p.id : PARTS[Math.floor(Math.random() * PARTS.length)].id;
}
function shootGrant(id) {
  if (!isPart(id)) return;
  if (!G.owned.has(id)) { G.owned.add(id); save(); }
  emitSfx('scan_ok');
  queueReveal(id, SHOOT.reveal);
  if (SHOOT.chain && NAV.cur === 's-scan') {   // chain: the card holds ~1.5 s after its flip, closes, and the next scan arms by itself
    clearTimeout(SHOOT.chainT);
    SHOOT.chainT = setTimeout(() => {
      SHOOT.chainT = 0;
      if (!SHOOT.on || NAV.cur !== 's-scan' || !REV.cur || REV.cur.id !== id) return;
      nextReveal();
      if (SHOOT.cues.length && !SHOOT.waiting) shootStartWait();
    }, T(450) + 2200);
  }
}
function fireShoot() {
  if (!SHOOT.waiting) return;
  const id = nextShootCard();
  stopShootWait();
  if (NAV.cur === 's-scan') RENDER.scan();
  shootGrant(id);
}
function handleNfcMessage(msg) {
  const records = (msg && msg.records) || [];
  for (const r of records) {
    let text = '';
    try { text = new TextDecoder(r.encoding || 'utf-8').decode(r.data); } catch (e) { continue; }
    const ids = parseCardPayload(text);
    if (ids.length) {
      let fresh = 0;
      ids.forEach(id => { if (scanCard(id, 'nfc')) fresh++; });
      if (NAV.cur === 's-scan') RENDER.scan();
      return fresh;
    }
  }
  toast('UNKNOWN CARD');
  return 0;
}
async function startNfc() {
  if (SHOOT.on) { if (SHOOT.waiting) { stopShootWait(); return; } shootStartWait(); return; }
  if (NFC.active) { stopNfc(); return; }
  if (!('NDEFReader' in window)) { setNfcState('NO WEB NFC ON THIS DEVICE · USE RANDOM CARD OR THE DECK'); return; }
  const ctl = new AbortController();
  NFC.ctl = ctl;
  try {
    const reader = new NDEFReader();
    await reader.scan({ signal: ctl.signal });
    if (NFC.ctl !== ctl) return;            // left the screen or restarted while waiting for permission
    NFC.active = true;
    reader.onreading = ev => { if (NFC.ctl === ctl) handleNfcMessage(ev.message); };
    reader.onreadingerror = () => { if (NFC.ctl === ctl) toast('CARD TOO FAR · RETRY'); };
    setNfcState('SCANNING · HOLD CARD NEAR PHONE', true);
    $('#btn-nfc').innerHTML = icon('nfc') + 'STOP';
  } catch (e) {
    if (NFC.ctl !== ctl) return;
    NFC.active = false; NFC.ctl = null;
    setNfcState(e && e.name === 'NotAllowedError' ? 'NFC BLOCKED · ALLOW NFC IN BROWSER SETTINGS' : 'NFC FAILED · RETRY');
  }
}

/* ====================== scan / reveal ====================== */
RENDER.scan = function () {
  $('#nfc-core').innerHTML = nfcEmblem(false);
  $('#scan-count').innerHTML = `${icon('card')}${G.owned.size}/${PARTS.length}`;
  const locked = PARTS.filter(p => !G.owned.has(p.id));
  $('#btn-nfc').innerHTML = icon('nfc') + (SHOOT.on ? (SHOOT.waiting ? 'STOP' : 'SCAN') : (NFC.active ? 'STOP' : 'SCAN'));
  $('#btn-scan-random').innerHTML = icon('dice') + (locked.length ? 'RANDOM CARD' : 'COLLECTION COMPLETE');
  $('#btn-scan-random').disabled = !locked.length;
  $('#desk-title').innerHTML = `${icon('card')}CARD DECK<small>Tap a card to scan</small>`;
  $('#desk').innerHTML = PARTS.map(p => {
    const got = G.owned.has(p.id);
    return `<button class="cardback el-${p.element}${got ? ' got' : ''}" data-scan="${p.id}" title="${esc(p.name)}"><span class="cb-art">${partArtSVG(p.id, 0)}${glImg(p.id, 0, 128, 1.2)}</span><span class="cb-el">${icon(EL_ICON[p.element])}</span>${got ? `<span class="cb-got">${icon('check')}</span>` : ''}<span class="cb-no">${p.no}</span></button>`;
  }).join('');
  hydrateImgs($('#desk'));
};
function scanCard(id, source) {
  if (!isPart(id)) return false;
  const p = PART_BY_ID[id];
  if (G.owned.has(id)) { toast('OWNED · ' + p.name); return false; }
  G.owned.add(id); save();
  emitSfx('scan_ok');
  queueReveal(id, source === 'reward' ? 'LOOT' : 'NEW CARD');
  return true;
}
const REV = { queue: [], busy: false, cur: null, flipT: null, deferred: [] };
function rvNoteHTML(p) {
  let warn = '';
  const curSet = computeStats(G.build, lvMap(G.build)).set;        // equipping this drop may break the active 3/3 set
  if (p.slot !== 'weapon' && curSet && p.element !== curSet && G.build[p.slot] !== p.id)
    warn = `<br><span class="rv-warn">BREAKS ${SETS[curSet].name} 3/3 · LOSES ${SETS[curSet].desc}</span>`;
  return `${p.no} · ${SLOT_INFO[p.slot].name} · ${RARITY_NAME[p.rarity]}<br>MAX LV ${levelCap(p)}${warn}${REV.queue.length ? `<br>QUEUED · ${REV.queue.length}` : ''}`;
}
function queueReveal(id, title) {
  REV.queue.push({ id, title });
  if (REV.busy) {                       // reveal already open: refresh the QUEUED hint on the current card
    const n = $('#rv-note');
    if (REV.cur && n && $('#ov-reveal').classList.contains('show')) n.innerHTML = rvNoteHTML(PART_BY_ID[REV.cur.id]);
    return;
  }
  nextReveal();
}
function nextReveal() {
  const it = REV.queue.shift();
  const ov = $('#ov-reveal');
  if (!it) { REV.busy = false; REV.cur = null; ov.classList.remove('show'); afterReveal(); return; }
  REV.busy = true; REV.cur = it;
  const p = PART_BY_ID[it.id];
  ov.classList.toggle('rare', p.rarity === 'rare');
  $('#rv-title').textContent = it.title;
  $('#rv-back').innerHTML = nfcEmblem(true);
  $('#rv-front').innerHTML = cardHTML(it.id, { big: true });
  hydrateImgs($('#rv-front'));
  $('#rv-note').innerHTML = rvNoteHTML(p);
  const flip = $('#rv-flip'); flip.classList.remove('on');
  ov.classList.add('show');
  emitSfx('reveal', { rarity: p.rarity });
  $('#rv-equip').style.display = G.build[p.slot] === it.id ? 'none' : '';
  clearTimeout(REV.flipT);
  REV.flipT = setTimeout(() => flip.classList.add('on'), T(450));
}
function afterReveal() {
  const r = RENDER[NAV.cur ? NAV.cur.slice(2) : ''];
  if (r && NAV.cur !== 's-battle') r();
}

/* ====================== hangar ====================== */
function equip(id) {
  const p = PART_BY_ID[id];
  if (!G.owned.has(id)) return false;
  G.build[p.slot] = id; save(); return true;
}
function renderHangarTop() {
  const lv = lvMap(G.build), s = computeStats(G.build, lv);
  if (has3D()) soloMecha3D('studio', 's-hangar'); else $('#hg-mecha').innerHTML = mechHTML(G.build, lv);
  $('#hg-stats').innerHTML = statsPanelHTML(s);
  $('#hg-set').innerHTML = setInfoHTML(G.build);
  $('#hg-count').innerHTML = `${icon('card')}${G.owned.size}/${PARTS.length}`;
}
function renderTabs() {
  $('#slot-tabs').innerHTML = SLOTS.map(s => {
    const all = PARTS.filter(p => p.slot === s), got = all.filter(p => G.owned.has(p.id)).length;
    return `<button class="slot-tab ${G.slotTab === s ? 'on' : ''}" data-tab="${s}"><span class="st">${icon(SLOT_ICON[s])}${SLOT_INFO[s].name}</span><small>${got}/${all.length}</small></button>`;
  }).join('');
}
function renderGrid() {
  $('#hg-grid').innerHTML = PARTS.filter(p => p.slot === G.slotTab).map(p =>
    cardHTML(p.id, { locked: !G.owned.has(p.id), equipped: G.build[p.slot] === p.id })).join('');
  hydrateImgs($('#hg-grid'));
}
function renderInfo() {
  const el = $('#hg-info');
  const id = G.focus && PART_BY_ID[G.focus].slot === G.slotTab ? G.focus : G.build[G.slotTab];
  const p = PART_BY_ID[id], has = G.owned.has(id), li = levelInfo(p, G.xp[id] || 0), lv = li.lv;
  const kind = p.slot === 'weapon' ? KIND_NAME[p.kind] : SLOT_INFO[p.slot].name;
  const lvBox = has
    ? `<div class="di-lv${li.max ? ' max' : ''}"><div class="r1"><span>${li.max ? 'MAX' : 'LV ' + lv}</span><small>${li.max ? 'MAX · CAP ' + li.cap : li.cur + ' / ' + li.need + ' XP · CAP ' + li.cap}</small></div><div class="xpbar"><i style="width:${Math.round(li.pct * 100)}%"></i></div></div>`
    : `<div class="di-note">${p.rarity === 'rare' ? 'SOURCE · CARD PACKS' : 'SOURCE · CARDS / BATTLE LOOT'}</div>`;
  el.className = 'scroll el-' + p.element;
  el.innerHTML = `<div class="di-name"><small>${p.no}</small>${esc(p.name)}</div>
    <div class="di-tags">${elChip(p.element)}${rarChip(p)}<span class="tag dim">${kind}</span></div>
    ${lvBox}
    <div class="di-stats">${statChips(p, lv).map(c => `<span>${c}</span>`).join('')}</div>
    <div>${p.blurb}</div>
    ${p.skill ? `<div class="di-skill"><b>${p.skill.name}</b> (${p.skill.cost} EN)<br>${p.skill.desc}</div>` : `<div>${SLOT_INFO[p.slot].role}</div>`}
    ${has && G.build[p.slot] !== id ? '<div class="di-hint">TAP A CARD TO EQUIP</div>' : ''}`;
}
RENDER.hangar = function () {
  if (G.focus && PART_BY_ID[G.focus].slot !== G.slotTab) G.focus = null;
  renderHangarTop(); renderTabs(); renderGrid(); renderInfo();
  $('#hg-scan').innerHTML = icon('nfc') + 'SCAN';
  $('#hg-go').innerHTML = icon('sword') + 'SORTIE';
};
function onHangarCard(id) {
  G.focus = id;
  if (G.owned.has(id)) {
    equip(id);
    emitSfx('equip', { element: PART_BY_ID[id].element });
    renderHangarTop(); renderGrid(); renderInfo();
    const m = $('#hg-mecha'); m.classList.remove('snap-flash'); void m.offsetWidth; m.classList.add('snap-flash');
  } else {
    renderInfo(); toast('LOCKED · SCAN THIS CARD');
  }
}

/* ====================== sortie prep ====================== */
function oppLevels(o) { return o.build ? levelsFor(o.build, o.lv) : null; }
function oppStats(oppId) { const o = OPPONENTS[oppId]; return o.build ? computeStats(o.build, oppLevels(o)) : null; }
function hzBonusShort(hz) { const b = hz.bonus; return b.type === 'heal' ? `HEAL ${Math.round(b.pct * 100)}% HP` : b.type === 'energy' ? `+${b.value} EN` : `DMG +${Math.round(b.pct * 100)}% · ${b.turns} ROUNDS`; }
/* sortie matchup chips: one label style, green = good for you, red = bad. YOU = your weapon vs their core, FOE = theirs vs yours */
function sortieMu(m, who) {
  const mult = m === 'strong' ? TUNE.counter : m === 'weak' ? TUNE.resist : 1;
  const good = who === 'me' ? m === 'strong' : m === 'weak';
  const bad = who === 'me' ? m === 'weak' : m === 'strong';
  return mu(good ? 'strong' : bad ? 'weak' : 'even', (who === 'me' ? 'YOU ×' : 'FOE ×') + mult);
}
RENDER.sortie = function () {
  const lv = lvMap(G.build), s = computeStats(G.build, lv);
  $('#so-mecha').innerHTML = calm(mechHTML(G.build, lv)) + glMimg(G.build, lv, 384);
  $('#so-info').innerHTML = `<b>YOUR MECH</b><div class="els">${elChip(s.weaponElement, 'WEAPON · ' + ELEMENTS[s.weaponElement].name)}${elChip(s.coreElement, 'CORE · ' + ELEMENTS[s.coreElement].name)}</div>HP ${s.maxHp} · ATK ${s.atk}<br>DEF ${s.def} · SPD ${s.spd}`;
  $('#so-edit').innerHTML = icon('wrench') + 'HANGAR';
  $('#so-maps').innerHTML = MAP_CHOICES.map(id => {
    if (id === 'random') return `<button class="mapcard ${G.mapId === id ? 'on' : ''}" data-map="${id}"><span class="mi">${icon('dice')}</span><span>RANDOM<small>ROLL ON FIGHT</small></span></button>`;
    const m = MAPS[id];
    return `<button class="mapcard el-${m.amp.element} ${G.mapId === id ? 'on' : ''}" data-map="${id}"><span class="mi">${icon(m.ico)}</span><span>${m.name}<small>${ELEMENTS[m.amp.element].name} DMG +${Math.round((m.amp.mult - 1) * 100)}%</small></span></button>`;
  }).join('');
  renderMapDesc();
  $('#so-opps').innerHTML = OPPONENT_IDS.map(id => {
    const o = OPPONENTS[id], os = oppStats(id);
    const build = o.build || { weapon: 'w1', head: 'h1', torso: 't1', legs: 'l1' };
    const right = os ? sortieMu(matchup(s, os), 'me') + sortieMu(matchup(os, s), 'foe') : mu('dim', 'RANDOM BUILD');
    const spdTag = os ? `<span class="spd ${s.spd >= os.spd ? 'up' : 'dn'}">${s.spd >= os.spd ? 'ACTS FIRST' : 'ACTS SECOND'}</span>` : '';
    const home = os && G.mapId !== 'random' && MAPS[G.mapId].hazard.immune === os.coreElement;
    return `<button class="opp ${G.oppId === id ? 'on' : ''}${home ? ' home' : ''}" data-opp="${id}">
      <div class="mecha">${os ? calm(mechHTML(build)) + glMimg(build, oppLevels(o), 128) : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:2.4rem;font-weight:900;color:var(--dim2)">?</div>`}</div>
      <div class="mid"><div class="nm">${o.name}<span class="lv">LV ${o.lv}</span>${spdTag}</div><div class="murow">${right}</div></div>
      ${home ? `<span class="homebd" title="HOME FIELD · ${hzBonusShort(MAPS[G.mapId].hazard)}">${icon('home')}HOME</span>` : ''}</button>`;
  }).join('');
  const so = OPPONENTS[G.oppId], spool = dropPool(G.oppId, G.owned), soStats = oppStats(G.oppId);
  const sdrop = !G.wins[G.oppId] && spool.length ? ` <span class="drop">FIRST WIN · ${PART_BY_ID[spool[0]].name}</span>` : '';
  const shome = soStats && G.mapId !== 'random' && MAPS[G.mapId].hazard.immune === soStats.coreElement ? ` <span class="hm">HOME FIELD · ${hzBonusShort(MAPS[G.mapId].hazard)}</span>` : '';
  $('#opp-desc').innerHTML = `<span><b>${so.name}</b> · ${so.blurb}${sdrop}${shome}</span>`;
  $('#so-go').innerHTML = icon('sword') + 'FIGHT';
  hydrateImgs($('#s-sortie'));
};
function renderMapDesc() {
  const text = $('#map-text');
  if (G.mapId === 'random') {
    text.innerHTML = `<b>RANDOM</b><br>${MAP_IDS.map(id => MAPS[id].name).join(' / ')}<br>HAZARD UNKNOWN UNTIL FIGHT`;
    $('#so-map-hint').textContent = 'UNKNOWN MAP';
    return;
  }
  const m = MAPS[G.mapId], s = computeStats(G.build, lvMap(G.build)), hz = m.hazard;
  const amp = `${ELEMENTS[m.amp.element].name} DMG +${Math.round((m.amp.mult - 1) * 100)}%${m.amp.element === s.weaponElement ? ' · YOUR WEAPON' : ''}`;
  text.innerHTML = `<b>${m.name}</b> · ${m.desc}<br><b>${amp}</b><br>${hz.name} every ${hz.every} rounds · ${Math.round(hz.dmgPct * 100)}% max HP · ignores DEF · +${Math.round((hz.escalate || 0) * 100)}% / strike<br><b>${ELEMENTS[hz.immune].name} CORE</b> IMMUNE · ${hzBonusShort(hz)}`;
  $('#so-map-hint').textContent = 'BOOST · ' + ELEMENTS[m.amp.element].name;
}

/* ----- first-sortie coach chips (one-time, dismissible) ----- */
const COACH_KEY = 'mecha_coach_v1';
function coachSeen() { if (CINE.demo.on) return true; try { return localStorage.getItem(COACH_KEY) === '1'; } catch (e) { return true; } }
function dismissCoach() { const c = $('#coach'); if (c) { c.classList.remove('show'); } try { localStorage.setItem(COACH_KEY, '1'); } catch (e) { /* ignore */ } }
function showCoach() {
  const c = $('#coach'); if (!c) return;
  const S = BT.S;
  if (coachSeen() || !S) { c.classList.remove('show'); c.innerHTML = ''; return; }
  const sk = S.p.stats.weapon.skill;
  const counter = ELEMENTS[S.p.stats.weaponElement].beats === S.e.stats.coreElement;
  c.innerHTML = `<button class="coach-chip" data-coach>${icon('sword')}<span>TAP ATTACK · 0 EN</span></button>` +
    `<button class="coach-chip" data-coach>${icon(EL_ICON[S.p.stats.weaponElement])}<span>${counter ? 'WEAPON COUNTERS CORE' : 'MATCH WEAPON TO CORE'} ×${TUNE.counter}</span></button>` +
    `<button class="coach-chip" data-coach>${icon('spark')}<span>+${TUNE.base.en} EN / ROUND · ${sk.name} ${sk.cost} EN</span></button>`;
  c.classList.add('show');
  const sb = $('#s-battle'); if (sb) sb.addEventListener('pointerdown', dismissCoach, { once: true });   // first tap anywhere clears the hints
}

/* ====================== battle ====================== */
const BT = { S: null, token: 0, busy: false, startedAt: 0, mapId: 'acid', enemyLv: 1, build: null, oppId: 'toxin', skip: false, naps: new Set(), hitNow: null, impact: null, _imp: null, lastElement: 'thermal', lastKind: 'melee', lastActor: 'p' };
function abortBattle() { CINE.barsReset(); if (DUOB.on) duoCleanup(); BT.token++; BT.busy = false; $('#ov-result').classList.remove('show'); $$('.vs-splash').forEach(x => x.remove()); BT.hitNow = null; BT._imp = null; BT.impact = null; for (const o of [...BT.naps]) { BT.naps.delete(o); o.r(); } }
// battle-local sleep: resolves early when the player taps the arena to skip the remaining round animation (the engine result is already fixed)
function bsleep(ms) { if (BT.skip) return Promise.resolve(); return new Promise(r => { const o = { r }; BT.naps.add(o); setTimeout(() => { if (BT.naps.delete(o)) r(); }, ms); }); }
function skipBattleFx() { if (!BT.busy || !BT.S || BT.S.over) return; BT.skip = true; if (BT.hitNow) { const f = BT.hitNow; BT.hitNow = null; f(); } if (BT._imp) { const r = BT._imp; BT._imp = null; r(); } for (const o of [...BT.naps]) { BT.naps.delete(o); o.r(); } }
function syncFastChip() { const b = $('#btn-fast'); if (!b) return; b.innerHTML = icon('fast') + (G.fast ? '2×' : '1×'); b.classList.toggle('on', !!G.fast); }

function hudBoxHTML(side) {
  const f = BT.S[side], st = f.stats;
  const lvTxt = side === 'e' ? `<i>LV ${BT.enemyLv}</i>` : '';
  const pill = (el, ico, what) => `<span class="tag el-${el}" title="${what} · ${ELEMENTS[el].name}">${icon(ico)}${icon(EL_ICON[el])}</span>`;
  const els = pill(st.weaponElement, 'sword', 'WEAPON') + pill(st.coreElement, 'armor', 'CORE') + (st.set ? `<span class="tag el-${st.set}" title="SET · ${SETS[st.set].name}">${icon('star')}</span>` : '');
  return `<div class="pl-in"><div class="who"><span class="nm" style="color:${side === 'p' ? 'var(--acc)' : '#c5a6ff'}">${esc(f.name)}${lvTxt}</span></div>
    <div class="bar hp ${side === 'e' ? 'foe' : ''}"><b id="hpd-${side}"></b><i id="hp-${side}"></i><span id="hpt-${side}"></span></div>
    <div class="enrow"><span class="ent" id="ent-${side}"></span><div class="bar en"><i id="en-${side}"></i></div><span class="els">${els}</span></div>
    <div class="chips" id="chips-${side}"></div></div>`;
}
function chipHTML(kind, txt, ico) { return `<span class="sc ${kind}">${ico ? icon(ico) : ''}${txt}</span>`; }
function applySnap(sn) {
  for (const side of ['p', 'e']) {
    const f = sn[side], pct = Math.max(0, f.hp / f.maxHp * 100);
    const hp = $('#hp-' + side), prev = hp.dataset.v === undefined ? null : +hp.dataset.v;
    hp.style.width = pct + '%'; hp.dataset.v = pct;
    $('#hpd-' + side).style.width = pct + '%';           // the bright "damage chunk" trails behind and drains after a short hold (CSS transition delay)
    if (prev !== null && pct < prev - 0.05) animClass($('#hud-' + side), 'hit', 400);
    $('#hpt-' + side).textContent = `${f.hp} / ${f.maxHp}`;
    $('#en-' + side).style.width = f.en + '%';
    $('#ent-' + side).textContent = `EN ${f.en}`;
    const c = [];
    if (f.st.stun) c.push(chipHTML('stun', 'STUN', 'spark'));
    if (f.st.poison) c.push(chipHTML('poison', 'POISON ×' + f.st.poison.stacks, 'drop'));
    if (f.st.weaken) c.push(chipHTML('weaken', 'WEAKEN -' + Math.round(f.st.weaken.pct * 100) + '%', 'down'));
    if (f.st.empower) c.push(chipHTML('empower', 'EMPOWER +' + Math.round(f.st.empower.pct * 100) + '%', 'up'));
    if (f.st.guard) c.push(chipHTML('guard', 'GUARD', 'shield'));
    if (f.st.stunImmune > 0 && !f.st.stun) c.push(chipHTML('immune', 'IMMUNE', 'shield'));
    $('#chips-' + side).innerHTML = c.join('');
    if (side === 'p') { const ult = $('#action-bar .act.ult'); if (ult) ult.style.setProperty('--p', Math.min(100, f.en)); }   // OVERDRIVE charge ring
  }
}
function actionBarHTML(f) {
  const sk = f.stats.weapon.skill, w = f.stats.weapon, wel = f.stats.weaponElement;
  const tier = visualTier(w, (BT.pl && BT.pl[w.id]) || 1);
  const pips = c => `<span class="pp"><i style="width:${Math.min(100, c)}%"></i></span>`;
  const card = (cls, data, ico, name, cost) => `<button class="act ${cls}" data-act="${data}"><span class="act-in"><span class="ai">${ico}</span><span class="at"><span class="an">${name}</span><span class="ac">${cost}</span></span></span></button>`;
  return card('attack el-' + wel, 'attack', icon('sword'), 'ATTACK', '<span class="co">0 EN</span>') +
    card('skill el-' + wel, 'skill', icon('spark', 'part-svg') + glImg(w.id, tier, 128) + `<span class="ai-el">${icon(EL_ICON[wel])}</span>`, esc(sk.name.toUpperCase()), `${pips(sk.cost)}<span class="co">${sk.cost} EN</span>`) +
    card('defend', 'defend', icon('shield'), 'GUARD', `<span class="co">DMG ×0.5 · +${TUNE.guardEn} EN</span>`) +
    card('ult', 'ult', icon('burst'), 'OVERDRIVE', `${pips(TUNE.enMax)}<span class="co">${TUNE.enMax} EN</span>`);
}
function logLine(txt, cls) {
  const el = $('#battle-log'); const d = document.createElement('div');
  if (cls) d.className = cls; d.innerHTML = txt; el.appendChild(d); el.scrollTop = el.scrollHeight;
  setTimeout(() => d.classList.add('old'), 4200);      // comic caption: shows the last two lines, each fades out after a few seconds (the full log stays in the DOM)
}
function startBattle(opt) {
  opt = opt || {};
  const mode = opt.mode || 'pve';
  const opp = opt.opp || OPPONENTS[G.oppId];
  const eb = opt.build || opp.build || randomBuild(Math.random);
  const mapId = opt.mapId || (G.mapId === 'random' ? MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] : G.mapId);
  const pl = lvMap(G.build), el = levelsFor(eb, opt.lv || opp.lv);
  const ename = opt.name || opp.name, elv = opt.lv || opp.lv, ai = opt.ai || opp.ai;
  const pname = mode === 'pve' ? undefined : nameOf('player');
  const S = newBattle({ playerBuild: G.build, enemyBuild: eb, mapId, enemyName: ename, ai, rng: Math.random, playerLevels: pl, enemyLevels: el, playerName: pname });
  setSpace(mapId);
  BT.S = S; BT.token++; BT.busy = true; BT.startedAt = Date.now(); BT.mapId = mapId; BT.enemyLv = elv; BT.build = { ...G.build }; BT.oppId = G.oppId;
  BT.mode = mode;
  BT.replay = mode === 'pve' ? null : { mode, name: ename, build: { ...eb }, lv: elv, ai, mapId: opt.mapId };
  BT.ebuild = eb; BT.pl = pl; BT.el = el;
  BT.used = { attack: 0, skill: 0, defend: 0, ult: 0 };   // the defeat note reads what the player actually did
  $('#btn-flee').disabled = false;
  const myToken = BT.token;
  $('#hud-p').innerHTML = hudBoxHTML('p'); $('#hud-e').innerHTML = hudBoxHTML('e');
  $('#hud-p').className = 'hpbox el-' + S.p.stats.coreElement; $('#hud-e').className = 'hpbox r el-' + S.e.stats.coreElement;   // neon edge in the fighter's element colour
  $('#btn-flee').innerHTML = icon('flee');
  const gl3 = has3D();
  $('#mw-p').innerHTML = gl3 ? '' : `<div class="mecha">${mechHTML(G.build, pl)}</div>`;
  $('#mw-e').innerHTML = gl3 ? '' : `<div class="mecha">${mechHTML(eb, el)}</div>`;
  for (const side of ['p', 'e']) { const mw = $('#mw-' + side); mw.style.cssText = ''; mw.classList.toggle('gl3', gl3); }
  $('#np-e').textContent = ename;
  $('#mu-e').innerHTML = matchBadgeHTML(matchup(S.p.stats, S.e.stats), 'me', S.p.stats.weaponElement, S.e.stats.coreElement);
  $('#mu-p').innerHTML = matchBadgeHTML(matchup(S.e.stats, S.p.stats), 'foe', S.p.stats.coreElement, S.e.stats.weaponElement);
  const arena = $('#arena'); arena.className = 'map-' + mapId;
  $('#arena-bg').innerHTML = mapBgSVG(mapId);
  const m = MAPS[mapId];
  $('#map-chip').innerHTML = `${icon(m.ico)}<b>${m.name}</b><span class="mc-amp el-${m.amp.element}" title="${ELEMENTS[m.amp.element].name} DMG +${Math.round((m.amp.mult - 1) * 100)}%">${icon(EL_ICON[m.amp.element])}+${Math.round((m.amp.mult - 1) * 100)}%</span>`;
  $('#fx').innerHTML = ''; $('#battle-log').innerHTML = '';
  $('#action-bar').innerHTML = actionBarHTML(S.p); hydrateImgs($('#action-bar'));
  $$('#mw-p .mecha, #mw-e .mecha').forEach(e => e.classList.remove('dead'));
  $('#ov-result').classList.remove('show');
  logLine(`${m.name}${G.mapId === 'random' && !opt.mapId ? ' (RANDOM)' : ''} · ${ELEMENTS[m.amp.element].name} DMG +${Math.round((m.amp.mult - 1) * 100)}%`, 'env');
  logLine(`${esc(ename)} LV ${elv} · WEAPON ${ELEMENTS[S.e.stats.weaponElement].name} · CORE ${ELEMENTS[S.e.stats.coreElement].name}`, 'sys');
  if (S.p.stats.set) logLine(`YOUR SET · ${SETS[S.p.stats.set].name} · ${SETS[S.p.stats.set].desc}`, 'me');
  if (S.e.stats.set) logLine(`ENEMY SET · ${SETS[S.e.stats.set].name} · ${SETS[S.e.stats.set].desc}`, 'foe');
  applySnap(snap(S));
  setActionsEnabled(false);
  $('#battle-skill').textContent = '';
  $('#round-banner').textContent = ''; delete $('#round-banner').dataset.r; $('#bt-alerts').innerHTML = '';
  if (NAV.cur !== 's-battle') NAV.stack.push(NAV.cur);
  showScreen('s-battle'); NAV.cur = 's-battle';
  syncFastChip();
  $$('.vs-splash,.cine-intro').forEach(x => x.remove());        // N38: never stack a second intro over a fading one
  CINE.barsReset();
  { const st = g3stage(); if (st) st.cinema('intro', { from: 'p', to: 'e', speed: glSpeed() }); }   // wide low sweep that settles into the duel frame
  if (!G.fast) CINE.intro({ p: mode === 'pve' ? 'YOU' : nameOf('player'), e: ename, eTag: 'LV ' + elv, round: S.round, map: m.name });
  showCoach();
  setTimeout(() => { if (myToken === BT.token) beginRoundInput(); }, T(1350));
}
function setActionsEnabled(on) {
  const f = BT.S && BT.S.p;
  $$('#action-bar .act').forEach(b => {
    const t = b.dataset.act; let ok = on;
    if (on && t === 'skill') ok = f.en >= f.stats.weapon.skill.cost;
    if (on && t === 'ult') ok = f.en >= TUNE.enMax;
    b.disabled = !ok;
    b.classList.toggle('ready', ok && t === 'ult');
    b.classList.toggle('lack', !!on && !ok && (t === 'skill' || t === 'ult'));   // enough turn, not enough EN
    if (on) b.classList.remove('picked');
  });
}
function roundBannerText(S) {
  return `ROUND ${S.round} · ${S.p.stats.spd >= S.e.stats.spd ? 'YOU FIRST' : 'ENEMY FIRST'}`;
}
// element-arrow badge at feet level: [attacker element] > [defender element] + multiplier ('me' = our attack, 'foe' = theirs); the pulse marks a real matchup
function matchBadgeHTML(m, who, elA, elB) {
  const el = e => `<span class="mu-el el-${e}">${icon(EL_ICON[e])}</span>`;
  const lbl = who === 'me' ? (m === 'strong' ? 'COUNTER ×' + TUNE.counter : m === 'weak' ? 'RESISTED ×' + TUNE.resist : 'EVEN')
    : (m === 'strong' ? 'INCOMING ×' + TUNE.counter : m === 'weak' ? 'RESISTED ×' + TUNE.resist : 'EVEN');
  const good = who === 'me' ? m === 'strong' : m === 'weak', bad = who === 'me' ? m === 'weak' : m === 'strong';
  const kind = good ? 'strong' : bad ? 'weak' : 'even';
  const arr = `<span class="arr">${icon('chev')}</span>`;
  return who === 'me' ? `<span class="mu-b ${kind}">${el(elA)}${arr}${el(elB)}<b>${lbl}</b></span>`
    : `<span class="mu-b back ${kind}">${el(elA)}${arr}${el(elB)}<b>${lbl}</b></span>`;
}
function roundBannerHTML(S, round) {
  const first = S.p.stats.spd >= S.e.stats.spd;
  return `<span class="rb-t">ROUND <b>${round}</b></span><em class="rb-tag ${first ? 'you' : 'foe'}">${first ? 'YOU FIRST' : 'ENEMY FIRST'}</em>`;
}
function setRoundHud(S, round) {
  const rb = $('#round-banner');
  if (rb.dataset.r !== String(round) || !rb.firstElementChild) {      // new round: slam the slab in once
    rb.innerHTML = roundBannerHTML(S, round); rb.dataset.r = String(round);
    rb.classList.remove('slam'); void rb.offsetWidth; if (!reducedMotion()) rb.classList.add('slam');
  }
  const hz = S.map.hazard; let h = '';
  if (hz && round % hz.every === 0) h += `<span class="al hz">${hz.name}</span>`;
  if (round >= TUNE.overload.from) h += `<span class="al ov">OVERLOAD +${Math.round(TUNE.overload.perRound * (round - TUNE.overload.from + 1) * 100)}%</span>`;
  $('#bt-alerts').innerHTML = h;
}
function beginRoundInput() {
  const S = BT.S;
  if (!S || S.over) return;
  setRoundHud(S, S.round);
  const sk = S.p.stats.weapon.skill;
  const bs = $('#battle-skill'); bs.style.setProperty('--ec', 'var(--' + S.p.stats.weaponElement + ')');
  bs.innerHTML = `<b>${sk.name}</b><span>${sk.desc}</span>`;
  BT.busy = false;
  if (S.p.st.stun > 0) {                  // stunned: no action this round, advance automatically
    setActionsEnabled(false);
    popAt('p', 'STUN · ACTION LOST', 'warn');
    const tk = BT.token;
    setTimeout(() => { if (tk === BT.token && !BT.busy) doAction('attack'); }, T(900));
    return;
  }
  setActionsEnabled(true);
}
async function doAction(type) {
  const S = BT.S;
  if (!S || S.over || BT.busy) return;
  BT.busy = true; BT.skip = false; setActionsEnabled(false);
  if (BT.used) BT.used[type]++;
  dismissCoach();
  const tk = BT.token;
  const ev = playRound(S, type);
  if (S.over) $('#btn-flee').disabled = true;       // settled: no more retreating
  try { await playEvents(ev, tk); }
  catch (err) {                             // last resort: a playback error must never strand the player
    console.error('battle playback error', err);
    if (tk === BT.token) { try { applySnap(snap(S)); } catch (e2) { /* ignore */ } }
  }
  if (tk !== BT.token) return;
  if (S.over) {
    if (!$('#ov-result').classList.contains('show')) showResult({ winner: S.winner });
    return;
  }
  beginRoundInput();
}

/* ----- event playback ----- */
function sideName(s) { return s === 'p' ? 'YOU' : BT.S.e.name; }
function posOf(side, fy) {
  const arena = $('#arena').getBoundingClientRect(), r = $('#mw-' + side).getBoundingClientRect();
  return { x: (r.left - arena.left + r.width * 0.5) / arena.width * 100, y: (r.top - arena.top + r.height * (fy == null ? 0.38 : fy)) / arena.height * 100 };
}
function popAt(side, txt, cls, fy, share) {
  const p = posOf(side, fy), d = document.createElement('div');
  d.className = 'pop ' + (cls || ''); d.textContent = txt;
  d.style.left = (p.x + (Math.random() * 8 - 4)) + '%'; d.style.top = p.y + '%';
  if (share > 0) d.style.fontSize = CINE.popSize(share, cls === 'crit');   // damage number size follows the hit's share of max HP
  $('#fx').appendChild(d); setTimeout(() => d.remove(), 1050);
}
function burstText(txt, big, side) {
  // the comic burst sits above and beside the damage number (which pops at fy .38) and never covers it
  const p = side ? posOf(side, big ? 0.18 : 0.04) : { x: 50, y: 30 }, d = document.createElement('div');
  d.className = 'burst' + (big ? ' big' : ''); d.textContent = txt;
  d.style.left = (p.x + (side ? (side === 'p' ? 5 : -5) : 0)) + '%'; d.style.top = p.y + '%';
  $('#fx').appendChild(d); setTimeout(() => d.remove(), 850);
}
function mechOf(side) { return $('#mw-' + side + ' .mecha'); }
function animClass(el, cls, ms) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); }
function flashScreen() { if (reducedMotion()) return; const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
function svgFx(html, left, top, w, h, cls, life) {
  const d = document.createElement('div'); d.className = 'fxs ' + cls;
  d.style.cssText = `left:${left}%;top:${top}%;width:${w}%;height:${h}%;transform:translate(-50%,-50%)`;
  d.innerHTML = html; $('#fx').appendChild(d); setTimeout(() => d.remove(), life || 600);
}
function fxSlash(side, color) {
  const p = posOf(side, 0.42);
  // Tapered, inked blades: the SVG fallback uses the same flat-cut language as the 3D combat FX.
  svgFx(`<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M9 7 Q62 28 91 96 Q48 56 9 7Z" fill="${color}" stroke="#07060c" stroke-width="3" stroke-linejoin="miter"/><path d="M16 14 Q57 36 82 83 Q51 48 16 14Z" fill="#fff4d5"/><path d="M94 13 Q65 53 12 91 Q46 48 94 13Z" fill="${color}" stroke="#07060c" stroke-width="2.5"/><path d="M79 25 68 45 36 69 62 43Z" fill="#fff"/><path d="m15 45 9 6-6 5-10-8Zm57 36 10 4 4 10-11-6Z" fill="${color}" stroke="#07060c" stroke-width="2"/></svg>`, p.x, p.y, 22, 52, 'slash', 420);
}
function fxRing(side, color, fy) {
  const p = posOf(side, fy == null ? 0.42 : fy), d = document.createElement('div');
  d.className = 'fxs ring'; d.style.cssText = `left:${p.x}%;top:${p.y}%;width:16rem;height:16rem`;
  d.innerHTML = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="35" fill="none" stroke="#07060c" stroke-width="10"/><circle cx="50" cy="50" r="35" fill="none" stroke="${color}" stroke-width="6"/><path d="M27 28A32 32 0 0 1 66 23M75 72A32 32 0 0 1 53 82" fill="none" stroke="#fff4d5" stroke-width="2.5"/><path d="m50 1 4 11-4 7-4-7Zm49 49-11 4-7-4 7-4ZM50 99l-4-11 4-7 4 7ZM1 50l11-4 7 4-7 4Z" fill="${color}" stroke="#07060c" stroke-width="2"/></svg>`;
  $('#fx').appendChild(d); setTimeout(() => d.remove(), 560);
}
function fxZap(side, color) {
  const p = posOf(side, 0.4);
  svgFx(`<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M46 0 66 30 49 42 72 68 40 100 51 72 30 44 48 31Z" fill="${color}" stroke="#07060c" stroke-width="4" stroke-linejoin="miter"/><path d="m48 10 9 21-17 13 22 25-14 20 6-19-18-25 16-14Z" fill="#fff"/><path d="m12 30 11 5-5 10ZM88 57l-11 5 7 10Z" fill="${color}" stroke="#07060c" stroke-width="2"/></svg>`, p.x, p.y, 8, 60, 'zap', 380);
}
function fxShot(from, to, color) {
  const a = posOf(from, 0.5), b = posOf(to, 0.42), d = document.createElement('div');
  d.className = 'fxs shot';
  d.style.cssText = `left:${a.x}%;top:${a.y}%;width:6rem;height:2rem;transform:translate(-50%,-50%) ${from === 'e' ? 'scaleX(-1)' : ''};transition:left ${T(300)}ms linear,top ${T(300)}ms linear`;
  d.innerHTML = `<svg viewBox="0 0 120 40" preserveAspectRatio="none"><path d="M5 12 67 7 112 20 67 33 5 28 27 20Z" fill="${color}" stroke="#07060c" stroke-width="5"/><path d="m34 17 39-3 24 6-24 6-39-3 16-3Z" fill="#fff4d5"/><path d="M0 6h28M0 34h20" fill="none" stroke="#07060c" stroke-width="3"/></svg>`;
  $('#fx').appendChild(d);
  requestAnimationFrame(() => requestAnimationFrame(() => { d.style.left = b.x + '%'; d.style.top = b.y + '%'; }));
  setTimeout(() => d.remove(), T(360));
}
function fxShield(side) {
  const w = $('#mw-' + side), s = document.createElement('div'); s.className = 'shield';
  const edge = 'M50 6 87 26 83 89 50 132 17 89 13 26Z';
  const dots = [32,44,56,68].flatMap(x => [42,56,70,84].map(y => `<circle cx="${x}" cy="${y}" r="1.3"/>`)).join('');
  s.innerHTML = `<svg viewBox="0 0 100 140" preserveAspectRatio="none"><path d="${edge}" fill="#4cd4ff" fill-opacity=".14" stroke="#07060c" stroke-width="10" stroke-linejoin="miter"/><path d="${edge}" fill="none" stroke="#4cd4ff" stroke-width="5"/><g fill="#07060c" opacity=".5">${dots}</g><path d="m22 30 28-15 28 15M76 88l-26 33" fill="none" stroke="#eafcff" stroke-width="2.5"/></svg>`;
  w.appendChild(s); setTimeout(() => s.remove(), 1000);
}
async function playEvents(events, tk) {
  for (const e of events) {
    if (tk !== BT.token) return;
    await playEvent(e, tk);
  }
}
async function playEvent(e, tk) {
  const S = BT.S;
  if (e.snap && e.type !== 'round') applySnap(e.snap);
  const col = el => ELEMENTS[el].c.glow;
  switch (e.type) {
    case 'round':
      applySnap(e.snap); setRoundHud(S, e.round); await bsleep(T(200)); break;
    case 'act': {
      const who = e.actor, foe = who === 'p' ? 'e' : 'p';
      if (e.action !== 'ult') {   // Overdrive gets the full-width comic title (CINE.title) instead of the small banner
        const b = document.createElement('div'); b.className = 'act-banner el-' + (e.element || 'thermal'); b.textContent = (who === 'p' ? '' : S.e.name + ' · ') + e.name.toUpperCase();
        $('#arena').appendChild(b); setTimeout(() => b.remove(), 850);
      }
      logLine(`${sideName(who)} ${who === 'p' ? 'use' : 'uses'} <b>${e.name.toUpperCase()}</b>`, who === 'p' ? 'me' : 'foe');
      const m = mechOf(who);
      const st3 = g3stage(), spd = glSpeed(), glow = col(e.element);
      const isUlt = e.action === 'ult', isSkill = e.action === 'skill';
      BT.lastElement = e.element || 'thermal'; BT.lastKind = e.kind || 'melee'; BT.lastActor = who;
      if (e.action === 'defend') { emitSfx('guard', { side: who }); if (st3) { st3.anim(who, 'guard', { speed: spd }); st3.fx('guard', { from: who, color: '#4cd4ff', speed: spd }); st3.cinema('guard', { from: who, to: foe, speed: spd }); st3.punch(.45, '#4cd4ff'); } else CINE.shake(.25); fxShield(who); if (m) animClass(m, 'charge', 560); await bsleep(T(460)); break; }
      if (st3) st3.kick(isUlt ? .3 : .45);       // small camera kick on attacks; the Overdrive release kicks harder
      const shotP = (st3 && !e.self) ? st3.cinema(e.kind === 'melee' ? 'melee' : e.kind === 'ranged' ? 'ranged' : 'cast', { from: who, to: foe, speed: spd, pre: isUlt ? .56 : isSkill ? .32 : 0, ult: isUlt }) : null;   // director: push-in / over-the-shoulder, whip or track to the target on impact
      if (isUlt) {          // letterbox + title; bars drop when the shot resolves (safety timer in case it is cancelled)
        let barsDown = false; const down = () => { if (!barsDown) { barsDown = true; CINE.bars(false); } };
        CINE.bars(true); CINE.title(e.name, e.element); CINE.speed(who, e.element, 900); setTimeout(down, T(3400)); if (shotP && shotP.then) shotP.then(down);
      } else if (isSkill) CINE.speed(who, e.element, 650);
      BT.impact = e.self ? null : new Promise(r => { BT._imp = r; });   // the damage pop waits for the true impact moment (F2)
      const impact = delay => { const r = BT._imp; if (!r) return; if (delay > 0) setTimeout(() => { if (BT._imp === r) { BT._imp = null; r(); } }, delay); else { BT._imp = null; r(); } };
      if (isUlt) {          // OVERDRIVE charge-up: aura builds, slow raise, a held beat, then the release
        emitSfx('overdrive_charge', { side: who, element: e.element, big: true });
        if (m) animClass(m, 'charge', 700);
        if (st3) { st3.fx('aura', { from: who, color: glow, element: e.element, speed: spd }); st3.anim(who, 'cast', { speed: spd }); }
        fxRing(who, glow, 0.45);
        await bsleep(T(560));
        flashScreen();
        if (st3) { st3.kick(1.1); st3.punch(.7, glow); }
      } else if (isSkill) { // skills get a short charge cue so they never read as a plain attack
        if (m) animClass(m, 'charge', 560);
        if (st3) st3.fx('aura', { from: who, color: glow, element: e.element, speed: spd * 1.5 });
        fxRing(who, glow, 0.45);
        if (st3) await bsleep(T(320));   // hold the close-up on the caster before the strike
      }
      // in 3D mode the impact frame (fx, damage number, hit reaction) is aligned by the rig's onHit, not by fixed sleeps;
      // the target-side 2D DOM effects stay off or they would land before the 3D fx and read as two hits. Timeout is the fallback.
      let hitDone = false, hitGo = null, pendingFx = null;
      const hitP = new Promise(r => { hitGo = r; });
      const fireHit = () => { if (hitDone) return; hitDone = true; clearTimeout(hitTimer); BT.hitNow = null; const f = pendingFx; pendingFx = null; if (f) f(); if (isUlt && st3 && !BT.skip) st3.slowmo(.2, .4, .4); hitGo(); };   // Overdrive: slow-motion beat on the true impact
      const hitTimer = setTimeout(fireHit, T(1000));   // fallback still fires the fx, just late
      BT.hitNow = fireHit;
      const mkHit = fx => { pendingFx = fx; return fireHit; };
      if (e.kind === 'melee') {
        if (!st3) { animClass($('#mw-' + who), who === 'p' ? 'lunge-p' : 'lunge-e', 520); await bsleep(T(230)); fxSlash(foe, glow); if (isSkill || isUlt) fxRing(foe, glow); emitSfx('slash', { side: foe, element: e.element, big: isUlt }); impact(); }
        else { st3.anim(who, 'melee', { speed: spd, onHit: mkHit(() => { st3.fx('slash', { from: foe, color: glow, speed: spd, big: isUlt }); if (isSkill || isUlt) { st3.fx('trail', { from: foe, color: glow, element: e.element, speed: spd }); st3.fx('shockwave', { from: foe, color: glow, speed: spd, big: isUlt }); } emitSfx('slash', { side: foe, element: e.element, big: isUlt }); impact(); }) }); await hitP; }
      }
      else if (e.kind === 'ranged') {
        if (!st3) { animClass($('#mw-' + who), who === 'p' ? 'recoil-p' : 'recoil-e', 420); fxShot(who, foe, glow); emitSfx('shot', { side: who, element: e.element, big: isUlt }); await bsleep(T(300)); fxRing(foe, glow); impact(); }
        else { st3.anim(who, isSkill || isUlt ? 'cast' : 'ranged', { speed: spd, onHit: mkHit(() => { st3.fx('shot', { from: who, to: foe, color: glow, speed: spd, big: isUlt }); if (isSkill || isUlt) st3.fx('trail', { from: foe, color: glow, element: e.element, speed: spd }); emitSfx('shot', { side: who, element: e.element, big: isUlt }); impact(Math.round(280 / spd)); }) }); await hitP; await bsleep(T(240)); }   // pop when the bolt lands, not when it leaves the muzzle
      }
      else if (e.self) { if (m) animClass(m, 'charge', 560); if (st3) { st3.anim(who, 'cast', { speed: spd }); st3.fx('heal', { from: who, color: '#7dff3a', speed: spd }); } fxRing(who, '#7dff3a', 0.45); await bsleep(T(300)); }
      else {
        if (m) animClass(m, 'charge', 560);
        if (!isSkill && !isUlt) fxRing(who, glow, 0.45);
        if (!st3) { await bsleep(T(240)); if (e.element === 'electric') { fxZap(foe, glow); emitSfx('bolt', { side: foe, element: e.element, big: isUlt }); } else { fxRing(foe, glow); emitSfx(e.element === 'chem' ? 'poison' : 'shot', { side: foe, element: e.element, big: isUlt }); } impact(); }
        else { st3.anim(who, 'cast', { speed: spd, onHit: mkHit(() => {
          if (e.element === 'electric') { st3.fx('lightning', { from: 'sky', to: foe, color: glow, speed: spd }); if (isUlt) st3.fx('lightning', { from: 'sky', to: foe, color: '#ffffff', speed: spd }); emitSfx('bolt', { side: foe, element: e.element, big: isUlt }); }
          else if (e.element === 'chem') { st3.fx('poison', { from: foe, color: glow, speed: spd }); if (isUlt) st3.fx('shockwave', { from: foe, color: glow, speed: spd, big: true }); emitSfx('poison', { side: foe, element: e.element, big: isUlt }); }
          else { st3.fx('shockwave', { from: foe, color: glow, speed: spd, big: isUlt }); st3.fx('shot', { from: who, to: foe, color: glow, speed: spd, big: isUlt }); emitSfx('shot', { side: foe, element: e.element, big: isUlt }); }
          if (isSkill || isUlt) st3.fx('trail', { from: foe, color: glow, element: e.element, speed: spd });
          impact();
        }) }); await hitP; }
      }
      await bsleep(T(isUlt ? 160 : 90)); break;
    }
    case 'hit': {
      if (BT.impact) { await Promise.race([BT.impact, bsleep(T(1200))]); BT.impact = null; BT._imp = null; }   // F2: pop and hit reaction land on the 3D impact moment
      const m = mechOf(e.target); if (m) animClass(m, 'hitfx', 460);
      const st3 = g3stage(), spd = glSpeed(), glow = col(BT.lastElement || 'thermal');
      const guarding = !!(BT.S && BT.S[e.target].st.guard);
      const mx = e.snap && e.snap[e.target] ? e.snap[e.target].maxHp : 0, share = mx ? e.dmg / mx : 0;
      const heavy = !!(e.big || e.crit || e.counter === 'strong' || share > 0.18), power = Math.min(1, share * 3.2 + (e.big ? 0.5 : e.crit ? 0.2 : 0));
      if (st3) {
        st3.anim(e.target, 'hit', { speed: spd });
        if (e.total > 1 && e.idx > 0) {   // multi-hit: one visible strike per pop (N19)
          if (BT.lastKind === 'melee') { st3.anim(BT.lastActor, 'melee', { speed: spd * 1.25 }); st3.cinema('melee', { from: BT.lastActor, to: e.target, speed: spd * 1.25 }); }
          if (BT.lastKind === 'ranged') st3.fx('shot', { from: BT.lastActor, to: e.target, color: glow, speed: spd });
          else st3.fx('slash', { from: e.target, color: glow, speed: spd });
          emitSfx(BT.lastKind === 'ranged' ? 'shot' : 'slash', { side: e.target, element: BT.lastElement });
        }
        st3.fx('impact', { from: e.target, color: glow, speed: spd, big: heavy, power });          // comic burst star + ring at the hit point (all attacks)
        if (guarding) { st3.fx('guard', { from: e.target, color: '#4cd4ff', speed: spd }); st3.punch(.6, '#4cd4ff'); }
        st3.hitStop(e.big ? 110 : heavy ? 85 : 62);                                                // hit-stop: freeze the 3D clock on impact
        st3.shake(Math.min(1.3, 0.22 + share * 3 + (e.big ? 0.6 : heavy ? 0.2 : 0)));              // screen shake scaled to damage share
        st3.punch(0.35 + power * 0.8, guarding ? '#4cd4ff' : glow);                                // chromatic-aberration + vignette pulse
        if (e.big || (e.crit && share > 0.2)) st3.impactFrame();                                   // 2-frame ink/white flash on the big ones
      } else {
        if (e.total > 1 && e.idx > 0) fxSlash(e.target, glow);
        CINE.shake(Math.min(1.3, 0.22 + share * 3 + (heavy ? 0.3 : 0)));
        if (e.big) CINE.impactFrame();
      }
      if (guarding) fxShield(e.target);
      popAt(e.target, '-' + e.dmg, e.crit || e.big ? 'crit' : '', null, share);
      if (e.dmg > 0) CINE.onom(e.target, BT.lastElement, share, !!e.big);
      emitSfx(e.big ? 'overdrive_hit' : 'hit', { side: e.target, element: BT.lastElement, big: !!e.big, power });
      if (e.counter === 'strong') { burstText('COUNTER', false, e.target); emitSfx('counter', { side: e.target, power }); }
      else if (e.counter === 'weak' && !e.idx) { popAt(e.target, 'RESISTED', 'txt', 0.1); emitSfx('resist', { side: e.target, power }); }
      if (e.crit) burstText('CRIT', false, e.target);
      if (e.big) flashScreen();
      logLine(`${sideName(e.target)} ${e.target === 'p' ? 'take' : 'takes'} <b>${e.dmg}</b>${e.counter === 'strong' ? ' (counter)' : e.counter === 'weak' ? ' (resisted)' : ''}${e.crit ? ' (crit)' : ''}`, e.actor === 'p' ? 'me' : 'foe');
      await bsleep(T(e.big ? 620 : e.total > 1 ? 300 : 400)); break;
    }
    case 'heal':
      { const st3 = g3stage(); if (st3) st3.fx('heal', { from: e.target, color: '#7dff3a', speed: glSpeed() }); }
      emitSfx('heal', { side: e.target });
      if (e.amount > 0) popAt(e.target, '+' + e.amount, 'heal');
      else popAt(e.target, 'FULL HP', 'txt', 0.2);
      fxRing(e.target, '#7dff3a');
      logLine(`${sideName(e.target)} ${e.target === 'p' ? 'heal' : 'heals'} <b>${e.amount}</b> HP${e.reduced ? ' (POISON: healing ×0.5)' : ''}`, e.target === 'p' ? 'me' : 'foe');
      await bsleep(T(380)); break;
    case 'status': {
      const t = e.status === 'stun' ? 'STUN' : e.status === 'poison' ? 'POISON ×' + e.stacks : 'WEAKEN';
      popAt(e.target, t, e.status === 'poison' ? 'dot' : 'warn', 0.15);
      emitSfx(e.status === 'stun' ? 'stun' : e.status === 'poison' ? 'poison' : 'hit', { side: e.target });
      { const st3 = g3stage(); if (st3) st3.fx(e.status === 'poison' ? 'poison' : 'shockwave', { from: e.target, color: e.status === 'stun' ? '#ffe600' : e.status === 'poison' ? '#8dff2e' : '#ff9a3c', speed: glSpeed() }); }
      logLine(`${sideName(e.target)} · ${e.status === 'stun' ? 'STUN · next action lost' : e.status === 'poison' ? 'POISON ×' + e.stacks : 'WEAKEN -' + Math.round(e.pct * 100) + '%'}`, 'sys');
      await bsleep(T(360)); break;
    }
    case 'resist': popAt(e.target, 'IMMUNE', 'txt', 0.15); emitSfx('resist', { side: e.target }); logLine(`${sideName(e.target)} · STUN IMMUNE`, 'sys'); await bsleep(T(340)); break;
    case 'skip': popAt(e.actor, 'STUN · ACTION LOST', 'warn', 0.15); emitSfx('stun', { side: e.actor }); { const m = mechOf(e.actor); if (m) animClass(m, 'hitfx', 460); } logLine(`${sideName(e.actor)} ${e.actor === 'p' ? 'skip' : 'skips'} · STUN IMMUNE next round`, 'sys'); await bsleep(T(600)); break;
    case 'dot': popAt(e.target, '-' + e.dmg, 'dot'); emitSfx('poison', { side: e.target }); { const st3 = g3stage(); if (st3) st3.fx('poison', { from: e.target, color: '#8dff2e', speed: glSpeed() }); } logLine(`${sideName(e.target)} ${e.target === 'p' ? 'take' : 'takes'} ${e.dmg} · POISON ×${e.stacks}`, 'sys'); await bsleep(T(360)); break;
    case 'hazard': {
      const st3 = g3stage(); if (st3) st3.hazard(e.mapId);
      const arena = $('#arena'); arena.classList.add('hazard-on');
      const hz = MAPS[e.mapId].hazard;
      const fxd = document.createElement('div');
      fxd.className = e.mapId === 'acid' ? 'rainfx' : e.mapId === 'lava' ? 'lavafx' : '';
      if (fxd.className) { $('#fx').appendChild(fxd); setTimeout(() => fxd.remove(), 2500); }
      if (e.mapId === 'storm') { flashScreen(); setTimeout(flashScreen, 260); }
      burstText(`${hz.name}${e.nth > 1 ? ' ×' + e.nth : ''}`, true);
      logLine(`<b>${hz.name}</b> ×${e.nth}`, 'env');
      await bsleep(T(500));
      for (const r of e.results) {
        if (r.kind === 'dmg') { popAt(r.target, '-' + r.value, 'dot'); logLine(`${sideName(r.target)} ${r.target === 'p' ? 'take' : 'takes'} ${r.value} · ${hz.text}`, 'env'); }
        else if (r.kind === 'heal') { popAt(r.target, '+' + r.value, 'heal'); logLine(`${sideName(r.target)} · IMMUNE · +${r.value} HP`, 'env'); }
        else if (r.kind === 'energy') { popAt(r.target, '+' + r.value + ' EN', 'en'); logLine(`${sideName(r.target)} · IMMUNE · +${r.value} EN`, 'env'); }
        else if (r.kind === 'empower') { popAt(r.target, 'EMPOWER +' + r.value + '%', 'heal'); logLine(`${sideName(r.target)} · IMMUNE · DMG +${r.value}%`, 'env'); }
      }
      await bsleep(T(700)); arena.classList.remove('hazard-on'); break;
    }
    case 'regen': await bsleep(T(110)); break;
    case 'status-end': await bsleep(T(50)); break;
    case 'ko': {
      const m = mechOf(e.target); if (m) m.classList.add('dead');
      const el = (BT.S && BT.S[e.target].stats.coreElement) || 'thermal', st3 = g3stage();
      if (st3) {
        // KO sequence (stage fx-ko.js owns the explosion; this is the director): ignition + hit-stop + impact frame, the mech comes apart
        // on the stage clock, slow-mo lets the debris read, then the camera pulls wide before the victory orbit takes over
        const spd = glSpeed(), rmo = reducedMotion();   // reduced motion: same destruction, shorter, no freeze, no slow-mo, no shake (stage gates shake/impact/cinema itself)
        st3.fx('ko', { from: e.target, element: el, speed: spd * (rmo ? 1.5 : 1), onPop: () => emitSfx('ko_pop', { side: e.target, element: el }) });
        st3.shake(1.2); st3.impactFrame();
        if (!rmo) {
          st3.hitstop(spd > 1 ? 30 : 90); st3.punch(.9, { thermal: '#ffc27a', electric: '#9ff7ff', chem: '#b4ff8a' }[el]);
          setTimeout(() => { if (tk === BT.token && g3stage() === st3) st3.slowmo(.32, .45, .5); }, T(110));   // the flare plays at full speed, then bullet time lets the pieces read
        }
        st3.cinema('ko', { from: e.target, to: e.target === 'p' ? 'e' : 'p', speed: spd });
        { const p = posOf(e.target, .7); CINE.onom(e.target, el, 0, true, { x: p.x + (e.target === 'p' ? 5 : -5), y: p.y }); } BT.koAt = Date.now();
      } else { CINE.shake(1.1); CINE.impactFrame(); }
      burstText('KO', true, e.target); emitSfx('ko', { side: e.target, element: el, big: true }); await bsleep(T(1150)); break;
    }
    case 'end': {
      const st3 = g3stage();
      if (e.winner === 'p') emitSfx('victory'); else if (e.winner === 'e') emitSfx('defeat');
      if (st3 && e.winner && e.winner !== 'draw') {
        st3.anim(e.winner, 'victory', { speed: glSpeed() });
        const w = e.winner, lag = BT.koAt && Date.now() - BT.koAt < 900 ? T(1100) : 0;   // right after a KO the wide shot keeps watching the debris before the victory orbit
        if (lag) setTimeout(() => { if (tk === BT.token && g3stage() === st3) st3.victory(w); }, lag); else st3.victory(w);
      }
      if (CINE.demo.on) { await bsleep(4800); break; }   // ?demo=1 showcase: hold the slow victory orbit, no result layer, nothing settled or saved
      if (st3 && e.winner === 'p') {               // the level-up pillar must fire before the result layer pops or the player never sees it (settleBattle is idempotent)
        const R = settleBattle(S, e.winner);
        if (R.changes.some(c => c.up)) { st3.fx('levelup', { from: 'p', color: '#f4ff3a', speed: glSpeed() }); emitSfx('levelup', { side: 'p' }); await bsleep(T(900)); }
      }
      await bsleep(T(st3 && e.winner === 'p' ? 1300 : 500)); if (tk !== BT.token) break; showResult(e); break;   // a win lets the victory orbit play before the result layer
    }
    default: break;
  }
}

/* ----- settlement ----- */
// each battle settles once: XP, drops and wins are recorded here; repeat calls return the same result.
// the parts and rival snapshotted at battle start are used, so mid-battle swaps do not affect this battle's XP or drops.
function settleBattle(S, winner) {
  if (S.settled) return S.settled;
  const build = { ...BT.build }, oppId = BT.oppId;
  const before = {}; for (const id of Object.values(build)) before[id] = levelInfo(PART_BY_ID[id], G.xp[id] || 0);
  S.winner = winner;
  const changes = applyXp(G.xp, build, xpGain(S, 'p'));
  const win = winner === 'p', draw = winner === 'draw';
  let note = '', reward = null;
  if (win) {
    if (BT.mode === 'rank') note = 'RANKED WIN · <b>RANK POINTS +25</b>';
    else if (BT.mode === 'friend') note = 'FRIEND DUEL · <b>WIN</b> · NO RANK CHANGE';
    else {
      reward = rollReward(oppId, G.owned, G.wins, Math.random);
      G.wins[oppId] = (G.wins[oppId] || 0) + 1;
      if (reward) { G.owned.add(reward); note = `LOOT  <b>${esc(PART_BY_ID[reward].name)}</b>`; }
      else if (PARTS.every(p => G.owned.has(p.id))) note = 'COLLECTION COMPLETE';
      else if (PARTS.filter(p => p.rarity === 'common').every(p => G.owned.has(p.id))) note = 'COMMONS COMPLETE · RARE: CARD PACKS';
      else note = 'NO LOOT';
    }
  } else if (draw) {
    note = 'DOUBLE KO';
  } else {
    // defeat note: reflect what happened (real numbers); the counter tip only when the matchup was the problem
    const ec = S.e.stats.coreElement;
    const counterEl = ELEMENT_IDS.find(x => ELEMENTS[x].beats === ec);
    const myEl = S.p.stats.weaponElement;
    const have = PARTS.some(p => p.slot === 'weapon' && p.element === counterEl && G.owned.has(p.id));
    const u = BT.used || {}, sk = S.p.stats.weapon.skill;
    if (elementMult(myEl, ec) < 1)
      note = `${ELEMENTS[myEl].name} RESISTED ×${TUNE.resist} · ${have ? 'EQUIP' : 'FIND'} <b>${ELEMENTS[counterEl].name}</b> FOR ×${TUNE.counter}`;
    else if (!u.skill && !u.ult)
      note = `<b>${sk.name}</b> NEVER FIRED · ${sk.desc} · ${sk.cost} EN`;
    else if (!u.defend && S.p.taken > S.p.dealt)
      note = `GUARD · DMG TAKEN ×${TUNE.guardMult} · +${TUNE.guardEn} EN`;
    else
      note = 'XP EVEN IN DEFEAT · REMATCH TO LEVEL UP';
  }
  save();
  S.settled = { changes, before, reward, note, win, draw, revealed: false };
  return S.settled;
}
function showResult(e) {
  const S = BT.S, R = settleBattle(S, e.winner);
  const title = $('#res-title');
  title.textContent = R.win ? 'VICTORY' : R.draw ? 'DRAW' : 'DEFEAT';
  title.className = R.win ? 'win' : R.draw ? 'draw' : 'lose';
  $('#res-h').textContent = 'PART XP';
  $('#res-sum').innerHTML = `<div><b>${S.round}</b><span>ROUNDS</span></div><div><b>${S.p.dealt}</b><span>DMG DEALT</span></div><div><b>${S.p.taken}</b><span>DMG TAKEN</span></div>`;
  $('#res-note').innerHTML = (S.reason === 'timeout' ? '<b>TIME UP</b> · HIGHER HP% WINS<br>' : '') + R.note;
  $('#res-xp').innerHTML = R.changes.map(c => {
    const p = PART_BY_ID[c.id], b = R.before[c.id], a = levelInfo(p, G.xp[c.id] || 0);
    const start = Math.round((b.max ? 1 : b.pct) * 100);
    const lvTxt = c.up ? `<em>LV ${c.from}→${c.to}${c.max ? ' · MAX' : ''}</em>` : a.max ? '<em>MAX</em>' : `<span style="color:var(--dim);font:700 1rem var(--mono)">LV ${a.lv}</span>`;
    return `<div class="xr el-${p.element}${c.up ? ' up' : ''}${a.max ? ' max' : ''}${c.up && has3D() ? ' b2-lvup' : ''}"><div class="rr-art">${partArtSVG(c.id, 0)}${glImg(c.id, 0, 128)}</div><div><div class="nm">${esc(p.name)}${lvTxt}</div><div class="xb"><i data-w="${Math.round(a.pct * 100)}" style="width:${c.up ? 0 : start}%"></i></div></div><div class="gain">+${c.gain}</div></div>`;
  }).join('');
  hydrateImgs($('#res-xp'));
  $('#res-actions').innerHTML = `<button class="btn pri" id="res-again">REMATCH</button><button class="btn" id="res-hangar">${icon('wrench')}HANGAR</button><button class="btn ghost" id="res-home">HOME</button>`;
  $('#ov-result').classList.add('show');
  setTimeout(() => $$('#res-xp .xb i').forEach(i => { i.style.width = i.dataset.w + '%'; }), 80);
  BT.busy = false;
  if (BT.mode === 'rank' && R.win && !S.rankSettled) {   // ranked result: points are added here, the promo layer waits for the result to read
    S.rankSettled = true;
    const info = addRankPoints(25);
    if (info.promoted) setTimeout(() => showPromotion(info.from, info.to), 1000);
  }
  if (R.reward && !R.revealed) {
    R.revealed = true;
    // the loot card flips shortly after; if the player already started the next battle, stash it and flip on return to a non-battle screen
    setTimeout(() => {
      const inNewBattle = NAV.cur === 's-battle' && !$('#ov-result').classList.contains('show');
      if (inNewBattle) REV.deferred.push({ id: R.reward, title: 'LOOT' }); else queueReveal(R.reward, 'LOOT');
    }, T(950));
  }
}

/* ====================== rulebook ====================== */
function triangleSVG() {
  const n = { thermal: [120, 36], chem: [206, 156], electric: [34, 156] };
  const C = ELEMENTS;
  const glyph = el => IC[EL_ICON[el]];
  const node = el => `<g transform="translate(${n[el][0]} ${n[el][1]})"><circle r="26" fill="#08111d" stroke="${C[el].c.main}" stroke-width="2.4"/><g transform="translate(-10 -21)" fill="${C[el].c.main}" stroke="none"><svg width="20" height="20" viewBox="0 0 24 24" fill="${C[el].c.main}">${glyph(el)}</svg></g><text y="19" text-anchor="middle" font-size="15" font-weight="800" fill="#dbe8f6">${C[el].name}</text></g>`;
  const cx = 120, cy = 116;          // triangle centroid: labels go on the outer side of each edge
  const arrow = (a, b) => {
    const [x1, y1] = n[a], [x2, y2] = n[b];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
    const sx = x1 + ux * 32, sy = y1 + uy * 32, ex = x2 - ux * 35, ey = y2 - uy * 35;
    const mx0 = (sx + ex) / 2, my0 = (sy + ey) / 2;
    let px = -uy, py = ux;
    if ((mx0 - cx) * px + (my0 - cy) * py < 0) { px = -px; py = -py; }
    const mx = mx0 + px * 7, my = my0 + py * 7;
    const ang = Math.atan2(ey - my, ex - mx) * 180 / Math.PI;
    const lx = mx0 + px * 25, ly = my0 + py * 25;
    return `<path d="M${sx} ${sy} Q${mx} ${my} ${ex} ${ey}" stroke="#43d8ff" stroke-width="2" fill="none"/><polygon points="0,-5 11,0 0,5" fill="#43d8ff" transform="translate(${ex} ${ey}) rotate(${ang})"/><text x="${lx}" y="${ly + 4}" text-anchor="middle" font-size="13" font-weight="800" fill="#9db4d6">×${TUNE.counter}</text>`;
  };
  return `<svg class="tri" viewBox="0 0 240 190">${arrow('thermal', 'chem')}${arrow('chem', 'electric')}${arrow('electric', 'thermal')}${node('thermal')}${node('chem')}${node('electric')}</svg>`;
}
RENDER.rules = function () {
  const C = ELEMENTS, L = TUNE.level;
  $('#rules-left').innerHTML = `<h2>ELEMENT COUNTERS</h2>${triangleSVG()}
    <ul><li>Your <b>weapon</b> vs the enemy <b>core</b> · counter ×${TUNE.counter} · resisted ×${TUNE.resist}</li>${ELEMENT_IDS.map(a => `<li>${elChip(a)} &gt; ${elChip(C[a].beats)} · ${C[a].why}</li>`).join('')}</ul>`;
  $('#rules-body').innerHTML = `
  <div class="rc"><h2>HOW A FIGHT WORKS</h2><ul>
    <li>Each round both sides pick an action · higher <b>SPD</b> acts first · ties: you first</li>
    <li><b>ATTACK</b> 0 EN · 100% DMG · always ready</li>
    <li><b>SKILL</b> costs EN · the effect is on the weapon card</li>
    <li><b>GUARD</b> DMG taken ×${TUNE.guardMult} · +${TUNE.guardEn} EN · poison and hazards ignore it</li>
    <li><b>OVERDRIVE</b> ${TUNE.enMax} EN · ${TUNE.ultMult * 100}% DMG</li>
    <li><b>EN</b> starts at ${TUNE.enStart} · +${TUNE.base.en} / round</li>
    <li><b>DEF</b> cuts attack DMG ×100 ÷ (100 + DEF) · poison and hazards ignore DEF</li>
    <li><b>OVERLOAD</b> round ${TUNE.overload.from}+ · attack DMG +${Math.round(TUNE.overload.perRound * 100)}% / round</li>
    <li><b>ROUND ${TUNE.maxRounds}</b> time up · higher HP% wins</li>
    <li><b>STUN</b> lose 1 action · immune next round · <b>POISON</b> max ${TUNE.poison.maxStacks} stacks · ${TUNE.poison.dotPct * 100}% max HP / stack / round · ${TUNE.poison.turns} rounds · healing ×${TUNE.poison.healMult}</li>
    <li><b>WEAKEN</b> -${Math.round(PART_BY_ID.w6.skill.weaken.pct * 100)}% ATK until end of next round · <b>EMPOWER</b> +${Math.round(MAPS.lava.hazard.bonus.pct * 100)}% DMG · ${MAPS.lava.hazard.bonus.turns} rounds</li>
  </ul></div>
  <div class="rc"><h2>PARTS AND SETS</h2><ul>
    ${SLOTS.map(s => `<li><b>${SLOT_INFO[s].name}</b> · ${SLOT_INFO[s].role}</li>`).join('')}
    <li>3 matching armor parts (head + torso + legs) = <b>SET</b> · weapons are not in sets</li>
    ${ELEMENT_IDS.map(e => `<li>${elChip(e, SETS[e].name)} ${SETS[e].desc}</li>`).join('')}
  </ul></div>
  <div class="rc"><h2>LEVELS AND XP</h2><ul>
    <li>Battle parts gain XP · weapon from DMG dealt · armor from DMG taken</li>
    <li>Result bonus · win +${L.gain.win} · draw +${L.gain.draw} · loss +${L.gain.lose}</li>
    <li>+${Math.round(L.per * 100)}% part stats / level · COMMON cap LV ${L.cap.common} · RARE cap LV ${L.cap.rare}</li>
    <li>XP marks · ${L.xp.slice(1).join(' / ')}</li>
    <li>LV 3 glows · MAX LV pulses + extra detail</li>
  </ul></div>
  <div class="rc"><h2>LOOT</h2><ul>
    <li>First win vs a rival · guaranteed new part</li>
    <li>Later wins · ${Math.round(TUNE.drop.later * 100)}% chance at an unowned COMMON part</li>
    <li>RARE parts · scan their cards</li>
  </ul></div>
  <div class="rc"><h2>NFC CARDS</h2><ul>
    <li>A card holds one or more parts · hold it near the phone</li>
    <li>New parts flip up as reveals · KEEP or EQUIP right away</li>
    <li>No Web NFC on the device · RANDOM CARD and the CARD DECK collect the same parts</li>
  </ul></div>`;
};

/* ====================== lobby ====================== */
RENDER.lobby = function () {
  const card = (cls, ic, h, p, key) => `<button class="lb-card ${cls}" data-lobby="${key}"><div class="li">${icon(ic)}</div><div><h3>${h}</h3><p>${p}</p></div></button>`;
  $('#lobby-body').innerHTML =
    card('live', 'sword', 'VS AI', 'Choose a map and opponent.', 'pve') +
    card('', 'swap', '2V2 TEAM', 'Fill two slots · find a team match.', 'duo') +
    card('', 'nfc', 'FRIEND DUEL', `Challenge ${esc(nameOf('mate'))}, ${esc(nameOf('o1'))} or ${esc(nameOf('o2'))}.`, 'friend') +
    card('', 'trophy', 'RANKED', `Climb from ${rankLabel(SHOOT.rank)}.`, 'rank') +
    card('', 'globe', 'LEADERBOARD', 'Season 1 top 20.', 'board');
};
function lobbyModal(key) {
  if (key === 'pve') { closeSheet(); go('sortie'); return; }
  if (key === 'duo') DUO.mate = false;
  if (['duo', 'friend', 'rank', 'board'].includes(key)) { closeSheet(); hideInvite(); go(key); }
}

/* ====================== friend duel ====================== */
RENDER.friend = function () {
  const list = friendList(), just = FR.just; FR.just = '';
  $('#fr-count').innerHTML = `${icon('globe')}${list.length} FRIEND${list.length === 1 ? '' : 'S'}`;
  $('#fr-add').innerHTML = icon('nfc') + 'ADD FRIEND';
  $('#fr-add').disabled = list.length >= FRIEND_BUILDS.length;
  if (!list.length) {
    $('#fr-list').innerHTML = `<div class="fr-empty"><span class="fr-emb">${nfcEmblem(false)}</span><b>NO FRIENDS YET</b><span>Hold two phones back to back to add a friend</span><button class="btn pri" data-fr-add>${icon('nfc')}ADD FRIEND</button></div>`;
    return;
  }
  $('#fr-list').innerHTML = list.map((f, i) => {
    const lv = levelsFor(f.build, f.lv), s = computeStats(f.build, lv);
    return `<div class="fr-row${f.key === just ? ' new' : ''}">
      <div class="mecha">${mechHTML(f.build, lv)}${glMimg(f.build, lv, 512, .82)}</div>
      <div class="fr-mid"><div class="fr-nm">${esc(f.name)}<span class="tag online">${icon('check')}ONLINE</span></div><div class="fr-sub">LV ${f.lv} · ${elChip(s.weaponElement, 'WPN · ' + ELEMENTS[s.weaponElement].name)}${elChip(s.coreElement, 'CORE · ' + ELEMENTS[s.coreElement].name)}</div></div>
      <button class="btn small pri" data-challenge="${i}">${icon('swap')}CHALLENGE</button></div>`;
  }).join('');
  hydrateImgs($('#fr-list'));
};
function challengeFriend(i) {
  const f = friendList()[i]; if (!f) return;
  closeNet(); closeSheet(); hideInvite();
  const tok = NET.token, lv = levelsFor(f.build, f.lv);
  $('#fr-kicker').textContent = 'CHALLENGE SENT';
  $('#fr-title').textContent = 'WAITING FOR ' + f.name;
  $('#fr-sub').textContent = 'FRIEND DUEL · ONLINE';
  $('#fr-mech').innerHTML = `<div class="mecha">${mechHTML(f.build, lv)}${glMimg(f.build, lv, 512, .82)}</div>`;
  $('#fr-dots').classList.add('on');
  $('#ov-friend').classList.add('show');
  hydrateImgs($('#fr-mech'));
  emitSfx('reveal', { rarity: 'common' });
  setTimeout(() => {
    if (tok !== NET.token) return;
    $('#fr-kicker').textContent = 'ACCEPTED';
    $('#fr-title').textContent = f.name + ' ACCEPTS';
    $('#fr-dots').classList.remove('on');
    emitSfx('equip');
  }, 1600);
  setTimeout(() => { if (tok === NET.token) startFriendBattle(i); }, 2300);
}
// add a friend: phones back to back -> the same fake NFC wait as a scan, fired by the shoot trigger / auto delay / a tap
const nextFriendKey = () => FRIEND_BUILDS.map(f => f.key).find(k => !SHOOT.friends.includes(k));
function startAddFriend() {
  if (!nextFriendKey()) { toast('ALL FRIENDS ADDED'); return; }
  closeNet(); closeSheet(); hideInvite();
  const tok = NET.token;
  FR.wait = true;
  $('#fr-kicker').textContent = 'ADD FRIEND';
  $('#fr-title').textContent = 'HOLD PHONES BACK TO BACK';
  $('#fr-sub').textContent = 'NFC · WAITING FOR THE OTHER PHONE';
  $('#fr-mech').innerHTML = `<button class="fr-tap" data-fr-fire aria-label="CONNECT">${nfcEmblem(false)}</button>`;
  $('#fr-dots').classList.add('on');
  $('#ov-friend').classList.add('show');
  const d = SHOOT.on ? SHOOT.delay : 2;
  if (d > 0) FR.t = setTimeout(() => { if (tok === NET.token) fireAddFriend(); }, d * 1000);
}
function fireAddFriend() {
  if (!FR.wait) return;
  FR.wait = false; if (FR.t) { clearTimeout(FR.t); FR.t = 0; }
  const k = nextFriendKey(); if (!k) return;
  const f = friendRoster().find(x => x.key === k), lv = levelsFor(f.build, f.lv), tok = NET.token;
  SHOOT.friends.push(k); saveShoot(); FR.just = k;
  emitSfx('scan_ok');
  $('#fr-kicker').textContent = 'FRIEND ADDED';
  $('#fr-title').textContent = f.name + ' ADDED';
  $('#fr-sub').textContent = 'NOW IN YOUR FRIEND LIST';
  $('#fr-mech').innerHTML = `<div class="mecha">${mechHTML(f.build, lv)}${glMimg(f.build, lv, 512, .82)}</div>`;
  hydrateImgs($('#fr-mech'));
  $('#fr-dots').classList.remove('on');
  setTimeout(() => { if (tok !== NET.token) return; closeNet(); if (NAV.cur === 's-friend') RENDER.friend(); }, T(1800));
}
function startFriendBattle(i) {
  const f = friendList()[i]; if (!f) return;
  closeNet(); hideInvite(); closeSheet();
  startBattle({ mode: 'friend', name: f.name, build: { ...f.build }, lv: f.lv, ai: { skill: .72, defend: .12, ult: .9 } });
}
function showInvite() {
  const el = $('#invite'); if (el.classList.contains('show')) return;
  $('#inv-name').textContent = nameOf('o1') + ' CHALLENGES YOU';
  el.classList.add('show');
}
function hideInvite() { const el = $('#invite'); if (el) el.classList.remove('show'); }

/* ====================== 2v2 team ====================== */
RENDER.duo = function () {
  const mate = friendRoster()[0], plv = lvMap(G.build);
  $('#duo-chip').innerHTML = `${icon('globe')}${DUO.mate ? '2 / 2' : '1 / 2'}`;
  $('#duo-slots').innerHTML = `<div class="duo-slot on"><span class="duo-tag">SLOT 1 · YOU</span><div class="mecha">${mechHTML(G.build, plv)}${glMimg(G.build, plv, 512, .82)}</div><div class="duo-who">${esc(nameOf('player'))}<span class="tag ready">${icon('check')}READY</span></div></div>` +
    (DUO.mate
      ? `<div class="duo-slot on"><span class="duo-tag">SLOT 2 · TEAMMATE</span><div class="mecha">${mechHTML(mate.build, levelsFor(mate.build, mate.lv))}${glMimg(mate.build, levelsFor(mate.build, mate.lv), 512, .82)}</div><div class="duo-who">${esc(mate.name)}<span class="tag ready">${icon('check')}READY</span></div></div>`
      : `<button class="duo-slot empty" data-duo="join"><span class="duo-tag">SLOT 2 · TEAMMATE</span><span class="duo-nfc">${nfcEmblem(false)}</span><span class="duo-empty-txt">TAP YOUR TEAMMATE'S CARD TO JOIN</span><span class="duo-sub">${esc(mate.name)} · ONLINE</span></button>`);
  $('#duo-find').innerHTML = icon('swap') + 'FIND MATCH';
  $('#duo-find').disabled = !DUO.mate;
  $('#duo-hint').textContent = DUO.mate ? 'TEAM READY · FIND A MATCH' : '1 OF 2 READY';
  hydrateImgs($('#duo-slots'));
};
function joinMate() {
  if (DUO.mate) return;
  DUO.mate = true;
  emitSfx('scan_ok');
  if (NAV.cur === 's-duo') RENDER.duo();
}
function duoPayload() {
  const list = friendRoster(), mates = list[0], foes = list.slice(1);
  const team = [
    { name: nameOf('player'), build: { ...G.build }, levels: lvMap(G.build) },
    { name: mates.name, build: { ...mates.build }, levels: levelsFor(mates.build, mates.lv) },
  ];
  return { team, foes: foes.map(f => ({ name: f.name, build: { ...f.build }, levels: levelsFor(f.build, f.lv) })) };
}
function vsHTML(p) {
  const card = (e, cls) => `<div class="vs-card ${cls}"><div class="mecha">${mechHTML(e.build, e.levels)}${glMimg(e.build, e.levels, 512, .78)}</div><b>${esc(e.name)}</b></div>`;
  return `<div class="vs-team cy"><span class="vs-label">YOUR TEAM</span><div class="vs-cards">${p.team.map(e => card(e, 'cy')).join('')}</div></div>
    <div class="vs-mid">VS</div>
    <div class="vs-team mg"><span class="vs-label">OPPONENTS</span><div class="vs-cards">${p.foes.map(e => card(e, 'mg')).join('')}</div></div>`;
}
function openDuoSearch() {
  if (!DUO.mate) { toast('TEAMMATE SLOT EMPTY'); return; }
  closeNet(); closeSheet(); hideInvite();
  const tok = NET.token;
  $('#ov-duo').className = 'net-ov show';
  $('#duo-kicker').textContent = 'SEARCHING FOR OPPONENTS';
  $('#duo-sub').textContent = '2V2 · SEASON 1';
  $('#duo-timer').textContent = '0:00';
  $('#duo-vs').innerHTML = '';
  const t0 = performance.now();
  NET.timer = setInterval(() => {
    if (tok !== NET.token) return;
    const s = Math.floor((performance.now() - t0) / 1000);
    $('#duo-timer').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }, 200);
  setTimeout(() => { if (tok === NET.token) duoMatched(tok); }, 2400);
}
function duoMatched(tok) {
  if (tok !== NET.token) return;
  if (NET.timer) { clearInterval(NET.timer); NET.timer = 0; }
  const p = duoPayload();
  $('#ov-duo').classList.add('vs');
  $('#duo-kicker').textContent = 'MATCH FOUND';
  $('#duo-vs').innerHTML = vsHTML(p);
  hydrateImgs($('#duo-vs'));
  emitSfx('reveal', { rarity: 'rare' });
  setTimeout(() => {
    if (tok !== NET.token) return;
    closeNet();
    if (typeof window.__duoBattle === 'function') window.__duoBattle(p);
    else toast('DUO BATTLE');
  }, 2400);
}
/* the 2v2 battle is scripted by a later task; it calls this with the winner */
function duoResult(win) {
  closeNet(); closeSheet(); hideInvite();
  let info = null;
  if (win) info = addRankPoints(25);
  const r = SHOOT.rank;
  const title = $('#res-title');
  title.textContent = win ? 'VICTORY' : 'DEFEAT';
  title.className = win ? 'win' : 'lose';
  $('#res-sum').innerHTML = `<div><b>4</b><span>ROUNDS</span></div><div><b>2</b><span>KOs</span></div><div><b>${win ? '1' : '0'}</b><span>TEAM WINS</span></div>`;
  $('#res-note').innerHTML = win ? '2V2 · TEAM VICTORY · <b>RANK POINTS +25</b>' : '2V2 · TEAM DEFEAT · NO RANK CHANGE';
  $('#res-h').textContent = 'RANK POINTS';
  $('#res-xp').innerHTML = `<div class="rank-gain"><div class="rg-top">${win ? '+25' : '+0'} <span>RANK POINTS</span></div><div class="rank-bar small"><i style="width:${r.pts}%"></i></div><div class="rg-note">${rankLabel(r)} · ${r.pts} / 100</div></div>`;
  $('#res-actions').innerHTML = `<button class="btn pri" data-duo-room>DUO ROOM</button><button class="btn" data-board-go>${icon('trophy')}BOARD</button><button class="btn ghost" id="res-home">HOME</button>`;
  $('#ov-result').classList.add('show');
  BT.busy = false;
  if (info && info.promoted) { PROMO.timer = setTimeout(() => { PROMO.timer = 0; showPromotion(info.from, info.to); }, 1300); }
}

/* ====================== 2v2 scripted battle ====================== */
// window.__duoBattle({team:[{name,build},…],foes:[…]}) plays a fixed, non-interactive 2v2 on the real battle screen:
// four mechs (p/p2 vs e/e2), an intro sweep into the wide 'duo' camera, seven beats with fx / damage pops / HP drain,
// one Overdrive moment by the player, KO on e2 then e, the victory camera on p, then duoResult(true). No engine round
// runs here, so nothing is settled twice; every wait is token-guarded and leaving the screen or abortBattle clears
// its rigs, DOM and HUD. 1v1 code paths are untouched (BT.S stays null, so no action/round playback can start).
const DUOB = { on: false, token: 0, naps: new Set(), hp: {}, st: null, phase: '' };
const duoAlive = () => DUOB.on && DUOB.token === BT.token;
function duoSleep(ms) { return new Promise(r => { const o = { r }; DUOB.naps.add(o); setTimeout(() => { if (DUOB.naps.delete(o)) r(); }, Math.max(20, ms)); }); }
function duoRoster(p) {
  const team = p && Array.isArray(p.team) ? p.team : [], foes = p && Array.isArray(p.foes) ? p.foes : [];
  const fallback = { p: G.build, p2: FRIEND_BUILDS[0].build, e: FRIEND_BUILDS[1].build, e2: FRIEND_BUILDS[2].build };
  const pick = (e, key) => {
    const b = e && e.build && SLOTS.every(s => PART_BY_ID[e.build[s]]) ? { ...e.build } : { ...fallback[key] };
    const nm = cleanName(e && e.name) || nameOf(key === 'p' ? 'player' : key === 'p2' ? 'mate' : key === 'e' ? 'o1' : 'o2');
    return { name: nm, build: b, levels: e && e.levels && typeof e.levels === 'object' ? e.levels : levelsFor(b, 3) };
  };
  return { p: pick(team[0], 'p'), p2: pick(team[1], 'p2'), e: pick(foes[0], 'e'), e2: pick(foes[1], 'e2') };
}
// one compact fighter plate per slot; reuses .hpbox styling (skew, chunks, ticks), stacked two-high on each side
function duoBoxHTML(side, name, el) {
  const team = side === 'p' || side === 'p2';
  return `<div class="hpbox hpd el-${el}${team ? '' : ' r'}" id="hud-d${side}"><div class="pl-in">
    <div class="who"><span class="nm" style="color:${team ? 'var(--cy)' : 'var(--mg)'}">${esc(name)}</span></div>
    <div class="bar hp${team ? '' : ' foe'}"><b id="dhpd-${side}"></b><i id="dhp-${side}"></i><span id="dhpt-${side}"></span></div></div></div>`;
}
function duoHpSet(side, hp, flash) {
  const f = DUOB.hp[side]; if (!f) return;
  f.hp = Math.max(0, Math.min(f.max, Math.round(hp)));
  const pct = f.hp / f.max * 100, bar = $('#dhp-' + side), chunk = $('#dhpd-' + side), txt = $('#dhpt-' + side), box = $('#hud-d' + side);
  if (!bar) return;
  bar.style.width = pct + '%'; chunk.style.width = pct + '%'; txt.textContent = f.hp + ' / ' + f.max;
  if (flash) animClass(box, 'hit', 400);
  box.classList.toggle('down', f.hp <= 0);
}
function duoBanner(txt, ms) {
  const d = document.createElement('div'); d.className = 'duo-banner'; d.textContent = txt;
  $('#s-battle').appendChild(d); setTimeout(() => d.remove(), ms || 2600); return d;
}
function duoCleanup() {
  DUOB.on = false; DUOB.phase = '';
  for (const o of [...DUOB.naps]) { DUOB.naps.delete(o); o.r(); }
  const st = DUOB.st; DUOB.st = null;
  if (st) st.clear();                                   // p2/e2 rigs, KO debris and pooled fx go with it
  const sb = $('#s-battle'); if (sb) sb.classList.remove('duo');
  const fg = $('.fighters'); if (fg) fg.classList.remove('duo4');
  const hud = $('#hud-duo'); if (hud) hud.innerHTML = '';
  for (const side of ['p2', 'e2']) { const mw = $('#mw-' + side); if (!mw) continue; mw.innerHTML = ''; mw.style.cssText = ''; mw.classList.remove('gl3'); }
  $$('.duo-banner,.act-banner,.pop,.burst,.fxs,.shield,.cine-intro').forEach(x => x.remove());
}
// damage moment: weapon kind/element picks the fx exactly like the 1v1 presentation; HUD, pop, sound and camera all land together
function duoImpact(atk, tgt, dmg, o) {
  const W = DUOB.hp[atk].w, el = W.element, kind = o.kind || W.kind, glow = ELEMENTS[el].c.glow;
  const st = g3stage(), spd = glSpeed(), max = DUOB.hp[tgt].max, before = DUOB.hp[tgt].hp, deal = Math.max(0, Math.min(dmg, before));
  const share = Math.min(1, deal / max), heavy = !!o.big || share > .18, power = Math.min(1, share * 3.2 + (o.big ? .5 : 0));
  duoHpSet(tgt, before - deal, true);
  if (st) {
    st.anim(tgt, 'hit', { speed: spd });
    if (kind === 'melee') {
      st.fx('slash', { from: tgt, color: glow, speed: spd, big: !!o.big });
      if (o.big) { st.fx('trail', { from: tgt, color: glow, element: el, speed: spd }); st.fx('shockwave', { from: tgt, color: glow, speed: spd, big: true }); }
    } else if (kind === 'ranged') st.fx('shot', { from: atk, to: tgt, color: glow, speed: spd, big: !!o.big });
    else if (el === 'electric') { st.fx('lightning', { from: 'sky', to: tgt, color: glow, speed: spd }); if (o.big) st.fx('lightning', { from: 'sky', to: tgt, color: '#ffffff', speed: spd }); }
    else if (el === 'chem') { st.fx('poison', { from: tgt, color: glow, speed: spd }); if (o.big) st.fx('shockwave', { from: tgt, color: glow, speed: spd, big: true }); }
    else { st.fx('shockwave', { from: tgt, color: glow, speed: spd, big: !!o.big }); st.fx('shot', { from: atk, to: tgt, color: glow, speed: spd, big: !!o.big }); }
    st.fx('impact', { from: tgt, color: glow, speed: spd, big: heavy, power });
    st.hitStop(o.big ? 110 : heavy ? 85 : 62);
    st.shake(Math.min(1.3, .22 + share * 3 + (o.big ? .6 : heavy ? .2 : 0)));
    st.punch(.35 + power * .8, glow);
    if (o.big) { st.impactFrame(); if (!reducedMotion()) st.slowmo(.22, .4, .45); }   // Overdrive: bullet time on the true impact
  } else {
    if (kind === 'ranged') fxShot(atk, tgt, glow);
    else if (kind === 'special') fxZap(tgt, glow);
    else fxSlash(tgt, glow);
    if (o.big) fxRing(tgt, glow);
    if (o.big) CINE.impactFrame();
    CINE.shake(Math.min(1.3, .3 + share * 3));
  }
  const m = mechOf(tgt); if (m) animClass(m, 'hitfx', 460);
  popAt(tgt, '-' + deal, heavy ? 'crit' : '', null, share);
  CINE.onom(tgt, el, share, !!o.big);
  emitSfx(o.big ? 'overdrive_hit' : 'hit', { side: tgt, element: el, big: !!o.big, power });
  if (o.big) flashScreen();
}
async function duoStrike(atk, tgt, dmg, o = {}) {
  if (!duoAlive()) return false;
  const W = DUOB.hp[atk].w, kind = o.kind || W.kind, st = g3stage(), spd = glSpeed();
  if (!o.quiet) duoBanner((o.label || W.name).toUpperCase(), 1200);
  let fired = false;
  const fire = () => { if (fired) return; fired = true; duoImpact(atk, tgt, dmg, { ...o, kind }); };
  if (st) {
    const clip = o.pre || kind === 'special' ? 'cast' : kind === 'ranged' ? 'ranged' : 'melee';
    // routine beats keep the wide duo camera (four mechs stay readable); only the big moment asks for a director shot
    if (o.cine) st.cinema(clip === 'ranged' ? 'ranged' : clip === 'cast' ? 'cast' : 'melee', { from: atk, to: tgt, speed: spd, pre: o.pre || 0, ult: !!o.big });
    st.kick(o.big ? 1 : .4);
    const animP = st.anim(atk, clip, { speed: spd, onHit: fire });
    const wait = T(o.pre ? 1320 : kind === 'ranged' ? 320 : kind === 'melee' ? 380 : 640);
    setTimeout(fire, wait + T(240));                    // fallback if onHit never arrives (lost context etc.)
    await Promise.race([duoSleep(wait), animP]);
    fire();
    await Promise.race([animP, duoSleep(T(420))]);
  } else {
    const m = $('#mw-' + atk);
    if (m) animClass(m, atk === 'p' || atk === 'p2' ? 'lunge-p' : 'lunge-e', 520);
    await duoSleep(T(230)); if (!duoAlive()) return false;
    fire();
    await duoSleep(T(280));
  }
  return duoAlive();
}
// the player's big moment: charge cue, letterbox + title, then a director push-in + whip with slow-mo / impact frame
async function duoSkill(atk, tgt) {
  if (!duoAlive()) return false;
  const W = DUOB.hp[atk].w, el = W.element, glow = ELEMENTS[el].c.glow, st = g3stage(), spd = glSpeed();
  const name = (W.skill && W.skill.name) || W.name;
  DUOB.phase = 'skill';
  CINE.bars(true); CINE.title(name, el); CINE.speed(atk, el, 900);
  const m = mechOf(atk); if (m) animClass(m, 'charge', 700);
  if (st) { st.fx('aura', { from: atk, color: glow, element: el, speed: spd }); st.kick(1.1); st.punch(.7, glow); }
  fxRing(atk, glow, .45); flashScreen();
  emitSfx('overdrive_charge', { side: atk, element: el, big: true });
  await duoSleep(T(560)); if (!duoAlive()) return false;
  const ok = await duoStrike(atk, tgt, Math.round(DUOB.hp[tgt].max * .49), { big: true, cine: true, kind: W.kind, quiet: true });
  CINE.bars(false);
  return ok;
}
async function duoKo(tgt, by) {
  if (!duoAlive()) return false;
  const el = DUOB.hp[tgt].el, st = g3stage(), spd = glSpeed(), rmo = reducedMotion();
  duoHpSet(tgt, 0, true);
  DUOB.phase = 'ko';
  const m = mechOf(tgt); if (m) m.classList.add('dead');
  if (st) {
    st.fx('ko', { from: tgt, element: el, speed: spd * (rmo ? 1.5 : 1), onPop: () => emitSfx('ko_pop', { side: tgt, element: el }) });
    st.shake(1.2); st.impactFrame();
    if (!rmo) {
      st.hitstop(spd > 1 ? 30 : 90); st.punch(.9, { thermal: '#ffc27a', electric: '#9ff7ff', chem: '#b4ff8a' }[el]);
      setTimeout(() => { if (duoAlive()) st.slowmo(.32, .45, .5); }, T(110));
    }
    st.cinema('ko', { from: tgt, to: by, speed: spd });
  } else { CINE.shake(1.1); CINE.impactFrame(); }
  burstText('KO', true, tgt); emitSfx('ko', { side: tgt, element: el, big: true });
  const p = posOf(tgt, .7); CINE.onom(tgt, el, 0, true, { x: p.x + (tgt === 'p' || tgt === 'p2' ? 5 : -5), y: p.y });
  await duoSleep(T(1500));
  return duoAlive();
}
async function duoBattle(p) {
  if (DUOB.on || NAV.cur === 's-battle' && BT.S) return;
  const F = duoRoster(p), mapId = 'lava', mp = MAPS[mapId];
  DUOB.on = true; DUOB.phase = ''; DUOB.hp = {};
  for (const side of ['p', 'p2', 'e', 'e2']) {
    const s = computeStats(F[side].build, F[side].levels);
    DUOB.hp[side] = { hp: s.maxHp, max: s.maxHp, el: s.coreElement, w: s.weapon };
  }
  BT.S = null; BT.token++; BT.busy = true; BT.skip = false; BT.mode = 'duo'; BT.mapId = mapId;
  BT.build = { ...F.p.build }; BT.ebuild = { ...F.e.build }; BT.pl = F.p.levels; BT.el = F.e.levels; BT.oppId = G.oppId;
  BT.replay = null; BT.impact = null; BT._imp = null; BT.hitNow = null;
  DUOB.token = BT.token; DUOB.st = null;
  const tk = DUOB.token, alive = () => DUOB.on && tk === BT.token;
  // arena + 2v2 HUD; hide every 1v1-only module (action bar, skill line, log, round module, matchup rows, plates)
  const arena = $('#arena'); arena.className = 'map-' + mapId;
  $('#arena-bg').innerHTML = mapBgSVG(mapId);
  $('#map-chip').innerHTML = `${icon(mp.ico)}<b>${mp.name}</b><span class="mc-amp el-${mp.amp.element}" title="${ELEMENTS[mp.amp.element].name} DMG +${Math.round((mp.amp.mult - 1) * 100)}%">${icon(EL_ICON[mp.amp.element])}+${Math.round((mp.amp.mult - 1) * 100)}%</span>`;
  $('#fx').innerHTML = ''; $('#battle-log').innerHTML = ''; $('#battle-skill').textContent = ''; $('#action-bar').innerHTML = '';
  $('#round-banner').textContent = ''; delete $('#round-banner').dataset.r; $('#bt-alerts').innerHTML = '';
  $('#coach').classList.remove('show'); $('#coach').innerHTML = '';
  $$('.vs-splash,.cine-intro,.act-banner,.duo-banner').forEach(x => x.remove());
  CINE.barsReset();
  $('#s-battle').classList.add('duo');
  $('.fighters').classList.add('duo4');
  $('#hud-duo').innerHTML = ['p', 'p2', 'e', 'e2'].map(side => duoBoxHTML(side, F[side].name, DUOB.hp[side].el)).join('');
  for (const side of ['p', 'p2', 'e', 'e2']) duoHpSet(side, DUOB.hp[side].hp);
  const gl3 = has3D();
  for (const side of ['p', 'p2', 'e', 'e2']) {
    const mw = $('#mw-' + side); if (!mw) continue;
    mw.style.cssText = ''; mw.classList.toggle('gl3', gl3);
    mw.innerHTML = gl3 ? '' : `<div class="mecha">${mechHTML(F[side].build, F[side].levels)}</div>`;
  }
  $('#np-e').textContent = F.e.name;
  $('#hud-p').innerHTML = ''; $('#hud-e').innerHTML = '';
  $('#ov-result').classList.remove('show');
  if (NAV.cur !== 's-battle') NAV.stack.push(NAV.cur);
  showScreen('s-battle'); NAV.cur = 's-battle';
  setSpace(mapId); syncFastChip();
  const st = g3stage(); DUOB.st = st;
  if (st) {                                            // p/e come from mount3D; the partners are added here
    st.setMecha('p2', F.p2.build, lvMap3D(F.p2.build, F.p2.levels));
    st.setMecha('e2', F.e2.build, lvMap3D(F.e2.build, F.e2.levels));
    st.camera('duo', { duration: 0 });
    st.cinema('intro', { from: 'p', to: 'e', speed: glSpeed() });   // wide sweep that resolves onto the duo frame
  }
  duoBanner('2V2 · ROUND 1', G.fast ? 1500 : 2600);
  emitSfx('reveal', { rarity: 'common' });
  await duoSleep(T(1300)); if (!alive()) return;
  // 1-4 · exchange: every attacker uses its own weapon kind + element, damage is a fixed share of the target's max HP
  DUOB.phase = 'mid';
  const hp = side => DUOB.hp[side].hp;
  const beats = [['p', 'e2', .26], ['e', 'p2', .22], ['p2', 'e', .34], ['e2', 'p', .18]];
  for (const [atk, tgt, frac] of beats) {
    if (!await duoStrike(atk, tgt, Math.round(DUOB.hp[tgt].max * frac))) return;
    await duoSleep(T(160)); if (!alive()) return;
  }
  // 5 · the player's Overdrive on the enemy ace (front pair, so the director shot frames like a 1v1), slow-mo, impact frame
  if (!await duoSkill('p', 'e')) return;
  DUOB.phase = '';
  await duoSleep(T(220)); if (!alive()) return;
  // 6-7 · the teammates' finishers, each followed by the existing KO fx
  if (!await duoStrike('p2', 'e2', hp('e2'), { quiet: true })) return;
  if (!await duoKo('e2', 'p2')) return;
  DUOB.phase = '';
  await duoSleep(T(150)); if (!alive()) return;
  if (!await duoStrike('p', 'e', hp('e'), { quiet: true })) return;
  if (!await duoKo('e', 'p')) return;
  // victory: pose + orbit on the player, hold the frame, then the 2v2 result layer
  DUOB.phase = 'victory';
  if (st) { st.anim('p', 'victory', { speed: glSpeed() }); st.anim('p2', 'victory', { speed: glSpeed() }); st.victory('p', { with: 'p2' }); }   // both winners side by side
  emitSfx('victory');
  await duoSleep(T(1500)); if (!alive()) return;
  duoResult(true);
  await duoSleep(T(160));
  duoCleanup();
}
window.__duoBattle = duoBattle;

/* ====================== ranked ====================== */
RENDER.rank = function () {
  const r = SHOOT.rank, idx = rankIdx(r), max = idx >= 14;
  const next = r.pts + 25 >= 100 && idx < 14 ? rankAt(idx + 1) : null;
  $('#rank-badge').innerHTML = rankBadgeHTML(r, true);
  $('#rank-sub').textContent = rankLabel(r) + ' · DIVISION';
  $('#rank-points').textContent = r.pts;
  $('#rank-fill').style.width = r.pts + '%';
  $('#rank-note').innerHTML = `Win ranked duels for <b>+25</b> rank points.<br>At 100 the badge promotes to the next division.`;
  $('#rank-play').innerHTML = icon('sword') + 'PLAY RANKED';
  $('#rank-season').textContent = 'SEASON 1';
  $('#rank-foot').innerHTML = max ? 'PEAK RANK · SEASON 1' : next ? `NEXT · ${rankLabel(next)}` : `NEXT DIVISION IN ${100 - r.pts} PTS`;
};
function startRankedBattle() {
  const lv = Math.max(3, Math.max(...Object.values(lvMap(G.build))) + 1);
  startBattle({ mode: 'rank', name: nameOf('o2'), build: { ...RANK_BUILD }, lv, ai: { skill: .9, defend: .08, ult: .95 } });
}
function openRankSearch() {
  closeNet(); closeSheet(); hideInvite();
  const tok = NET.token;
  $('#ov-duo').className = 'net-ov show';
  $('#duo-kicker').textContent = 'SEARCHING · RANKED';
  $('#duo-sub').textContent = 'RANKED · SEASON 1';
  $('#duo-timer').textContent = '0:00';
  $('#duo-vs').innerHTML = '';
  const t0 = performance.now();
  NET.timer = setInterval(() => {
    if (tok !== NET.token) return;
    const s = Math.floor((performance.now() - t0) / 1000);
    $('#duo-timer').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }, 200);
  setTimeout(() => {
    if (tok !== NET.token) return;
    if (NET.timer) { clearInterval(NET.timer); NET.timer = 0; }
    $('#duo-kicker').textContent = 'MATCH FOUND';
    $('#duo-timer').textContent = rankLabel(SHOOT.rank);
    setTimeout(() => { if (tok === NET.token) { closeNet(); startRankedBattle(); } }, 600);
  }, 2400);
}

/* ====================== rank up ====================== */
const PROMO = { timer: 0 };
const RK = { timers: [] };
function closeRank() {
  clearTimeout(PROMO.timer); PROMO.timer = 0;
  RK.timers.forEach(clearTimeout); RK.timers = [];
  const ov = $('#ov-rank'); if (ov) ov.classList.remove('show');
  const box = $('#rk-box'); if (box) box.classList.remove('rk-go');
}
function showPromotion(from, to) {
  closeRank();
  const box = $('#rk-box'), fill = $('#rk-fill');
  BOARD.pending = { from };
  $('#rk-from').innerHTML = rankBadgeHTML(from, true);
  $('#rk-to').innerHTML = rankBadgeHTML(to, true);
  $('#rk-title').classList.remove('on');
  $('#rk-actions').classList.remove('on');
  $('#rk-pts').textContent = `${from.pts} / 100`;
  fill.style.transition = 'none'; fill.style.width = from.pts + '%';
  $('#ov-rank').classList.add('show');
  void fill.offsetWidth;
  const rmo = reducedMotion();
  fill.style.transition = rmo ? 'none' : 'width .7s cubic-bezier(.2,.8,.2,1)';
  fill.style.width = '100%';
  emitSfx('levelup');
  RK.timers.push(setTimeout(() => {
    box.classList.add('rk-go');
    $('#rk-pts').textContent = `${from.pts} + 25`;
    emitSfx('equip');
  }, rmo ? 60 : 760));
  RK.timers.push(setTimeout(() => {
    fill.style.width = to.pts + '%';
    $('#rk-pts').textContent = `${to.pts} / 100 · ${rankLabel(to)}`;
    $('#rk-title').classList.add('on');
  }, rmo ? 140 : 1100));
  RK.timers.push(setTimeout(() => { $('#rk-actions').classList.add('on'); }, rmo ? 180 : 1350));
}

/* ====================== leaderboard ====================== */
const BOARD_ROWS = [
  { name: 'KIRA', rank: { tier: 'DIAMOND', div: 2, pts: 40 } },
  { name: 'NOVA', rank: { tier: 'DIAMOND', div: 3, pts: 70 } },
  { name: 'RONIN', rank: { tier: 'PLATINUM', div: 1, pts: 55 } },
  { name: 'VEX', rank: { tier: 'PLATINUM', div: 2, pts: 88 } },
  { name: 'ONYX', rank: { tier: 'PLATINUM', div: 3, pts: 95 } },
  { name: 'ZERO', rank: { tier: 'GOLD', div: 1, pts: 60 } },
  { name: 'RIFT', rank: { tier: 'GOLD', div: 2, pts: 72 } },
  { name: 'LYRA', rank: { tier: 'GOLD', div: 3, pts: 30 } },
  { name: 'HALO', rank: { tier: 'SILVER', div: 1, pts: 98 } },
  { name: 'NYX', rank: { tier: 'SILVER', div: 1, pts: 94 } },
  { name: 'SABLE', rank: { tier: 'SILVER', div: 1, pts: 90 } },
  { name: 'WRAITH', rank: { tier: 'SILVER', div: 1, pts: 86 } },
  { name: 'ORB', rank: { tier: 'SILVER', div: 1, pts: 84 } },
  { name: 'CINDER', rank: { tier: 'SILVER', div: 2, pts: 90 } },
  { name: 'ECHO', rank: { tier: 'SILVER', div: 2, pts: 60 } },
  { name: 'FLUX', rank: { tier: 'SILVER', div: 3, pts: 95 } },
  { name: 'SURGE', rank: { tier: 'SILVER', div: 3, pts: 40 } },
  { name: 'RAVEN', rank: { tier: 'BRONZE', div: 1, pts: 100 } },
  { name: 'KAZE', rank: { tier: 'BRONZE', div: 2, pts: 50 } },
];
function boardRows(rank) {
  const rows = BOARD_ROWS.map(r => ({ name: r.name, rank: r.rank }));
  rows.push({ name: nameOf('player'), rank, me: true });
  rows.sort((a, b) => rankIdx(b.rank) - rankIdx(a.rank) || b.rank.pts - a.rank.pts || (a.me ? 1 : b.me ? -1 : 0));
  return rows.slice(0, 20);
}
function browHTML(r, i) {
  return `<div class="brow${r.me ? ' me' : ''}" data-k="${r.me ? 'me' : esc(r.name)}"><span class="br-no">#${i + 1}</span><span class="br-nm">${esc(r.name)}${r.me ? '<em>YOU</em>' : ''}</span>${rankPillHTML(r.rank)}<span class="br-pt">${r.rank.pts}</span></div>`;
}
function renderBoard(rank, animate) {
  const list = $('#board-list');
  const old = animate ? new Map($$('.brow', list).map(el => [el.dataset.k, el.getBoundingClientRect().top])) : null;
  list.innerHTML = boardRows(rank).map(browHTML).join('');
  if (!old) return;
  const rmo = reducedMotion();
  $$('.brow', list).forEach(el => {
    const top = old.get(el.dataset.k); if (top == null) return;
    const dy = top - el.getBoundingClientRect().top;
    if (!rmo && Math.abs(dy) > 1 && el.animate) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
}
RENDER.board = function () {
  clearTimeout(BOARD.t);
  const pending = BOARD.pending; BOARD.pending = null;
  const shown = pending ? pending.from : SHOOT.rank;
  $('#board-me').textContent = `${rankLabel(shown)} · ${shown.pts} PTS`;
  renderBoard(shown, false);
  if (pending) BOARD.t = setTimeout(() => {
    if (NAV.cur !== 's-board') return;
    $('#board-me').textContent = `${rankLabel(SHOOT.rank)} · ${SHOOT.rank.pts} PTS`;
    renderBoard(SHOOT.rank, true);
  }, 520);
};

/* ====================== settings ====================== */
let resetArmed = false, resetArmT = null;
function openSettings() {
  openSheet(`<h3>${icon('gear')}SETTINGS</h3>
    <div class="setrow"><div>SHOOT MODE<small>Director tools · scripted scans</small></div><button class="btn small ${SHOOT.on ? 'warn' : 'ghost'}" data-set="shoot">${icon('nfc')}${SHOOT.on ? 'ON' : 'OFF'}</button></div>
    ${SHOOT.on ? `<div class="setrow"><div>SHOOT PANEL<small>Cues · names · rank</small></div><button class="btn small" data-shoot="panel">${icon('fast')}OPEN</button></div>` : ''}
    <div class="setrow"><div>UNLOCK ALL<small>CARDS · ${PARTS.length}</small></div><button class="btn small" data-set="all">${icon('nfc')}UNLOCK</button></div>
    <div class="setrow"><div>FAST BATTLE<small>Faster animations</small></div><button class="btn small ${G.fast ? 'warn' : 'ghost'}" data-set="fast">${icon('fast')}${G.fast ? 'ON' : 'OFF'}</button></div>
    <div class="setrow"><div>SOUND FX<small>Hits, scans, equips</small></div><button class="btn small ${G.settings.sfx ? 'warn' : 'ghost'}" data-set="sfx">${icon('snd')}${G.settings.sfx ? 'ON' : 'OFF'}</button></div>
    <div class="setrow"><div>MUSIC<small>Cyberpunk score</small></div><button class="btn small ${G.settings.music ? 'warn' : 'ghost'}" data-set="music">${icon('snd')}${G.settings.music ? 'ON' : 'OFF'}</button></div>
    <div class="setrow"><div>HAPTICS<small>Vibrate on hits</small></div><button class="btn small ${G.settings.haptics ? 'warn' : 'ghost'}" data-set="haptics">${icon('snd')}${G.settings.haptics ? 'ON' : 'OFF'}</button></div>
    <div class="setrow"><div>RESET PROGRESS<small>${resetArmed ? 'Tap again to confirm' : '4 starter cards · LV 1'}</small></div><button class="btn small ${resetArmed ? 'warn' : 'ghost'}" data-set="reset">${icon('reset')}${resetArmed ? 'CONFIRM' : 'RESET'}</button></div>
    <div class="credits">AUDIO · Sci-Fi Sound Effects Library by Little Robot Sound Factory (littlerobotsoundfactory.com), CC BY 3.0, edited. Music by Alexander Ehlers, T&amp;T Free Cyberpunk Pack 2 (CC0). Sound effects by Kenney, StarNinjas, rubberduck, Joth and the Freesound artists JoelAudio, BigKahuna360, peepholecircus, deep_, MissCellany, Eevan, spookymodem, Andrastos87, DustyWind (CC0).</div>
    <div class="rowbtn"><span class="setver">BUILD ${RULES_VERSION}</span><button class="btn small ghost" data-close>CLOSE</button></div>`);
}
function armReset() {
  resetArmed = true; openSettings();
  clearTimeout(resetArmT);
  resetArmT = setTimeout(() => { resetArmed = false; if ($('#modal').classList.contains('show') && $('#sheet [data-set="reset"]')) openSettings(); }, 3000);
}
function unlockAll() { PARTS.forEach(p => G.owned.add(p.id)); save(); toast('UNLOCKED · ' + PARTS.length + ' CARDS'); }
function resetAll() {                     // keep the FAST BATTLE setting; replace overwrites the save (no merge, or deleted cards come back)
  G.owned = new Set(STARTER); G.xp = {}; G.build = { weapon: 'w1', head: 'h1', torso: 't1', legs: 'l1' }; G.wins = {}; G.focus = null; save(true);
  toast('PROGRESS RESET');
}

/* ====================== shoot panel ====================== */
const SHOOT_PRESETS = [
  ['S1 VENOM BLADE', ['w3']],
  ['S3 VENOM SET', ['h3', 't3', 'l3', 'w3']],
  ['S4 THUNDER LEGS', ['l2']],
  ['TRADE→VENOM', ['w3']],
  ['TRADE→THUNDER LEGS', ['l2']],
];
function openShootPanel() {
  if (!SHOOT.on) { openSettings(); return; }
  const cues = SHOOT.cues.length
    ? SHOOT.cues.map((id, i) => `<div class="sh-cue"><b>${i + 1}</b><span><i>${id.toUpperCase()}</i> ${esc(PART_BY_ID[id].name)}</span><button class="sh-x" data-shoot="cue-del" data-i="${i}" aria-label="REMOVE">&times;</button></div>`).join('')
    : '<div class="sh-empty">CUE EMPTY · NEXT SCAN USES THE FIRST PART NOT OWNED</div>';
  const seg = (vals, cur, key, fmt) => vals.map(v => `<button class="sh-btn${v === cur ? ' on' : ''}" data-shoot="${key}" data-v="${v}">${fmt(v)}</button>`).join('');
  openSheet(`<h3>${icon('nfc')}SHOOT PANEL</h3>
    <div class="sh-grid">
      <div class="sh-col">
        <div class="sh-h">CUE LIST<span>${SHOOT.cues.length} QUEUED</span></div>
        <div class="sh-cues">${cues}</div>
        <div class="sh-row"><button class="sh-btn" data-shoot="cue-clear">${icon('reset')}CLEAR</button></div>
        <div class="sh-presets">${SHOOT_PRESETS.map((p, i) => `<button class="sh-btn" data-shoot="preset" data-i="${i}">${p[0]}</button>`).join('')}</div>
      </div>
      <div class="sh-col">
        <div class="sh-h">NEXT REVEAL</div>
        <div class="sh-seg">${seg(['NEW CARD', 'TRADED IN'], SHOOT.reveal, 'title', v => v)}</div>
        <div class="sh-h">AUTO-FIRE AFTER SCAN</div>
        <div class="sh-seg">${seg([0, 1, 1.5, 2, 3], SHOOT.delay, 'delay', v => v === 0 ? 'TRIGGER' : v + 's')}</div>
        <div class="sh-h">CHAIN SCANS<span>card closes itself · next scan arms</span></div>
        <div class="sh-seg">${seg(['OFF', 'ON'], SHOOT.chain ? 'ON' : 'OFF', 'chain', v => v)}</div>
        <div class="sh-h">NAMES</div>
        <div class="sh-names">
          <label class="sh-name"><span>PLAYER</span><input data-shoot-name="player" value="${esc(nameOf('player'))}" maxlength="12" autocomplete="off" spellcheck="false"></label>
          <label class="sh-name"><span>TEAMMATE</span><input data-shoot-name="mate" value="${esc(nameOf('mate'))}" maxlength="12" autocomplete="off" spellcheck="false"></label>
          <label class="sh-name"><span>RIVAL 1</span><input data-shoot-name="o1" value="${esc(nameOf('o1'))}" maxlength="12" autocomplete="off" spellcheck="false"></label>
          <label class="sh-name"><span>RIVAL 2</span><input data-shoot-name="o2" value="${esc(nameOf('o2'))}" maxlength="12" autocomplete="off" spellcheck="false"></label>
        </div>
        <div class="sh-row"><button class="sh-btn warn" data-shoot="reset-collection">${icon('reset')}RESET COLLECTION</button><button class="sh-btn warn" data-shoot="reset-rank">${icon('trophy')}RESET RANK</button><button class="sh-btn warn" data-shoot="reset-friends">${icon('reset')}RESET FRIENDS</button></div>
      </div>
    </div>
    <div class="sh-h">PART CHIPS<span>ALL ${PARTS.length}</span></div>
    <div class="sh-chips">${PARTS.map(p => `<button class="sh-chip" data-shoot="cue-add" data-id="${p.id}"><b>${p.id.toUpperCase()}</b> ${esc(p.name)}</button>`).join('')}</div>
    <div class="sh-trig">Bluetooth clicker / keyboard: Space, Enter, →, PageDown · hidden tap: top center of the screen</div>
    <div class="rowbtn"><button class="btn small ghost" data-close>CLOSE</button></div>`, 'shoot');
}
function shootPanelAction(t) {
  const a = t.dataset.shoot;
  if (a === 'panel') return openShootPanel();
  if (a === 'cue-add') { if (isPart(t.dataset.id)) SHOOT.cues.push(t.dataset.id); saveShoot(); return openShootPanel(); }
  if (a === 'cue-del') { SHOOT.cues.splice(+t.dataset.i, 1); saveShoot(); return openShootPanel(); }
  if (a === 'cue-clear') { SHOOT.cues = []; saveShoot(); return openShootPanel(); }
  if (a === 'preset') { const p = SHOOT_PRESETS[+t.dataset.i]; if (p) SHOOT.cues = [...p[1]]; saveShoot(); return openShootPanel(); }
  if (a === 'title') { if (t.dataset.v === 'NEW CARD' || t.dataset.v === 'TRADED IN') SHOOT.reveal = t.dataset.v; saveShoot(); return openShootPanel(); }
  if (a === 'chain') { SHOOT.chain = t.dataset.v === 'ON'; saveShoot(); return openShootPanel(); }
  if (a === 'delay') { const v = Number(t.dataset.v); if ([0, 1, 1.5, 2, 3].includes(v)) SHOOT.delay = v; saveShoot(); return openShootPanel(); }
  if (a === 'reset-collection') { resetCollection(); openShootPanel(); toast('COLLECTION RESET'); return; }
  if (a === 'reset-friends') { SHOOT.friends = []; saveShoot(); openShootPanel(); toast('FRIENDS RESET'); return; }
  if (a === 'reset-rank') { resetRank(); openShootPanel(); toast('RANK RESET'); return; }
}

/* ====================== shoot triggers ====================== */
const TRIGGER_KEYS = new Set([' ', 'Spacebar', 'Enter', 'ArrowRight', 'PageDown']);
function typingInInput(el) { return !!(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)); }
function overlayOpen() {
  return ['#modal', '#ov-reveal', '#ov-result', '#ov-rank', '#ov-friend', '#ov-duo'].some(s => { const e = $(s); return e && e.classList.contains('show'); });
}
function runShootTrigger() {
  if (!SHOOT.on) return false;
  if (SHOOT.waiting && NAV.cur === 's-scan') { fireShoot(); return true; }
  if (FR.wait) { fireAddFriend(); return true; }
  if (overlayOpen()) return false;
  if (NAV.cur === 's-friend') { startAddFriend(); return true; }
  if (NAV.cur === 's-duo') { if (!DUO.mate) { joinMate(); return true; } return false; }
  if (NAV.cur === 's-hub' || NAV.cur === 's-lobby') { showInvite(); return true; }
  return false;
}
document.addEventListener('keydown', e => {
  if (!SHOOT.on || e.repeat || !TRIGGER_KEYS.has(e.key) || typingInInput(document.activeElement)) return;
  if (!runShootTrigger()) return;
  e.preventDefault();
  e.stopPropagation();
}, true);
document.addEventListener('pointerdown', e => {
  if (!SHOOT.on || e.target.id !== 'shoot-tap') return;
  e.preventDefault(); e.stopPropagation();
  runShootTrigger();
}, true);
document.addEventListener('input', e => {
  const t = e.target.closest ? e.target.closest('[data-shoot-name]') : null;
  if (!t || !own(SHOOT_DEF.names, t.dataset.shootName)) return;
  const v = cleanName(t.value);
  if (v) SHOOT.names[t.dataset.shootName] = v.toUpperCase(); else delete SHOOT.names[t.dataset.shootName];
  saveShoot();
});
document.addEventListener('focusout', e => {
  const t = e.target.closest ? e.target.closest('[data-shoot-name]') : null;
  if (!t) return;
  const k = t.dataset.shootName;
  if (!SHOOT.names[k]) { SHOOT.names[k] = SHOOT_DEF.names[k]; saveShoot(); t.value = SHOOT.names[k]; }
});

/* ====================== event wiring ====================== */
document.addEventListener('click', ev => {
  const t = ev.target.closest('button, .pcard, .tile');
  if (!t) return;
  if (t.matches('[data-back]')) return back();
  if (t.matches('[data-close]')) return closeSheet();
  if (t.hasAttribute('data-coach')) return dismissCoach();
  if (t.dataset.go) return go(t.dataset.go);
  if (t.dataset.tab) { G.slotTab = t.dataset.tab; G.focus = null; renderTabs(); renderGrid(); renderInfo(); return; }
  if (t.classList.contains('pcard') && t.closest('#hg-grid')) return onHangarCard(t.dataset.id);
  if (t.dataset.scan) {
    if (SHOOT.on) { shootGrant(t.dataset.scan); RENDER.scan(); return; }
    return scanCard(t.dataset.scan, 'desk') ? RENDER.scan() : undefined;
  }
  if (t.dataset.map) { if (validMap(t.dataset.map)) { G.mapId = t.dataset.map; save(); RENDER.sortie(); } return; }
  if (t.dataset.opp) { G.oppId = t.dataset.opp; save(); RENDER.sortie(); return; }
  if (t.dataset.act) { $$('#action-bar .act').forEach(x => x.classList.toggle('picked', x === t)); return doAction(t.dataset.act); }
  if (t.dataset.lobby) return lobbyModal(t.dataset.lobby);
  if (t.hasAttribute('data-challenge')) return challengeFriend(+t.dataset.challenge);
  if (t.id === 'fr-add' || t.hasAttribute('data-fr-add')) return startAddFriend();
  if (t.hasAttribute('data-fr-fire')) return fireAddFriend();
  if (t.dataset.duo === 'join') return joinMate();
  if (t.dataset.shoot) return shootPanelAction(t);
  if (t.dataset.set === 'shoot') {
    SHOOT.on = !SHOOT.on; saveShoot(); syncShoot(); openSettings();
    const r = RENDER[NAV.cur ? NAV.cur.slice(2) : '']; if (r && NAV.cur !== 's-battle') r();
    return;
  }
  if (t.dataset.set === 'all') { unlockAll(); closeSheet(); const r = RENDER[NAV.cur.slice(2)]; if (r) r(); return; }
  if (t.dataset.set === 'fast') { G.fast = !G.fast; save(); openSettings(); syncFastChip(); return; }
  if (['sfx', 'music', 'haptics'].includes(t.dataset.set)) { G.settings[t.dataset.set] = !G.settings[t.dataset.set]; save(); syncAudio(); openSettings(); return; }
  if (t.dataset.set === 'reset') { if (!resetArmed) return armReset(); clearTimeout(resetArmT); resetArmed = false; resetAll(); closeSheet(); const r = RENDER[NAV.cur.slice(2)]; if (r) r(); return; }
  if (t.hasAttribute('data-flee-yes')) { closeSheet(); if (BT.S && BT.S.over) return; abortBattle(); const prev = NAV.stack.pop() || 's-sortie'; const nm = prev.slice(2); if (RENDER[nm]) RENDER[nm](); showScreen(prev); return; }
  switch (t.id) {
    case 'btn-flee': return BT.S && !BT.S.over ? askFlee() : undefined;
    case 'btn-fast': G.fast = !G.fast; save(); syncFastChip(); return;
    case 'btn-start': return goRoot('hub');
    case 'btn-settings': return openSettings();
    case 'btn-mute': G.settings.muted = !G.settings.muted; save(); syncAudio(); return;
    case 'hub-sortie': return go('sortie');
    case 'btn-nfc': return startNfc();
    case 'btn-scan-random': {
      const l = PARTS.filter(p => !G.owned.has(p.id));
      if (l.length) { const id = l[Math.floor(Math.random() * l.length)].id; if (SHOOT.on) shootGrant(id); else scanCard(id, 'random'); RENDER.scan(); }
      return;
    }
    case 'hg-scan': return go('scan');
    case 'hg-go': return NAV.stack[NAV.stack.length - 1] === 's-sortie' ? back() : go('sortie');
    case 'so-edit': return NAV.stack[NAV.stack.length - 1] === 's-hangar' ? back() : go('hangar');
    case 'so-go': return startBattle();
    case 'rv-keep': return nextReveal();
    case 'rv-equip': { if (REV.cur) { equip(REV.cur.id); emitSfx('equip', { element: PART_BY_ID[REV.cur.id].element }); toast('EQUIPPED · ' + PART_BY_ID[REV.cur.id].name); } return nextReveal(); }
    case 'res-again': return startBattleFromResult();
    case 'res-hangar': $('#ov-result').classList.remove('show'); abortBattle(); NAV.stack = ['s-hub']; RENDER.hangar(); showScreen('s-hangar'); return;
    case 'res-home': $('#ov-result').classList.remove('show'); abortBattle(); return goRoot('hub');
    case 'duo-find': return openDuoSearch();
    case 'rank-play': return openRankSearch();
    case 'inv-accept': hideInvite(); return startFriendBattle(1);
    case 'inv-decline': hideInvite(); return;
    case 'rk-board': closeRank(); $('#ov-result').classList.remove('show'); return goRoot('board');
    default: {
      if (t.hasAttribute('data-duo-room')) { $('#ov-result').classList.remove('show'); DUO.mate = true; return goRoot('duo'); }
      if (t.hasAttribute('data-board-go')) { $('#ov-result').classList.remove('show'); return goRoot('board'); }
      return;
    }
  }
});
function startBattleFromResult() {
  closeRank();
  $('#ov-result').classList.remove('show');
  startBattle(BT.replay || undefined);
}
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeSheet(); });
// N41: tapping the arena while a round plays skips the remaining animation waits (never the engine result)
$('#arena').addEventListener('click', ev => { if (!ev.target.closest('button')) skipBattleFx(); });

/* ====================== boot ====================== */
// aspect: design is 78:36 landscape. Phones fill the whole screen at 36rem high; desktop / tablet windows get a frame and scale.
const DESIGN = { w: 78, h: 36 };
function safeInsets() {                       // read the real pixels of env(safe-area-inset-*) (notch / rounded corners / gesture bar)
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-right:env(safe-area-inset-right,0px);padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px)';
  document.body.appendChild(d);
  const cs = getComputedStyle(d);
  const v = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  d.remove();
  return v;
}
function fitFrame() {
  const W = window.innerWidth, H = window.innerHeight;
  const portrait = H > W;
  const framed = !portrait && H >= 500 && W >= 720;       // landscape desktop / tablet window: add the phone frame
  const si = framed || portrait ? { t: 0, r: 0, b: 0, l: 0 } : safeInsets();
  // on-device: #phone already occupies the safe area, so the CSS inset padding is zeroed (--sl/--sr)
  document.body.style.setProperty('--sl', '0px');
  document.body.style.setProperty('--sr', '0px');
  const pad = framed ? 28 : 0;
  const aw = W - pad * 2 - si.l - si.r, ah = H - pad * 2 - si.t - si.b;
  let bw = aw, bh = ah;
  if (framed) { bw = Math.min(aw, ah * DESIGN.w / DESIGN.h); bh = bw * DESIGN.h / DESIGN.w; }
  else {
    // narrower than 2:1 the layout no longer fits: letterbox top/bottom; too wide: pillarbox
    const A = aw / ah;
    if (A < 2.0) bh = aw / 2.0; else if (A > 2.6) bw = ah * 2.6;
  }
  document.documentElement.style.fontSize = (bh / DESIGN.h) + 'px';
  const ph = $('#phone');
  ph.style.width = bw + 'px'; ph.style.height = bh + 'px';
  ph.style.transform = framed || portrait || (!si.l && !si.r && !si.t && !si.b) ? '' : `translate(${(si.l - si.r) / 2}px,${(si.t - si.b) / 2}px)`;   // after centring, align to the safe-area centre
  document.body.classList.toggle('framed', framed);
  document.body.classList.toggle('portrait', portrait);
  const big = Math.min(W, H) >= 500;                      // tablet / desktop window held upright: word the prompt for a window
  $('#rot-t').textContent = big ? 'WIDEN WINDOW OR ROTATE DEVICE' : 'ROTATE PHONE';
}
const SCREENS = ['hub', 'scan', 'hangar', 'sortie', 'rules', 'lobby', 'friend', 'duo', 'rank', 'board'];
function applyQuery() {
  const q = new URLSearchParams(location.search);
  const flag = k => ['1', 'true', 'yes', 'on'].includes((q.get(k) || '').toLowerCase());
  if (flag('reset')) resetAll();
  if (flag('fast')) G.fast = true;
  const added = [], dup = [];
  const all = flag('all');
  if (all) PARTS.forEach(p => G.owned.add(p.id));
  parseCardPayload(location.search).forEach(id => {
    if (G.owned.has(id)) dup.push(id); else { G.owned.add(id); added.push(id); }
  });
  if (all || added.length) save();
  return { added: all ? [] : added, dup };      // unlock-all skips per-card reveals
}
function boot() {
  load();
  loadShoot();
  saveShoot();
  syncShoot();
  syncFastChip();
  syncAudio();
  if (window.MECHA3D) { MECHA3D.init(); document.body.classList.toggle('gl', !!MECHA3D.supported); }
  const { added: pending, dup } = applyQuery();
  fitFrame(); window.addEventListener('resize', fitFrame); window.addEventListener('orientationchange', () => setTimeout(fitFrame, 120));
  document.addEventListener('gesturestart', e => e.preventDefault());   // iOS pinch-zoom bypasses touch-action
  if (!has3D()) $('#title-mecha').innerHTML = mechHTML(G.build, lvMap(G.build));
  $$('[data-back]').forEach(b => { b.innerHTML = icon('back'); });
  $('#btn-settings').innerHTML = icon('gear');
  renderMuteBtn();
  showScreen('s-title'); NAV.cur = 's-title';
  if (pending.length || dup.length) {   // opened from an NFC tag link: go to the hub and reveal in order
    goRoot('hub');
    pending.forEach(id => queueReveal(id, 'NEW CARD'));
    if (dup.length) toast('OWNED · ' + dup.map(id => PART_BY_ID[id].name).join(', '));
  }
  const scr = new URLSearchParams(location.search).get('screen');
  if (scr && SCREENS.includes(scr) && !pending.length && !dup.length) goRoot(scr);
  try { if (location.search) history.replaceState(null, '', location.pathname); } catch (e) { /* file:// etc: ignore */ }
}
window.__mecha = { G, BT, REV, NAV, NFC, go, goRoot, back, startBattle, doAction, scanCard, queueReveal, RENDER, applySnap, playEvents, handleNfcMessage, startNfc, stopNfc, lvOf, lvMap, lvMap3D, fitFrame, showResult, load, save, resetAll, openSettings, shoot: SHOOT, duo: DUO, duoResult, duoBattle, duoPhase: () => DUOB.phase, saveShoot, syncShoot, resetRank, showPromotion, openShootPanel, startFriendBattle, openDuoSearch, openRankSearch, rankLabel };
window.addEventListener('mecha3dcontext', ev => {          // WebGL context lost/restored: swap 2D & 3D in place
  const on = !!(ev.detail && ev.detail.supported);
  document.body.classList.toggle('gl', on);
  G3.mechaKey = '';
  if (on) { if (NAV.cur) mount3D(NAV.cur); return; }
  unmount3D();
  if (NAV.cur === 's-battle' && BT.S) battleArt2D();
  else {
    if (NAV.cur === 's-title') $('#title-mecha').innerHTML = mechHTML(G.build, lvMap(G.build));
    const r = RENDER[NAV.cur ? NAV.cur.slice(2) : ''];
    if (r) r();
  }
});
/* when another tab (NFC link) writes the save, reload this page; also reload on bfcache restore / refocus */
function reloadFromStorage() {
  load();
  if (NAV.cur === 's-battle' || NAV.cur === 's-title') return;   // never touch a live battle; the title re-renders on entry anyway
  const r = RENDER[NAV.cur ? NAV.cur.slice(2) : ''];
  if (r) r();
}
window.addEventListener('storage', ev => { if (!ev.key || ev.key === SAVE_KEY) reloadFromStorage(); });
window.addEventListener('pageshow', ev => { if (ev.persisted) reloadFromStorage(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) reloadFromStorage(); });
boot();
if (CINE.demo.on) setTimeout(CINE.runDemo, 500);   // ?demo=1: auto-playing showcase (in-memory state, no saves)
