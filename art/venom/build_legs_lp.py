#!/usr/bin/env python3
"""Venom Blade legs group from Tripo's own 8.6k server-side decimate (tripo/legs_lp/source.glb).

The Tripo shell is used as is: no voxel remesh, no aggressive decimation (the only reduction is a gentle
0.78 collapse on the *smoothed* leg shells, LEG_DECIMATE, and dropping every 3rd stud island).  Pipeline:

  1. import, weld, rotate (model front +X -> -Y of the work frame), per-triangle colour statistics from the
     baked BaseColor texture (25 barycentric samples per triangle),
  2. split by plane / ellipse / island rules into: belt, tassets (two tile blocks + flat back cloth),
     banner (flat swallowtail cloth rebuilt procedurally + the model's own tassels), legs (L/R),
  3. legs: feature-preserving Laplacian smoothing, gentle decimation, open top capped, cut at the knee seam into
     thigh (flat cap) and shin (closed by a coarse tapered stub that dives into the thigh, exposed steel
     joint when the knee bends), straightened onto the rig axis and scaled; bold glowing knee lens added,
  4. piecewise vertical map onto the rig (belt top 1.80, hem 1.00, knee 0.88, ankle 0.16); the skirt
     bulges towards the belt so it hides the chassis hip balls,
  5. roles: texture class + geometry (down-facing / dark -> armor2, bright up-facing -> panel, bronze -> trim,
     green -> glow, studs -> trim), regularised into large regions; normals with a 45 degree hard-edge angle;
     same Int16/Int8/Uint16 quantisation as the other fragments.

The boot pieces are copied verbatim from the checked-in legs fragment.

Run:  blender --background --factory-startup --python art/venom/build_legs_lp.py
Env:  VENOM_LLP_DEBUG=<dir>  also writes role-coloured debug renders there;
      VENOM_LLP_SLEG / _SM_IT / _SM_LAM / _SM_FEAT / _DEC override the leg scale, smoothing and decimation ratio.

Frames.  Work frame ("B"): Blender world = game x, y=-z_game, z=y_game (hips joint at z=1.60, front = -Y,
character left = +X).  Export converts to game axes and makes positions joint-relative, as the other
fragments do (quantisation helpers adapted from build_legs.py / build_torso_lp.py).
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
SRC = os.path.join(ROOT, "tripo", "legs_lp", "source.glb")
PIECES_DIR = os.path.join(ROOT, "pieces")
FRAG = os.path.join(PIECES_DIR, "legs.json")
DEBUG = os.environ.get("VENOM_LLP_DEBUG", "")

ROLES = ["armor", "armor2", "panel", "steel", "dark", "trim", "glow", "glass"]
RIDX = {r: i for i, r in enumerate(ROLES)}
ROLE_DISP = {"armor": (.23, .27, .33), "armor2": (.10, .12, .17), "panel": (.65, .70, .78), "steel": (.27, .32, .45),
             "dark": (.02, .02, .04), "trim": (.85, .55, .20), "glow": (.10, 1.0, .20), "glass": (.5, 1.0, .6)}

# Rig joints in the work frame (x, y=-z_game, z=y_game)
JOINTS_B = {"hips": (0.0, 0.0, 1.60), "hipL": (0.34, 0.0, 1.60), "hipR": (-0.34, 0.0, 1.60),
            "kneeL": (0.34, 0.0, 0.88), "kneeR": (-0.34, 0.0, 0.88),
            "ankleL": (0.34, 0.0, 0.16), "ankleR": (-0.34, 0.0, 0.16)}


# ---------------------------------------------------------------------------
# Tunables (model frame = Blender import rotated -90 about Z: x left, y back, z up; legs_lp bbox z -0.49..0.49)
# ---------------------------------------------------------------------------
# piecewise-linear vertical map: model z -> game height (hips 1.60)
Z_KNOTS = [(-0.49, 0.17), (-0.02, 0.88), (0.055, 1.00), (0.49, 1.80)]
S_SKIRT = 2.3         # x/y scale of belt, tassets, banner (vertical map is Z_KNOTS)
S_LEG = float(os.environ.get('VENOM_LLP_SLEG', 2.7))           # x/y scale of the leg armour (about the straightened leg axis)
LEG_ELL = ((0.168, -0.015), (0.092, 0.115))   # leg ellipse (centre x,y ; semi axes) in model xy, for |x|
LEG_TOP_Z = 0.064     # leg faces end here (hidden inside the skirt)
BELT_Z = 0.405        # belt = faces above this
CLOTH_HALF_X = 0.09   # front gap / back cloth half width taken out of the tassets
SMOOTH = (int(os.environ.get('VENOM_LLP_SM_IT', 12)), float(os.environ.get('VENOM_LLP_SM_LAM', 0.5)), float(os.environ.get('VENOM_LLP_SM_FEAT', 88)))  # leg smoothing: iters, lambda, feature angle
SKIRT_BULGE = (0.12, 0.40, 0.22)   # x scale grows by this fraction between these model heights (covers the chassis hip balls)
LEG_DECIMATE = float(os.environ.get('VENOM_LLP_DEC', 0.78))   # gentle collapse ratio on the smoothed leg shells
STUD_DROP = 3            # drop every 3rd stud island of the skirt
STUD_SCALE = 1.2        # tiny stud islands are enlarged about their base so they read
LEG_DEPTH_SHIFT = 0.02    # leg depth centre sits this far in front of the joint axis (game units)
KNEE_SEAM_Z = -0.075  # thigh/shin seam (model z)
KNEE_OVERLAP = 0.05   # the shin stub reaches this far above the seam (tucked inside the thigh)
FRONT_Y0, FRONT_SLOPE = -0.160, 0.062   # banner front plane y(z) = FRONT_Y0 + FRONT_SLOPE*(z+0.07) (model frame)
BANNER_T = 0.016      # banner thickness
BACK_Y0, BACK_SLOPE = 0.128, -0.035    # back cloth front (inner) plane y(z) = BACK_Y0 + BACK_SLOPE*(z-0.4)




# ---------------------------------------------------------------------------
# Source: import, texture statistics, weld, orient
# ---------------------------------------------------------------------------
class Soup:
    def __init__(self, V, T, F, lum, stud=None):
        self.V, self.T, self.F, self.lum = V, T, F, lum
        self.stud = np.zeros(len(T), dtype=bool) if stud is None else stud

    def tri_c(self):
        return self.V[self.T].mean(1)

    def tri_n(self):
        a, b, c = self.V[self.T[:, 0]], self.V[self.T[:, 1]], self.V[self.T[:, 2]]
        n = np.cross(b - a, c - a)
        ln = np.linalg.norm(n, axis=1, keepdims=True)
        return n / np.maximum(ln, 1e-12), ln[:, 0] * 0.5

    def sub(self, mask):
        idx = np.nonzero(mask)[0]
        used = np.unique(self.T[idx])
        remap = -np.ones(len(self.V), dtype=np.int64)
        remap[used] = np.arange(len(used))
        return Soup(self.V[used].copy(), remap[self.T[idx]], self.F[idx], self.lum[idx], self.stud[idx])


def sample_classes(img, uvs, tl):
    """Per-triangle fractions of texture samples that are (green, bronze, light, dark, mid) + mean max-channel."""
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
    bpy.data.objects.remove(ob)
    # import frame: front +X, left +Y (z up).  Rotate -90 about Z: front -> -Y, left -> +X.
    G = np.stack([co[:, 1], -co[:, 0], co[:, 2]], 1)
    key = np.round(G * 1e5).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    V = G[first]
    T = inv[tv]
    ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])
    return Soup(V, T[ok], F[ok], lum[ok])


def components(T, mask):
    """Connected components (via shared vertices) of the triangles selected by mask. Returns label array (-1 outside)."""
    idx = np.nonzero(mask)[0]
    parent = {}

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for i in idx:
        for v in T[i]:
            parent.setdefault(int(v), int(v))
    for i in idx:
        a, b, c = (int(v) for v in T[i])
        for u, w in ((a, b), (b, c)):
            ru, rw = find(u), find(w)
            if ru != rw:
                parent[ru] = rw
    lab = -np.ones(len(T), dtype=np.int64)
    roots = {}
    for i in idx:
        r = find(int(T[i][0]))
        lab[i] = roots.setdefault(r, len(roots))
    return lab


# ---------------------------------------------------------------------------
# Segmentation (model frame)
# ---------------------------------------------------------------------------
def leg_ellipse(x, y, side):
    (cx, cy), (ax, ay) = LEG_ELL
    return ((side * x - cx) / ax) ** 2 + ((y - cy) / ay) ** 2


def segment(soup):
    C = soup.tri_c()
    n = len(soup.T)
    reg = np.array(["tassets"] * n, dtype=object)
    x, y, z = C[:, 0], C[:, 1], C[:, 2]
    # 1. legs: ellipse test at/below the hem zone
    for side, name in ((1, "legL"), (-1, "legR")):
        m = (z <= LEG_TOP_Z) & (z >= -0.5) & (side * x > 0.05) & (leg_ellipse(x, y, side) <= 1.0)
        reg[m] = name
    # 2. belt
    reg[(z >= BELT_Z) & (reg == "tassets")] = "belt"
    # 3. front gap: tassels (proud of the cloth plane) are kept, the noisy cloth is dropped (rebuilt flat)
    gap = (np.abs(x) < CLOTH_HALF_X) & (y < 0.0) & (z < BELT_Z) & (reg == "tassets")
    yf = FRONT_Y0 + FRONT_SLOPE * (z + 0.07)
    tassel = gap & (y < yf - 0.012) & (np.abs(x) > 0.03) & (z > 0.02)
    reg[gap] = "cloth_f"
    reg[tassel] = "tassel"
    # 4. back cloth (dropped, rebuilt flat)
    back = (reg == "tassets") & (np.abs(x) < CLOTH_HALF_X) & (y > -0.03) & (z < BELT_Z)
    reg[back] = "cloth_b"
    return reg


def islandize(soup, reg, main_min=200):
    """Make every small island (not the main shell) take one region (majority of its triangles)."""
    lab = components(soup.T, np.ones(len(soup.T), dtype=bool))
    out = reg.copy()
    for l in np.unique(lab):
        idx = np.nonzero(lab == l)[0]
        if len(idx) >= main_min:
            continue
        vals, cnt = np.unique(reg[idx], return_counts=True)
        out[idx] = vals[np.argmax(cnt)]
    return out, lab


def scale_studs(soup, lab, reg, factor=STUD_SCALE, max_tris=20):
    """Enlarge the tiny stud islands about the centre of their base so they read at game scale and flag them.
    Every STUD_DROP-th stud of the skirt (ordered top-down, left-right) is dropped to save triangles.
    Returns the keep mask over triangles."""
    nrm, area = soup.tri_n()
    C = soup.tri_c()
    keep = np.ones(len(soup.T), dtype=bool)
    studs = []
    for l in np.unique(lab):
        idx = np.nonzero(lab == l)[0]
        if len(idx) <= max_tris:
            studs.append((l, idx))
    studs.sort(key=lambda t: (-round(float(C[t[1], 2].mean()) / 0.03), float(C[t[1], 0].mean())))
    for rank, (l, idx) in enumerate(studs):
        if STUD_DROP and rank % STUD_DROP == 1 and reg[idx[0]] in ("tassets", "belt"):
            keep[idx] = False
            continue
        soup.stud[idx] = True
        vs = np.unique(soup.T[idx])
        axis = (nrm[idx] * area[idx, None]).sum(0)
        ln = np.linalg.norm(axis)
        if ln < 1e-9:
            continue
        axis /= ln
        P = soup.V[vs]
        h = P @ axis
        base = P[h <= h.min() + 0.25 * max(h.max() - h.min(), 1e-9)].mean(0)
        soup.V[vs] = base + (P - base) * factor
    return keep


# ---------------------------------------------------------------------------
# bmesh helpers (cuts, caps)
# ---------------------------------------------------------------------------
LAYERS = ["g", "b", "l", "d", "m", "lum", "cap", "stud"]


def bm_layers(bm):
    out = []
    for nme in LAYERS:
        lay = bm.faces.layers.float.get(nme)
        out.append(lay if lay is not None else bm.faces.layers.float.new(nme))
    return out


def bm_from_soup(sp):
    bm = bmesh.new()
    lay = bm_layers(bm)
    verts = [bm.verts.new(tuple(float(c) for c in v)) for v in sp.V]
    for i, t in enumerate(sp.T):
        try:
            f = bm.faces.new((verts[t[0]], verts[t[1]], verts[t[2]]))
        except ValueError:
            continue
        for k in range(5):
            f[lay[k]] = float(sp.F[i, k])
        f[lay[5]] = float(sp.lum[i])
        f[lay[6]] = 0.0
        f[lay[7]] = 1.0 if sp.stud[i] else 0.0
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    return bm


def bm_to_soup(bm):
    lay = bm_layers(bm)
    bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="BEAUTY", ngon_method="BEAUTY")
    bm.verts.index_update()
    bm.verts.ensure_lookup_table()
    used = sorted({v.index for f in bm.faces for v in f.verts})
    remap = {o: i for i, o in enumerate(used)}
    V = np.array([bm.verts[o].co[:] for o in used], dtype=np.float64) if used else np.zeros((0, 3))
    T = np.array([[remap[v.index] for v in f.verts] for f in bm.faces], dtype=np.int64)
    F = np.array([[f[lay[k]] for k in range(5)] for f in bm.faces], dtype=np.float32)
    lum = np.array([f[lay[5]] for f in bm.faces], dtype=np.float32)
    cap = np.array([f[lay[6]] for f in bm.faces], dtype=np.float32)
    stud = np.array([f[lay[7]] > 0.5 for f in bm.faces], dtype=bool)
    return V, T, F, lum, cap, stud


def boundary_loops(bm, edges=None):
    bm.verts.index_update()
    bm.edges.index_update()
    be = [e for e in (bm.edges if edges is None else edges) if e.is_boundary]
    seen = set()
    loops = []
    vedges = defaultdict(list)
    for e in be:
        for v in e.verts:
            vedges[v.index].append(e)
    for e in be:
        if e.index in seen:
            continue
        comp, stack = [], [e]
        seen.add(e.index)
        while stack:
            cur = stack.pop()
            comp.append(cur)
            for v in cur.verts:
                for o in vedges[v.index]:
                    if o.index not in seen:
                        seen.add(o.index)
                        stack.append(o)
        loops.append(comp)
    return loops


def point_in_poly(pt, poly):
    x, y = pt
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-30) + xi:
            inside = not inside
        j = i
    return inside


def order_loop(loop):
    adj = defaultdict(list)
    for e in loop:
        a, b = e.verts
        adj[a.index].append(b.index)
        adj[b.index].append(a.index)
    if any(len(v) != 2 for v in adj.values()):
        return None
    start = next(iter(adj))
    cyc = [start]
    prev, cur = None, start
    while True:
        nxt = [n for n in adj[cur] if n != prev]
        nx = nxt[0]
        if nx == start:
            break
        cyc.append(nx)
        prev, cur = cur, nx
        if len(cyc) > len(adj):
            return None
    return cyc if len(cyc) == len(adj) else None


def orient_faces(bm, faces):
    """Make `faces` winding-consistent with the neighbouring faces that are not in the set."""
    fix = set(faces)
    done = set(f for f in bm.faces if f not in fix)
    progress = True
    while fix and progress:
        progress = False
        for f in list(fix):
            for l in f.loops:
                other = None
                for l2 in l.edge.link_loops:
                    if l2.face is not f and l2.face in done:
                        other = l2
                        break
                if other is None:
                    continue
                if l.vert == other.vert:
                    f.normal_flip()
                fix.discard(f)
                done.add(f)
                progress = True
                break


def cap_loops(bm, loops, flag=1.0, min_edges=6):
    """Close boundary loops (edge lists) with triangle_fill; a loop lying inside a bigger one (projected on
    the biggest loop's plane) is skipped so a double-walled mouth is closed by one disc."""
    loops = [lp for lp in loops if len(lp) >= min_edges]
    if not loops:
        return 0
    lay = bm_layers(bm)
    keep = list(range(len(loops)))
    if len(loops) > 1:
        cycles = [order_loop(lp) for lp in loops]
        pts = [np.array([bm.verts[i].co[:] for i in cyc]) if cyc else None for cyc in cycles]
        allp = np.concatenate([p for p in pts if p is not None]) if any(p is not None for p in pts) else None
        if allp is not None:
            c = allp.mean(0)
            u, sv, vt = np.linalg.svd(allp - c, full_matrices=False)
            ax = vt[:2]
            proj = [((p - c) @ ax.T) if p is not None else None for p in pts]
            keep = []
            for i in range(len(loops)):
                inside = False
                if proj[i] is not None:
                    for j in range(len(loops)):
                        if i != j and proj[j] is not None and len(proj[j]) >= 3 and len(proj[j]) > len(proj[i]):
                            if point_in_poly(tuple(proj[i][0]), proj[j].tolist()):
                                inside = True
                                break
                if not inside:
                    keep.append(i)
    edges = [e for i in keep for e in loops[i]]
    before = set(bm.faces)
    bmesh.ops.triangle_fill(bm, edges=edges, use_beauty=True, use_dissolve=False)
    new = [f for f in bm.faces if f not in before]
    for f in new:
        f[lay[6]] = flag
        for i in range(5):
            f[lay[i]] = 0.0
        f[lay[5]] = 0.0
        f[lay[7]] = 0.0
    orient_faces(bm, new)
    return len(new)


def bisect(bm, co, no, keep):
    """Planar cut; keep='pos' keeps the side the normal points to."""
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, dist=1e-7,
                           clear_inner=(keep == "pos"), clear_outer=(keep == "neg"))
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()


