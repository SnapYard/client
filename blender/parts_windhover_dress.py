"""What is laid over the Windhover's joins, so that they look grown: the brow in front of its screen, the coverts at the
root of its tail and up the foot of its fin, the crest, quilted leather, and the castings that its legs and stones hang from.

It is drawn in the same place as the rest of the aircraft: see parts_windhover_shapes.py.
"""
from parts_windhover_shapes import *


def hull_top(z, x):
    """How high the back of the hull is, `x` meters out from its middle."""
    half, low, high = section(z)
    return (low + high) / 2 + (high - low) / 2 * max(0, 1 - min(1, abs(x) / half) ** FULL) ** (1 / FULL)


# ---- feathers in rows
SLATE = [(0, .74, 'plastic'), (.74, .8, 'gold'), (.8, 1, 'dark')]
RUSSET = [(0, .72, 'russet'), (.72, 1, 'dark')]
CREAM = [(0, .66, 'panel'), (.66, .82, 'russet'), (.82, 1, 'panel')]


def coat(m, face, spots, long, half, bands, D, out, drift=0, lift=.03, low=.004, quill='gold', rows=4):
    """Short feathers that lie on a surface `face(t, v)` with their ends a little off it, as a bird's do. Each spot is where
    one starts. They run along t for `long` of it, and `drift` of v."""
    for t0, v0 in spots:
        def spine(u, t0=t0, v0=v0):
            t, v = t0 + long * u, v0 + drift * u
            p = Vector(face(t, v))
            n = normal(face, t, v, out(p))
            along = (Vector(face(t + long * .02, v + drift * .02)) - Vector(face(t - long * .02, v - drift * .02))).normalized()
            return p + n * (low + lift * u ** 1.5), n.cross(along).normalized(), n
        feather(m, spine, lambda u: half * (.72 + .28 * smooth(u / .5)), bands, bands[-1:], D, .012, .012, 0, quill, rows if D else 1, .5, True)


# ---- the breast
def breast(m, face, z0, z1, D, pitch=.8, deep=.62):
    """A row of breast feathers that overlap toward the tail, each with a cream bar, a dark edge and a dark streak in it. They
    fill `face(z, v)` from one end to the other, and `v` runs across them from below (0) to above (1)."""
    n = max(1, round((z1 - z0 - .15) / pitch))
    step, k = (z1 - z0 - .15) / n, 8 if D else 2
    vs = [j / k for j in range(k + 1)]

    def tip(i, back=0):
        """The end of a feather, or a line that far ahead of it."""
        if i < 0:
            return [z0] * (k + 1)
        return [max(z0, z0 + step * (i + 1 - back) - deep * step * abs(2 * v - 1) ** 1.6) for v in vs]
    made = {q: bmesh.new() for q in ('russet', 'panel', 'dark')}

    def strip(mat, a, b):
        rows = []
        for zs, out in (a, b):
            row = []
            for z, v in zip(zs, vs):
                p = Vector(face(z, v))
                row.append(made[mat].verts.new(p + from_axis(p).normalized() * out))
            rows.append(row)
        for j in range(k):
            q = [rows[0][j], rows[1][j], rows[1][j + 1], rows[0][j + 1]]
            if (q[0].co - q[1].co).length < 1e-5:
                q = q[1:]
            elif (q[2].co - q[3].co).length < 1e-5:
                q = q[:3]
            if len({tuple(round(c, 5) for c in u.co) for u in q}) < len(q):
                continue
            f = made[mat].faces.new(q)
            f.normal_update()
            mid = f.calc_center_median()
            if f.normal.dot(from_axis(mid) + Vector((0, 0, .02))) < 0:
                f.normal_flip()
    for i in range(n):
        strip('russet', (tip(i - 1), .019), (tip(i, .6), .026))
        strip('panel', (tip(i, .6), .026), (tip(i, .2), .033))
        strip('dark', (tip(i, .2), .033), (tip(i), .036))
        if D:
            strip('dark', (tip(i), .036), (tip(i), .016))
            # The streak stands up a little, so that it never flickers.
            z = z0 + step * (i + 1)
            dots = [(z - .62 * step, .5, .022), (z - .4 * step, .4, .022), (z - .22 * step, .5, .03), (z - .4 * step, .6, .022)]
            low = []
            for a, v, o in dots:
                p = Vector(face(a, v))
                low.append(made['dark'].verts.new(p + from_axis(p).normalized() * o))
            p = Vector(face(z - .38 * step, .5))
            high = made['dark'].verts.new(p + from_axis(p).normalized() * .042)
            for a, b in zip(low, low[1:] + low[:1]):
                f = made['dark'].faces.new((a, b, high))
                f.normal_update()
                if f.normal.dot(from_axis(p)) < 0:
                    f.normal_flip()
    strip('russet', (tip(n - 1), .019), ([z1] * (k + 1), .019))
    for mat, b in made.items():
        m.add(b, mat)


