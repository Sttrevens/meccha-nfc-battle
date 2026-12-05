// MESH SETS: a part family is DATA plus the little behaviour that is unique to it.
//
// The data is art/<family>/<family>.json (pipeline: art/README.md), joint-local rig units, +Y up, +Z front, +X = character left:
//   pieces[name] = {part:'t3', joint:'shoulderL', bbox, roles:{armor:{pos,nor,idx},...}, tris, sway?:{axis,amp,pivot}, mirrorOf?:name}
//   anchors      = named points (muzzles, reactor centre, ...)
// pos is Int16 quantised over the piece bbox, nor Int8, idx Uint16 (all base64). A piece with `mirrorOf` is the named piece
// mirrored across X (positions and normals negated in X, winding flipped). A piece with `sway` is re-pivoted and swings with time
// and with its parent's forward speed (cape, banner). A role is a toon material of the family palette (ctx.mat[role]).
//
// meshFamily(data, spec) returns one builder per part id found in the data, ready for the part tables (heads.js, torsos.js, ...):
//   h*  -> the head Group           w* -> the Group held at handR           t*, l* -> {joint: Group}
// The generic build is: decode, one merged mesh per piece and role, group per joint, `muzzle` node on weapons, then
//   spec[partId](ctx, groups, anchors)   hook for what is unique to the family (tier-2 showcase extras, procedural arms)
//   kit.finish() on every group           aura shell + sparks, rigid-batch ready (group order decides where the sparks sit)
// spec.muzzle names the anchor that becomes the weapon's `muzzle` node (fx.js shoots from it).
import * as THREE from 'three';
import * as kit from '../kit.js';

const meshIds = new Set();
export const isMeshPart = id => meshIds.has(id);

const bytes = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

// Decode + dequantize one piece role (cached per family); builders wrap the cached arrays in fresh BufferGeometry per call.
function arrays(fam, name, role, mirror) {
  const key = name + ':' + role + (mirror ? ':m' : ''); let hit = fam.cache.get(key);
  if (!hit) {
    const piece = fam.pieces[name], d = piece.roles[role]; if (!d) return null;
    const q = new Int16Array(bytes(d.pos).buffer), nq = new Int8Array(bytes(d.nor).buffer), idx = new Uint16Array(bytes(d.idx).buffer);
    const [mn, mx] = piece.bbox, n = q.length;
    const pos = new Float32Array(n), nor = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = i % 3; pos[i] = mn[a] + (q[i] + 32768) / 65535 * Math.max(1e-6, mx[a] - mn[a]); nor[i] = nq[i] / 127; }
    if (mirror) {
      for (let i = 0; i < n; i += 3) { pos[i] = -pos[i]; nor[i] = -nor[i]; }
      for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    }
    fam.cache.set(key, hit = {pos, nor, idx});
  }
  return hit;
}
function geometry(fam, name, role, mirror) {
  const a = arrays(fam, name, role, mirror); if (!a) return null;
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(a.pos, 3)).setAttribute('normal', new THREE.BufferAttribute(a.nor, 3)).setIndex(new THREE.BufferAttribute(a.idx, 1));
}

// Sway wrapper: re-pivot the merged piece and drive a cheap cloth swing per frame (no allocation).
function sway(sub, hint, phase) {
  const pivot = new THREE.Group(), pv = hint.pivot || [0, 0, 0], axis = new THREE.Vector3(...(hint.axis || [1, 0, 0])).normalize(), amp = hint.amp ?? .06, q = new THREE.Quaternion();
  pivot.position.fromArray(pv); pivot.name = sub.name;
  for (const m of [...sub.children]) {
    const g = m.geometry.clone(); g.translate(-pv[0], -pv[1], -pv[2]);
    const mesh = new THREE.Mesh(g, m.material); mesh.userData.dynamic = true; // out of the aura shell and the rigid batch
    pivot.add(mesh);
  }
  pivot.userData.dynamic = true;
  pivot.userData.update = (dt, t, o) => {
    dt = Math.max(dt, 1e-3);
    const e = o.parent.matrixWorld.elements, u = o.userData;
    if (u.px === undefined) { u.px = e[12]; u.py = e[13]; u.pz = e[14]; u.v = 0; }
    const fwd = ((e[12] - u.px) * e[8] + (e[13] - u.py) * e[9] + (e[14] - u.pz) * e[10]) / dt; // parent forward speed
    u.px = e[12]; u.py = e[13]; u.pz = e[14];
    u.v += (fwd - u.v) * Math.min(1, dt * 5);
    o.quaternion.copy(q.setFromAxisAngle(axis, Math.sin(t * 1.35 + phase) * amp * .6 - Math.max(-amp * 3, Math.min(amp * 3, u.v * .09))));
  };
  return pivot;
}

// Every piece of one part id, merged per piece, grouped by joint (insertion order = data order).
function assemble(fam, id, ctx) {
  const groups = {}; let phase = 0;
  for (const [name, piece] of Object.entries(fam.pieces)) {
    if (piece.part !== id) continue;
    const src = piece.mirrorOf || name, sub = new THREE.Group(); sub.name = name;
    for (const role of Object.keys(fam.pieces[src].roles)) {
      const g = geometry(fam, src, role, !!piece.mirrorOf);
      if (g) sub.add(new THREE.Mesh(g, ctx.mat[role] || ctx.mat.armor));
    }
    kit.merge(sub);
    (groups[piece.joint] ||= new THREE.Group()).add(piece.sway ? sway(sub, piece.sway, phase += 1.7) : sub);
  }
  return groups;
}

export function meshPart(fam, id, ctx, spec = {}) {
  const groups = assemble(fam, id, ctx), single = {h: 'head', w: 'handR'}[id[0]];
  if (single) groups[single] ||= new THREE.Group();
  if (id[0] === 'w' && spec.muzzle) {
    const mz = new THREE.Object3D(); mz.name = 'muzzle'; mz.position.fromArray(fam.anchors[spec.muzzle]); groups.handR.add(mz);
  }
  spec[id]?.(ctx, groups, fam.anchors);
  for (const g of Object.values(groups)) kit.finish(g, ctx);
  return single ? groups[single] : groups;
}

export function meshFamily(data, spec = {}) {
  const fam = {pieces: data.pieces, anchors: data.anchors || {}, cache: new Map()}, builders = {};
  for (const id of new Set(Object.values(fam.pieces).map(p => p.part))) { meshIds.add(id); builders[id] = ctx => meshPart(fam, id, ctx, spec); }
  return builders;
}
