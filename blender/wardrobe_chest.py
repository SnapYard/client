"""Clothes that lie on the flats of the figure's chest: armor cut like the chest itself, and cloth, straps and badges that follow
its planes. For items with fit='own'. Heights and widths are the figure's own, from figure_body.py: the chest goes from its belt
at .745 up to its shoulders at 1.035 and in to the collar at 1.07, and is widest at .985.
"""
from wardrobe_shapes import *
from figure_body import WIDTH, DEPTH, FLAT, SIDE, between
from figure_shapes import OCTAGON, Zoned, facet, skin
from fitting import CHEST as DUMMY, CHEST_W, divide

OUTLINE = [(FLAT, -1), (1, -SIDE), (1, SIDE), (FLAT, 1), (-FLAT, 1), (-1, SIDE), (-1, -SIDE), (-FLAT, -1)]
# With a ridge down the middle of the front, as a breastplate has.
KEELED = OUTLINE + [(0, -1)]
LEVELS = [y for y, _ in WIDTH]
# The belt that the figure always wears, and its buckle: what goes over them hangs from the hips.
BELT_W, BELT_D, BUCKLE = .179, .137, .164


def printed(x, y):
    """Where a point of a shirt's print is. Prints are drawn on the dummy, with 0, 0 at the height of .935."""
    (a, b), (w0, w1) = DUMMY, CHEST_W
    k = (y - a) / (b - a)
    up = LEVELS[0] + k * (LEVELS[-1] - LEVELS[0])
    return x * between(WIDTH, up) / (w0 + (w1 - w0) * k), up


class Chest:
    """The chest, or something worn on it that is `grow` thicker, with a ridge `keel` high down the front."""

    def __init__(self, grow=0, keel=0, wide=None):
        self.grow, self.keel, self.wide = grow, keel, grow if wide is None else wide

    def size(self, y):
        return between(WIDTH, y) + self.wide, between(DEPTH, y) + self.grow

    def ridge(self, y):
        """The ridge is highest at the breast and fades out at the neck and at the waist."""
        return self.keel * max(0, 1 - abs((y - .95) / .2) ** 2)

    def at(self, x, y, back=False):
        """The point on the front, or on the back, at a height and `x` from the middle."""
        w, d = self.size(y)
        u = min(1, abs(x) / w)
        z = d * (1 if u < FLAT else 1 - (1 - SIDE) * (u - FLAT) / (1 - FLAT))
        if not back and u < FLAT: z += self.ridge(y) * (1 - u / FLAT)
        return Vector((x, y, z if back else -z))

    def out(self, x, y, back=False, step=.008):
        """Which way is out of it there."""
        a, b = self.at(x - step, y, back), self.at(x + step, y, back)
        c, d = self.at(x, y - step, back), self.at(x, y + step, back)
        n = (b - a).cross(d - c).normalized()
        return n if (n.z > 0) == back else -n

    def spot(self, x, y, off=0, back=False):
        """A frame there for something flat and stiff, which faces -z in the frame, as `plate`, `seal` and `tack` do."""
        n = self.out(x, y, back)
        up = Vector((0, 1, 0))
        up = (up - n * up.dot(n)).normalized()
        across = up.cross(-n)
        M = Matrix((across, up, -n)).transposed().to_4x4()
        M.translation = self.at(x, y, back) + n * off
        return M

    def shell(self, m, y0, y1, mat='plastic', bevel=.009, drop=0, lift=0):
        """A piece of armor all around, cut in the flats of the chest. `drop` rounds in its lower edge and `lift` its upper."""
        ys = [y0] + [y for y in LEVELS if y0 + .012 < y < y1 - .012] + [y1]
        rings = []
        for y in ys:
            w, d = self.size(y)
            less = drop if y == y0 else lift if y == y1 else 0
            w, d = w - less, d - less
            ring = [Vector((x * w, y, z * d)) for x, z in (KEELED if self.keel else OUTLINE)]
            if self.keel: ring[-1].z -= self.ridge(y)
            rings.append(ring)
        skin(m, rings, mat, None, bevel, 2, .14)

    def band(self, m, y0, y1, t=.008, mat='plastic', bevel=.003):
        """A strip all around it, t thick."""
        Chest(self.grow + t, self.keel, self.wide + t).shell(m, y0, y1, mat, bevel)

    def cloth(self, m, back=False):
        """What is drawn on this, flat, with x across, y the height and -z out, is laid on the chest and bends with it."""
        return Laid(m, self, back)

    def strap(self, m, points, half=.02, t=.014, mat='plastic', back=False, n=12, sink=.004):
        """A flat strap over the points (x, y), which follows the planes it crosses."""
        way = []
        for (x0, y0), (x1, y1) in zip(points, points[1:]):
            way += [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) for i in range(n)]
        way.append(points[-1])
        ribbon(m, [self.at(x, y, back) for x, y in way], [self.out(x, y, back) for x, y in way], half, t, mat, sink)

    def brace(self, m, front, back, half=.02, t=.014, mat='plastic', n=9, sink=.004):
        """A strap up the front, over the shoulder beside the collar, and down the back: (x, y) from the lowest up, both sides."""
        points, outs = [], []

        def lay(way, rear):
            for (x0, y0), (x1, y1) in zip(way, way[1:]):
                for i in range(n):
                    x, y = x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n
                    points.append(self.at(x, y, rear)), outs.append(self.out(x, y, rear))

        lay(front, False)
        (xa, ya), (xb, yb) = front[-1], back[-1]
        a, b = self.at(xa, ya), self.at(xb, yb, True)
        # Over the top it runs level, close under the flare of the collar.
        over = Vector((math.copysign(.55, xa), 1, 0)).normalized()
        na, nb = self.out(xa, ya), self.out(xb, yb, True)
        for i in range(n + 1):
            k = i / n
            p = a.lerp(b, k)
            edge = max(0, 1 - 2 * min(k, 1 - k) * 2.2)
            points.append(p + Vector((0, .006 * (1 - edge), 0)))
            outs.append(over.lerp(na if k < .5 else nb, edge * .9).normalized())
        end = len(points)
        lay(back, True)
        points[end:], outs[end:] = points[end:][::-1], outs[end:][::-1]
        ribbon(m, points, outs, half, t, mat, sink)


