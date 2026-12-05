#!/usr/bin/env python3
"""THERMAL l1 MOLTEN GREAVES: Tripo text-to-model legs (job l1_c, long-leg prompt in tripo_thermal.py; l1_b was the first
generation, rejected for stumpy proportions) after Tripo's own mesh_decimate (l1_c_lp). Never decimated here.
Steps: orient (front +X -> +Z), scale so sole..hip joint = the rig leg (hips 1.82), split with planes + flat caps into
belt (hips: waist + kusazuri tassets), thigh (knee guard stays on the thigh), shin, boot; the left leg is mirrored to
the right so the pair is exactly symmetric; each leg is centred on its joint axis (the feet set the hip spacing in the rig);
roles from the baked texture (+ spatial smoothing); small glow heel thrusters; export.

Run:  ~/.local/bin/blender --background --factory-startup --python art/thermal/build_legs.py
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tlib

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, os.environ.get("L1_SRC", "tripo/l1_c_lp/source.glb"))
OUT = os.path.join(HERE, "pieces", "legs.json")
S = float(os.environ.get("L1_S", 1.98))            # uniform scale: model height .98 -> sole..belt top
SOLE, KNEE, ANKLE = -1.82, -0.83, -1.66           # rig joint heights relative to the hips joint
BELT_CUT = float(os.environ.get("L1_BELT", -0.42))  # belt (tassets) owns everything above this
THIGH_TOP_OVERLAP = 0.12                           # thigh extends this far up into the tassets
KNEE_CUT = float(os.environ.get("L1_KNEE", -0.99))   # below the knee guard
BOOT_CUT = -1.60                                   # boot starts just above the ankle joint
BOOT_SC = (1.12, 1.0, 1.08)                        # boots a little wider and longer than the scaled model


def classify(s):
    h, sat, v = s.F["h"], s.F["s"], s.F["v"]
    n = s.tri_normals()
    ny = n[:, 1] / np.maximum(np.linalg.norm(n, axis=1), 1e-12)
    role = np.full(len(s.T), "armor", dtype=object)
    gold = (h > 28) & (h < 68) & (sat > 0.4) & (v > 0.4)
    white = (sat < 0.24) & (v > 0.6)
    gray = (sat < 0.3) & (v <= 0.6)
    dark = v < 0.2
    crimson = ~(gold | white | gray | dark)
    lowv = v < np.percentile(v[crimson], 35)
    role[crimson & ((ny < -0.35) | lowv)] = "armor2"
    role[white] = "panel"
    role[gray] = "steel"
    role[dark] = "dark"
    role[gold] = "trim"
    return role


def main():
    s = tlib.import_glb(SRC)
    tlib.stats(s, "src")
    ymin = s.V[:, 1].min()
    s.V = s.V * S
    s.V[:, 1] += SOLE - ymin * S
    s.V[:, 2] -= 0.5 * (s.V[:, 2].min() + s.V[:, 2].max())
    tlib.stats(s, "placed")
    role = classify(s)
    role = tlib.regularise(role, s.T, passes=2, protect=("glow",))
    role = tlib.remove_small_role_islands(role, s.T, 3, protect=())
    s.F = {"role": role}
    cap = {"role": "dark"}

    belt = tlib.clip_plane(s, (0, BELT_CUT, 0), (0, 1, 0), "pos", cap=True, cap_attrs=cap)
    low = tlib.clip_plane(s, (0, BELT_CUT + THIGH_TOP_OVERLAP, 0), (0, 1, 0), "neg", cap=True, cap_attrs=cap)
    left = low.sub(low.cen[:, 0] > 0)
    cxL = float(left.V[:, 0].mean())
    print("left leg centre x", round(cxL, 3), "bbox", left.bbox()[0].round(3).tolist(), left.bbox()[1].round(3).tolist())
    left.V[:, 0] -= cxL
    thigh = tlib.clip_plane(left, (0, KNEE_CUT, 0), (0, 1, 0), "pos", cap=True, cap_attrs=cap)
    rest = tlib.clip_plane(left, (0, KNEE_CUT, 0), (0, 1, 0), "neg", cap=True, cap_attrs=cap)
    shin = tlib.clip_plane(rest, (0, BOOT_CUT, 0), (0, 1, 0), "pos", cap=True, cap_attrs=cap)
    boot = tlib.clip_plane(rest, (0, BOOT_CUT, 0), (0, 1, 0), "neg", cap=True, cap_attrs=cap)
    # boot: scale about its own x/z centre (width, length), keep the sole where it is
    bb0, bb1 = boot.bbox()
    cx, cz = 0.5 * (bb0[0] + bb1[0]), 0.5 * (bb0[2] + bb1[2])
    boot.V[:, 0] = (boot.V[:, 0] - cx) * BOOT_SC[0]
    boot.V[:, 2] = (boot.V[:, 2] - cz) * BOOT_SC[2] + cz * 0.4
    # heel thrusters (emissive) + a toe light, boots are tiny in the model so these stay chunky
    bb0, bb1 = boot.bbox()
    heel = [tlib.box((sx * 0.07, bb0[1] + 0.07, bb0[2] + 0.02), (0.07, 0.06, 0.05), "glow") for sx in (-1, 1)]
    toe = tlib.box((0, bb0[1] + 0.045, bb1[2] - 0.01), (0.2, 0.035, 0.04), "glow")
    boot = tlib.concat([boot] + heel + [toe])
    print("pieces tris belt/thigh/shin/boot", len(belt.T), len(thigh.T), len(shin.T), len(boot.T))

    def shift(p, dy):
        q = p.copy()
        q.V[:, 1] += dy
        return q

    parts = {"belt": ("l1", "hips", belt)}
    for side, sx in (("L", 1), ("R", -1)):
        for name, joint, p, dy in (("thigh", "hip", thigh, 0.0), ("shin", "knee", shin, -KNEE), ("boot", "ankle", boot, -ANKLE)):
            q = shift(p, dy)
            parts[name + side] = ("l1", joint + side, q if sx > 0 else None)
    out = {}
    for name, (part, joint, p) in parts.items():
        if p is None:   # right leg: mirror of the left one, stored once
            src = name[:-1] + "L"
            out[name] = (part, joint, None, {"mirrorOf": src, "tris": out[src][2]["tris"]})
            continue
        ex = tlib.export_piece(p, p.F["role"])
        out[name] = (part, joint, ex, None)
        print("PIECE", name, joint, ex["tris"], {r: n for r, n in ex["role_tris"].items()})
    tlib.write_fragment(OUT, out)


main()