def closed_cut(bm, z, keep, min_edges=8):
    """Cut at model z and cap the new boundary loops (those at the plane)."""
    bisect(bm, (0, 0, z), (0, 0, 1), keep)
    loops = [lp for lp in boundary_loops(bm)
             if len(lp) >= min_edges and all(abs(v.co.z - z) < 1e-5 for e in lp for v in e.verts)]
    return cap_loops(bm, loops, 1.0, min_edges)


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
    role = role.copy()
    pr = {RIDX[r] for r in protect}
    min_comp = min_comp or {"glow": 2, "trim": 3, "panel": 6, "armor2": 6, "steel": 3, "dark": 4, "armor": 4, "glass": 2}
    n = len(role)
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


def classify(V, T, F, lum, cap, kind, stud=None):
    n, area = tri_normals(V, T)
    nt = len(T)
    role = np.full(nt, RIDX["armor"], dtype=np.int64)
    green = F[:, 0] > 0.22
    bronze = F[:, 1] > (0.30 if kind in ("leg", "stud", "tassel") else 0.55)
    light = (F[:, 2] > 0.40) & (lum > 0.45)
    up = n[:, 2]
    if kind == "tassel":
        role[:] = RIDX["panel"]
        role[bronze] = RIDX["trim"]
    elif kind == "stud":
        role[:] = RIDX["trim"]
    elif kind == "leg":
        role[(F[:, 2] > 0.40) & (lum > 0.40) & (up > -0.05)] = RIDX["panel"]
        role[(up < -0.50) | (lum < 0.07)] = RIDX["armor2"]
        role[bronze] = RIDX["trim"]
        role[green] = RIDX["glow"]
    else:
        role[light & (up > 0.25) & (lum > 0.50)] = RIDX["panel"]
        role[(up < -0.50) | (lum < 0.08)] = RIDX["armor2"]
        role[bronze] = RIDX["trim"]
        role[green] = RIDX["glow"]
    role[cap > 0.5] = RIDX["armor2"]
    role[cap > 1.5] = RIDX["steel"]
    if stud is not None:
        role[stud] = RIDX["trim"]
    return role