class Laid(Zoned):
    """Passes everything on to another mesh, bent onto a chest."""

    def __init__(self, m, chest, back):
        self.to, self.chest, self.back = m, chest, back

    @property
    def zone(self):
        return self.to.zone

    def add(self, part, mat='plastic', matrix=None, smooth=True):
        if matrix is not None:
            if matrix.to_3x3().determinant() < 0: bmesh.ops.reverse_faces(part, faces=part.faces[:])
            part.transform(matrix)
        divide(part, .03)
        for v in part.verts:
            x, y, z = v.co
            # On the back it is seen from behind, so that left stays left.
            x = -x if self.back else x
            v.co = self.chest.at(x, y, self.back) + self.chest.out(x, y, self.back, .014) * -z
        self.to.add(part, mat, None, smooth)


def ribbon(m, points, outs, half, t, mat='plastic', sink=.004):
    """A flat strap through points, with its outside toward `outs` and softened edges."""
    e = min(t * .4, .005)
    section = [(-half, -sink), (-half, t - e), (-half + e, t), (half - e, t), (half, t - e), (half, -sink)]
    keep = [0] + [i for i in range(1, len(points) - 1) if (points[i] - points[i - 1]).length > 1e-4] + [len(points) - 1]
    points, outs = [points[i] for i in keep], [outs[i] for i in keep]
    rings = []
    for i, (p, n) in enumerate(zip(points, outs)):
        d = (points[min(len(points) - 1, i + 1)] - points[max(0, i - 1)]).normalized()
        n = (n - d * n.dot(d)).normalized()
        side = d.cross(n)
        rings.append([p + side * a + n * b for a, b in section])
    skin(m, rings, mat)


def around(chest, y, count, turn=0):
    """Frames at even distances around it, for rows of scales and studs. They face -z, as those of `spot` do."""
    w, d = chest.size(y)
    w1, d1 = chest.size(y - .01)
    corners = [Vector((x * w, y, z * d)) for x, z in OUTLINE]
    sides_ = list(zip(corners, corners[1:] + corners[:1]))
    total = sum((b - a).length for a, b in sides_)
    out = []
    for i in range(count):
        far = ((i + turn) / count) % 1 * total
        for a, b in sides_:
            if far <= (b - a).length: break
            far -= (b - a).length
        along = (b - a).normalized()
        p = a + along * far
        # Facing out of this side, and toward the next one near a corner, so that neighbors do not splay.
        n = along.cross(Vector((0, 1, 0)))
        if n.dot(Vector((p.x, 0, p.z))) < 0: n = -n
        for corner, reach in ((a, far), (b, (b - a).length - far)):
            if reach < .03: n = n.lerp(Vector((corner.x / w ** 2, 0, corner.z / d ** 2)).normalized(), .5 * (1 - reach / .03)).normalized()
        # It leans with the side of the chest.
        lean = ((w - w1) * abs(n.x) + (d - d1) * abs(n.z)) / .01
        n = (n - Vector((0, lean, 0))).normalized()
        up = (Vector((0, 1, 0)) - n * n.y).normalized()
        M = Matrix((up.cross(-n), up, -n)).transposed().to_4x4()
        M.translation = p
        out.append(M)
    return out


def girdle(m, y0=.704, y1=.766, grow=.007, mat='plastic', bevel=.004, flare=0):
    """A sash or belt over the figure's own belt, whose buckle stays in view. It belongs to the hips."""
    w, d = BELT_W + grow, BELT_D + grow
    facet(m, [(y0, w + flare, d + flare), (y1, w, d)], OUTLINE, bevel, mat)


def lame(m, M, half, tall, t=.014, flare=.006, turn=.022, mat='plastic', bevel=.004):
    """One plate of a skirt of armor, which hangs from the top of its frame and faces -z. Its outer edge, at +x, turns back."""
    def outline(w):
        return [(-w, 0), (w * .45, 0), (w, turn), (w, turn + t), (w * .42, t), (-w, t)]

    skin(m, [[Vector((x, y, z)) for x, z in outline(w)] for y, w in ((-tall, half + flare), (0, half))], mat, M, bevel, 2, .3)
