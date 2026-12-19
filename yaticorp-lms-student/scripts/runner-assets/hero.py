"""
Math Runner 3D — the runner (2026-12-19), modelled, rigged and animated in Blender from the user's character sheet:
spiky brown hair, a red jacket with a yellow-lined hood and white lower sleeves, a white tee with a lightning bolt,
blue cargo jeans, red-and-white trainers, black wristbands.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/runner-assets/hero.py [-- preview.png]

Writes public/games/runner/hero.glb: one skinned mesh (vertex colours), 17 bones, nine clips —
Idle, Run, Jump, Slide, Stumble, Death, Victory, Cheer, Wrong.
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: E402,F403

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'games', 'runner', 'hero.glb')

SKIN = hexc(0xf6c29a); SKIN_D = hexc(0xe2a57c); BLUSH = hexc(0xf59a8a)
HAIR = hexc(0x55210f); HAIR_L = hexc(0x9a5226)
RED = hexc(0xd92323); RED_D = hexc(0xa81616); YEL = hexc(0xf9c21b); WHITE = hexc(0xf7f5f0)
JEAN = hexc(0x23499c); JEAN_D = hexc(0x183572); BLACK = hexc(0x1c1c22); SOLE = hexc(0x3a2a22)

# ── the skeleton (rest pose: standing, arms a little out) ──
HEAD_C = Vector((0, -0.005, 1.462)); HEAD_R = (0.206, 0.198, 0.213)
J = {
    'hips': ((0, 0, 0.80), (0, 0, 0.93)), 'spine': ((0, 0, 0.93), (0, 0, 1.08)), 'chest': ((0, 0, 1.08), (0, 0, 1.25)),
    'head': ((0, 0, 1.25), (0, 0, 1.72)),
}
for s, n in ((1, 'L'), (-1, 'R')):
    J[f'upperarm.{n}'] = ((s * 0.205, 0, 1.19), (s * 0.275, 0, 0.985))
    J[f'forearm.{n}'] = ((s * 0.275, 0, 0.985), (s * 0.33, 0, 0.80))
    J[f'thigh.{n}'] = ((s * 0.085, 0, 0.78), (s * 0.092, 0, 0.44))
    J[f'shin.{n}'] = ((s * 0.092, 0, 0.44), (s * 0.098, 0, 0.11))
    J[f'foot.{n}'] = ((s * 0.098, 0, 0.11), (s * 0.098, -0.17, 0.03))
PARENT = {'spine': 'hips', 'chest': 'spine', 'head': 'chest'}
for n in 'LR':
    PARENT.update({f'upperarm.{n}': 'chest', f'forearm.{n}': f'upperarm.{n}', f'thigh.{n}': 'hips', f'shin.{n}': f'thigh.{n}', f'foot.{n}': f'shin.{n}'})


def w_head(_p):
    return {'head': 1.0}


def w_torso(p):
    a = smooth(p.z, 0.84, 0.93); b = smooth(p.z, 1.03, 1.13)
    return {'hips': 1 - a, 'spine': a * (1 - b), 'chest': a * b}


def w_arm(n):
    S, E = Vector(J[f'upperarm.{n}'][0]), Vector(J[f'upperarm.{n}'][1])
    W = Vector(J[f'forearm.{n}'][1])
    up, fo = (E - S).normalized(), (W - E).normalized()
    bis = (up + fo).normalized()

    def f(p):
        wf = smooth((p - E).dot(bis), -0.04, 0.04)
        wc = 1 - smooth((p - S).dot(up), -0.05, 0.05)
        return {'chest': wc, f'upperarm.{n}': (1 - wc) * (1 - wf), f'forearm.{n}': (1 - wc) * wf}
    return f


def w_leg(n):
    def f(p):
        wh = smooth(p.z, 0.73, 0.82)
        ws = 1 - smooth(p.z, 0.39, 0.49)
        wf = 1 - smooth(p.z, 0.10, 0.15)
        return {'hips': wh, f'thigh.{n}': (1 - wh) * (1 - ws), f'shin.{n}': ws * (1 - wf), f'foot.{n}': ws * wf}
    return f


def dense(points, radii, n=40):
    """The same path with many more rings, so painted stripes come out crisp."""
    pts = [Vector(p) for p in points]
    acc = [0.0]
    for i in range(1, len(pts)):
        acc.append(acc[-1] + (pts[i] - pts[i - 1]).length)
    P, R = [], []
    for k in range(n + 1):
        d = acc[-1] * k / n
        i = max(j for j in range(len(acc) - 1) if acc[j] <= d + 1e-9)
        t = (d - acc[i]) / max(1e-9, acc[i + 1] - acc[i])
        P.append(pts[i].lerp(pts[i + 1], t)); R.append(radii[i] + (radii[i + 1] - radii[i]) * t)
    return P, R


def build_mesh():
    B = Build()

    # ── head ──
    B.add(*ellipsoid(HEAD_C, HEAD_R, 28, 20), SKIN, w_head)
    B.add(*limb([(0, 0, 1.20), (0, 0, 1.31)], [0.058, 0.055], 12), SKIN_D, w_head)
    for s in (1, -1):
        B.add(*ellipsoid((s * HEAD_R[0], 0.012, HEAD_C.z - 0.025), (0.03, 0.036, 0.055), 12, 8), SKIN, w_head)
        B.add(*ellipsoid((s * (HEAD_R[0] + 0.011), 0.004, HEAD_C.z - 0.025), (0.016, 0.02, 0.034), 10, 6), SKIN_D, w_head)
        # eyes: a dark lash line, the white, a warm brown iris, the pupil, two lights
        B.add(*patch(HEAD_C, HEAD_R, s * 22, -3.5, 0.052, 0.058, 0.003, 18), HAIR, w_head)
        B.add(*patch(HEAD_C, HEAD_R, s * 22, -5.5, 0.048, 0.053, 0.006, 18), WHITE, w_head)
        B.add(*patch(HEAD_C, HEAD_R, s * 20.5, -6.5, 0.036, 0.044, 0.009, 18), hexc(0x5a2c0e), w_head)
        B.add(*patch(HEAD_C, HEAD_R, s * 20.5, -7.5, 0.027, 0.033, 0.011, 16), hexc(0xb5651d), w_head)
        B.add(*patch(HEAD_C, HEAD_R, s * 20.5, -6.5, 0.016, 0.021, 0.013, 14), BLACK, w_head)
        B.add(*patch(HEAD_C, HEAD_R, s * 20.5 + 4, -2, 0.011, 0.012, 0.015, 10, 2), (1, 1, 1), w_head)
        B.add(*patch(HEAD_C, HEAD_R, s * 20.5 - 3.5, -11, 0.005, 0.006, 0.015, 8, 2), (1, 1, 1), w_head)
        # brows: thick and dark, tilted down towards the nose
        B.add(*patch(HEAD_C, HEAD_R, s * 22, 15, 0.062, 0.02, 0.008, 16, 3, roll=s * 16), HAIR, w_head)
        B.add(*patch(HEAD_C, HEAD_R, s * 44, -26, 0.036, 0.024, 0.003, 14, 3), mix(SKIN, BLUSH, 0.5), w_head)
    B.add(*ellipsoid((0, HEAD_C.y - HEAD_R[1] - 0.004, HEAD_C.z - 0.062), (0.02, 0.02, 0.017), 12, 8), mix(SKIN, SKIN_D, 0.5), w_head)
    # a wide grin: the mouth, a full row of top teeth, a little tongue
    smile = lambda a: 1.0 if math.sin(a) < 0 else 0.3  # noqa: E731
    B.add(*patch(HEAD_C, HEAD_R, 0, -36, 0.082, 0.05, 0.005, 20, 4, shape=smile), hexc(0x7a1f1f), w_head)
    B.add(*patch(HEAD_C, HEAD_R, 0, -37.5, 0.068, 0.026, 0.008, 18, 3, shape=smile), (1, 1, 1), w_head)
    B.add(*patch(HEAD_C, HEAD_R, 0, -47, 0.03, 0.01, 0.008, 14, 2), hexc(0xe8707a), w_head)

    # ── hair: a cap over the skull, a full mop on top and thick wavy locks that flick out at the tips ──
    hc = HEAD_C + Vector((0, 0.014, 0.014)); hr = (HEAD_R[0] + 0.022, HEAD_R[1] + 0.026, HEAD_R[2] + 0.03)

    def scalp(p):
        d = p - hc
        return d.z > 0.08 - 0.5 * max(0.0, d.y) or (d.y > 0.03 and d.z > -0.16)
    B.add(*ellipsoid(hc, hr, 28, 20, keep=scalp), HAIR, w_head)
    B.add(*blob(hc + Vector((0, 0.015, 0.105)), (0.215, 0.22, 0.165), 3, 0.1, 20, 12), HAIR, w_head)
    rnd = random.Random(11)

    def lock(yaw, pitch, length, r0, flow, curl=0.3, out=0.35):
        ya, pi = math.radians(yaw), math.radians(pitch)
        d = Vector((math.sin(ya) * math.cos(pi), -math.cos(ya) * math.cos(pi), math.sin(pi)))
        base = hc + Vector((d.x * hr[0], d.y * hr[1], d.z * hr[2])) * 0.9
        flow = Vector(flow)
        n = 8
        pts, rad = [], []
        for k in range(n + 1):
            t = k / n
            pts.append(base + (d * (out * t) + flow * t + Vector((0, 0, curl)) * t ** 3) * length)
            rad.append(r0 * 1.5 * (t + 0.1) ** 0.4 * (1 - t) ** 0.6 + 0.004)
        v, f = tube(pts, rad, 8, squash=0.78)
        cols = [mix(HAIR, HAIR_L, 0.75 * math.sin(math.pi * min(1.0, (i // 8) / n)) ** 2) for i in range(len(v))]
        B.add(v, f, cols, w_head)
    j = lambda a: rnd.uniform(-a, a)  # noqa: E731
    for yaw in range(-66, 67, 22):          # the fringe: swept across the forehead to his left, tips flicking up
        lock(yaw + j(4), 40 + j(4), 0.2 + j(0.02), 0.07, (0.55, -0.5, -0.2), 0.45, 0.2)
    for yaw in range(-70, 71, 28):          # the quiff behind it: up and over
        lock(yaw + j(6), 58 + j(5), 0.24 + j(0.03), 0.086, (0.5, -0.5, 0.15), 0.4, 0.3)
    for yaw in range(-165, 166, 30):        # the crown
        lock(yaw + j(8), 66 + j(8), 0.21 + j(0.03), 0.09, (0.5 + j(0.15), -0.4 + j(0.15), 0.12), 0.3, 0.3)
    for yaw in (-30, 20, 80, 150, -110, -170):
        lock(yaw + j(10), 82 + j(4), 0.2 + j(0.03), 0.09, (0.5, -0.4, 0.15), 0.3, 0.3)
    for s in (1, -1):                       # the sides: out past the ears, curling up
        for yaw, pitch in ((68, 30), (86, 20), (104, 26), (122, 10)):
            ya = math.radians(s * yaw)
            lock(s * yaw + j(4), pitch + j(5), 0.19 + j(0.02), 0.07, (math.sin(ya) * 0.55, -math.cos(ya) * 0.55, -0.25), 0.6)
        lock(s * 74, 6, 0.1, 0.045, (0, -0.25, -0.75), 0.1, 0.1)     # the sideburn
    for yaw in range(140, 221, 20):         # the back: down the neck, flicking out
        ya = math.radians(yaw)
        for pitch in (24, -6):
            lock(yaw + j(6), pitch + j(5), 0.2 + j(0.02), 0.085, (math.sin(ya) * 0.5, -math.cos(ya) * 0.5, -0.4), 0.55)

    # ── body: the tee, the open jacket, the hood ──
    tee = [(0.79, 0.145, 0.112), (0.86, 0.146, 0.113), (0.95, 0.143, 0.11), (1.04, 0.152, 0.115), (1.12, 0.168, 0.122),
           (1.19, 0.172, 0.118), (1.235, 0.13, 0.095), (1.262, 0.07, 0.06)]
    B.add(*lathe(tee, 24), WHITE, w_torso)

    def tee_y(x, z):
        row = min(tee, key=lambda r: abs(r[0] - z))
        return -row[2] * math.sqrt(max(0.05, 1 - (x / row[1]) ** 2))
    bolt = [(-0.012, 1.165), (0.04, 1.165), (0.012, 1.1), (0.045, 1.1), (-0.032, 0.985), (-0.008, 1.07), (-0.04, 1.07)]
    for tri in ((0, 1, 2), (0, 2, 6), (2, 5, 6), (2, 3, 5), (3, 4, 5)):
        pts = [bolt[i] for i in tri]
        B.add([(x, tee_y(x, z) - 0.006, z) for x, z in pts], [(0, 1, 2)], YEL, w_torso)

    def jacket_col(p, _i):
        if p.z < 0.868:
            return YEL if 0.85 < p.z < 0.86 else WHITE if p.z < 0.85 else RED_D
        return RED
    jac = [(0.84, 0.165, 0.133), (0.87, 0.172, 0.138), (0.95, 0.17, 0.135), (1.04, 0.178, 0.14), (1.12, 0.193, 0.148),
           (1.19, 0.197, 0.143), (1.24, 0.15, 0.115), (1.265, 0.1, 0.085)]
    gap = lambda z: math.radians(46 - 24 * smooth(z, 0.86, 1.22))  # noqa: E731
    fine = []
    for i in range(len(jac) - 1):
        for k in range(8):
            t = k / 8
            fine.append(tuple(jac[i][j] + (jac[i + 1][j] - jac[i][j]) * t for j in range(3)))
    fine.append(jac[-1])
    B.add(*lathe(fine, 28, gap=gap), jacket_col, w_torso)
    for s in (1, -1):                       # the zip edge down each side of the opening
        edge = []
        for z, rx, ry in jac[:-1]:
            a = gap(z)
            edge.append((s * math.sin(a) * rx, -math.cos(a) * ry, z))
        B.add(*tube(edge, [0.012] * len(edge), 8), WHITE, w_torso)
        # hood strings with yellow tips
        B.add(*tube([(s * 0.06, -0.125, 1.2), (s * 0.068, -0.14, 1.13), (s * 0.07, -0.142, 1.06)], [0.007, 0.007, 0.007], 6), WHITE, w_torso)
        B.add(*ellipsoid((s * 0.07, -0.142, 1.045), (0.011, 0.011, 0.02), 8, 6), YEL, w_torso)
        # chest pocket flap
        B.add(*box((s * 0.125, -0.118, 0.955), (0.07, 0.016, 0.012), 0.5), RED_D, w_torso)
    # the hood: a yellow-lined collar round the neck and the hood lying on the back
    ring = [(math.sin(a) * 0.132, -math.cos(a) * 0.108 + 0.024, 1.258 + 0.05 * (1 - math.cos(a)) / 2) for a in [TAU * i / 24 for i in range(25)]]

    def hood_col(p, _i):
        e = math.hypot(p.x / 0.132, (p.y - 0.024) / 0.108)
        return YEL if e < 1.2 else RED
    v, f = tube(ring, [0.044] * len(ring), 12, caps=False)
    B.add(v, f, hood_col, w_torso)
    B.add(*ellipsoid((0, 0.15, 1.2), (0.15, 0.085, 0.125), 18, 12), RED, w_torso)
    B.add(*ellipsoid((0, 0.125, 1.275), (0.105, 0.055, 0.05), 14, 8), YEL, w_torso)
    for tri in ((0, 1, 2), (0, 2, 6), (2, 5, 6), (2, 3, 5), (3, 4, 5)):   # the bolt again, on the back
        pts = [bolt[i] for i in tri]
        B.add([(-x * 1.25, 0.147 - 0.25 * x * x, 0.98 + (z - 0.985) * 0.95) for x, z in pts], [(0, 1, 2)], YEL, w_torso)

    # ── arms ──
    for s, n in ((1, 'L'), (-1, 'R')):
        S, E, W = Vector(J[f'upperarm.{n}'][0]), Vector(J[f'upperarm.{n}'][1]), Vector(J[f'forearm.{n}'][1])
        wa = w_arm(n)
        cuff = E + (W - E) * 0.62

        def sleeve_col(p, _i, S=S, E=E, cuff=cuff):
            t = (p - S).dot((E - S).normalized()) / (E - S).length
            if t < 0.78:
                return YEL if (0.42 < t < 0.5 or 0.58 < t < 0.66) else RED
            u = (p - E).dot((cuff - E).normalized()) / (cuff - E).length
            return YEL if u > 0.8 else WHITE
        B.add(*ellipsoid(S + Vector((-s * 0.012, 0, -0.012)), (0.07, 0.07, 0.068), 14, 10), RED, wa)
        mid = E + (cuff - E) * 0.5
        B.add(*limb(*dense([S, S + (E - S) * 0.5, E, mid, cuff], [0.066, 0.064, 0.06, 0.058, 0.057], 44), 14), sleeve_col, wa)
        B.add(*limb([cuff, W], [0.04, 0.036], 12), SKIN, wa)
        B.add(*tube([W + (E - W).normalized() * 0.07, W + (E - W).normalized() * 0.012], [0.05, 0.05], 12), BLACK, wa)
        hand = W + (W - E).normalized() * 0.05
        B.add(*ellipsoid(hand, (0.046, 0.052, 0.06), 14, 10), SKIN, wa)
        B.add(*ellipsoid(hand + Vector((0, -0.045, 0.012)), (0.02, 0.026, 0.03), 10, 6), SKIN, wa)
        for k in range(3):                  # knuckle lines
            B.add(*tube([hand + Vector((s * 0.03, -0.03 + k * 0.022, -0.045)), hand + Vector((s * 0.043, -0.03 + k * 0.022, -0.012))], [0.0035, 0.0035], 5), SKIN_D, wa)

    # ── jeans ──
    def hips_col(p, _i):
        return BLACK if 0.868 < p.z < 0.9 else JEAN
    B.add(*lathe([(0.68, 0.1, 0.09), (0.72, 0.15, 0.118), (0.8, 0.158, 0.123), (0.87, 0.152, 0.118), (0.9, 0.15, 0.116)], 24), hips_col, w_torso)
    B.add(*box((0, -0.121, 0.884), (0.04, 0.012, 0.03), 0.5), YEL, w_torso)
    for s, n in ((1, 'L'), (-1, 'R')):
        H, K, A = Vector(J[f'thigh.{n}'][0]), Vector(J[f'thigh.{n}'][1]), Vector(J[f'shin.{n}'][1])
        wl = w_leg(n)
        pts = [H, H + (K - H) * 0.5, K, K + (A - K) * 0.5, A + Vector((0, 0, 0.1)), A + Vector((0, 0, 0.055)), A + Vector((0, 0, 0.03))]
        B.add(*limb(pts, [0.104, 0.1, 0.094, 0.093, 0.098, 0.096, 0.064], 16, round1=False),
              lambda p, _i: JEAN_D if p.z < 0.165 and int(p.z / 0.012) % 2 else JEAN, wl)
        B.add(*limb([A + Vector((0, 0, 0.06)), A + Vector((0, 0, -0.02))], [0.05, 0.048], 12), WHITE, wl)
        # the cargo pocket with its yellow flap, and a yellow tab at the hip
        B.add(*box((s * 0.176, 0.0, 0.575), (0.05, 0.13, 0.13), 0.45), JEAN, wl)
        B.add(*box((s * 0.186, 0.0, 0.634), (0.045, 0.135, 0.03), 0.45), YEL, wl)
        B.add(*box((s * 0.156, -0.085, 0.75), (0.02, 0.03, 0.085), 0.5), YEL, wl)
        B.add(*box((s * 0.092, -0.088, 0.44), (0.1, 0.02, 0.08), 0.5), JEAN_D, wl)   # the knee patch

        # ── trainers ──
        x = s * 0.098
        wf = {f'foot.{n}': 1.0}
        B.add(*box((x, -0.055, 0.016), (0.15, 0.35, 0.032), 0.55), SOLE, wf)
        B.add(*box((x, -0.055, 0.05), (0.158, 0.362, 0.05), 0.5), WHITE, wf)
        B.add(*ellipsoid((x, -0.035, 0.1), (0.072, 0.145, 0.068), 16, 10), RED, wf)
        B.add(*ellipsoid((x, -0.165, 0.078), (0.066, 0.07, 0.05), 14, 8), WHITE, wf)
        B.add(*limb([(x, 0.03, 0.1), (x, 0.028, 0.185)], [0.07, 0.066], 12), RED, wf)
        B.add(*tube([(x, 0.028, 0.19), (x, 0.028, 0.212)], [0.07, 0.068], 12), WHITE, wf)
        B.add(*ellipsoid((x, 0.1, 0.09), (0.052, 0.034, 0.06), 10, 8), YEL, wf)
        B.add(*box((x + s * 0.066, -0.04, 0.095), (0.014, 0.14, 0.034), 0.5), YEL, wf)
        B.add(*box((x - s * 0.066, -0.04, 0.095), (0.014, 0.14, 0.034), 0.5), WHITE, wf)
        B.add(*ellipsoid((x, -0.04, 0.15), (0.04, 0.075, 0.03), 10, 6), WHITE, wf)      # the tongue
        for k in range(4):
            y = -0.115 + k * 0.035
            z = 0.158 + k * 0.006
            B.add(*tube([(x - 0.04, y, z), (x + 0.04, y, z)], [0.008, 0.008], 6), WHITE, wf)
    return B.to_object('Hero', shade=0.3)


def build_rig(mesh):
    arm = bpy.data.armatures.new('Rig')
    rig = bpy.data.objects.new('Rig', arm)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (head, tail) in J.items():
        b = arm.edit_bones.new(name)
        b.head, b.tail = head, tail
        b.roll = 0
    for child, parent in PARENT.items():
        arm.edit_bones[child].parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh.parent = rig
    mod = mesh.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    return rig


def rot(rx=0, ry=0, rz=0):
    """Degrees about the model's own axes (x: to its left, y: behind it, z: up), applied x then y then z."""
    q = Quaternion((0, 0, 1), math.radians(rz)) @ Quaternion((0, 1, 0), math.radians(ry)) @ Quaternion((1, 0, 0), math.radians(rx))
    return q