def smooth_feature(V, T, iters=3, lam=0.45, feat=50.0):
    """Laplacian smoothing that leaves sharp features and open boundaries alone (removes the crumpled look)."""
    n, _ = tri_normals(V, T)
    nv = len(V)
    nbr = [set() for _ in range(nv)]
    vf = [[] for _ in range(nv)]
    ecount = defaultdict(int)
    for i, t in enumerate(T):
        for a in range(3):
            nbr[t[a]].update((int(t[(a + 1) % 3]), int(t[(a + 2) % 3])))
            vf[t[a]].append(i)
            u, w = int(t[a]), int(t[(a + 1) % 3])
            ecount[(min(u, w), max(u, w))] += 1
    fixed = np.zeros(nv, dtype=bool)
    for (u, w), c in ecount.items():
        if c != 2:
            fixed[u] = fixed[w] = True
    cosf = math.cos(math.radians(feat))
    for v in range(nv):
        ns = n[vf[v]]
        if len(ns) > 1 and (ns @ ns.T).min() < cosf:
            fixed[v] = True
    V = V.copy()
    for _ in range(iters):
        W = V.copy()
        for v in range(nv):
            if fixed[v] or not nbr[v]:
                continue
            W[v] = V[v] + lam * (V[list(nbr[v])].mean(0) - V[v])
        V = W
    return V


