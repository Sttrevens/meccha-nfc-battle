#!/usr/bin/env python3
"""Venom Blade torso from Tripo's own 6k decimate (tripo/torso_lp/source.glb).

The Tripo shell is never decimated. It is oriented (yaw fixed by a symmetry fit), split with planes and
island analysis into game pieces, the planar cuts are closed with flat convex caps, interior faces that no
camera can see are dropped, and every face gets a palette role from the baked colour texture (sampled over
the whole triangle) plus geometry, regularised into large clean regions.

Pieces (joint-local, game axes: +X character left, +Y up, +Z front):
  chestBlock  chest     pectoral plates + segmented belly + sternum medallion, cut from the shell by planes
  collar      chest     high collar (hood cloth) + a closed 8-sided gorget so the chassis neck never shows
  pauldronR/L shoulderR/L  the right lion-face pauldron of the shell, wrapped outward around the ball and
                       closed by a dark inner dome; the left one is its exact mirror
  vials       backMount  the back vial cluster of the shell (3 tubes per side, banded) mirrored to both sides
  cape        backMount  the shell's drape thinned with quadric collapse (cloth only), mirrored, sway hint
The cleaver and its muzzle anchor are carried over from the checked-in torso fragment.

Run:  blender --background --factory-startup --python art/venom/build_torso_lp.py
Then: python3 art/merge_family.py venom

Frames: the Tripo GLB is imported as Blender Z-up (front +X, left +Y). After the yaw fix we move to GAME
axes in source units and scale/offset each piece into its joint (see the *_SC / *_A / *_D constants).
"""
import base64
import bmesh
import bpy
import json
import math
import os
import struct
from collections import defaultdict

import numpy as np
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "tripo", "torso_lp", "source.glb")
FRAG = os.path.join(ROOT, "pieces", "torso.json")

ROLES = ["armor", "armor2", "panel", "steel", "dark", "trim", "glow", "glass"]
RIDX = {r: i for i, r in enumerate(ROLES)}

PIECES = {"chestBlock": ("t3", "chest"), "collar": ("t3", "chest"),
          "pauldronL": ("t3", "shoulderL"), "pauldronR": ("t3", "shoulderR"),
          "vials": ("t3", "backMount"), "cape": ("t3", "backMount")}

YAW_DEG = -20.0      # symmetry fit of the Tripo torso (chamfer to its own mirror)
YAW_SHIFT_Y = 0.005  # then the mirror plane is X = 0 in game axes

# ---------------------------------------------------------------------------
# Source: import, texture classes, weld, orient
# ---------------------------------------------------------------------------


class Soup:
    """Welded triangle soup in GAME axes (source units) with per-triangle texture statistics."""

    def __init__(self, V, T, F, lum):
        self.V, self.T, self.F, self.lum = V, T, F, lum

    def sub(self, mask):
        idx = np.nonzero(mask)[0]
        used = np.unique(self.T[idx])
        remap = -np.ones(len(self.V), dtype=np.int64)
        remap[used] = np.arange(len(used))
        return Soup(self.V[used], remap[self.T[idx]], self.F[idx], self.lum[idx])

    @property
    def cen(self):
        return self.V[self.T].mean(axis=1)


def sample_classes(img, uvs, tl):
    """Per-triangle fractions of texture samples that are (green, bronze, light, dark, mid)."""
    W, H = img.size
    px = np.empty(W * H * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(H, W, 4)[:, :, :3]
    bary = []
    for i in range(5):
        for j in range(5 - i):
            bary.append((i / 4.0, j / 4.0, (4 - i - j) / 4.0))
    bary = np.array([[0.8 * a + 0.2 / 3, 0.8 * b + 0.2 / 3, 0.8 * c + 0.2 / 3] for a, b, c in bary], dtype=np.float32)
    U = uvs[tl]
    samples = np.einsum("sk,tkc->tsc", bary, U)
    x = np.clip((samples[..., 0] * W).astype(int), 0, W - 1)
    y = np.clip((samples[..., 1] * H).astype(int), 0, H - 1)
    C = px[y, x]
    r, g, b = C[..., 0], C[..., 1], C[..., 2]
    mx = C.max(-1)
    mn = C.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-6)
    green = (g > 1.25 * np.maximum(r, b)) & (g > 0.08)
    bronze = (r > 1.12 * g) & (g > b) & (sat > 0.2) & (mx > 0.12) & ~green
    light = (sat < 0.3) & (mx > 0.25) & ~green & ~bronze
    dark = (mx < 0.09) & ~green & ~bronze
    mid = ~(green | bronze | light | dark)
    F = np.stack([green.mean(1), bronze.mean(1), light.mean(1), dark.mean(1), mid.mean(1)], 1)
    return F.astype(np.float32), mx.mean(1).astype(np.float32)


