"""What the pieces of the Windhover share: the curves of its hull and its wings, and plates and feathers laid on them.

The whole aircraft is drawn in one place, in meters, with its nose to -z and y up from the keel. `x` and `z` in the tables
are in studs. Each piece is a window on that drawing, moved to where the piece stands in the build (the numbers of
`PLACES`). The solid shapes in src/core/catalog/windhover.ts follow the same tables.
"""
from parts_barque import flat, rail
from parts_barque_dress import cloth
from parts_ironclad_shapes import OUT, line, mix, ring, rivets, smooth, tuber
from parts_shared import *
from mold import loft, sweep
from mold import shell as skin

# Where the middle of a piece's foot is in the aircraft: studs across, plates up, studs aft.
PLACES = dict(
    prow=(0, 0, -14.5), cockpit=(0, 0, -6.5), waist=(0, 0, 1), stern=(0, 0, 10),
    wing=(5, 1, 0), outer=(14, 5, .5), tip=(19.5, 7, 4), tail=(0, 8, 15),
)


def spline(points, x):
    """A smooth curve through a list of (x, value), as straight as it can be at the ends."""
    n = len(points)
    if x <= points[0][0]:
        return points[0][1]
    if x >= points[-1][0]:
        return points[-1][1]
    i = max(k for k in range(n - 1) if points[k][0] <= x)
    slope = lambda a, b: (points[b][1] - points[a][1]) / (points[b][0] - points[a][0])

    def at_(k):
        if k == 0 or k == n - 1:
            return slope(0, 1) if k == 0 else slope(n - 2, n - 1)
        a, b = slope(k - 1, k), slope(k, k + 1)
        if a * b <= 0:
            return 0
        return 2 * a * b / (a + b)
    (x0, y0), (x1, y1) = points[i], points[i + 1]
    h = x1 - x0
    t = (x - x0) / h
    return ((1 + 2 * t) * (1 - t) ** 2 * y0 + t * (1 - t) ** 2 * h * at_(i)
            + t * t * (3 - 2 * t) * y1 + t * t * (t - 1) * h * at_(i + 1))


# ---- the hull
#       z, half its breadth, its keel and its back
HULL = [(-18.98, .022, .40, .47), (-18.6, .075, .415, .60), (-18, .14, .43, .745), (-17, .232, .385, .91), (-15.5, .345, .285, 1.07),
        (-13.5, .455, .17, 1.19), (-10, .588, .05, 1.315), (-6.5, .665, .004, 1.375), (-3, .69, .004, 1.4), (1, .69, .004, 1.4),
        (5, .648, .03, 1.36), (8, .545, .14, 1.255), (10, .45, .265, 1.15), (12, .35, .42, 1.06), (14, .235, .6, .985), (14.98, .16, .7, .95)]
FULL = 2.45  # 2 is an oval, more is squarer


def section(z):
    return [spline([(h[0], h[k]) for h in HULL], z) for k in (1, 2, 3)]


def hull(z, w):
    """A point of the hull's right side: `z` in studs, `w` from the keel (0) round to the back (1)."""
    half, low, high = section(z)
    a = math.pi * w
    s, c = math.sin(a), -math.cos(a)
    e = 2 / FULL
    return Vector((half * max(0, s) ** e, (low + high) / 2 + (high - low) / 2 * math.copysign(abs(c) ** e, c), z * STUD))


# ---- the wings, on the right side: (x, z of the leading edge, z of the trailing edge, height, thickness)
WING = [(2, -3, 4.9, .5, .4), (3.5, -3.55, 4.4, .565, .37), (5.5, -4.25, 3.4, .74, .32), (8, -4.75, 2.6, .945, .26),
        (9.5, -4.6, 2.3, .985, .24), (11, -3.95, 2.45, 1.0, .22), (13, -2.7, 3.0, 1.075, .185), (15, -1.05, 3.75, 1.16, .145),
        (17, .85, 4.6, 1.255, .1), (18.5, 2.3, 5.2, 1.33, .07)]


def rib(x):
    return [spline([(w[0], w[k]) for w in WING], x) for k in (1, 2, 3, 4)]


