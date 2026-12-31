"""Tools for the forged flagship: rivets, armor plates, glowing ports, brass moldings and planks, laid on any curved surface.

A surface is a function `face(t, v)` that gives a point on the ship's right side: `t` runs along it and `v` up it, both from 0 to 1.
"""
from parts_barque import flat, patch, rail
from parts_shared import *
from mold import loft, sweep
from mold import shell as skin

DECK = 18 * PLATE


def smooth(k):
    k = max(0.0, min(1.0, k))
    return k * k * (3 - 2 * k)


def mix(a, b, k):
    return a + (b - a) * k


def line(points, v):
    """A value from a list of (v, value), straight in between."""
    for (a, x), (b, y) in zip(points, points[1:]):
        if v <= b:
            return mix(x, y, 0 if b == a else max(0, (v - a) / (b - a)))
    return points[-1][1]


def spot(face, t, v, side=1):
    """A point of a surface, and a matrix that stands there with y pointing out and z along it."""
    e = 1e-3
    p = Vector(face(t, v))
    along = (Vector(face(min(1, t + e), v)) - Vector(face(max(0, t - e), v))).normalized()
    up = (Vector(face(t, min(1, v + e))) - Vector(face(t, max(0, v - e)))).normalized()
    out = up.cross(along).normalized()
    if out.dot(Vector((1, 0, 0))) < -.02 or (abs(out.x) <= .02 and out.dot(p) < 0):
        out = -out
    q = Vector((p.x * side, p.y, p.z))
    out, up = Vector((out.x * side, out.y, out.z)), Vector((up.x * side, up.y, up.z))
    z = up.cross(out).normalized()  # with y out and x up
    up = out.cross(z).normalized()
    m = Matrix((up, out, z)).transposed().to_4x4()
    return Matrix.Translation(q) @ m


