
/* =====================================================================
 * 2. Art: procedural SVG mechs (2D fallback and card art)
 *
 * Shared design language so every part can mix:
 *  - One 220x300 canvas, shared anchors: head (110,36), shoulders (150,78), hands (172,184), hips (110,150)
 *  - White panels + element armour + dark steel frame; each element has its own silhouette:
 *      thermal = heavy blocks, big pauldrons, thick V antennas;  electric = slim blades and fins;  chem = rounded biomass, tanks and claws
 *  - Left half is mirrored from the right; the weapon sits in the right hand
 * ===================================================================== */

const OL = '#0b0b12';
let PAL_MONO = null;                      // when set, every part is drawn in this one colour (used by the halo pass)
function withMono(color, fn) { PAL_MONO = color; try { return fn(); } finally { PAL_MONO = null; } }
function pal(el) {
  if (PAL_MONO) { const k = PAL_MONO; return { m: k, d: k, l: k, g: k, s: k, w: k, w2: k, f: k, f2: k }; }
  const c = ELEMENTS[el].c;
  return { m: c.main, d: c.dark, l: c.light, g: c.glow, s: c.sec, w: '#e9edf8', w2: '#b3bbd6', f: '#262a37', f2: '#454b63' };
}
const P = (pts, fill, o) => `<polygon points="${pts}" fill="${fill}" ${o || ''}/>`;
const R = (x, y, w, h, fill, rx, o) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx || 0}" fill="${fill}" ${o || ''}/>`;
const Ci = (cx, cy, r, fill, o) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${o || ''}/>`;
const Ln = (d, stroke, w, o) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w || 2}" ${o || ''}/>`;
const NS = 'stroke="none"';
const mir = inner => `<g>${inner}</g><g transform="translate(220 0) scale(-1 1)">${inner}</g>`;
const GL = 'class="gl"';
// shading and panel lines: light from above; lower/outer edges darkened, upper edges lit
const SH = (pts, p) => P(pts, p.d, NS + ' opacity=".34"');
const SW = (pts, p) => P(pts, p.w2, NS + ' opacity=".75"');
const HL = pts => P(pts, '#fff', NS + ' opacity=".30"');
const PL = d => Ln(d, OL, 1.5, 'opacity=".5"');

/* ---------------- heads ---------------- */
function headArt(el) {
  const p = pal(el);
  if (el === 'thermal') {           // molten: thick V antennas + squared faceplate
    return mir(`
      ${P('117,27 124,19 158,-6 152,13 134,27', p.g, GL)}
      ${P('110,19 126,20 134,31 135,48 128,57 110,60', p.m)}
      ${P('110,21 124,22 129,31 110,33', p.l, NS + ' opacity=".6"')}
      ${P('126,41 135,41 135,51 129,57 123,52', p.d)}
      ${P('110,32 125,33 128,42 125,52 110,55', p.w)}
      ${P('110,35 124,36 123,41 110,41', p.g, GL)}
      ${Ln('M112 47 L123 47 M112 50 L122 50', p.f, 2)}
      ${SW('110,48 125,47 125,52 110,55', p)}${SH('125,46 135,44 135,51 129,57 124,54', p)}${HL('119,20 130,28 126,24')}${PL('M127 33 L134 36')}
    `) + P('105,22 110,7 115,22', p.g, GL);
  }
  if (el === 'electric') {          // thunder: slim, long blade antennas, one-piece visor
    return mir(`
      ${P('119,25 126,19 164,2 160,9 150,12 163,13 132,29', p.g, GL)}
      ${P('110,16 123,17 131,28 130,45 124,56 110,60', p.m)}
      ${P('110,18 122,19 127,27 110,30', p.l, NS + ' opacity=".6"')}
      ${P('111,31 129,31 129,43 111,43', p.s)}
      ${P('113,34 127,34 126,40 113,40', p.g, GL)}
      ${P('124,44 131,44 128,55 122,56', p.d)}
      ${P('110,46 121,46 123,56 110,60', p.w)}
      ${SW('110,52 122,51 123,56 110,60', p)}${SH('124,44 131,44 128,55 122,56', p)}${SH('123,38 130,36 130,45 124,56', p)}${HL('114,18 124,20 127,25')}${PL('M128 30 L129 43')}
    `) + P('104,20 110,4 116,20', p.d);
  }
  // chem: rounded dome, curved fang antennas, two round eyes
  return mir(`
      ${P('117,28 126,16 148,8 156,14 140,20 130,30', p.g, GL)}
      ${P('110,17 124,19 132,30 132,46 125,57 110,60', p.m)}
      ${P('110,19 123,21 128,30 110,32', p.l, NS + ' opacity=".55"')}
      ${P('110,33 126,34 129,44 124,54 110,56', p.s)}
      ${Ci(119, 41, 5, p.g, GL)}
      ${P('124,45 137,50 131,60 120,57', p.w)}
      ${Ln('M124 50 L132 53', p.f, 2)}
      ${SH('124,44 132,42 132,46 125,57 120,55', p)}${HL('112,20 122,22 127,28')}${SW('122,54 131,56 128,59 120,57', p)}${PL('M127 36 L130 42')}
    `);
}