def decimate_main(sp, ratio):
    """Gentle collapse decimation of the (already smoothed) main shell of a leg; small islands are untouched.
    Face statistics are transferred from the nearest original triangle."""
    lab = components(sp.T, np.ones(len(sp.T), dtype=bool))
    cnt = np.bincount(lab)
    big = cnt[lab] >= 200
    if ratio >= 0.999 or big.sum() == 0:
        return sp
    main = sp.sub(big)
    me = bpy.data.meshes.new("dec")
    me.from_pydata([tuple(v) for v in main.V], [], [tuple(int(i) for i in t) for t in main.T])
    me.update()
    ob = bpy.data.objects.new("dec", me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new("d", "DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)
    V2 = np.array([v.co[:] for v in ob.data.vertices], dtype=np.float64)
    ob.data.calc_loop_triangles()
    T2 = np.array([list(t.vertices) for t in ob.data.loop_triangles], dtype=np.int64)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    c_old = main.V[main.T].mean(1)
    c_new = V2[T2].mean(1)
    d2 = ((c_new[:, None, :] - c_old[None, :, :]) ** 2).sum(-1)
    nn = d2.argmin(1)
    new_main = Soup(V2, T2, main.F[nn], main.lum[nn], main.stud[nn])
    rest = sp.sub(~big)
    V = np.concatenate([new_main.V, rest.V])
    T = np.concatenate([new_main.T, rest.T + len(new_main.V)])
    return Soup(V, T, np.concatenate([new_main.F, rest.F]), np.concatenate([new_main.lum, rest.lum]),
                np.concatenate([new_main.stud, rest.stud]))


def tuck_stub(bm, z, cxy, k=0.84, h=0.05, flag=2.0, ring_n=14):
    """After a cut at model z (lower part kept): close every cut loop with a coarse tapered stub (ring_n verts,
    inset by k towards the leg axis and raised by h).  The stub dives into the thigh shell; it reads as exposed
    joint metal when the knee bends.  The dense cut loop is stitched to the coarse ring with a triangle strip."""
    lay = bm_layers(bm)
    loops = [lp for lp in boundary_loops(bm)
             if len(lp) >= 8 and all(abs(v.co.z - z) < 1e-5 for e in lp for v in e.verts)]
    new = []
    for lp in loops:
        cyc = order_loop(lp)
        if cyc is None:
            continue
        old = [bm.verts[vi] for vi in cyc]
        n = len(old)
        seg = [(old[(i + 1) % n].co - old[i].co).length for i in range(n)]
        cum = np.concatenate([[0.0], np.cumsum(seg)])
        tot = cum[-1]
        m = min(ring_n, n)
        pick = sorted({int(np.argmin(np.abs(cum[:n] - tot * j / m))) for j in range(m)})
        m = len(pick)
        ring = []
        for i in pick:
            p = old[i].co
            ring.append(bm.verts.new((cxy[0] + (p.x - cxy[0]) * k, cxy[1] + (p.y - cxy[1]) * k, z + h)))
        # apex of every old edge = coarse vertex whose arc interval contains the edge midpoint
        starts = [cum[i] for i in pick]

        def apex(a):
            mid = (cum[a] + cum[a + 1]) / 2.0
            j = m - 1
            for q in range(m):
                if mid < starts[q]:
                    j = q - 1
                    break
            return j % m

        prev = None
        for a in range(n):
            j = apex(a)
            b = (a + 1) % n
            try:
                new.append(bm.faces.new((old[a], old[b], ring[j])))
            except ValueError:
                pass
            if prev is not None and prev != j:
                try:
                    new.append(bm.faces.new((old[a], ring[prev], ring[j])))
                except ValueError:
                    pass
            prev = j
        # close the seam where the loop wraps around
        j0 = apex(0)
        if prev != j0:
            try:
                new.append(bm.faces.new((old[0], ring[prev], ring[j0])))
            except ValueError:
                pass
        try:
            new.append(bm.faces.new(ring))
        except ValueError:
            pass
    for f in new:
        f[lay[6]] = flag
        for i in range(5):
            f[lay[i]] = 0.0
        f[lay[5]] = 0.0
        f[lay[7]] = 0.0
    orient_faces(bm, new)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    return len(new)


# ---------------------------------------------------------------------------
# Procedural flat cloth (banner front, back cloth) in the model frame
# ---------------------------------------------------------------------------
def ear_clip(P):
    """Triangulate a simple CCW polygon (list of (x,z)). Returns index triples."""
    idx = list(range(len(P)))
    tris = []
    guard = 0
    while len(idx) > 3 and guard < 1000:
        guard += 1
        for k in range(len(idx)):
            i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            a, b, c = P[i0], P[i1], P[i2]
            cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if cross <= 1e-12:
                continue
            ok = True
            for j in idx:
                if j in (i0, i1, i2):
                    continue
                p = P[j]
                d1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
                d2 = (c[0] - b[0]) * (p[1] - b[1]) - (c[1] - b[1]) * (p[0] - b[0])
                d3 = (a[0] - c[0]) * (p[1] - c[1]) - (a[1] - c[1]) * (p[0] - c[0])
                if d1 >= -1e-12 and d2 >= -1e-12 and d3 >= -1e-12:
                    ok = False
                    break
            if ok:
                tris.append((i0, i1, i2))
                idx.pop(k)
                break
        else:
            break
    if len(idx) == 3:
        tris.append(tuple(idx))
    return tris


class Prim:
    """Accumulates procedural triangles (V, T, role)."""

    def __init__(self):
        self.V, self.T, self.R = [], [], []

    def prism(self, outline, yf, yb, role):
        """Slab: outline = CCW polygon in (x,z) (x right, z up, viewed from the front); yf(z)/yb(z) front/back planes."""
        n = len(outline)
        base = len(self.V)
        for x, z in outline:
            self.V.append((x, yf(z), z))
        for x, z in outline:
            self.V.append((x, yb(z), z))
        tris = ear_clip(outline)
        for a, b, c in tris:
            self.T.append((base + a, base + b, base + c))
            self.R.append(RIDX[role])
            self.T.append((base + n + a, base + n + c, base + n + b))
            self.R.append(RIDX[role])
        for i in range(n):
            j = (i + 1) % n
            self.T.append((base + i, base + n + i, base + n + j))
            self.R.append(RIDX[role])
            self.T.append((base + i, base + n + j, base + j))
            self.R.append(RIDX[role])

    def arrays(self):
        return np.array(self.V, dtype=np.float64), np.array(self.T, dtype=np.int64), np.array(self.R, dtype=np.int64)


def banner_prim():
    """Front banner: flat swallowtail cloth with bronze border (model frame, hangs from z=0.405)."""
    pr = Prim()
    hw = 0.09
    yf = lambda z: FRONT_Y0 + FRONT_SLOPE * (z + 0.07) - 0.004
    yb = lambda z: yf(z) + BANNER_T
    out = [(-hw, -0.165), (-0.05, -0.215), (0.0, -0.145), (0.05, -0.215), (hw, -0.165), (hw, 0.405), (-hw, 0.405)]
    pr.prism(out, yf, yb, "armor2")
    yft = lambda z: yf(z) - 0.007
    # bronze lozenge spine
    for zc, hw_, hh in ((0.29, 0.042, 0.058), (0.13, 0.042, 0.058), (-0.03, 0.042, 0.058)):
        pr.prism([(0.0, zc - hh), (hw_, zc), (0.0, zc + hh), (-hw_, zc)], lambda z: yf(z) - 0.005, yb, "trim")
    # side borders
    bw = 0.015
    pr.prism([(-hw, -0.165), (-hw + bw, -0.165), (-hw + bw, 0.38), (-hw, 0.38)], yft, yb, "trim")
    pr.prism([(hw - bw, -0.165), (hw, -0.165), (hw, 0.38), (hw - bw, 0.38)], yft, yb, "trim")
    # swallowtail hem bands
    lower = [(-hw, -0.165), (-0.05, -0.215), (0.0, -0.145), (0.05, -0.215), (hw, -0.165)]
    upper = [(x, z + 0.02) for x, z in lower]
    pr.prism(lower + upper[::-1], yft, yb, "trim")
    return pr


def backcloth_prim():
    pr = Prim()
    hw = 0.09
    yf = lambda z: BACK_Y0 + BACK_SLOPE * (z - 0.4)
    yb = lambda z: yf(z) + BANNER_T
    out = [(-hw, -0.17), (-0.05, -0.20), (0.0, -0.14), (0.05, -0.20), (hw, -0.17), (hw, 0.405), (-hw, 0.405)]
    pr.prism(out, yf, yb, "armor2")
    bw = 0.014
    yfb = lambda z: yb(z) + 0.007
    ybb = lambda z: yb(z) - 0.002
    pr.prism([(-hw, -0.17), (-hw + bw, -0.17), (-hw + bw, 0.38), (-hw, 0.38)], lambda z: yb(z) - 0.002, lambda z: yb(z) + 0.007, "trim")
    pr.prism([(hw - bw, -0.17), (hw, -0.17), (hw, 0.38), (hw - bw, 0.38)], lambda z: yb(z) - 0.002, lambda z: yb(z) + 0.007, "trim")
    return pr


# ---------------------------------------------------------------------------
# Transforms: model frame -> work frame B (hips at z=1.60)
# ---------------------------------------------------------------------------
_KZ = np.array([k[0] for k in Z_KNOTS])
_KW = np.array([k[1] for k in Z_KNOTS])


def fz_arr(z):
    z = np.asarray(z, dtype=np.float64)
    w = np.interp(z, _KZ, _KW)
    lo = _KZ[0]
    hi = _KZ[-1]
    s0 = (_KW[1] - _KW[0]) / (_KZ[1] - _KZ[0])
    s1 = (_KW[-1] - _KW[-2]) / (_KZ[-1] - _KZ[-2])
    w = np.where(z < lo, _KW[0] + (z - lo) * s0, w)
    w = np.where(z > hi, _KW[-1] + (z - hi) * s1, w)
    return w


def skirt_xf(V):
    z = V[:, 2]
    t = np.clip((z - SKIRT_BULGE[0]) / (SKIRT_BULGE[1] - SKIRT_BULGE[0]), 0, 1)
    gx = S_SKIRT * (1.0 + SKIRT_BULGE[2] * t * t * (3 - 2 * t))
    return np.stack([gx * V[:, 0], S_SKIRT * V[:, 1], fz_arr(z)], 1)


def leg_axis(V, side):
    """Centre line of a leg: per z-bin bbox centre in x/y, smoothed (model frame)."""
    zs = np.arange(-0.49, 0.07, 0.03)
    cx, cy = [], []
    for z0 in zs:
        m = (V[:, 2] >= z0 - 0.015) & (V[:, 2] < z0 + 0.045)
        if m.sum() < 4:
            cx.append(np.nan)
            cy.append(np.nan)
            continue
        cx.append((V[m, 0].min() + V[m, 0].max()) / 2)
        cy.append((V[m, 1].min() + V[m, 1].max()) / 2)
    cx, cy = np.array(cx), np.array(cy)
    ok = ~np.isnan(cx)
    zc = zs + 0.015
    # quadratic fit keeps the axis smooth
    px = np.polyfit(zc[ok], cx[ok], 2)
    py = np.polyfit(zc[ok], cy[ok], 2)
    return px, py


def leg_xf(V, side, axis, taper=None):
    px, py = axis
    z = V[:, 2]
    cx = np.polyval(px, np.clip(z, -0.49, 0.06))
    cy = np.polyval(py, np.clip(z, -0.49, 0.06))
    dx = V[:, 0] - cx
    dy = V[:, 1] - cy
    if taper is not None:
        k = taper(z)
        dx = dx * k
        dy = dy * k
    X = side * 0.34 + S_LEG * dx
    Y = S_LEG * dy - LEG_DEPTH_SHIFT
    return np.stack([X, Y, fz_arr(z)], 1)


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
    loops = np.array([list(p.loop_indices) for p in me.polygons], dtype=np.int64)
    bpy.data.meshes.remove(me)
    return cn, loops


def b2g(V):
    return np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)


def export_piece(Vb, T, role, joint, angle=45.0):
    """Vb in work frame B (absolute). Returns the venom.json piece body (bbox/tris/roles), joint-relative game axes."""
    jb = np.array(JOINTS_B[joint])
    jg = np.array([jb[0], jb[2], -jb[1]])
    cn, loops = corner_normals(Vb, T, angle)       # normals in B frame
    V = b2g(Vb) - jg
    cng = np.stack([cn[:, 0], cn[:, 2], -cn[:, 1]], 1)
    gmin, gmax = V.min(0), V.max(0)
    size = np.maximum(gmax - gmin, 1e-6)
    out = {}
    by_role = defaultdict(list)
    for fi in range(len(T)):
        by_role[ROLES[role[fi]]].append(fi)
    for r, faces in by_role.items():
        vmap = {}
        pos, nor, idx = [], [], []
        for fi in faces:
            # B->game flips handedness? (x,y,z)->(x,z,-y) is a rotation (det +1): winding preserved
            for k in range(3):
                v = V[T[fi, k]]
                nrm = cng[loops[fi, k]]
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
        out[r] = {
            "pos": base64.b64encode(struct.pack("<%dh" % len(pos), *pos)).decode("ascii"),
            "nor": base64.b64encode(struct.pack("<%db" % len(nor), *nor)).decode("ascii"),
            "idx": base64.b64encode(struct.pack("<%dH" % len(idx), *idx)).decode("ascii"),
        }
    return {"bbox": [[round(float(gmin[i]), 4) for i in range(3)], [round(float(gmax[i]), 4) for i in range(3)]],
            "tris": int(len(T)), "roles": out}


# ---------------------------------------------------------------------------
# Debug rendering (work frame B)
# ---------------------------------------------------------------------------
def make_obj(V, T, name):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in V], [], [tuple(int(i) for i in t) for t in T])
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def role_material(name, rgb=None):
    m = bpy.data.materials.get("role_" + name)
    if not m:
        m = bpy.data.materials.new("role_" + name)
        m.diffuse_color = (*(rgb or ROLE_DISP.get(name, (.5, .5, .5))), 1)
    return m