# ---- the brow
# The foot of the screen's frame, from the middle of the brow round to the cockpit's edge, and its top, that comes down to meet it.
FOOT = [(0, 1.526, -3.066), (.099, 1.525, -3.053), (.185, 1.519, -3.02), (.262, 1.504, -2.97), (.33, 1.474, -2.905), (.388, 1.426, -2.825),
        (.433, 1.37, -2.735), (.466, 1.32, -2.63), (.488, 1.286, -2.51), (.499, 1.27, -2.38), (.502, 1.266, -2.25)]
CROWN = [(0, 1.778, -2.828), (.089, 1.773, -2.823), (.167, 1.756, -2.801), (.238, 1.723, -2.765), (.301, 1.676, -2.716), (.357, 1.615, -2.655),
         (.404, 1.543, -2.582), (.442, 1.468, -2.498), (.47, 1.398, -2.405), (.489, 1.34, -2.31), (.499, 1.3, -2.225)]


def along(points, t):
    """A place on one of these curves, as smooth in the middle as if its other half were drawn too."""
    n = len(points) - 1
    x = max(0, min(1, t)) * n
    if x < 1:
        # Level where it crosses the middle.
        p, q, r = points[0], points[1], points[2]
        k = [(r[i] - p[i]) / 2 for i in range(3)]
        return Vector((q[0] * x + (q[0] - k[0]) * x * (1 - x) * x, *(p[i] + (3 * (q[i] - p[i]) - k[i]) * x * x + (k[i] - 2 * (q[i] - p[i])) * x ** 3 for i in (1, 2))))
    return Vector([spline([(j, p[i]) for j, p in enumerate(points)], x) for i in range(3)])


def brow_half(z):
    return .52 * max(0, min(1, (z + 13.2) / 3.2)) ** .6 if z < -10 else line([(-10, .52), (-9, .53)], z)


def brow_y(z, x):
    """The cowl in front of the screen: the back of the hull, swept up until it meets the frame."""
    w = max(.004, brow_half(z))
    foot = hull_top(z, w) + .006
    top = hull_top(z, 0) + spline([(-13.2, .008), (-12.3, .03), (-11.3, .085), (-10.3, .152), (-9.4, .182), (-8, .186)], z)
    return max(hull_top(z, x) + .008, foot + (top - foot) * max(0, 1 - min(1, abs(x) / w) ** 3) ** .5)


