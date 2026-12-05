// Legs: pelvis on `hips`, thigh on `hip*`, shin on `knee*`, foot on `ankle*`. Ankle joint sits 0.16 above ground: every sole ends
// at local y=-0.16 exactly. Heroic read: strong thighs, shins nearly as tall as thighs, big feet that plant wide.
// l1 Molten Greaves, l2 Thunder Legs, l3 Blacksteel Greaves are mesh families (art/<family>/<family>.json through meshset.js).
import thermal from './thermal.js';
import electric from './electric.js';
import venom from './venom.js';
export const legs={l1:thermal.l1,l2:electric.l2,l3:venom.l3};
