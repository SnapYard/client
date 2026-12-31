"""The sun barge's hull: a bow, a middle and a stern that meet end to end, planked over one curved surface.

Lengths along the hull are `u`, measured from the joint toward the tip. `v` goes up the side from the keel (0) to the
sheer (1). The solid shapes in src/core/catalog/barque.ts follow the same curves.
"""
from parts_shared import *
from mold import shell as skin

DECK = 6 * PLATE
HALF = 4 * STUD - G
FLOOR = 3 * STUD
# Where the courses of the side meet: three planks, a gold strake, a band with inlays, and the edge of the deck.
LAPS = (0, .24, .43, .6)
STRAKE, BAND, EDGE = (.6, .665), (.665, .825), (.825, 1)

# The stems, as (distance from the joint, height).
PROW = [(1.35, .15), (1.95, .22), (2.38, .46), (2.68, .86), (2.86, 1.4), (2.92, 1.96), (2.84, 2.42), (2.6, 2.72), (2.3, 2.74)]
POST = [(1.35, 0.15), (1.95, 0.22), (2.4, 0.46), (2.7, 0.88), (2.87, 1.344), (2.94, 1.826), (2.9, 2.273), (2.72, 2.634), (2.42, 2.789), (2.1, 2.72), (1.92, 2.514)]


def flat(m, outline, z0, z1, mat='plastic', bevel=BEVEL, matrix=None, seg=1):
    """Extrudes an (x, y) outline from z0 to z1."""
    t = rot('Y', 90)
    m.prism(outline, -z1, -z0, mat, bevel, seg=seg, matrix=t if matrix is None else matrix @ t)


def curve(points, f):
    """A smooth line through the points; f runs from 0 to 1."""
    n = len(points) - 1
    i = min(int(f * n), n - 1)
    k = f * n - i
    p = [Vector((*points[max(0, min(n, j))], 0)) for j in (i - 1, i, i + 1, i + 2)]
    q = .5 * (2 * p[1] + (p[2] - p[0]) * k + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * k ** 2
              + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * k ** 3)
    return q.x, q.y


def patch(m, face, t0, t1, n, v0, v1, mat='plastic', out=.014, thick=.05, lap=0, side=1, cut=.007, facing=-.4):
    """A beveled board lying on a curved surface. `lap` lets its lower edge stand out over the one below,
    and `facing` says whether the outside looks up (more than 0) or down where the surface lies flat."""
    def spot(t, v):
        p = Vector(face(t, v))
        e = 1e-3
        along = Vector(face(min(1, t + e), v)) - Vector(face(max(0, t - e), v))
        up = Vector(face(t, min(1, v + e))) - Vector(face(t, max(0, v - e)))
        normal = up.cross(along)
        if normal.length < 1e-12:
            normal = Vector((1, 0, 0))
        normal.normalize()
        return p, -normal if normal.dot(OUT) < 0 else normal

    OUT = Vector((1, facing, 0))
    wide = (Vector(face((t0 + t1) / 2, v1)) - Vector(face((t0 + t1) / 2, v0))).length
    long = sum((Vector(face(t0 + (t1 - t0) * (i + 1) / 8, v0)) - Vector(face(t0 + (t1 - t0) * i / 8, v0))).length for i in range(8))
    c, k = min(.4, cut / max(wide, 1e-4)) * (v1 - v0), min(.3, cut / max(long, 1e-4)) * (t1 - t0)
    stops = [(t0, 1), (t0 + k, 0)] + [(t0 + (t1 - t0) * i / n, 0) for i in range(1, n)] + [(t1 - k, 0), (t1, 1)]
    rings = []
    for t, end in stops:
        ring = []
        for v, o in ((v0, -thick), (v0, out + lap - cut), (v0 + c, out + lap - (cut if end else 0)),
                     (v1 - c, out - (cut if end else 0)), (v1, out - cut), (v1, -thick)):
            p, normal = spot(t, v)
            q = p + normal * o
            q.x = max(q.x, .004)
            ring.append((q.x * side, max(q.y, 0), q.z))
        rings.append(ring)
    skin(m, rings, mat)