/* ---------------- torsos (back gear, pauldrons, arms) ---------------- */
function torsoArt(el) {
  const p = pal(el);
  if (el === 'thermal') {
    return {
      back: mir(`
        ${P('124,52 142,50 148,84 130,92', p.f)}
        ${P('130,86 146,82 148,96 132,100', p.g, GL)}
      `),
      body: mir(`
        ${P('110,64 134,64 142,78 139,104 130,124 110,127', p.m)}
        ${P('110,70 124,70 128,82 126,99 110,104', p.w)}
        ${Ln('M112 78 L124 78 M112 84 L125 84 M112 90 L125 90', p.f, 2.5)}
        ${P('128,100 138,100 132,120 126,118', p.d)}
        ${P('110,126 128,124 126,144 110,146', p.f)}
        ${Ci(110, 136, 6, p.g, GL)}
        ${P('130,59 170,57 179,68 180,96 172,103 136,101 128,86', p.m)}
        ${P('132,61 168,59 174,67 134,70', p.l, NS + ' opacity=".6"')}
        ${Ln('M142 82 L166 82 M142 88 L168 88', p.f, 2.5)}
        ${P('165,58 172,44 178,60', p.g, GL)}
        ${SH('130,98 141,96 139,104 130,124 124,121', p)}${SH('110,118 130,119 130,124 110,127', p)}${SW('110,95 126,93 126,99 110,104', p)}
        ${SH('136,92 179,90 180,96 172,103 136,101', p)}${PL('M146 60 L148 84')}${PL('M133 66 L139 80')}
      `),
      arm: `
        ${P('150,102 171,102 174,132 154,135', p.f2)}
        ${P('152,108 172,108 173,114 153,114', p.w, NS)}
        ${Ci(163, 136, 8.5, p.f)}
        ${P('152,142 175,141 180,176 160,181', p.m)}
        ${P('154,146 172,146 175,152 156,152', p.w, NS)}
        ${P('156,160 176,159 178,170 160,175', p.d, NS + ' opacity=".7"')}
        ${SH('162,160 178,158 180,176 160,181', p)}${HL('153,143 160,143 163,170')}${PL('M166 144 L170 178')}
      `,
    };
  }
  if (el === 'electric') {
    return {
      back: mir(`
        ${P('128,58 176,22 162,56 148,74', p.s)}
        ${P('142,60 172,28 164,50', p.g, GL + ' ' + NS)}
        ${P('128,72 168,50 152,84 134,92', p.m)}
      `),
      body: mir(`
        ${P('110,64 132,64 138,80 134,106 127,126 110,128', p.m)}
        ${P('110,72 123,72 126,84 124,100 110,104', p.w)}
        ${Ln('M112 110 L124 108', p.f, 2.5)}
        ${P('110,126 126,124 124,146 110,148', p.s)}
        ${P('132,62 168,62 175,75 169,96 140,96', p.m)}
        ${P('134,64 166,64 171,72 136,74', p.l, NS + ' opacity=".6"')}
        ${P('146,78 164,78 160,90 144,90', p.s)}
        ${Ci(153, 84, 3, p.g, GL)}
        ${SH('128,104 137,100 134,106 127,126 122,123', p)}${SW('110,94 124,92 124,100 110,104', p)}${SH('140,88 173,84 169,96 140,96', p)}${PL('M146 64 L150 74')}${PL('M130 66 L136 80')}
      `) + Ci(110, 88, 13, p.f) + Ci(110, 88, 8.5, p.s) + Ci(110, 88, 4.5, p.g, GL),
      arm: `
        ${P('152,98 170,98 172,130 156,132', p.f2)}
        ${Ci(163, 135, 7.5, p.f)}
        ${P('155,141 173,140 176,175 160,179', p.m)}
        ${P('170,146 190,168 174,170', p.g, GL)}
        ${P('157,146 169,146 171,168 160,172', p.w, NS)}
        ${SH('160,160 175,158 176,175 160,179', p)}${HL('156,142 163,142 165,160')}
      `,
    };
  }
  return {                                   // chem
    back: mir(`
      ${R(126, 30, 18, 64, p.s, 8)}
      ${R(130, 40, 10, 40, p.g, 4, GL + ' ' + NS)}
      ${R(124, 26, 22, 8, p.f2, 3)}
      ${Ln('M136 94 Q132 108 126 114', p.f2, 4)}
    `),
    body: mir(`
      ${P('110,64 133,64 142,82 138,108 128,128 110,130', p.m)}
      ${P('110,72 125,74 128,86 124,102 110,106', p.s)}
      ${Ln('M112 80 L124 82 M112 88 L125 90 M112 96 L123 98', p.g, 2.5, GL)}
      ${P('110,128 128,126 126,146 110,148', p.f)}
      ${Ci(154, 80, 21, p.m)}
      ${Ci(154, 80, 15, p.d)}
      ${Ci(154, 80, 8, p.g, GL)}
      ${Ln('M137 70 A18 18 0 0 1 154 61', '#fff', 2.5, 'opacity=".45"')}${SH('126,108 141,103 138,108 128,128 121,126', p)}${PL('M112 76 L112 104')}
    `) + Ci(110, 114, 8, p.g, GL),
    arm: `
      ${P('150,98 172,98 176,128 156,132', p.f2)}
      ${Ci(165, 134, 9, p.d)}
      ${P('152,142 178,141 184,170 172,184 156,178', p.m)}
      ${Ln('M158 150 L176 150 M158 158 L178 158', p.s, 2.5)}
      ${Ci(176, 168, 4, p.g, GL)}
      ${SH('164,158 182,156 184,170 172,184 160,180', p)}${HL('154,144 162,144 164,160')}
    `,
  };
}

