"""For recipes that need more than being carried over as they are: things that keep their shape on a body that bends the rest, and
shapes cut like the figure itself, in its flats. fitting.py says how clothes get from the dummy to the figure.
"""
from contextlib import contextmanager
from wardrobe_shapes import *
from figure_body import WIDTH, DEPTH, FLAT as FLAT_FRONT, SIDE, between
from figure_shapes import OCTAGON, facet, skin

# The outline of the chest, seen from above.
CUT = [
    (FLAT_FRONT, -1), (1, -SIDE), (1, SIDE), (FLAT_FRONT, 1), (-FLAT_FRONT, 1), (-1, SIDE), (-1, -SIDE), (-FLAT_FRONT, -1),
]


@contextmanager
def stiff(m):
    """What is drawn within keeps its shape, and is placed on the figure and not on the dummy."""
    was, m.carry = m.carry, None
    try:
        yield
    finally:
        m.carry = was


def seat(m, F, out='z', e=.02):
    """The frame on the figure for a stiff thing that stands at the frame F on the dummy, flat on whatever is there. `out` is the
    axis of F that points away from the body."""
    p = lambda *v: m.carry(F @ Vector(v))
    x = (p(e, 0, 0) - p(-e, 0, 0)).normalized()
    v = p(0, 0, e) - p(0, 0, -e) if out == 'y' else p(0, e, 0) - p(0, -e, 0)
    v = (v - x * x.dot(v)).normalized()
    y, z = (v.cross(x), v) if out == 'y' else (v, x.cross(v))
    M = Matrix((x, y, z)).transposed().to_4x4()
    M.translation = p(0, 0, 0)
    return M


def coil(m, path, out, up, seg=10, mat='plastic'):
    """A closed roll of cloth along a ring of points: how thick it is sideways and upright."""
    n = len(path)
    b = bmesh.new()
    rings = []
    for i, p in enumerate(path):
        along = (path[(i + 1) % n] - path[i - 1]).normalized()
        side = along.cross(Vector((0, 1, 0))).normalized()
        top = side.cross(along)
        rings.append([
            b.verts.new(p + side * math.cos(k / seg * math.tau) * out + top * math.sin(k / seg * math.tau) * up)
            for k in range(seg)
        ])
    for p, q in zip(rings, rings[1:] + rings[:1]):
        for k in range(seg):
            j = (k + 1) % seg
            b.faces.new((p[k], p[j], q[j], q[k]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b, mat)


def oval(w, d, y, dip=0, n=48, square=3.2):
    """A ring of points around the collar, `dip` lower in front than behind."""
    out = []
    for i in range(n):
        a = i / n * math.tau
        s, c = math.sin(a), math.cos(a)
        k = (abs(s / w) ** square + abs(c / d) ** square) ** (-1 / square)
        out.append(Vector((s * k, y - dip * c, -c * k)))
    return out


def vest(m, rows, mat='plastic', bevel=.008, seg=0):
    """A layer over the chest in the same flats: each row is (how high, how far off the sides, how far off the front and
    back if that is not the same, and how far off the back alone if a cape has to clear it)."""
    out = []
    for y, side, *g in rows:
        ahead, behind = (g or [side])[0], (g or [side])[-1]
        out.append((y, between(WIDTH, y) + side, between(DEPTH, y) + (ahead + behind) / 2, (behind - ahead) / 2))
    facet(m, out, CUT, bevel, mat, seg=seg)


def base(m, off=.012, top=1.094, low=.742):
    """The first layer over the whole chest, whose corners nothing of a shirt comes through."""
    ys = [low, *(y for y, _ in WIDTH if low < y < top), top]
    vest(m, [(y, off) for y in ys], bevel=.006)


def lid(m, y, w, d, mat='plastic', matrix=None, up=True, sides=OCTAGON):
    """Closes a hollow plate just inside its edge, so that nobody looks into it past a bent arm: one flat face that looks up or down."""
    b = bmesh.new()
    face = b.faces.new([b.verts.new((x * w, y, z * d)) for x, z in sides])
    face.normal_update()
    if (face.normal.y > 0) != up: face.normal_flip()
    m.add(b, mat, matrix)


def bell(m, rows, t=.014, mat='plastic', matrix=None, bevel=.006, sides=OCTAGON):
    """A cap in flats over a shoulder: (y, half width, half depth) from its hem to its top. It is closed a little way in from its hem,
    so that nobody looks into it when the arm is up."""
    ring = lambda y, w, d: [Vector((x * w, y, z * d)) for x, z in sides]
    y, w, d = rows[0]
    skin(m, [ring(y + .016, w - t, d - t), ring(y, w - t, d - t)] + [ring(*r) for r in rows], mat, matrix, bevel, 2)


def skirt(m, s, rows, t=.016, mat='plastic', inner=.02, back=.03, bevel=.005):
    """A plate that hangs before one leg and goes around its outside, clear of the hips and the joint. Each row, from its hem up,
    is (how high, how far forward, how far out)."""
    rings = []
    for y, f, x in rows:
        outer = [(inner, -f), (x - .06, -f), (x - .014, .045 - f), (x, .1 - f), (x, back)]
        within = [(x - t, back), (x - t, .1 - f), (x - .014 - .9 * t, .045 - f + .5 * t), (x - .06 - .4 * t, t - f), (inner, t - f)]
        rings.append([Vector((s * px, y, pz)) for px, pz in outer + within])
    skin(m, rings, mat, None, bevel, 2)


def hoop(m, rows, t=.012, mat='plastic', matrix=None, bevel=.004, sides=OCTAGON):
    """A band in flats, open above and below: (y, half width, half depth, z) from its lowest up."""
    b = bmesh.new()
    wall = []
    for x, z in sides:
        out = [(x * w, y, z * d + (o[0] if o else 0)) for y, w, d, *o in rows]
        within = [(x * (w - t), y, z * (d - t) + (o[0] if o else 0)) for y, w, d, *o in rows]
        wall.append([b.verts.new(p) for p in out + within[::-1]])
    for p, q in zip(wall, wall[1:] + wall[:1]):
        for i in range(len(p)):
            j = (i + 1) % len(p)
            b.faces.new((p[i], p[j], q[j], q[i]))
    soften(b, bevel, 2, .16)
    m.add(b, mat, matrix)
