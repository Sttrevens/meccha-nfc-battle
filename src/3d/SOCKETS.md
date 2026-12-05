# Sockets: how parts fit the body (binding contract)

Problem this fixes: head height, neck length, shoulder width and leg length used to be global constants (`DIM`) that every part was supposed to respect implicitly. Parts were modelled against different assumptions (a tall boxy torso swallows the head, a tall gorget leaves a long neck), so any one constant was wrong for some pairing, and fixes became per-part fit tables. Mix-and-match is the core of the game, so the fit must hold by construction for every combination.

## Principle
The body is a chain of rigid parts. Two neighbouring parts meet at a **socket**: a small frame (position, half-width, optional depth) that each side declares in its own local coordinates. The rig does not guess lengths: it places each joint so that the two sockets coincide (plus a fixed visual gap). Lengths that depend on parts (neck, torso height, leg length) are therefore **derived**, never constants.

## Units
Everything is expressed in rig units, and every ratio target is a fraction of the body height H = ground to the top of the head excluding horns, antennas and crests, measured with the same camera for every set.

## Sockets (declared per part, in that part's own joint space)
- Head: `seat = {y, rx, rz}`: the plane of the lowest rim of the helm, relative to the head joint origin (negative y), and its half width/depth; `top`: height of the highest point without horns/crests.
- Torso: `neck = {y, rx, rz}`: the top plane of the collar/gorget opening relative to the chest joint; `shoulder = {x, y, z, r}`: the shoulder socket centre and the radius of the ball it covers (left; right mirrored); `waist = {rx, rz}`: width at the lower edge; `waistY`: lower edge relative to the chest joint.
- Legs: `hip = {x, y, r}`: hip socket (left; right mirrored); `waist = {rx, rz}`: width of the belt top; `length`: ground to the hip socket (derived from the thigh + shin + foot geometry); `foot = {len, w}`.
- Arms/hands: chassis bones, identical for every family (`upperArm`, `forearm`, `hand` in rig units); a part's sleeves, cups and gauntlets must wrap those bones; the weapon declares only its `grip` frame.

## Solver (rig)
- `hips.y = legs.length`
- `chest.y = hips.y + waistGap`, with the torso's `waistY` aligned to the leg belt top.
- `head.y = chest.y + torso.neck.y - head.seat.y + NECK_GAP`, where `NECK_GAP` is the single visible gap (about 0.03 H; it shows chassis neck pistons, never more).
- `shoulderL/R` come from the torso's shoulder sockets; `hipL/R` from the legs' hip sockets; arm joints from the chassis bone lengths.
- If widths disagree at a socket (head `seat.rx` vs `neck.rx`), the larger rim must overlap the smaller by at least 20 percent of the smaller so no gap or step reads as a mistake.

## Proportion targets (assembled figure, as fractions of H)
Head (without horns) 0.125-0.14; neck gap 0.01-0.05; shoulder span including pauldrons 0.30-0.36; chest (hip line to shoulder line) 0.28-0.30; waist width at most 0.6 of the shoulder span; hip joint height 0.50-0.54; foot length 0.13-0.15; arm length (shoulder joint to fingertips) 0.38-0.42.

## Authoring rule
Each part declares its sockets in a table (`SOCKETS` in `src/3d/sockets.js`), but the numbers are **measured**, not typed: `tools/sockets.mjs --write` builds every part, finds the rim planes and socket centres from its geometry and writes the table; a human may only adjust a part's geometry, never the table. Mesh-family pieces (art/<family>/<family>.json) are fitted to the rig in their data (Blender recipes, plus `art/venom/bake_fit.mjs` for Venom), never at runtime.

## Conformance check
`tools/conformance.mjs` assembles every combination of head x torso x legs (3 x 3 x 3 = 27, plus weapons for grip alignment) with the real rig and measures the ratios above from renders and geometry. It fails when any ratio is outside its range, when the head overlaps the torso by more than the allowed amount, when there is a visible gap at a socket larger than `NECK_GAP`, or when the chassis shows at a socket. The check must pass before any new part or family is accepted.

## Implementation notes (as built)
- `src/3d/sockets.js`: `SOCKETS` (generated block), the typed contract constants each with a physical comment (`NECK_GAP` = .1, about .03 H; `WAIST_DROP` = .05, the torso's lowest ring sits that far below the hip joint plane and every belt top is above it, so the chassis waist never shows; `HEAD_H` = .46; `FOOT_CLEAR` = .02; `WEAPON_FIT` = .82; `FINE`), and `solve(build, DIM)`. rig.js holds no socket numbers of its own.
- Head table values are post-scale: the helm is authored larger and shrunk by a measured `scale` so that helm height (top ring minus seat ring) is `HEAD_H` = .46 (.135 H); this replaces the old `HEAD_FIT` table. `WEAPON_FIT` stays (uniform .82 about the grip).
- `tools/sockets.mjs` measures in node from the real builders (tier 0; the Venom data is already baked to the rig). `tools/geom.mjs` holds the shared section/ring helpers, also used by `tools/conformance.mjs`, so a socket has one definition everywhere.
- Conformance also checks: rim width ratio (narrower rim at least .5 of the wider), chassis hidden at the neck (gap in .01-.05 H, no helm/collar overlap), waist (torso bottom ring never above the belt top), shoulder ball inside the pauldron box, hip ball inside the pelvis/thigh box, soles on the ground (+-.03), and the weapon grip passing through the fist for all nine weapons.
- Geometry was adjusted where a part could not meet the targets (t2 abdomen longer, l1/l2/l3 feet shorter, Venom chest block taller/narrower, Venom collar shorter, Venom hands larger); each of these is a change of the part's geometry, followed by `--write`.