def brow(R, D):
    """One side of it. It runs up to the foot of the frame, and goes back with that until it is only a lip on the cockpit's edge."""
    def face(t, v):
        t, v = max(0, min(1, t)), max(-.02, min(1.02, v))
        p = along(FOOT, t)
        far = spline([(0, -13.2), (.1, -12.79), (.2, -12.13), (.3, -11.31), (.4, -10.38), (.5, -9.34), (.6, -8.45), (.72, -7.75), (.86, -7.05), (1, -6.42)], t)
        # Its lower edge comes in until it lies on the bead around the cockpit.
        x, z = mix(p.x, mix(brow_half(far), .509, smooth((t - .45) / .5)), v), mix(p.z / STUD, far, v)
        k, y = min(1, max(0, v)), brow_y(z, x)
        return Vector((x, y + (p.y - brow_y(p.z / STUD, p.x)) * (1 - k) ** 1.5 + (hull_top(z, x) + .008 - y) * k ** 3 - .016 * smooth((t - .4) / .3) * (1 - k), z * STUD))
    up = lambda p: Vector((p.x * .8, 1, -.3))
    for a, b in ((0, .24), (.24, .445), (.445, 1)) if D else ((0, 1),):
        for c, e in ((0, .46), (.46, 1)) if D else ((0, 1),):
            plate(R, face, (a, b), (c, e), (11 if b == 1 else 7) if D else 7, 6 if D else 4, 'plastic', .012, .02, .006, .0012, ref=up)
    k = 32 if D else 8
    lip = lambda v, o: [face(i / k, v) + Vector((0, o, 0)) for i in range(k + 1)]
    tuber(R, lip(1, .006), [.012 + .01 * min(1, 4 * i / k) for i in range(k + 1)], 'gold', 7 if D else 4)
    # A band closes its end over the leather.
    tuber(R, [face(1, j / 5) + Vector((.006 * math.sin(math.pi * j / 5), .004, 0)) for j in range(6)], .017, 'gold', 7 if D else 4)
    # What closes it behind, down to the hull, inside the glass.
    b = bmesh.new()
    top = [b.verts.new(p) for p in lip(0, 0)]
    foot = [b.verts.new((p.co.x * .97, hull_top(p.co.z / STUD, p.co.x) - .03, p.co.z + .03)) for p in top]
    for i in range(k):
        f = b.faces.new((top[i], top[i + 1], foot[i + 1], foot[i]))
        f.normal_update()
        if f.normal.z - f.normal.x < 0:
            f.normal_flip()
    R.add(b, 'russet')
    if D:
        spots = [(t, v) for t in (.06, .12, .18, .3, .37, .52) for v in (.12, .41, .51)] + [(.03 + .06 * i, .93) for i in range(9)] + [(t, v) for t in (.22, .26, .425, .465) for v in (.2, .62, .76)]
        rivets(R, places(face, spots, up), .0135, .009, 'gold', 5)
        # Slats that let the heat of the lamps out.
        for i in range(5):
            f = lambda t, v, i=i: face(.28 + .13 * t, .57 + .062 * (i + v))
            plate(R, f, (0, 1), (.05, .75), 4, 1, 'gold', .034, .03, .004, 0, ref=up, lift=lambda a, b: -.02 * b)


def scoop(m, D):
    """A mouth of brass on the brow that drinks the wind, and the ridge that runs up to it from the head."""
    path = [(0, brow_y(z, 0) + .012, z * STUD) for z in (-13.25, -12.8, -12.3, -11.8, -11.3, -10.8)]
    rail(m, path, [.034, .042, .046, .046, .044, .04], .034, 'gold', cut=.01)
    n = 14 if D else 6
    rows = [(-11.15, .108, .098), (-11.0, .124, .112), (-10.6, .128, .112), (-10.1, .114, .094), (-9.6, .082, .06), (-9.2, .046, .03), (-8.95, .012, .008)]
    ring_ = lambda z, w, h: [Vector((w * math.cos(a), brow_y(z, w * math.cos(a)) - .012 + h * math.sin(a), z * STUD)) for a in (math.pi * i / n for i in range(n + 1))]
    skin(m, [ring_(*r) for r in (rows if D else rows[1::2])], 'gold')
    lip = ring_(-11.16, .104, .094)
    tuber(m, lip, .016, 'gold', 8 if D else 4)
    inner = [p + Vector((0, 0, -.007)) for p in ring_(-11.15, .094, .084)]
    b = bmesh.new()
    f = b.faces.new([b.verts.new(p) for p in inner])
    f.normal_update()
    if f.normal.z > 0:
        f.normal_flip()
    m.add(b, 'dark')
    if D:
        for x in (-.045, 0, .045):
            y = brow_y(-11.15, x)
            m.rod(Vector((x, y - .005, -11.19 * STUD)), Vector((x, y + (.082 if x == 0 else .07), -11.19 * STUD)), .007, 'gold', 5)


