"""Shared Blender-headless helpers for the THERMAL family recipes (art/thermal/build_*.py).

Everything works on numpy triangle soups in GAME axes (+X character left, +Y up, +Z front):
  Soup(V, T, F)  V (n,3) positions, T (m,3) triangle indices, F dict of per-triangle arrays
                 ('rgb' linear mean colour, 'h','s','v' sRGB-ish HSV of the mean, 'role' str array filled later).
Rules (lessons from Venom): Tripo meshes are never collapse-decimated or voxel remeshed here. We only orient, scale, split by
planes/islands (clip + flat cap), fix normals (45 degree hard edge), classify palette roles from the baked texture with spatial
smoothing, and quantise. Deterministic: no randomness.
"""
import base64
import colorsys
import json
import math
import os
import struct
from collections import defaultdict

import bpy
import numpy as np

ROLES = ["armor", "armor2", "panel", "steel", "dark", "trim", "glow", "glass"]
RIDX = {r: i for i, r in enumerate(ROLES)}


class Soup:
    def __init__(self, V, T, F=None):
        self.V = np.asarray(V, dtype=np.float64)
        self.T = np.asarray(T, dtype=np.int64)
        self.F = F if F is not None else {}

    def copy(self):
        return Soup(self.V.copy(), self.T.copy(), {k: v.copy() for k, v in self.F.items()})

    @property
    def cen(self):
        return self.V[self.T].mean(axis=1)

    def sub(self, mask):
        idx = np.nonzero(mask)[0] if mask.dtype == bool else np.asarray(mask)
        used = np.unique(self.T[idx])
        remap = -np.ones(len(self.V), dtype=np.int64)
        remap[used] = np.arange(len(used))
        return Soup(self.V[used], remap[self.T[idx]], {k: v[idx] for k, v in self.F.items()})

    def tri_normals(self):
        a, b, c = self.V[self.T[:, 0]], self.V[self.T[:, 1]], self.V[self.T[:, 2]]
        n = np.cross(b - a, c - a)
        return n

    def areas(self):
        return 0.5 * np.linalg.norm(self.tri_normals(), axis=1)

    def bbox(self):
        return self.V.min(0), self.V.max(0)

    def apply(self, fn):
        self.V = fn(self.V)
        return self

    def flip_if_needed(self, sign_fn=None):
        pass


def concat(soups):
    soups = [s for s in soups if s is not None and len(s.T)]
    V, T, F, off = [], [], defaultdict(list), 0
    keys = set.intersection(*[set(x.F.keys()) for x in soups])
    for s in soups:
        V.append(s.V)
        T.append(s.T + off)
        off += len(s.V)
        for k in keys:
            F[k].append(s.F[k])
    return Soup(np.concatenate(V), np.concatenate(T), {k: np.concatenate(v) for k, v in F.items()})


def mirror_x(s):
    """Mirror across X=0 (flip winding)."""
    V = s.V.copy()
    V[:, 0] *= -1
    return Soup(V, s.T[:, ::-1].copy(), {k: v.copy() for k, v in s.F.items()})


# ---------------------------------------------------------------------------
# Import: GLB -> welded soup in GAME axes with per-triangle texture colour
# ---------------------------------------------------------------------------