def lozenge(m, face, t, v, long, tall, mat, out, side):
    """A cut stone lying on a curved surface, on its point."""
    e = 1e-3
    p = Vector(face(t, v))
    along = (Vector(face(t + e, v)) - Vector(face(t - e, v))).normalized()
    up = (Vector(face(t, v + e)) - Vector(face(t, v - e))).normalized()
    normal = up.cross(along)
    if normal.x < 0:
        normal = -normal
    rings = []
    for o, k in ((0, 1), (out - .004, 1), (out, .86)):
        ring = [p + normal * o + q for q in (along * long * k, up * tall * k, along * -long * k, up * -tall * k)]
        rings.append([(q.x * side, q.y, q.z) for q in ring])
    skin(m, rings, mat, smooth=False)


def rail(m, path, wide, tall, mat='gold', across=(1, 0, 0), cut=.012):
    """A square bar with its corners cut, along a path. `wide` lies along `across`; both may be a list to taper it."""
    points, across = [Vector(p) for p in path], Vector(across)
    size = lambda s, i: s[i] if isinstance(s, (list, tuple)) else s
    rings = []
    for i, p in enumerate(points):
        d = (points[min(len(points) - 1, i + 1)] - points[max(0, i - 1)]).normalized()
        up = across.cross(d).normalized()
        a = d.cross(up).normalized()
        w, h = size(wide, i) / 2, size(tall, i) / 2
        if not getattr(m, 'near', True):
            rings.append([p + a * x + up * y for x, y in ((w, -h), (w, h), (-w, h), (-w, -h))])
            continue
        c = min(cut, w * .6, h * .6)
        rings.append([p + a * x + up * y for x, y in (
            (w - c, -h), (w, -h + c), (w, h - c), (w - c, h), (c - w, h), (-w, h - c), (-w, c - h), (c - w, -h))])
    skin(m, rings, mat)


# Where the sternpost forks, as a part of its length, and one of the two horns, as (across, distance from the joint, height).
FORK = .4
HORN = [(0, 2.87, 1.36), (.2, 2.905, 1.44), (.46, 2.935, 1.53), (.74, 2.955, 1.69), (.98, 2.96, 1.96), (1.15, 2.945, 2.32),
        (1.245, 2.9, 2.7), (1.28, 2.79, 3.05), (1.27, 2.61, 3.31), (1.235, 2.4, 3.4), (1.17, 2.22, 3.33)]


# ---- the surface of the hull
def section(v):
    """Half of the hull's cross-section at a joint: a flat floor, a round bilge and an upright side."""
    if v < .7:
        a = v / .7 * math.pi / 2
        return FLOOR + (HALF - .024 - FLOOR) * math.sin(a), .6 * (1 - math.cos(a))
    return HALF - .024, .6 + (v - .7) * (DECK - .6) / .3


def end(points, s, low, high):
    """The side of a bow (s = -1) or stern (s = 1). The planks land on the stem between `low` and `high` along it."""
    def face(t, v):
        x, y = section(v)
        u1, y1 = curve(points, low + (high - low) * v)
        x += (.075 - x) * t ** (2.9 + .9 * v)
        y += (y1 - y) * t ** (5 - 2.8 * v ** .7)
        return x, y, s * (t * u1 - 4.5 * STUD + G * (1 - t))
    return face


def across_deck(face, t):
    """Where the side crosses the level of the deck: half its breadth and how far along."""
    lo, hi = 0, 1
    for _ in range(24):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if face(t, mid)[1] < DECK - .001 else (lo, mid)
    x, _, z = face(t, hi)
    return x, z


def sockets(m, xs, zs, depth):
    """Round tubes between the studs that a piece below would have in these columns and rows."""
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(zs, zs[1:]):
            m.tube(STUD * .407, STUD * .3, .004, depth, 6, matrix=at((a + b) / 2, 0, (c + d) / 2))


