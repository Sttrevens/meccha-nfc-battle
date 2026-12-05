// ELECTRIC / THUNDER (h2 Thunder Helm, t2 Thunder Plate, l2 Thunder Legs, w2 Shock Hammer): art/electric/electric.json through meshset.js
// (the Blender recipes bake the V7 rig dimensions). Procedural on top of the data: abdomen, gorget, swept back wings, wrist rings
// and the hammer grip bar; tier 2 adds the counter-rotating reactor rings and arcs between the wing fins (t2) and hammer arcs (w2).
import {Group} from 'three';
import DATA from '../../../art/electric/electric.json';
import {meshFamily} from './meshset.js';

const A = DATA.anchors, M = Math.PI;
export default meshFamily(DATA, {
  muzzle: 'hammerMuzzle',
  t2(ctx, o) {
    const {kit: k, mat: m} = ctx;
    for (const j of ['chest', 'backMount', 'wristL', 'wristR']) o[j] ||= new Group();
    const ch = o.chest, bm = o.backMount;
    // abdomen + waist glow slit (long enough that the hip line meets the V7 chest height)
    ch.add(k.scaled([.9, 1, .8], k.at(k.box(.5, .38, .44, m.armor2), 0, -.32, -.02), k.at(k.box(.42, .12, .38, m.armor), 0, -.56, -.01), k.at(k.box(.36, .045, .34, m.glow, {bevel: 0}), 0, -.13, .02)));
    // gorget: short navy collar sleeve with a cyan rim ring, so the neck ring (helm seat) sits just above the shoulder line
    ch.add(k.at(k.cyl(.19, .22, .1, 10, m.armor2), 0, .39, -.04), k.at(k.cyl(.2, .2, .022, 10, m.trim), 0, .436, -.04));
    // swept back wings
    bm.add(k.scaled([.8, .8, .8], k.at(k.box(.46, .36, .15, m.armor2), 0, .14, .14)));
    for (const s of [-1, 1]) bm.add(k.scaled([.8, .8, .8], k.at(k.fin(1.35, .38, .09, m.armor2), s * .17, .1, -.03, -.15, 0, -s * .5),
      k.at(k.fin(1.05, .24, .08, m.armor), s * .21, .08, -.02, -.15, 0, -s * .74), k.at(k.fin(.62, .16, .07, m.armor2), s * .13, .06, 0, -.1, 0, -s * .26),
      k.at(k.fin(.8, .05, .12, m.glow), s * .18, .12, .03, -.15, 0, -s * .5), k.at(k.box(.05, .3, .05, m.trim, {bevel: 0}), s * .3, .16, -.04, 0, 0, -s * .5)));
    o.wristL.add(k.cyl(.1, .1, .11, 10, m.trim)); o.wristR.add(k.cyl(.1, .1, .11, 10, m.trim));
    if (ctx.tier !== 2) return;
    const rc = A.reactor, rs = A.reactorScale, spin = new Group(), inner = new Group();
    spin.position.set(rc[0], rc[1], rc[2]); spin.scale.setScalar(rs); spin.add(k.ring(.28, .017, m.glow));
    for (let i = 0; i < 4; i++) { const a = i * M / 2 + M / 4; spin.add(k.at(k.box(.08, .045, .034, m.armor2, {bevel: 0}), Math.cos(a) * .28, Math.sin(a) * .28, 0)); }
    spin.userData.dynamic = true; spin.userData.spin = -1.6; ch.add(spin);
    inner.position.set(rc[0], rc[1], rc[2] - .01); inner.scale.setScalar(rs);
    inner.add(k.at(k.box(.17, .032, .02, m.glow, {bevel: 0}), 0, .09, 0), k.at(k.box(.17, .032, .02, m.glow, {bevel: 0}), 0, -.09, 0));
    inner.userData.dynamic = true; inner.userData.spin = .95; ch.add(inner);
    const zig = [[-.07, 0], [.09, .18], [0, .27], [.12, .51], [-.03, .75], [-.13, .45], [-.03, .36], [-.15, .12]];
    for (let i = 0; i < 4; i++) {
      const arc = k.at(k.plate(zig, .018, m.glow), (ctx.rng() - .5) * .3, .42 + i * .21, -.05, (ctx.rng() - .5) * .3, 0, (i % 2 ? 1 : -1) * (M * .85 + ctx.rng() * .3));
      arc.userData.dynamic = true; arc.userData.phase = ctx.rng() * M * 2; arc.userData.update = k.flicker(-.4, .85, .35);
      bm.add(k.scaled([.8, .8, .8], arc));
    }
  },
  // w2: the recipe bakes haft + head in grip space; the grip bar stays in the fist and cyan arcs jump over the glowing head windows
  // (anchors.hammerHead = [head centre z, half thickness]).
  w2(ctx, o) {
    const {kit: k, mat: m} = ctx, g = o.handR, [hz, hx] = A.hammerHead;
    g.add(k.at(k.wpGrip(m, {top: .1, bottom: -.3}), 0, 0, -.02));
    k.dyn(g, [[1, .05], [-1, -.1]].map(([sx, yy]) => k.at(k.arc(.62, .3, .026, m.glow), sx * (hx + .018), yy, hz, 0, sx * M / 2, M / 2)), {phase: ctx.rng() * 6, update: k.flicker()});
  }
});