/* ---------------- max-level extras (hero parts only; the rest get a halo) ---------------- */
function extrasArt(id, tier) {
  if (tier < 2) return '';
  const w = PART_BY_ID[id], p = pal(w.element);
  // plasma cutter: flames off the blade edge
  if (id === 'w1') return `
    ${P('-12,-58 -21,-84 -10,-76 -15,-106 -3,-90 0,-134 3,-90 15,-106 10,-76 21,-84 12,-58', p.g, GL + ' ' + NS + ' opacity=".85"')}
    ${P('-6,-60 -10,-82 -3,-76 0,-112 3,-76 10,-82 6,-60', '#fff', NS + ' opacity=".8"')}`;
  // thunder core: shoulder arcs + reactor ring
  if (id === 't2') return mir(`
    ${Ln('M150 64 L159 52 L152 46 L168 30 L160 24', p.g, 3, GL)}
    ${Ln('M158 70 L170 62 L164 56', p.g, 2.5, GL + ' opacity=".8"')}`) + Ci(110, 88, 19, 'none', 'stroke="' + p.g + '" stroke-width="2.5" ' + GL);
  return '';
}

/* ---------------- legs (hip armour, feet) ---------------- */
function legsArt(el) {
  const p = pal(el);
  if (el === 'thermal') {
    return mir(`
      ${P('110,142 142,140 148,164 110,168', p.f)}
      ${P('112,150 134,150 138,178 112,180', p.w)}
      ${P('138,148 154,152 156,176 142,176', p.m)}
      ${P('116,164 146,162 150,208 118,212', p.m)}
      ${P('118,168 140,167 142,176 118,177', p.w, NS)}
      ${Ci(133, 214, 11, p.f)}
      ${P('118,224 152,222 156,256 120,262', p.m)}
      ${P('120,228 140,227 141,258 121,261', p.w, NS + ' opacity=".9"')}
      ${P('152,226 164,230 164,252 154,252', p.g, GL)}
      ${P('112,260 154,258 160,278 108,282', p.d)}
      ${P('108,274 160,272 160,282 108,284', p.f)}
      ${SW('112,171 138,170 138,178 112,180', p)}${SH('140,166 155,164 156,176 142,176', p)}${SH('118,196 149,194 150,208 118,212', p)}${SH('143,224 154,222 156,256 145,258', p)}${PL('M127 168 L128 206')}${PL('M126 230 L127 256')}
    `);
  }
  if (el === 'electric') {
    return mir(`
      ${P('110,142 138,140 142,160 110,164', p.s)}
      ${P('112,148 130,148 132,176 112,178', p.w)}
      ${P('118,162 142,160 143,206 120,210', p.m)}
      ${Ci(131, 212, 8.5, p.f)}
      ${P('122,220 142,219 144,258 124,262', p.m)}
      ${P('124,226 134,226 135,254 126,256', p.w, NS)}
      ${P('144,236 168,276 142,258', p.g, GL)}
      ${P('118,258 148,256 156,276 112,282', p.s)}
      ${P('112,274 156,272 158,282 112,284', p.f)}
      ${SH('120,194 143,192 143,206 120,210', p)}${SH('135,222 144,221 144,258 128,261', p)}${SW('112,170 131,170 132,176 112,178', p)}${PL('M130 166 L131 204')}
    `);
  }
  return mir(`
      ${P('110,142 140,140 146,164 110,168', p.f)}
      ${P('112,150 134,152 140,176 112,180', p.s)}
      ${P('114,164 148,162 152,206 116,212', p.m)}
      ${Ci(133, 214, 10, p.d)}
      ${P('114,222 152,220 158,246 150,262 118,262', p.m)}
      ${Ln('M120 230 L150 228 M120 238 L152 236', p.s, 2.5)}
      ${Ci(140, 244, 5, p.g, GL)}
      ${P('112,260 154,258 162,272 150,282 112,282', p.d)}
      ${P('150,272 168,284 150,284', p.f)}
      ${P('128,276 140,288 124,284', p.f)}
      ${SH('118,196 151,194 152,206 116,212', p)}${SH('139,222 154,220 158,246 150,262 142,262', p)}${HL('116,166 128,166 128,190')}${PL('M132 168 L133 204')}
  `);
}

