"""ELECTRIC family Blender helpers (run inside `blender --background --factory-startup --python ...`).

Generic parts of the Venom recipes (art/venom/build_torso_lp.py), re-written for the electric palette:
  * load_glb      import a Tripo GLB, weld, orient into GAME axes, sample the baked colour texture per triangle
                  straight into the eight palette roles (armor yellow, armor2 navy, panel pale, steel, dark, trim,
                  glow cyan, glass)
  * plane cuts    bmesh bisect with a flat convex cap, island filter, optional hidden-face cull
  * regularise    spatial role smoothing (no speckle under the toon shader)
  * export        corner normals (45 degree hard edge), Int16/Int8/Uint16 quantised piece in the venom.json schema
Tripo meshes are NEVER decimated or remeshed here (hard-won lesson): only oriented, scaled, split, capped, classified.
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

ROLES = ["armor", "armor2", "panel", "steel", "dark", "trim", "glow", "glass"]
RIDX = {r: i for i, r in enumerate(ROLES)}
NC = len(ROLES)
NL = NC + 2  # face layers: class fractions, luminance, cap flag
HERE = os.path.dirname(os.path.abspath(__file__))


class Soup:
    """Welded triangle soup in GAME axes with per-triangle role fractions F (M x NC) and luminance."""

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

    def copy(self):
        return Soup(self.V.copy(), self.T.copy(), self.F.copy(), self.lum.copy())


# ---------------------------------------------------------------------------
# texture -> roles
# ---------------------------------------------------------------------------

def classify_rgb(C):
    """C (...,3) in 0..1 (as stored in the baked image). Returns role index array."""
    r, g, b = C[..., 0], C[..., 1], C[..., 2]
    mx = C.max(-1)
    mn = C.min(-1)
    d = mx - mn
    sat = d / np.maximum(mx, 1e-6)
    h = np.zeros_like(mx)
    dd = np.maximum(d, 1e-6)
    h = np.where(mx == r, ((g - b) / dd) % 6, h)
    h = np.where(mx == g, (b - r) / dd + 2, h)
    h = np.where(mx == b, (r - g) / dd + 4, h)
    h = h * 60.0
    role = np.full(mx.shape, RIDX["armor"], dtype=np.int64)
    low = sat < 0.2
    cyan = (~low) & (h >= 150) & (h < 208)
    yellow = (~low) & (h >= 22) & (h < 78)
    blue = (~low) & (h >= 208) & (h < 268)
    purple = (~low) & (h >= 268) & (h < 345)
    red = (~low) & ((h >= 345) | (h < 22))
    green = (~low) & (h >= 78) & (h < 150)
    role[yellow] = np.where(mx[yellow] >= 0.42, RIDX["armor"], RIDX["armor2"])
    role[red] = np.where(mx[red] >= 0.55, RIDX["armor"], RIDX["armor2"])
    role[green] = RIDX["steel"]
    role[purple] = RIDX["armor2"]
    role[blue] = np.where(mx[blue] < 0.5, RIDX["armor2"], np.where(sat[blue] > 0.35, RIDX["steel"], RIDX["panel"]))
    cy = np.where(mx >= 0.7, np.where(sat >= 0.18, RIDX["glow"], RIDX["glass"]), np.where(mx >= 0.42, RIDX["trim"], RIDX["armor2"]))
    role[cyan] = cy[cyan]
    role[low] = np.where(mx[low] > 0.62, RIDX["panel"], np.where(mx[low] > 0.3, RIDX["steel"], RIDX["dark"]))
    role[mx < 0.17] = RIDX["dark"]
    # near-white with a hint of cyan: pale panel unless very saturated cyan
    return role


def sample_roles(img, uvs, tl, srgb_decode=False):
    """Per-triangle role fractions (M x NC) from 15 barycentric samples of the base colour image."""
    W, H = img.size
    px = np.empty(W * H * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(H, W, 4)[:, :, :3]
    if srgb_decode:
        px = np.where(px <= 0.0031308, px * 12.92, 1.055 * np.power(np.maximum(px, 1e-9), 1 / 2.4) - 0.055)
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
    role = classify_rgb(C)
    F = np.stack([(role == k).mean(1) for k in range(NC)], 1).astype(np.float32)
    return F, C.max(-1).mean(1).astype(np.float32)


# GLB import frame -> GAME frame (+X character left, +Y up, +Z front). Tripo GLBs import into Blender (Z up) with the
# character looking along +X or -Y depending on the endpoint; `front` names the import axis the character faces and
# `left` the import axis of the character's left. The caller picks them after looking at the model.
def load_glb(path, front="+x", left="+y", yaw_deg=0.0, weld=1e-5):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    obs = [o for o in bpy.data.objects if o.type == "MESH"]
    # one mesh expected; join if the importer produced several
    if len(obs) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for o in obs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
        bpy.ops.object.join()
        obs = [bpy.context.view_layer.objects.active]
    ob = obs[0]
    bpy.context.view_layer.update()
    me = ob.data
    mw = np.array(ob.matrix_world)
    img = None
    for i in bpy.data.images:
        n = i.name.lower()
        if ("color" in n or "basecolor" in n or "base_color" in n) and "normal" not in n:
            img = i
            break
    if img is None and bpy.data.images:
        img = bpy.data.images[0]
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    uvs = np.empty(len(me.loops) * 2, dtype=np.float32)
    me.uv_layers[0].data.foreach_get("uv", uvs)
    uvs = uvs.reshape(-1, 2)
    co = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3).astype(np.float64)
    co = co @ mw[:3, :3].T + mw[:3, 3]
    tv = np.empty((nt, 3), dtype=np.int64)
    tl = np.empty((nt, 3), dtype=np.int64)
    for i, t in enumerate(me.loop_triangles):
        tv[i] = t.vertices
        tl[i] = t.loops
    F, lum = sample_roles(img, uvs, tl)
    ax = {"+x": (0, 1), "-x": (0, -1), "+y": (1, 1), "-y": (1, -1), "+z": (2, 1), "-z": (2, -1)}
    zi, zs = ax[front]
    xi, xs = ax[left]
    G = np.stack([co[:, xi] * xs, co[:, 2], co[:, zi] * zs], 1)
    if yaw_deg:
        a = math.radians(yaw_deg)
        c, s = math.cos(a), math.sin(a)
        G = np.stack([G[:, 0] * c + G[:, 2] * s, G[:, 1], -G[:, 0] * s + G[:, 2] * c], 1)
    key = np.round(G / weld).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    V = G[first]
    T = inv[tv]
    ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])
    # make winding outward if the importer flipped it (negative signed volume of the whole shell)
    P = V[T[ok]]
    vol = np.einsum("ij,ij->i", P[:, 0], np.cross(P[:, 1], P[:, 2])).sum()
    Tok = T[ok]
    if vol < 0:
        Tok = Tok[:, [0, 2, 1]]
    return Soup(V, Tok, F[ok], lum[ok])


def components(soup, mask=None):
    """Connected components (shared welded vertex) over the triangles in mask. Returns labels (-1 outside)."""
    if mask is None:
        mask = np.ones(len(soup.T), dtype=bool)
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


# ---------------------------------------------------------------------------
# bmesh helpers: planar cuts with a flat cap
# ---------------------------------------------------------------------------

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
        for i in range(NC):
            face[lay[i]] = float(f[i])
        face[lay[NC]] = float(lu)
        face[lay[NC + 1]] = 0.0
    bm.faces.ensure_lookup_table()
    return bm


def bm_layers(bm):
    return [bm.faces.layers.float.get("c%d" % i) for i in range(NL)]


def bm_to_soup(bm):
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    lay = bm_layers(bm)
    bm.verts.index_update()
    bm.faces.ensure_lookup_table()
    V = np.array([v.co[:] for v in bm.verts], dtype=np.float64)
    T = np.array([[v.index for v in f.verts] for f in bm.faces], dtype=np.int64)
    F = np.array([[f[lay[i]] for i in range(NC)] for f in bm.faces], dtype=np.float32)
    lum = np.array([f[lay[NC]] for f in bm.faces], dtype=np.float32)
    cap = np.array([f[lay[NC + 1]] for f in bm.faces], dtype=np.float32)
    return Soup(V, T, F, lum), cap


def bisect(bm, co, no, keep):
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
    """Keep the side `no` points to. The section is closed with ONE flat convex-hull cap (cap flag 1)."""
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
    a = Vector((1, 0, 0)) if abs(no.x) < 0.9 else Vector((0, 1, 0))
    u = no.cross(a).normalized()
    w = no.cross(u).normalized()
    Q = np.stack([(P - ctr) @ np.array(u[:]), (P - ctr) @ np.array(w[:])], 1)
    h = hull2d(Q.tolist())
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
    cen_v.co = cen_v.co - no * ((cen_v.co - co).dot(no))
    new = []
    for i in range(len(ring)):
        try:
            f = bm.faces.new((cen_v, ring[i], ring[(i + 1) % len(ring)]))
        except ValueError:
            continue
        if f.normal.dot(no) > 0:
            f.normal_flip()
        for k in range(NC + 1):
            f[lay[k]] = 0.0
        f[lay[NC + 1]] = 1.0
        new.append(f)
    bm.verts.index_update()
    bm.edges.index_update()
    bm.faces.ensure_lookup_table()
    return len(new)


def cut_region(soup, planes, region=None, min_island=12, caps=True):
    """Soup -> (Soup, cap) keeping triangles (optionally pre-masked by `region` over centroids) and cutting by planes
    [(point, normal), ...] (keep the side the normal points to)."""
    s = soup if region is None else soup.sub(region)
    bm = soup_to_bm(s)
    for pl in planes:
        co, no = pl[0], pl[1]
        plane_cut(bm, co, no, cap=(caps and (pl[2] if len(pl) > 2 else True)))
    if min_island:
        remove_small_islands(bm, min_island)
    out, cap = bm_to_soup(bm)
    bm.free()
    return out, cap


# ---------------------------------------------------------------------------
# roles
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


def pick_roles(F, glow_min=0.28, trim_min=0.4):
    role = F.argmax(1).astype(np.int64)
    role[F[:, RIDX["trim"]] >= trim_min] = RIDX["trim"]
    role[F[:, RIDX["glass"]] >= 0.5] = RIDX["glass"]
    role[F[:, RIDX["glow"]] >= glow_min] = RIDX["glow"]
    return role


def regularise(role, nb, min_comp=None, passes=2, protect=("glow", "trim")):
    role = role.copy()
    pr = {RIDX[r] for r in protect}
    min_comp = min_comp or {"glow": 2, "trim": 3, "panel": 5, "armor2": 6, "steel": 4, "dark": 4, "armor": 6, "glass": 2}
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


def roles_for(sp, cap=None, cap_role="dark"):
    """Default role assignment for a (cut) soup: texture majority, regularised; cap faces take `cap_role`."""
    role = pick_roles(sp.F)
    nb = adjacency(sp.T)
    role = regularise(role, nb)
    if cap is not None and cap_role:
        role[cap > 0.5] = RIDX[cap_role]
    return role


# ---------------------------------------------------------------------------
# hidden-face cull (only exterior triangles survive); slow python loop, use on cut pieces only
# ---------------------------------------------------------------------------

def view_dirs():
    out = []
    for el in (-25.0, 8.0, 35.0, 65.0):
        for k in range(12):
            az = 2 * math.pi * k / 12.0
            ce = math.cos(math.radians(el))
            out.append(Vector((math.sin(az) * ce, math.sin(math.radians(el)), math.cos(az) * ce)))
    out.append(Vector((0, 1, 0)))
    out.append(Vector((0, -1, 0)))
    return out


def cull_hidden(sp):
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


# ---------------------------------------------------------------------------
# transforms / assembly
# ---------------------------------------------------------------------------

def xf(V, sc, a, d):
    """(V - a) * sc + d, per axis."""
    return (np.asarray(V) - np.array(a)) * np.array(sc) + np.array(d)


def mirror_arrays(V, T):
    V2 = np.asarray(V).copy()
    V2[:, 0] = -V2[:, 0]
    return V2, np.asarray(T)[:, [0, 2, 1]]


def cat_parts(parts):
    Vs, Ts, Rs, off = [], [], [], 0
    for V, T, R in parts:
        Vs.append(V)
        Ts.append(np.asarray(T) + off)
        Rs.append(R)
        off += len(V)
    return np.concatenate(Vs), np.concatenate(Ts), np.concatenate(Rs)


def bbox(V):
    return np.asarray(V).min(0), np.asarray(V).max(0)


# ---------------------------------------------------------------------------
# export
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


def clean_mesh(V, T, R, name, eps_area=1e-9):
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
    und = defaultdict(int)
    for t in T:
        for a_, b_ in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            und[(min(a_, b_), max(a_, b_))] += 1
    bnd = sum(1 for v in und.values() if v == 1)
    nonman = sum(1 for v in und.values() if v > 2)
    print("CLEAN %-10s tris %d zero_area_removed %d boundary_edges %d nonmanifold %d" % (name, len(T), removed, bnd, nonman))
    return V, T, R


def write_fragment(path, pieces, meta, anchors=None):
    """pieces: name -> (V, T, R); meta: name -> {part, joint, sway?}. Writes {"pieces":..,"anchors":..}."""
    out = {"pieces": {}, "anchors": anchors or {}}
    total = 0
    for name, (V, T, R) in pieces.items():
        V, T, R = clean_mesh(V, T, R, name)
        pj = export_piece(V, T, R)
        entry = dict(meta[name])
        entry["bbox"] = pj["bbox"]
        entry["tris"] = pj["tris"]
        entry["roles"] = pj["roles"]
        out["pieces"][name] = entry
        total += pj["tris"]
        print("EXPORT %-12s %5d tris roles %s bbox %s" % (name, pj["tris"], pj["role_tris"], pj["bbox"]))
    txt = json.dumps(out, separators=(",", ":"))
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        f.write(txt)
    os.replace(tmp, path)
    print("FRAG %s bytes %d tris %d" % (os.path.basename(path), len(txt.encode("utf-8")), total))
    return total


def describe(soup, label=""):
    V = soup.V
    lo, hi = V.min(0), V.max(0)
    print("SOUP %s tris %d verts %d bbox x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]" % (label, len(soup.T), len(V), lo[0], hi[0], lo[1], hi[1], lo[2], hi[2]))
    r = pick_roles(soup.F)
    print("   roles:", {ROLES[k]: int((r == k).sum()) for k in range(NC)})


# ---------------------------------------------------------------------------
# preview sheet (Workbench, vertex colours = palette roles). Game axes -> Blender (x, -z, y): the front (+Z) faces the camera.
# ---------------------------------------------------------------------------
ROLE_HEX = {"armor": "#ffd814", "armor2": "#2a3a8a", "panel": "#eef4ff", "steel": "#6a7aa0", "dark": "#10132b",
            "trim": "#19c8ff", "glow": "#b8ffff", "glass": "#87f6ff"}


def _lin(h):
    c = [int(h[i:i + 2], 16) / 255.0 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def render_sheet(parts, outpath, views=("front", "quarter", "side", "back", "top"), res=520, label=None, ortho=True):
    """parts: list of (V, T, R) in game axes. Renders each view and tiles them in a row into `outpath` (PNG)."""
    import tempfile
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scn = bpy.context.scene
    scn.render.engine = "BLENDER_WORKBENCH"
    scn.render.resolution_x = scn.render.resolution_y = res
    scn.render.film_transparent = False
    scn.display.shading.light = "STUDIO"
    scn.display.shading.color_type = "VERTEX"
    scn.display.shading.show_cavity = False
    scn.display.shading.show_object_outline = True
    scn.display.shading.object_outline_color = (0, 0, 0)
    scn.world = bpy.data.worlds.new("w")
    scn.world.color = (0.28, 0.30, 0.36)
    allV = []
    for pi, (V, T, R) in enumerate(parts):
        V = np.asarray(V)
        me = bpy.data.meshes.new("m%d" % pi)
        me.from_pydata([(float(v[0]), float(-v[2]), float(v[1])) for v in V], [], [tuple(int(i) for i in t) for t in T])
        me.update()
        for p in me.polygons:
            p.use_smooth = False
        ca = me.color_attributes.new("c", "BYTE_COLOR", "CORNER")
        cols = np.array([_lin(ROLE_HEX[ROLES[int(r)]]) + [1.0] for r in R], dtype=np.float32)
        arr = np.repeat(cols, 3, axis=0)  # triangles: polygons == tris, loops in order
        ca.data.foreach_set("color", arr.reshape(-1))
        ob = bpy.data.objects.new("o%d" % pi, me)
        scn.collection.objects.link(ob)
        allV.append(V)
    allV = np.concatenate(allV)
    lo, hi = allV.min(0), allV.max(0)
    ctr = (lo + hi) / 2
    cb = Vector((ctr[0], -ctr[2], ctr[1]))
    rad = float(np.linalg.norm(hi - lo)) / 2
    cam = bpy.data.cameras.new("cam")
    cam.type = "ORTHO" if ortho else "PERSP"
    cam.ortho_scale = rad * 2.15
    cam.clip_start, cam.clip_end = 0.01, 100
    co = bpy.data.objects.new("cam", cam)
    scn.collection.objects.link(co)
    scn.camera = co
    dirs = {"front": (0, -1, 0.12), "quarter": (-0.62, -0.78, 0.38), "side": (-1, 0, 0.1), "back": (0, 1, 0.2),
            "top": (0, -0.05, 1.0), "quarter2": (0.62, -0.78, 0.3)}
    tiles = []
    for v in views:
        d = Vector(dirs[v]).normalized()
        co.location = cb + d * rad * 3.0
        tr = co.constraints.new(type="TRACK_TO")
        tr.target = bpy.data.objects.new("t", None)
        tr.target.location = cb
        scn.collection.objects.link(tr.target)
        tr.track_axis = "TRACK_NEGATIVE_Z"
        tr.up_axis = "UP_Y"
        bpy.context.view_layer.update()
        tmp = os.path.join(tempfile.gettempdir(), "ez_view_%s.png" % v)
        scn.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(tmp)
        px = np.empty(res * res * 4, dtype=np.float32)
        im.pixels.foreach_get(px)
        tiles.append(px.reshape(res, res, 4))
        bpy.data.images.remove(im)
        co.constraints.remove(tr)
    sheet = np.concatenate(tiles, axis=1)
    out = bpy.data.images.new("sheet", sheet.shape[1], sheet.shape[0])
    out.pixels.foreach_set(sheet.reshape(-1))
    out.filepath_raw = outpath
    out.file_format = "PNG"
    out.save()
    print("SHEET", outpath, sheet.shape)
