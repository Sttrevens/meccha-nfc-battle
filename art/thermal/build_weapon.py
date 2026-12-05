#!/usr/bin/env python3
"""THERMAL w1 PLASMA CUTTER: Tripo text-to-model sabre (job w1_b, prompt in tripo_thermal.py) after Tripo's own mesh_decimate
(w1_b_lp). Never decimated here. The model's axis (+Y up in the import frame) becomes the blade direction +Z of the weapon
frame (grip at the origin, vertical pistol grip along Y built procedurally by thermal.js like the old w1, blade forward);
a piecewise length map keeps the guard compact and makes the blade long and broad; blade (glow/glass, dark serrated spine) and
guard (trim/armor/steel) are two pieces so tier 2 can grow the blade about its root (blade piece is stored relative to
anchors.bladeRoot). The Tripo handle below the guard is dropped.

Run:  ~/.local/bin/blender --background --factory-startup --python art/thermal/build_weapon.py
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tlib

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "tripo", "w1_b_lp", "source.glb")
OUT = os.path.join(HERE, "pieces", "weapon.json")
G0, G1, TIP = -0.30, -0.14, 0.49          # model y: guard start, blade start, tip
ZG0, ZB, L0 = 0.20, 0.50, 1.55           # weapon z: guard start, blade root, tier-0 blade length
SX, SY = 3.3, 2.0                          # blade width (x) and thickness scale
AXIS_Y = 0.06                              # blade axis height above the grip origin
XC = 0.03                                  # model x of the blade centre line


def main():
    s = tlib.import_glb(SRC)
    tlib.stats(s, "src")
    s = tlib.clip_plane(s, (0, G0, 0), (0, 1, 0), "pos", cap=True, cap_attrs={"h": 0.0, "s": 0.0, "v": 0.0})   # drop the Tripo handle
    V = s.V.copy()
    zn = np.interp(V[:, 1], [G0, G1, TIP], [ZG0, ZB, ZB + L0])
    xn = (V[:, 0] - XC) * SX
    yn = -V[:, 2] * SY + AXIS_Y
    s.V = np.stack([xn, yn, zn], 1)
    # rotation (x,-z,y) is proper, winding preserved
    h, sat, v = s.F["h"], s.F["s"], s.F["v"]
    c = s.cen
    cm = np.stack([c[:, 0] / SX + XC, 0 * c[:, 0], 0 * c[:, 0]], 1)   # model x of the centroid
    role = np.full(len(s.T), "armor", dtype=object)
    gold = (h > 28) & (h < 68) & (sat > 0.4) & (v > 0.4)
    white = (sat < 0.24) & (v > 0.6)
    gray = (sat < 0.3) & (v <= 0.6)
    crimson = ~(gold | white | gray)
    blade = c[:, 2] > ZB - 0.02
    role[crimson & ~blade] = "armor"
    role[white & ~blade] = "panel"
    role[gray & ~blade] = "steel"
    role[gold & ~blade] = "trim"
    role[blade] = "glow"
    role[blade & (v > 0.88) & (sat < 0.6)] = "glass"
    role[blade & (cm[:, 0] > 0.06)] = "dark"                                 # serrated spine
    role[blade & crimson & ~(cm[:, 0] > 0.06)] = "armor2"                    # dark red root wrap / any red left on the blade
    # white-hot core: the central band of the blade (about 40 percent of its local width) reads as glass, edges stay glow
    zb = np.floor((c[:, 2] - ZB) / 0.12).astype(int)
    for k in np.unique(zb[blade]):
        sel = blade & (zb == k) & (role == "glow")
        if sel.sum() < 3:
            continue
        xs = c[blade & (zb == k), 0]
        mid, half = 0.5 * (xs.min() + xs.max()), 0.5 * (xs.max() - xs.min())
        role[sel & (np.abs(c[:, 0] - mid) < 0.4 * half)] = "glass"
    role = tlib.regularise(role, s.T, passes=2, protect=())
    role = tlib.remove_small_role_islands(role, s.T, 6, protect=())
    s.F = {"role": role}
    print("roles", {r: int((role == r).sum()) for r in tlib.ROLES})
    cb = c[:, 2] > ZB - 0.02
    blade_p = s.sub(cb)
    guard_p = s.sub(~cb)
    blade_p = tlib.cap_open_loops(blade_p, "dark", both_sides=False)
    guard_p = tlib.cap_open_loops(guard_p, "dark", both_sides=False)
    tip = blade_p.V[np.argmax(blade_p.V[:, 2])]
    root = np.array([0.0, AXIS_Y, ZB])
    blade_p.V = blade_p.V - root
    out = {}
    for name, p, extra in (("blade", blade_p, None), ("guard", guard_p, None)):
        ex = tlib.export_piece(p, p.F["role"])
        out[name] = ("w1", "handR", ex, extra)
        print("PIECE", name, ex["tris"], ex["role_tris"])
    anchors = {"bladeRoot": [round(float(x), 4) for x in root], "bladeTip": [round(float(x), 4) for x in tip]}
    tlib.write_fragment(OUT, out, anchors)
    print("tip", tip.round(3).tolist(), "blade bbox", blade_p.bbox()[0].round(2).tolist(), blade_p.bbox()[1].round(2).tolist())


main()