def joint(m, z, s, D, stud):
    """The flat end where another section goes on. `s` is the way it faces. Studs on one, sockets on the other."""
    out = [section(v / 12) for v in range(13)]
    out = [(x - .03, y + (.012 if i == 0 else 0)) for i, (x, y) in enumerate(out)][:-1] + [(HALF - .054, DECK - .02)]
    deep = .012 if stud else .078
    flat(m, [(x, y) for x, y in out] + [(-x, y) for x, y in reversed(out)], *sorted((z - s * deep, z - s * (deep + .05))), 'dark', 0)
    if stud:
        for x in (-2.5, -1.5, -.5, .5, 1.5, 2.5):
            for y in (1.5, 4.5):
                m.stud(0, 0, 0, 8 if D else 6, matrix=at(x * STUD, y * PLATE, z - s * .012) @ rot('X', 90 * s))
                if D:
                    m.cyl(STUD * .4, 0, .012, 8, 'gold', .003, at(x * STUD, y * PLATE, z - s * .012) @ rot('X', 90 * s), bottom=False)
        return
    for x in (-2.5, -1.5, -.5, .5, 1.5, 2.5):
        for y in (1.5, 4.5):
            m.tube(STUD * .42, STUD * .31, 0, .076, 8 if D else 6, matrix=at(x * STUD, y * PLATE, z - s * .001) @ rot('X', -90 * s))


def planking(m, face, D, parts, inlays, steps):
    """Both sides. `parts` says where the boards of a course are joined, as places along the hull."""
    for side in (-1, 1):
        for i, (a, b) in enumerate(zip(LAPS, LAPS[1:])):
            cuts = parts[i % len(parts)] if D else (0, 1)
            for t0, t1 in zip(cuts, cuts[1:]):
                patch(m, face, t0 + .0008, t1 - .0008, max(1, round(steps * (t1 - t0))), a, b, side=side, lap=.013 if D else 0)
        patch(m, face, 0, 1, steps, *STRAKE, 'gold', .022, .03, side=side, cut=.01)
        patch(m, face, 0, 1, steps, *BAND, 'enamel', .004, .04, side=side)
        patch(m, face, 0, 1, steps, *EDGE, out=.022, thick=.06, side=side)
        # The band's inlays: pale lozenges with gold hearts between gold bars.
        for i in range(inlays):
            t, (a, b) = (i + .5) / inlays, BAND
            c, tall = (a + b) / 2, .062
            if i % 2:
                gap, w = (b - a) * .14, .1 / inlays
                patch(m, face, t - w, t + w, 1, a + gap, b - gap, 'gold', .014, .01, side=side, cut=.005)
                continue
            lozenge(m, face, t, c, .072, tall, 'panel', .014, side)
            lozenge(m, face, t, c, .036, tall * .5, 'gold', .024, side)


def barque_hull(m, d, D):
    long = d['d'] * STUD / 2 - G
    face = lambda t, v: (*section(v), long - 2 * long * t)
    planking(m, face, D, ((0, .36, 1), (0, .68, 1), (0, .22, .8, 1)), 16, 1)
    deep = .2
    m.box(-FLOOR, FLOOR, 0, DECK - .1, -long + .02, long - .13, hollow=deep if D else 0, seg=1, bevel=BEVEL if D else 0)
    if D:
        sockets(m, [(i - 2.5) * STUD for i in range(6)], [(i - 3.5) * STUD for i in range(8)], deep)
    m.box(-HALF + .05, HALF - .05, DECK - .12, DECK, -long, long, seg=1)
    # A gold keel strip under each side of the floor.
    for s in (-1, 1):
        m.box(s * (FLOOR + .012) - .02, s * (FLOOR + .012) + .02, .0, .03, -long, long, 'gold', .006 if D else 0, seg=1)
    joint(m, -long, -1, D, True)
    joint(m, long, 1, D, False)
    studs(m, d, 10 if D else 5)


