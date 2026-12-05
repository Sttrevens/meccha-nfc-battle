#!/usr/bin/env python3
"""ELECTRIC t2 Thunder Plate from Tripo text_to_model (tripo/t2_text) + server-side decimate (tripo/t2_text_lp, 7k faces).

Pieces: chest (chest joint; ring-reactor chest + navy collar) and pauldronL/R (shoulderL/R; the left is cut from the
Tripo mesh, the right is its exact mirror). The Tripo mesh is only oriented, scaled, cut at x=+-.265 (cap), capped and
classified: no decimation. The abdomen, back wings, arms and every tier effect stay procedural (src/3d/parts/electric.js).
Anchor `reactor` = centre of the glowing ring on the chest front (tier-2 counter-rotating rings are placed on it).
Run:  blender --background --factory-startup --python art/electric/build_torso.py   then python3 art/merge_family.py electric
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import ezlib as E

HERE = E.HERE
SRC = os.path.join(HERE, "tripo", "t2_text_lp", "source.glb")
FRAG = os.path.join(HERE, "pieces", "torso.json")
X_SPLIT = 0.265
CS = (1.2, 1.2, 1.05)          # chest scale (x, y, z)
C_OFF = (0.0, 0.07, 0.02)      # chest offset after scaling
PS = (1.45, 0.8, 1.4)          # pauldron scale
P_IN = -0.09                   # pauldron inboard edge in shoulder-local x (overlaps the chest side a little)
P_TOP = 0.10                   # pauldron top in shoulder-local y


def main():
    s = E.load_glb(SRC, front="+x", left="+y")
    E.describe(s, "torso raw")
    cen = s.cen
    # chest: |x| < X_SPLIT, both sides in one piece (cut planes with caps)
    chest_sp, chest_cap = E.cut_region(s, [((X_SPLIT, 0, 0), (-1, 0, 0)), ((-X_SPLIT, 0, 0), (1, 0, 0))])
    paul_sp, paul_cap = E.cut_region(s, [((X_SPLIT, 0, 0), (1, 0, 0))])
    # chest to game
    Vc = E.xf(chest_sp.V, CS, (0, 0, 0), C_OFF)
    rc = E.regularise(E.pick_roles(chest_sp.F), E.adjacency(chest_sp.T))
    rc[chest_cap > 0.5] = E.RIDX["dark"]
    # reactor centre from the glowing ring on the chest front
    ctr = chest_sp.cen
    g = (E.pick_roles(chest_sp.F) == E.RIDX["glow"]) & (ctr[:, 2] > 0.1) & (np.abs(ctr[:, 0]) < 0.14)
    rx = np.array([0.0, float(np.median(ctr[g, 1])) * CS[1] + C_OFF[1], float(np.percentile(chest_sp.V[chest_sp.T[g]].reshape(-1, 3)[:, 2], 90)) * CS[2] + C_OFF[2] + 0.015]) if g.any() else np.array([0, 0.23, 0.26])
    rrad = float(np.ptp(chest_sp.V[chest_sp.T[g]].reshape(-1, 3)[:, 1]) / 2 * CS[1]) if g.any() else 0.12
    print("reactor centre", rx.round(3), "ring radius ~%.3f" % rrad)
    # pauldron (left) to shoulder-local
    top = paul_sp.V[:, 1].max()
    Vp = np.stack([(paul_sp.V[:, 0] - X_SPLIT) * PS[0] + P_IN, (paul_sp.V[:, 1] - top) * PS[1] + P_TOP, paul_sp.V[:, 2] * PS[2]], 1)
    rp = E.regularise(E.pick_roles(paul_sp.F), E.adjacency(paul_sp.T))
    rp[paul_cap > 0.5] = E.RIDX["dark"]
    VR, TR = E.mirror_arrays(Vp, paul_sp.T)
    pieces = {"chest": (Vc, chest_sp.T, rc), "pauldronL": (Vp, paul_sp.T, rp), "pauldronR": (VR, TR, rp)}
    meta = {"chest": {"part": "t2", "joint": "chest"}, "pauldronL": {"part": "t2", "joint": "shoulderL"}, "pauldronR": {"part": "t2", "joint": "shoulderR"}}
    # the tier-2 spinning ring is larger than the Tripo ring (radius ~.15 vs ~.09) and floats .03 in front so it reads as its own part
    anchors = {"reactor": [round(float(rx[0]), 4), round(float(rx[1]), 4), round(float(rx[2]) + 0.03, 4)], "reactorScale": 0.54}
    E.write_fragment(FRAG, pieces, meta, anchors)
    if os.environ.get("SHEET"):
        parts = [(Vc, chest_sp.T, rc), (Vp + np.array([0.34, 0.42, 0]), paul_sp.T, rp), (VR + np.array([-0.34, 0.42, 0]), TR, rp)]
        E.render_sheet(parts, os.environ["SHEET"], views=("front", "quarter", "side", "back"), res=420)


main()
