#!/usr/bin/env python3
"""ELECTRIC h2 Thunder Helm from Tripo text_to_model (tripo/h2_text) + server-side decimate (tripo/h2_text_lp, 3k faces).

The Tripo mesh is never decimated or remeshed here. It is oriented (front +X, left +Y of the Blender import = game +Z, +X),
uniformly scaled to the rig, centred over the neck with the visor at y~0, classified into palette roles and exported as one
piece (part h2, joint head). Run:  blender --background --factory-startup --python art/electric/build_helm.py
Then: python3 art/merge_family.py electric
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import ezlib as E

HERE = E.HERE
SRC = os.path.join(HERE, "tripo", "h2_text_lp", "source.glb")
FRAG = os.path.join(HERE, "pieces", "helm.json")
SCALE = float(os.environ.get("HELM_SCALE", "0.696"))   # uniform: authored so the shell height is HEAD_H (.46) after sockets.mjs
VISOR_Y = 0.02                                       # visor band centre in head-local y


def main():
    s = E.load_glb(SRC, front="+x", left="+y")
    E.describe(s, "helm raw")
    V = s.V
    # centre: x on the mirror plane, z over the skull, y so the glowing visor band sits at VISOR_Y
    inner = (np.abs(V[:, 0]) < 0.3) & (V[:, 1] > V[:, 1].min() + 0.15)
    cx = 0.5 * (np.percentile(V[inner, 0], 2) + np.percentile(V[inner, 0], 98)) if inner.any() else 0.0
    cz = 0.5 * (np.percentile(V[inner, 2], 2) + np.percentile(V[inner, 2], 98))
    role0 = E.pick_roles(s.F)
    cen = s.cen
    vis = (role0 == E.RIDX["glow"]) & (cen[:, 2] > 0.1) & (np.abs(cen[:, 0]) < 0.25)
    vy = float(np.median(cen[vis, 1])) if vis.any() else float(np.median(V[:, 1]))
    print("centre x %.3f z %.3f visor_y %.3f (visor tris %d)" % (cx, cz, vy, int(vis.sum())))
    V2 = E.xf(V, (SCALE,) * 3, (cx, vy, cz), (0.0, VISOR_Y, 0.0))
    role = E.regularise(role0, E.adjacency(s.T))
    pieces = {"helm": (V2, s.T, role)}
    meta = {"helm": {"part": "h2", "joint": "head"}}
    E.write_fragment(FRAG, pieces, meta)
    if os.environ.get("SHEET"):
        E.render_sheet([(V2, s.T, role)], os.environ["SHEET"], views=("front", "quarter", "side", "back"), res=420)


main()
