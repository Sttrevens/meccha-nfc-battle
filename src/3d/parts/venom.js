// VENOM BLADE (h3 Twin-Blade Helm, t3 Toxin Plate, l3 Blacksteel Greaves, w3 Venom Cleaver): art/venom/venom.json through meshset.js.
// The data is already fitted to the V7 rig (art/venom/bake_fit.mjs). Unique here: the tier-2 showcase, bubbling vials and poison
// wisps off the cape (t3), poison mist drifting along the blade (w3). Cape and banner sway comes from the data (`sway`).
import DATA from '../../../art/venom/venom.json';
import {meshFamily} from './meshset.js';
import {particles} from '../kit.js';

const A = DATA.anchors;
export default meshFamily(DATA, {
  muzzle: 'cleaverMuzzle',
  t3(ctx, g) {
    if (ctx.tier !== 2 || !g.backMount) return;
    const spots = [], [mn, mx] = DATA.pieces.cape.bbox;
    for (const [x, y, z] of A.vials) for (let i = 0; i < 3; i++) spots.push([x, y - .14, z, i * .37 + x, .3, .032, .85, .014]);
    for (let i = 0; i < 4; i++) spots.push([mn[0] + (i + .5) / 4 * (mx[0] - mn[0]), mn[1] + .05, (mn[2] + mx[2]) / 2, i * .61, .85, .05, .17, .07]);
    g.backMount.add(particles(spots, ctx.mat.glow.uniforms.base.value));
  },
  w3(ctx, g) {
    if (ctx.tier !== 2) return;
    const tip = A.cleaverMuzzle, spots = [];
    for (let i = 0; i < 6; i++) { const f = (i + 1) / 7; spots.push([tip[0] * f, .04 + tip[1] * f, .3 + (tip[2] - .3) * f, i * .53, .14, .045, .3, .045]); }
    g.handR.add(particles(spots, ctx.mat.glow.uniforms.base.value));
  }
});
