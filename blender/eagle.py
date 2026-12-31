"""The giant eagle of Green Isle, in five pieces that move. Where they join must match src/render/eagle.ts, and its back src/core/eagle.ts."""
import random
from kit import *
from parts import at, rot
from scenery import Bricks, emit
from wardrobe_shapes import sweep

BROWN = (0x5B3A21, 0x6A4527, 0x4D301B); TAN = (0x9B6C38, 0xAA7A42, 0x8A5E30); DARK = (0x3A2416, 0x432A19); WHITE = (0xF4F0E6, 0xE9E3D4, 0xFAF7EF); BEAK = 0xF5B21C; STRAP = 0xB5342A; BRASS = 0xE8B93C
BACK = 1.6

def feather(m, color, x, y, z, length, w, turn=0, tilt=0, roll=0, thick=.09, quill=True):
    """A long rounded plate from its root toward +z, turned outwards and tilted tail-up."""
    T = at(x, y, z) @ rot('Y', turn) @ rot('X', -tilt) @ rot('Z', roll); h = w / 2
    plan = [(0, -h * .7), (length * .3, -h), (length - w * .7, -h), (length - w * .25, -h * .66), (length, -h * .12), (length, h * .12), (length - w * .25, h * .66), (length - w * .7, h), (length * .3, h), (0, h * .7)]
    m.tint = srgb(color); m.prism(plan, -thick / 2, thick / 2, bevel=.022, seg=1, matrix=T @ rot('Z', 90))
    if quill: m.tint = tuple(c * .72 for c in srgb(color)); m.box(-.028, .028, thick / 2 - .01, thick / 2 + .022, .1, length * .86, bevel=.008, seg=1, matrix=T)
def shingles(m, profile, colors, rnd, z0, z1, rows, across, start=0, end=360, size=1.25, top=None):
    """Feathers laid like roof tiles around a body whose thickness is `profile(z)`, tails to the back."""
    for i in reversed(range(rows)):
        z = z0 + (z1 - z0) * i / rows; r = profile(z); slope = math.degrees(math.atan2(profile(z + .6) - r, .6))
        for k in range(across):
            a = start + (end - start) * (k + (i % 2) * .5) / across
            if top and abs((a + 180) % 360 - 180) < top: continue
            w = math.tau * r / across * (end - start) / 360 * 1.25
            T = rot('Z', a) @ at(0, r - .03, z) @ rot('X', -slope - 5); h = w / 2
            m.tint = srgb(rnd.choice(colors)); m.prism([(0, -h), (size * .62, -h), (size * .92, -h * .5), (size, 0), (size * .92, h * .5), (size * .62, h), (0, h)], 0, .075, bevel=.02, seg=1, matrix=T @ rot('Z', 90))

def curve(points):
    def f(z):
        if z <= points[0][0]: return points[0][1]
        for (a, p), (b, q) in zip(points, points[1:]):
            if z <= b: t = (z - a) / (b - a); t = t * t * (3 - 2 * t); return p + (q - p) * t
        return points[-1][1]
    return f
TRUNK = curve([(-4, .82), (-2.6, 1.2), (-.6, 1.55), (1.2, 1.56), (3.2, 1.15), (4.8, .62), (5.6, .3)])

