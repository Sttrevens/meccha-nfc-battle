#!/usr/bin/env python3
"""ELECTRIC w2 Shock Hammer from Tripo text_to_model (tripo/w2_text) + server-side decimate (tripo/w2_text_lp2, face_limit 2000 -> about 3k tris).

One piece (part w2, joint handR). Import frame: haft along Y, head tall along Z, broad octagon faces on +-X. Game frame:
forward (+Z) along the haft with the head at the far end, head tall along Y, broad cyan faces looking sideways (+-X) so the
glowing windows face the battle camera. Grip: the procedural grip bar of the old hammer stays at the origin (palm); the haft
passes through it, so tools/conformance.mjs finds the weapon inside the fist. No decimation. Run:
  blender --background --factory-startup --python art/electric/build_weapon.py   then python3 art/merge_family.py electric
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import ezlib as E

HERE = E.HERE
SRC = os.path.join(HERE, "tripo", "w2_text_lp2", "source.glb")
FRAG = os.path.join(HERE, "pieces", "weapon.json")
S = float(os.environ.get("HAMMER_S", "1.9"))
Z_GRIP = -0.25   # raw z (after orientation) of the palm


def main():
    s = E.load_glb(SRC, front="+y", left="-x")
    E.describe(s, "hammer raw")
    V = s.V
    V2 = np.stack([V[:, 0] * S, V[:, 1] * S, (V[:, 2] - Z_GRIP) * S], 1)
    role = E.regularise(E.pick_roles(s.F), E.adjacency(s.T))
    zmax = float(V2[:, 2].max())
    # head slab: the tall part; its z range from where the section height jumps
    P = V2[s.T]
    cen = P.mean(1)
    tall = (np.abs(cen[:, 1]) > 0.18)
    hz = float(np.median(cen[tall, 2])) if tall.any() else zmax - 0.2
    hx = float(np.percentile(np.abs(V2[:, 0]), 98))
    print("zmax %.3f head centre z %.3f half-thickness %.3f" % (zmax, hz, hx))
    anchors = {"hammerMuzzle": [0.0, 0.0, round(zmax, 4)], "hammerHead": [round(hz, 4), round(hx, 4)]}
    E.write_fragment(FRAG, {"hammer": (V2, s.T, role)}, {"hammer": {"part": "w2", "joint": "handR"}}, anchors)
    if os.environ.get("SHEET"):
        E.render_sheet([(V2, s.T, role)], os.environ["SHEET"], views=("front", "quarter", "side", "top"), res=420)


main()