def dbg_setup(w, h):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "MATERIAL"
    sc.view_settings.view_transform = "Standard"
    wd = bpy.data.worlds.new("W")
    sc.world = wd
    wd.color = (0.05, 0.05, 0.07)
    cd = bpy.data.cameras.new("C")
    cam = bpy.data.objects.new("C", cd)
    sc.collection.objects.link(cam)
    sc.camera = cam
    cd.type = "ORTHO"
    return cam


def dbg_shoot(cam, path, direction, ortho, center):
    d = Vector(direction).normalized()
    cam.location = Vector(center) + d * 10
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = ortho
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def debug_pieces(pieces, tag, views=None):
    """pieces: name -> (Vb, T, role). Role-coloured renders from the front (-Y), back, side, quarter."""
    objs = []
    for name, (V, T, R) in pieces.items():
        ob = make_obj(V, T, name)
        present = sorted(set(R.tolist()))
        for r in present:
            ob.data.materials.append(role_material(ROLES[r]))
        for i, p in enumerate(ob.data.polygons):
            p.material_index = present.index(int(R[i]))
        objs.append(ob)
    cam = dbg_setup(560, 840)
    for nm, d in views or (("front", (0, -1, 0.1)), ("q", (0.7, -0.7, 0.3)), ("side", (1, 0, 0.1)), ("back", (0, 1, 0.1))):
        dbg_shoot(cam, os.path.join(DEBUG, "%s-%s.png" % (tag, nm)), d, 2.1, (0, 0, 0.95))
    for ob in objs:
        bpy.data.objects.remove(ob)