def _srgb_of_linear(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def rgb_to_hsv(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(-1), rgb.min(-1)
    d = mx - mn
    h = np.zeros_like(mx)
    m = d > 1e-6
    rm = m & (mx == r)
    gm = m & (mx == g) & ~rm
    bm = m & ~rm & ~gm
    h[rm] = ((g - b)[rm] / d[rm]) % 6
    h[gm] = (b - r)[gm] / d[gm] + 2
    h[bm] = (r - g)[bm] / d[bm] + 4
    h = h * 60.0
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0)
    return h, s, mx


def import_glb(path, yaw_deg=0.0, front="+x", shift=(0, 0, 0), nsamples=4):
    """Import a Tripo GLB. Blender import frame is Z-up with the model front on +X (left +Y).
    Returns Soup in game axes after a yaw about the vertical (applied in the import frame, degrees)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    obs = [o for o in bpy.data.objects if o.type == "MESH"]
    ob = obs[0]
    if len(obs) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for o in obs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
        bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
    me = ob.data
    # bake object transform into the vertices (importer may leave a parent transform)
    mw = np.array(ob.matrix_world)
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    co = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3).astype(np.float64)
    co = co @ mw[:3, :3].T + mw[:3, 3]
    tv = np.empty((nt, 3), dtype=np.int64)
    tl = np.empty((nt, 3), dtype=np.int64)
    for i, t in enumerate(me.loop_triangles):
        tv[i] = t.vertices
        tl[i] = t.loops
    img = None
    for m in me.materials:
        if m and m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == "TEX_IMAGE" and n.image and ("BaseColor" in n.image.name or "base" in n.image.name.lower() or img is None):
                    img = n.image
    if img is None:
        img = [i for i in bpy.data.images if "BaseColor" in i.name or "base" in i.name.lower()][0]
    W, H = img.size
    px = np.empty(W * H * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(H, W, 4)[:, :, :3]
    uvs = np.empty(len(me.loops) * 2, dtype=np.float32)
    me.uv_layers[0].data.foreach_get("uv", uvs)
    uvs = uvs.reshape(-1, 2)
    bary = []
    n = nsamples
    for i in range(n + 1):
        for j in range(n + 1 - i):
            a, b = i / n, j / n
            c = 1 - a - b
            bary.append((0.8 * a + 0.2 / 3, 0.8 * b + 0.2 / 3, 0.8 * c + 0.2 / 3))
    bary = np.array(bary, dtype=np.float64)
    U = uvs[tl].astype(np.float64)  # (nt,3,2)
    samp = np.einsum("sk,tkc->tsc", bary, U)
    x = np.clip((samp[..., 0] * W).astype(int) % W, 0, W - 1)
    y = np.clip((samp[..., 1] * H).astype(int) % H, 0, H - 1)
    C = px[y, x].astype(np.float64)  # (nt,S,3) linear
    rgb = C.mean(1)
    # frame: yaw about import Z, then game axes (X=y, Y=z, Z=x)
    a = math.radians(yaw_deg)
    ca, sa = math.cos(a), math.sin(a)
    x_ = co[:, 0] * ca - co[:, 1] * sa
    y_ = co[:, 0] * sa + co[:, 1] * ca
    z_ = co[:, 2]
    if front == "+x":
        G = np.stack([y_, z_, x_], 1)
    elif front == "-x":
        G = np.stack([-y_, z_, -x_], 1)
    elif front == "+y":   # model front on +Y (left -X): game left = -x... front +Y
        G = np.stack([-x_, z_, y_], 1)
    else:                 # "-y"
        G = np.stack([x_, z_, -y_], 1)
    G = G + np.array(shift)
    key = np.round(G * 1e5).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    V = G[first]
    T = inv[tv]
    ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])
    srgb = _srgb_of_linear(rgb[ok])
    h, s, v = rgb_to_hsv(srgb)
    Cs = _srgb_of_linear(C[ok])  # (nt,S,3) sRGB samples, kept for fraction statistics
    hs, ss, vs = rgb_to_hsv(Cs)
    F = {"rgb": rgb[ok], "srgb": srgb, "h": h, "s": s, "v": v,
         "vmin": vs.min(1), "vmax": vs.max(1), "vstd": vs.std(1)}
    return Soup(V, T[ok], F)


# ---------------------------------------------------------------------------
# Geometry ops
# ---------------------------------------------------------------------------

def components(s, mask=None):
    """Connected components of the triangle subset (by shared vertices). Returns list of index arrays."""
    idx = np.nonzero(mask)[0] if mask is not None else np.arange(len(s.T))
    parent = {}

    def find(a):
        while parent.setdefault(a, a) != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for i in idx:
        a, b, c = s.T[i]
        ra, rb, rc = find(a), find(b), find(c)
        if ra != rb:
            parent[ra] = rb
        rc = find(c)
        rb = find(b)
        if rc != rb:
            parent[rc] = rb
    groups = defaultdict(list)
    for i in idx:
        groups[find(s.T[i][0])].append(i)
    return [np.array(v) for v in groups.values()]


def clip_plane(s, point, normal, keep="pos", cap=True, cap_attrs=None, fill_fan=True):
    """Clip the soup by a plane and keep the side the normal points to ('pos') or away ('neg').
    New triangles inherit the face attributes of their parent. The cut is closed with a fan cap from the loop centroid
    when cap=True (cap faces get cap_attrs overrides)."""
    n = np.asarray(normal, dtype=np.float64)
    n = n / np.linalg.norm(n)
    p = np.asarray(point, dtype=np.float64)
    sgn = 1.0 if keep == "pos" else -1.0
    d = (s.V - p) @ n * sgn
    eps = 1e-9
    V = [tuple(v) for v in s.V]
    newV = list(s.V)
    keys = list(s.F.keys())
    outT, outF = [], {k: [] for k in keys}
    cut_edges = {}  # (a,b) undirected edge -> new vertex id
    cut_segs = []

    def inter(a, b):
        k = (a, b) if a < b else (b, a)
        r = cut_edges.get(k)
        if r is None:
            da, db = d[a], d[b]
            t = da / (da - db)
            newV.append(s.V[a] + (s.V[b] - s.V[a]) * t)
            r = len(newV) - 1
            cut_edges[k] = r
        return r

    for ti, tri in enumerate(s.T):
        a, b, c = tri
        da, db, dc = d[a], d[b], d[c]
        inside = [da > eps, db > eps, dc > eps]
        ni = sum(inside)
        if ni == 3:
            outT.append((a, b, c))
            for k in keys:
                outF[k].append(s.F[k][ti])
        elif ni == 0:
            continue
        else:
            idxs = [a, b, c]
            if ni == 1:
                i0 = inside.index(True)
                p0, p1, p2 = idxs[i0], idxs[(i0 + 1) % 3], idxs[(i0 + 2) % 3]
                e1, e2 = inter(p0, p1), inter(p0, p2)
                outT.append((p0, e1, e2))
                cut_segs.append((e1, e2))
                add = 1
            else:
                i0 = inside.index(False)
                p0, p1, p2 = idxs[i0], idxs[(i0 + 1) % 3], idxs[(i0 + 2) % 3]  # p0 outside, p1,p2 inside
                e1, e2 = inter(p0, p1), inter(p0, p2)
                outT.append((p1, p2, e2))
                outT.append((p1, e2, e1))
                cut_segs.append((e2, e1))
                add = 2
            for _ in range(add):
                for k in keys:
                    outF[k].append(s.F[k][ti])
    V = np.array(newV)
    T = np.array(outT, dtype=np.int64).reshape(-1, 3)
    F = {k: np.array(v) for k, v in outF.items()}
    res = Soup(V, T, F)
    if cap and cut_segs:
        res = _cap(res, cut_segs, n * sgn, cap_attrs or {})
    return _compact(res)


def _compact(s):
    used = np.unique(s.T)
    remap = -np.ones(len(s.V), dtype=np.int64)
    remap[used] = np.arange(len(used))
    return Soup(s.V[used], remap[s.T], s.F)


def _cap(s, segs, outward_n, attrs):
    """Close cut loops with a centroid fan. segs are directed (a,b) edges along the kept boundary (interior on the left
    when looking against the cap normal). Winding is chosen so that cap faces point along -kept_normal."""
    nxt = defaultdict(list)
    for a, b in segs:
        nxt[a].append(b)
    used = set()
    loops = []
    for a, b in segs:
        if (a, b) in used:
            continue
        loop = [a]
        cur = (a, b)
        while cur not in used:
            used.add(cur)
            loop.append(cur[1])
            options = [x for x in nxt[cur[1]] if (cur[1], x) not in used]
            if not options:
                break
            cur = (cur[1], options[0])
        if loop[-1] == loop[0]:
            loop.pop()
        if len(loop) >= 3:
            loops.append(loop)
    V = list(s.V)
    T = list(map(tuple, s.T))
    keys = list(s.F.keys())
    F = {k: list(v) for k, v in s.F.items()}
    for loop in loops:
        pts = np.array([V[i] for i in loop])
        c = pts.mean(0)
        V.append(c)
        ci = len(V) - 1
        # orientation of the loop vs the cap normal (cap normal = -outward_n of kept side)
        nrm = np.zeros(3)
        for i in range(len(loop)):
            nrm += np.cross(pts[i] - c, pts[(i + 1) % len(loop)] - c)
        flip = nrm @ (-outward_n) < 0
        for i in range(len(loop)):
            a, b = loop[i], loop[(i + 1) % len(loop)]
            T.append((ci, b, a) if flip else (ci, a, b))
            for k in keys:
                if k in attrs:
                    F[k].append(attrs[k])
                else:
                    F[k].append(F[k][-1] if F[k] else 0)
    return Soup(np.array(V), np.array(T, dtype=np.int64), {k: np.array(v) for k, v in F.items()})


# ---------------------------------------------------------------------------
# Roles
# ---------------------------------------------------------------------------

def adjacency(T):
    em = defaultdict(list)
    for i, t in enumerate(T):
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            em[(a, b) if a < b else (b, a)].append(i)
    adj = defaultdict(set)
    for ps in em.values():
        for a in ps:
            for b in ps:
                if a != b:
                    adj[a].add(b)
    return adj


def regularise(role, T, passes=2, protect=("glow",), vote=0.6, min_nb=2):
    """Majority filter over edge-adjacent faces (kills speckle). Protected roles are never overwritten or smeared in."""
    adj = adjacency(T)
    cur = list(role)
    for _ in range(passes):
        nxt = cur[:]
        for pi, nbs in adj.items():
            if not nbs:
                continue
            cnt = defaultdict(int)
            for nb in nbs:
                cnt[cur[nb]] += 1
            best, bn = max(cnt.items(), key=lambda kv: kv[1])
            if cur[pi] == best or cur[pi] in protect:
                continue
            if best in protect and bn < int(0.8 * len(nbs)):
                continue
            if bn >= max(min_nb, int(vote * len(nbs))):
                nxt[pi] = best
        cur = nxt
    return np.array(cur)


def remove_small_role_islands(role, T, min_faces, protect=("glow",)):
    """Re-label tiny same-role face groups with the majority role of their neighbours."""
    adj = adjacency(T)
    role = list(role)
    seen = [False] * len(role)
    for i in range(len(role)):
        if seen[i]:
            continue
        comp, st = [], [i]
        seen[i] = True
        while st:
            x = st.pop()
            comp.append(x)
            for y in adj[x]:
                if not seen[y] and role[y] == role[i]:
                    seen[y] = True
                    st.append(y)
        if len(comp) < min_faces and role[i] not in protect:
            cnt = defaultdict(int)
            cs = set(comp)
            for x in comp:
                for y in adj[x]:
                    if y not in cs:
                        cnt[role[y]] += 1
            if cnt:
                best = max(cnt.items(), key=lambda kv: kv[1])[0]
                for x in comp:
                    role[x] = best
    return np.array(role)


# ---------------------------------------------------------------------------
# Normals + export
# ---------------------------------------------------------------------------

def corner_normals(s, angle_deg=45.0):
    """Per triangle corner normals, smooth within angle_deg, hard otherwise (area weighted). Returns (m,3,3)."""
    fn = s.tri_normals()
    ar = np.linalg.norm(fn, axis=1)
    fu = fn / np.maximum(ar[:, None], 1e-18)
    vf = defaultdict(list)
    for i, t in enumerate(s.T):
        for v in t:
            vf[v].append(i)
    thr = math.cos(math.radians(angle_deg))
    out = np.zeros((len(s.T), 3, 3))
    for i, t in enumerate(s.T):
        for k, v in enumerate(t):
            acc = np.zeros(3)
            for j in vf[v]:
                if fu[i] @ fu[j] >= thr:
                    acc += fn[j]
            nn = np.linalg.norm(acc)
            out[i, k] = acc / nn if nn > 1e-18 else fu[i]
    return out


def export_piece(s, role, angle_deg=45.0):
    """Quantise per role (same scheme as Venom): Int16 positions over the piece bbox, Int8 normals, Uint16 indices.
    s must already be in joint-local game axes."""
    keep = s.areas() > 1e-9
    s = s.sub(keep)
    role = np.asarray(role)[keep]
    cn = corner_normals(s, angle_deg)
    mn, mx = s.V.min(0), s.V.max(0)
    size = np.maximum(mx - mn, 1e-6)
    roles_out, role_tris = {}, {}
    for r in ROLES:
        sel = np.nonzero(role == r)[0]
        if not len(sel):
            continue
        vmap, pos, nor, idx = {}, [], [], []
        for ti in sel:
            for k in range(3):
                v = s.V[s.T[ti][k]]
                q = tuple(int(round(((v[i] - mn[i]) / size[i] * 2 - 1) * 32767)) for i in range(3))
                n = cn[ti][k]
                kn = tuple(int(round(max(-1.0, min(1.0, n[i])) * 31)) for i in range(3))
                qn = tuple(int(round(kk * 127 / 31)) for kk in kn)
                key = q + kn
                ix = vmap.get(key)
                if ix is None:
                    ix = len(pos) // 3
                    vmap[key] = ix
                    pos.extend(q)
                    nor.extend(qn)
                idx.append(ix)
        assert len(pos) // 3 < 65535, "piece too large for Uint16 indices: " + r
        roles_out[r] = {"pos": base64.b64encode(struct.pack("<%dh" % len(pos), *pos)).decode("ascii"),
                        "nor": base64.b64encode(struct.pack("<%db" % len(nor), *nor)).decode("ascii"),
                        "idx": base64.b64encode(struct.pack("<%dH" % len(idx), *idx)).decode("ascii")}
        role_tris[r] = len(sel)
    return {"bbox": [[round(float(mn[i]), 4) for i in range(3)], [round(float(mx[i]), 4) for i in range(3)]],
            "tris": int(len(s.T)), "roles": roles_out, "role_tris": role_tris}


def write_fragment(path, pieces, anchors=None):
    """pieces: {name: (part, joint, exported_dict|None, extra)}; exported None + extra {"mirrorOf": name, "tris": n} writes a
    mirrored copy entry (the loader negates X and flips winding at decode time, so symmetric pairs are stored once)."""
    out = {"pieces": {}, "anchors": anchors or {}}
    for name, (part, joint, ex, extra) in pieces.items():
        e = {"part": part, "joint": joint}
        e.update(extra or {})
        if ex is not None:
            e["bbox"], e["tris"], e["roles"] = ex["bbox"], ex["tris"], ex["roles"]
        out["pieces"][name] = e
    with open(path, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    print("FRAGMENT", os.path.basename(path), {k: (v[2]["tris"] if v[2] else "mirror") for k, v in pieces.items()},
          "bytes", os.path.getsize(path))


def stats(s, label=""):
    mn, mx = s.bbox()
    print("STATS", label, "tris", len(s.T), "verts", len(s.V), "bbox", np.round(mn, 3).tolist(), np.round(mx, 3).tolist())


def cap_open_loops(s, role="dark", role_key="role", min_loop=3, both_sides=True):
    """Close every boundary loop (edges used by exactly one triangle) with a centroid fan of `role` faces so nothing is
    see-through through the back-face culling of the toon batch. Returns a new Soup (faces appended, role set)."""
    em = defaultdict(list)
    for i, t in enumerate(s.T):
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            em[(min(a, b), max(a, b))].append((a, b))
    nxt = defaultdict(list)
    for k, v in em.items():
        if len(v) == 1:
            a, b = v[0]
            nxt[a].append(b)
    seen = set()
    loops = []
    for a in list(nxt.keys()):
        for b in nxt[a]:
            if (a, b) in seen:
                continue
            loop, cur = [a], (a, b)
            while cur not in seen:
                seen.add(cur)
                loop.append(cur[1])
                opts = [x for x in nxt[cur[1]] if (cur[1], x) not in seen]
                if not opts:
                    break
                cur = (cur[1], opts[0])
            if loop[-1] == loop[0]:
                loop.pop()
            if len(loop) >= min_loop:
                loops.append(loop)
    V = list(s.V)
    T = list(map(tuple, s.T))
    R = list(s.F[role_key])
    for loop in loops:
        c = np.mean([V[i] for i in loop], axis=0)
        V.append(c)
        ci = len(V) - 1
        for k in range(len(loop)):
            a, b = loop[k], loop[(k + 1) % len(loop)]
            T.append((ci, b, a))
            R.append(role)
            if both_sides:
                T.append((ci, a, b))
                R.append(role)
    F = dict(s.F)
    F = {k: v for k, v in F.items() if k == role_key}
    F[role_key] = np.array(R, dtype=object)
    print("CAPPED loops", len(loops), "sizes", sorted([len(l) for l in loops])[-6:])
    return Soup(np.array(V), np.array(T, dtype=np.int64), F)


def ellipsoid(center, radii, role, nu=10, nv=7):
    """Low-poly outward-facing ellipsoid soup (dark backing so see-through gaps in a hollow shell read as an interior)."""
    cx, cy, cz = center; rx, ry, rz = radii
    V = [(cx, cy + ry, cz)]
    for j in range(1, nv):
        th = math.pi * j / nv
        for i in range(nu):
            ph = 2 * math.pi * i / nu
            V.append((cx + rx * math.sin(th) * math.cos(ph), cy + ry * math.cos(th), cz + rz * math.sin(th) * math.sin(ph)))
    V.append((cx, cy - ry, cz))
    T = []
    for i in range(nu):
        T.append((0, 1 + (i + 1) % nu, 1 + i))
    for j in range(nv - 2):
        for i in range(nu):
            a, b = 1 + j * nu + i, 1 + j * nu + (i + 1) % nu
            c, d = a + nu, b + nu
            T += [(a, b, d), (a, d, c)]
    last = len(V) - 1
    for i in range(nu):
        T.append((last, 1 + (nv - 2) * nu + i, 1 + (nv - 2) * nu + (i + 1) % nu))
    return Soup(np.array(V), np.array(T), {"role": np.array([role] * len(T), dtype=object)})


def radial_backing(s, center, role="dark", nu=16, nv=10, shrink=0.88, pct=60):
    """Dark inner hull that follows the shell: for every direction cell around `center` take the smallest vertex radius of the
    shell, shrink it, and build a UV-sphere from those radii. Anything seen through gaps/holes in a hollow shell is then dark."""
    c = np.asarray(center, dtype=np.float64)
    d = s.V - c
    r = np.linalg.norm(d, axis=1)
    th = np.arccos(np.clip(d[:, 1] / np.maximum(r, 1e-9), -1, 1))
    ph = np.arctan2(d[:, 2], d[:, 0]) % (2 * math.pi)
    ti = np.clip((th / math.pi * nv).astype(int), 0, nv - 1)
    pi_ = np.clip((ph / (2 * math.pi) * nu).astype(int), 0, nu - 1)
    R = np.full((nv, nu), np.inf)
    for j in range(nv):
        for i in range(nu):
            m = (ti == j) & (pi_ == i)
            if m.sum() >= 2:
                R[j, i] = float(np.percentile(r[m], pct))
    for _ in range(6):
        bad = ~np.isfinite(R)
        if not bad.any():
            break
        Rn = R.copy()
        for j in range(nv):
            for i in range(nu):
                if bad[j, i]:
                    nb = [R[jj, ii % nu] for jj in (j - 1, j, j + 1) for ii in (i - 1, i, i + 1) if 0 <= jj < nv and np.isfinite(R[jj, ii % nu])]
                    if nb:
                        Rn[j, i] = float(np.mean(nb))
        R = Rn
    R = np.where(np.isfinite(R), R, np.nanmin(R[np.isfinite(R)]))
    # vertex grid at ring boundaries uses the min of the two adjacent cells (conservative)
    V = [c + np.array([0, np.mean(R[0]) * shrink, 0])]
    rings = []
    for j in range(1, nv):
        row = []
        for i in range(nu):
            rr = min(R[j - 1, i], R[j, i], R[j - 1, (i - 1) % nu], R[j, (i - 1) % nu]) * shrink
            t = math.pi * j / nv
            p = 2 * math.pi * (i / nu)
            row.append(len(V))
            V.append(c + rr * np.array([math.sin(t) * math.cos(p), math.cos(t), math.sin(t) * math.sin(p)]))
        rings.append(row)
    V.append(c - np.array([0, np.mean(R[-1]) * shrink, 0]))
    T = []
    for i in range(nu):
        T.append((0, rings[0][(i + 1) % nu], rings[0][i]))
    for j in range(nv - 2):
        for i in range(nu):
            a, b = rings[j][i], rings[j][(i + 1) % nu]
            c2, d2 = rings[j + 1][i], rings[j + 1][(i + 1) % nu]
            T += [(a, b, d2), (a, d2, c2)]
    last = len(V) - 1
    for i in range(nu):
        T.append((last, rings[-1][i], rings[-1][(i + 1) % nu]))
    return Soup(np.array(V), np.array(T), {"role": np.array([role] * len(T), dtype=object)})


def box(c, size, role):
    """Axis-aligned box soup (12 tris), outward winding."""
    cx, cy, cz = c; sx, sy, sz = [a / 2 for a in size]
    P = np.array([[cx + sx * a, cy + sy * b, cz + sz * d] for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)])
    idx = lambda a, b, d: ((a + 1) // 2) * 4 + ((b + 1) // 2) * 2 + ((d + 1) // 2)
    quads = [((1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)), ((-1, -1, 1), (-1, 1, 1), (-1, 1, -1), (-1, -1, -1)),
             ((-1, 1, -1), (-1, 1, 1), (1, 1, 1), (1, 1, -1)), ((-1, -1, 1), (-1, -1, -1), (1, -1, -1), (1, -1, 1)),
             ((-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)), ((1, -1, -1), (-1, -1, -1), (-1, 1, -1), (1, 1, -1))]
    T = []
    for q in quads:
        a, b, c2, d = [idx(*p) for p in q]
        T += [(a, b, c2), (a, c2, d)]
    return Soup(P, np.array(T), {"role": np.array([role] * 12, dtype=object)})


def prism(cx, cz, rx, rz, y0, y1, role, n=10, flare=1.0):
    """Closed n-sided elliptic prism (top radius scaled by `flare`), outward winding, fan caps."""
    V, T = [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        V.append((cx + rx * math.cos(a), y0, cz + rz * math.sin(a)))
    for i in range(n):
        a = 2 * math.pi * i / n
        V.append((cx + rx * flare * math.cos(a), y1, cz + rz * flare * math.sin(a)))
    V.append((cx, y0, cz)); V.append((cx, y1, cz))
    b, t = 2 * n, 2 * n + 1
    for i in range(n):
        j = (i + 1) % n
        T += [(i, n + j, j), (i, n + i, n + j)]   # side, outward (x=cos, z=sin ring)
        T.append((b, j, i))                         # bottom (faces down)
        T.append((t, n + i, n + j))                 # top (faces up)
    return Soup(np.array(V), np.array(T), {"role": np.array([role] * len(T), dtype=object)})
