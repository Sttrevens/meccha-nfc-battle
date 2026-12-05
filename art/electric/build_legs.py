#!/usr/bin/env python3
"""ELECTRIC l2 Thunder Legs from Tripo text_to_model (tripo/l2_text) + server-side decimate (tripo/l2_text_lp6, face_limit 6000).

One Tripo pair of legs is split with planes into: belt (hips), thighL/R (hipL/R), shinL/R incl. knee cap (kneeL/R) and
bootL/R (ankleL/R). The Tripo mesh is never decimated: it is only oriented, re-proportioned with a piecewise linear height
map (so the raw hip / knee / ankle land exactly on the rig joints), sheared straight, scaled, cut, capped and classified.
The right leg is the exact mirror of the left. hipX is derived like tools/sockets.mjs does (boot half width + .02).
Run:  blender --background --factory-startup --python art/electric/build_legs.py   then python3 art/merge_family.py electric
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import ezlib as E

HERE = E.HERE
SRC = os.path.join(HERE, "tripo", "l2_text_lp6", "source.glb")
FRAG = os.path.join(HERE, "pieces", "legs.json")

# raw (Tripo) anchors measured on the left leg (x>0), game axes (+X left, +Y up, +Z front)
Y_SOLE, Y_ANKLE_CUT, Y_ANKLE, Y_KNEE, Y_KNEE_CUT, Y_HIP, Y_TOP = -0.489, -0.395, -0.40, -0.015, 0.03, 0.30, 0.486
HEIGHT_MAP = [(-0.50, -0.018), (-0.489, 0.0), (-0.40, 0.16), (-0.015, 0.99), (0.30, 1.82), (0.486, 1.94), (0.50, 1.949)]
XAXIS = [(-0.50, 0.236), (-0.489, 0.235), (-0.40, 0.215), (-0.015, 0.165), (0.30, 0.17), (0.50, 0.17)]
Z0 = -0.015
SX, SZ, KB = float(os.environ.get("LEG_SX", "1.7")), float(os.environ.get("LEG_SZ", "1.9")), float(os.environ.get("LEG_KB", "1.3"))
HIPS_Y, KNEE_Y, ANKLE_Y = 1.82, 0.99, 0.16
AXIS_RAW = 0.17


def fy(y):
    return np.interp(y, [a for a, _ in HEIGHT_MAP], [b for _, b in HEIGHT_MAP])


def xa(y):
    return np.interp(y, [a for a, _ in XAXIS], [b for _, b in XAXIS])


def kb(y):  # boots flare a little: 1.0 at the ankle cut, KB at the sole
    return np.interp(y, [-0.489, -0.43, -0.36], [KB, KB, 1.0])


def kz(y):  # boots are a touch shorter front to back (foot length stays within .13-.15 H)
    return np.interp(y, [-0.489, -0.43, -0.36], [0.9, 0.9, 1.0])


def to_local(V, joint_y, kind, hipx=None):
    y = V[:, 1]
    if kind == "belt":
        x = V[:, 0] * (hipx / AXIS_RAW)
    else:
        x = (V[:, 0] - xa(y)) * SX * (kb(y) if kind in ("boot", "shin") else 1.0)
    return np.stack([x, fy(y) - joint_y, (V[:, 2] - Z0) * SZ * (kz(y) if kind in ('boot', 'shin') else 1.0)], 1)


def mirror(V, T, R):
    V2, T2 = E.mirror_arrays(V, T)
    return V2, T2, R


def piece(sp, cap, kind, joint_y, hipx=None):
    V = to_local(sp.V, joint_y, kind, hipx)
    role = E.regularise(E.pick_roles(sp.F), E.adjacency(sp.T))
    role[cap > 0.5] = E.RIDX["dark"]
    return V, sp.T, role


def main():
    s = E.load_glb(SRC, front="+x", left="+y")
    E.describe(s, "legs raw")
    cen = s.cen
    L = cen[:, 0] > 0.0
    up, down, xp = (0, 1, 0), (0, -1, 0), (1, 0, 0)
    boot_sp, boot_cap = E.cut_region(s, [((0, Y_ANKLE_CUT, 0), down)], region=L)
    shin_sp, shin_cap = E.cut_region(s, [((0, Y_ANKLE_CUT, 0), up), ((0, Y_KNEE_CUT, 0), down)], region=L)
    thigh_sp, thigh_cap = E.cut_region(s, [((0, Y_KNEE_CUT, 0), up), ((0, Y_HIP, 0), down)], region=L)
    belt_sp, belt_cap = E.cut_region(s, [((0, Y_HIP, 0), up), ((0, 0, 0), xp, False)])
    boot = piece(boot_sp, boot_cap, "boot", ANKLE_Y)
    hipx = float(max(abs(boot[0][:, 0].min()), abs(boot[0][:, 0].max())) + 0.02)
    print("boot half width %.3f -> hipX %.3f" % (hipx - 0.02, hipx))
    shin = piece(shin_sp, shin_cap, "shin", KNEE_Y)
    thigh = piece(thigh_sp, thigh_cap, "thigh", HIPS_Y)
    beltL = piece(belt_sp, belt_cap, "belt", HIPS_Y, hipx)
    belt = E.cat_parts([beltL, mirror(*beltL)])
    pieces = {"belt": belt, "thighL": thigh, "thighR": mirror(*thigh), "shinL": shin, "shinR": mirror(*shin), "bootL": boot, "bootR": mirror(*boot)}
    meta = {"belt": {"part": "l2", "joint": "hips"}, "thighL": {"part": "l2", "joint": "hipL"}, "thighR": {"part": "l2", "joint": "hipR"},
            "shinL": {"part": "l2", "joint": "kneeL"}, "shinR": {"part": "l2", "joint": "kneeR"},
            "bootL": {"part": "l2", "joint": "ankleL"}, "bootR": {"part": "l2", "joint": "ankleR"}}
    E.write_fragment(FRAG, pieces, meta)
    if os.environ.get("SHEET"):  # assembled preview: pieces shifted to world joint positions
        parts = []
        for nm, (V, T, R) in pieces.items():
            side = 1 if nm.endswith("L") else -1 if nm.endswith("R") else 0
            jy = {"belt": HIPS_Y, "thighL": HIPS_Y, "thighR": HIPS_Y, "shinL": KNEE_Y, "shinR": KNEE_Y, "bootL": ANKLE_Y, "bootR": ANKLE_Y}[nm]
            parts.append((V + np.array([side * hipx, jy, 0.0]), T, R))
        E.render_sheet(parts, os.environ["SHEET"], views=("front", "quarter", "side", "back"), res=420)


main()