def load_source():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC)
    ob = [o for o in bpy.data.objects if o.type == "MESH"][0]
    me = ob.data
    img = [i for i in bpy.data.images if "BaseColor" in i.name][0]
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    uvs = np.empty(len(me.loops) * 2, dtype=np.float32)
    me.uv_layers[0].data.foreach_get("uv", uvs)
    uvs = uvs.reshape(-1, 2)
    co = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3).astype(np.float64)
    tv = np.empty((nt, 3), dtype=np.int64)
    tl = np.empty((nt, 3), dtype=np.int64)
    for i, t in enumerate(me.loop_triangles):
        tv[i] = t.vertices
        tl[i] = t.loops
    F, lum = sample_classes(img, uvs, tl)
    # yaw fix about the vertical (import frame Z), then game axes (X=y, Y=z, Z=x)
    a = math.radians(YAW_DEG)
    c, s = math.cos(a), math.sin(a)
    x = co[:, 0] * c - co[:, 1] * s
    y = co[:, 0] * s + co[:, 1] * c + YAW_SHIFT_Y
    z = co[:, 2]
    G = np.stack([y, z, x], 1)
    # weld
    key = np.round(G * 1e5).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    V = G[first]
    T = inv[tv]
    ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])
    soup = Soup(V, T[ok], F[ok], lum[ok])
    return soup


def components(soup, mask):
    """Connected components (shared welded vertex) over the triangles in mask. Returns labels (-1 outside)."""
    par = np.arange(len(soup.V))

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a

    idx = np.nonzero(mask)[0]
    for i in idx:
        a, b, c = soup.T[i]
        for p, q in ((a, b), (b, c)):
            rp, rq = find(p), find(q)
            if rp != rq:
                par[rp] = rq
    lab = -np.ones(len(soup.T), dtype=np.int64)
    for i in idx:
        lab[i] = find(soup.T[i, 0])
    return lab


def is_cloth(soup):
    F = soup.F
    return ((F[:, 3] + F[:, 4]) > 0.75) & (F[:, 2] < 0.2) & (F[:, 0] < 0.2) & (F[:, 1] < 0.2)


def segment(soup):
    """Return dict name -> boolean triangle masks (plates/cloth split first, then regions)."""
    cen = soup.cen
    cloth = is_cloth(soup)
    lab = components(soup, ~cloth)
    seg = {"cloth": cloth}
    ids, cnt = np.unique(lab[lab >= 0], return_counts=True)
    vial = np.zeros(len(soup.T), dtype=bool)
    paul = {"L": None, "R": None}
    for l, n in zip(ids, cnt):
        m = lab == l
        mc = cen[m].mean(axis=0)
        if n > 50 and mc[2] < -0.1 and mc[1] > 0.2:
            vial |= m
        elif n > 400 and abs(mc[0]) > 0.2:
            paul["L" if mc[0] > 0 else "R"] = m
    seg["vial"] = vial
    seg["paulL"], seg["paulR"] = paul["L"], paul["R"]
    seg["lab"] = lab
    return seg


# ---------------------------------------------------------------------------
# bmesh helpers: soup <-> bmesh with per-face texture stats, planar cuts, loop caps
# ---------------------------------------------------------------------------

NL = 7  # face layers: 5 class fractions, luminance, cap flag


def soup_to_bm(soup):
    bm = bmesh.new()
    verts = [bm.verts.new(tuple(v)) for v in soup.V]
    bm.verts.ensure_lookup_table()
    lay = [bm.faces.layers.float.new("c%d" % i) for i in range(NL)]
    for t, f, lu in zip(soup.T, soup.F, soup.lum):
        try:
            face = bm.faces.new((verts[t[0]], verts[t[1]], verts[t[2]]))
        except ValueError:
            continue
        for i in range(5):
            face[lay[i]] = float(f[i])
        face[lay[5]] = float(lu)
        face[lay[6]] = 0.0
    bm.faces.ensure_lookup_table()
    return bm


def bm_layers(bm):
    return [bm.faces.layers.float.get("c%d" % i) for i in range(NL)]


def bm_to_soup(bm):
    """Triangulated numpy view of a bmesh (face layers kept; cap flag in lum slot 6 returned separately)."""
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    lay = bm_layers(bm)
    bm.verts.index_update()
    bm.faces.ensure_lookup_table()
    V = np.array([v.co[:] for v in bm.verts], dtype=np.float64)
    T = np.array([[v.index for v in f.verts] for f in bm.faces], dtype=np.int64)
    F = np.array([[f[lay[i]] for i in range(5)] for f in bm.faces], dtype=np.float32)
    lum = np.array([f[lay[5]] for f in bm.faces], dtype=np.float32)
    cap = np.array([f[lay[6]] for f in bm.faces], dtype=np.float32)
    return Soup(V, T, F, lum), cap


def bisect(bm, co, no, keep):
    """Planar cut. keep='pos' keeps the side the normal points to; geometry on the other side is removed."""
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, dist=1e-7,
                           clear_inner=(keep == "pos"), clear_outer=(keep == "neg"))
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()


def remove_small_islands(bm, min_faces):
    seen = set()
    kill = []
    for f in bm.faces:
        if f in seen:
            continue
        comp = [f]
        seen.add(f)
        stack = [f]
        while stack:
            cur = stack.pop()
            for e in cur.edges:
                for g in e.link_faces:
                    if g not in seen:
                        seen.add(g)
                        stack.append(g)
                        comp.append(g)
        if len(comp) < min_faces:
            kill.extend(comp)
    if kill:
        bmesh.ops.delete(bm, geom=kill, context="FACES")
        for v in [v for v in bm.verts if not v.link_faces]:
            bm.verts.remove(v)
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    return len(kill)