def animate(rig, name, keys, loop=False):
    """keys: [(frame, {bone: (rx, ry, rz), 'move': (dx, dy, dz)})]. Rotations are about the model's axes, each
    relative to the bone's parent: a hanging limb swings forward with a negative x, a body leans forward with a
    positive x; a knee bends with a positive x on the shin, an elbow with a negative x on the forearm."""
    act = bpy.data.actions.new(name)
    rig.animation_data_create()
    rig.animation_data.action = act
    last = {}
    for frame, pose in keys:
        for pb in rig.pose.bones:
            pb.rotation_mode = 'QUATERNION'
            rest = pb.bone.matrix_local.to_quaternion()
            q = rest.inverted() @ rot(*pose.get(pb.name, (0, 0, 0))) @ rest
            if pb.name in last and last[pb.name].dot(q) < 0:
                q.negate()
            last[pb.name] = q.copy()
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=frame)
            if pb.name == 'hips':
                pb.location = rest.inverted() @ Vector(pose.get('move', (0, 0, 0)))
                pb.keyframe_insert('location', frame=frame)
    for fc in act.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = 'BEZIER'
            kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'
        if loop:
            fc.modifiers.new('CYCLES')
    act.use_fake_user = True
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, int(keys[0][0]), act)
    track.mute = True
    rig.animation_data.action = None
    return act