def wing(x, c, up):
    """A point of a wing's skin. `c` runs from the leading edge (0) to the trailing edge (1) and on past it; `up` is 1 or -1."""
    a, b, y, thick = rib(x)
    k = max(0, min(1, c))
    half = 5 * thick * (.2969 * math.sqrt(k) - .126 * k - .3516 * k * k + .2843 * k ** 3 - .1036 * k ** 4)
    bend = .085 * (b - a) * STUD * (k * (1 - k) - .11)
    return Vector((x * STUD, y + bend + half * (1.08 if up > 0 else -.92) - .09 * max(0, c - .55) ** 2, mix(a, b, c) * STUD))


# ---- plates
def normal(face, t, v, ref):
    e = 2e-3
    a = Vector(face(t + e, v)) - Vector(face(t - e, v))
    b = Vector(face(t, v + e)) - Vector(face(t, v - e))
    n = a.cross(b)
    if n.length < 1e-10:
        return ref.normalized()
    n.normalize()
    return n if n.dot(ref) > 0 else -n


def stops(a, b, n, cut):
    """Where a plate is drawn across: at its edges, just inside them, and evenly between."""
    if not cut:
        return [a + (b - a) * i / n for i in range(n + 1)]
    k = min(.3, cut) * (b - a)
    return [a, a + k] + [a + (b - a) * i / n for i in range(1, n)] + [b - k, b]