def body(m, lod):
    rnd = random.Random(5); n = 40
    m.tint = srgb(BROWN[2]); m.lathe([(TRUNK(z) - .04, z) for z in [-4 + i * .4 for i in range(24)]] + [(0, 5.45)], n, matrix=rot('X', 90))
    shingles(m, TRUNK, BROWN, rnd, -2.9, 4.6, 11, 16, top=34)
    # A flat back of plates, with studs to stand on.
    S = STUD
    for i in range(9):
        w = (3, 4, 4, 4, 4, 4, 3, 3, 2)[i]; z = -2.45 + i * S * 2
        for x in range(-w, w, 2): m.tint = srgb(rnd.choice(BROWN[:2] + TAN[:1])); m.box(x * S + .004, (x + 2) * S - .004, BACK - .3, BACK, z + .004, z + S * 2 - .004, bevel=.014, seg=1)
        for x in range(-w, w):
            for k in range(2):
                cx, cz = (x + .5) * S, z + (k + .5) * S
                if abs(cx) < .62 and -2.35 < cz < -1: continue
                m.tint = srgb(BROWN[0]); m.stud(cx, BACK, cz, 10)
    # The saddle: a blanket, a seat, a brass bar to hold, and straps.
    m.tint = srgb(0x1F6F86); m.box(-1.02, 1.02, BACK, BACK + .06, -2.4, -.85, bevel=.02)
    m.tint = srgb(BRASS); [m.box(x0, x1, BACK + .02, BACK + .075, z0, z1, bevel=.01) for x0, x1, z0, z1 in ((-1.03, 1.03, -.95, -.86), (-1.03, 1.03, -2.41, -2.32), (-1.03, -.94, -2.4, -.86), (.94, 1.03, -2.4, -.86))]
    m.tint = srgb(STRAP); m.prism([(-2.12, 0), (-1.14, 0), (-1.06, .58), (-1.18, .62), (-1.34, .44), (-1.9, .42), (-2.12, .52)], -.34, .34, bevel=.05, seg=2, matrix=at(0, BACK + .05, 0))
    m.tint = srgb(BRASS); m.cyl(.06, BACK, BACK + 1.02, 12, matrix=at(0, 0, -2.42)); sweep(m, [(-.42, BACK + 1.02, -2.32), (-.2, BACK + 1.06, -2.42), (.2, BACK + 1.06, -2.42), (.42, BACK + 1.02, -2.32)], [.055, .055, .055, .055], 10, n=3)
    m.tint = srgb(STRAP); [m.torus(TRUNK(z) + .1, .075, 48, 8, matrix=at(0, 0, z) @ rot('X', 90)) for z in (-2.2, -1.05)]
    # Feet, tucked up behind.
    for s in (-1, 1):
        m.tint = srgb(DARK[0]); sweep(m, [(s * .7, -.95, 1.5), (s * .74, -1.5, 2.2), (s * .7, -1.62, 3)], [.5, .42, .2], 14, n=4)
        m.tint = srgb(BEAK); sweep(m, [(s * .7, -1.6, 2.8), (s * .68, -1.6, 3.7)], [.17, .15], 12, n=2)
        for a in (-24, 0, 24):
            d = Vector((math.sin(math.radians(a)), 0, math.cos(math.radians(a)))); p = Vector((s * .68, -1.6, 3.6)); pts = [p, p + d * .45 + Vector((0, .05, 0)), p + d * .85 + Vector((0, -.08, 0))]; m.tint = srgb(BEAK); sweep(m, [tuple(v) for v in pts], [.13, .12, .1], 10, n=3)
            q = pts[-1]; m.tint = srgb(0x23201E); sweep(m, [tuple(q), tuple(q + d * .2 + Vector((0, -.1, 0))), tuple(q + d * .26 + Vector((0, -.34, 0)))], [.09, .07, .008], 8, n=3)

NECK = curve([(-2.4, .8), (-1.2, .92), (0, 1.02), (.9, 1.2)])
def head(m, lod):
    rnd = random.Random(9)
    m.tint = srgb(WHITE[1]); m.lathe([(NECK(z) - .03, z) for z in [-2.2 + i * .3 for i in range(11)]], 32, matrix=at(0, .05, 0) @ rot('X', 90))
    m.tint = srgb(WHITE[0]); m.ball(1, matrix=at(0, .28, -2.35) @ Matrix.Diagonal((.93, .92, 1.22, 1)), seg=32, rings=18)
    shingles(m, NECK, WHITE, rnd, -1.9, .75, 6, 14, size=1.05)
    # Crown feathers, brows that make it look stern, and eyes under them.
    for i, (x, l) in enumerate(((0, 1.15), (-.34, 1), (.34, 1), (-.62, .85), (.62, .85))): feather(m, WHITE[i % 3], x, 1.1 - abs(x) * .3, -2.35, l, .42, x * 22, 9, -x * 30, .08, False)
    for s in (-1, 1):
        m.tint = srgb(BEAK); m.ball(.24, matrix=at(s * .74, .5, -2.95), seg=20, rings=12); m.tint = srgb(0x14110F); m.ball(.15, matrix=at(s * .85, .5, -3.04), seg=16, rings=10); m.tint = srgb(0xFFFFFF); m.ball(.045, matrix=at(s * .95, .58, -3.12), seg=8, rings=6)
        m.tint = srgb(WHITE[1]); m.box(-.17, .2, 0, .15, -.52, .42, bevel=.05, matrix=at(s * .72, .66, -2.95) @ rot('Y', s * -16) @ rot('X', -14) @ rot('Z', s * -14))
        m.tint = srgb(0x4A3410); m.ball(.055, matrix=at(s * .27, .33, -3.72), seg=8, rings=6)
    m.tint = srgb(BEAK); sweep(m, [(0, .22, -3.05), (0, .24, -3.6), (0, .06, -4.05), (0, -.32, -4.3), (0, -.62, -4.26)], [.52, .46, .33, .17, .02], 20, n=6)
    m.tint = srgb(0xD99612); sweep(m, [(0, -.12, -3), (0, -.2, -3.55), (0, -.24, -3.92)], [.36, .27, .04], 16, n=4)