def mirror(pose):
    out = {}
    for k, v in pose.items():
        if k == 'move':
            out[k] = (-v[0], v[1], v[2]); continue
        name = k[:-1] + ('R' if k.endswith('L') else 'L') if k[-2:] in ('.L', '.R') else k
        out[name] = (v[0], -v[1], -v[2])
    return out


def clips(rig):
    # Run: a bouncy cartoon sprint, 18 frames a stride pair.
    contact = {'hips': (10, 0, 8), 'spine': (8, 0, -6), 'chest': (6, 0, -12), 'head': (-12, 0, 8), 'move': (0, 0, -0.045),
               'thigh.L': (-58, 0, 0), 'shin.L': (22, 0, 0), 'foot.L': (-12, 0, 0),
               'thigh.R': (32, 0, 0), 'shin.R': (88, 0, 0), 'foot.R': (25, 0, 0),
               'upperarm.R': (-62, -8, 0), 'forearm.R': (-95, 0, 0), 'upperarm.L': (58, 10, 0), 'forearm.L': (-70, 0, 0)}
    passing = {'hips': (12, 0, 0), 'spine': (8, 0, 0), 'chest': (6, 0, 0), 'head': (-12, 0, 0), 'move': (0, 0, 0.04),
               'thigh.L': (-8, 0, 0), 'shin.L': (14, 0, 0), 'foot.L': (8, 0, 0),
               'thigh.R': (-48, 0, 0), 'shin.R': (112, 0, 0), 'foot.R': (10, 0, 0),
               'upperarm.R': (-5, -6, 0), 'forearm.R': (-88, 0, 0), 'upperarm.L': (5, 6, 0), 'forearm.L': (-88, 0, 0)}
    animate(rig, 'Run', [(1, contact), (5.5, passing), (10, mirror(contact)), (14.5, mirror(passing)), (19, contact)])

    # Idle: breathing, a look to the side, weight on one leg.
    a = {'spine': (1, 0, 0), 'chest': (2, 0, 3), 'head': (-2, 0, 6), 'upperarm.L': (4, -6, 0), 'upperarm.R': (4, 6, 0),
         'forearm.L': (-14, 0, 0), 'forearm.R': (-14, 0, 0), 'move': (0, 0, 0)}
    b = {'spine': (3, 0, 0), 'chest': (4, 0, -3), 'head': (-4, 0, -8), 'upperarm.L': (6, -9, 0), 'upperarm.R': (6, 9, 0),
         'forearm.L': (-20, 0, 0), 'forearm.R': (-20, 0, 0), 'move': (0, 0, -0.012),
         'thigh.L': (-4, 0, 0), 'shin.L': (8, 0, 0), 'thigh.R': (-4, 0, 0), 'shin.R': (8, 0, 0), 'foot.L': (-4, 0, 0), 'foot.R': (-4, 0, 0)}
    animate(rig, 'Idle', [(1, a), (31, b), (61, a)])

    # Jump: knees up, arms thrown high.
    up = {'hips': (6, 0, 0), 'spine': (4, 0, 0), 'head': (-8, 0, 0), 'thigh.L': (-95, 0, 0), 'shin.L': (105, 0, 0),
          'thigh.R': (-40, 0, 0), 'shin.R': (95, 0, 0), 'foot.L': (20, 0, 0), 'foot.R': (30, 0, 0),
          'upperarm.L': (-150, -14, 0), 'forearm.L': (-30, 0, 0), 'upperarm.R': (-110, 24, 0), 'forearm.R': (-45, 0, 0)}
    crouch = {'hips': (14, 0, 0), 'move': (0, 0, -0.12), 'thigh.L': (-50, 0, 0), 'shin.L': (80, 0, 0), 'thigh.R': (-50, 0, 0), 'shin.R': (80, 0, 0),
              'upperarm.L': (45, -8, 0), 'upperarm.R': (45, 8, 0), 'forearm.L': (-30, 0, 0), 'forearm.R': (-30, 0, 0)}
    animate(rig, 'Jump', [(1, crouch), (5, up), (16, up), (22, passing)])

    # Slide: down low, one leg out in front, a hand trailing on the ground.
    sl = {'hips': (-32, 0, 10), 'spine': (-6, 0, 0), 'chest': (4, 0, -6), 'head': (30, 0, 0), 'move': (0, 0.05, -0.6),
          'thigh.L': (-60, 0, 0), 'shin.L': (8, 0, 0), 'foot.L': (20, 0, 0),
          'thigh.R': (-95, 0, 0), 'shin.R': (128, 0, 0), 'foot.R': (10, 0, 0),
          'upperarm.L': (42, -18, 0), 'forearm.L': (-8, 0, 0), 'upperarm.R': (-55, 20, 0), 'forearm.R': (-70, 0, 0)}
    sl2 = dict(sl, chest=(6, 0, -3), head=(32, 0, 3), move=(0, 0.05, -0.59))
    animate(rig, 'Slide', [(1, sl), (9, sl2), (17, sl)])

    # Stumble: knocked back on the heels, arms windmilling, then gathered again.
    st = {'hips': (-18, 0, 0), 'spine': (-14, 0, 0), 'head': (-10, 0, 0), 'move': (0, 0.06, -0.05),
          'thigh.L': (-40, 0, 0), 'shin.L': (30, 0, 0), 'thigh.R': (10, 0, 0), 'shin.R': (30, 0, 0),
          'upperarm.L': (-70, -70, 0), 'upperarm.R': (-40, 80, 0), 'forearm.L': (-20, 0, 0), 'forearm.R': (-30, 0, 0)}
    st2 = dict(st, **{'upperarm.L': (40, -80, 0), 'upperarm.R': (-90, 60, 0), 'hips': (-8, 0, 0)})
    animate(rig, 'Stumble', [(1, a), (5, st), (11, st2), (20, a)])

    # Death: a flat-out trip, face down, arms stretched ahead.
    trip = {'hips': (45, 0, 0), 'move': (0, -0.15, -0.2), 'head': (-25, 0, 0), 'thigh.L': (20, 0, 0), 'shin.L': (60, 0, 0), 'thigh.R': (-30, 0, 0), 'shin.R': (40, 0, 0),
            'upperarm.L': (-120, -20, 0), 'upperarm.R': (-120, 20, 0)}
    flat = {'hips': (84, 0, 0), 'spine': (-4, 0, 0), 'head': (-38, 0, 12), 'move': (0, -0.42, -0.66),
            'thigh.L': (8, 0, 0), 'shin.L': (26, 0, 0), 'thigh.R': (2, 0, 0), 'shin.R': (8, 0, 0), 'foot.L': (40, 0, 0), 'foot.R': (40, 0, 0),
            'upperarm.L': (-165, -22, 0), 'forearm.L': (-12, 0, 0), 'upperarm.R': (-150, 34, 0), 'forearm.R': (-30, 0, 0)}
    bounce = dict(flat, move=(0, -0.46, -0.6), hips=(80, 0, 0))
    animate(rig, 'Death', [(1, a), (6, trip), (12, flat), (15, bounce), (19, flat)])

    # Victory: jumping for joy, both fists up.
    v0 = {'move': (0, 0, -0.1), 'hips': (6, 0, 0), 'thigh.L': (-40, 0, 0), 'shin.L': (70, 0, 0), 'thigh.R': (-40, 0, 0), 'shin.R': (70, 0, 0),
          'upperarm.L': (-60, -40, 0), 'forearm.L': (-110, 0, 0), 'upperarm.R': (-60, 40, 0), 'forearm.R': (-110, 0, 0), 'head': (-6, 0, 0)}
    v1 = {'move': (0, 0, 0.22), 'spine': (-6, 0, 0), 'head': (-14, 0, 0), 'thigh.L': (-70, 0, 0), 'shin.L': (110, 0, 0), 'thigh.R': (10, 0, 0), 'shin.R': (70, 0, 0),
          'upperarm.L': (-165, -28, 0), 'forearm.L': (-25, 0, 0), 'upperarm.R': (-160, 32, 0), 'forearm.R': (-35, 0, 0)}
    animate(rig, 'Victory', [(1, v0), (8, v1), (13, mirror(v1)), (20, v0)])

    # Cheer: a quick fist pump on a right answer.
    ch = {'spine': (-4, 0, 0), 'chest': (0, 0, -10), 'head': (-8, 0, 0), 'move': (0, 0, 0.05),
          'upperarm.R': (-150, 20, 0), 'forearm.R': (-70, 0, 0), 'upperarm.L': (20, -10, 0), 'forearm.L': (-60, 0, 0),
          'thigh.L': (-20, 0, 0), 'shin.L': (30, 0, 0)}
    animate(rig, 'Cheer', [(1, a), (5, ch), (10, dict(ch, **{'upperarm.R': (-165, 20, 0)})), (17, a)])

    # Wrong: a slump and a shake of the head.
    no = {'spine': (10, 0, 0), 'chest': (8, 0, 0), 'head': (16, 0, 26), 'move': (0, 0, -0.03),
          'upperarm.L': (8, -4, 0), 'upperarm.R': (8, 4, 0), 'forearm.L': (-8, 0, 0), 'forearm.R': (-8, 0, 0)}
    animate(rig, 'Wrong', [(1, a), (6, no), (11, dict(no, head=(16, 0, -26))), (16, dict(no, head=(16, 0, 22))), (21, dict(no, head=(14, 0, -14))), (27, a)])


def main():
    reset_scene()
    mesh = build_mesh()
    rig = build_rig(mesh)
    clips(rig)
    print('HERO verts', len(mesh.data.vertices), 'tris', sum(len(p.vertices) - 2 for p in mesh.data.polygons))
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if argv:
        base = argv[0]
        render_preview(base + '-front.png', (0, 0, 0.92), 4.6, 20, 6)
        render_preview(base + '-back.png', (0, 0, 0.92), 4.6, 160, 10)
        render_preview(base + '-face.png', (0, 0, 1.5), 1.7, 15, 4)
        for clip, frame in (('Run', 1), ('Run', 6), ('Jump', 8), ('Slide', 1), ('Death', 12), ('Victory', 8), ('Cheer', 6), ('Stumble', 5)):
            rig.animation_data.action = bpy.data.actions[clip]
            render_preview(f'{base}-{clip}{frame}.png', (0, -0.1, 0.8), 5.2, 60, 8, (520, 520), frame=frame)
        rig.animation_data.action = None
        for pb in rig.pose.bones:
            pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
    export_glb(os.path.abspath(OUT), [rig, mesh], animations=True)
    print('WROTE', os.path.abspath(OUT), os.path.getsize(OUT))


main()