/* ---------------- weapons (local coords: grip at origin, up = -y) ---------------- */
function weaponArt(id) {
  const w = PART_BY_ID[id], p = pal(w.element);
  switch (id) {
    case 'w1': return `
      ${P('-10,-22 10,-22 8,-100 0,-122 -8,-100', p.g, NS + ' opacity=".35"')}
      ${P('-5,-22 5,-22 4,-98 0,-114 -4,-98', p.w)}
      ${Ln('M0 -26 L0 -100', p.g, 2.5, GL)}
      ${R(-12, -26, 24, 7, p.f2, 2)}
      ${R(-4, -20, 8, 26, p.f)}
      ${R(-6, 4, 12, 7, p.d, 2)}`;
    case 'w2': return `
      ${R(-3.5, -96, 7, 106, p.f2)}
      ${R(-28, -128, 56, 34, p.m, 6)}
      ${R(-34, -122, 9, 22, p.d, 3)}${R(25, -122, 9, 22, p.d, 3)}
      ${P('-6,-128 6,-128 6,-94 -6,-94', p.w, NS + ' opacity=".9"')}
      ${Ln('M-20 -112 L-12 -118 L-4 -108 L4 -118 L12 -108 L20 -114', p.g, 2.5, GL)}
      ${R(-6, 4, 12, 7, p.d, 2)}`;
    case 'w3': return `
      ${P('-22,-6 -18,-70 -8,-94 -6,-10', p.l)}
      ${P('-8,-6 -2,-104 8,-6', p.m)}
      ${P('6,-10 8,-94 18,-70 22,-6', p.l)}
      ${P('-1.5,-16 1.5,-16 0,-96', p.g, NS + ' opacity=".8"')}
      ${Ci(-16, -64, 2.8, p.g, GL + ' ' + NS)}${Ci(15, -68, 2.8, p.g, GL + ' ' + NS)}${Ci(0, -84, 2.8, p.g, GL + ' ' + NS)}
      ${R(-24, -8, 48, 18, p.f2, 5)}${R(-18, -4, 36, 6, p.d, 3, NS)}`;
    case 'w4': return `
      ${R(-4, -138, 4, 78, p.f2)}${R(1, -138, 4, 78, p.f2)}
      ${R(-6, -64, 12, 60, p.f)}
      ${Ln('M0 -134 L0 -70', p.g, 2, GL)}
      ${R(-8, -74, 16, 12, p.m, 3)}
      ${R(7, -58, 18, 7, p.f2, 3)}${Ci(26, -54.5, 3.5, p.g, GL)}
      ${R(-5, -6, 10, 18, p.d, 3)}
      ${P('-6,-4 -14,10 -6,10', p.f)}`;
    case 'w5': return `
      ${R(-11, -96, 22, 98, p.f)}
      ${R(-15, -108, 30, 14, p.d, 3)}
      ${Ci(0, -104, 6, p.g, GL)}
      ${R(11, -62, 18, 36, p.m, 5)}${R(-29, -62, 18, 36, p.m, 5)}
      ${Ln('M-8 -80 L8 -80 M-8 -68 L8 -68 M-8 -56 L8 -56', p.g, 2.5, GL)}
      ${R(-4, 0, 8, 14, p.f2)}`;
    case 'w6': return `
      ${R(-24, -78, 48, 66, p.m, 7)}
      ${R(-24, -78, 48, 10, p.d, 4)}
      ${[[-12, -58], [0, -58], [12, -58], [-12, -40], [0, -40], [12, -40]].map(([x, y]) => Ci(x, y, 5.4, p.w) + Ci(x, y, 2.3, p.g, GL + ' ' + NS)).join('')}
      ${R(-4, -14, 8, 26, p.f)}`;
    case 'w7': return `
      ${R(-14, -92, 28, 9, p.d, 3)}
      ${R(-10, -84, 20, 62, p.w, 4, 'opacity=".95"')}
      ${R(-6, -76, 12, 44, p.g, 3, GL + ' ' + NS)}
      ${Ln('M0 -92 L0 -122', p.w2, 3)}${Ci(0, -124, 3, p.g, GL)}
      ${R(-12, -24, 24, 8, p.m, 3)}
      ${R(-4, -16, 8, 28, p.f)}`;
    case 'w8': return `
      ${R(-3.5, -72, 7, 82, p.f2)}
      ${Ci(0, -90, 24, p.d)}${Ci(0, -90, 16, p.f)}${Ci(0, -90, 7.5, p.g, GL)}
      ${Ln('M22 -112 Q42 -90 22 -68', p.g, 3, GL)}${Ln('M31 -122 Q58 -90 31 -58', p.g, 2.5, GL + ' opacity=".7"')}
      ${R(-6, 4, 12, 7, p.d, 2)}`;
    case 'w9': return `
      ${R(-5, -80, 10, 86, p.f2)}
      ${Ln('M-5 -64 L5 -64 M-5 -52 L5 -52 M-5 -40 L5 -40 M-5 -28 L5 -28', p.g, 3, GL)}
      ${P('-24,-108 24,-108 11,-78 -11,-78', p.m)}
      ${P('-18,-106 18,-106 12,-96 -12,-96', p.l, NS + ' opacity=".6"')}
      ${Ci(0, -122, 10, p.l, GL)}${Ci(0, -122, 4.5, p.w, NS)}
      ${R(-6, 4, 12, 7, p.d, 2)}`;
  }
  return '';
}
// weapon tilt in the hand: [rotation degrees]
const WEAPON_POSE = { w1: 6, w2: 4, w3: 0, w4: 20, w5: 18, w6: 12, w7: 8, w8: 6, w9: 6 };