# ---- leather
def quilt(m, face, nx, ny, D, ref, depth=.022, mat='russet', button=.013, k=5):
    """Leather buttoned down in diamonds, on a surface `face(t, v)`."""
    k = k if D else 1
    nu, nv = max(2, round(nx * k)), max(2, round(ny * k))
    b = bmesh.new()
    rows = []
    for i in range(nu + 1):
        row = []
        for j in range(nv + 1):
            t, v = i / nu, j / nv
            p = Vector(face(t, v))
            a, c = t * nx + v * ny, t * nx - v * ny
            h = depth * (abs(math.sin(math.pi * a)) * abs(math.sin(math.pi * c))) ** .4 if D else depth / 2
            row.append(b.verts.new(p + normal(face, t, v, ref(p)) * h))
        rows.append(row)
    off = lambda x: abs(x - round(x))
    for i, (r, s) in enumerate(zip(rows, rows[1:])):
        for j in range(nv):
            q = (r[j], s[j], s[j + 1], r[j + 1])
            # Folded along whichever seam is nearer, so that the seams run straight.
            t, v = (i + .5) / nu * nx, (j + .5) / nv * ny
            for tri in ((q[0], q[1], q[3]), (q[1], q[2], q[3])) if off(t + v) < off(t - v) else ((q[0], q[1], q[2]), (q[0], q[2], q[3])):
                if len({tuple(round(c, 5) for c in p.co) for p in tri}) < 3:
                    continue
                f = b.faces.new(tri)
                f.normal_update()
                if f.normal.dot(ref(f.calc_center_median())) < 0:
                    f.normal_flip()
    m.add(b, mat)
    if D:
        spots = [((a + c) / 2 / nx, (a - c) / 2 / ny) for a in range(int(nx + ny) + 1) for c in range(-int(ny), int(nx) + 1)]
        rivets(m, places(face, [(t, v) for t, v in spots if .03 < t < .97 and .03 < v < .97], ref, .001), button, .011, 'gold', 6)


# ---- the root of the tail
def rump(z, q):
    """The back of the bird, from the hull into the fan. `q` runs from the ridge (0) down to the flank (1 or -1)."""
    s, q = math.copysign(1, q), min(1, abs(q))
    H = hull(z, 1 - .35 * q)
    H = H + Vector((.55 * H.x, H.y - section(z)[1], 0)).normalized() * .012
    free = smooth((z - 12.2) / 1.3)
    a = math.pi * q * mix(.6, .93, free)
    mid = line([(8, .98), (10, 1.06), (12, 1.13), (14, 1.21), (15.2, 1.28)], z)
    top = line([(8, 1.34), (9.5, 1.44), (13.6, 1.452), (14.4, 1.43), (15.2, 1.375)], z)
    low = line([(8, .8), (12, .82), (14, .94), (15.2, 1.2)], z)
    wide = line([(8, .5), (10, .475), (13, .432), (14.2, .36), (15.2, .25)], z)
    c = math.cos(a)
    T = Vector((wide * math.sin(a) ** .667, mid + (top - mid if c > 0 else mid - low) * math.copysign(abs(c) ** .667, c), z * STUD))
    k = max(1 - smooth((z - 7.6) / 2.2), (1 - free) * smooth((q - .55) / .45))
    p = T.lerp(H, k)
    return Vector((p.x * s, p.y, p.z))


RUMP_OUT = lambda p: Vector((p.x, (p.y - 1.1) * 1.2 + .1, 0))


def coverts(m, z0, z1, rows, D):
    """Rows of short feathers over that back, between two places along it."""
    n, k = (26 if D else 10), (max(3, round((z1 - z0) * 1.5)) if D else 2)
    skin(m, [[rump(mix(z0, z1, i / k), -1 + 2 * j / n) for j in range(n + 1)] for i in range(k + 1)], 'plastic')
    if z1 > 14:
        # Cream below, where the tail stands clear.
        skin(m, [[rump(mix(13, z1 + .02, i / 6), 1 - .4 * j / 4) + Vector((0, -.004, 0)) for j in range(4, -1, -1)] + [rump(mix(13, z1 + .02, i / 6), .4 * j / 4 - 1) + Vector((0, -.004, 0)) for j in range(5)] for i in range(7)], 'panel')
    for i, (z, bands) in enumerate(rows):
        if not D:
            continue
        # Where the tail stands clear of the hull they go on round below, in cream.
        free = z > 12.5
        many, far = (13 if i % 2 else 12), (.6 if free else 1)
        spots = [(z + .12 * abs(q) ** 2, q) for q in (((j + .5) / many * 2 - 1) * far for j in range(many))]
        coat(m, rump, spots, 1.75, .098 if not free else .088, bands, D, RUMP_OUT)
        if free:
            coat(m, rump, [(z + .1, s * q) for s in (-1, 1) for q in (.64, .73, .82, .91, 1)], 1.7, .085, CREAM, D, RUMP_OUT)


