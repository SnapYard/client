"""Tools for what grows on the figure's head or is strapped to it: hair in wardrobe_hair.py, beards and eyewear in
wardrobe_faces.py. The head is a rounded box, broad at the brow, so nothing here is spun on a lathe. Every shape starts from a
place on the skin and stands off it by so much. Recipes made with these are written on the figure itself: fit='own'.

Angles go around the head in degrees: 0 is the face, 90 the figure's right ear, 180 the back.
"""
from contextlib import contextmanager
from mathutils.bvhtree import BVHTree
from wardrobe_shapes import *
import figure_body as B

# The middle of the head's height, half of it, and how round its edges are: the same as in `rounding` in figure_body.py.
MID, HALF, ROUND = 1.3115, .2235, 3.4


def far(p):
    """How far out a point is: 1 on the skin, less inside the head."""
    r = math.hypot(p.x, p.z)
    wide = B.around(math.atan2(p.x, -p.z), p.y) if r > 1e-9 else 1
    return ((abs(p.y - MID) / HALF) ** ROUND + (r / wide) ** ROUND) ** (1 / ROUND)


def outward(p):
    """The way straight off the skin. Beside and below the jaw it stays level, for what hangs there."""
    e = .002
    g = Vector([far(p + Vector(d) * e) - far(p - Vector(d) * e) for d in ((1, 0, 0), (0, 1, 0), (0, 0, 1))])
    if p.y < MID: g.y = 0
    return g.normalized()


def on(x, y, z, off=0):
    """The place on the skin in the direction of a point, seen from the middle of the head, and `off` above it."""
    c = Vector((0, MID, 0))
    d = Vector((x, y, z)) - c
    for _ in range(14): d /= far(c + d)
    return c + d + outward(c + d) * off


def beside(deg, y, off=0):
    """The place on the skin at an angle and a height."""
    a = math.radians(deg)
    r = B.around(a, y) * B.rounding(y)
    p = Vector((math.sin(a) * r, y, -math.cos(a) * r))
    return p + outward(p) * off


def table(rows):
    """A value for every angle, the same on both sides of the face, from (angle, value) rows."""
    return lambda deg: B.between(rows, abs((deg + 180) % 360 - 180))


# ---------------------------------------------------------------- a skin of hair

def meridian(deg, y0, y1, n=40):
    """The skin from one height down to another, as points a small way apart, and how far along each is."""
    def turn(y):
        t = max(-1, min(1, (y - MID) / HALF))
        return math.acos(math.copysign(abs(t) ** (ROUND / 2), t))

    p, q = turn(y0), turn(y1)
    line, long = [], [0]
    for i in range(n + 1):
        c = math.cos(p + (q - p) * i / n)
        y = MID + HALF * math.copysign(abs(c) ** (2 / ROUND), c)
        a = math.radians(deg)
        r = B.around(a, y) * max(0, 1 - c * c) ** (1 / ROUND)
        line.append(Vector((math.sin(a) * r, y, -math.cos(a) * r)))
        if i: long.append(long[-1] + (line[i] - line[i - 1]).length)
    return line, long