def hull2d(pts):
    """Andrew monotone chain; pts Nx2 -> indices of hull in CCW order."""
    order = sorted(range(len(pts)), key=lambda i: (pts[i][0], pts[i][1]))
    def cross(o, a, b):
        return (pts[a][0] - pts[o][0]) * (pts[b][1] - pts[o][1]) - (pts[a][1] - pts[o][1]) * (pts[b][0] - pts[o][0])
    lower = []
    for i in order:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], i) <= 1e-14:
            lower.pop()
        lower.append(i)
    upper = []
    for i in reversed(order):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], i) <= 1e-14:
            upper.pop()
        upper.append(i)
    return lower[:-1] + upper[:-1]


def plane_cut(bm, co, no, cap=True, simplify=0.004):
    """Keep the side `no` points to. The planar section is closed with ONE flat convex-hull cap (cap flag 1):
    robust for sections with touching shells, and it also plugs tunnels (a hood tube) at the cut."""
    co = Vector(co)
    no = Vector(no).normalized()
    bisect(bm, co, no, "pos")
    if not cap:
        return 0
    pv = {}
    for e in bm.edges:
        if e.is_boundary and all(abs((v.co - co).dot(no)) < 1e-5 for v in e.verts):
            for v in e.verts:
                pv[v.index] = v.co.copy()
    if len(pv) < 3:
        return 0
    P = np.array([p[:] for p in pv.values()])
    ctr = P.mean(0)
    # in-plane basis
    a = Vector((1, 0, 0)) if abs(no.x) < 0.9 else Vector((0, 1, 0))
    u = no.cross(a).normalized()
    w = no.cross(u).normalized()
    Q = np.stack([(P - ctr) @ np.array(u[:]), (P - ctr) @ np.array(w[:])], 1)
    h = hull2d(Q.tolist())
    # drop near-collinear hull points
    hp = [Q[i] for i in h]
    keep = []
    n = len(hp)
    for i in range(n):
        p0, p1, p2 = hp[i - 1], hp[i], hp[(i + 1) % n]
        d = abs((p2[0] - p0[0]) * (p1[1] - p0[1]) - (p2[1] - p0[1]) * (p1[0] - p0[0])) / (np.linalg.norm(p2 - p0) + 1e-12)
        if d > simplify:
            keep.append(i)
    if len(keep) >= 3:
        h = [h[i] for i in keep]
    lay = bm_layers(bm)
    ring = [bm.verts.new(P[i]) for i in h]
    cen_v = bm.verts.new(P[h].mean(0))
    # push the centroid onto the plane
    cen_v.co = cen_v.co - no * ((cen_v.co - co).dot(no))
    new = []
    for i in range(len(ring)):
        try:
            f = bm.faces.new((cen_v, ring[i], ring[(i + 1) % len(ring)]))
        except ValueError:
            continue
        if f.normal.dot(no) > 0:
            f.normal_flip()
        for k in range(6):
            f[lay[k]] = 0.0
        f[lay[6]] = 1.0
        new.append(f)
    bm.verts.index_update()
    bm.edges.index_update()
    bm.faces.ensure_lookup_table()
    return len(new)


# ---------------------------------------------------------------------------
# Piece extraction (all in source units, GAME axes)
# ---------------------------------------------------------------------------

BELLY_Y = -0.15          # nothing of the chest lies below this
SIDE_X = 0.215           # chest side cut planes (|X|)
BACK_PT = (0.0, -0.02, -0.074)   # point on the back-cut plane (cuts the cape panels off the chest)
BACK_SLOPE = -0.44               # dZ/dY of the back plane
COLLAR_Y = 0.335         # collar / chest split plane


def back_no():
    return (0.0, -BACK_SLOPE, 1.0)


def finish_bm(bm):
    out, cap = bm_to_soup(bm)
    bm.free()
    return out, cap


def build_chest_and_collar(soup, seg):
    cen = soup.cen
    region = ~seg["vial"] & ~seg["paulL"] & ~seg["paulR"] & (cen[:, 1] > BELLY_Y) & (np.abs(cen[:, 0]) < 0.40)
    bm = soup_to_bm(soup.sub(region))
    cuts = [((SIDE_X, 0, 0), (-1, 0, 0)), ((-SIDE_X, 0, 0), (1, 0, 0)), (BACK_PT, back_no())]
    for co, no in cuts:
        plane_cut(bm, co, no, cap=False)
    remove_small_islands(bm, 12)
    for co, no in cuts:
        plane_cut(bm, co, no, cap=True)
    upper = bm.copy()
    plane_cut(bm, (0, COLLAR_Y, 0), (0, -1, 0), cap=True)
    plane_cut(upper, (0, COLLAR_Y, 0), (0, 1, 0), cap=True)
    chest = finish_bm(bm)
    collar = finish_bm(upper)
    return chest, collar


PAUL_CUT_Y = 0.02   # drops the loose curl strip under the last lame (the arm exits through the open bottom)


def build_pauldron_R(soup, seg):
    sub = soup.sub(seg["paulR"])
    bm = soup_to_bm(sub)
    plane_cut(bm, (0, PAUL_CUT_Y, 0), (0, 1, 0), cap=False)
    remove_small_islands(bm, 6)
    return finish_bm(bm)


VIAL_CUTS = (0.465, 0.535)   # fractions of the cluster height: foot, bronze ring, cap


