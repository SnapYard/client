"""What everything in the wardrobe is made with: `item`, which adds a piece to the wardrobe, and the shapes pieces
share.
Each piece is named `slot/item@bone`; its materials are zones the game paints. 'main' and 'trim' take the two colors
the player picks; 'dark', 'steel', 'iron', 'gold', 'white', 'red', 'leather', 'wood', 'straw', 'reed', 'cane', 'lens', 'glass', 'glow' and 'amber' are
fixed, and 'cord' is for bowstrings. FIXED in src/render/dress.ts has them all: any other name comes out white.
"""
from kit import *
from parts import at, rot, AXLE
from mold import jewel
from fitting import way, arm as dummy_arm
from figure_shapes import facet

NUT = [(math.cos(i * math.pi / 3), math.sin(i * math.pi / 3)) for i in range(6)]
FLIP = rot('X', -90)  # turns a lathe's y axis to face forward (-z)


def scale(x, y, z):
    return Matrix.Diagonal((x, y, z, 1))


def polar(r, y, deg):
    a = math.radians(deg)
    return Vector((r * math.sin(a), y, -r * math.cos(a)))


def facing(r, y, deg, tilt=0):
    """A frame on the head or body whose y axis points outwards."""
    return Matrix.Translation(polar(r, y, deg)) @ rot('Y', -deg) @ rot('X', -90 + tilt)


ITEMS = []  # name, bones, recipe, the script it is in, and how it goes over to the figure


def item(name, *bones, fit=None):
    """`fit` is 'soft', 'firm' or 'own': see fitting.py. Most items leave it to their slot."""
    def keep(f):
        ITEMS.append((name, bones, f, script, way(name, fit)))
        return f

    script = sys._getframe(1).f_globals['__name__']
    return keep


# ---------------------------------------------------------------- shapes

def soften(b, bevel, seg=2, angle=.6):
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    e = [e for e in b.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > angle]
    if bevel and e:
        bmesh.ops.bevel(b, geom=e, offset=bevel, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)


def arc(m, prof, a0, a1, t=.016, seg=None, mat='plastic', matrix=None, bevel=.005):
    """A curved plate: an (r, y) outline of the outside, traced upwards, spun from a0 to a1 degrees (0 is the front, +
    is the figure's right).
    """
    n = seg or max(3, round(abs(a1 - a0) / 9))
    inner = []
    for i, (r, y) in enumerate(prof):
        p, q = prof[max(0, i - 1)], prof[min(len(prof) - 1, i + 1)]
        dx, dy = q[0] - p[0], q[1] - p[1]
        l = math.hypot(dx, dy) or 1
        inner.append((max(.001, r - dy / l * t), y + dx / l * t))
    ring = list(prof) + inner[::-1]
    b = bmesh.new()
    rows = [[b.verts.new(polar(r, y, a0 + (a1 - a0) * i / n)) for r, y in ring] for i in range(n + 1)]
    for p, q in zip(rows, rows[1:]):
        for i in range(len(ring)):
            j = (i + 1) % len(ring)
            b.faces.new((p[i], p[j], q[j], q[i]))
    b.faces.new(rows[0])
    b.faces.new(rows[-1][::-1])
    soften(b, bevel)
    m.add(b, mat, matrix)


def dome(r, y0, yc, h, n=8):
    return [(r, y0), (r, yc)] + [
        (r * math.cos(i / n * math.pi / 2), yc + h * math.sin(i / n * math.pi / 2)) for i in range(1, n + 1)
    ]


def cap(m, r, y0, yc, h, t=.014, seg=36, mat='plastic', matrix=None):
    """A closed bowl, with a rim and an inside."""
    p = dome(r, y0, yc, h)
    m.lathe([(0, yc + h - t)] + [(max(0, x - t), y) for x, y in p[::-1][1:]] + p, seg, mat, matrix)


def smooth_path(pts, n):
    p = [Vector(v) for v in pts]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        for k in range(n):
            t = k / n
            a, b, c, d = p[i - 1:i + 3]
            out.append(
                .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
            )
    return out + [p[-2]]


def sweep(m, pts, radii, seg=12, mat='plastic', matrix=None, n=5, flat=1, wide=None):
    """A tapering tube along a curve: horns, plaits, tails."""
    path = smooth_path(pts, n)
    k = len(path) - 1
    b = bmesh.new()
    rings = []
    side = Vector(wide) if wide else None
    for i, p in enumerate(path):
        d = (path[min(k, i + 1)] - path[max(0, i - 1)]).normalized()
        side = (d.orthogonal() if side is None else side - d * side.dot(d)).normalized()
        up = d.cross(side)
        f = i / k * (len(radii) - 1)
        j = min(int(f), len(radii) - 2)
        r = radii[j] + (radii[j + 1] - radii[j]) * (f - j)
        rings.append([
            b.verts.new(
                p + (side * math.cos(t * math.tau / seg) + up * math.sin(t * math.tau / seg) * flat) * max(r, .0008)
            )
            for t in range(seg)
        ])
    for p, q in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            b.faces.new((p[i], p[j], q[j], q[i]))
    b.faces.new(rings[0][::-1])
    b.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b, mat, matrix)


