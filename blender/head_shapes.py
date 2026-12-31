"""What hats, helmets and masks are made with besides wardrobe_shapes.py: shells with an opening for the face, bands without a
seam, straps over the crown and peaks. They are drawn on the tailor's dummy (fitting.py) and take the figure's shape with it.

A badge or a lamp must not: `careful` keeps small parts in shape, and `stiff` whatever is drawn within it. `lean` leaves out what
nobody can see.
"""
from contextlib import contextmanager
import figure_body as B
from wardrobe_shapes import *
from figure_shapes import HEXAGON, facet, skin

SMALL = .15  # from corner to corner: what is smaller is a badge, a rivet or a stone, and not a part of the shell


def seat(carry, p):
    """The matrix that sets a stiff part down where `p` goes, turned as the surface turns there."""
    a, r = math.degrees(math.atan2(p.x, -p.z)), math.hypot(p.x, p.z)

    def frame(go):
        across = go(polar(r, p.y, a + 3)) - go(polar(r, p.y, a - 3))
        up = go(polar(r, p.y + .012, a)) - go(polar(r, p.y - .012, a))
        out = across.cross(up).normalized()
        up = (up - out * up.dot(out)).normalized()
        return Matrix((up.cross(out), up, out)).transposed()

    turn = frame(carry) @ frame(lambda v: v).inverted()
    return Matrix.Translation(carry(p)) @ turn.to_4x4() @ Matrix.Translation(-p)


@contextmanager
def carried(m, carry):
    was = m.carry, m.bends
    m.carry, m.bends = carry, False
    yield
    m.carry, m.bends = was


def stiff(m, x, y, z, size=1):
    """`with stiff(m, x, y, z):` keeps all that is drawn in one piece, which goes where that place on the dummy goes."""
    p = Vector((x, y, z))
    M = seat(m.carry, p) @ Matrix.Translation(p) @ Matrix.Scale(size, 4) @ Matrix.Translation(-p)
    return carried(m, lambda v: M @ v)


def on_top(m, y, size=1):
    """`with on_top(m, y):` is `stiff` for what stands in the middle of the crown, at that height."""
    base = m.carry(Vector((0, y, .001))).y
    return carried(m, lambda v: Vector((v.x * size, base + (v.y - y) * size, v.z * size)))


def plain(m):
    """`with plain(m):` draws on the figure itself."""
    return carried(m, None)


def slim(m, k):
    """From here on everything is narrower from side to side, for the hands that hold the bar of a glider beside the head."""
    soft = m.carry
    m.carry = lambda v: Vector((soft(v).x * k, *soft(v).yz))


def careful(m, small=SMALL):
    """From here on every small part away from the middle keeps its shape."""
    add, soft = m.add, m.carry

    def go(part, mat='plastic', matrix=None, smooth=True):
        if matrix is not None:
            if matrix.to_3x3().determinant() < 0: bmesh.ops.reverse_faces(part, faces=part.faces[:])
            part.transform(matrix)
        lo, hi = (Vector([f(v.co[i] for v in part.verts) for i in range(3)]) for f in (min, max))
        c = (lo + hi) / 2
        if m.carry is soft and (hi - lo).length < small and math.hypot(c.x, c.z) > .07:
            M = seat(soft, c)
            with carried(m, lambda v: M @ v): add(part, mat, None, smooth)
        else:
            add(part, mat, None, smooth)

    m.add = go


# ---------------------------------------------------------------- weight