def plate(m, face, t, v, nt, nv, mat='plastic', out=.012, thick=.03, cut=.006, gap=.004, side=1, ref=None, lift=None):
    """A beveled plate on any surface `face(t, v)`, between two values of each. `ref(p)` says which way is out.
    `gap` leaves a dark seam all around it, and `lift(i, j)` raises it as a part of the way along and across."""
    near = getattr(m, 'near', True)
    mid = Vector(face((t[0] + t[1]) / 2, (v[0] + v[1]) / 2))
    out_of = ref or (lambda p: Vector((1, 0, 0)))
    long = max(1e-4, sum((Vector(face(mix(*t, (i + 1) / 4), sum(v) / 2)) - Vector(face(mix(*t, i / 4), sum(v) / 2))).length for i in range(4)))
    wide = max(1e-4, sum((Vector(face(sum(t) / 2, mix(*v, (i + 1) / 4))) - Vector(face(sum(t) / 2, mix(*v, i / 4)))).length for i in range(4)))
    if near and gap:
        a, b = gap / long * (t[1] - t[0]), gap / wide * (v[1] - v[0])
        t, v = (t[0] + a, t[1] - a), (v[0] + b, v[1] - b)
    cut = cut if near else 0
    ts, vs = stops(*t, nt, cut and cut / long), stops(*v, nv, cut and cut / wide)
    b = bmesh.new()
    grid = []
    for i, a in enumerate(ts):
        row = []
        for j, c in enumerate(vs):
            p = Vector(face(a, c))
            n = normal(face, a, c, out_of(p))
            edge = cut and (i in (0, len(ts) - 1) or j in (0, len(vs) - 1))
            o = out - (cut if edge else 0) + (lift((a - t[0]) / (t[1] - t[0]), (c - v[0]) / (v[1] - v[0])) if lift else 0)
            row.append((p + n * o, p - n * thick))
        grid.append(row)
    flip = lambda p: (p.x * side, p.y, p.z)
    top = [[b.verts.new(flip(p)) for p, _ in row] for row in grid]
    center = normal(face, sum(t) / 2, sum(v) / 2, out_of(mid))
    center.x *= side

    def quad(a, want=None):
        try:
            f = b.faces.new(a)
        except ValueError:
            return
        f.normal_update()
        if want is not None and f.normal.dot(want) < 0:
            f.normal_flip()
    for i in range(len(ts) - 1):
        for j in range(len(vs) - 1):
            n = normal(face, (ts[i] + ts[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2, out_of(mid))
            n = Vector((n.x * side, n.y, n.z))
            quad([top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1]], n)
    if near and thick:
        loop = [(i, 0) for i in range(len(ts))] + [(len(ts) - 1, j) for j in range(1, len(vs))] \
            + [(i, len(vs) - 1) for i in range(len(ts) - 2, -1, -1)] + [(0, j) for j in range(len(vs) - 2, 0, -1)]
        low = {k: b.verts.new(flip(grid[k[0]][k[1]][1])) for k in loop}
        heart = Vector(flip(mid))
        for p, q in zip(loop, loop[1:] + loop[:1]):
            u, w = top[p[0]][p[1]], top[q[0]][q[1]]
            quad([u, w, low[q], low[p]], (u.co + w.co) / 2 - heart)
    m.add(b, mat)


def from_axis(p):
    """Out of the hull, from the line along its middle."""
    half, low, high = section(p.z / STUD)
    return Vector((p.x + 1e-4, (p.y - (low + high) / 2) * (half / max(.02, (high - low) / 2)), 0))


UPWARD, DOWNWARD = (lambda p: Vector((0, 1, 0))), (lambda p: Vector((0, -1, 0)))


def places(face, spots, ref, out=.012, side=1):
    """Matrices with y pointing out of a surface, for rivets."""
    all_ = []
    for t, v in spots:
        p = Vector(face(t, v))
        n = normal(face, t, v, ref(p))
        p = p + n * out
        p.x *= side
        n = Vector((n.x * side, n.y, n.z))
        all_.append(Matrix.Translation(p) @ Vector((0, 1, 0)).rotation_difference(n).to_matrix().to_4x4())
    return all_


# ---- feathers
def feather(m, spine, wide, bands, under, D, thick=.02, crown=.02, tilt=0, quill='gold', rows=None, sharp=.55, fine=False):
    """A feather of metal, with a ridge down its middle and a brass quill in it.
    `spine(u)` gives (point, across, up) along it, `wide(u)` half its breadth, and `bands` is a list of (from, to, finish) along
    the top. `under` is the same for the other face. `tilt` lifts one edge over the next feather. `sharp` is how much of its
    length its rounded end takes, and a `fine` one has a thin quill that only shows toward its end."""
    cols = (-1, -.45, .45, 1) if fine and D else (-1, -.55, 0, .55, 1) if D else (-1, 0, 1)
    cuts = sorted({0, 1, *[a for l in (bands, under) for a, _, _ in l]})
    n = rows or (9 if D else 3)
    us = sorted({round(u, 4) for u in [i / n for i in range(n + 1)] + cuts + ([.93, .965, .987] if D else [.95])})
    b = [bmesh.new(), bmesh.new()]

    def half(u):
        k = max(0, (u - (1 - sharp)) / sharp)
        return wide(u) * max(.13, math.sqrt(max(0, 1 - k ** 2.6)))

    def at_(u, c, face):
        p, across, up = spine(u)
        w = half(u)
        o = crown * (1 - c * c) * min(1, w / .05, (1 - u) * 7 + .1) + tilt * c + (thick / 2 if face == 0 else -thick / 2) * (1 if abs(c) < 1 and u < 1 else .4)
        return p + across * (w * c) + up * o
    pick = lambda list_, u: next((q for a, e, q in list_ if a <= u < e), list_[-1][2])
    for face, list_ in enumerate((bands, under)):
        meshes = {}
        for u0, u1 in zip(us, us[1:]):
            mat = pick(list_, (u0 + u1) / 2)
            bm = meshes.setdefault(mat, (bmesh.new(), {}))
            for c0, c1 in zip(cols, cols[1:]):
                vs = []
                for u, c in ((u0, c0), (u1, c0), (u1, c1), (u0, c1)):
                    key = (u, c)
                    if key not in bm[1]:
                        bm[1][key] = bm[0].verts.new(at_(u, c, face))
                    vs.append(bm[1][key])
                f = bm[0].faces.new(vs)
                f.normal_update()
                up = spine((u0 + u1) / 2)[2] * (1 if face == 0 else -1)
                if f.normal.dot(up) < 0:
                    f.normal_flip()
        for mat, (bm, _) in meshes.items():
            m.add(bm, mat)
    # Its edge, all around.
    e = bmesh.new()
    rim = [(u, -1) for u in us] + [(1, c) for c in cols[1:-1]] + [(u, 1) for u in reversed(us)] + [(0, c) for c in reversed(cols[1:-1])]
    hi, lo = [[e.verts.new(at_(u, c, k)) for u, c in rim] for k in (0, 1)]
    heart = spine(.5)[0]
    for i in range(len(rim)):
        j = (i + 1) % len(rim)
        if (hi[i].co - hi[j].co).length < 1e-6:
            continue
        f = e.faces.new((hi[i], hi[j], lo[j], lo[i]))
        f.normal_update()
        if f.normal.dot((hi[i].co + hi[j].co) / 2 - spine(max(.02, min(.9, (rim[i][0] + rim[j][0]) / 2)))[0]) < 0:
            f.normal_flip()
    m.add(e, pick(bands, .5))
    if quill and D:
        path, n = [], 3 if fine else 6
        for i in range(n + 1):
            u = mix(.42, .9, i / n) if fine else .02 + .86 * i / n
            p, _, up = spine(u)
            path.append(p + up * (crown + thick / 2 + .002))
        tuber(m, path, [(.0045 if fine else .0125) * (1 - .75 * i / n) + (.0015 if fine else .003) for i in range(n + 1)], quill, 4 if fine else 5)


def heart(x, z):
    """The middle of a wing's thickness over a place, or the nearest that is within it."""
    a, b = rib(x)[:2]
    c = max(.03, min(.9, (z / STUD - a) / (b - a)))
    p, q = wing(x, c, 1), wing(x, c, -1)
    return Vector((x * STUD, (p.y + q.y) / 2, p.z))


def boss(m, x, y, z, w, l, D, up=1):
    """A seat for studs or sockets on a curved skin: its brass face lies at `y`, on a fairing that spreads as it goes
    into the wing."""
    w, l = w / 2, l / 2
    m.box(x - w, x + w, *sorted((y, y - up * .022)), z - l, z + l, 'gold', .008 if D else 0, seg=1)
    k = min(w, l) * .5
    corners = [(-w, -l + k), (-w + k, -l), (w - k, -l), (w, -l + k), (w, l - k), (w - k, l), (-w + k, l), (-w, l - k)]
    rings = []
    for f, out in ((0, .0), (.25, .012), (1, .06)):
        ring_ = []
        for p, q in corners:
            px, pz = x + p + math.copysign(out, p), z + q + math.copysign(out * 2, q)
            low = heart(px / STUD, pz)
            ring_.append(low if f == 1 else (px, mix(y - up * .02, low.y, f), pz))
        rings.append(ring_)
    skin(m, rings, 'plastic' if up > 0 else 'panel')


def side_studs(m, d, D):
    """The studs of a piece, whichever way they face, and rings for its sockets in a side."""
    n = 10 if D else 5
    for c in d['connectors']:
        q = Vector((0, 1, 0)).rotation_difference(Vector(c['dir'])).to_matrix().to_4x4()
        T = at(*c['pos']) @ q
        if abs(c['dir'][1]) > .5:
            if c['type'] == 'stud':
                m.stud(0, 0, 0, n if D else 5, matrix=T)
        elif not D:
            continue
        # In a side they are pins, so that none of them shows around the edge of a thin wing.
        elif c['type'] == 'stud':
            m.cyl(.034, -.01, .045, 7, 'gold', .006, T)
        else:
            m.tube(.05, .037, -.05, .001, 7, 'gold', T)


def place(name, side=1):
    """The matrix that moves the drawing of the aircraft to a piece's own middle."""
    x, y, z = PLACES[name]
    return at(-x * STUD * side, -y * PLATE, -z * STUD)


class Moved(Mesh):
    """Draws into another mesh, moved. With `mirror` the drawing of the right side becomes the left one."""

    def __init__(self, m, T, mirror=False):
        from parts_barque_trim import lighten
        self.m, self.mirror = m, mirror
        self.T = T @ Matrix.Diagonal((-1, 1, 1, 1)) if mirror else T
        self.tint = m.tint
        lighten(self, getattr(m, 'near', True))

    def add(self, part, mat='plastic', matrix=None, smooth=True):
        part.transform(self.T if matrix is None else self.T @ matrix)
        if self.mirror:
            bmesh.ops.reverse_faces(part, faces=part.faces)
        self.m.add(part, mat, None, smooth)


def sides(m, name):
    """The drawing for the right side of a piece of the hull, and the same for its left."""
    return Moved(m, place(name)), Moved(m, place(name), True)