def shell(m, low, deep, high=None, seg=72, rows=9, lip=.022, a0=-180, a1=180, mat='plastic'):
    """A layer that lies on the head from the crown, or from the height `high`, down to the edge `low`. Both may be a function of
    the angle. `deep(angle, point)` is how thick it is over a point of the skin, and it rounds down to the skin within `lip` of its edges."""
    whole = a1 - a0 >= 360
    val = lambda v, a: v(a) if callable(v) else v
    angles = [a0 + (a1 - a0) * i / seg for i in range(seg + (not whole))]
    b = bmesh.new()
    lines = []
    for a in angles:
        line, long = meridian(a, val(high, a) if high else MID + HALF, val(low, a))
        total = long[-1]
        ends = [e * lip for e in (0, .12, .45, 1)]
        first = ends if high else [0]
        stops = first + [first[-1] + (total - ends[-1] - first[-1]) * i / rows for i in range(1, rows)]
        stops += [total - e for e in ends[::-1]]
        # Its ends beside the face are round too.
        side = 1 if whole else math.sqrt(1 - max(0, 1 - min(a - a0, a1 - a) / 9) ** 2)
        pts, j = [], 0
        for s in stops:
            while j < len(long) - 2 and long[j + 1] < s: j += 1
            p = line[j].lerp(line[j + 1], (s - long[j]) / max(1e-9, long[j + 1] - long[j]))
            near = min(total - s, s if high else 9) / lip
            k = math.sqrt(max(0, 1 - (1 - min(1, near)) ** 2))
            k *= side
            pts.append(p + outward(p) * (deep(a, p) * k - .003 * (1 - k)))
        lines.append(pts)
    top = None if high else b.verts.new(sum((l[0] for l in lines), Vector()) / len(lines))
    grid = [[top if top and i == 0 else b.verts.new(p) for i, p in enumerate(l)] for l in lines]
    for p, q in zip(grid, grid[1:] + (grid[:1] if whole else [])):
        for i in range(len(p) - 1):
            b.faces.new((p[i], p[i + 1], q[i + 1], q[i]) if p[i] is not q[i] else (p[i], p[i + 1], q[i + 1]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    # An open layer has no inside to tell its outside by.
    f = max(b.faces, key=lambda f: f.calc_center_median().y)
    f.normal_update()
    if f.normal.dot(outward(f.calc_center_median())) < 0: bmesh.ops.reverse_faces(b, faces=b.faces[:])
    m.add(b, mat)


# ---------------------------------------------------------------- what nobody sees

def skull(sink=.003, seg=48, rings=24):
    """The head, a little smaller than it is, to look for what it hides."""
    c, points, faces = Vector((0, MID, 0)), [], []
    for j in range(rings + 1):
        t = math.pi * j / rings
        for i in range(seg):
            a = math.tau * i / seg
            d = Vector((math.sin(t) * math.sin(a), math.cos(t), math.sin(t) * math.cos(a))) * .2
            for _ in range(14): d /= far(c + d)
            points.append(c + d * (1 - sink / d.length))
    for j in range(rings):
        for i in range(seg):
            a, b = j * seg + i, j * seg + (i + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    return points, faces


def seen(tree, f, me, ways):
    """Whether anything outside can see a face, which has the number `me` in the tree, from a few places on it. A face
    need not be flat, and does not hide itself."""
    v = [v.co for v in f.verts]
    for i, p in enumerate(v):
        q, r = v[i - 1], v[(i + 1) % len(v)]
        n = (r - p).cross(q - p)
        if n.length < 1e-12: continue
        # A big face is looked at in more places, every 5 mm or so, but in each of them from fewer sides.
        spots = [(k, .5) for k in (.9, .6, .3)]
        more = min(12, int(n.length / 2 / 2.5e-5))
        spots += [(1 - math.sqrt((k + .5) / more), k * .618034 % 1) for k in range(more)]
        n.normalize()
        turn = Vector((0, 0, 1)).rotation_difference(n)
        for k, (near, along) in enumerate(spots):
            spot = p * near + (q * along + r * (1 - along)) * (1 - near) + n * 5e-4
            for w in ways if k < 3 else ways[k % 3::3]:
                d = turn @ w
                hit = tree.ray_cast(spot, d)
                while hit[2] == me: hit = tree.ray_cast(hit[0] + d * 1e-4, d)
                if hit[0] is None: return True
    return False


def lean(draw):
    """Leaves out what the head or the rest of the piece hides from every side. It goes below the `@item` line."""
    def go(m, body):
        draw(m, body)
        m.bm.normal_update()
        points, faces = skull()
        k, own = len(points), {}
        m.bm.verts.index_update()
        points += [v.co.copy() for v in m.bm.verts]
        for f in m.bm.faces:
            if m.mats[f.material_index] == 'glass': continue  # hides nothing
            own[f] = len(faces)
            faces.append(tuple(v.index + k for v in f.verts))
        tree = BVHTree.FromPolygons(points, faces)
        # As many ways along the surface as straight off it, for what shows only through a gap.
        ways = [Vector((math.cos(i * 2.39996) * math.sqrt(1 - z * z), math.sin(i * 2.39996) * math.sqrt(1 - z * z), z))
                for i in range(120) for z in ((i + .5) / 120,)]
        hidden = [f for f in m.bm.faces if not seen(tree, f, own.get(f), ways)]
        bmesh.ops.delete(m.bm, geom=hidden, context='FACES')

    return go


# ---------------------------------------------------------------- locks

# A lock cut across: flat on the head, with a groove along it, so that it looks like many hairs and not like a hose.
CUT = [(-1, -.2), (-.86, .48), (-.5, .92), (-.16, .7), (.18, 1), (.6, .84), (.9, .4), (1, -.2), (0, -.6)]


def fewer(rings, off=.001):
    """Leaves out every ring that is no more than `off` away from where the ones that stay would put it."""
    most, worst = off, None
    for i in range(1, len(rings) - 1):
        k = i / (len(rings) - 1)
        out = max((p - a.lerp(b, k)).length for p, a, b in zip(rings[i], rings[0], rings[-1]))
        if out > most: most, worst = out, i
    if worst is None: return [rings[0], rings[-1]]
    return fewer(rings[:worst + 1], off)[:-1] + fewer(rings[worst:], off)


def lock(m, pts, wide, thick=.5, n=4, clear=.004, flip=False, mat='plastic', face=None):
    """A flat lock of hair along a curve. `wide` is half its width along the way, and `thick` how high it is for that. It never
    dips into the head by more than it stands `clear` of the skin. `face` turns its outside there instead of
    off the head: a direction, or a function of the place."""
    path = smooth_path(pts, n)
    path = [on(*p, clear) if far(p) < 1.02 and (p - on(*p)).dot(outward(p)) < clear else p for p in path]
    last = len(path) - 1
    b = bmesh.new()
    rings = []
    for i, p in enumerate(path):
        d = (path[min(last, i + 1)] - path[max(0, i - 1)]).normalized()
        up = face(p) if callable(face) else Vector(face) if face else outward(p)
        side = d.cross(up).normalized()
        up = side.cross(d)
        f = i / last * (len(wide) - 1)
        j = min(int(f), len(wide) - 2)
        w = max(.001, wide[j] + (wide[j + 1] - wide[j]) * (f - j))
        rings.append([p + side * (-x if flip else x) * w + up * y * w * thick for x, y in CUT])
    rings = [[b.verts.new(p) for p in ring] for ring in fewer(rings)]
    k = len(CUT)
    for p, q in zip(rings, rings[1:]):
        for i in range(k):
            j = (i + 1) % k
            b.faces.new((p[i], p[j], q[j], q[i]))
    b.faces.new(rings[0][::-1])
    b.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b, mat)


def comb(m, a, b, off, wide, bow=(0, 0, 0), **how):
    """A lock combed over the head from one place to another. `off` is how far it stands off the skin on the way, and `bow` which
    way it swings out between."""
    a, b, bow = Vector(a), Vector(b), Vector(bow)
    k = len(off) - 1
    lock(m, [on(*(a.lerp(b, i / k) + bow * math.sin(i / k * math.pi)), o) for i, o in enumerate(off)], wide, **how)


def plait(m, pts, r, count, n=6, mat='plastic', face=None):
    """A braid along a curve: strands that cross over from both sides, each tucked under the next."""
    path = smooth_path(pts, n)
    last = len(path) - 1

    def spot(t):
        f = max(0, min(1, t)) * last
        j = min(int(f), last - 1)
        return path[j].lerp(path[j + 1], f - j)

    for i in range(count):
        t = i / count
        p, d = spot(t), (spot(t + .06) - spot(t - .06)).normalized()
        up = Vector(face) if face else outward(p)
        side = d.cross(up).normalized()
        up = side.cross(d)
        s = 1 if i % 2 else -1
        size = r * (1 - .38 * t)
        lean = (d * .8 - side * s * .62).normalized()
        across = lean.cross(up).normalized()
        M = Matrix((across, lean, up)).transposed().to_4x4()
        M.translation = p + side * s * size * .42
        m.ball(size, mat, M @ scale(.62, 1.12, .74), 10, 7)


def coil(m, p, r, tube, turns=1.3, hand=1, start=0, rise=.6, steps=15, seg=7, mat='plastic'):
    """A curl: a strand rolled up on the skin, its middle standing highest."""
    n = outward(p)
    u = n.orthogonal().normalized()
    v = n.cross(u)
    pts, radii = [], []
    for i in range(steps):
        k = i / (steps - 1)
        a = start + hand * k * turns * math.tau
        R = r * (1 - .8 * k)
        pts.append(p + (u * math.cos(a) + v * math.sin(a)) * R + n * tube * (rise * 1.6 * k))
        radii.append(tube * (.35 + .65 * min(1, k * 5)) * (1 - .25 * k))
    sweep(m, pts, radii, seg, mat, n=1)


# ---------------------------------------------------------------- below a helmet

# How far from the middle of the head hair may reach, so that it does not come out through a helmet that covers the neck: for a
# height, rows of (angle, distance).
ROOM = [
    (y, list(zip((45, 60, 75, 90, 110, 135, 160, 180), row))) for y, row in (
        (1.06, (.255, .246, .222, .214, .227, .246, .216, .206)), (1.1, (.25, .228, .21, .202, .215, .235, .204, .195)),
        (1.14, (.255, .249, .233, .223, .239, .257, .225, .212)), (1.2, (.268, .264, .244, .239, .248, .264, .229, .218)),
        (1.28, (.28, .277, .261, .254, .264, .28, .24, .228)), (1.35, (.294, .289, .27, .262, .277, .29, .246, .234)),
        (1.45, (.304, .304, .286, .279, .292, .304, .256, .247)),
    )
]


@contextmanager
def pressed(m, soft=.008):
    """What is drawn within `with pressed(m):` is pressed flat where it would reach through a helmet."""
    def press(v):
        r, a = math.hypot(v.x, v.z), abs(math.degrees(math.atan2(v.x, -v.z)))
        most = B.between([(y, B.between(row, a)) for y, row in ROOM], v.y)
        if v.y < ROOM[0][0]: most += (ROOM[0][0] - v.y) * .4
        give = soft
        if v.y > B.JAW: give = min(soft, max(.002, (most - B.around(math.radians(a), v.y) * B.rounding(v.y)) * .7))
        over = r - (most - give)
        if over <= 0: return v
        k = (most - give * math.exp(-over / give)) / r
        return Vector((v.x * k, v.y, v.z * k))

    was = m.carry
    m.carry = press
    yield
    m.carry = was


# ---------------------------------------------------------------- straps and rims

def frame_on(p, up=None):
    """A frame at a point on the head whose y axis stands off the skin and whose z axis points down."""
    y = outward(p)
    x = y.cross(Vector(up or (0, 1, 0))).normalized()
    return Matrix.Translation(p) @ Matrix((x, y, x.cross(y))).transposed().to_4x4()


def strap(m, y, half, thick, a0=-180, a1=180, seg=64, mat='plastic', ridge=0):
    """A band around the head: how high its middle runs, half its width and how thick it is, each a number or a function of the
    angle. `ridge` lifts its middle."""
    val = lambda v, a: v(a) if callable(v) else v
    whole = a1 - a0 >= 360
    b = bmesh.new()
    rows = []
    for i in range(seg + (not whole)):
        a = a0 + (a1 - a0) * i / seg
        h, t = val(half, a), val(thick, a)
        cut = [(-1, -.003), (-1, t * .6), (-.8, t), (0, t + ridge), (.8, t), (1, t * .6), (1, -.003)]
        rows.append([b.verts.new(beside(a, val(y, a) + k * h, off)) for k, off in cut])
    for p, q in zip(rows, rows[1:] + (rows[:1] if whole else [])):
        for i in range(len(p)):
            j = (i + 1) % len(p)
            b.faces.new((p[i], p[j], q[j], q[i]))
    if not whole:
        b.faces.new(rows[0])
        b.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b, mat)


def rim(m, F, loop, wide, deep, mat='plastic'):
    """A frame around a lens: a closed (x, y) outline of its middle, how wide it is seen from the front, and how deep."""
    n = len(loop)
    b = bmesh.new()
    rows = []
    for i in range(n):
        (x0, y0), (x, y), (x1, y1) = loop[i - 1], loop[i], loop[(i + 1) % n]
        out = Vector((y1 - y0, x0 - x1)).normalized()
        w, d = wide / 2, deep / 2
        cut = [(-w, -d * .5), (-w * .5, -d), (w * .5, -d), (w, -d * .5), (w, d), (-w, d)]
        rows.append([b.verts.new((x + out.x * o, y + out.y * o, z)) for o, z in cut])
    for p, q in zip(rows, rows[1:] + rows[:1]):
        for i in range(6): b.faces.new((p[i], p[(i + 1) % 6], q[(i + 1) % 6], q[i]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b, mat, F)


def oval(rx, ry, n=2, seg=36):
    """An outline between an ellipse (n = 2) and a box."""
    f = lambda v: math.copysign(abs(v) ** (2 / n), v)
    return [(f(math.cos(i / seg * math.tau)) * rx, f(math.sin(i / seg * math.tau)) * ry) for i in range(seg)]
