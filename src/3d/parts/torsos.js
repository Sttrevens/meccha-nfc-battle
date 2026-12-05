// Torsos return {chest, backMount, shoulderL/R, elbowL/R (forearm), wristL/R, handL/R} groups (rig.js contract), built from the
// mesh families (art/<family>/<family>.json through meshset.js). t1 heavy slab pauldrons and horn spikes, t2 slim with swept
// blade wings and a ring reactor, t3 lion pauldrons, back vials, cape and a left-forearm launcher.
import thermal from './thermal.js';
import electric from './electric.js';
import venom from './venom.js';
export const torsos={t1:thermal.t1,t2:electric.t2,t3:venom.t3};
