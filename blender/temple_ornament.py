"""The temple's goldsmiths: how its stone is carved, inlaid, gilded and draped. Everything that repeats is here.

A `Carver` draws into a kit.Mesh. Whatever lies on a wall is drawn in a frame `T`: x to the right, y up, z out of the wall.
Cloth and fire have functions and finishes of their own, so that they can move one day: `cloth`, `flame`.
"""
from kit import *
import bpy
from mold import shell as skin


def rot(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def at(x, y, z):
    return Matrix.Translation((x, y, z))


# What each color is made of: the finish, then the color.
FINISH = {
    'pale': ('plastic', 0xF3E8D2), 'stone': ('plastic', 0xEADBBD), 'sand': ('plastic', 0xD6B788), 'rock': ('plastic', 0xB98A5C), 'court': ('plastic', 0xDEC59B), 'court2': ('plastic', 0xD0AF80), 'joint': ('plastic', 0xA98B62),
    'white': ('plastic', 0xF7F3E8), 'dark': ('plastic', 0x2A2430), 'skin': ('plastic', 0xB9734A), 'coral': ('plastic', 0xC9573A),
    'navy': ('enamel', 0x1D3A78), 'lapis': ('enamel', 0x2A5CB4), 'teal': ('enamel', 0x0E9C94), 'sky': ('enamel', 0x52BDB6),
    'gold': ('gold', 0xF2A91E), 'bronze': ('gold', 0x8A5426),
    'glow': ('glow', 0xFFE2A0), 'fire': ('fire', 0xFF6A12), 'amber': ('fire', 0xFFA326), 'heart': ('fire', 0xFFE08A),
    'linen': ('cloth', 0xF4EFE2), 'cloth': ('cloth', 0x0B8F8A), 'dye': ('cloth', 0x17346F), 'thread': ('cloth', 0xE9A62A),
    # Cloth that flies from a pole.
    'pennant': ('flag', 0x0B8F8A), 'pennant2': ('flag', 0x17346F), 'hem': ('flag', 0xE9A62A),
    # Carpets and covers, which lie still.
    'wool': ('plastic', 0x0B8F8A), 'wool2': ('plastic', 0x17346F), 'wool3': ('plastic', 0xF4EFE2), 'weft': ('plastic', 0xE9A62A),
}


def smooth_line(points, n):
    """A soft line through the points, with n steps between each two."""
    out, last = [], len(points) - 1
    for i in range(last):
        p = [Vector(points[max(0, min(last, j))]) for j in (i - 1, i, i + 1, i + 2)]
        for s in range(n):
            k = s / n
            out.append(.5 * (2 * p[1] + (p[2] - p[0]) * k + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * k ** 2 + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * k ** 3))
    return out + [Vector(points[-1])]


def disc(r, n, x=0, y=0, a0=0):
    return [(x + r * math.cos(a0 + i / n * math.tau), y + r * math.sin(a0 + i / n * math.tau)) for i in range(n)]


def leaf(long, wide, n=5, tip=1.4):
    """A pointed leaf that stands on 0, 0 and points up."""
    side = [(wide / 2 * math.sin(min(1, .12 + f) ** .8 * math.pi) ** (1 / tip) * (1 - .25 * f), long * f) for f in (i / n for i in range(n))]
    return side + [(0, long)] + [(-x, y) for x, y in reversed(side)]


def melt(c, build, col, voxel, soft, faces, T=None):
    """Sculpture: `build(c)` heaps up closed forms, and they are run together into one skin, smoothed, and thinned to `faces`."""
    heap = Mesh()
    build(Carver(heap, 0))
    me = bpy.data.meshes.new('heap'); heap.bm.to_mesh(me); heap.bm.free()
    ob = bpy.data.objects.new('heap', me); bpy.context.scene.collection.objects.link(ob)
    a = ob.modifiers.new('a', 'REMESH'); a.mode = 'VOXEL'; a.voxel_size = voxel; a.use_smooth_shade = True
    b = ob.modifiers.new('b', 'SMOOTH'); b.factor = .5; b.iterations = soft
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    d = ob.modifiers.new('d', 'DECIMATE')
    many = len(ob.evaluated_get(dg).data.polygons) * 2
    d.ratio = min(1, (faces if not c.lod else max(60, faces // 20)) / max(1, many))
    dg.update()
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    g = bmesh.new(); g.from_mesh(out)
    for old in (out, me):
        if old is me: bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(old)
    c.m.add(g, c.use(col), T)


class Carver:
    def __init__(self, m, lod=0, seed=3):
        self.m, self.lod, self.rnd = m, lod, random.Random(seed)

    def use(self, col):
        mat, h = FINISH[col]
        self.m.tint = srgb(h)
        return mat

    # ---- solids
    def skin(self, rings, col, smooth=True, T=None):
        skin(self.m, [[Vector(p) for p in r] for r in rings], self.use(col), *([T] if T is not None else [Matrix()]), smooth=smooth)

    def box(self, x0, x1, y0, y1, z0, z1, col, bevel=.012, T=None):
        self.m.box(x0, x1, y0, y1, z0, z1, self.use(col), 0 if self.lod else bevel, seg=1, matrix=T)

    def slab(self, T, x0, x1, y0, y1, z0, z1, col, cut=.012):
        """A block on a wall: no back, and its front edges cut."""
        self.relief(T, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z1, col, 0 if self.lod else cut, z0)

    def turned(self, T, profile, seg, col, smooth=True):
        self.m.lathe(profile, max(5, seg // 2) if self.lod else seg, self.use(col), T, smooth)

    def ball(self, T, r, col, seg=12):
        self.m.ball(r, self.use(col), T, max(5, seg // 2) if self.lod else seg, max(3, seg // 4) if self.lod else max(4, seg // 2))

    def relief(self, T, pts, high, col, cut=0, base=0):
        """A flat shape that stands out from the wall. Its back is left off; `cut` slopes the edge of its front to catch the light."""
        n = len(pts)
        if sum(pts[i - 1][0] * pts[i][1] - pts[i][0] * pts[i - 1][1] for i in range(n)) < 0:
            pts = pts[::-1]
        b = bmesh.new()
        if self.lod: cut = 0
        ring = lambda ps, z: [b.verts.new((x, y, z)) for x, y in ps]
        rows = [ring(pts, base), ring(pts, high - cut if cut else high)] if not self.lod or high - base > .13 else [ring(pts, high)]
        if cut:
            inner = []
            for i, (x, y) in enumerate(pts):
                (ax, ay), (bx, by) = pts[i - 1], pts[(i + 1) % n]
                e, f = Vector((x - ax, y - ay)), Vector((bx - x, by - y))
                e, f = e.normalized() if e.length > 1e-6 else f.normalized(), f.normalized() if f.length > 1e-6 else e.normalized()
                g = Vector((-e.y - f.y, e.x + f.x))
                k = max(.35, (1 + e.dot(f)) / 2) ** .5
                g = g.normalized() * (cut / k) if g.length > 1e-6 else Vector((0, 0))
                inner.append((x + g.x, y + g.y))
            rows.append(ring(inner, high))
        for p, q in zip(rows, rows[1:]):
            for i in range(n):
                b.faces.new((p[i - 1], p[i], q[i], q[i - 1])).smooth = False
        b.faces.new(rows[-1])
        for e in b.edges: e.smooth = False
        self.m.add(b, self.use(col), T)

    def bar(self, points, wide, high, col, across=(0, 0, 1), cut=.3, T=None):
        """A bar with cut corners along a path. `wide` lies along `across`; both sizes may be lists that taper it."""
        points, across, rings = [Vector(p) for p in points], Vector(across), []
        size = lambda s, i: (s[i] if isinstance(s, (list, tuple)) else s) / 2
        for i, p in enumerate(points):
            d = (points[min(len(points) - 1, i + 1)] - points[max(0, i - 1)]).normalized()
            up = across.cross(d).normalized()
            a = d.cross(up).normalized()
            w, h = size(wide, i), size(high, i)
            c = min(w, h) * cut
            shape = ((w, -h), (w, h), (-w, h), (-w, -h)) if self.lod else ((w - c, -h), (w, c - h), (w, h - c), (w - c, h), (c - w, h), (-w, h - c), (-w, c - h), (c - w, -h))
            rings.append([p + a * x + up * y for x, y in shape])
        self.skin(rings, col, T=T)

    def ribbon(self, T, points, wide, high, col, base=0):
        """A raised line on a wall, along points in x and y."""
        pts = [Vector((*p, 0)) for p in points]
        left, right = [], []
        for i, p in enumerate(pts):
            d = (pts[min(len(pts) - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
            w = (wide[i] if isinstance(wide, (list, tuple)) else wide) / 2
            left.append((p.x - d.y * w, p.y + d.x * w)); right.append((p.x + d.y * w, p.y - d.x * w))
        self.relief(T, right + left[::-1], high, col, 0, base)

    # ---- cloth and fire, which will move one day
    def cloth(self, face, nu, nv, col, thick=.016, span=(0, 1, 0, 1), lift=0):
        """A sheet with two sides on the surface face(u, v). u runs from where it hangs to its free end."""
        if self.lod: nu, nv = max(2, nu // 3), max(2, nv // 3)
        u0, u1, v0, v1 = span
        e, rings = 1e-3, []

        def spot(u, v, o):
            n = (Vector(face(u + e, v)) - Vector(face(u - e, v))).cross(Vector(face(u, v + e)) - Vector(face(u, v - e)))
            return Vector(face(u, v)) + n.normalized() * o
        for i in range(nu + 1):
            u = u0 + (u1 - u0) * i / nu
            vs = [v0 + (v1 - v0) * j / nv for j in range(nv + 1)]
            rings.append([spot(u, v, thick / 2 + lift) for v in vs] + [spot(u, v, -thick / 2 - lift) for v in reversed(vs)])
        self.skin(rings, col)

    def flame(self, T, size=1):
        """Where a fire burns, how wide and how tall. The game draws the fire itself in the room this takes up."""
        ring = lambda r, y: [(r * math.cos(k / 8 * math.tau), y, r * math.sin(k / 8 * math.tau)) for k in range(8)]
        self.skin([ring(.15, 0), ring(.352, .2), ring(.01, .925)], 'fire', T=T @ Matrix.Scale(size, 4))

    # ---- the barge's marks
    def lozenge(self, T, x, y, wide, tall, z=0, outer='pale', heart='gold'):
        wide, tall = max(.1, round(wide * 20) / 20), max(.1, round(tall * 20) / 20)
        for k, col, h in ((1, outer, .02), (.5, heart, .035)) if not self.lod else ((1, heart, .02),):
            self.relief(T, [(x + wide / 2 * k, y), (x, y + tall / 2 * k), (x - wide / 2 * k, y), (x, y - tall / 2 * k)], z + h, col, .006, z)

    def band(self, T, x0, x1, y0, y1, z=0, step=.42, ground='navy'):
        """The barge's own band: navy between gold lines, with cut stones and gold bars."""
        h = y1 - y0
        self.slab(T, x0, x1, y0, y1, 0, z + .03, ground, 0)
        for a, b in ((y0, y0 + h * .16), (y1 - h * .16, y1)): self.slab(T, x0, x1, a, b, 0, z + .06, 'gold', .015)
        n = max(1, round((x1 - x0) / step))
        if self.lod: return
        for i in range(n):
            x = x0 + (x1 - x0) * (i + .5) / n
            if i % 2 == 0: self.lozenge(T, x, (y0 + y1) / 2, min(.3, h * .62), h * .5, z + .03)
            else: self.slab(T, x - .022, x + .022, y0 + h * .24, y1 - h * .24, z + .03, z + .045, 'gold', .004)

    def sun(self, T, r, rays=24, z=0, heart='glow', inner='navy', long=.42, fine=False):
        """The sign of the place: a ring of colored stones, spokes and a bright heart, with rays of two lengths."""
        if self.lod:
            k = min(rays, 12)
            self.relief(T, [(q * math.cos(i * math.pi / k), q * math.sin(i * math.pi / k)) for i in range(2 * k) for q in ((r * (1 + long), r)[i % 2],)], z + .03, 'gold')
            for q, col, h in ((r * .88, 'pale', .045), (r * .7, inner, .06), (r * .3, heart, .08)): self.relief(T, disc(q, 10), z + h, col)
            return
        small = r < .56 and not fine
        n = 32 if r > .5 else 16 if small else 20
        for i in range(rays):
            a = i * math.tau / rays
            tall = i % 2 == 0
            R = T @ rot('Z', math.degrees(a) - 90)
            r1, w = r * (1 + long * (1 if tall else .6)), r * (.075 if tall else .055)
            self.relief(R, [(-w, r * .97), (w, r * .97), (w * .7, r1 - r * .12), (0, r1), (-w * .7, r1 - r * .12)], z + r * (.09 if tall else .06), 'gold' if tall else 'teal', 0 if small else r * .015, z)
        self.relief(T, disc(r, n), z + r * .1, 'gold', r * .03, z)
        self.relief(T, disc(r * .9, n), z + r * .115, inner, 0, z)
        if True:
            blocks = 12 if small else 16 if r < 1 else 24
            for i in range(blocks):
                a, b = (i + .06) / blocks * math.tau, (i + .94) / blocks * math.tau
                ring = [(q * math.cos(t), q * math.sin(t)) for q, t in ((r * .7, a), (r * .87, a), (r * .87, (a + b) / 2), (r * .87, b), (r * .7, b))]
                self.relief(T, ring, z + r * .15, ('pale', 'teal', 'pale', 'lapis')[i % 4], 0 if small else r * .012, z)
            for i in range(8 if small else 12):
                R = T @ rot('Z', i * (45 if small else 30))
                self.relief(R, [(-r * .055, r * .3), (r * .055, r * .3), (r * .03, r * .64), (-r * .03, r * .64)], z + r * .15, 'gold' if i % 2 else 'pale', 0 if small else r * .01, z)
        self.turned(T @ at(0, 0, z) @ rot('X', 90), [(r * .32, r * .08), (r * .32, r * .17), (r * .29, r * .21), (r * .25, r * .2)], n, 'gold')
        self.turned(T @ at(0, 0, z) @ rot('X', 90), [(r * .26, r * .17), (r * .2, r * .235), (r * .1, r * .265), (0, r * .27)], n, heart)

    def lotus(self, T, size, z=0, cols=('gold', 'teal', 'pale'), stalk=0, fine=False):
        """A flower seen from the side, on the wall: nine leaves in a fan over a cup. It comes in few sizes, so that a file can
        keep one of each."""
        s = size = round(size, 1) if size > .3 else round(size * 20) / 20
        if stalk: self.ribbon(T, [(0, -stalk), (0, 0)], .06 * s, z + .02, 'teal', z)
        for ring, (n, long, wide, spread, h) in enumerate(((5, .98, .27, 128, .02), (4, .84, .25, 100, .035), (1, .74, .3, 0, .05)) if s >= .8 or fine else ((4, .98, .3, 124, .02), (3, .82, .28, 84, .035), (1, .74, .3, 0, .05))) if not self.lod else ((0, (3, .95, .4, 100, .02)),):
            for i in range(n):
                a = 0 if n == 1 else spread * (i / (n - 1) - .5)
                self.relief(T @ rot('Z', a), leaf(long * s, wide * s, 4 if s >= .8 or fine else 2), z + h * s ** .5, cols[ring], .012 * s ** .5 if fine or s >= 1.2 else 0, z)
        self.relief(T, [(-.17 * s, 0), (-.1 * s, -.13 * s), (.1 * s, -.13 * s), (.17 * s, 0), (.12 * s, .1 * s), (-.12 * s, .1 * s)], z + .07 * s ** .5, cols[0], .012 * s ** .5, z)

    def frieze(self, T, x0, x1, y0, y1, z=0, ground='teal'):
        """Open flowers and buds in turn, on stalks that swing from one to the next."""
        h = y1 - y0
        self.slab(T, x0, x1, y0, y1, 0, z + .02, ground, 0)
        n = max(1, round((x1 - x0) / (h * 1.12)))
        step = (x1 - x0) / n
        if self.lod:
            for i in range(0, n, 2): self.relief(T, [(x0 + (i + .1) * step, y0 + h * .8), (x0 + (i + .5) * step, y0 + h * .2), (x0 + (i + .9) * step, y0 + h * .8)], z + .04, 'gold', 0, z)
            return
        for i in range(n):
            x = x0 + (i + .5) * step
            self.lotus(T @ at(x, y0 + h * .28, 0), h * .62, z + .02, ('gold', 'pale', 'navy'))
            if i: self.relief(T @ at(x - step / 2, y0 + h * .3, 0), leaf(round(h, 1) * .5, round(h, 1) * .19, 2), z + .045, 'coral', 0, z + .02)
            self.ribbon(T, [(x + step / 2 * math.cos(t), y0 + h * (.2 - .11 * math.sin(t))) for t in (k / 4 * math.pi for k in range(5))] if i < n - 1 else [(x, y0 + h * .1), (x + .01, y0 + h * .2)], h * .05, z + .035, 'gold', z + .02)

    def cavetto(self, T, x0, x1, y, high, out, ends=(1, 1), stripes=True):
        """The great hollow cornice: a gilded roll, a curve that sweeps out, painted with tall leaves, and a flat top."""
        k = 5 if not self.lod else 3
        curve = [(out * (1 - math.cos(i / k * math.pi / 2)) + .04, y + high * .1 + high * .68 * math.sin(i / k * math.pi / 2)) for i in range(k + 1)]
        top = y + high
        section = [(0, y)] + curve + [(out + .1, y + high * .78), (out + .1, top), (0, top)]

        def run(sec, a, b, col, smooth=True):
            self.skin([[(a - ends[0] * z * (a == x0), h, z) for z, h in sec], [(b + ends[1] * z * (b == x1), h, z) for z, h in sec]], col, smooth, T)
        run(section[:1] + curve + [(0, y + high * .8)], x0, x1, 'pale')
        run([(0, y + high * .8), (out + .1, y + high * .78), (out + .1, top), (0, top)], x0, x1, 'pale', False)
        run([(.04, y - high * .02), (.1, y - high * .02), (.13, y + high * .04), (.1, y + high * .1), (.04, y + high * .1)], x0, x1, 'gold')
        run([(.04, y + high * .8), (out + .15, y + high * .84), (out + .15, y + high * .9), (.04, y + high * .94)], x0, x1, 'gold', False)
        if self.lod or not stripes: return
        n = max(3, round((x1 - x0) / (high * .3)))
        for i in range(n):
            c, w = x0 + (x1 - x0) * (i + .5) / n, high * .108
            rows = []
            for j, (z, h) in enumerate(curve[:-1]):
                f = j / (len(curve) - 1)
                half = w * (1 if f < .55 else math.cos((f - .55) / .45 * 1.45))
                rows.append([(c + half, h, z + .008), (c, h, z + .032), (c - half, h, z + .008)])
            self.skin(rows, ('teal', 'coral', 'lapis')[i % 3], T=T)

    def blocks(self, T, x0, x1, y0, y1, long=1.7, tall=.75, holes=(), z=0, cols=('pale', 'stone', 'pale', 'white'), cut=.02):
        """Dressed stone in courses, with a fine joint."""
        rows = max(1, round((y1 - y0) / tall))
        if self.lod:
            from temple_plan import minus
            for a, b, c, d in minus((x0, x1, y0, y1), holes): self.slab(T, a, b, c, d, z, z + .02, 'stone', 0)
            return
        from temple_plan import minus
        for r in range(rows):
            a, b = y0 + (y1 - y0) * r / rows, y0 + (y1 - y0) * (r + 1) / rows
            n = max(1, round((x1 - x0) / long))
            edges = [x0] + [x0 + (x1 - x0) * (i + (.5 if r % 2 else 0)) / n for i in range(0 if r % 2 else 1, n)] + [x1]
            for p, q in zip(edges, edges[1:]):
                col = self.rnd.choice(cols)
                for u0, u1, v0, v1 in minus((p, q, a, b), holes): self.slab(T, u0, u1, v0, v1, z, z + .02, col, cut * .5)

    def fluted(self, T, rows, n, deep, col):
        """A shaft with n hollows, from (height, radius) rows."""
        rings = []
        for y, r in rows:
            ring = []
            for i in range(n):
                for f, d in ((0, 0), (.16, 0), (.38, .8), (.7, .8)) if not self.lod else ((0, 0),):
                    a = -(i + f) / n * math.tau
                    ring.append(((r - deep * d) * math.cos(a), y, (r - deep * d) * math.sin(a)))
            rings.append(ring)
        self.skin(rings, col, T=T)

    def petals(self, T, r, n, y0, y1, wide, cols, lift=.03, turn=0, tip=.55):
        """Leaves that lie against a turned shape: r(y) is its radius. They stand proud of it, with a rib down the middle."""
        for i in range(n):
            R = T @ rot('Y', turn + i * 360 / n)
            rows = []
            k = 3 if not self.lod else 2
            for j in range(k + 1):
                f = j / k
                y = y0 + (y1 - y0) * f
                half = wide / 2 * (1 if f < tip else max(.03, math.cos((f - tip) / (1 - tip) * math.pi / 2)))
                q, out = r(y), lift * (1 + .6 * f)
                spot = lambda a, d: ((q + d) * math.cos(a), y, (q + d) * math.sin(a))
                rows.append([spot(half, out * .4), spot(0, out), spot(-half, out * .4), spot(-half, -.02), spot(half, -.02)])
            self.skin(rows, cols[i % len(cols)], T=R)


def place(c, fn, x=0, y=0, z=0, turn=0, scale=1, unseen=None, frame=None, **k):
    """A thing that stands on its own origin, put somewhere in the same mesh. `unseen` says which of its faces to leave out, from
    the way they look: those that are turned to a wall it stands against."""
    m = Mesh(); fn(type(c)(m, c.lod, 7), **k)
    b = m.bm
    if unseen:
        b.normal_update()
        bmesh.ops.delete(b, geom=[f for f in b.faces if unseen(f.normal)], context='FACES')
    b.transform((frame if frame is not None else Matrix()) @ at(x, y, z) @ rot('Y', turn) @ Matrix.Scale(scale, 4))
    col = b.loops.layers.float_color['Col']
    for i, mat in enumerate(m.mats):
        faces = [f for f in b.faces if f.material_index == i]
        if not faces: continue
        s, table = c.m.slot(mat), {}
        for f in faces:
            vs = []
            for v in f.verts:
                if v not in table: table[v] = c.m.bm.verts.new(v.co)
                vs.append(table[v])
            try: n = c.m.bm.faces.new(vs)
            except ValueError: continue
            n.material_index, n.smooth = s, f.smooth
            for l, q in zip(n.loops, f.loops): l[c.m.col] = q[col]
        for e in b.edges:
            if not e.smooth and e.verts[0] in table and e.verts[1] in table:
                same = c.m.bm.edges.get((table[e.verts[0]], table[e.verts[1]]))
                if same: same.smooth = False
    b.free()