# ---------------------------------------------------------------------------
# Pieces
# ---------------------------------------------------------------------------
def solid_roles(sp, kind, regularise_it=True):
    V, T, F, lum = sp.V, sp.T, sp.F, sp.lum
    cap = np.zeros(len(T), dtype=np.float32)
    role = classify(V, T, F, lum, cap, kind, sp.stud)
    if regularise_it:
        role = regularise(role, adjacency(T))
    return role


def knee_lens(side, y0, kx, kz):
    """Bold glowing knee disc (bronze ring + green lens) standing proud of the front of the knee (model frame)."""
    pr = Prim()
    rzf = S_LEG / 1.55   # compensate the anisotropic leg scale so the disc stays round
    for r, yf, role in ((0.046, y0 - 0.012, "trim"), (0.030, y0 - 0.021, "glow")):
        out = [(kx + r * math.cos(a), kz + r * rzf * math.sin(a)) for a in [2 * math.pi * k / 10 for k in range(10)]]
        pr.prism(out, lambda z, yf=yf: yf, lambda z, y0=y0: y0 + 0.03, role)
    return pr


def build_legs(soup, reg):
    """Returns {thighL, shinL, thighR, shinR}: (Vb, T, role)."""
    out = {}
    C = soup.tri_c()
    for side, nm in ((1, "L"), (-1, "R")):
        sel = reg == "leg" + nm
        sp = soup.sub(sel)
        sp.V = smooth_feature(sp.V, sp.T, SMOOTH[0], SMOOTH[1], SMOOTH[2])
        n0 = len(sp.T)
        sp = decimate_main(sp, LEG_DECIMATE)
        print('  leg', nm, 'tris', n0, '->', len(sp.T))
        axis = leg_axis(sp.V, side)
        # knee disc centre from the model's own glow faces
        g = sel & (soup.F[:, 0] > 0.22) & (C[:, 2] > -0.08) & (C[:, 2] < 0.03)
        kx, y0, kz = float(C[g, 0].mean()), float(C[g, 1].min()), float(C[g, 2].mean())
        bm = bm_from_soup(sp)
        # close the open top (hidden inside the skirt)
        cap_loops(bm, [lp for lp in boundary_loops(bm) if len(lp) >= 12], 1.0, 12)
        # thigh: z >= seam (flat cap) ; shin: z <= seam, closed by a tapered stub that dives into the thigh
        bt = bm.copy()
        closed_cut(bt, KNEE_SEAM_Z, "pos")
        bs = bm.copy()
        bisect(bs, (0, 0, KNEE_SEAM_Z), (0, 0, 1), "neg")
        cxy = (float(np.polyval(axis[0], KNEE_SEAM_Z)), float(np.polyval(axis[1], KNEE_SEAM_Z)))
        tuck_stub(bs, KNEE_SEAM_Z, cxy, k=0.84, h=KNEE_OVERLAP)
        bm.free()
        for key, b_ in (("thigh", bt), ("shin", bs)):
            V, T, F, lum, cap, stud = bm_to_soup(b_)
            b_.free()
            R = classify(V, T, F, lum, cap, "leg", stud)
            R = regularise(R, adjacency(T))
            R[cap > 1.5] = RIDX["steel"]
            Vb = leg_xf(V, side, axis, None)
            if key == "thigh":
                lv, lt, lr = knee_lens(side, y0, kx, kz).arrays()
                Vb, T, R = cat_parts([(Vb, T, R), (leg_xf(lv, side, axis, None), lt, lr)])
            out[key + nm] = (Vb, T, R)
    return out