def plate(m, outline, t, mat='plastic', matrix=None, bevel=.006, seg=2):
    """A flat (x, y) outline, t thick, facing forward."""
    m.prism(
        [(x, y) for x, y in outline], -t / 2, t / 2, mat, bevel, seg=seg,
        matrix=(matrix or Matrix.Identity(4)) @ rot('Y', -90),
    )


def loft(m, rows, n=3.4, seg=40, mat='plastic', matrix=None, ends=True, bevel=0):
    """Rounded-box cross sections (y, half width, half depth, z offset) joined upwards: cuirasses, packs and robes."""
    b = bmesh.new()
    rings = []
    for y, w, d, *z in rows:
        ring = []
        for i in range(seg):
            a = i / seg * math.tau
            c, s = math.cos(a), math.sin(a)
            ring.append(
                b.verts.new((
                    math.copysign(abs(c) ** (2 / n), c) * w, y,
                    math.copysign(abs(s) ** (2 / n), s) * d + (z[0] if z else 0),
                ))
            )
        rings.append(ring)
    for p, q in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            b.faces.new((p[i], q[i], q[j], p[j]))
    if ends:
        b.faces.new(rings[0])
        b.faces.new(rings[-1][::-1])
    soften(b, bevel, angle=.9)
    m.add(b, mat, matrix)


def star(r, r1, n=5):
    return [
        ((r if i % 2 == 0 else r1) * math.sin(i * math.pi / n), (r if i % 2 == 0 else r1) * math.cos(i * math.pi / n))
        for i in range(2 * n)
    ]


def blob(m, x, y, z, r, mat='plastic', s=(1, 1, 1), seg=14, rings=8):
    m.ball(r, mat, at(x, y, z) @ scale(*s), seg, rings)


def rivets(m, r, y, angles, size=.009, mat='steel'):
    for a in angles:
        m.ball(size, mat, Matrix.Translation(polar(r, y, a)), 8, 5)


def sides(f):
    return lambda m, bone: f(m, -1 if bone.endswith('L') else 1)


# ---------------------------------------------------------------- blades, for the hand and the back

def blade(m, M, L, w, mat='plastic', t=.013):
    """Ground to a ridge down the middle, so each face catches the light differently."""
    b = bmesh.new()
    rows = [
        [b.verts.new(v) for v in ((-w * k, y, 0), (0, y, -t * k), (w * k, y, 0), (0, y, t * k))]
        for y, k in ((0, 1), (L - w * 2.4, .86), (L - w * .9, .5), (L, .02))
    ]
    for p, q in zip(rows, rows[1:]):
        for i in range(4):
            j = (i + 1) % 4
            b.faces.new((p[i], p[j], q[j], q[i]))
    b.faces.new(rows[0])
    b.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b, mat, M, smooth=False)


# The hollow that a closed hand leaves around the grip line: .041, as figure_hands.py makes it.
HOLLOW = .0407


def grasp(m, M, long=.086, mat='leather', cap='trim'):
    """Wrapped leather where the hand is, along the y axis of `M`, with a collar at either side of it."""
    m.cyl(HOLLOW, -long, long, 18, mat, .003, M)
    for y in (-long, long):
        collar = [(y - .009, .042, .042), (y - .004, .048, .048), (y + .004, .048, .048), (y + .009, .042, .042)]
        facet(m, collar, NUT, .002, cap, M)


def hilt(m, M, wide=.088, deep=.021):
    """What a blade is held by, in the hand or in a sheath: a `grasp` with the hand in the middle of it, a guard close in front of
    the hand, where the blade stands at y = .115, and a pommel close behind it."""
    grasp(m, M, .08, cap='dark')
    m.zone = 'trim'
    m.box(-wide, wide, .087, .121, -deep, deep, bevel=.008, matrix=M)
    for s in (-1, 1):
        m.box(s * wide - .014, s * wide + .014, .08, .128, -deep - .004, deep + .004, bevel=.006, matrix=M)
        seal(m, M @ at(0, .104, 0) @ rot('Y', 90 * (s + 1)) @ at(0, 0, -deep), .02, 'main', 'gold', 6)
    facet(m, [(-.132, .018, .018), (-.122, .034, .034), (-.1, .034, .034), (-.09, .026, .026)], NUT, .004, matrix=M)
    m.zone = 'main'


def seal(m, M, r, center='trim', rim='gold', sides=8):
    """Recessed brooch or lamp with a beveled socket, facing forwards."""
    A = M @ FLIP
    m.cyl(1.1 * r, -.38 * r, .088 * r, sides, 'dark', .084 * r, A)
    m.cyl(r, 0, .24 * r, sides, rim, .09 * r, A)
    jewel(m, r * .72, center, A @ at(0, .295 * r, 0), sides)


def tack(m, M, r=.009, mat='gold'):
    m.cyl(r, -.42 * r, .46 * r, 10, mat, r * .22, M @ FLIP)


def thread(m, M, length, mat='trim', size=.0024, count=6):
    step = length / count
    for i in range(count):
        y = step * (i + .12)
        m.rod(M @ Vector((0, y, 0)), M @ Vector((0, y + .61 * step, 0)), size, mat, 6)


def sigil(m, M, r, mat, sides=4):
    plate(m, star(r, .39 * r, sides), r * .19, mat, M, .05 * r)