def rivets(m, places, r=.022, h=.013, mat='iron', n=5, domed=False):
    """Many domed heads as one mesh. Each place is a matrix whose y points out. The small ones come to a point, which few can tell from a dome.
    With `domed` they stay flat on top: for the few on a plain plate that somebody stands beside."""
    if not places:
        return
    b = bmesh.new()
    for T in places:
        low = [b.verts.new(T @ Vector((r * math.cos(i / n * math.tau), -.002, r * math.sin(i / n * math.tau)))) for i in range(n)]
        if r < .0225 and not domed:
            tip = b.verts.new(T @ Vector((0, h, 0)))
            for i in range(n):
                b.faces.new((low[(i + 1) % n], low[i], tip))
            continue
        top = [b.verts.new(T @ Vector((r * .58 * math.cos(i / n * math.tau), h, r * .58 * math.sin(i / n * math.tau)))) for i in range(n)]
        for i in range(n):
            j = (i + 1) % n
            b.faces.new((low[j], low[i], top[i], top[j]))
        b.faces.new(top[::-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b, mat)


def row(a, b, n, turn):
    """Matrices along a straight line, for rivets that all face one way."""
    a, b = Vector(a), Vector(b)
    return [Matrix.Translation(a.lerp(b, (i + .5) / n)) @ turn for i in range(n)]


OUT = {'+x': rot('Z', -90), '-x': rot('Z', 90), '+z': rot('X', 90), '-z': rot('X', -90), '+y': Matrix.Identity(4)}


def tongue(m, face, path, side, D, mat='gold', core='ember'):
    """A tongue of flame in relief on a surface: `path` is a list of (t, v, half its height in v), rounded off between."""
    n = 5 if D else 2
    fine = []
    for i in range(len(path) - 1):
        a, b, c, d = [Vector(path[max(0, min(len(path) - 1, i + k))]) for k in (-1, 0, 1, 2)]
        for j in range(n):
            f = j / n
            fine.append(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    fine.append(Vector(path[-1]))

    def ribbon(rows, k, o, mat_):
        rings = []
        for i, (t, v, w) in enumerate(rows):
            w *= k * (1 if k == 1 else .02 + max(0, math.sin(math.pi * i / (len(rows) - 1))) ** .6)
            ring_ = []
            for q, h in ((-1, -.01), (-1, o * .5), (-.55, o), (.55, o), (1, o * .5), (1, -.01)):
                ring_.append(spot(face, t, v + q * w, side) @ Vector((0, h, 0)))
            rings.append(ring_)
        skin(m, rings, mat_)
    ribbon(fine, 1, .09, mat)
    if core:
        a, b = round(len(fine) * .12), round(len(fine) * .8)
        ribbon(fine[a:b], .4, .106, core)


def port(m, T, r, D, hot=True):
    """A round scuttle: a brass ring with bolts about ember glass, and a cross bar."""
    n = 16 if D else 8
    m.lathe([(r * 1.5, -.01), (r * 1.5, .012), (r * 1.36, .03), (r * 1.08, .03), (r, .014)], n, 'gold', T)
    m.lathe([(r, .008), (0, .012)], n, 'ember' if hot else 'glass', T)
    if D:
        for a in (0, 90):
            m.box(-r, r, .012, .024, -r * .1, r * .1, 'iron', 0, matrix=T @ rot('Y', a + 45))
        rivets(m, [T @ rot('Y', i * 60 + 30) @ at(r * 1.27, .028, 0) for i in range(6)], .011, .008, 'gold', 4)


def furnace(m, T, w, h, D, bars=4):
    """An arched furnace mouth in a wall: an iron frame with a brass lip, a bed of ember behind bars and a white-hot heart.
    T stands at the foot of the arch, x across it, y up and z out of the wall."""
    n = 8 if D else 4
    arc = lambda r, y: [(r * math.cos(a), y + r * math.sin(a)) for a in (math.pi * i / n for i in range(n + 1))]
    outline = lambda g: [(-w / 2 - g, -g * .4), (w / 2 + g, -g * .4)] + arc(w / 2 + g, h - w / 2)
    ring(m, outline(.075), outline(.02), -.02, .035, 'iron', T, .008 if D else 0)
    ring(m, outline(.028), outline(-.008), -.02, .052, 'gold', T, .006 if D else 0)
    flat(m, outline(0), -.02, .008, 'ember', 0, T)
    # Coals that lie in the mouth, brighter to the middle.
    flat(m, [(-w * .3, .01), (w * .3, .01), (w * .22, h * .32), (w * .06, h * .45), (-w * .12, h * .36), (-w * .25, h * .24)], 0, .013, 'coals', 0, T)
    for i in range(bars):
        x = (i + .5) / bars * w - w / 2
        top = h - w / 2 + math.sqrt(max(0, (w / 2) ** 2 - x * x)) - .004
        m.box(x - .013, x + .013, 0, top, .014, .038, 'iron', .004 if D else 0, seg=1, matrix=T)
    m.box(-w / 2, w / 2, h * .46, h * .46 + .03, .016, .042, 'iron', .004 if D else 0, seg=1, matrix=T)
    if D:
        k = [q for g in (.05,) for q in [(-w / 2 - g, h * .15), (w / 2 + g, h * .15), (-w / 2 - g, h * .45), (w / 2 + g, h * .45)] + arc(w / 2 + g, h - w / 2)[1:-1:2]]
        rivets(m, [T @ at(x, y, .034) @ OUT['+z'] for x, y in k], .013, .01, 'iron', 4)


def ring(m, outer, inner, z0, z1, mat, T, cut=0):
    """A flat frame between two outlines of as many points, its front edges cut."""
    rows = []
    for a, b in zip(outer + outer[:1], inner + inner[:1]):
        A, B = Vector((*a, 0)), Vector((*b, 0))
        d = (B - A).normalized() * cut
        q = [A + Vector((0, 0, z0)), A + Vector((0, 0, z1 - cut))] + ([A + d + Vector((0, 0, z1)), B - d + Vector((0, 0, z1))] if cut else []) + [B + Vector((0, 0, z1 - cut)), B + Vector((0, 0, z0))]
        rows.append([T @ v for v in q])
    b = bmesh.new()
    vs = [[b.verts.new(v) for v in r] for r in rows[:-1]]
    n = len(vs)
    for i in range(n):
        for k in range(len(vs[0]) - 1):
            b.faces.new((vs[i][k], vs[(i + 1) % n][k], vs[(i + 1) % n][k + 1], vs[i][k + 1]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    # The front has to face out along +z.
    front = max(b.faces, key=lambda f: abs((T.inverted().to_3x3() @ f.normal).z))
    if (T.inverted().to_3x3() @ front.normal).z < 0:
        bmesh.ops.reverse_faces(b, faces=b.faces)
    m.add(b, mat)


def tuber(m, path, r, mat='gold', seg=7):
    """A pipe through some points. `r` may be a list, to taper it."""
    size = lambda i: r[i] if isinstance(r, (list, tuple)) else r
    sweep(m, [(*p, size(i)) for i, p in enumerate(path)], mat, seg=seg)


def planks(m, x0, x1, z0, z1, D, y=DECK, wide=STUD / 2, ends=None, breaks=(.38, .72, .2, .58)):
    """Timber boards that run fore and aft over dark seams. `ends(x)` gives where a board at x starts and stops, where the deck narrows."""
    n = max(1, round((x1 - x0) / wide))
    w = (x1 - x0) / n
    nails = []
    for i in range(n):
        a, b = x0 + i * w, x0 + (i + 1) * w
        lo, hi = ends(max(abs(a), abs(b))) if ends else (z0, z1)
        lo, hi = max(lo, z0), min(hi, z1)
        if hi - lo < .1:
            continue
        cut = lo + (hi - lo) * breaks[i % len(breaks)]
        # Where the deck narrows, a board is cut slantwise along its edge.
        far = ends(min(abs(a), abs(b))) if ends else (z0, z1)
        far = max(far[0], z0), min(far[1], z1)
        inner = -1 if abs(a) < abs(b) else 1
        for p, q in ((lo, cut), (cut, hi)) if D and hi - lo > .8 else ((lo, hi),):
            u, w_ = a + .004, b - .004
            pa, pb = (far[0] if inner < 0 else p, p if inner < 0 else far[0]) if p == lo else (p, p)
            qa, qb = (far[1] if inner < 0 else q, q if inner < 0 else far[1]) if q == hi else (q, q)
            m.prism([(pa + .004, -u), (pb + .004, -w_), (qb - .004, -w_), (qa - .004, -u)], y - .03, y + .008, 'timber', 0, matrix=rot('Z', 90))
            if D:
                nails += [at((a + b) / 2, y + .006, z) for z in (p + .04, q - .04)]
    rivets(m, nails, .011, .004, 'gold', 4)