def build_vial_cluster(soup, seg):
    """The vial cluster on the character's right (X<0) is mirrored to the left so the rack is symmetric.
    The tubes are split by planes so the foot / ring / cap bands exist as real faces."""
    cen = soup.cen
    m = seg["vial"] & (cen[:, 0] < 0)
    sub = soup.sub(m)
    bm = soup_to_bm(sub)
    lo, hi = sub.V[:, 1].min(), sub.V[:, 1].max()
    for f in VIAL_CUTS:
        y = lo + f * (hi - lo)
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, y, 0), plane_no=(0, 1, 0), dist=1e-7)
        bm.verts.ensure_lookup_table()
        bm.edges.ensure_lookup_table()
        bm.faces.ensure_lookup_table()
    out, _ = finish_bm(bm)
    return out


# ---------------------------------------------------------------------------
# Cape: the Tripo drape (organ-pipe folds, developable) thinned with quadric collapse. Cloth only,
# folds run vertically so the pleats stay intact; the chest, pauldrons and vials are never decimated.
# ---------------------------------------------------------------------------

CAPE_RATIO = 0.36


def cape_source(soup, seg):
    cen = soup.cen
    pz = BACK_PT[2] + BACK_SLOPE * (cen[:, 1] - BACK_PT[1])
    m = (~seg["vial"]) & (~seg["paulL"]) & (~seg["paulR"]) & seg["cloth"] & (cen[:, 0] < -0.04)
    m &= (cen[:, 1] < BELLY_Y) | ((cen[:, 1] < 0.25) & (cen[:, 2] < pz))
    return soup.sub(m)


