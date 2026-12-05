#!/usr/bin/env python3
"""Venom Blade arms in rig-local axes.

Hand-modelled sleeves, elbow cups, bracers, wrist cuffs and grip-safe fists.
The launcher and muzzle anchor are preserved from the checked-in arms fragment.

Run: ~/.local/bin/blender --background --factory-startup --python art/venom/build_arms.py
Then: python3 art/merge_family.py venom
"""
import base64
import bmesh
import bpy
import json
import math
import os
import struct
from collections import defaultdict
from mathutils import Vector, Matrix


ROOT = os.path.dirname(os.path.abspath(__file__))
TRIPO = os.path.join(ROOT, "tripo")
PREV = os.path.join(ROOT, "previews")
PIECES_DIR = os.path.join(ROOT, "pieces")

JOINTS_B = {
    "hips": (0.0, 0.0, 1.60), "chest": (0.0, 0.0, 2.06), "head": (0.0, 0.0, 3.06),
    "shoulderL": (0.86, 0.0, 2.56), "shoulderR": (-0.86, 0.0, 2.56),
    "elbowL": (0.86, 0.0, 1.96), "elbowR": (-0.86, 0.0, 1.96),
    "wristL": (0.86, 0.0, 1.38), "wristR": (-0.86, 0.0, 1.38),
    "handL": (0.86, 0.0, 1.28), "handR": (-0.86, 0.0, 1.28),
    "hipL": (0.34, 0.0, 1.60), "hipR": (-0.34, 0.0, 1.60),
    "kneeL": (0.34, 0.0, 0.88), "kneeR": (-0.34, 0.0, 0.88),
    "ankleL": (0.34, 0.0, 0.16), "ankleR": (-0.34, 0.0, 0.16),
    "backMount": (0.0, 0.45, 2.06),
}
# Same joints in game coords (x, y-up, z-front) for authoring.
JG = {k: (v[0], v[2], -v[1]) for k, v in JOINTS_B.items()}

ROLES = ["armor", "armor2", "panel", "steel", "dark", "trim", "glow", "glass"]
ROLE_I = {r: i for i, r in enumerate(ROLES)}
ROLE_HEX = {"armor": "#3b4452", "armor2": "#252b38", "panel": "#8c97a6", "steel": "#44516e",
            "dark": "#0c0e18", "trim": "#c08a3e", "glow": "#46ff6a", "glass": "#7dff93"}

def hex2rgb(hx):
    return tuple(int(hx[i:i + 2], 16) / 255.0 for i in (1, 3, 5))

def srgb2lin(c):
    return tuple((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)

ROLE_LIN = {r: srgb2lin(hex2rgb(h)) for r, h in ROLE_HEX.items()}

G2B = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))

# ---------------------------------------------------------------------------
# Procedural mesh builder (game coords)
# ---------------------------------------------------------------------------

