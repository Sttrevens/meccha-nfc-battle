// Bakes the V7 rig fit into venom.json (pipeline step after merge_family.py, see art/README.md).
//
// The Blender recipes (build_*.py) model Venom for the old chunky rig (shoulders x=+-.86, legs .72+.72). The shared V7 rig is slimmer
// and taller, so every piece needs a per-piece affine about its joint origin: FIT[piece] = [sx,sy,sz, tx,ty,tz]. The runtime used to
// apply this table while decoding; now it is applied here once and the data carries the final proportions.
//
//   python3 art/merge_family.py venom && node art/venom/bake_fit.mjs
//
// Input: art/venom/venom.json straight from the merge (unfitted). The unfitted input is kept as art/venom/venom.prefit.json.
// Output: venom.json with positions fitted and re-quantised over the new bbox, normals by inverse transpose (re-normalised, Int8),
// sway pivots and anchors fitted, and "baked":"v7-fit". Data that already carries the stamp is refused, so the table can never
// be applied twice. Positions are dequantised and requantised exactly like src/3d/parts/meshset.js decodes them.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), file = path.join(here, 'venom.json');
const U = (s, ty = 0) => [s, s, s, 0, ty, 0];
const FIT = {
  chestBlock: [.55, 1.2, .78, 0, 0, 0], collar: [.62, .6, .8, 0, .02, 0],
  pauldronL: U(.54), pauldronR: U(.54),
  upperArmL: [.75, .85, .75, 0, 0, 0], upperArmR: [.75, .85, .75, 0, 0, 0],
  elbowCupL: U(.75), elbowCupR: U(.75),
  forearmL: [.8, .8, .8, 0, 0, 0], forearmR: [.8, .8, .8, 0, 0, 0], launcher: [.8, .8, .8, 0, 0, 0], launcherCuffL: [.8, .8, .8, 0, 0, 0],
  wristCuffL: U(.75), wristCuffR: U(.75), handL: U(1.25), handR: U(1.25),
  cape: [.7, .85, .78, 0, 0, 0], vials: [.7, .85, .78, 0, 0, 0],
  belt: [.68, .9, .78, 0, 0, 0], tassets: [.65, .85, .78, 0, 0, 0], banner: [.7, .85, .8, 0, 0, 0],
  thighL: [.7, 1.15, .72, 0, 0, 0], thighR: [.7, 1.15, .72, 0, 0, 0], shinL: [.7, 1.15, .72, 0, 0, 0], shinR: [.7, 1.15, .72, 0, 0, 0],
  bootL: [.85, 1, .56, 0, 0, 0], bootR: [.85, 1, .56, 0, 0, 0]
};
// Anchors follow the piece they belong to (cleaverMuzzle sits on the unfitted cleaver, which has no fit).
const ANCHOR_FIT = {launcherMuzzle: 'launcher', vials: 'vials'};
const pt = (f, p) => p.map((v, a) => v * f[a] + f[3 + a]);

const bin = s => Buffer.from(s, 'base64'), b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
if (doc.baked) { console.error(file + ' is already baked (' + doc.baked + '); re-run merge_family.py venom first'); process.exit(1); }
fs.copyFileSync(file, path.join(here, 'venom.prefit.json'));

for (const [name, piece] of Object.entries(doc.pieces)) {
  const f = FIT[name]; if (!f) continue;
  const [mn, mx] = piece.bbox, range = [0, 1, 2].map(a => Math.max(1e-6, mx[a] - mn[a])), roles = {};
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const [role, d] of Object.entries(piece.roles)) {
    const q = new Int16Array(new Uint8Array(bin(d.pos)).buffer), nq = new Int8Array(new Uint8Array(bin(d.nor)).buffer), n = q.length / 3;
    const pos = new Float64Array(n * 3), nor = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      const l = Math.hypot(...[0, 1, 2].map(a => nq[i * 3 + a] / 127 / f[a])) || 1;
      for (let a = 0; a < 3; a++) {
        const v = (mn[a] + (q[i * 3 + a] + 32768) / 65535 * range[a]) * f[a] + f[3 + a];
        pos[i * 3 + a] = v; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v);
        nor[i * 3 + a] = nq[i * 3 + a] / 127 / f[a] / l;
      }
    }
    roles[role] = {pos, nor, n, idx: d.idx};
  }
  const e = 1e5, nb = [lo.map(v => Math.floor(v * e) / e), hi.map(v => Math.ceil(v * e) / e)], nr = [0, 1, 2].map(a => Math.max(1e-6, nb[1][a] - nb[0][a]));
  for (const [role, r] of Object.entries(roles)) {
    const q = new Int16Array(r.n * 3), nq = new Int8Array(r.n * 3);
    for (let i = 0; i < r.n * 3; i++) {
      const a = i % 3;
      q[i] = Math.max(-32768, Math.min(32767, Math.round((r.pos[i] - nb[0][a]) / nr[a] * 65535) - 32768));
      nq[i] = Math.max(-127, Math.min(127, Math.round(r.nor[i] * 127)));
    }
    piece.roles[role] = {pos: b64(q), nor: b64(nq), idx: r.idx};
  }
  piece.bbox = nb;
  if (piece.sway?.pivot) piece.sway.pivot = pt(f, piece.sway.pivot).map(v => +v.toFixed(5));
}
for (const [k, from] of Object.entries(ANCHOR_FIT)) {
  const f = FIT[from], a = doc.anchors[k]; if (!a) continue;
  doc.anchors[k] = (Array.isArray(a[0]) ? a.map(p => pt(f, p)) : pt(f, a)).map(p => Array.isArray(p) ? p.map(v => +v.toFixed(5)) : +p.toFixed(5));
}
doc.baked = 'v7-fit';
const text = JSON.stringify(doc);
fs.writeFileSync(file, text);
const mf = path.join(here, 'manifest.json');
if (fs.existsSync(mf)) { const m = JSON.parse(fs.readFileSync(mf, 'utf8')); m.jsonBytes = text.length; fs.writeFileSync(mf, JSON.stringify(m, null, 1)); }
console.log('baked', Object.keys(FIT).length, 'fits,', text.length, 'bytes; unfitted input kept as venom.prefit.json');