def collapse(V, T, ratio):
    me = bpy.data.meshes.new("dec")
    me.from_pydata([tuple(v) for v in V], [], [tuple(int(i) for i in t) for t in T])
    me.update()
    ob = bpy.data.objects.new("dec", me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new("dec", "DECIMATE")
    m.decimate_type = "COLLAPSE"
    m.ratio = ratio
    m.use_collapse_triangulate = True
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me2 = ev.to_mesh()
    me2.calc_loop_triangles()
    V2 = np.array([v.co[:] for v in me2.vertices], dtype=np.float64)
    T2 = np.array([list(t.vertices) for t in me2.loop_triangles], dtype=np.int64)
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return V2, T2


def build_cape_R(soup, seg):
    src = cape_source(soup, seg)
    bm = soup_to_bm(src)
    remove_small_islands(bm, 40)
    sp, _ = finish_bm(bm)
    V2, T2 = collapse(sp.V, sp.T, CAPE_RATIO)
    return Soup(V2, T2, np.zeros((len(T2), 5), np.float32), np.zeros(len(T2), np.float32))


# ---------------------------------------------------------------------------
# Placement into rig joint space (scale + offset per piece), mirroring, shoulder dome
# ---------------------------------------------------------------------------

# chest + collar share one transform so the split plane matches
CHEST_SC = (2.8, 2.10, 1.5)
CHEST_A, CHEST_D = (0.0, -0.144, 0.008), (0.0, -0.47, 0.0)
# the collar is stretched upward from the split plane so its rim reaches the helm chin (hides the neck column)
COLLAR_TOP = 1.16
# pauldron R (source -> shoulderR-local); L is the mirror of the final local mesh
PAUL_SC = (2.6, 2.3, 2.3)
PAUL_A, PAUL_D = (-0.30, 0.25, 0.0), (-0.12, 0.0, 0.0)
# cape / vials keep the chest's y and z mapping (so they stay glued to the same body) with their own X scale;
# then chest-local -> backMount-local (the joint sits 0.45 behind the chest joint)
CAPE_SX = 1.7
VIAL_SX = 2.05
BACKMOUNT_Z = -0.45


VIAL_SHRINK = (0.84, 0.66, 0.9)   # about the cluster's top/inner anchor, so the tubes hang shorter and slimmer


def vial_shrink(V):
    c = np.array([V[:, 0].mean(), V[:, 1].max(), V[:, 2].mean()])
    return c + (V - c) * np.array(VIAL_SHRINK)


def to_backmount(V, sx):
    """source (game axes) -> backMount-local using the chest mapping with a custom X scale."""
    V = xf(V, (sx, CHEST_SC[1], CHEST_SC[2]), CHEST_A, CHEST_D)
    V[:, 2] -= BACKMOUNT_Z
    return V


def xf(V, sc, a, d):
    return (np.asarray(V) - np.array(a)) * np.array(sc) + np.array(d)


def mirror_arrays(V, T):
    V2 = np.asarray(V).copy()
    V2[:, 0] = -V2[:, 0]
    return V2, np.asarray(T)[:, [0, 2, 1]]


def shoulder_dome(shell_V, shell_T, center, radii, y_min, margin=0.02, subdiv=2):
    """Dark inner dome that hides the shoulder ball and every slit of the lion shield; it is shrink-wrapped
    to stay inside the shield. Built for shoulderR (X<0 side) in shoulder-local coords."""
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons([tuple(v) for v in shell_V], [tuple(int(i) for i in t) for t in shell_T])
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    c = Vector(center)
    for v in bm.verts:
        d = v.co.normalized()
        p = c + Vector((d.x * radii[0], d.y * radii[1], d.z * radii[2]))
        if p.y < y_min:
            p.y = y_min
        dirv = p - c
        L = dirv.length
        dirv.normalize()
        r = tree.ray_cast(c, dirv)
        if r[0] is not None:
            L = min(L, max(0.10, r[3] - margin))
        v.co = c + dirv * L
    bm.verts.ensure_lookup_table()
    V = np.array([v.co[:] for v in bm.verts])
    T = np.array([[v.index for v in f.verts] for f in bm.faces], dtype=np.int64)
    bm.free()
    return V, T


# ---------------------------------------------------------------------------
# Roles: colour statistics + geometry, then regularised into large regions
# ---------------------------------------------------------------------------

def tri_normals(V, T):
    P = V[T]
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    ln = np.linalg.norm(n, axis=1, keepdims=True)
    return n / np.maximum(ln, 1e-12), ln[:, 0] / 2


def adjacency(T):
    emap = defaultdict(list)
    for i, t in enumerate(T):
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            emap[(min(a, b), max(a, b))].append(i)
    nb = [[] for _ in range(len(T))]
    for fs in emap.values():
        if len(fs) == 2:
            nb[fs[0]].append(fs[1])
            nb[fs[1]].append(fs[0])
    return nb


def regularise(role, nb, min_comp=None, passes=2, protect=("glow", "trim")):
    """Remove tiny islands of the thin roles and majority-smooth the broad ones."""
    role = role.copy()
    pr = {RIDX[r] for r in protect}
    min_comp = min_comp or {"glow": 2, "trim": 3, "panel": 4, "armor2": 4, "steel": 3, "dark": 3, "armor": 3, "glass": 2}
    n = len(role)
    # 1. tiny same-role components are absorbed by their most common neighbour role
    for _ in range(2):
        seen = np.zeros(n, dtype=bool)
        for s in range(n):
            if seen[s]:
                continue
            comp = [s]
            seen[s] = True
            st = [s]
            while st:
                u = st.pop()
                for w in nb[u]:
                    if not seen[w] and role[w] == role[s]:
                        seen[w] = True
                        st.append(w)
                        comp.append(w)
            lim = min_comp.get(ROLES[role[s]], 3)
            if len(comp) < lim:
                cnt = defaultdict(int)
                cs = set(comp)
                for u in comp:
                    for w in nb[u]:
                        if w not in cs:
                            cnt[role[w]] += 1
                if cnt:
                    best = max(cnt, key=lambda k: cnt[k])
                    for u in comp:
                        role[u] = best
    # 2. majority smoothing for broad roles
    for _ in range(passes):
        new = role.copy()
        for i in range(n):
            if role[i] in pr:
                continue
            cnt = defaultdict(int)
            for w in nb[i]:
                if role[w] not in pr:
                    cnt[role[w]] += 1
            if not cnt:
                continue
            best = max(cnt, key=lambda k: cnt[k])
            if best != role[i] and cnt[best] >= 2 and cnt[best] > cnt.get(role[i], 0):
                new[i] = best
        role = new
    return role


def classify(V, T, F, lum, cap, kind):
    n, area = tri_normals(V, T)
    nt = len(T)
    role = np.full(nt, RIDX["armor"], dtype=np.int64)
    green = F[:, 0] > 0.18
    bronze = F[:, 1] > 0.30
    light = F[:, 2] > 0.40
    cloth = ((F[:, 3] + F[:, 4]) > 0.75) & (F[:, 2] < 0.2) & (F[:, 0] < 0.2) & (F[:, 1] < 0.2)
    if kind in ("chest", "collar", "paul"):
        if kind == "paul":
            lo, hi = 0.0, 0.0
        up = n[:, 1]
        if kind == "chest":   # the big silver pectoral / abdominal plates read as light panels
            role[(F[:, 2] > 0.5) & (lum > 0.28) & (up > -0.1)] = RIDX["panel"]
        else:
            role[(up > 0.35) & (lum > 0.33)] = RIDX["panel"]
        role[(up < -0.25) | (lum < 0.20)] = RIDX["armor2"]
        role[cloth] = RIDX["dark"]
        role[bronze] = RIDX["trim"]
        role[green] = RIDX["glow"]
        role[cap > 0.5] = RIDX["dark"]
    elif kind == "vial":
        role[:] = RIDX["steel"]
        role[F[:, 4] > 0.5] = RIDX["armor2"]
        role[bronze] = RIDX["trim"]
        role[green & (F[:, 0] > 0.45)] = RIDX["glass"]
    elif kind in ("cape", "dome"):
        role[:] = RIDX["dark"]
    return role


# ---------------------------------------------------------------------------
# Export (same quantisation as the other pieces)
# ---------------------------------------------------------------------------

def corner_normals(V, T, angle_deg=45.0):
    me = bpy.data.meshes.new("nrm")
    me.from_pydata([tuple(v) for v in V], [], [tuple(int(i) for i in t) for t in T])
    me.update()
    for p in me.polygons:
        p.use_smooth = True
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.edges.ensure_lookup_table()
    thr = math.radians(angle_deg)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            e.smooth = e.link_faces[0].normal.angle(e.link_faces[1].normal) < thr
        else:
            e.smooth = False
    bm.to_mesh(me)
    bm.free()
    me.update()
    cn = np.array([c.vector[:] for c in me.corner_normals], dtype=np.float64)
    loops = np.array([list(p.loop_indices) for p in me.polygons], dtype=np.int64)  # polygons == tris
    bpy.data.meshes.remove(me)
    return cn, loops


def export_piece(V, T, role):
    V = np.asarray(V, dtype=np.float64)
    cn, loops = corner_normals(V, T)
    gmin = V.min(0)
    gmax = V.max(0)
    size = np.maximum(gmax - gmin, 1e-6)
    out = {}
    by_role = defaultdict(list)
    for fi in range(len(T)):
        by_role[ROLES[role[fi]]].append(fi)
    for r, faces in by_role.items():
        vmap = {}
        pos, nor, idx = [], [], []
        for fi in faces:
            for k in range(3):
                v = V[T[fi, k]]
                nrm = cn[loops[fi, k]]
                nrm = nrm / max(np.linalg.norm(nrm), 1e-12)
                q = tuple(int(round(((v[i] - gmin[i]) / size[i] * 2 - 1) * 32767)) for i in range(3))
                kn = tuple(int(round(max(-1.0, min(1.0, nrm[i])) * 31)) for i in range(3))
                qn = tuple(int(round(kk * 127 / 31)) for kk in kn)
                key = q + kn
                ix = vmap.get(key)
                if ix is None:
                    ix = len(pos) // 3
                    vmap[key] = ix
                    pos.extend(q)
                    nor.extend(qn)
                idx.append(ix)
        out[r] = {"pos": base64.b64encode(struct.pack("<%dh" % len(pos), *pos)).decode("ascii"),
                  "nor": base64.b64encode(struct.pack("<%db" % len(nor), *nor)).decode("ascii"),
                  "idx": base64.b64encode(struct.pack("<%dH" % len(idx), *idx)).decode("ascii")}
    return {"bbox": [[round(float(x), 4) for x in gmin], [round(float(x), 4) for x in gmax]],
            "tris": int(len(T)), "roles": out, "role_tris": {r: len(f) for r, f in by_role.items()}}


# ---------------------------------------------------------------------------
# Assembly
# ---------------------------------------------------------------------------

GORGET = dict(y0=0.46, y1=0.90, r0=0.215, r1=0.168, z=-0.01, sides=8, wall=0.03)


def make_gorget():
    """Closed 8-sided gorget sleeve (outer + inner wall, rim caps) that fills the front gap of the collar so the
    steel neck column never shows. Two bands: a wide lower armor2 band and a trim line around the top."""
    g = GORGET
    n = g["sides"]
    Vs, Ts, Rs = [], [], []
    ym = g["y0"] + 0.5 * (g["y1"] - g["y0"])
    rm = lambda y: g["r0"] + (g["r1"] - g["r0"]) * (y - g["y0"]) / (g["y1"] - g["y0"])
    rings = [(g["y0"], g["r0"]), (ym - 0.03, rm(ym - 0.03)), (ym, rm(ym) + 0.012), (ym + 0.03, rm(ym + 0.03) + 0.012),
             (ym + 0.045, rm(ym + 0.045)), (g["y1"], g["r1"])]
    bands = [RIDX["armor"], RIDX["armor"], RIDX["trim"], RIDX["armor"], RIDX["armor2"]]
    def ring(y, r, k):
        return [(math.cos(2 * math.pi * (i + 0.5) / n) * r * (1 + 0.0), y, g["z"] + math.sin(2 * math.pi * (i + 0.5) / n) * r * 0.92) for i in range(n)]
    outer = [ring(y, r, 0) for y, r in rings]
    inner = [ring(y, r - g["wall"], 0) for y, r in rings]
    V = []
    def add(pts):
        base = len(V)
        V.extend(pts)
        return base
    ob = [add(r) for r in outer]
    ib = [add(r) for r in inner]
    T, R = [], []
    for k in range(len(rings) - 1):
        role = bands[k]
        for i in range(n):
            j = (i + 1) % n
            a, b, c, d = ob[k] + i, ob[k] + j, ob[k + 1] + j, ob[k + 1] + i
            T += [(a, d, c), (a, c, b)]   # outward (CCW seen from outside)
            R += [role, role]
            a, b, c, d = ib[k] + i, ib[k] + j, ib[k + 1] + j, ib[k + 1] + i
            T += [(a, b, c), (a, c, d)]   # inward
            R += [RIDX["dark"]] * 2
    k = len(rings) - 1
    for i in range(n):          # top rim
        j = (i + 1) % n
        a, b, c, d = ob[k] + i, ob[k] + j, ib[k] + j, ib[k] + i
        T += [(a, d, c), (a, c, b)]
        R += [RIDX["armor2"]] * 2
    for i in range(n):          # bottom rim
        j = (i + 1) % n
        a, b, c, d = ob[0] + i, ob[0] + j, ib[0] + j, ib[0] + i
        T += [(a, b, c), (a, c, d)]
        R += [RIDX["dark"]] * 2
    return np.array(V, dtype=np.float64), np.array(T, dtype=np.int64), np.array(R, dtype=np.int64)


def view_dirs():
    out = []
    for el in (-25.0, 8.0, 35.0, 65.0):
        for k in range(12):
            az = 2 * math.pi * k / 12.0
            ce = math.cos(math.radians(el))
            out.append(Vector((math.sin(az) * ce, math.sin(math.radians(el)), math.cos(az) * ce)))
    out.append(Vector((0, 1, 0)))
    return out


def cull_hidden(sp, cap=None, keep_caps_if_visible=True):
    """Drop triangles that no camera in a dense ring of viewpoints can see (inner faces of plates, tunnels,
    the back sides of caps). Nothing is simplified: every visible triangle stays exactly as Tripo made it."""
    from mathutils.bvhtree import BVHTree
    V, T = sp.V, sp.T
    tree = BVHTree.FromPolygons([tuple(v) for v in V], [tuple(int(i) for i in t) for t in T])
    P = V[T]
    n, _ = tri_normals(V, T)
    dirs = view_dirs()
    bary = [(1 / 3, 1 / 3, 1 / 3), (0.7, 0.15, 0.15), (0.15, 0.7, 0.15), (0.15, 0.15, 0.7)]
    keep = np.zeros(len(T), dtype=bool)
    for i in range(len(T)):
        ni = Vector(n[i])
        for d in dirs:
            if ni.dot(d) <= 0.02:
                continue
            for b in bary:
                p = Vector(P[i, 0] * b[0] + P[i, 1] * b[1] + P[i, 2] * b[2]) + d * 1e-4
                if tree.ray_cast(p, d)[0] is None:
                    keep[i] = True
                    break
            if keep[i]:
                break
    return keep


def apply_cull(sp, cap):
    keep = cull_hidden(sp)
    sub = sp.sub(keep)
    capk = cap[keep]
    return sub, capk


def cat_parts(parts):
    """parts: list of (V, T, role) -> single mesh."""
    Vs, Ts, Rs, off = [], [], [], 0
    for V, T, R in parts:
        Vs.append(V)
        Ts.append(np.asarray(T) + off)
        Rs.append(R)
        off += len(V)
    return np.concatenate(Vs), np.concatenate(Ts), np.concatenate(Rs)


def mirrored(V, T, R):
    V2, T2 = mirror_arrays(V, T)
    return V2, T2, R


def piece_chest(sp, cap, kind):
    V = xf(sp.V, CHEST_SC, CHEST_A, CHEST_D)
    if kind == "collar":
        base = (COLLAR_Y - CHEST_A[1]) * CHEST_SC[1] + CHEST_D[1]
        top = (sp.V[:, 1].max() - COLLAR_Y)
        V[:, 1] = base + (sp.V[:, 1] - COLLAR_Y) * ((COLLAR_TOP - base) / top)
    role = regularise(classify(V, sp.T, sp.F, sp.lum, cap, kind), adjacency(sp.T))
    return V, sp.T, role


def piece_pauldron(sp, cap):
    V = xf(sp.V, PAUL_SC, PAUL_A, PAUL_D)
    role = regularise(classify(V, sp.T, sp.F, sp.lum, cap, "paul"), adjacency(sp.T))
    dV, dT = shoulder_dome(V, sp.T, (-0.06, 0.0, 0.0), (0.27, 0.31, 0.27), -0.22, subdiv=3)
    dR = np.full(len(dT), RIDX["dark"], dtype=np.int64)
    R = (V, sp.T, role)
    D = (dV, dT, dR)
    Vr, Tr, Rr = cat_parts([R, D])
    return Vr, Tr, Rr


def piece_cape(cp):
    V = to_backmount(cp.V, CAPE_SX)
    R = np.full(len(cp.T), RIDX["dark"], dtype=np.int64)
    Vl, Tl, Rl = mirrored(V, cp.T, R)
    return cat_parts([(V, cp.T, R), (Vl, Tl, Rl)])


def tube_centres(V, T, role, k=3):
    """Glow centres: k-means (k tubes) on the XZ of the glass/trim faces, y at the glass mid-height."""
    sel = np.nonzero((role == RIDX["glass"]) | (role == RIDX["trim"]))[0]
    C = V[T[sel]].mean(1)
    xz = C[:, [0, 2]]
    order = np.argsort(xz[:, 0])
    cen = np.array([xz[order[int(len(order) * (i + 0.5) / k)]] for i in range(k)])
    for _ in range(25):
        d = np.linalg.norm(xz[:, None, :] - cen[None, :, :], axis=2)
        lab = d.argmin(1)
        for i in range(k):
            if (lab == i).any():
                cen[i] = xz[lab == i].mean(0)
    out = []
    for i in range(k):
        m = lab == i
        if m.any():
            out.append(np.array([cen[i][0], C[m][:, 1].mean(), cen[i][1]]))
    return out


def piece_vials(sp):
    V = to_backmount(sp.V, VIAL_SX)
    V = vial_shrink(V)
    role = classify(V, sp.T, sp.F, sp.lum, np.zeros(len(sp.T)), "vial")
    # bands: a bronze ring runs around the middle of each tube (caps are already steel from the texture)
    cy = V[sp.T].mean(1)[:, 1]
    h = (cy - V[:, 1].min()) / max(V[:, 1].max() - V[:, 1].min(), 1e-6)
    role[(np.abs(h - 0.5) < 0.04) & (role == RIDX["glass"])] = RIDX["trim"]
    role = regularise(role, adjacency(sp.T), protect=("glow", "trim", "glass"))
    cents = tube_centres(V, sp.T, role)
    Vl, Tl, Rl = mirrored(V, sp.T, role)
    cl = [np.array([-c[0], c[1], c[2]]) for c in cents]
    V2, T2, R2 = cat_parts([(V, sp.T, role), (Vl, Tl, Rl)])
    return V2, T2, R2, cents + cl


def clean_mesh(V, T, R, name, eps_area=1e-9):
    """Drop zero-area triangles and compact vertices; then audit the winding: directed edges used twice
    (inconsistent neighbours), closed shells with negative volume, boundary / non-manifold edge counts.
    Nothing is flipped heuristically: the Tripo winding is outward and the caps were built to match, so
    every counter must read zero (inconsistent) / non-negative (volume)."""
    V = np.asarray(V, dtype=np.float64)
    T = np.asarray(T, dtype=np.int64)
    R = np.asarray(R, dtype=np.int64)
    n, area = tri_normals(V, T)
    ok = (area > eps_area) & (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])
    removed = int((~ok).sum())
    T, R = T[ok], R[ok]
    used = np.unique(T)
    remap = -np.ones(len(V), dtype=np.int64)
    remap[used] = np.arange(len(used))
    V, T = V[used], remap[T]
    directed = defaultdict(int)
    und = defaultdict(int)
    for t in T:
        for a_, b_ in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            directed[(a_, b_)] += 1
            und[(min(a_, b_), max(a_, b_))] += 1
    inconsistent = sum(1 for v in directed.values() if v > 1)
    bnd = sum(1 for v in und.values() if v == 1)
    nonman = sum(1 for v in und.values() if v > 2)
    nb = adjacency(T)
    comp = -np.ones(len(T), dtype=np.int64)
    ncomp = 0
    neg = 0
    for s0 in range(len(T)):
        if comp[s0] >= 0:
            continue
        comp[s0] = ncomp
        st = [s0]
        while st:
            u = st.pop()
            for w in nb[u]:
                if comp[w] < 0:
                    comp[w] = ncomp
                    st.append(w)
        m = comp == ncomp
        Tm = T[m]
        closed = True
        cnt = defaultdict(int)
        for t in Tm:
            for a_, b_ in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
                cnt[(min(a_, b_), max(a_, b_))] += 1
        closed = all(v == 2 for v in cnt.values())
        if closed:
            P = V[Tm]
            if np.einsum("ij,ij->i", P[:, 0], np.cross(P[:, 1], P[:, 2])).sum() < 0:
                neg += 1
        ncomp += 1
    n, area = tri_normals(V, T)
    rep = {"tris": int(len(T)), "zero_area_removed": removed, "shells": ncomp, "inconsistent_edges": inconsistent,
           "closed_shells_inverted": neg, "boundary_edges": bnd, "nonmanifold_edges": nonman,
           "min_tri_area": round(float(area.min()), 9) if len(area) else 0.0}
    print("CLEAN %-10s %s" % (name, rep))
    return V, T, R, rep


