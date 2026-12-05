#!/usr/bin/env python3
"""THERMAL h1 MOLTEN KABUTO: the Tripo text-to-model helm (job h1_b, prompt in tripo_thermal.py) after Tripo's own server-side
mesh_decimate (h1_b_lp). Never decimated here. Steps: orient (front +X in the import frame -> +Z), squeeze the shikoro flare so
the neck guard follows the face width, scale/offset into the head joint, classify palette roles from the baked texture
(crimson -> armor / armor2 by facing + value, gold -> trim, white -> panel, grey -> steel), regularise, add an emissive amber
visor slit (+ under-brow line) and a dark recess, export.

Run:  ~/.local/bin/blender --background --factory-startup --python art/thermal/build_helm.py
Then: python3 art/merge_family.py thermal
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tlib

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "tripo", "h1_b_lp", "source.glb")
OUT = os.path.join(HERE, "pieces", "helm.json")

SCALE = float(os.environ.get("H1_SCALE", 0.86))
OFFSET = np.array([0.0, float(os.environ.get("H1_OY", 0.02)), float(os.environ.get("H1_OZ", -0.02))])
SQ_Y0, SQ_Y1, SQ_X, SQ_Z = -0.02, -0.40, 0.62, 0.86   # below SQ_Y0 the flare is squeezed down to (SQ_X, SQ_Z) at SQ_Y1


def squeeze(V):
    V = V.copy()
    t = np.clip((SQ_Y0 - V[:, 1]) / (SQ_Y0 - SQ_Y1), 0, 1)
    t = t * t * (3 - 2 * t)
    V[:, 0] *= 1 - (1 - SQ_X) * t
    V[:, 2] = np.where(V[:, 2] < 0, V[:, 2] * (1 - (1 - SQ_Z) * t), V[:, 2])
    return V


def classify(s):
    h, sat, v = s.F["h"], s.F["s"], s.F["v"]
    n = s.tri_normals()
    ny = n[:, 1] / np.maximum(np.linalg.norm(n, axis=1), 1e-12)
    role = np.full(len(s.T), "armor", dtype=object)
    gold = (h > 28) & (h < 68) & (sat > 0.4) & (v > 0.4)
    white = (sat < 0.24) & (v > 0.6)
    tan = (h > 12) & (h < 40) & (sat > 0.15) & (sat < 0.55) & (v > 0.7)
    gray = (sat < 0.3) & (v <= 0.6)
    dark = v < 0.28
    c = s.cen
    front = (c[:, 2] > 0.1) & (c[:, 1] < 0.06) & (c[:, 1] > -0.42) & (np.abs(c[:, 0]) < 0.24)   # face mask zone (post-transform coords)
    eyes = front & gold & (c[:, 1] > -0.16)
    gray = gray | (front & (sat < 0.34) & ~gold)
    white = white | (front & (sat < 0.34) & (v > 0.34))
    gray = gray & ~white
    crimson = ~(gold | white | tan | gray | dark)
    lowv = v < np.percentile(v[crimson], 22)
    role[crimson & ((ny < -0.35) | lowv)] = "armor2"
    role[tan | white] = "panel"
    role[gray] = "steel"
    role[dark] = "dark"
    role[gold] = "trim"
    role[eyes] = "glow"
    mask = front & (np.abs(c[:, 0]) < 0.19) & (c[:, 1] < 0.0) & (c[:, 1] > -0.36) & (c[:, 2] > 0.16) & ~eyes
    role[mask & ~gold] = "panel"
    return role


def main():
    s = tlib.import_glb(SRC)
    tlib.stats(s, "src")
    s.V = squeeze(s.V) * SCALE + OFFSET
    role = classify(s)
    role = tlib.regularise(role, s.T, passes=2, protect=("glow",))
    role = tlib.remove_small_role_islands(role, s.T, 3, protect=())
    s.F["role"] = role
    if os.environ.get("DBG"):
        c = s.cen
        z = (c[:, 2] > 0.12) & (c[:, 1] < 0.05) & (c[:, 1] > -0.4) & (np.abs(c[:, 0]) < 0.2)
        for nm, m in (("x>0", z & (c[:, 0] > 0)), ("x<0", z & (c[:, 0] < 0))):
            print("DBG", nm, {r: int(((role == r) & m).sum()) for r in tlib.ROLES})
    tlib.stats(s, "placed")
    print("roles", {r: int((role == r).sum()) for r in tlib.ROLES})
    s.F = {"role": s.F["role"]}
    allv = tlib.cap_open_loops(s, "dark")
    back = tlib.radial_backing(s, (0, 0.03, -0.02), "dark", nu=16, nv=10, shrink=0.92, pct=70)   # dark interior behind the open crown/neck gaps
    print("backing tris", len(back.T), "bbox", back.V.min(0).round(3).tolist(), back.V.max(0).round(3).tolist())
    allv = tlib.concat([allv, back])
    ex = tlib.export_piece(allv, allv.F["role"])
    tlib.write_fragment(OUT, {"helm": ("h1", "head", ex, None)})


main()