# ---- the foot of the fin
def fin_foot(z, s):
    """A flank that sweeps up from the bird's back into the blade of the fin. `s` runs from below (0) to the top (1)."""
    side, s = math.copysign(1, s), min(1, abs(s))
    wide = spline([(-1.14, .06), (-.95, .6), (-.7, .95), (-.3, 1), (.3, .85), (.66, .4), (.88, .06)], z)
    tall = spline([(-1.14, .04), (-.95, .3), (-.7, .72), (-.4, 1), (.2, .95), (.62, .5), (.88, .08)], z)
    return Vector((side * wide * (.07 + .25 * (1 - s) ** 2.3), -.045 + .4 * tall * s, z))


def fin_coverts(m, D):
    k, n = (14 if D else 4), (7 if D else 3)
    skin(m, [[fin_foot(mix(-1.14, .88, i / k), j / n + 1e-6) for j in range(n + 1)] + [fin_foot(mix(-1.14, .88, i / k), -j / n - 1e-6) for j in range(n, -1, -1)] for i in range(k + 1)], 'plastic')
    for i, z in enumerate((.5, .3, .06, -.2, -.46, -.72, -.96) if D else ()):
        for j, s in enumerate((.1, .36, .62, .86) if i % 2 else (.22, .49, .75)):
            for side in (-1, 1):
                coat(m, fin_foot, [(z, side * s)], .4, .062, RUSSET if (i + (s > .55)) % 2 else SLATE, D, lambda p: Vector((p.x, .1, 0)), side * .1, .022)


def mast_collar(m, foot, head, D):
    """The brass boot that a mast stands in."""
    d = (head - foot).normalized()
    T = Matrix.Translation(foot + d * .06) @ Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4()
    n = 18 if D else 8
    m.lathe([(.115, -.06), (.105, -.01), (.066, .03), (.052, .06), (.052, .1), (.062, .108), (.062, .13), (.05, .138), (.036, .16), (.022, .165)], n, 'gold', T)
    if D:
        m.lathe([(.053, .066), (.0555, .072), (.0555, .088), (.053, .094)], n, 'russet', T)
        rivets(m, [T @ rot('Y', i * 60) @ at(.09, .008, 0) @ rot('Z', -40) for i in range(6)], .016, .012, 'gold', 6)


# ---- the crest
def helm(z, q):
    """The rest behind the pilot's head, that runs out aft: `q` goes from its ridge (0) down either side (1 or -1)."""
    s, a = math.copysign(1, q), math.pi / 2 * min(1, abs(q))
    wide = spline([(-1.0, .235), (-.9, .29), (-.7, .335), (0, .33), (.45, .22), (.95, .05)], z)
    tall = spline([(-1.0, .36), (-.9, .405), (-.7, .43), (-.3, .405), (.1, .32), (.5, .2), (.95, .05)], z)
    return Vector((s * wide * math.sin(a) ** .8, tall * max(0, math.cos(a)) ** .8, z))