def wearer():
    """The head and chest within, a little smaller than they are, as points and faces."""
    n, rings = 32, []
    for y, w, d in [(y, B.between(B.WIDTH, y), B.between(B.DEPTH, y)) for y in (.8, .985, 1.035, 1.09)] + [(1.13, .17, .145)]:
        rings.append([Vector((w * math.sin(a), y, -d * math.cos(a))) for a in (i / n * math.tau for i in range(n))])
    for i in range(17):
        y = B.CHIN + (B.CROWN - B.CHIN) * i / 16
        ring = []
        for a in (k / n * math.tau for k in range(n)):
            r = B.around(a, y) * B.rounding(y) * .97
            ring.append(Vector((r * math.sin(a), y, -r * math.cos(a))))
        rings.append(ring)
    faces = [
        (j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
        for j in range(len(rings) - 1) for i in range(n)
    ]
    return [p for r in rings for p in r], faces + [tuple(range((len(rings) - 1) * n, len(rings) * n))]


def outward(m):
    """From here on every closed part faces out, whichever way its outline was traced: the game draws no face from behind."""
    add = m.add

    def go(part, mat='plastic', matrix=None, smooth=True):
        # An outline that ends where it began is closed too, once its two ends are one.
        if any(e.is_boundary for e in part.edges): bmesh.ops.remove_doubles(part, verts=part.verts[:], dist=1e-6)
        if not any(e.is_boundary for e in part.edges):
            bmesh.ops.recalc_face_normals(part, faces=part.faces[:])
            # It guesses wrong for some stars.
            if part.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(part, faces=part.faces[:])
        add(part, mat, matrix, smooth)

    m.add = go


def spread(f):
    """Points all over a face, a little within its edges."""
    c = f.calc_center_median()
    p = [v.co.lerp(c, .04) for v in f.verts]
    yield c
    for a, b in zip(p, p[1:] + p[:1]):
        n = min(5, math.ceil(max((a - b).length, (a - c).length, (b - c).length) / .012))
        for i in range(n):
            for j in range(n):
                yield c.lerp(a.lerp(b, i / n), (j + 1) / n)


def ajar(draw):
    """`lean` with a wider margin, for a helmet with gaps that let one look in."""
    return lean(draw, 2)


def lean(draw, margin=0):
    """Under `@item`, for what is worn on the head: leaves out every face that cannot be seen from anywhere, such as the inside of
    a shell, the back of a badge and what stands within the head.
    """
    def lighter(m, bone):
        outward(m)
        draw(m, bone)
        m.bm.normal_update()
        m.bm.verts.index_update()
        points, faces = wearer()
        k = len(points)
        clear = [i for i, name in enumerate(m.mats) if name == 'glass']
        points += [v.co.copy() for v in m.bm.verts]
        faces += [tuple(v.index + k for v in f.verts) for f in m.bm.faces if f.material_index not in clear]
        tree, dirs = BVHTree.FromPolygons(points, faces, epsilon=0), hemisphere(64)
        fine, middle = hemisphere(256), Vector((0, 1.32, 0))

        def seen(f, dirs=dirs):
            n = f.normal
            if n.length < .5 or f.material_index in clear: return True
            t = n.orthogonal().normalized()
            u = n.cross(t)
            for p in spread(f):
                for x, y, z in dirs:
                    d = t * x + u * y + n * z
                    # Nobody looks up from right under the chin.
                    if d.y > -.85 and tree.ray_cast(p + n * .0006, d, 3)[0] is None: return True
            return False

        shown = {f for f in m.bm.faces if seen(f)}
        # What lies next to a face that shows may show by a sliver, under the edge of a band.
        # Look closer there, and keep all that faces out. `margin` is for how many rows to keep them unseen.
        near = shown
        for turn in range(3):
            near = {g for f in near for e in f.edges for g in e.link_faces} - shown
            near = {g for g in near if seen(g, fine)} | {
                g for g in near if turn < max(1, margin) and (margin and not turn or g.normal.dot(g.calc_center_median() - middle) > 0)
            }
            shown |= near
        bmesh.ops.delete(m.bm, geom=[f for f in m.bm.faces if f not in shown], context='FACES')

    return lighter


def fin(m, outline, wide, mat='plastic', matrix=None, bevel=.003):
    """A (z, y) outline like that of `m.prism`, as thick to either side at each height as `wide(y)` says: a blade and not a block."""
    b = bmesh.new()
    left, right = ([b.verts.new((s * wide(y), y, z)) for z, y in outline] for s in (-1, 1))
    b.faces.new(left)
    b.faces.new(right[::-1])
    for i in range(len(outline)):
        j = (i + 1) % len(outline)
        b.faces.new((left[i], right[i], right[j], left[j]))
    soften(b, bevel, 1)
    with carried(m, m.carry):
        m.add(b, mat, matrix)


# ---------------------------------------------------------------- shells

def bowl(r, y0, yc, h, full=2.5, n=10):
    """The outline of a crown: straight from y0 to yc and round above it, the squarer the bigger `full` is."""
    out = [(r, y0)] + ([(r, yc)] if yc > y0 else [])
    for i in range(1, n + 1):
        t = math.sin(i / n * math.pi / 2)
        out.append((max(.004, r * max(0, 1 - t ** full) ** (1 / full)), yc + h * t))
    return out


def smooth_line(pts, n=4):
    """More points on a smooth line through the ones given."""
    return [(v.x, v.y) for v in smooth_path([(x, y, 0) for x, y in pts], n)]


def inside(prof, t):
    out = []
    for i, (r, y) in enumerate(prof):
        p, q = prof[max(0, i - 1)], prof[min(len(prof) - 1, i + 1)]
        dx, dy = q[0] - p[0], q[1] - p[1]
        l = math.hypot(dx, dy) or 1
        out.append((max(.001, r - dy / l * t), y + dx / l * t))
    return out


def shell(m, rows, t=.014, seg=44, mat='plastic', bevel=.004):
    """A helmet from (r, y, a) rows of its outside, from the lowest up. It is open at the front to `a` degrees on either side."""
    outer = [(r, y) for r, y, _ in rows]
    inner = inside(outer, t)
    b = bmesh.new()

    def sheet(prof):
        return [
            [b.verts.new(polar(r, y, a + (360 - 2 * a) * i / seg)) for i in range(seg + 1)]
            for (r, y), (_, _, a) in zip(prof, rows)
        ]

    out, back = sheet(outer), sheet(inner)
    n = len(rows)
    for j in range(n - 1):
        for i in range(seg):
            b.faces.new((out[j][i], out[j][i + 1], out[j + 1][i + 1], out[j + 1][i]))
            b.faces.new((back[j][i], back[j + 1][i], back[j + 1][i + 1], back[j][i + 1]))
        if rows[j][2] or rows[j + 1][2]:
            for i in (0, seg):
                b.faces.new((out[j][i], out[j + 1][i], back[j + 1][i], back[j][i]))
    for i in range(seg):
        for j in (0, n - 1):
            b.faces.new((out[j][i], out[j][i + 1], back[j][i + 1], back[j][i]))
    bmesh.ops.remove_doubles(b, verts=b.verts[:], dist=1e-5)
    soften(b, bevel)
    m.add(b, mat)


def rim(rows, out=.004):
    """The two edges of a shell's opening, from the lowest up, for a `sweep`: the right one and the left one."""
    p = [(r + out, y, a) for r, y, a in rows if a]
    return [[polar(r, y, s * a) for r, y, a in p] for s in (1, -1)]


def band(m, prof, t=.014, seg=44, mat='plastic', matrix=None, bevel=.004):
    """An `arc` all the way around, without a seam."""
    ring = list(prof) + inside(prof, t)[::-1]
    b = bmesh.new()
    cols = [[b.verts.new(polar(r, y, 360 * i / seg)) for r, y in ring] for i in range(seg)]
    k = len(ring)
    for p, q in zip(cols, cols[1:] + cols[:1]):
        for i in range(k):
            b.faces.new((p[i], p[(i + 1) % k], q[(i + 1) % k], q[i]))
    soften(b, bevel, 1)
    m.add(b, mat, matrix)


def strap(m, prof, w, t=.01, mat='plastic', back=True, bevel=.003, x=0, turn=0):
    """A flat strap `w` wide to either side, up the front along an outline and down the back. `turn` leads it over the sides."""
    line = [(-r, y) for r, y in prof]
    if back: line += [(r, y) for r, y in prof[::-1]][1 if prof[-1][0] < .01 else 0:]
    rings = []
    for i, (z, y) in enumerate(line):
        p, q = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]
        dz, dy = q[0] - p[0], q[1] - p[1]
        l = math.hypot(dz, dy) or 1
        nz, ny = -dy / l, dz / l
        rings.append([
            Vector((x + s * w, y + ny * k, z + nz * k)) for s, k in ((-1, -.004), (1, -.004), (1, t), (-1, t))
        ])
    skin(m, rings, mat, rot('Y', turn) if turn else None, bevel, 1, .7)


def peak(m, r, y, reach, spread, drop=.03, t=.012, mat='plastic', dip=.02, bevel=.004):
    """The peak of a cap: from the edge of the crown forward, bent down at its sides by `drop` and at its tip by `dip`."""
    b = bmesh.new()
    n, k = 26, 5
    rows = []
    for j in range(k + 1):
        f = j / k
        row = []
        for i in range(n + 1):
            u = -1 + 2 * i / n
            p = polar(r, y, u * spread)
            out = reach * max(0, 1 - abs(u) ** 2.6) ** .6 * f
            row.append(b.verts.new(p + Vector((0, -drop * u * u * f - dip * f * f, -out - .004 * f))))
        rows.append(row)
    for p, q in zip(rows, rows[1:]):
        for i in range(n):
            b.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    bmesh.ops.solidify(b, geom=b.faces[:], thickness=t)
    soften(b, bevel)
    m.add(b, mat)
    return [polar(r, y, u * spread) + Vector((
        0, -drop * u * u - dip, -reach * max(0, 1 - abs(u) ** 2.6) ** .6 - .004,
    )) for u in (-1 + 2 * i / 16 for i in range(17))]