# ---- the bow and the stern
def petals(m, T, r, D, mats, n, reach, lift, wide):
    """A ring of pointed petals that open outwards from a stalk along +y."""
    for i in range(n):
        R = T @ rot('Y', i * 360 / n)
        rings = []
        for f, w in ((0, .7), (.3, 1.1), (.65, 1), (.88, .5), (1, .08)) if D else ((0, .6), (.5, 1), (1, .12)):
            a = f * math.pi * .5
            x, y, hw = r + reach * (1 - math.cos(a)) * 1.0, lift * math.sin(a), wide * w
            k = .012 * (1.3 - f)
            rings.append([(x, y, -hw), (x + k * 2, y - k, 0), (x, y, hw), (x - k, y + k, 0)])
        skin(m, rings, mats[i % len(mats)], R)


def lotus(m, T, size, D, open_):
    """The flower on a stem: a gold cup, two rings of petals and a bright heart."""
    n = 14 if D else 7
    s = size
    m.lathe([(0, -.06 * s), (.62 * s, -.06 * s), (.7 * s, 0), (.62 * s, .08 * s), (.5 * s, .12 * s), (.5 * s, .2 * s), (.78 * s, .42 * s),
             (.86 * s, .5 * s), (.8 * s, .56 * s), (0, .56 * s)], n, 'gold', T)
    U = T @ at(0, .44 * s, 0)
    petals(m, U, .62 * s, D, ('enamel', 'plastic'), 10 if D else 6, .7 * s * open_, 1.15 * s, .25 * s)
    if D:
        petals(m, U @ rot('Y', 18), .5 * s, D, ('gold',), 10, .34 * s * open_, 1.4 * s, .19 * s)
    m.lathe([(.42 * s, .5 * s), (.56 * s, .85 * s), (.5 * s, 1.2 * s), (.3 * s, 1.55 * s), (0, 1.75 * s)], n, 'panel', T)
    m.ball(.17 * s, 'glow', T @ at(0, 1.74 * s, 0), 10 if D else 6, 6 if D else 4)


def stem(m, points, s, D, flower, open_, bands, to=1):
    """The timber at the end of the hull. It rises, curls over and ends in a flower, or stops short where it forks."""
    n = round((34 if D else 13) * to)
    where = lambda f: (lambda q: Vector((0, q[1], s * (q[0] - 4.5 * STUD))))(curve(points, f * to))
    line = [where(i / n) for i in range(n + 1)]
    thin = [.22 - .1 * max(0, to * i / n - .35) / .65 for i in range(n + 1)]
    deep = [.25 - .1 * max(0, to * i / n - .3) / .7 for i in range(n + 1)]
    rail(m, line, thin, deep, 'plastic', cut=.022)

    def off(f, o):
        q, e = where(f), .004
        d = (where(min(1, f + e)) - where(max(0, f - e))).normalized()
        return q + Vector((0, d.z, -d.y)) * (o * -s)
    # A gold cutwater down the outside, and a run of inlays on the inside where the deck looks at it.
    k = round((30 if D else 12) * to)
    rail(m, [off(.06 + .92 * i / k, .118 - .045 * max(0, i / k - .3)) for i in range(k + 1)],
         [.1 - .04 * i / k for i in range(k + 1)], .045, 'gold')
    for i, f in enumerate(bands):
        width = .22 - .1 * max(0, f - .35) / .65 + .045
        depth = .25 - .1 * max(0, f - .3) / .7 + .055
        for o, w, mat in ((0, .034, 'enamel'), (-.026, .014, 'gold'), (.026, .014, 'gold')):
            q, e = where(f), .004
            d = (where(min(1, f + e)) - where(max(0, f - e))).normalized()
            g = .012 if mat == 'gold' else 0
            rail(m, [q + d * (o - w), q + d * (o + w)], width + g, depth + g, mat, cut=.018)
    if not flower:
        return
    d = (where(1) - where(.985)).normalized()
    m_ = Matrix.Translation(where(1)) @ Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4()
    lotus(m, m_, flower, D, open_)