def build_skirt(soup, reg):
    """belt, tassets (rigid, hips) and banner (sway, hips): (Vb, T, role)."""
    out = {}
    sp = soup.sub(reg == "belt")
    R = solid_roles(sp, "tile")
    out["belt"] = (skirt_xf(sp.V), sp.T, R)
    sp = soup.sub(reg == "tassets")
    R = solid_roles(sp, "tile")
    parts = [(skirt_xf(sp.V), sp.T, R)]
    bp = backcloth_prim()
    V, T, Rr = bp.arrays()
    parts.append((skirt_xf(V), T, Rr))
    out["tassets"] = cat_parts(parts)
    # banner = flat cloth + the model's tassels
    bp = banner_prim()
    V, T, Rr = bp.arrays()
    parts = [(skirt_xf(V), T, Rr)]
    sp = soup.sub(reg == "tassel")
    R = classify(sp.V, sp.T, sp.F, sp.lum, np.zeros(len(sp.T), dtype=np.float32), "tassel")
    parts.append((skirt_xf(sp.V), sp.T, regularise(R, adjacency(sp.T))))
    out["banner"] = cat_parts(parts)
    return out


def cat_parts(parts):
    Vs, Ts, Rs, off = [], [], [], 0
    for V, T, R in parts:
        Vs.append(V)
        Ts.append(T + off)
        Rs.append(R)
        off += len(V)
    return np.concatenate(Vs), np.concatenate(Ts), np.concatenate(Rs)


