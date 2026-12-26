"""
Math Runner 3D — the world kit (2026-12-19), modelled in Blender: modular scenery and obstacles for the worlds
(Jungle Falls, Desert Ruins, Frost Peaks). Every piece is one mesh with painted vertex colours, its origin on the
ground, so the game can instance it and tint it per world.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/runner-assets/kit.py [-- preview]

Writes public/games/runner/kit.glb. Blender y runs along the track, x across it.
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: E402,F403

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'games', 'runner', 'kit.glb')

LEAF_D = hexc(0x1f7a3a); LEAF = hexc(0x3fae49); LEAF_L = hexc(0x9bd84a); BARK = hexc(0x7a4f2a); BARK_D = hexc(0x53351c)
STONE = hexc(0x9a968c); STONE_D = hexc(0x6e6a63); STONE_L = hexc(0xc4bfb2); MOSS = hexc(0x6aa84f)
SAND = hexc(0xe3c078); SAND_D = hexc(0xb98f4e); WOOD = hexc(0xa9713c); WOOD_D = hexc(0x6b4423); WOOD_L = hexc(0xd29a5c)
WATER = hexc(0x4fc3f7); FOAM = hexc(0xf2fbff); GOLD = hexc(0xffc928); GOLD_D = hexc(0xd98a0a)


def by_height(lo, hi, z0, z1, seed=0, jitter=0.06):
    rnd = random.Random(seed)

    def f(p, _i):
        t = smooth(p.z, z0, z1)
        j = rnd.uniform(-jitter, jitter)
        return tuple(max(0, min(1, x + j)) for x in mix(lo, hi, t))
    return f


def leaf(B, base, direction, length, width, arch=0.3, droop=0.5, lo=LEAF_D, hi=LEAF_L, n=7, fold=0.25):
    """A leaf blade: a folded strip that arches up and droops at the tip."""
    base = Vector(base); d = Vector(direction).normalized()
    side = d.cross(Vector((0, 0, 1)))
    side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))
    verts, faces, cols = [], [], []
    for k in range(n + 1):
        t = k / n
        c = base + d * (length * t) + Vector((0, 0, arch * length * math.sin(math.pi * min(1, t * 1.1)) - droop * length * t * t))
        w = width * (math.sin(math.pi * (0.08 + 0.92 * t)) ** 0.7) * (1 - 0.35 * t)
        if n == 12 and k in (5, 8, 10):
            w *= .52
        verts += [c - side * w + Vector((0, 0, fold * w)), c, c + side * w + Vector((0, 0, fold * w))]
        col = mix(lo, hi, t * 0.9)
        cols += [mix(col, hi, 0.35), mix(col, lo, 0.5), mix(col, hi, 0.35)]
    for k in range(n):
        a = k * 3
        faces += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    B.add(verts, faces, cols)


def stones(B, c, size, seed, col=STONE, moss=0.0, n=1):
    rnd = random.Random(seed)
    for _ in range(n):
        o = Vector(c) + Vector((rnd.uniform(-1, 1) * size[0] * 0.3, rnd.uniform(-1, 1) * size[1] * 0.3, 0)) if n > 1 else Vector(c)
        top = o.z + size[2]

        def colf(p, _i, top=top):
            g = rnd.uniform(-0.05, 0.05)
            base = tuple(x + g for x in mix(STONE_D if col == STONE else mix(col, (0, 0, 0), 0.3), col, smooth(p.z, o.z, top)))
            return mix(base, MOSS, moss * smooth(p.z, top - size[2] * 0.45, top - size[2] * 0.1))
        B.add(*blob(o + Vector((0, 0, size[2] * 0.45)), size, rnd.randint(0, 9999), 0.2, 12, 8, flat_bottom=o.z), colf)


# ───────────────────────── scenery ─────────────────────────

def shrine():
    """Paired sandstone towers, with the banners facing the approaching player."""
    B = Build()
    rng = random.Random(125)
    for side in (-1, 1):
        x = side * 6.15
        for i in range(8):
            stone = mix(hexc(0x938071), hexc(0xf6d9a8), rng.uniform(.32, .86))
            B.add(*box((x, 0, .43 + i * .9), (2.35, 2.3, .9), .19, 12, 6), stone)
        for z, w, h in ((.31, 2.76, .6), (1.1, 2.6, .23), (5.92, 2.55, .25),
                        (6.32, 2.86, .48), (7.26, 2.65, .35), (7.68, 2, .55), (8.12, 1.35, .38)):
            B.add(*box((x, 0, z), (w, w, h), .2, 12, 6), hexc(0xeacba2))
        # Gold-edged, swallowtail pennant, with a raised five-pointed star.
        for w, y, bottom, col in ((.79, -1.23, 1.88, GOLD), (.715, -1.26, 2.04, hexc(0xe01223))):
            for d in (-1, 1):
                B.add([(x, y, 5.5), (x + d*w, y, 5.5), (x + d*w, y, bottom),
                       (x, y, bottom + .48)], [(0, 1, 2, 3)], col)
        B.add(*tube([(x-1, -1.35, 5.5), (x+1, -1.35, 5.5)], [.085, .085], 10), GOLD_D)
        star = []
        for i in range(10):
            a = math.pi / 2 + i * math.pi / 5
            r = .67 if i % 2 == 0 else .31
            star.append((x + math.cos(a)*r, -1.31, 3.92 + math.sin(a)*r))
        for i in range(10):
            B.add([(x, -1.52, 3.92), star[i], star[(i+1)%10]], [(0, 1, 2)], GOLD if i%2 else hexc(0xffec74))
        for j in range(5):
            vine = [(x + side * (.78 + .1*j + .12*math.sin(k)), -1.47, 7.5 - k*.34) for k in range(5+j)]
            B.add(*tube(vine, [.04]*len(vine), 5), LEAF_D)
            for k, point in enumerate(vine):
                leaf(B, point, ((-1)**k, -.5, .1), .4, .15, n=3)
    return B


def garden():
    """Low continuous foliage just behind the kerbs."""
    B = Build()
    rng = random.Random(14)
    for j in range(7):
        x, y = rng.uniform(-.4, .45), j - 3
        B.add(*blob((x, y, .16), (.87, .85, .53), j, .22, 8, 5), mix(LEAF_D, LEAF, rng.random()))
        for k in range(6):
            a = TAU * k / 6
            leaf(B, (x,y,.25), (math.cos(a),math.sin(a),1), rng.uniform(.73,1.35), .23, .26, .23, n=4)
        if j%2:
            for k in range(5):
                B.add(*ellipsoid((x + rng.uniform(-.45,.45), y + rng.uniform(-.45,.45), rng.uniform(.63,.92)),
                                 (.14,.14,.15), 6, 4), hexc(0xff4172) if j==1 else GOLD)
    return B


def palm():
    B = Build(); rnd = random.Random(3)
    path, rad = [], []
    for k in range(15):
        t = k / 14
        path.append((0.9 * t * t, 0.25 * t, 6.2 * t)); rad.append(0.3 - 0.15 * t + (0.05 if k % 2 else 0))
    B.add(*tube(path, rad, 9), lambda p, i: mix(BARK_D, BARK, 0.3 + 0.7 * ((i // 9) % 2)) if i < 135 else BARK)
    top = Vector(path[-1])
    for k in range(11):
        a = TAU * k / 11 + rnd.uniform(-0.2, 0.2)
        leaf(B, top, (math.cos(a), math.sin(a), 0.45 + rnd.uniform(-0.1, 0.25)), 3.1 + rnd.uniform(-0.4, 0.5), 0.78, 0.31, 0.58, LEAF, hexc(0xc4fa39), n=12)
    for k in range(5):
        a = TAU * k / 5
        leaf(B, top, (math.cos(a), math.sin(a), 1.6), 2.25, 0.49, 0.18, 0.25, LEAF, LEAF_L)
    for k in range(3):
        a = TAU * k / 3
        B.add(*ellipsoid(top + Vector((math.cos(a) * 0.24, math.sin(a) * 0.24, -0.22)), (0.19, 0.19, 0.21), 8, 6), hexc(0x6b4a1e))
    return B


def tree():
    B = Build(); rnd = random.Random(11)
    B.add(*tube([(0, 0, -0.2), (0, 0, 0.25), (0.05, 0, 1.2), (0.12, 0.05, 2.6), (0.05, 0, 4.0)], [1.0, 0.62, 0.48, 0.4, 0.3], 10), by_height(BARK_D, BARK, 0, 3.5, 1))
    for k in range(5):                       # buttress roots
        a = TAU * k / 5 + 0.3
        B.add(*tube([(math.cos(a) * 0.35, math.sin(a) * 0.35, 0.9), (math.cos(a) * 0.9, math.sin(a) * 0.9, 0.2), (math.cos(a) * 1.5, math.sin(a) * 1.5, -0.15)], [0.2, 0.17, 0.08], 6), BARK_D)
    for k, (x, y, z, r) in enumerate([(0, 0, 5.6, 2.3), (1.7, 0.4, 4.9, 1.7), (-1.6, -0.6, 4.8, 1.8), (0.3, 1.6, 4.7, 1.6), (-0.4, -1.7, 4.9, 1.6), (0.9, -0.9, 6.5, 1.4), (-0.9, 0.8, 6.4, 1.5)]):
        B.add(*blob((x, y, z), (r, r, r * 0.72), 40 + k, 0.16, 12, 8), by_height(LEAF_D, LEAF_L, z - r * 0.6, z + r * 0.65, k, 0.05))
        B.add(*tube([(x * 0.3, y * 0.3, 3.6), (x * 0.8, y * 0.8, z - r * 0.3)], [0.16, 0.08], 5), BARK)
    for k in range(7):                       # hanging vines
        a = rnd.uniform(0, TAU); r = rnd.uniform(1.2, 2.6); h = rnd.uniform(1.4, 2.8)
        B.add(*tube([(math.cos(a) * r, math.sin(a) * r, 4.6), (math.cos(a) * r * 1.02, math.sin(a) * r * 1.02, 4.6 - h)], [0.035, 0.02], 4), LEAF_D)
        leaf(B, (math.cos(a) * r, math.sin(a) * r, 4.6 - h), (math.cos(a), math.sin(a), -1), 0.5, 0.14, 0, 0.2)
    return B


def fern():
    B = Build(); rnd = random.Random(5)
    for k in range(10):
        a = TAU * k / 10 + rnd.uniform(-0.2, 0.2)
        leaf(B, (0, 0, 0.05), (math.cos(a), math.sin(a), 0.9 + rnd.uniform(-0.2, 0.4)), 1.1 + rnd.uniform(0, 0.5), 0.2, 0.25, 0.8, LEAF_D, LEAF_L, 6)
    return B


def bush():
    B = Build(); rnd = random.Random(8)
    for k, (x, y, r) in enumerate([(0, 0, 0.75), (0.6, 0.2, 0.55), (-0.55, -0.15, 0.6), (0.1, -0.5, 0.5)]):
        B.add(*blob((x, y, r * 0.7), (r, r, r * 0.8), 70 + k, 0.18, 10, 7, flat_bottom=0), by_height(LEAF_D, LEAF_L, 0, r * 1.5, k))
    for k in range(9):
        a = rnd.uniform(0, TAU); r = rnd.uniform(0.2, 0.8); z = rnd.uniform(0.55, 1.05)
        c = Vector((math.cos(a) * r, math.sin(a) * r, z))
        col = [hexc(0xff5fa2), hexc(0xffd23f), hexc(0xff8a3d), hexc(0xffffff)][k % 4]
        for j in range(5):
            b = TAU * j / 5
            B.add(*ellipsoid(c + Vector((math.cos(b) * 0.07, math.sin(b) * 0.07, 0)), (0.06, 0.06, 0.03), 5, 3), col)
        B.add(*ellipsoid(c + Vector((0, 0, 0.02)), (0.04, 0.04, 0.035), 6, 4), hexc(0xffe066))
    return B


def rock():
    B = Build()
    stones(B, (0, 0, 0), (1.1, 0.9, 0.8), 21, moss=0.85)
    stones(B, (0.8, 0.4, 0), (0.6, 0.55, 0.45), 22, moss=0.6)
    stones(B, (-0.7, -0.5, 0), (0.5, 0.45, 0.35), 23, moss=0.3)
    return B


def cliff():
    """A wall of rock, about 18 m wide and 13 m tall, grass on top, with a ledge the waterfall pours from."""
    B = Build(); rnd = random.Random(31)
    for k, (x, y, z, sx, sy, sz) in enumerate([(-5.5, 0, 0, 4.6, 3.2, 10.5), (0, 0.6, 0, 5.2, 3.4, 12.5), (5.5, 0.2, 0, 4.4, 3.0, 9.5), (-2.6, -1.4, 0, 3.0, 2.2, 5.5),
                                               (3.2, -1.6, 0, 3.2, 2.4, 4.2), (-7.6, -0.8, 0, 2.6, 2.2, 5.0), (8, -0.5, 0, 2.4, 2.0, 4.0)]):
        top = sz * 1.45

        def colf(p, _i, top=top, k=k):
            g = rnd.uniform(-0.04, 0.04)
            strata = 0.06 * math.sin(p.z * 2.3 + k)
            c = tuple(v + g + strata for v in mix(hexc(0x6d5a4b), hexc(0xb59b7d), smooth(p.z, 0, top)))
            return mix(c, MOSS, smooth(p.z, top - 1.6, top - 0.5))
        B.add(*blob((x, y, sz * 0.45), (sx, sy, sz), 300 + k, 0.13, 14, 10, flat_bottom=0), colf)
    for k in range(16):                      # plants along the top and on the ledges
        x = rnd.uniform(-8, 8); z = 13.5 if abs(x) < 3 else (11.5 if x < 0 else 10.5)
        a = rnd.uniform(0, TAU)
        leaf(B, (x, rnd.uniform(-1, 1), z + rnd.uniform(0, 0.8)), (math.cos(a), math.sin(a) - 0.6, 0.7), 1.8, 0.3, 0.3, 0.9)
    for k in range(5):
        x = rnd.uniform(-8, 8)
        B.add(*tube([(x, -2.6, rnd.uniform(6, 9)), (x + 0.2, -2.9, rnd.uniform(2, 4))], [0.05, 0.03], 4), LEAF_D)
    return B


def waterfall():
    """The falling water for the cliff: a curved sheet with UVs (the game scrolls a streak texture down it), and
    foam at the foot."""
    B = Build()
    n, m = 12, 6
    verts, faces, cols, uvs = [], [], [], []
    for j in range(n + 1):
        t = j / n
        z = 13.2 - 13.2 * t; y = -3.3 - 1.6 * math.sin(t * math.pi / 2) ** 0.6 - 0.3 * t
        for i in range(m + 1):
            u = i / m
            x = (u - 0.5) * (2.6 + 1.2 * t)
            verts.append((x, y - 0.25 * math.sin(u * math.pi), z))
            edge = abs(u - 0.5) * 2
            cols.append(mix(mix(WATER, FOAM, 0.35 + 0.4 * edge), FOAM, t ** 3))
            uvs.append((u, 1 - t))
    for j in range(n):
        for i in range(m):
            a = j * (m + 1) + i
            faces.append((a, a + 1, a + m + 2, a + m + 1))
    B.add(verts, faces, cols, uv=uvs)
    return B


def foam():
    B = Build(); rnd = random.Random(2)
    for k in range(9):
        a = TAU * k / 9
        B.add(*blob((math.cos(a) * 1.7, -5.2 + math.sin(a) * 0.8, 0.25), (0.9, 0.7, 0.55), 500 + k, 0.2, 8, 6, flat_bottom=0), FOAM)
    B.add(*blob((0, -5.2, 0.3), (1.8, 1.0, 0.7), 520, 0.2, 10, 6, flat_bottom=0), mix(FOAM, WATER, 0.15))
    return B


def pillar():
    B = Build(); rnd = random.Random(41)
    B.add(*box((0, 0, 0.25), (1.7, 1.7, 0.5), 0.35), STONE_D)
    z = 0.5
    for k in range(6):
        h = rnd.uniform(0.7, 0.95); r = 0.55 - 0.02 * k
        off = (rnd.uniform(-0.04, 0.04), rnd.uniform(-0.04, 0.04))
        col = mix(STONE, STONE_L, rnd.uniform(0, 0.6))
        B.add(*tube([(off[0], off[1], z), (off[0], off[1], z + 0.06), (off[0], off[1], z + h - 0.06), (off[0], off[1], z + h)], [r * 0.9, r, r, r * 0.9], 12),
              lambda p, _i, col=col: mix(col, STONE_D, 0.5 * (0.5 + 0.5 * math.sin(math.atan2(p.y, p.x) * 12))))
        z += h
    B.add(*box((0.05, 0, z + 0.2), (1.5, 1.5, 0.4), 0.35), STONE_L)
    B.add(*blob((-0.2, 0.2, z + 0.5), (0.5, 0.45, 0.25), 44, 0.25, 8, 6), MOSS)
    for k in range(4):                       # ivy winding up
        a0 = rnd.uniform(0, TAU)
        pts = [(math.cos(a0 + t * 2.5) * 0.6, math.sin(a0 + t * 2.5) * 0.6, 0.4 + t * 4.2) for t in [i / 8 for i in range(9)]]
        B.add(*tube(pts, [0.045] * 9, 4), LEAF_D)
        for p in pts[1::2]:
            leaf(B, p, (p[0], p[1], 0.3), 0.45, 0.14, 0.1, 0.4, LEAF, LEAF_L, 4)
    return B


def arch():
    """A ruined stone gateway, big enough to stand over the path as a landmark."""
    B = Build(); rnd = random.Random(51)
    for s in (-1, 1):
        z = 0
        for k in range(7):
            h = 1.15; w = 2.3 - 0.05 * k
            B.add(*box((s * 5.6 + rnd.uniform(-0.06, 0.06), rnd.uniform(-0.06, 0.06), z + h / 2), (w, 2.2, h * 1.04), 0.3),
                  mix(STONE, STONE_L, rnd.uniform(0, 0.7)))
            z += h
        B.add(*blob((s * 5.6, 0, z + 0.2), (1.3, 1.2, 0.4), 60 + s, 0.25, 8, 6), MOSS)
    # Close the span with a carved lintel and two stepped finials.
    for k in range(-3, 4):
        B.add(*box((k*1.8, 0, 8.32), (1.84, 2.3, 1.36), .18, 12, 6),
              mix(STONE, STONE_L, rnd.uniform(.25,.9)))
    B.add(*box((0, 0, 9.04), (13.4, 2.64, .42), .15, 12, 6), STONE_L)
    for side in (-1, 1):
        for k in range(4):
            w = 2.9 - k*.53
            B.add(*box((side*5.6, 0, 9.28+k*.47), (w,w,.58), .24, 12, 6), STONE_L if k%2 else STONE)
        B.add(*ellipsoid((side*5.6,0,11.28),(.35,.35,.65),10,6), GOLD_D)
    B.add(*box((0,-1.32,8.55),(2.05,.52,2.7),.22,12,6), STONE_D)
    B.add(*ellipsoid((0,-1.7,8.55),(.64,.24,.88),10,6), GOLD)
    for k in range(12):
        x = rnd.choice((-1,1))*rnd.uniform(1.4,6.3)
        length = rnd.uniform(1.1,3.2)
        B.add(*tube([(x,-1.36,9.2),(x+.1,-1.36,9.2-length)], [.07,.035], 5), LEAF_D)
        for n in range(5):
            leaf(B, (x,-1.37,9.2-length*n/5), ((-1)**n,-.3,0), .49,.2,n=3)
    return B


def sun_gate():
    """Paired lapis columns and a winged sun above the running lanes."""
    B = Build()
    blue, jade, ochre = hexc(0x12558a), hexc(0x13c7c2), hexc(0xdf7939)
    for side in (-1, 1):
        x = 5.9 * side
        for k in range(5):
            B.add(*box((x, 0, k * 1.35 + .64), (2.48 - .1*k, 2.2, 1.36), .18, 12, 6),
                  by_height(ochre, SAND, k*1.35, (k+1)*1.35, k))
        for z, w, h, col in ((.32, 2.85, .65, ochre), (.8, 2.6, .3, GOLD), (1.14, 2.57, .34, blue),
                              (6, 2.44, .45, jade), (6.4, 2.74, .4, blue), (6.72, 2.96, .32, GOLD)):
            B.add(*box((x, 0, z), (w, w, h), .19, 12, 6), col)
        B.add(*box((x, -1.13, 3.56), (1.17, .16, 4.24), .2, 12, 6), GOLD)
        B.add(*box((x, -1.23, 3.56), (.94, .12, 4), .2, 12, 6), blue)
        for i in range(4):
            z = 2.25 + .87*i
            B.add([(x, -1.34, z+.38), (x+.36, -1.34, z), (x, -1.34, z-.38), (x-.36, -1.34, z)],
                  [(0, 1, 2, 3)], jade if i%2 else GOLD)
        for i in range(10):
            d = 1.15 + i*.47
            z = 7.65 + i*.065
            B.add(*box((side*d, -1.12, z), (.46, .38, 1.43-i*.076), .24, 8, 4), jade if i%2 else GOLD)
    for z, w, h, col in ((7.5, 14.1, 1.4, blue), (8.36, 14.7, .38, GOLD), (8.74, 15, .45, ochre)):
        B.add(*box((0, 0, z), (w, 2.1, h), .15, 12, 6), col)
    for y, r, col in ((-1.25, 1.48, GOLD), (-1.42, 1.24, blue), (-1.59, 1, hexc(0xff8432))):
        B.add(*ellipsoid((0, y, 7.95), (r, .29, r), 20, 10), col)
    return B


def dunes():
    B = Build()
    for i, (x,y,z) in enumerate(((0,0,4), (5,5,7), (-3,8,3))):
        B.add(*blob((x,y,-1), (9,13,z), i+3, .09, 14, 8),
              by_height(hexc(0xce572b), hexc(0xffdc7b), -1, z-1, i, .02))
    return B


def ice_spire(B, x, y, z, r, height, lean=0):
    """Facets catch alternating bands of turquoise and periwinkle."""
    for i in range(6):
        a, b = TAU*i/6, TAU*(i+1)/6
        def point(angle, t):
            return (x + r*math.cos(angle) + lean*t, y + r*math.sin(angle), z + height*t)
        v = [point(a,0), point(b,0), point(b,.74), point(a,.74), (x+lean,y,z+height)]
        ice = hexc((0x50cfff, 0x6589ed, 0x8384ed, 0x90f9ff, 0x478fff, 0x85eaff)[i])
        B.add(v, [(0,1,2,3),(3,2,4)], [hexc(0x4844af), hexc(0x5068bb), ice, ice, FOAM])


def crystal_bank():
    B = Build()
    for k in range(3):
        B.add(*blob((0,k*2-2,.1), (1.45,1.8,.62), k, .11, 10, 6), by_height(hexc(0x8597ec), FOAM, 0, .55))
    for i in range(5):
        ice_spire(B, 0, (i-2)*.5, .34, .32, (1.1,1.7,2.7,1.9,1.25)[i], (i-2)*.39)
    return B


def frost_gate():
    B = Build()
    for side in (-1,1):
        x = side*6.2
        for i in range(6):
            B.add(*box((x,0,.59+i*1.18), (2.55,2.4,1.2), .26, 12, 6),
                  by_height(hexc(0x565bb1), hexc(0x96e8ff), i*1.18, (i+1)*1.18, i))
        for z in (1.1,5.9,7.1):
            B.add(*box((x,0,z), (2.98,2.76,.38), .28, 12, 6), FOAM)
        for i in range(-1,2):
            ice_spire(B, x+i*.68, 0, 7.2, .59, 4.2-abs(i)*1.6, i*.25)
    B.add(*box((0,0,7.62), (14.8,2.44,1.24), .18, 12, 6), hexc(0x688ee4))
    B.add(*box((0,0,8.31), (15.1,2.67,.54), .28, 12, 6), FOAM)
    for i in range(-8,9):
        x = i*.55
        B.add(*tube([(x,-.93,7.1),(x,-.93,6.5-.28*math.sin(i*5))], [.24,.018], 6), hexc(0x9cefff))
    B.add(*ellipsoid((0,-1.26,7.7), (1.42,.25,1.42), 18, 10), hexc(0x34348d))
    for i in range(6):
        a = TAU*i/6
        def spoke(r, offset=0):
            return (r*math.sin(a+offset),-1.56,7.7+r*math.cos(a+offset))
        B.add(*tube([spoke(0),spoke(1.18)], [.1,.08], 6), FOAM)
        for s in (-1,1):
            B.add(*tube([spoke(.57),spoke(.94,s*.37)], [.07,.06], 6), FOAM)
    return B


def pyramid():
    B = Build()
    for k in range(7):
        s = 40 - k * 5.2; h = 3.4
        B.add(*box((0, 0, k * h + h / 2), (s, s, h), 0), lambda p, _i, k=k: mix(SAND_D, SAND, smooth(p.z, k * 3.4, k * 3.4 + 3.4)))
    B.add(*box((0, 0, 7 * 3.4 + 1.6), (5, 5, 3.2), 0), SAND)
    B.add(*box((0, 0, 7 * 3.4 + 3.6), (6.4, 6.4, 0.8), 0), GOLD_D)
    # the stairway up the front face
    B.add([(-2.5, -20.4, 0), (2.5, -20.4, 0), (2.5, -3.2, 24.2), (-2.5, -3.2, 24.2)], [(0, 1, 2, 3)], hexc(0xf2dca0))
    return B


def mountain():
    """Unit size: about 1 wide and 1 tall, scaled up in the game. Snow on the peak."""
    B = Build()
    v, f = blob((0, 0, 0), (0.62, 0.62, 1.0), 81, 0.2, 14, 10, flat_bottom=0)
    v = [Vector((p.x * (1 - 0.72 * p.z), p.y * (1 - 0.72 * p.z), p.z)) for p in v]
    rnd = random.Random(4)

    def colf(p, _i):
        g = rnd.uniform(-0.03, 0.03)
        base = tuple(x + g for x in mix(hexc(0x5b7f6a), hexc(0x8d8fa6), smooth(p.z, 0.05, 0.6)))
        return mix(base, (1, 1, 1), smooth(p.z, 0.62, 0.78))
    B.add(v, f, colf)
    return B


def cactus():
    B = Build()
    g, gl = hexc(0x2f8f4e), hexc(0x77c86a)
    rib = lambda p, _i: mix(g, gl, 0.5 + 0.5 * math.sin(math.atan2(p.y, p.x) * 8))  # noqa: E731
    B.add(*limb([(0, 0, -0.1), (0, 0, 3.4)], [0.42, 0.36], 12, round0=False), rib)
    B.add(*limb([(0, 0, 1.4), (0.9, 0, 1.5), (1.0, 0, 2.6)], [0.25, 0.25, 0.22], 10), rib)
    B.add(*limb([(0, 0, 1.9), (-0.8, 0, 2.0), (-0.9, 0, 2.9)], [0.22, 0.22, 0.2], 10), rib)
    for c in ((0, 0, 3.75), (1.0, 0, 2.9), (-0.9, 0, 3.17)):
        B.add(*ellipsoid(c, (0.14, 0.14, 0.1), 8, 5), hexc(0xff5fa2))
    return B


def pine():
    B = Build()
    B.add(*tube([(0, 0, -0.1), (0, 0, 1.6)], [0.32, 0.22], 8), BARK_D)
    z = 1.0
    for k in range(5):
        r = 2.3 - k * 0.42; h = 1.9 - k * 0.12
        verts, faces = [], []
        n = 12
        for i in range(n):
            a = TAU * i / n
            rr = r * (1 + 0.12 * math.sin(i * 2.4 + k))
            verts.append((math.cos(a) * rr, math.sin(a) * rr, z + (0.18 if i % 2 else 0)))
        verts.append((0, 0, z + h)); verts.append((0, 0, z + 0.3))
        for i in range(n):
            faces += [(i, (i + 1) % n, n), ((i + 1) % n, i, n + 1)]
        B.add(verts, faces, lambda p, _i, z=z, h=h: mix(mix(hexc(0x1e6b4a), hexc(0x3d9a63), smooth(p.z, z, z + h)), (1, 1, 1), 0.85 * smooth(p.z, z + h * 0.45, z + h * 0.8)))
        z += h * 0.62
    return B


def torch():
    B = Build()
    B.add(*box((0, 0, 0.2), (0.6, 0.6, 0.4), 0.4), STONE_D)
    B.add(*tube([(0, 0, 0.4), (0, 0, 1.9)], [0.31, 0.22], 8), STONE)
    B.add(*tube([(0, 0, 1.9), (0, 0, 2.15)], [0.36, 0.49], 10, caps=True), STONE_L)
    B.add(*limb([(0, 0, 2.2), (0.03, 0, 2.5), (-0.02, 0, 2.85)], [0.28, 0.23, 0.03], 10), lambda p, _i: mix(hexc(0xff7a18), hexc(0xfff3a0), smooth(p.z, 2.2, 2.8)))
    return B


def wall():
    """A 4 m run of low stone kerb for the edge of the path."""
    B = Build(); rnd = random.Random(61)
    y = -2.0
    while y < 1.9:
        ln = rnd.uniform(0.7, 1.1)
        col = mix(STONE, STONE_L, rnd.uniform(0, 0.8))
        B.add(*box((rnd.uniform(-0.03, 0.03), y + ln / 2, 0.19 + rnd.uniform(-0.02, 0.04)), (0.55, ln * 0.96, 0.46), 0.35, 8, 4), col)
        y += ln
    B.add(*blob((0.05, -0.6, 0.42), (0.26, 0.4, 0.1), 62, 0.3, 8, 5), MOSS)
    leaf(B, (0.25, 0.9, 0.1), (1, 0.2, 1.2), 0.7, 0.14, 0.2, 0.7)
    leaf(B, (0.25, 1.0, 0.1), (0.8, -0.5, 1.0), 0.6, 0.12, 0.2, 0.7)
    return B


# ───────────────────────── obstacles (sizes match ./sim.js KINDS) ─────────────────────────

def ob_log():
    """Jump: a fallen log across the lane, propped on two stones. Top about 1 m."""
    B = Build(); rnd = random.Random(71)
    stones(B, (-0.75, 0, 0), (0.36, 0.34, 0.34), 72)
    stones(B, (0.75, 0, 0), (0.36, 0.34, 0.34), 73)
    v, f = tube([(-1.05, 0, 0.62), (-0.5, 0, 0.64), (0.5, 0, 0.63), (1.05, 0, 0.62)], [0.33, 0.34, 0.33, 0.32], 12)
    B.add(v, f, lambda p, _i: mix(WOOD_L, hexc(0xe8c28a), 0.5) if abs(p.x) > 1.049 and (p - Vector((p.x, 0, 0.62))).length < 0.28 else mix(BARK_D, BARK, 0.5 + 0.5 * math.sin(math.atan2(p.z - 0.62, p.y) * 7 + p.x * 3)))
    for s in (-1, 1):
        for r in (0.22, 0.12):
            B.add(*tube([(s * 1.055, 0, 0.62), (s * 1.06, 0, 0.62)], [r, r], 12), WOOD_D if r > 0.2 else WOOD_L)
    B.add(*limb([(0.3, 0.1, 0.9), (0.45, 0.25, 1.15)], [0.07, 0.04], 6), BARK)
    leaf(B, (0.45, 0.25, 1.15), (0.6, 0.5, 0.6), 0.4, 0.13, 0.1, 0.3)
    B.add(*blob((-0.35, 0, 0.93), (0.4, 0.26, 0.09), 74, 0.3, 8, 5), MOSS)
    for k in range(3):
        B.add(*ellipsoid((-0.2 + k * 0.3, -0.33, 0.55 + 0.05 * k), (0.1, 0.05, 0.03), 8, 4), hexc(0xff7043))
    return B


def ob_spikes():
    """Jump: a bed of sharpened stakes, low and long (2.6 m along the track)."""
    B = Build(); rnd = random.Random(75)
    B.add(*box((0, 0, 0.04), (2.0, 2.6, 0.1), 0.3), hexc(0x5a4632))
    for iy in range(5):
        for ix in range(4):
            x = -0.72 + ix * 0.48 + rnd.uniform(-0.06, 0.06); y = -1.05 + iy * 0.52 + rnd.uniform(-0.06, 0.06)
            h = 0.36 + rnd.uniform(0, 0.12)
            B.add(*tube([(x, y, 0.05), (x + rnd.uniform(-0.03, 0.03), y, h * 0.6), (x, y - 0.02, h)], [0.075, 0.06, 0.006], 6),
                  lambda p, _i, h=h: mix(WOOD_D, hexc(0xf3dfb5), smooth(p.z, h * 0.45, h)))
    return B


def ob_gate():
    """Slide: a low wooden beam on two carved posts, lanterns and vines hanging. Clear below 1.3 m."""
    B = Build(); rnd = random.Random(77)
    for s in (-1, 1):
        B.add(*box((s * 1.08, 0, 0.16), (0.42, 0.5, 0.32), 0.4), STONE_D)
        B.add(*tube([(s * 1.08, 0, 0.3), (s * 1.08, 0, 2.5)], [0.13, 0.11], 8), by_height(WOOD_D, WOOD, 0.3, 2.5, 3))
        B.add(*ellipsoid((s * 1.08, 0, 2.58), (0.17, 0.17, 0.14), 8, 6), GOLD_D)
    B.add(*box((0, 0, 1.62), (2.5, 0.3, 0.42), 0.4), lambda p, _i: mix(WOOD, WOOD_L, 0.5 + 0.5 * math.sin(p.x * 9)))
    B.add(*box((0, 0, 1.88), (2.7, 0.42, 0.12), 0.4), hexc(0xc0392b))
    for x in (-0.6, 0, 0.6):                 # paper lanterns hanging to 1.32 m
        B.add(*tube([(x, 0, 1.42), (x, 0, 1.36)], [0.012, 0.012], 4), WOOD_D)
        B.add(*ellipsoid((x, 0, 1.38 + 0.03), (0.1, 0.1, 0.07), 8, 6), hexc(0xffb020))
    for k in range(6):
        x = rnd.uniform(-1.0, 1.0)
        B.add(*tube([(x, 0.16, 1.9), (x, 0.18, 1.9 - rnd.uniform(0.3, 0.52))], [0.025, 0.015], 4), LEAF_D)
    return B


def ob_cart():
    """Change lane: a market cart piled with fruit, 3.3 m long, with a striped awning (2.2 m)."""
    B = Build(); rnd = random.Random(79)
    B.add(*box((0, 0, 0.72), (1.6, 2.9, 0.5), 0.3), lambda p, _i: mix(WOOD_D, WOOD, 0.5 + 0.5 * math.sin(p.y * 12)))
    B.add(*box((0, 0, 0.98), (1.72, 3.0, 0.1), 0.4), WOOD_L)
    for y in (-0.95, 0.95):
        for s in (-1, 1):
            B.add(*tube([(s * 0.86, y, 0.46), (s * 0.94, y, 0.46)], [0.46, 0.46], 14), WOOD_D)
            B.add(*tube([(s * 0.945, y, 0.46), (s * 0.95, y, 0.46)], [0.36, 0.36], 14), WOOD_L)
            B.add(*ellipsoid((s * 0.96, y, 0.46), (0.05, 0.1, 0.1), 8, 6), GOLD_D)
    fruit = [hexc(0xff9f1c), hexc(0xe63946), hexc(0x8ac926), hexc(0xffd23f), hexc(0x9b5de5)]
    for k in range(34):
        x = rnd.uniform(-0.6, 0.6); y = rnd.uniform(-1.2, 1.2)
        z = 1.08 + 0.3 * (1 - (x / 0.75) ** 2) * (1 - (y / 1.5) ** 2) + rnd.uniform(0, 0.05)
        B.add(*ellipsoid((x, y, z), (0.15, 0.15, 0.14), 7, 5), fruit[k % 5])
    for s in (-1, 1):
        for y in (-1.38, 1.38):
            B.add(*tube([(s * 0.78, y, 1.0), (s * 0.78, y, 2.05)], [0.045, 0.045], 6), WOOD_D)
    n = 16
    verts, faces, cols = [], [], []
    for i in range(n + 1):
        x = -0.95 + 1.9 * i / n
        z = 2.2 - 0.22 * (x / 0.95) ** 2
        verts += [(x, -1.6, z - 0.06), (x, 1.6, z - 0.06)]
        c = hexc(0xe63946) if (i // 2) % 2 else (1, 1, 1)
        cols += [c, c]
    for i in range(n):
        faces.append((i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1))
    B.add(verts, faces, cols)
    return B


def ob_idol():
    """Change lane: a tall stone idol with a carved face, 2.4 m."""
    B = Build()
    B.add(*box((0, 0, 0.22), (1.7, 0.9, 0.44), 0.35), STONE_D)
    B.add(*box((0, 0, 1.25), (1.45, 0.8, 1.7), 0.3), lambda p, _i: mix(STONE_D, STONE_L, smooth(p.z, 0.4, 2.1)))
    B.add(*box((0, 0, 2.22), (1.7, 0.95, 0.4), 0.35), STONE)
    B.add(*blob((0.3, 0, 2.43), (0.5, 0.4, 0.12), 91, 0.3, 8, 5), MOSS)
    for side in (-1, 1):                     # the same face front and back, so it reads from the runner's side
        y = side * 0.41
        for s in (-1, 1):
            B.add(*ellipsoid((s * 0.36, y, 1.6), (0.2, 0.05, 0.15), 10, 6), BLACK_)
            B.add(*ellipsoid((s * 0.36, y * 1.06, 1.6), (0.1, 0.04, 0.08), 8, 5), hexc(0x35e0c8))
            B.add(*box((s * 0.36, y, 1.86), (0.5, 0.1, 0.1), 0.4), STONE_D)
        B.add(*box((0, y, 1.3), (0.22, 0.14, 0.5), 0.4), STONE_L)
        B.add(*box((0, y, 0.86), (0.9, 0.08, 0.2), 0.4), BLACK_)
        for k in range(4):
            B.add(*box((-0.3 + k * 0.2, y * 1.05, 0.92), (0.14, 0.06, 0.12), 0.5), (0.95, 0.93, 0.85))
    return B


BLACK_ = hexc(0x25232a)


def ob_barrel():
    """Change lane: a barrel rolling down the track. Its origin is its centre, so the game can spin it."""
    B = Build()
    prof = [(-0.8, 0.5), (-0.74, 0.62), (-0.4, 0.74), (0, 0.78), (0.4, 0.74), (0.74, 0.62), (0.8, 0.5)]
    v, f = tube([(x, 0, 0) for x, _ in prof], [r for _, r in prof], 16)

    def colf(p, _i):
        if 0.3 < abs(p.x) < 0.42 or 0.66 < abs(p.x) < 0.76:
            return hexc(0x4b5563)
        return mix(WOOD_D, WOOD_L, 0.5 + 0.5 * math.sin(math.atan2(p.z, p.y) * 9))
    B.add(v, f, colf)
    return B


def coin():
    B = Build()
    v, f = tube([(0, -0.045, 0), (0, -0.05, 0), (0, 0.05, 0), (0, 0.045, 0)], [0.31, 0.34, 0.34, 0.31], 20)
    B.add(v, f, GOLD)
    for s in (-1, 1):
        B.add(*tube([(0, s * 0.05, 0), (0, s * 0.062, 0)], [0.25, 0.24], 20), GOLD_D)
        star = []
        for i in range(10):
            a = TAU * i / 10 + math.pi / 2
            r = 0.19 if i % 2 == 0 else 0.085
            star.append((math.cos(a) * r, s * 0.07, math.sin(a) * r))
        for i in range(10):
            B.add([(0, s * 0.075, 0), star[i], star[(i + 1) % 10]], [(0, 1, 2)], hexc(0xfff3b0))
    return B


# ───────────── readable obstacles (2026-12-19): one colour and one mark per action ─────────────
# yellow + up arrows = jump · blue + down arrows = slide · red + no-way sign = change lane
WHITE_ = (0.98, 0.98, 0.98)
JUMP_C = hexc(0xffc400); JUMP_D = hexc(0xd97a00)
SLIDE_C = hexc(0x1e9bff); SLIDE_D = hexc(0x0b56b0)
BLOCK_C = hexc(0xf03a35); BLOCK_D = hexc(0x9a1717)


def shade2(lo, hi, z0, z1):
    return lambda p, _i: mix(lo, hi, smooth(p.z, z0, z1))


def chevron(B, cx, cz, y, size, up=True, col=WHITE_):
    """A fat arrow-head on a face at depth y (drawn on the side the runner sees and the far side)."""
    for s in (-1, 1):
        v, f = box((0, 0, 0), (size, 0.1, size * 0.3), 0.5, 8, 4)
        ang = math.radians(40) * s * (1 if up else -1)
        m = Matrix.Translation((cx + s * size * 0.36, y, cz)) @ Matrix.Rotation(ang, 4, 'Y')
        B.add([m @ p for p in v], f, col)


def no_way(B, cz, y, r):
    """A white disc with a red bar: this lane is closed."""
    B.add(*ellipsoid((0, y, cz), (r, 0.06, r), 16, 8), WHITE_)
    B.add(*box((0, y * 1.04, cz), (r * 1.3, 0.1, r * 0.34), 0.5, 8, 4), BLOCK_D)


def ob_jump():
    """Jump: a fat yellow hurdle, top at 1 m."""
    B = Build()
    for s in (-1, 1):
        B.add(*box((s * 0.9, 0, 0.14), (0.34, 0.8, 0.28), 0.4), JUMP_D)
        B.add(*box((s * 0.9, 0, 0.4), (0.24, 0.3, 0.4), 0.4), JUMP_D)
    B.add(*box((0, 0, 0.66), (2.25, 0.44, 0.66), 0.35, 12, 8), shade2(JUMP_D, JUMP_C, 0.3, 0.62))
    for side in (-1, 1):
        for x in (-0.62, 0.62):
            chevron(B, x, 0.66, side * 0.2, 0.34, True)
    return B


def ob_jump_long():
    """Jump: a low bed of yellow rollers, 2.6 m along the track."""
    B = Build()
    B.add(*box((0, 0, 0.05), (2.1, 2.6, 0.1), 0.3), JUMP_D)
    for k in range(5):
        y = -1.04 + k * 0.52
        B.add(*tube([(-1.0, y, 0.16), (1.0, y, 0.16)], [0.17, 0.17], 10), JUMP_C if k % 2 == 0 else WHITE_)
    return B


def ob_slide():
    """Slide: a thick blue bar on two posts. Clear below 1.3 m."""
    B = Build()
    for s in (-1, 1):
        B.add(*box((s * 1.1, 0, 0.14), (0.44, 0.7, 0.28), 0.4), SLIDE_D)
        B.add(*tube([(s * 1.1, 0, 0.2), (s * 1.1, 0, 2.3)], [0.15, 0.13], 10), shade2(SLIDE_D, SLIDE_C, 0.2, 1.6))
    B.add(*box((0, 0, 1.82), (2.7, 0.52, 0.92), 0.35, 12, 8), shade2(SLIDE_D, SLIDE_C, 1.4, 1.8))
    for side in (-1, 1):
        for x in (-0.7, 0, 0.7):
            chevron(B, x, 1.82, side * 0.24, 0.34, False)
    return B


def ob_block():
    """Change lane: a solid red block, 3.3 m long and 2.2 m tall."""
    B = Build()
    B.add(*box((0, 0, 0.16), (1.7, 3.0, 0.32), 0.3), BLOCK_D)
    B.add(*box((0, 0, 1.2), (1.95, 3.25, 2.0), 0.24, 14, 10), shade2(BLOCK_D, BLOCK_C, 0.3, 1.2))
    B.add(*box((0, 0, 2.16), (1.8, 3.1, 0.14), 0.3), mix(BLOCK_C, WHITE_, 0.25))
    for side in (-1, 1):
        no_way(B, 1.2, side * 1.62, 0.6)
    return B


def ob_block_tall():
    """Change lane: a tall red slab, 2.4 m."""
    B = Build()
    B.add(*box((0, 0, 0.16), (2.1, 0.9, 0.32), 0.35), BLOCK_D)
    B.add(*box((0, 0, 1.3), (1.95, 0.5, 2.2), 0.24, 14, 10), shade2(BLOCK_D, BLOCK_C, 0.3, 1.3))
    for side in (-1, 1):
        no_way(B, 1.45, side * 0.25, 0.58)
    return B


def ob_roll():
    """Change lane: a red drum rolling down the track. Its origin is its centre, so the game can spin it."""
    B = Build()
    prof = [(-0.8, 0.55), (-0.76, 0.74), (0, 0.78), (0.76, 0.74), (0.8, 0.55)]
    v, f = tube([(x, 0, 0) for x, _ in prof], [r for _, r in prof], 18)
    B.add(v, f, lambda p, _i: WHITE_ if 0.34 < abs(p.x) < 0.52 else (BLOCK_D if abs(p.x) > 0.77 else BLOCK_C))
    return B


# ───────────── the corridor (2026-12-19): tall, chunky pieces close to the path, light so a world can tint them ─────────────
PALE = hexc(0xfbf7ee); PALE_D = hexc(0x8f8aa0); PALE_M = hexc(0xd9d3c8)


def c_wall():
    """An 8 m run of tall chunky blocks. Its inner face is at x = 0 and it stands away from the path (+x)."""
    B = Build(); rnd = random.Random(101)
    y = -4.0
    for k, (ln, h, d) in enumerate([(2.9, 8.5, 3.4), (2.4, 11.0, 3.8), (2.7, 7.2, 3.2)]):
        B.add(*box((d / 2 + rnd.uniform(0, 0.3), y + ln / 2, h / 2 - 0.6), (d, ln * 1.04, h + 1.2), 0.22, 12, 10), shade2(PALE_D, PALE, 0.5, h * 0.75))
        B.add(*box((d / 2 + 0.1, y + ln / 2, h + 0.1), (d * 1.08, ln * 1.08, 0.7), 0.4, 10, 6), PALE)
        y += ln
    for k in range(3):                       # ledges: a darker band low down, so the wall reads as built
        B.add(*box((0.15, -2.6 + k * 2.6, 1.3), (0.5, 2.3, 0.5), 0.4), PALE_M)
    return B


def c_tower():
    """A chunky tower, 4 m square and 10 m tall, with a wide cap and dark windows. Inner face at x = 0."""
    B = Build()
    B.add(*box((2.2, 0, 4.4), (4.0, 4.0, 10.0), 0.2, 12, 10), shade2(PALE_D, PALE, 0.5, 7.0))
    B.add(*box((2.2, 0, 9.6), (4.8, 4.8, 1.0), 0.35, 10, 6), PALE)
    B.add(*box((2.2, 0, 10.6), (3.0, 3.0, 1.4), 0.3, 10, 6), PALE_M)
    for z in (3.0, 6.2):
        for y in (-0.95, 0.95):
            B.add(*box((0.12, y, z), (0.3, 0.9, 1.5), 0.4), hexc(0x3b3550))
        for x in (1.25, 3.15):
            for sy in (-1, 1):
                B.add(*box((x, sy * 1.95, z), (0.9, 0.3, 1.5), 0.4), hexc(0x3b3550))
    return B


def c_tunnel():
    """A 6 m length of tunnel over the path: two thick walls and a roof, a pale rim at each mouth."""
    B = Build()
    dark = hexc(0xb4aec6)
    for s in (-1, 1):
        B.add(*box((s * 6.6, 0, 2.6), (2.6, 6.0, 6.6), 0.16, 12, 8), lambda p, _i: mix(dark, PALE, smooth(abs(p.x), 5.5, 6.6)))
    B.add(*box((0, 0, 6.5), (15.8, 6.0, 1.8), 0.18, 14, 8), lambda p, _i: mix(dark, PALE, smooth(p.z, 6.0, 7.0)))
    for y in (-2.85, 2.85):                  # the rim of each mouth
        for s in (-1, 1):
            B.add(*box((s * 5.55, y, 2.7), (0.7, 0.4, 5.6), 0.3), PALE)
        B.add(*box((0, y, 5.75), (11.8, 0.4, 0.7), 0.3), PALE)
    return B


MODELS = {
    'sun_gate': sun_gate, 'dunes': dunes, 'crystal_bank': crystal_bank, 'frost_gate': frost_gate,
    'shrine': shrine, 'garden': garden, 'palm': palm, 'tree': tree, 'fern': fern, 'bush': bush, 'rock': rock, 'cliff': cliff, 'waterfall': waterfall, 'foam': foam,
    'pillar': pillar, 'arch': arch, 'pyramid': pyramid, 'mountain': mountain, 'cactus': cactus, 'pine': pine, 'torch': torch, 'wall': wall,
    'ob_log': ob_log, 'ob_spikes': ob_spikes, 'ob_gate': ob_gate, 'ob_cart': ob_cart, 'ob_idol': ob_idol, 'ob_barrel': ob_barrel, 'coin': coin,
    'ob_jump': ob_jump, 'ob_jump_long': ob_jump_long, 'ob_slide': ob_slide, 'ob_block': ob_block, 'ob_block_tall': ob_block_tall, 'ob_roll': ob_roll,
    'c_wall': c_wall, 'c_tower': c_tower, 'c_tunnel': c_tunnel
}


def main():
    reset_scene()
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    objs, x = [], 0
    for name, fn in MODELS.items():
        ob = fn().to_object(name, shade=0.16, use_uv=name == 'waterfall', flat=name in ('pyramid', 'pine', 'mountain'))
        objs.append(ob)
        print('KIT', name, 'tris', sum(len(p.vertices) - 2 for p in ob.data.polygons))
    if argv:
        for group, dist, look in ((['palm', 'tree', 'pine', 'cactus', 'pillar', 'torch'], 30, (0, 0, 3.5)), (['fern', 'bush', 'rock', 'wall', 'coin', 'ob_barrel'], 12, (0, 0, 0.5)),
                                  (['ob_log', 'ob_spikes', 'ob_gate', 'ob_cart', 'ob_idol'], 15, (0, 0, 1.0)), (['cliff', 'waterfall', 'foam'], 34, (0, 0, 6)),
                                  (['arch'], 34, (0, 0, 5)), (['ob_jump', 'ob_jump_long', 'ob_slide', 'ob_block', 'ob_block_tall', 'ob_roll'], 17, (0, 0, 1.0)), (['c_wall', 'c_tower', 'c_tunnel'], 60, (0, 0, 5)), (['pyramid'], 90, (0, 0, 12)), (['mountain'], 3.4, (0, 0, 0.5))):
            for o in objs:
                o.hide_render = o.name not in group
            together = group[0] in ('cliff',)
            w = {'palm': 6, 'fern': 2.6, 'ob_log': 3.6, 'ob_jump': 3.4, 'c_wall': 18}.get(group[0], 0)
            for i, n in enumerate(group):
                bpy.data.objects[n].location.x = 0 if together or len(group) == 1 else (i - (len(group) - 1) / 2) * w
            render_preview(f'{argv[0]}-{group[0]}.png', look, dist, 28, 14, (1100, 700))
        for o in objs:
            o.hide_render = False; o.location.x = 0
    export_glb(os.path.abspath(OUT), objs)
    print('WROTE', os.path.getsize(OUT))


main()