def crest(m, D):
    out = lambda p: Vector((p.x, p.y * .8 + .02, 0))
    n, k = (20 if D else 8), (14 if D else 4)
    # It stands on the curve of the hull, so its edges go on down to that.
    skirt = lambda z, s, o=0: Vector((s * (helm(z, 1).x + .025 + o), min(0, hull_top(z / STUD, helm(z, 1).x + .025) - 10 * PLATE) - .012, z))
    skin(m, [[skirt(z, -1), *(helm(z, -1 + 2 * j / n) for j in range(n + 1)), skirt(z, 1)] for z in (mix(-1.0, .95, i / k) for i in range(k + 1))], 'plastic')
    for s in (-1, 1):
        tuber(m, [skirt(mix(-.965, .93, i / k), s) + Vector((0, .014, 0)) for i in range(k + 1)], .017, 'gold', 6 if D else 4)
    # Leather for the head, buttoned, in a hoop of brass.
    pad = lambda t, v: Vector(((t - .5) * .4 * (1 - .22 * (2 * v - 1) ** 2), .04 + .31 * v, -1.0 - .062 * max(0, (1 - (2 * t - 1) ** 4) * (1 - (2 * v - 1) ** 4)) ** .5))
    quilt(m, pad, 3, 2, D, lambda p: Vector((0, 0, -1)), .02, k=4)
    tuber(m, [skirt(-.965, -1), *(helm(-.965, -1 + 2 * j / n) + Vector((0, .004, 0)) for j in range(n + 1)), skirt(-.965, 1)], .03, 'gold', 8 if D else 4)
    if D:
        for i, z in enumerate((.36, .11, -.14, -.39, -.64, -.93)):
            many = 9 if i % 2 else 8
            coat(m, helm, [(z + .05 * abs(q), q) for q in ((j + .5) / many * 1.84 - .92 for j in range(many))], .44, .073, RUSSET if i % 3 == 1 else SLATE, D, out, 0, .026)
    # Long plumes that sweep back from its crown in three ranks, the middle one highest.
    long = [(0, .37, -.44, 60, 24, 1.26, .085), (.055, .35, -.4, 67, 20, 1.2, .08), (-.055, .35, -.4, 67, 20, 1.2, .08), (.12, .3, -.34, 74, 15, 1.12, .075), (-.12, .3, -.34, 74, 15, 1.12, .075), (.18, .21, -.28, 81, 9, 1.04, .068), (-.18, .21, -.28, 81, 9, 1.04, .068)]
    bands = [(0, .34, 'russet'), (.34, .375, 'gold'), (.375, .74, 'plastic'), (.74, .91, 'dark'), (.91, 1, 'panel')]
    for x, y, z, a, curl, far, wide in long if D else long[::2]:
        s = (x > 0) - (x < 0)

        def spine(u):
            p = Vector((x, y, z))
            for i in range(6):
                r = math.radians(a + curl * u * (i + .5) / 6)
                p = p + Vector((0, math.cos(r), math.sin(r))) * (far * u / 6)
            q, w = math.radians(a + curl * u), math.radians(-s * (28 + abs(x) * 170))
            across, up = Vector((1, 0, 0)), Vector((0, math.sin(q), -math.cos(q)))
            return p + Vector((s * (.03 + abs(x) * .55) * u * u, 0, 0)), across * math.cos(w) + up * math.sin(w), up * math.cos(w) - across * math.sin(w)
        feather(m, spine, lambda u: wide * (.55 + .45 * smooth(u / .5)), bands, bands, D, .02, .016, 0, sharp=.45, rows=8 if D else 2)
    # Its spine of brass, from the hoop to a curl that holds the plumes.
    ridge = [helm(z, 0) + Vector((0, .03, 0)) for z in (-.98, -.86, -.72, -.58, -.46)] + [Vector((0, .455, -.34)), Vector((0, .52, -.2)), Vector((0, .575, -.05))]
    tuber(m, ridge, [.02, .026, .029, .029, .027, .022, .015, .006], 'gold', 8 if D else 4)
    if D:
        for z in (-.86, -.66, -.48):
            m.ball(.037, 'gold', Matrix.Translation(helm(z, 0) + Vector((0, .032, 0))), 9, 6)


# ---- castings
def eight(w, l, k):
    return [(-w, -l + k), (-w + k, -l), (w - k, -l), (w, -l + k), (w, l - k), (w - k, l), (-w + k, l), (-w, l - k)]


def slab(m, x, z, w, l, k, y0, y1, mat, bevel):
    """A plate with its corners cut, lying flat."""
    m.prism([(z + q, -x - p) for p, q in eight(w, l, k)], y0, y1, mat, bevel, seg=1, matrix=rot('Z', 90))


