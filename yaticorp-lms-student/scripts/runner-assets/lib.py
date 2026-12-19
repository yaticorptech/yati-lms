"""
Math Runner 3D — shared helpers for the Blender asset scripts (2026-12-19).

Run with Blender 4.2 LTS, headless:
    /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/runner-assets/hero.py
    /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/runner-assets/kit.py

Every model is one mesh with painted vertex colours (no textures), so a whole model is a single draw call in the
game and the kit pieces can be instanced. Blender space: z up, the front of a model faces −y. The glTF export turns
that into three.js space (y up, front +z).
"""
import math
import random
import bpy
from mathutils import Vector, Quaternion, Matrix

TAU = math.pi * 2


def smooth(x, a, b):
    if a == b:
        return 1.0 if x >= a else 0.0
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def lin(c):
    """sRGB (what the eye picks) → linear (what the file stores)."""
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


def hexc(h):
    return ((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255)


class Build:
    """Collects parts into one mesh: positions, faces, a colour per vertex and bone weights per vertex."""

    def __init__(self):
        self.v, self.f, self.c, self.w, self.uv = [], [], [], [], []

    def add(self, verts, faces, color, weight=None, uv=None):
        base = len(self.v)
        for i, p in enumerate(verts):
            p = Vector(p)
            self.v.append(p)
            col = color(p, i) if callable(color) else (color[i] if isinstance(color, list) else color)
            self.c.append(col)
            self.w.append(weight(p) if callable(weight) else (weight or {}))
            self.uv.append(uv[i] if uv else (0.0, 0.0))
        for f in faces:
            self.f.append(tuple(base + i for i in f))
        return self

    def merge(self, other, matrix=None):
        base = len(self.v)
        for i, p in enumerate(other.v):
            self.v.append(matrix @ p if matrix else p.copy())
            self.c.append(other.c[i]); self.w.append(other.w[i]); self.uv.append(other.uv[i])
        for f in other.f:
            self.f.append(tuple(base + i for i in f))
        return self

    def to_object(self, name, shade=0.26, ground=None, use_uv=False, flat=False):
        """shade: how much the under-sides are darkened (a painted-in soft shadow). ground: (z0, z1, amount) darkens
        towards the foot of a model, as contact shadow."""
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(p) for p in self.v], [], self.f)
        me.validate()
        me.update()
        for p in me.polygons:
            p.use_smooth = not flat
        attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        normals = [v.normal.copy() for v in me.vertices]
        for i, v in enumerate(me.vertices):
            c = self.c[i]
            k = 1 - shade * (0.5 - 0.5 * normals[i].z)
            if ground:
                k *= 1 - ground[2] * (1 - smooth(v.co.z, ground[0], ground[1]))
            attr.data[i].color = (*lin(tuple(max(0.0, min(1.0, x * k)) for x in c)), 1.0)
        me.color_attributes.active_color = attr
        me.color_attributes.render_color_index = 0
        if use_uv:
            layer = me.uv_layers.new(name='UVMap')
            for loop in me.loops:
                layer.data[loop.index].uv = self.uv[loop.vertex_index]
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.data.materials.append(paint_material())
        groups = {}
        for i, w in enumerate(self.w):
            for bone, val in w.items():
                if val <= 0.001:
                    continue
                if bone not in groups:
                    groups[bone] = ob.vertex_groups.new(name=bone)
                groups[bone].add([i], val, 'REPLACE')
        return ob


def paint_material(name='Paint', rough=0.72):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = False
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = 0.0
    col = nt.nodes.new('ShaderNodeVertexColor')
    col.layer_name = 'Col'
    nt.links.new(col.outputs['Color'], bsdf.inputs['Base Color'])
    return m


# ───────────────────────── shapes (each returns verts, faces) ─────────────────────────

def ellipsoid(c, r, seg=18, ring=12, keep=None):
    """A UV sphere scaled to radii r = (x, y, z). keep(p) drops the vertices it says no to (an open shell)."""
    c = Vector(c)
    verts, idx = [], {}
    for j in range(ring + 1):
        th = math.pi * j / ring
        for i in range(seg):
            ph = TAU * i / seg
            verts.append(c + Vector((r[0] * math.sin(th) * math.cos(ph), r[1] * math.sin(th) * math.sin(ph), r[2] * math.cos(th))))
    faces = []
    for j in range(ring):
        for i in range(seg):
            a, b = j * seg + i, j * seg + (i + 1) % seg
            d, e = (j + 1) * seg + i, (j + 1) * seg + (i + 1) % seg
            if j == 0:
                faces.append((a, d, e))
            elif j == ring - 1:
                faces.append((a, d, b))
            else:
                faces.append((a, d, e, b))
    if keep:
        ok = [keep(p) for p in verts]
        remap, out = {}, []
        for i, p in enumerate(verts):
            if ok[i]:
                remap[i] = len(out); out.append(p)
        faces = [tuple(remap[i] for i in f) for f in faces if all(ok[i] for i in f)]
        verts = out
    return verts, faces


