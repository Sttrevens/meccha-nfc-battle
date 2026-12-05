// Heads attach to the `head` joint (the part builder returns one Group). Coordinates are local to that joint; faces point +Z.
// All three are mesh families (art/<family>/<family>.json through meshset.js): h1 horned Molten Kabuto, h2 sleek blade-antenna
// Thunder Helm, h3 twin-horn Twin-Blade Helm (read as different silhouettes at thumbnail size).
import thermal from './thermal.js';
import electric from './electric.js';
import venom from './venom.js';
export const heads={h1:thermal.h1,h2:electric.h2,h3:venom.h3};