/* ---------------- full mech ---------------- */
// level halo: the same shapes in the element glow colour with a thicker stroke, drawn under the mech; tier 2 pulses
const halo = (color, inner, tier) => `<g class="halo t${tier}" fill="${color}" stroke="${color}" stroke-width="${tier >= 2 ? 12 : 8}" stroke-linejoin="round" stroke-linecap="round" opacity="${tier >= 2 ? .4 : .28}">${inner}</g>`;
function mechaSVG(b, o) {
  o = o || {};
  const tiers = o.tiers || {};
  const h = PART_BY_ID[b.head], t = PART_BY_ID[b.torso], l = PART_BY_ID[b.legs], w = PART_BY_ID[b.weapon];
  const T = torsoArt(t.element);
  const hand = pal(t.element);
  const glowOf = p => ELEMENTS[p.element].c.glow;
  const handT = `translate(172 184) rotate(${WEAPON_POSE[w.id] || 0})`;
  let halos = '';
  if (tiers.legs) halos += halo(glowOf(l), withMono(glowOf(l), () => legsArt(l.element)), tiers.legs);
  if (tiers.torso) halos += halo(glowOf(t), withMono(glowOf(t), () => { const M = torsoArt(t.element); return M.back + M.body + `<g>${M.arm}</g><g transform="translate(220 0) scale(-1 1)">${M.arm}</g>`; }), tiers.torso);
  if (tiers.weapon) halos += halo(glowOf(w), `<g transform="${handT}">${withMono(glowOf(w), () => weaponArt(w.id))}</g>`, tiers.weapon);
  if (tiers.head) halos += halo(glowOf(h), withMono(glowOf(h), () => headArt(h.element)), tiers.head);
  const tx = tiers.torso ? extrasArt(t.id, tiers.torso) : '', wx = tiers.weapon ? extrasArt(w.id, tiers.weapon) : '';
  return `<svg viewBox="-20 -14 260 316" xmlns="http://www.w3.org/2000/svg" class="mecha-svg">
  ${halos}
  <g stroke="${OL}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
    ${T.back}
    ${legsArt(l.element)}
    ${T.body}
    ${tx}
    <g>${T.arm}</g>
    <g transform="translate(220 0) scale(-1 1)">${T.arm}</g>
    ${Ci(172, 184, 10, hand.f)}
    <g transform="${handT}">${weaponArt(w.id)}${wx}</g>
    ${Ci(172, 184, 8, hand.f2, NS)}
    ${headArt(h.element)}
  </g></svg>`;
}