def frames(path):
    """A steady frame (right, up) at each point of a path, so a tube does not twist."""
    path = [Vector(p) for p in path]
    tang = []
    for i in range(len(path)):
        a = path[max(0, i - 1)]; b = path[min(len(path) - 1, i + 1)]
        t = (b - a)
        tang.append(t.normalized() if t.length > 1e-9 else Vector((0, 0, 1)))
    ref = Vector((1, 0, 0)) if abs(tang[0].x) < 0.9 else Vector((0, 1, 0))
    right = tang[0].cross(ref).normalized()
    out = []
    for t in tang:
        right = (right - t * right.dot(t))
        right = right.normalized() if right.length > 1e-6 else t.orthogonal().normalized()
        out.append((right.copy(), t.cross(right).normalized()))
    return path, out


def tube(path, radii, seg=12, caps=True, squash=1.0):
    """A round (or squashed) tube along a path with a radius at each point."""
    path, fr = frames(path)
    verts, faces = [], []
    for k, p in enumerate(path):
        r, u = fr[k]
        for i in range(seg):
            a = TAU * i / seg
            verts.append(p + r * (math.cos(a) * radii[k]) + u * (math.sin(a) * radii[k] * squash))
    for k in range(len(path) - 1):
        for i in range(seg):
            a, b = k * seg + i, k * seg + (i + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    if caps:
        verts.append(path[0]); c0 = len(verts) - 1
        verts.append(path[-1]); c1 = len(verts) - 1
        last = (len(path) - 1) * seg
        for i in range(seg):
            faces.append((c0, (i + 1) % seg, i))
            faces.append((c1, last + i, last + (i + 1) % seg))
    return verts, faces


def limb(points, radii, seg=14, round0=True, round1=True):
    """A tube with rounded ends."""
    pts = [Vector(p) for p in points]
    rad = list(radii)
    if round0:
        d = (pts[0] - pts[1]).normalized()
        pts = [pts[0] + d * rad[0] * 0.85, pts[0] + d * rad[0] * 0.5] + pts
        rad = [rad[0] * 0.45, rad[0] * 0.85] + rad
    if round1:
        d = (pts[-1] - pts[-2]).normalized()
        pts = pts + [pts[-1] + d * rad[-1] * 0.5, pts[-1] + d * rad[-1] * 0.85]
        rad = rad + [rad[-1] * 0.85, rad[-1] * 0.45]
    return tube(pts, rad, seg)


def lathe(profile, seg=24, a0=0.0, a1=TAU, gap=None):
    """Rings round the z axis. profile: (z, rx, ry[, y offset]). a0..a1: an open shell (angle 0 = front, −y).
    gap(z) → half-angle of an opening at the front."""
    verts, faces = [], []
    closed = gap is None and abs((a1 - a0) - TAU) < 1e-6
    n = seg if closed else seg + 1
    for row in profile:
        z, rx, ry = row[0], row[1], row[2]
        yo = row[3] if len(row) > 3 else 0.0
        lo, hi = (a0, a1) if gap is None else (gap(z), TAU - gap(z))
        for i in range(n):
            a = lo + (hi - lo) * (i / seg)
            verts.append(Vector((math.sin(a) * rx, -math.cos(a) * ry + yo, z)))
    for k in range(len(profile) - 1):
        for i in range(seg):
            a = k * n + i
            b = k * n + ((i + 1) % n if closed else i + 1)
            faces.append((a, b, b + n, a + n))
    return verts, faces


def cap_fan(verts, faces, ring_start, count, center, flip=False):
    verts.append(Vector(center)); c = len(verts) - 1
    for i in range(count):
        a, b = ring_start + i, ring_start + (i + 1) % count
        faces.append((c, a, b) if flip else (c, b, a))


def patch(c, r, yaw, pitch, rx, ry, lift=0.004, n=14, rings=4, roll=0.0, shape=None):
    """A small painted patch lying on an ellipsoid (centre c, radii r) around the direction (yaw, pitch) in degrees;
    yaw 0 is the front (−y), positive yaw is the model's left (+x)."""
    c = Vector(c)
    ya, pi = math.radians(yaw), math.radians(pitch)
    d0 = Vector((math.sin(ya) * math.cos(pi), -math.cos(ya) * math.cos(pi), math.sin(pi)))
    right = Vector((math.cos(ya), math.sin(ya), 0))
    up = right.cross(d0) * -1
    if up.z < 0:
        up = -up
    cr, sr = math.cos(math.radians(roll)), math.sin(math.radians(roll))
    right, up = right * cr + up * sr, up * cr - right * sr
    R = (r[0] + r[1] + r[2]) / 3

    def on(d):
        d = d.normalized()
        return c + Vector((d.x * (r[0] + lift), d.y * (r[1] + lift), d.z * (r[2] + lift)))
    verts, faces = [on(d0)], []
    for k in range(1, rings + 1):
        rho = k / rings
        for i in range(n):
            a = TAU * i / n
            s = shape(a) if shape else 1.0
            verts.append(on(d0 + right * (rx / R * rho * math.cos(a) * s) + up * (ry / R * rho * math.sin(a) * s)))
    for i in range(n):
        faces.append((0, 1 + i, 1 + (i + 1) % n))
    for k in range(1, rings):
        for i in range(n):
            a, b = 1 + (k - 1) * n + i, 1 + (k - 1) * n + (i + 1) % n
            faces.append((a, a + n, b + n, b))
    return verts, faces


def box(c, s, bevel=0.0, seg=10, ring=6):
    """A box (centre c, size s). bevel > 0 rounds the edges by cutting the corners."""
    c = Vector(c); hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
    if bevel <= 0:
        v = [c + Vector((x * hx, y * hy, z * hz)) for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)]
        return v, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    # A rounded box: an ellipsoid pushed out to the box's faces (a superellipsoid), cheap and soft.
    v, f = ellipsoid((0, 0, 0), (1, 1, 1), seg, ring)
    e = max(0.12, min(1.0, bevel))
    out = []
    for p in v:
        q = Vector(tuple(math.copysign(abs(x) ** e, x) for x in p))
        out.append(c + Vector((q.x * hx, q.y * hy, q.z * hz)))
    return out, f