def tail(m, lod):
    m.tint = srgb(BROWN[0]); m.lathe([(0, -.7), (.5, -.55), (.62, 0), (.42, .8), (0, 1.1)], 24, matrix=rot('X', 90) @ Matrix.Diagonal((1.2, 1, .7, 1)))
    for i in sorted(range(-4, 5), key=lambda i: -abs(i)): feather(m, WHITE[abs(i) % 3], i * .13, .02 - abs(i) * .035, .1, 4.3 - abs(i) * .16, .82, i * 7.5, 0, -i * 1.5, .09)
    for i in sorted(range(-2, 3), key=lambda i: -abs(i)): feather(m, BROWN[abs(i) % 3], i * .22, .2 - abs(i) * .03, -.35, 2, .7, i * 9, -3, 0, .08, False)

def limb(m, x0, x1, r0, r1, z0, z1):
    """The thick front edge of a wing."""
    m.tint = srgb(BROWN[0]); sweep(m, [(x0, 0, z0), ((x0 + x1) / 2, .06, (z0 + z1) / 2 - .12), (x1, 0, z1)], [r0, (r0 + r1) / 2, r1], 16, n=8)
    rnd = random.Random(int(x1 * 10)); n = int((x1 - max(x0, 0)) / .42)
    for i in range(n + 1):
        t = i / n; x = max(x0, 0) + (x1 - max(x0, 0)) * t; r = r0 + (r1 - r0) * (x - x0) / (x1 - x0); z = z0 + (z1 - z0) * (x - x0) / (x1 - x0) - .12 * math.sin(math.pi * (x - x0) / (x1 - x0)) ** 2
        for a in (-62, -20, 22, 64, 106):  # around the front, from the top edge to the bottom
            m.tint = srgb(rnd.choice(BROWN)); flake(m, x, z, r, a, r * .84)
def flake(m, x, z, r, a, w):
    """One scale on the front edge, its tip toward the wing's end."""
    # Outline in (along the wing, around it), lifted off the tube.
    plan = [(-.14, -w / 2), (.3, -w / 2), (.46, -w * .26), (.46, w * .26), (.3, w / 2), (-.14, w / 2)]
    m.prism([(u, v) for u, v in plan], 0, .05, bevel=.016, seg=1, matrix=at(x, .03, z) @ rot('X', a) @ Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (-1, 0, 0, -r + .01), (0, 0, 0, 1))) @ rot('Y', 5))
def arm(m, lod):
    rnd = random.Random(2); limb(m, -.5, 6.2, .62, .4, -.35, -.75)
    for i in range(11): x = -.1 + i * .62; feather(m, rnd.choice(DARK + BROWN[2:]), x, -.05 - .006 * (i % 2), -.3, 3.7 + .35 * math.sin(i * .35), .76, 1 + i * .5, 2)
    for i in range(12): x = -.2 + i * .57; feather(m, rnd.choice(BROWN), x, .1 + .008 * (i % 2), -.55, 2.4, .7, 1 + i * .4, 1.5, quill=False)
    for i in range(12): x = -.25 + i * .57; feather(m, rnd.choice(TAN), x, .25 + .008 * (i % 2), -.72, 1.45, .68, i * .4, -2, quill=False)
    for i in range(12): x = -.2 + i * .56; feather(m, rnd.choice(BROWN[:2]), x, .4 - i * .012, -.92, .95, .66, i * .4, -9, quill=False)
    for i in range(11): x = -.1 + i * .6; feather(m, rnd.choice(TAN), x, -.2, -.6, 1.7, .7, 1 + i * .4, 5, quill=False)
def hand(m, lod):
    rnd = random.Random(3); limb(m, -.1, 5, .4, .16, -.75, -.1)
    # Long flight feathers, fanning from straight back round to straight out, with gaps like fingers at the tip.
    for i in range(12):
        t = i / 11; feather(m, DARK[i % 2] if i % 3 else BROWN[2], .1 + t * 4.7, -.05 - t * .02 + .01 * (i % 2), -.5 + t * .3, 3.7 + 1.5 * math.sin(t * 2.4), .74 - t * .14, 6 + t * t * 74 + t * 6, 1.5 - t * 3)
    for i in range(10): t = i / 9; feather(m, rnd.choice(BROWN), .05 + t * 4.5, .09, -.62 + t * .38, 2.35 - t * .3, .68 - t * .1, 5 + t * t * 58 + t * 5, 1, quill=False)
    for i in range(9): t = i / 8; feather(m, rnd.choice(TAN), .05 + t * 4.1, .2 - t * .05, -.78 + t * .45, 1.4 - t * .25, .62 - t * .1, 4 + t * t * 46, -2, quill=False)
    for i in range(9): t = i / 8; feather(m, rnd.choice(TAN), .05 + t * 4.2, -.17 + t * .04, -.6 + t * .4, 1.6 - t * .2, .64 - t * .1, 5 + t * t * 50, 4, quill=False)

def build():
    for name, f in (('body', body), ('head', head), ('arm', arm), ('hand', hand), ('tail', tail)): emit(f'eagle-{name}', Bricks(), f, 1.4, lods=(0,), ground_bottom=False)
