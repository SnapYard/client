"""The temple's colors, its masonry, and the hoop that is its sign."""
import random
from kit import *
from parts import at, rot
from temple_plan import minus

STONE = (0xE2BC86, 0xDBB178, 0xE9C896, 0xD6A96E, 0xE4C08C)
PALE = (0xF1DFBA, 0xEAD3A6, 0xF5E6C6)
ROCK = (0xA8593A, 0xB96A45, 0x94492E, 0xB06240)
ROOF = (0xCF9F66, 0xC8955B, 0xD6AA72)
TURQUOISE = (0x1FA39A, 0x178F8C, 0x35B5A6)
LAPIS = (0x1F3F9A, 0x24489F, 0x1A3585)
GOLD, BRONZE, DARK, IVORY = 0xEBB02E, 0x6B4526, 0x2A1D18, (0xCDB27A, 0xE8D5A4, 0xFBF0D0)
SUNSTONE = 0xFFE9A8  # with the material `glow`: it shines
FLIP = ('-z', '+x', '+y')


def tint(m, c): m.tint = srgb(c)


def spans(u0, u1, taken):
    """What is left of a line between the holes in it."""
    out = [(u0, u1)]
    for a, b in taken:
        out = [s for x, y in out for s in ((x, min(y, a)), (max(x, b), y)) if s[1] - s[0] > 1e-4]
    return out