def write_fragment(pieces, anchors, keep_cleaver, keep_anchors):
    out = {"pieces": {}, "anchors": {}}
    total = 0
    for name, (V, T, R) in pieces.items():
        part, joint = PIECES[name]
        V, T, R, rep = clean_mesh(V, T, R, name)
        pj = export_piece(V, T, R)
        entry = {"part": part, "joint": joint}
        if name == "cape":
            top = pj["bbox"][1][1]
            entry["sway"] = {"axis": [1, 0, 0], "amp": 0.06,
                             "pivot": [0, round(top, 3), round((pj["bbox"][0][2] + pj["bbox"][1][2]) / 2, 3)]}
        entry["bbox"] = pj["bbox"]
        entry["tris"] = pj["tris"]
        entry["roles"] = pj["roles"]
        out["pieces"][name] = entry
        total += pj["tris"]
        print("EXPORT %-10s %5d tris  roles %s" % (name, pj["tris"], pj["role_tris"]))
    if keep_cleaver:
        out["pieces"]["cleaver"] = keep_cleaver
        total += keep_cleaver.get("tris", 0)
        if "cleaverMuzzle" in keep_anchors:
            out["anchors"]["cleaverMuzzle"] = keep_anchors["cleaverMuzzle"]
    cents = sorted(anchors, key=lambda c: c[0])
    out["anchors"]["vials"] = [[round(float(c[0]), 4), round(float(c[1]), 4), round(float(c[2]), 4)] for c in cents]
    txt = json.dumps(out, separators=(",", ":"))
    tmp = FRAG + ".tmp"
    with open(tmp, "w") as f:
        f.write(txt)
    os.replace(tmp, FRAG)
    print("FRAG_BYTES", len(txt.encode("utf-8")), "TOTAL_TRIS", total, "VIALS", out["anchors"]["vials"])