def blob(c, r, seed, rough=0.22, seg=14, ring=9, flat_bottom=None):
    """A lumpy rock or leaf-cloud: an ellipsoid pushed in and out by a few random waves."""
    rnd = random.Random(seed)
    waves = [(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized(), rnd.uniform(1.5, 4.0), rnd.uniform(0, TAU)) for _ in range(6)]
    v, f = ellipsoid((0, 0, 0), (1, 1, 1), seg, ring)
    out = []
    for p in v:
        k = 1 + rough * sum(math.sin(p.dot(w[0]) * w[1] + w[2]) for w in waves) / 3
        q = Vector((p.x * r[0] * k, p.y * r[1] * k, p.z * r[2] * k)) + Vector(c)
        if flat_bottom is not None and q.z < flat_bottom:
            q.z = flat_bottom
        out.append(q)
    return out, f


# ───────────────────────── scene, export, preview ─────────────────────────

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30


def export_glb(path, objects=None, animations=False):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects or bpy.context.scene.objects:
        o.select_set(True)
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
              export_normals=True, export_tangents=False, export_materials='EXPORT', export_cameras=False, export_lights=False,
              export_animations=animations, export_skins=animations, export_morph=False)
    if animations:
        kw.update(export_animation_mode='ACTIONS', export_force_sampling=True, export_nla_strips=True,
                  export_optimize_animation_size=True, export_anim_single_armature=True, export_def_bones=False)
    try:
        bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)


def render_preview(path, look_at=(0, 0, 0.9), dist=4.0, yaw=25, pitch=8, size=(900, 900), frame=None, ortho=None):
    """A quick Workbench picture with the vertex colours, to check a model by eye."""
    sc = bpy.context.scene
    if frame is not None:
        sc.frame_set(frame)
    cam_d = bpy.data.cameras.new('PreviewCam')
    cam = bpy.data.objects.new('PreviewCam', cam_d)
    sc.collection.objects.link(cam)
    ya, pi = math.radians(yaw), math.radians(pitch)
    target = Vector(look_at)
    cam.location = target + Vector((math.sin(ya) * math.cos(pi), -math.cos(ya) * math.cos(pi), math.sin(pi))) * dist
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam_d.lens = 60
    if ortho:
        cam_d.type = 'ORTHO'; cam_d.ortho_scale = ortho
    sc.camera = cam
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light = 'STUDIO'; sh.color_type = 'VERTEX'; sh.show_shadows = False; sh.show_cavity = True
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.film_transparent = False
    sc.world = sc.world or bpy.data.worlds.new('W')
    sc.display.render_aa = '8'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)


__all__ = ['Build', 'ellipsoid', 'tube', 'limb', 'lathe', 'patch', 'box', 'blob', 'cap_fan', 'smooth', 'mix', 'hexc', 'lin',
           'reset_scene', 'export_glb', 'render_preview', 'TAU', 'Vector', 'Quaternion', 'Matrix', 'math', 'random', 'bpy']
