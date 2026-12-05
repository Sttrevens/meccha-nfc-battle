#!/usr/bin/env python3
"""ELECTRIC t2 arms from Tripo text_to_model (tripo/a2_text) + server-side decimate (tripo/a2_text_lp3, face_limit 900).

One Tripo arm (shoulder cap, yellow upper arm, round elbow guard with a cyan core, forearm gauntlet with a cyan strip,
closed fist) is cut at the elbow guard top and at the wrist into upperArm (shoulder joint), forearm + elbow guard (elbow
joint) and fist (hand joint), re-proportioned with a piecewise height map onto the rig bones (upper arm .50, forearm .46,
hand .10), and mirrored for the other side. No decimation. ARM_FLIP=1 turns the arm 180 degrees about the vertical.
Run:  blender --background --factory-startup --python art/electric/build_arms.py   then python3 art/merge_family.py electric
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import ezlib as E

HERE = E.HERE
SRC = os.path.join(HERE, "tripo", "a2_text_lp3", "source.glb")
FRAG = os.path.join(HERE, "pieces", "arms.json")
FLIP = os.environ.get("ARM_FLIP", "0") == "1"
Y_ELBOW, Y_ELBOW_TOP, Y_WRIST = 0.03, 0.12, -0.37
SXZ = float(os.environ.get("ARM_SXZ", "1.75"))
FIST_K = float(os.environ.get("FIST_K", "2.0"))      # fist width / depth scale
FIST_KY = float(os.environ.get("FIST_KY", "3.0"))    # fist length scale: the fingertips reach .39 H from the shoulder socket (conformance arm range .38-.42)
XC, ZC = -0.005, 0.025


def main():
    s = E.load_glb(SRC, front="+x", left="+y", yaw_deg=180.0 if FLIP else 0.0)
    E.describe(s, "arm raw")
    cen = s.cen
    up, down = (0, 1, 0), (0, -1, 0)
    ua_sp, ua_cap = E.cut_region(s, [((0, Y_ELBOW_TOP, 0), up)])
    fa_sp, fa_cap = E.cut_region(s, [((0, Y_ELBOW_TOP, 0), down), ((0, Y_WRIST, 0), up)])
    hd_sp, hd_cap = E.cut_region(s, [((0, Y_WRIST, 0), down)])

    def conv(sp, cap, y_fn, kxz):
        V = sp.V
        out = np.stack([(V[:, 0] - XC) * kxz, y_fn(V[:, 1]), (V[:, 2] - ZC) * kxz], 1)
        role = E.regularise(E.pick_roles(sp.F), E.adjacency(sp.T))
        role[cap > 0.5] = E.RIDX["dark"]
        return out, sp.T, role

    ua = conv(ua_sp, ua_cap, lambda y: (y - Y_ELBOW_TOP) * 1.35 - 0.40, SXZ)
    fa = conv(fa_sp, fa_cap, lambda y: (y - Y_ELBOW) * 1.15, SXZ)
    hd = conv(hd_sp, hd_cap, lambda y: (y - Y_WRIST) * FIST_KY + 0.09, FIST_K)

    def mir(p):
        V2, T2 = E.mirror_arrays(p[0], p[1])
        return V2, T2, p[2]
    pieces = {"upperArmL": ua, "upperArmR": mir(ua), "forearmL": fa, "forearmR": mir(fa), "handL": hd, "handR": mir(hd)}
    meta = {"upperArmL": {"part": "t2", "joint": "shoulderL"}, "upperArmR": {"part": "t2", "joint": "shoulderR"},
            "forearmL": {"part": "t2", "joint": "elbowL"}, "forearmR": {"part": "t2", "joint": "elbowR"},
            "handL": {"part": "t2", "joint": "handL"}, "handR": {"part": "t2", "joint": "handR"}}
    E.write_fragment(FRAG, pieces, meta)
    if os.environ.get("SHEET"):
        parts = [(ua[0], ua[1], ua[2]), (fa[0] + np.array([0, -0.5, 0]), fa[1], fa[2]), (hd[0] + np.array([0, -0.5 - 0.46 - 0.1, 0]), hd[1], hd[2])]
        E.render_sheet(parts, os.environ["SHEET"], views=("front", "quarter", "side", "back"), res=420)


main()