def assemble():
    """Build all pieces (joint-local, game axes). Returns (pieces, vial_anchors)."""
    soup = load_source()
    seg = segment(soup)
    (chest, ccap), (collar, kcap) = build_chest_and_collar(soup, seg)
    chest, ccap = apply_cull(chest, ccap)
    collar, kcap = apply_cull(collar, kcap)
    paulR, pcap = build_pauldron_R(soup, seg)
    paulR, pcap = apply_cull(paulR, pcap)
    capeR = build_cape_R(soup, seg)
    vialR = build_vial_cluster(soup, seg)
    pieces = {}
    pieces["chestBlock"] = piece_chest(chest, ccap, "chest")
    pieces["collar"] = cat_parts([piece_chest(collar, kcap, "collar"), make_gorget()])
    pR = piece_pauldron(paulR, pcap)
    pieces["pauldronR"] = pR
    pieces["pauldronL"] = mirrored(*pR)
    pieces["cape"] = piece_cape(capeR)
    vV, vT, vR, anchors = piece_vials(vialR)
    pieces["vials"] = (vV, vT, vR)
    return pieces, anchors


def main():
    with open(FRAG) as source:
        previous = json.load(source)
    keep_cleaver = previous["pieces"]["cleaver"]
    keep_anchors = previous["anchors"]
    pieces, anchors = assemble()
    write_fragment(pieces, anchors, keep_cleaver, keep_anchors)


if __name__ == "__main__":
    main()