class MB:
    """One closed-volume hard-surface piece; faces tagged with palette roles."""

    def __init__(self):
        self.bm = bmesh.new()
        self.role_of = {}

    def _snap(self):
        return set(self.bm.faces), set(self.bm.verts), set(self.bm.edges)

    def _tag(self, snap, role):
        old_f = snap[0]
        for f in self.bm.faces:
            if f not in old_f:
                self.role_of[f] = role

    def new_verts(self, snap):
        old_v = snap[1]
        return [v for v in self.bm.verts if v not in old_v]

    def apply(self, verts, M):
        for v in verts:
            v.co = M @ v.co

    def box(self, mn, mx, role, bevel=0.0, seg=1):
        snap = self._snap()
        x0, y0, z0 = mn
        x1, y1, z1 = mx
        vs = [self.bm.verts.new(p) for p in [
            (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
            (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
        self.bm.faces.new([vs[0], vs[1], vs[2], vs[3]])
        self.bm.faces.new([vs[7], vs[6], vs[5], vs[4]])
        self.bm.faces.new([vs[0], vs[4], vs[5], vs[1]])
        self.bm.faces.new([vs[1], vs[5], vs[6], vs[2]])
        self.bm.faces.new([vs[2], vs[6], vs[7], vs[3]])
        self.bm.faces.new([vs[4], vs[7], vs[3], vs[0]])
        if bevel > 0:
            old_e = snap[2]
            edges = [e for e in self.bm.edges if e not in old_e]
            bmesh.ops.bevel(self.bm, geom=edges, offset=min(bevel, min(x1 - x0, y1 - y0, z1 - z0) * 0.45),
                            segments=seg, affect='EDGES', clamp_overlap=True)
        self._tag(snap, role)
        return self.new_verts(snap)

    def prism_z(self, outline_xy, z0, z1, role, bevel=0.0):
        """Extrude a CCW x-y outline between z0..z1 (front slab)."""
        snap = self._snap()
        n = len(outline_xy)
        vb = [self.bm.verts.new((x, y, z0)) for x, y in outline_xy]
        vf = [self.bm.verts.new((x, y, z1)) for x, y in outline_xy]
        self.bm.faces.new(list(reversed(vb)))
        self.bm.faces.new(vf)
        for i in range(n):
            j = (i + 1) % n
            self.bm.faces.new([vb[i], vb[j], vf[j], vf[i]])
        if bevel > 0:
            old_e = snap[2]
            edges = [e for e in self.bm.edges if e not in old_e]
            bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=1,
                            affect='EDGES', clamp_overlap=True)
        self._tag(snap, role)
        return self.new_verts(snap)

    def tube(self, c, y0, y1, rx0, rz0, rx1, rz1, seg, role, cap=True):
        """Elliptical tube along game Y centred at (cx, cz)."""
        snap = self._snap()
        cx, cz = c
        rb, rt = [], []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            rb.append(self.bm.verts.new((cx + rx0 * math.cos(a), y0, cz + rz0 * math.sin(a))))
            rt.append(self.bm.verts.new((cx + rx1 * math.cos(a), y1, cz + rz1 * math.sin(a))))
        for i in range(seg):
            j = (i + 1) % seg
            self.bm.faces.new([rb[i], rb[j], rt[j], rt[i]])
        if cap:
            self.bm.faces.new(list(reversed(rb)))
            self.bm.faces.new(rt)
        self._tag(snap, role)
        return self.new_verts(snap)

    def disc_z(self, c, z0, z1, r, seg, role):
        """Cylinder along game Z (front-facing lens) centred at (cx, cy)."""
        snap = self._snap()
        cx, cy = c
        rb, rf = [], []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            rb.append(self.bm.verts.new((cx + r * math.cos(a), cy + r * math.sin(a), z0)))
            rf.append(self.bm.verts.new((cx + r * math.cos(a), cy + r * math.sin(a), z1)))
        for i in range(seg):
            j = (i + 1) % seg
            self.bm.faces.new([rb[i], rb[j], rf[j], rf[i]])
        self.bm.faces.new(list(reversed(rb)))
        self.bm.faces.new(rf)
        self._tag(snap, role)
        return self.new_verts(snap)

    def finish(self, name):
        bmesh.ops.recalc_face_normals(self.bm, faces=list(self.bm.faces))
        self.bm.faces.ensure_lookup_table()
        roles = [self.role_of.get(f, "armor") for f in self.bm.faces]
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        me.update()
        obj = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(obj)
        slot_of = {}
        for r in sorted(set(roles), key=lambda r: ROLE_I[r]):
            me.materials.append(role_material(r))
            slot_of[r] = len(slot_of)
        for i, p in enumerate(me.polygons):
            p.material_index = slot_of[roles[i]]
        return obj

# ---------------------------------------------------------------------------
# Role materials / normals / export (as build_legs.py)
# ---------------------------------------------------------------------------

def role_material(name):
    m = bpy.data.materials.get("role_" + name)
    if not m:
        m = bpy.data.materials.new("role_" + name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        lin = ROLE_LIN[name]
        bsdf.inputs["Base Color"].default_value = (*lin, 1.0)
        bsdf.inputs["Roughness"].default_value = 1.0
        bsdf.inputs["Specular IOR Level"].default_value = 0.0
        bsdf.inputs["Emission Color"].default_value = (*lin, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 1.0
    return m

def finalize_normals(obj, angle_deg=45.0):
    me = obj.data
    for p in me.polygons:
        p.use_smooth = True
    bm = bmesh.new()
    bm.from_mesh(me)
    doomed = [f for f in bm.faces if f.calc_area() < 1e-10]
    if doomed:
        bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bm.edges.ensure_lookup_table()
    thr = math.radians(angle_deg)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            n1 = e.link_faces[0].normal
            n2 = e.link_faces[1].normal
            e.smooth = n1.length > 1e-9 and n2.length > 1e-9 and n1.angle(n2) < thr
        else:
            e.smooth = False
    bm.to_mesh(me)
    bm.free()
    me.update()

def b2g(v):
    return (v[0], v[2], -v[1])

def export_piece(obj):
    me = obj.data
    me.calc_loop_triangles()
    corners = me.corner_normals
    gmin = [1e9] * 3
    gmax = [-1e9] * 3
    for v in me.vertices:
        g = b2g(v.co)
        for i in range(3):
            gmin[i] = min(gmin[i], g[i])
            gmax[i] = max(gmax[i], g[i])
    size = [max(gmax[i] - gmin[i], 1e-6) for i in range(3)]
    roles_out = {}
    tris_by_slot = defaultdict(list)
    for t in me.loop_triangles:
        tris_by_slot[t.material_index].append(t)
    for slot, tris in tris_by_slot.items():
        role = me.materials[slot].name[5:]
        vmap = {}
        pos = []
        nor = []
        idx = []
        for t in tris:
            for li in t.loops:
                v = me.vertices[me.loops[li].vertex_index].co
                n = corners[li].vector.normalized()
                g = b2g(v)
                q = tuple(int(round(((g[i] - gmin[i]) / size[i] * 2 - 1) * 32767)) for i in range(3))
                gn = b2g(n)
                kn = tuple(int(round(max(-1.0, min(1.0, gn[i])) * 31)) for i in range(3))
                qn = tuple(int(round(k * 127 / 31)) for k in kn)
                key = q + kn
                ix = vmap.get(key)
                if ix is None:
                    ix = len(pos) // 3
                    vmap[key] = ix
                    pos.extend(q)
                    nor.extend(qn)
                idx.append(ix)
        roles_out[role] = {
            "pos": base64.b64encode(struct.pack("<%dh" % len(pos), *pos)).decode("ascii"),
            "nor": base64.b64encode(struct.pack("<%db" % len(nor), *nor)).decode("ascii"),
            "idx": base64.b64encode(struct.pack("<%dH" % len(idx), *idx)).decode("ascii"),
        }
    ntris = sum(len(v) for v in tris_by_slot.values())
    return {"bbox": [[round(gmin[i], 4) for i in range(3)], [round(gmax[i], 4) for i in range(3)]],
            "tris": ntris, "roles": roles_out}, ntris

def to_blender(obj):
    """Author in game coords -> Blender world."""
    obj.data.transform(G2B)
    obj.data.update()

def move_to_joint(obj, joint):
    jw = Vector(JOINTS_B[joint])
    obj.data.transform(Matrix.Translation(-jw))
    obj.location = jw
    obj.data.update()

def mirror_game_x(obj):
    """Mirror a finished object across the game X plane (det -1: flip winding)."""
    M = Matrix(((-1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    obj.data.transform(M)
    for p in obj.data.polygons:
        p.flip()
    obj.data.update()

# ---------------------------------------------------------------------------
# ---------------------------------------------------------------------------
# V6 closed lofts and grip-safe gauntlets, authored directly in joint-local axes.

def loft(mb, rings, role, seg=12, phase=math.pi/12, clip_x=None):
    """Closed elliptical Y loft. rings = (Y, X radius, Z radius[, Z centre])."""
    snap = mb._snap()
    rows = []
    for ring in rings:
        y, rx, rz = ring[:3]
        cz = ring[3] if len(ring) > 3 else 0
        rows.append([mb.bm.verts.new(((max(clip_x,rx*math.cos(phase+i*math.tau/seg))
                                      if clip_x is not None else rx*math.cos(phase+i*math.tau/seg)), y,
                                     cz+rz*math.sin(phase+i*math.tau/seg))) for i in range(seg)])
    for a,b in zip(rows, rows[1:]):
        for i in range(seg):
            j=(i+1)%seg
            mb.bm.faces.new([a[i],a[j],b[j],b[i]])
    mb.bm.faces.new(rows[0][::-1])
    mb.bm.faces.new(rows[-1])
    mb._tag(snap,role)


def elbow(side):
    mb=MB()
    # The entire .13-radius chassis ball sits inside this closed joint-centred cup.
    # Surface min radius at the equator is .175*cos(15deg) > .13.
    loft(mb,[(-.18,.14,.14),(-.09,.18,.18),(.075,.18,.18),(.17,.115,.125)],'armor2')
    # A stout octagonal hinge on the outward face; no floating ornamental bolts.
    vv=mb.disc_z((0,0),.155,.198,.105,10,'trim')
    mb.apply(vv,Matrix.Rotation(math.pi/2,4,'Y'))
    vv=mb.disc_z((0,0),.198,.211,.075,10,'armor')
    mb.apply(vv,Matrix.Rotation(math.pi/2,4,'Y'))
    return mb


def sleeve():
    mb=MB()
    # Narrow cloth socket below the lion plates, continuous all the way to elbow.
    loft(mb,[(-.645,.142,.143),(-.53,.158,.153),(-.32,.173,.165),(-.235,.14,.14)],'dark',clip_x=-.07)
    loft(mb,[(-.39,.177,.169),(-.345,.18,.172)],'trim',clip_x=-.07)
    # Two broad descending lames. Paired sides share geometry by true mirroring.
    vv=mb.prism_z([(-.11,-.405),(.11,-.405),(.125,-.50),(.075,-.555),(-.075,-.555),(-.125,-.50)],.145,.184,'armor',.012)
    mb.prism_z([(-.09,-.535),(.09,-.535),(.10,-.60),(0,-.64),(-.10,-.60)],.133,.164,'armor2',.008)
    return mb


def bracer():
    mb=MB()
    # Rearward taper leaves room for the frozen rig's upturned idle blade.
    # Broad armour mass and lights live on the OUTER side (-X for the right arm).
    loft(mb,[(-.59,.148,.05,-.115),(-.46,.17,.05,-.115),
             (-.34,.185,.075,-.13),(-.24,.20,.16,-.025),(-.12,.168,.16)],'armor2',8,math.pi/8)
    vv=mb.prism_z([(-.11,-.15),(.11,-.15),(.135,-.24),(.10,-.46),
                   (.045,-.53),(-.075,-.50),(-.13,-.28)],.157,.203,'armor',.012)
    mb.apply(vv,Matrix.Rotation(-math.pi/2,4,'Y'))
    for z in (-.055,.055):
        mb.box((-.216,-.435,z-.012),(-.201,-.235,z+.012),'glow',.004)
    # The distal bronze hem is a rear saddle, clear of the weapon's front path.
    mb.box((-.135,-.535,-.16),(.135,-.503,-.135),'trim',.008)
    return mb


def launcher_cuff():
    mb=MB()
    # The launcher itself is carried over verbatim. This cuff visually links it to R.
    loft(mb,[(-.16,.182,.178),(-.10,.17,.167)],'armor',12)
    loft(mb,[(-.145,.185,.181),(-.12,.181,.178)],'trim',12)
    return mb


def launcher_bed():
    mb=MB()
    # Continuous rear fairing behind the retained launcher lattice; its front stays
    # below Z=.07 so the source's green vial chamber remains uncovered.
    loft(mb,[(-.595,.14,.11,-.04),(-.49,.155,.125,-.055),
             (-.22,.17,.13,-.055),(-.135,.15,.12,-.045)],'armor2',8,math.pi/8)
    mb.prism_z([(-.09,-.17),(.09,-.17),(.12,-.28),(.085,-.50),(0,-.55),(-.085,-.50),(-.12,-.28)],-.20,-.17,'armor',.009)
    return mb


def wrist():
    mb=MB()
    # Parent to the WRIST, not the rotating hand. Covers chassis cylinder in any pose.
    loft(mb,[(-.135,.135,.135),(-.075,.16,.158),(.075,.16,.158),(.12,.142,.14)],'armor2')
    loft(mb,[(.055,.166,.164),(.09,.155,.153)],'armor',12)
    return mb


def grip_ring(mb):
    # Extruded annulus: a real hollow volume round the cleaver's Z-axis grip.
    # .077 x .058 inner half-extents clear the actual ±.070 x ±.047 grip.
    def octagon(x,y,c):
        return [(-x+c,-y),(x-c,-y),(x,-y+c),(x,y-c),(x-c,y),(-x+c,y),(-x,y-c),(-x,-y+c)]
    outer=octagon(.166,.145,.034)
    inner=octagon(.079,.060,.008)
    rows=[]
    for z,outline in [(-.245,outer),(.025,outer),(-.245,inner),(.025,inner)]:
        rows.append([mb.bm.verts.new((x,y,z)) for x,y in outline])
    a,b,c,d=rows
    for i in range(8):
        j=(i+1)%8
        for vs,role in [([a[i],a[j],b[j],b[i]],'armor2'),
                        ([c[j],c[i],d[i],d[j]],'dark'),
                        ([a[j],a[i],c[i],c[j]],'dark'),
                        ([b[i],b[j],d[j],d[i]],'armor')]:
            f=mb.bm.faces.new(vs);mb.role_of[f]=role


def fist():
    mb=MB();grip_ring(mb)
    # Four articulated curled fingers across the grip length, with clean dark gaps.
    # No finger extends into the grip tunnel or forward into the guard at z>=.05.
    for i in range(4):
        z=-.213+i*.060
        mb.box((-.12,-.171,z-.025),(.12,-.139,z+.025),'armor',.009)
    # Dorsal metacarpal plate; the wrist joins the positive-Y side of the fist.
    mb.box((-.12,.14,-.225),(.12,.171,-.005),'armor',.012)
    # Thumb lays across one outer side, clear of the bore.
    mb.box((.147,-.07,-.11),(.195,.105,.018),'armor2',.014)
    return mb


def free_fist():
    mb=MB()
    # The unarmed hand is clenched across X, rather than copying the cleaver bore.
    mb.box((-.145,-.15,-.105),(.145,.09,.105),'armor2',.028)
    mb.prism_z([(-.12,.055),(.12,.055),(.14,-.055),(.10,-.13),(-.10,-.13),(-.14,-.055)],.102,.137,'armor',.011)
    for i in range(4):
        x=(i-1.5)*.073
        mb.box((x-.032,-.205,.035),(x+.032,-.12,.125),'armor',.012)
    mb.box((-.19,-.11,-.025),(-.137,.015,.09),'armor2',.015)
    return mb


def validate_mesh(obj):
    bm=bmesh.new();bm.from_mesh(obj.data)
    bad=sum(not e.is_manifold for e in bm.edges)
    zero=sum(f.calc_area()<1e-10 for f in bm.faces)
    bm.free()
    assert bad==0 and zero==0,(obj.name,bad,zero)


def main():
    frag=os.path.join(PIECES_DIR,'arms.json')
    with open(frag) as source:
        previous = json.load(source)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    pieces={}
    builds=[('upperArmL','shoulderL',sleeve,False),('upperArmR','shoulderR',sleeve,True),
            ('elbowCupL','elbowL',lambda:elbow('L'),False),('elbowCupR','elbowR',lambda:elbow('R'),True),
            ('forearmR','elbowR',bracer,False),('forearmL','elbowL',launcher_bed,False),
            ('launcherCuffL','elbowL',launcher_cuff,False),
            ('wristCuffL','wristL',wrist,False),('wristCuffR','wristR',wrist,False),
            ('handL','handL',free_fist,False),('handR','handR',fist,False)]
    for name,joint,build,mirror in builds:
        obj=build().finish(name)
        if mirror:mirror_game_x(obj)
        validate_mesh(obj)
        finalize_normals(obj,45)
        to_blender(obj)
        # Weighting preserves broad planar panels across the single-segment bevels.
        bpy.context.view_layer.objects.active=obj
        mod=obj.modifiers.new('area-weighted panel normals','WEIGHTED_NORMAL')
        mod.keep_sharp=True;mod.weight=40
        bpy.ops.object.modifier_apply(modifier=mod.name)
        pj,n=export_piece(obj)
        pieces[name]={'part':'t3','joint':joint,**pj}
        print(name,n)
    pieces['launcher']=previous['pieces']['launcher']
    total=sum(p['tris'] for p in pieces.values())
    assert total<=4500,total
    out={'pieces':pieces,'anchors':previous['anchors']}
    text=json.dumps(out,separators=(',',':'))
    tmp=frag+'.tmp'
    with open(tmp,'w') as f:f.write(text)
    os.replace(tmp,frag)
    print('ARMS',total,'tris',len(text.encode()),'bytes; launcher preserved')



if __name__ == '__main__':
    main()