def horn(m, side, s, D):
    """One arm of the fork: out from the post, up, and round to a flower that looks at the other's."""
    n = 30 if D else 9
    line = []
    for i in range(n + 1):
        f = i / n * (len(HORN) - 1)
        j = min(int(f), len(HORN) - 2)
        p = [Vector(HORN[max(0, min(len(HORN) - 1, j + o))]) for o in (-1, 0, 1, 2)]
        k = f - j
        q = .5 * (2 * p[1] + (p[2] - p[0]) * k + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * k ** 2 + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * k ** 3)
        line.append(Vector((q.x * side, q.z, s * (q.y - 4.5 * STUD))))
    # A frame that is carried along the line without twisting. `out` starts under the arm and stays on its outside.
    frames, out = [], Vector((0, -1, 0))
    for i, p in enumerate(line):
        d = (line[min(n, i + 1)] - line[max(0, i - 1)]).normalized()
        out = (out - d * out.dot(d)).normalized()
        frames.append((p, d, out, d.cross(out)))

    def bar(a, b, wide, deep, mat, off=0, cut=.018):
        """Along the arm between two parts of its length. The sizes are given by how far along it is."""
        rings = []
        for i in range(round(a * n), round(b * n) + 1):
            p, _, o, w = frames[i]
            x, y = wide(i / n) / 2, deep(i / n) / 2
            c = min(cut, x * .6, y * .6)
            corners = ((x - c, -y), (x, c - y), (x, y - c), (x - c, y), (c - x, y), (-x, y - c), (-x, c - y), (c - x, -y)) if D else ((x, -y), (x, y), (-x, y), (-x, -y))
            rings.append([p + w * u + o * (v + (off(i / n) if off else 0)) for u, v in corners])
        skin(m, rings, mat)
    wide = lambda f: .23 - .11 * f
    deep = lambda f: .27 - .14 * f
    bar(0, 1, wide, deep, 'plastic')
    bar(.04, .98, lambda f: .075 - .03 * f, lambda f: .04, 'gold', lambda f: deep(f) / 2, .012)
    bar(.12, .9, lambda f: .06 - .025 * f, lambda f: .018, 'enamel', lambda f: -deep(f) / 2, .004)
    for f in (.2, .34, .48, .62, .76, .9):
        i = round(f * n)
        p, d, o, w = frames[i]
        for a, h, mat, g in ((0, .032, 'enamel', .045), (-.026, .014, 'gold', .058), (.026, .014, 'gold', .058)):
            rail(m, [p + d * (a - h), p + d * (a + h)], wide(i / n) + g, deep(i / n) + g, mat, across=w, cut=.016)
    p, d, _, _ = frames[-1]
    lotus(m, Matrix.Translation(p) @ Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4(), .165, D, .8)


def fork(m, s, D):
    """The post ends in two arms, with a sun over the place where they part."""
    for side in (-1, 1):
        horn(m, side, s, D)
    n = 20 if D else 9
    for face in (-1, 1):
        T = at(0, 1.4, s * (2.875 - 4.5 * STUD) + face * .105) @ rot('X', 90 * face)
        m.cyl(.135, -.03, .03, n, 'gold', .01, T)
        m.cyl(.1, .02, .04, n, 'enamel', .007, T)
        for i in range(12):
            m.box(.05, .088, .035, .047, -.009, .009, 'panel' if i % 2 else 'gold', 0, matrix=T @ rot('Y', i * 30))
        m.cyl(.05, .03, .058, 14 if D else 7, 'glow', .008, T)


def eye(m, face, t, v, side, D):
    """A sun roundel on the side of the bow."""
    e = 1e-3
    p = Vector(face(t, v))
    normal = (Vector(face(t, v + e)) - p).cross(Vector(face(t + e, v)) - p).normalized()
    if normal.x < 0:
        normal = -normal
    p.x *= side
    normal.x *= side
    T = Matrix.Translation(p) @ Vector((0, 1, 0)).rotation_difference(normal).to_matrix().to_4x4()
    n = 18 if D else 8
    m.cyl(.135, -.02, .04, n, 'gold', .01, T)
    m.cyl(.1, .03, .046, n, 'enamel', .004, T)
    m.cyl(.062, .04, .06, n, 'gold', .008, T)
    m.cyl(.04, .05, .068, n, 'glow', .008, T)
    for i in range(8):
        m.box(.066, .094, .044, .054, -.011, .011, 'panel', .003 if D else 0, seg=1, matrix=T @ rot('Y', i * 45))