def casting(m, x, y, z, w, l, D, hub=None):
    """The under side of a cast bracket, whose top face lies at `y`: a rim, ribs from its middle to bolts, and holes between.
    `hub` is the (radius, depth) of what stands in its middle."""
    k = min(w, l) * .3
    slab(m, x, z, w, l, k, y - .026, y, 'gold', .007 if D else 0)
    if not D:
        return
    m.lathe([(hub[0] + .05, -.026), (hub[0] + .04, -.045), (hub[0] + .012, -.055), (hub[0], -hub[1])], 18, 'gold', at(x, y, z) @ Matrix.Diagonal((1, 1, 1.2, 1)))
    rim = [Vector((x + p, y - .028, z + q)) for p, q in eight(w - .024, l - .024, k)]
    tuber(m, rim + rim[:1], .014, 'gold', 6)
    for i in range(8):
        a = math.radians(i * 45)
        far = (min(w, l) - .03) * (1.13 if i % 2 else 1)
        T = at(x, y, z) @ rot('Y', i * 45)
        rib_(m, T, hub, far)
        # A hole with a rim in it between two ribs, and a bolt where the rib ends.
        b = a + math.radians(22.5)
        r = mix(hub[0] + .05, far, .5)
        H = at(x + math.sin(b) * r, y - .0268, z + math.cos(b) * r) @ rot('X', 180)
        m.lathe([(.027, 0), (.027, .008), (.02, .008), (.02, .001), (0, .001)], 9, 'gold', H)
        m.lathe([(.0205, .002), (0, .0022)], 9, 'dark', H)
        if i % 2:
            m.cyl(.026, 0, .02, 6, 'gold', .004, at(x + math.sin(a) * far, y - .038, z + math.cos(a) * far) @ rot('X', 180))


def rib_(m, T, hub, far):
    """A web of metal, deep at the middle and shallow at its end. Along z in its own space."""
    pts = [(hub[0] * .7, -.02), (far, -.02), (far, -.044), (hub[0] * 1.05, -hub[1] * 1.1), (hub[0] * .7, -hub[1] * 1.1)]
    m.prism(pts, -.011, .011, 'gold', 0, matrix=T)


def bracket(m, x, y, z, w, l, D):
    """The part of a bracket that is one with a wing: a flange, a waist that spreads into the skin, and ribs up it."""
    k = min(w, l) * .3
    slab(m, x, z, w, l, k, y, y + .024, 'gold', .007 if D else 0)
    line_ = eight(w, l, k)
    at_ = lambda p, q, f: heart((x + p * 1.16) / STUD, z + q * 1.16) if f == 1 else Vector((x + p * (.84 + .1 * f), mix(y + .02, heart((x + p) / STUD, z + q).y, f), z + q * (.84 + .1 * f)))
    if D:
        fs = (0, .12, .35, .6, 1)
        skin(m, [[at_(p, q, f) for p, q in line_] for f in fs], 'panel')
        ends = line_ + [(-w, 0), (w, 0), (0, -l), (0, l)]
        for p, q in ends:
            tuber(m, [Vector((x + p * .97, y + .024, z + q * .97)), at_(p * .97, q * .97, .12), at_(p, q, .4), at_(p, q, .75)], [.02, .019, .015, .006], 'gold', 6)
        # Bolts and an engraved line on the face, for as much of it as whatever hangs there leaves in sight.
        slab(m, x, z, w * .9, l * .9, k * .9, y - .0012, y + .004, 'dark', 0)
        slab(m, x, z, w * .9 - .009, l * .9 - .009, k * .88, y - .002, y + .004, 'gold', 0)
        slab(m, x, z, w * .3, l * .3, k * .3, y - .0025, y + .004, 'dark', 0)
        rivets(m, [at(x + p * .95, y, z + q * .95) @ rot('X', 180) for p, q in ends], .0175, .011, 'gold', 6)
    else:
        skin(m, [[at_(p, q, f) for p, q in line_] for f in (0, 1)], 'panel')