/* ---------------- card art: one part on a shared 120x100 canvas ---------------- */
function partInner(p, tier) {
  if (p.slot === 'head') return `<g transform="translate(60 54) scale(1.32) translate(-110 -32)">${headArt(p.element)}</g>`;
  if (p.slot === 'torso') {
    const T = torsoArt(p.element);
    return `<g transform="translate(60 52) scale(0.74) translate(-110 -92)">${T.back}${T.body}${tier >= 2 ? extrasArt(p.id, tier) : ''}<g>${T.arm}</g><g transform="translate(220 0) scale(-1 1)">${T.arm}</g></g>`;
  }
  if (p.slot === 'legs') return `<g transform="translate(60 52) scale(0.62) translate(-110 -212)">${legsArt(p.element)}</g>`;
  const rot = { melee: 38, ranged: 52, special: 38 }[p.kind];
  return `<g transform="translate(60 52) rotate(${rot}) scale(0.6) translate(0 62)">${weaponArt(p.id)}${tier >= 2 ? extrasArt(p.id, tier) : ''}</g>`;
}
function partArtSVG(id, tier) {
  const p = PART_BY_ID[id];
  tier = tier || 0;
  const sw = p.slot === 'head' ? 2.4 : 3;
  const g = ELEMENTS[p.element].c.glow;
  const hl = tier ? halo(g, withMono(g, () => partInner(p, 0)), tier) : '';
  return `<svg viewBox="0 0 120 100" xmlns="http://www.w3.org/2000/svg" class="part-svg">${hl}<g stroke="${OL}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">${partInner(p, tier)}</g></svg>`;
}