class Mason:
    """Lays walls as faces only: blocks with worn edges near by, plain long ones far off. A wall lies on `axis` at `d`,
    and u, v are the other two directions: x or z, then y (or x, z on floors and roofs).
    """
    def __init__(self, m, lod, seed=5, solid=()):
        self.solid = solid
        self.m, self.lod, self.rnd = m, lod, random.Random(seed)

    def tone(self, colors): return self.rnd.choice(colors) if isinstance(colors, tuple) else colors

    def poly(self, axis, d, points, colors):
        """points are (u, v, n), counterclockwise as seen with u to the right and v up."""
        m, (sign, a) = self.m, axis
        k = 1 if sign == '+' else -1
        place = {'z': lambda u, v, n: (u, v, d + k * n), 'x': lambda u, v, n: (d + k * n, v, u), 'y': lambda u, v, n: (u, d + k * n, v)}[a]
        pairs = list(zip(points, colors))
        if axis in FLIP: pairs.reverse()
        f = m.bm.faces.new([m.bm.verts.new(place(*p)) for p, _ in pairs])
        f.material_index, f.smooth = m.slot('plastic'), True
        for l, (_, c) in zip(f.loops, pairs): l[m.col] = (*c, 1)

    def face(self, axis, d, u0, u1, v0, v1, color, c=.035, out=0.0, drawn=False, ends=(1, 1, 1, 1)):
        """One block's face, standing `out` from the wall, with its edges cut back, or its joints only `drawn`. `ends` is 0
        for a side (low u, high u, low v, high v) where the wall stops: there the edge stays level, and leaves no crack.
        """
        rgb = srgb(self.tone(color))
        if self.lod or not c:
            low = tuple(x * (.8 if axis[1] != 'y' else 1) for x in rgb)
            self.poly(axis, d, [(u0, v0, 0), (u1, v0, 0), (u1, v1, 0), (u0, v1, 0)], [low, low, rgb, rgb])
            return
        joint = tuple(x * .62 for x in rgb)
        if drawn:
            c *= 1.2
            self.poly(axis, d, [(u0 + c, v0 + c, 0), (u1, v0 + c, 0), (u1, v1, 0), (u0 + c, v1, 0)], [rgb] * 4)
            self.poly(axis, d, [(u0, v0, 0), (u1, v0, 0), (u1, v0 + c, 0), (u0, v0 + c, 0)], [joint] * 4)
            self.poly(axis, d, [(u0, v0 + c, 0), (u0 + c, v0 + c, 0), (u0 + c, v1, 0), (u0, v1, 0)], [joint] * 4)
            return
        a, b, p, q = ends
        rim = [(u0, v0, -c * a * p), (u1, v0, -c * b * p), (u1, v1, -c * b * q), (u0, v1, -c * a * q)]
        top = [(u0 + c, v0 + c, out), (u1 - c, v0 + c, out), (u1 - c, v1 - c, out), (u0 + c, v1 - c, out)]
        self.poly(axis, d, top, [rgb] * 4)
        for i in range(4):
            j = (i + 1) % 4
            self.poly(axis, d, [rim[i], rim[j], top[j], top[i]], [joint, joint, rgb, rgb])

    def wall(self, axis, d, u0, u1, v0, v1, holes=(), colors=STONE, long=2.8, tall=1.05, c=.035, rough=.022, drawn=False):
        """Courses with staggered joints. `holes` are (u0, u1, v0, v1)."""
        if self.lod: long, tall, rough = long * 2.4, tall * 2, 0
        holes = [h for h in holes if h[0] < u1 and h[1] > u0 and h[2] < v1 and h[3] > v0]
        # A dark sheet behind, or the sky would glint through between one course and the next.
        g, dark = .012, srgb(DARK)
        for a, b, p, q in minus((u0, u1, v0, v1), holes):
            if min(b - a, q - p) > .1: self.poly(axis, d, [(a + g, p + g, -.09), (b - g, p + g, -.09), (b - g, q - g, -.09), (a + g, q - g, -.09)], [dark] * 4)
        cuts = sorted({v0, v1} | {v for h in holes for v in h[2:] if v0 < v < v1})
        rows = []
        for a, b in zip(cuts, cuts[1:]):
            n = max(1, round((b - a) / tall))
            rows += [(a + (b - a) * i / n, a + (b - a) * (i + 1) / n) for i in range(n)]
        for r, (a, b) in enumerate(rows):
            for s, e in spans(u0, u1, [h[:2] for h in holes if h[2] < b - 1e-4 and h[3] > a + 1e-4]):
                k = math.floor(s / long) - 1
                joints = [(i + r % 2 / 2) * long for i in range(k, math.ceil(e / long) + 1)]
                xs = [s] + [x for x in joints if s + long * .22 < x < e - long * .22] + [e]
                for x, y in zip(xs, xs[1:]): self.face(axis, d, x, y, a, b, colors, c, self.rnd.uniform(0, rough), drawn, (x > s, y < e, a not in cuts, b not in cuts))

    def flat(self, axis, d, u0, u1, v0, v1, color, step=1.4):
        """Perfectly flat, but cut up so that shade can fall across it."""
        if self.lod: step *= 3
        nu, nv = max(1, round((u1 - u0) / step)), max(1, round((v1 - v0) / step))
        rgb = srgb(color)
        for i in range(nu):
            for j in range(nv):
                a, b = u0 + (u1 - u0) * i / nu, u0 + (u1 - u0) * (i + 1) / nu
                p, q = v0 + (v1 - v0) * j / nv, v0 + (v1 - v0) * (j + 1) / nv
                self.poly(axis, d, [(a, p, 0), (b, p, 0), (b, q, 0), (a, q, 0)], [rgb] * 4)

    def reveal(self, axis, d, hole, depth, colors=PALE, sill=False, **k):
        """The sides of a hole that goes `depth` into a wall."""
        u0, u1, v0, v1 = hole
        n0, n1 = sorted((d, d - depth if axis[0] == '+' else d + depth))
        if axis[1] == 'y':
            for name, at_, r in (('+x', u0, (v0, v1, n0, n1)), ('-x', u1, (v0, v1, n0, n1)), ('+z', v0, (u0, u1, n0, n1)), ('-z', v1, (u0, u1, n0, n1))):
                self.wall(name, at_, *r, colors=colors, **k)
            return
        z = axis[1] == 'z'
        across, along = 'x' if z else 'z', lambda a, b, p, q: (a, b, p, q) if z else (p, q, a, b)
        self.wall('+' + across, u0, n0, n1, v0, v1, colors=colors, **k)
        self.wall('-' + across, u1, n0, n1, v0, v1, colors=colors, **k)
        self.wall('-y', v1, *along(u0, u1, n0, n1), colors=colors, **k)
        if sill: self.wall('+y', v0, *along(u0, u1, n0, n1), colors=colors, **k)

    def hidden(self, x0, x1, y0, y1, z0, z1):
        """The sides of a block that are against or inside something solid, which nobody will ever see."""
        e = 2e-3
        out = set() if y0 > e else {'-y'}
        for name, r in (
            ('-x', (x0, x0, y0, y1, z0, z1)), ('+x', (x1, x1, y0, y1, z0, z1)), ('-y', (x0, x1, y0, y0, z0, z1)),
            ('+y', (x0, x1, y1, y1, z0, z1)), ('-z', (x0, x1, y0, y1, z0, z0)), ('+z', (x0, x1, y0, y1, z1, z1)),
        ):
            for s in self.solid:
                if s[0] - e <= r[0] and r[1] <= s[1] + e and s[2] - e <= r[2] and r[3] <= s[3] + e and s[4] - e <= r[4] and r[5] <= s[5] + e:
                    out.add(name)
                    break
        return out

    def hull(self, corner, hide, matrix, mat='plastic'):
        """A block with worn edges, without the sides in `hide`. `corner(key, side)` is where its corner `key`, three
        signs, lies on that side, 0, 1 or 2 for x, y and z.
        """
        m, slot, rgba, made = self.m, self.m.slot(mat), (*self.m.tint, 1), {}
        shown = lambda i, k: '-+'[k > 0] + 'xyz'[i] not in hide
        def vert(key, side):
            p = corner(key, side)
            p = matrix @ p if matrix is not None else p
            q = tuple(round(c, 5) for c in p)
            if q not in made: made[q] = m.bm.verts.new(p)
            return made[q]
        keys = [(i, j, k) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
        middle = sum((Vector(corner(k, 0)) for k in keys), Vector()) / 8
        if matrix is not None: middle = matrix @ middle
        def put(*vs):
            vs = list(dict.fromkeys(vs))
            if len(vs) < 3: return
            n = (vs[1].co - vs[0].co).cross(vs[2].co - vs[0].co)
            if n.length < 1e-9: return
            if n.dot(vs[0].co - middle) < 0: vs.reverse()
            f = m.bm.faces.new(vs)
            f.material_index, f.smooth = slot, True
            for l in f.loops: l[m.col] = rgba
        for i in range(3):
            j, k = (i + 1) % 3, (i + 2) % 3
            key = lambda a, b, c: tuple({i: a, j: b, k: c}[n] for n in range(3))
            for a in (-1, 1):
                if shown(i, a): put(*(vert(key(a, b, c), i) for b, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))))
                for b in (-1, 1):  # the worn edge between this side and the next
                    if not self.lod and shown(i, a) and shown(j, b): put(vert(key(a, b, -1), i), vert(key(a, b, -1), j), vert(key(a, b, 1), j), vert(key(a, b, 1), i))
        if not self.lod:
            for q in keys:
                if all(shown(n, q[n]) for n in range(3)): put(*(vert(q, n) for n in range(3)))

    def bar(self, x0, x1, y0, y1, z0, z1, colors, bevel=.035, bottom=False, matrix=None, mat='plastic', hide=()):
        """A block on its own. `bottom` says that it can be seen from below, `hide` which sides cannot be seen."""
        x0, x1, z0, z1 = min(x0, x1), max(x0, x1), min(z0, z1), max(z0, z1)
        tint(self.m, self.tone(colors))
        hide = set(hide) | (set() if bottom else {'-y'})
        if matrix is None: hide |= self.hidden(x0, x1, y0, y1, z0, z1)
        # High up, a worn edge is thinner than a pixel.
        c = 0 if self.lod or matrix is None and y0 > 8.5 else min(bevel, (x1 - x0) * .35, (y1 - y0) * .35, (z1 - z0) * .35)
        ends = ((x0, x1), (y0, y1), (z0, z1))
        def corner(key, side):
            at_ = lambda n: ends[n][key[n] > 0] - (key[n] * c if n != side and '-+'[key[n] > 0] + 'xyz'[n] not in hide else 0)
            return Vector((at_(0), at_(1), at_(2)))
        self.hull(corner, hide, matrix, mat)

    def run(self, x0, x1, y0, y1, z0, z1, colors, long=2.8, hide=(), **k):
        """A row of blocks along the longer way. Where they meet there is nothing to see."""
        if self.lod: long *= 3
        x0, x1, z0, z1 = min(x0, x1), max(x0, x1), min(z0, z1), max(z0, z1)
        along = x1 - x0 > z1 - z0
        a, b = (x0, x1) if along else (z0, z1)
        n = max(1, round((b - a) / long))
        way = 'x' if along else 'z'
        for i in range(n):
            p, q = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
            inner = set(hide) | ({'-' + way} if i else set()) | ({'+' + way} if i < n - 1 else set())
            self.bar(*((p, q, y0, y1, z0, z1) if along else (x0, x1, y0, y1, p, q)), colors, hide=inner, **k)

    def stack(self, x0, x1, y0, y1, z0, z1, n, colors, long=None, **k):
        """Blocks one on top of another, taking the colors in turn."""
        if self.lod: n = max(1, n // 3)
        for i in range(n):
            inner = ({'-y'} if i else set()) | ({'+y'} if i < n - 1 else set())
            self.bar(x0, x1, y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n, z0, z1, colors[i % len(colors)], hide=inner, bottom=True, **k)

    def studs(self, x0, x1, z0, z1, y, colors, matrix=None, seg=6):
        """As many studs as fit."""
        if self.lod: return
        x0, x1, z0, z1 = min(x0, x1), max(x0, x1), min(z0, z1), max(z0, z1)
        nx, nz = int((x1 - x0) / STUD + .01), int((z1 - z0) / STUD + .01)
        for i in range(nx):
            for k in range(nz):
                tint(self.m, self.tone(colors) if isinstance(colors, int) else colors[0])
                self.m.stud((x0 + x1) / 2 + (i - (nx - 1) / 2) * STUD, y, (z0 + z1) / 2 + (k - (nz - 1) / 2) * STUD, seg, matrix=matrix)

    def merlons(self, x0, x1, z0, z1, y, step=2.7, size=.7, colors=STONE, bare=False):
        """Stepped teeth along the top of a wall, a stud pattern on each."""
        x0, x1, z0, z1 = min(x0, x1), max(x0, x1), min(z0, z1), max(z0, z1)
        along = x1 - x0 > z1 - z0
        a, b = (x0, x1) if along else (z0, z1)
        n = max(1, round((b - a) / step))
        c = (z0 + z1) / 2 if along else (x0 + x1) / 2
        for i in range(n):
            p = a + (b - a) * (i + .5) / n
            x, z = (p, c) if along else (c, p)
            w, t = (size * .95, .25) if along else (.25, size * .95)
            tone = self.tone(colors)
            self.bar(x - w, x + w, y, y + .28, z - t, z + t, tone, bevel=0)
            w, t = (size * .5, .25) if along else (.25, size * .5)
            self.bar(x - w, x + w, y + .28, y + .63, z - t, z + t, tone, bevel=0)
            if bare: continue
            self.studs(x - w, x + w, z - .2, z + .2, y + .63, tone) if along else self.studs(x - .2, x + .2, z - t, z + t, y + .63, tone)

    # ---- the hoop
    def ring(self, r0, r1, n, z0, z1, colors, matrix, back=False, bevel=.04, mat='plastic'):
        """Stones of a hoop about the middle, facing +z, taking the colors in turn. `back` says that it stands free."""
        hide = {'-x', '+x'} | (set() if back else {'-z'})
        c = 0 if self.lod else bevel
        for i in range(n):
            tint(self.m, colors[i % len(colors)])
            def corner(key, side):
                a = (i + key[0] / 2) * math.tau / n
                r = (r1 if key[1] > 0 else r0) - (key[1] * c if side != 1 else 0)
                z = (z1 if key[2] > 0 else z0) - (key[2] * c if side != 2 and (back or key[2] > 0) else 0)
                return Vector((r * math.sin(a), r * math.cos(a), z))
            self.hull(corner, hide, matrix, mat)

    def teeth(self, n, r, long, wide, z0, z1, matrix, back=False):
        """Stepped ivory teeth, pointing in."""
        for i in range(n):
            T = matrix @ rot('Z', (i + .5) * 360 / n)
            for k in range(2):
                f, thin = 1 - k * .3, (z1 - z0) * .13 * k
                far = r - long * (k + 1) / 3 * 1.4
                hide = {'+y'} | (set() if back else {'-z'})
                self.bar(-wide * f / 2, wide * f / 2, far, r - long * k / 3 + .02, z0 + (thin if back else 0), z1 - thin, IVORY[k], bevel=.03 if back else .012, bottom=True, matrix=T, hide=hide)

    def emblem(self, r, matrix, n=16, deep=.12):
        """The hoop as a relief on a wall: a banded ring, teeth, and a sun in the middle."""
        if self.lod: n = 12
        self.ring(r * .8, r, n, 0, deep, (PALE[0], TURQUOISE[0], PALE[1], LAPIS[1]), matrix, bevel=.02)
        self.ring(r * .73, r * .8, n, 0, deep * 1.4, (GOLD,), matrix, bevel=.012)
        self.teeth(8 if not self.lod else 6, r * .74, r * .26, r * .2, 0, deep, matrix)
        if self.lod: return
        tint(self.m, LAPIS[2])
        self.m.lathe([(r * .74, deep * .3), (0, deep * .3)], n, matrix=matrix @ rot('X', 90))
        tint(self.m, GOLD)
        self.m.lathe([(r * .27, 0), (r * .27, deep * .85), (r * .24, deep), (0, deep)], 12, matrix=matrix @ rot('X', 90))
        tint(self.m, TURQUOISE[2])
        self.m.lathe([(r * .15, deep), (r * .15, deep * 1.35), (r * .11, deep * 1.5), (0, deep * 1.5)], 10, matrix=matrix @ rot('X', 90))

    def frieze(self, axis, d, u0, u1, v0, v1, step=1.0, out=.03):
        """A band of colored tiles, stepping up and down like dunes."""
        n = max(1, round((u1 - u0) / (step * (3 if self.lod else 1))))
        k = (v1 - v0) / 3
        for i in range(n):
            a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
            if self.lod:
                self.face(axis, d, a, b, v0, v1, (TURQUOISE + LAPIS)[i % 6])
                continue
            h = (1, 2)[i % 2]
            self.face(axis, d, a, b, v0, v0 + k * h, TURQUOISE, .02, drawn=True)
            self.face(axis, d, a, b, v0 + k * h, v1, LAPIS, .02, drawn=True)
            if h == 1:
                w = (b - a) * .22
                mid = (a + b) / 2
                self.face(axis, d, mid - w, mid + w, v0 + k * 1.75, v0 + k * 1.75 + w * 2, GOLD, .015, out + .04)