def hull_end(m, d, D, points, s, low, high, flower, open_, bands, to=1):
    face = end(points, s, low, high)
    steps = 12 if D else 5
    planking(m, face, D, ((0, .42, 1), (0, .3, .72, 1), (0, .55, 1)), 18, steps)
    # The floor between the two lowest planks.
    k = 12 if D else 5
    floor = [face(i / k, 0) for i in range(k + 1)]
    skin(m, [[(-x, y + .004, z), (x, y + .004, z), (x, y + .06, z), (-x, y + .06, z)] for x, y, z in floor])
    joint_z = -s * (4.5 * STUD - G)
    row = lambda i: joint_z + s * (i + .5) * STUD
    # Sockets under the after rows, in two steps as the floor narrows.
    for wide, a, b in ((3, .13 if s < 0 else .02, 2), (2, 2, 4)):
        z0, z1 = sorted((joint_z + s * a * (STUD if a >= 1 else 1), joint_z + s * b * STUD))
        m.box(-wide * STUD, wide * STUD, 0, .3, z0, z1, hollow=.2 if D else 0, bevel=BEVEL if D else 0, seg=1)
        if D:
            sockets(m, [(i - wide + .5) * STUD for i in range(2 * wide)], [row(i) for i in range(int(a), b)], .2)
    joint(m, joint_z, -s, D, s > 0)
    # The deck, cut to the shape of the hull.
    edge = [across_deck(face, i / steps) for i in range(steps + 1)]
    outline = [(z, max(.02, x - .035)) for x, z in edge] + [(z, -max(.02, x - .035)) for x, z in reversed(edge)]
    m.prism(outline, DECK - .045, DECK, 'plastic', .004 if D else 0, seg=1, matrix=rot('Z', 90))
    # Gold rails along the top of the sides, that meet at the stem.
    for side in (-1, 1):
        top = [Vector(face(i / steps, 1)) for i in range(steps + 1)]
        path = [Vector(((p.x - .021) * side, p.y - .021 + .035 * min(1, i / steps * 3), p.z + (s * .008 if i == 0 else 0))) for i, p in enumerate(top)]
        rail(m, path, .085, .042, 'gold')
    # An inlaid panel on the deck where it narrows, pointing to the tip.
    tip = [across_deck(face, t) for t in (.79, .85, .9, .94)]
    for grow, y, mat in ((-.09, .012, 'gold'), (-.125, .018, 'enamel')):
        a = [(z, max(.01, x + grow)) for x, z in tip]
        a[0] = (a[0][0] + s * (.035 if mat == 'enamel' else 0), a[0][1])
        m.prism(a + [(z, -x) for z, x in reversed(a)], DECK - .01, DECK + y, mat, 0, matrix=rot('Z', 90))
    x, z = tip[1]
    m.cyl(.085, DECK, DECK + .032, 16 if D else 8, 'gold', .008, at(0, 0, z))
    m.cyl(.05, DECK + .02, DECK + .045, 12 if D else 6, 'glow', .01, at(0, 0, z))
    stem(m, points, s, D, flower, open_, bands, to)
    studs(m, dict(d, connectors=[c for c in d['connectors'] if c['dir'][1] > .5]), 10 if D else 5)
    return face


def barque_bow(m, d, D):
    face = hull_end(m, d, D, PROW, -1, .15, .545, .2, .75, (.6, .72, .84, .95))
    for side in (-1, 1):
        eye(m, face, .72, .45, side, D)


def barque_stern(m, d, D):
    hull_end(m, d, D, POST, 1, .11, .39, 0, 0, (), FORK)
    fork(m, 1, D)
