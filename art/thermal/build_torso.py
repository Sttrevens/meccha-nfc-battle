#!/usr/bin/env python3
"""THERMAL t1 MOLTEN PLATE: Tripo text-to-model torso (job t1_b, prompt in tripo_thermal.py) after Tripo's own mesh_decimate
(t1_b_lp). Never decimated here. Steps: orient (front +X -> +Z), split with the planes |x| = CUT into chest (centre) and the
two layered shoulder blocks (left one mirrored to the right so the pair is exactly symmetric), scale each into the rig
(chest: tall heroic stretch; pauldron: big stepped block wrapping the shoulder joint), classify roles from the baked texture
(crimson -> armor/armor2, gold -> trim, small gold vent seams on the chest front -> glow, white -> panel, grey -> steel/dark),
close open loops, export. Arms/hands are the existing procedural family arms (thermal.js).

Run:  ~/.local/bin/blender --background --factory-startup --python art/thermal/build_torso.py
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tlib

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "tripo", "t1_b_lp", "source.glb")
OUT = os.path.join(HERE, "pieces", "torso.json")
CUT = float(os.environ.get("T1_CUT", 0.27))                      # |x| of the chest/pauldron split (model units)
CH_SC = (float(os.environ.get("T1_SX", 1.33)), float(os.environ.get("T1_SY", 1.80)), float(os.environ.get("T1_SZ", 1.1)))
CH_Y0 = -0.57                                                     # lowest chest ring in chest-joint space
PA_SC = (float(os.environ.get("T1_PX", 1.9)), float(os.environ.get("T1_PY", 1.35)), float(os.environ.get("T1_PZ", 1.5)))
# shoulder joint (chest space) the pauldrons wrap: updated from tools/sockets.mjs after the chest is measured
JX, JY, JZ = [float(v) for v in os.environ.get("T1_J", "0.345,0.40,0.0").split(",")]
PA_CENTRE = (float(os.environ.get("T1_PCX", 0.0)), float(os.environ.get("T1_PCY", 0.06)), float(os.environ.get("T1_PCZ", 0.0)))  # pauldron centre offset from the joint


def classify(s, kind):
    h, sat, v = s.F["h"], s.F["s"], s.F["v"]
    c = s.cen
    n = s.tri_normals()
    nn = n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    ny, nz = nn[:, 1], nn[:, 2]
    role = np.full(len(s.T), "armor", dtype=object)
    gold = (h > 28) & (h < 68) & (sat > 0.4) & (v > 0.4)
    white = (sat < 0.24) & (v > 0.6)
    gray = (sat < 0.3) & (v <= 0.6)
    dark = v < 0.2
    crimson = ~(gold | white | gray | dark)
    lowv = v < np.percentile(v[crimson], 22)
    if kind == "chest":
        abdomen = c[:, 1] < -0.2
        role[crimson & (abdomen | (ny < -0.45) | lowv)] = "armor2"
        front = (nz > 0.45) & (c[:, 2] > 0.1)
        pect = front & (np.abs(c[:, 0]) > 0.1) & (np.abs(c[:, 0]) < 0.3) & (c[:, 1] > 0.0) & (c[:, 1] < 0.36) & crimson & ~abdomen
        role[pect & ~(ny < -0.45)] = "panel"                      # white pectoral inserts (family identity)
    else:
        role[crimson & ((ny < -0.25) | lowv | (c[:, 1] < np.percentile(c[:, 1], 22)))] = "armor2"
    role[white] = "panel"
    role[gray] = "steel"
    role[dark] = "dark"
    role[gold] = "trim"
    if kind == "chest":
        # vent seams / thin bright gold lines on the chest front glow; the sternum medallion and trims stay gold
        front = (c[:, 2] > 0.1) & (np.abs(c[:, 0]) > 0.08) & (nz > 0.2)
        seam = gold & front & (c[:, 1] < 0.18) & (c[:, 1] > -0.18)
        role[seam] = "glow"
    return role


def main():
    s = tlib.import_glb(SRC)
    tlib.stats(s, "src")
    s.F = {k: s.F[k] for k in ("h", "s", "v")}
    cap = {"h": 0.0, "s": 0.0, "v": 0.0}
    # chest: |x| < CUT
    mid = tlib.clip_plane(s, (CUT, 0, 0), (-1, 0, 0), "pos", cap=False)
    mid = tlib.clip_plane(mid, (-CUT, 0, 0), (1, 0, 0), "pos", cap=False)
    left = tlib.clip_plane(s, (CUT, 0, 0), (1, 0, 0), "pos", cap=False)   # x > CUT (open on the chest side: closed by loops below)
    # scale chest
    y0 = mid.V[:, 1].min()
    mid.V[:, 0] *= CH_SC[0]
    mid.V[:, 1] = (mid.V[:, 1] - y0) * CH_SC[1] + CH_Y0
    mid.V[:, 2] *= CH_SC[2]
    wing = mid.sub(~((np.abs(mid.cen[:, 0]) > 0.26) & (mid.cen[:, 1] > 0.38)))    # drop the grey/white fins behind the pauldrons (they widen the neck ring)
    mid = wing
    mid = tlib.clip_plane(mid, (0, float(os.environ.get("T1_TOP", 0.58)), 0), (0, -1, 0), "pos", cap=True, cap_attrs={"h": 0.0, "s": 0.0, "v": 0.0})
    # pauldron: centre on its own bbox, scale, place on the shoulder joint
    bb0, bb1 = left.bbox()
    ctr = 0.5 * (bb0 + bb1)
    left.V = (left.V - ctr) * np.array(PA_SC) + np.array([JX, JY, JZ]) + np.array(PA_CENTRE)
    for name, p in (("chest", mid), ("pauldron", left)):
        r = classify(p, "chest" if name == "chest" else "pauldron")
        r = tlib.regularise(r, p.T, passes=3, protect=("glow",))
        r = tlib.remove_small_role_islands(r, p.T, 10, protect=("glow",))
        r = tlib.regularise(r, p.T, passes=1, protect=("glow",))
        p.F = {"role": r}
    tlib.stats(mid, "chest")
    tlib.stats(left, "pauldronL(world, chest space)")
    chest = tlib.cap_open_loops(mid, "dark", both_sides=False)
    # tall gorget (nodowa): lifts the collar ring above the shoulder line so the head sits at the V7 height without a taller chest
    GY0, GY1 = float(os.environ.get("T1_G0", 0.46)), float(os.environ.get("T1_G1", 0.65))
    chest = tlib.concat([chest, tlib.prism(0, -0.01, 0.222, 0.2, GY0, GY1, "armor2", n=10, flare=1.0),
                         tlib.prism(0, -0.01, 0.236, 0.214, GY1 - 0.035, GY1 + 0.012, "trim", n=10, flare=1.0)])
    pl = tlib.cap_open_loops(left, "dark", both_sides=False)
    # pauldron joint-local (shoulder joint at the origin)
    pl.V = pl.V - np.array([JX, JY, JZ])
    out = {}
    for name, part, joint, p in (("chest", "t1", "chest", chest), ("pauldronL", "t1", "shoulderL", pl)):
        ex = tlib.export_piece(p, p.F["role"])
        out[name] = (part, joint, ex, None)
        print("PIECE", name, joint, ex["tris"], ex["role_tris"])
    out["pauldronR"] = ("t1", "shoulderR", None, {"mirrorOf": "pauldronL", "tris": out["pauldronL"][2]["tris"]})   # mirrored at decode time
    tlib.write_fragment(OUT, out)


main()
