// Sockets: how parts meet the body (contract: src/3d/SOCKETS.md). The table is MEASURED from each built part by
// `node tools/sockets.mjs --write`; humans change a part's geometry, never these numbers. Units are rig units, spaces are
// each part's own joint space (head: head joint; torso: chest joint; legs: hips joint). Head numbers are post-scale
// (the helm is authored larger and shrunk by `scale`, a real geometric property: helm height = HEAD_H after scaling).
//   head   {seat:{y,rx,rz} lowest helm rim, top: crown height without crest/horns, scale}
//   torso  {neck:{y,rx,rz} collar/gorget top ring, shoulder:{x,y,z,r} joint position + pauldron ball, waistY lowest ring, waist:{rx,rz}}
//   legs   {hip:{x,y,r}, beltY belt top, waist:{rx,rz}, length sole to hip joint, foot:{len,w}}
/* BEGIN GENERATED sockets (tools/sockets.mjs --write) */
export const SOCKETS={
 h1:{seat:{y:-0.226,rx:0.224,rz:0.143},top:0.234,scale:0.807},
 h2:{seat:{y:-0.147,rx:0.187,rz:0.149},top:0.313,scale:0.979},
 h3:{seat:{y:-0.074,rx:0.177,rz:0.169},top:0.386,scale:0.613},
 t1:{neck:{y:0.66,rx:0.236,rz:0.203},shoulder:{x:0.345,y:0.57,z:-0.029,r:0.241},waistY:-0.48,waist:{rx:0.272,rz:0.154}},
 t2:{neck:{y:0.44,rx:0.318,rz:0.202},shoulder:{x:0.318,y:0.44,z:-0.04,r:0.218},waistY:-0.62,waist:{rx:0.189,rz:0.152}},
 t3:{neck:{y:0.64,rx:0.331,rz:0.212},shoulder:{x:0.358,y:0.64,z:-0.044,r:0.172},waistY:-0.41,waist:{rx:0.281,rz:0.151}},
 l1:{hip:{x:0.169,y:0,r:0.186},beltY:0.1,waist:{rx:0.237,rz:0.16},length:1.82,foot:{len:0.455,w:0.298}},
 l2:{hip:{x:0.194,y:0,r:0.201},beltY:0.11,waist:{rx:0.138,rz:0.219},length:1.821,foot:{len:0.465,w:0.333}},
 l3:{hip:{x:0.216,y:0,r:0.235},beltY:0.16,waist:{rx:0.272,rz:0.23},length:1.82,foot:{len:0.479,w:0.371}}
};
/* END GENERATED */

// ---- Contract constants (typed by hand; everything else in this file is measured). Rig units; contract: src/3d/SOCKETS.md ----
// Visible joins that are not derived from geometry:
export const NECK_GAP=.1;      // SOCKETS.md "Solver": helm rim above the collar top plane (about .03 H); shows the chassis neck pistons, never more
export const WAIST_DROP=.05;   // SOCKETS.md "Solver": the torso's lowest ring sits this far below the hip joint plane; every leg belt top is above it, so the belt always swallows the waist block
// Targets the measurement (tools/sockets.mjs) and the helm scale are defined against:
export const HEAD_H=.46;       // SOCKETS.md "Proportion targets": helm height (crown ring minus seat ring) after scaling, .135 of H; scale = HEAD_H / measured height
export const FOOT_CLEAR=.02;   // SOCKETS.md "Legs": half of the minimum gap between the two feet; hip.x = foot half width + FOOT_CLEAR so the feet never collide
// Body-level fits applied by the rig:
export const WEAPON_FIT=.82;   // uniform shrink of every weapon about its grip (the grip stays at the palm); the slimmer V7 body would vanish behind full-size weapons
// Toon `fine` readability strength (toon.js: pixel-footprint filtered bands and halftone) by slot letter, applied to every mesh-family part
// (parts/meshset.js): dense Tripo-decimated meshes alias with the plain 3-band path; heads are small on screen, so they filter less aggressively.
export const FINE={h:.5,t:1,l:1,w:1};

// Solve joint offsets for a build. `dim` is the chassis table (rig.DIM). Missing parts fall back to the chassis defaults.
// Returns offsets relative to the parent joint chain used by rig.js: root -> hips -> waist -> chest -> neck -> head, shoulders from chest, hips from hips.
export function solve(build,dim){
 const H=SOCKETS[build.head],T=SOCKETS[build.torso],L=SOCKETS[build.legs];
 const hips=L?L.length:dim.hips;
 const chestFromHips=L&&T?Math.max(-T.waistY-WAIST_DROP,L.beltY-T.waistY-.2):dim.waist+dim.chest; // never leave a gap above the belt
 const neck=T?T.neck.y:dim.neck;
 const head=H?NECK_GAP-H.seat.y:dim.head;
 return {
  hips,waist:dim.waist,chest:chestFromHips-dim.waist,neck,head,
  headScale:H?H.scale:1,headSeat:H?H.seat.y:-.3,headTop:H?H.top:.3,
  shoulder:T?{x:T.shoulder.x,y:T.shoulder.y,z:T.shoulder.z}:{x:dim.shoulderX,y:dim.shoulderY,z:0},
  hipX:L?L.hip.x:dim.hipX
 };
}
