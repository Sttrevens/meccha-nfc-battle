// THERMAL / MOLTEN (h1 Molten Kabuto, t1 Molten Plate, l1 Molten Greaves, w1 Plasma Cutter): art/thermal/thermal.json through meshset.js.
// Procedural on top of the data: the family arms of t1 (upper-arm guard, forearm, wrist, fist) and the w1 grip, collar and cable.
// Unique here: w1 tier 2 grows the blade about its root by 1.12 and streams plasma ribbons off the edge.
import {Group} from 'three';
import DATA from '../../../art/thermal/thermal.json';
import {meshFamily} from './meshset.js';

const A = DATA.anchors, M = Math.PI;
// Articulated fist: palm block + 4 knuckle fingers + thumb. Grip stays at the group origin.
function fist(k, m, s, c) {
  const g = new Group(), w = .1 * c;
  g.add(k.at(k.box(.4 * c, .3 * c, .36 * c, m.steel, {bevel: .045}), 0, -.08 * c, 0), k.at(k.box(.42 * c, .12 * c, .3 * c, m.armor2), 0, -.02 * c, -.02 * c));
  for (let i = 0; i < 4; i++) g.add(k.at(k.box(w - .015, .16 * c, .15 * c, m.steel, {bevel: .02}), (i - 1.5) * w, -.26 * c, .1 * c));
  g.add(k.at(k.box(.42 * c, .07 * c, .16 * c, m.armor2, {bevel: .02}), 0, -.18 * c, .12 * c), k.at(k.box(.09 * c, .18 * c, .16 * c, m.steel, {bevel: .02}), s * .21 * c, -.12 * c, .06 * c, 0, 0, -s * .3));
  return g;
}
export default meshFamily(DATA, {
  muzzle: 'bladeTip',
  t1(ctx, o) {
    const {kit: k, mat: m} = ctx;
    for (const s of [-1, 1]) {
      const n = s === 1 ? 'L' : 'R', sh = o['shoulder' + n], fo = new Group(), wr = new Group(), ha = new Group();
      sh.add(k.at(k.box(.27, .44, .3, m.armor2, {bevel: .04}), 0, -.27, 0), k.at(k.bolt(m.steel), s * .2, .04, .13)); // upper arm armour
      fo.add(k.scaled([.62, .86, .66], k.at(k.box(.5, .54, .54, m.armor, {bevel: .05}), 0, -.27, .02), k.at(k.box(.26, .3, .05, m.panel), 0, -.26, .31),
        k.at(k.box(.4, .12, .46, m.armor2, {bevel: .03}), 0, -.06, .02), k.at(k.cyl(.045, .045, .15, 8, m.glow), -s * .26, -.32, 0, 0, 0, M / 2),
        k.at(k.bolt(m.steel), -.17, -.13, .31), k.at(k.bolt(m.steel), .17, -.13, .31)), k.at(k.cyl(.05, .05, .1, 8, m.steel), s * .18, -.17, 0, 0, 0, M / 2));
      wr.add(k.cyl(.11, .12, .12, 10, m.trim)); ha.add(fist(k, m, s, .92));
      o['elbow' + n] = fo; o['wrist' + n] = wr; o['hand' + n] = ha;
    }
    o.backMount ||= new Group();
  },
  // Procedural pistol grip + collar (grip at the origin, blade forward +Z); the data holds the guard and the blade.
  w1(ctx, o) {
    const {kit: k, mat: m} = ctx, g = o.handR, grow = ctx.tier === 2 ? 1.12 : 1, root = A.bladeRoot, tip = A.bladeTip, L = (tip[2] - root[2]) * grow;
    g.add(k.wpGrip(m, {trigger: true}), k.at(k.box(.22, .2, .34, m.armor2), 0, .1, .34), k.at(k.box(.24, .06, .36, m.dark, {bevel: .015}), 0, .1, .34), // grip, collar + seam
      k.wpCable([[.07, -.3, .02], [.16, -.05, .14], [.13, .08, .3]], .018, m.dark));
    const blade = g.getObjectByName('blade'); blade.position.fromArray(root); blade.scale.z = grow;
    g.getObjectByName('muzzle').position.z = root[2] + L;
    if (ctx.tier === 2) { // ribbons streaming off the blade edge (one merged pulsing mesh)
      const shape = [[0, 0], [.1, .2], [.03, .42], [.13, .68], [.05, 1], [-.06, .76], [-.02, .44], [-.09, .18]];
      k.dyn(g, [-1, 1].flatMap(s => [.5, .78].map(zz => k.at(k.plate(shape, .03, m.glow), -.2 + Math.abs(zz - .6) * .1, root[1] - .04, root[2] + L * zz, M / 2, s < 0 ? M : 0, -.28))), {pulse: true});
    }
    g.scale.setScalar(.92);
  }
});