/* ---------------- map backdrops (landscape 780x360) ---------------- */
// one skyline layer: buildings at random widths in [x0,x1], optional antennas and lit windows
function skylineSVG(seed, base, hmin, hmax, wmin, wmax, fill, o) {
  o = o || {};
  const r = mulberry32(seed); let x = o.x0 == null ? -10 : o.x0, out = '';
  while (x < (o.x1 || 790)) {
    const w = wmin + r() * (wmax - wmin), h = hmin + r() * (hmax - hmin);
    out += `<rect x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}"/>`;
    if (o.antenna && r() < o.antenna) out += `<rect x="${(x + w * 0.5 - 1).toFixed(1)}" y="${(base - h - 14 - r() * 18).toFixed(1)}" width="2" height="${(14 + r() * 18).toFixed(1)}" fill="${fill}"/>`;
    if (o.win) for (let k = 0; k < o.win.n; k++) if (r() < 0.55) out += `<rect x="${(x + 3 + r() * (w - 8)).toFixed(1)}" y="${(base - h + 6 + r() * (h - 14)).toFixed(1)}" width="3" height="4" fill="${o.win.c}" opacity="${(0.35 + r() * 0.5).toFixed(2)}"/>`;
    x += w + (o.gap == null ? 0 : o.gap * r());
  }
  return out;
}
function mapBgSVG(id) {
  const o = 'preserveAspectRatio="xMidYMax slice" viewBox="0 0 780 360" xmlns="http://www.w3.org/2000/svg"';
  if (id === 'acid') return `<svg ${o}>
    <defs><linearGradient id="bgA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10281a"/><stop offset=".62" stop-color="#0b1a12"/><stop offset="1" stop-color="#0e180d"/></linearGradient>
    <radialGradient id="mnA" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#d6ff4d" stop-opacity=".5"/><stop offset="1" stop-color="#d6ff4d" stop-opacity="0"/></radialGradient></defs>
    <rect width="780" height="360" fill="url(#bgA)"/>
    <circle cx="560" cy="86" r="120" fill="url(#mnA)"/><circle cx="560" cy="86" r="34" fill="#cfff7a" opacity=".22"/>
    <g>${skylineSVG(11, 250, 40, 120, 30, 60, '#14301f', { gap: 8, antenna: .3 })}</g>
    <g>${skylineSVG(23, 270, 60, 150, 36, 74, '#0c1c14', { gap: 6, antenna: .35, win: { n: 5, c: '#8dff2e' } })}</g>
    <g>${skylineSVG(37, 300, 50, 110, 50, 96, '#08120d', { gap: 4, win: { n: 4, c: '#b9ff7d' } })}</g>
    <ellipse cx="390" cy="318" rx="520" ry="28" fill="#7dff3a" opacity=".07"/>
  </svg>`;
  if (id === 'storm') return `<svg ${o}>
    <defs><linearGradient id="bgS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1236"/><stop offset=".6" stop-color="#0a1028"/><stop offset="1" stop-color="#110f1e"/></linearGradient></defs>
    <rect width="780" height="360" fill="url(#bgS)"/>
    <g fill="#222c66" opacity=".8"><ellipse cx="110" cy="46" rx="170" ry="38"/><ellipse cx="330" cy="30" rx="200" ry="40"/><ellipse cx="560" cy="52" rx="190" ry="38"/><ellipse cx="730" cy="34" rx="130" ry="34"/></g>
    <g fill="#34408a" opacity=".5"><ellipse cx="220" cy="78" rx="150" ry="26"/><ellipse cx="470" cy="84" rx="160" ry="26"/></g>
    <polyline points="600,70 584,138 612,142 590,214" fill="none" stroke="#fff" stroke-width="3.5" opacity=".55"/>
    <polyline points="600,70 584,138 612,142 590,214" fill="none" stroke="#5ee7ff" stroke-width="10" opacity=".2"/>
    <g>${skylineSVG(5, 262, 30, 90, 26, 50, '#101a44', { gap: 10, antenna: .5 })}</g>
    <g>${skylineSVG(19, 290, 40, 120, 40, 80, '#0a1030', { gap: 8, antenna: .4, win: { n: 4, c: '#5ee7ff' } })}</g>
    <g stroke="#080c20" stroke-width="4"><path d="M130 290 L130 190 M116 206 L144 206 M120 222 L140 222"/><path d="M660 290 L660 200 M646 216 L674 216"/></g>
    <g>${skylineSVG(41, 310, 24, 70, 50, 100, '#070a1a', { gap: 3, win: { n: 3, c: '#9fe8ff' } })}</g>
  </svg>`;
  return `<svg ${o}>
    <defs><linearGradient id="bgL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a0d11"/><stop offset=".6" stop-color="#1c0a0d"/><stop offset="1" stop-color="#2a0f0a"/></linearGradient>
    <radialGradient id="glL" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".85"/><stop offset="1" stop-color="#ff5a3c" stop-opacity="0"/></radialGradient></defs>
    <rect width="780" height="360" fill="url(#bgL)"/>
    <circle cx="200" cy="120" r="170" fill="url(#glL)" opacity=".6"/>
    <polygon points="-20,330 90,170 150,120 220,120 270,170 400,330" fill="#120608"/>
    <polygon points="150,120 175,92 220,120" fill="#ff8a3c" opacity=".9"/><path d="M168 120 Q176 156 164 196 M188 120 Q202 164 216 214 M206 124 Q212 150 232 186" stroke="#ff8a3c" stroke-width="3.5" fill="none" opacity=".8"/>
    <polygon points="430,330 540,186 590,206 700,330" fill="#150709"/><polygon points="610,330 690,236 740,252 800,330" fill="#110608"/>
    <g fill="#ffb347" opacity=".7"><circle cx="60" cy="100" r="2"/><circle cx="260" cy="70" r="2.4"/><circle cx="330" cy="110" r="1.8"/><circle cx="470" cy="76" r="2"/><circle cx="640" cy="120" r="2.2"/><circle cx="720" cy="60" r="1.8"/></g>
    <ellipse cx="390" cy="326" rx="520" ry="26" fill="#ff5a3c" opacity=".5"/>
  </svg>`;
}

if (typeof module !== 'undefined') module.exports = { pal, headArt, torsoArt, legsArt, weaponArt, extrasArt, mechaSVG, partArtSVG, mapBgSVG, WEAPON_POSE };