# ---------------------------------------------------------------------------
def main():
    with open(FRAG) as source:
        previous = json.load(source)
    soup = load_source()
    print("welded: verts", len(soup.V), "tris", len(soup.T))
    reg = segment(soup)
    reg, lab = islandize(soup, reg)
    keep = scale_studs(soup, lab, reg)
    soup = soup.sub(keep)
    reg = reg[keep]
    print("regions", {k: int((reg == k).sum()) for k in np.unique(reg)}, "stud tris", int(soup.stud.sum()))
    pieces = {}
    pieces.update(build_skirt(soup, reg))
    pieces.update(build_legs(soup, reg))
    if DEBUG:
        os.makedirs(DEBUG, exist_ok=True)
        debug_pieces(pieces, "pieces")
    spec = {"belt": ("hips", None), "tassets": ("hips", None),
            "banner": ("hips", {"axis": [1, 0, 0], "amp": 0.055, "pivot": [0.0, 0.03, 0.3]}),
            "thighL": ("hipL", None), "thighR": ("hipR", None), "shinL": ("kneeL", None), "shinR": ("kneeR", None)}
    out_pieces = {}
    total = 0
    for name, (joint, sway) in spec.items():
        Vb, T, R = pieces[name]
        pj = export_piece(Vb, T, R, joint)
        entry = {"part": "l3", "joint": joint}
        if sway:
            entry["sway"] = sway
        entry.update(pj)
        out_pieces[name] = entry
        total += pj["tris"]
        rc = {ROLES[r]: int((R == r).sum()) for r in sorted(set(R.tolist()))}
        print("PIECE", name, "tris", pj["tris"], "bbox", pj["bbox"], rc)
    for name in ("bootL", "bootR"):
        out_pieces[name] = previous["pieces"][name]
        total += previous["pieces"][name]["tris"]
    frag = {"pieces": out_pieces, "anchors": {}}
    txt = json.dumps(frag, separators=(",", ":"))
    with open(FRAG, "w") as f:
        f.write(txt)
    print("FRAG_BYTES", len(txt.encode("utf-8")), "TRIS", total)
    print("DONE")


if __name__ == "__main__":
    main()
