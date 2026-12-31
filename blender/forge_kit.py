"""The Cinder Forge's smiths: its iron, brass and stone, and every part that is used more than once, from a rivet to a gear wheel.

A `Smith` is the temple's `Builder` with other colors and other tools. As there, whatever lies on a wall is drawn in a frame `T`:
x to the right, y up, z out of the wall. Everything is in the hall's own meters (forge_plan.py)."""
from temple_ornament import FINISH, Carver, at, disc, place, rot
from temple import GILT
from temple_plan import minus
from kit import *

FINISH.update({
    # Stone, from the shade under the roof to the coping that hands and ropes have worn pale.
    'basalt': ('plastic', 0x5C6374), 'basalt2': ('plastic', 0x687082), 'basalt3': ('plastic', 0x505666), 'basalt4': ('plastic', 0x747C8E),
    'coping': ('plastic', 0xA4A9B4), 'coping2': ('plastic', 0x959BA8), 'mortar': ('plastic', 0x2B2E37), 'flag': ('plastic', 0x8B92A1), 'flag2': ('plastic', 0x7E8595), 'flag3': ('plastic', 0x9AA1AF),
    # The rock of the cave: what the fire has reddened, what water has left on it, and what stands over lava.
    'cinder': ('plastic', 0x57494F), 'cinder2': ('plastic', 0x4B4854), 'scorch': ('plastic', 0x5E2A20), 'moss': ('plastic', 0x33564A), 'drip': ('plastic', 0x6C6660), 'drip2': ('plastic', 0x7D746B),
    'clay': ('plastic', 0x9A5A3E), 'clay2': ('plastic', 0xB06C48), 'clay3': ('plastic', 0x844A35), 'sand': ('plastic', 0xB89468),
    # Iron: soot on what nobody touches, a gray that catches the light on what stands in front of it, and bare metal on edges.
    'soot': ('plastic', 0x363B46), 'iron': ('plastic', 0x3A3E49), 'iron2': ('plastic', 0x4A4F5C), 'gun': ('plastic', 0x6A7180), 'plate': ('plastic', 0x555B69), 'red': ('plastic', 0x8E2F26), 'red2': ('plastic', 0x6E2621),
    'steel': ('gold', 0x9BA3B0), 'brass': ('gold', 0xE2A63A), 'bronze2': ('gold', 0xA8682E), 'copper': ('gold', 0xC8703E),
    # The island's own columns, where they close around the hall, and iron that has stood in the rain.
    'crag': ('plastic', 0x443B50), 'crag2': ('plastic', 0x51475D), 'crag3': ('plastic', 0x393145), 'crag4': ('plastic', 0x655A70), 'plate2': ('plastic', 0x434956),
    'verdi': ('plastic', 0x3FA391), 'verdi2': ('plastic', 0x2F8578), 'verdi3': ('plastic', 0x4FAE9A), 'soil': ('plastic', 0x4A3A2C), 'brick2': ('plastic', 0x7C4434), 'brick3': ('plastic', 0x6A392D), 'wood': ('plastic', 0x7A4F31), 'wood2': ('plastic', 0x8C5D3A), 'leather': ('plastic', 0x6B3B24),
    'coal': ('plastic', 0x1B1C21), 'ore': ('plastic', 0x8A4B3A), 'paper': ('plastic', 0xFFF8E4), 'ink': ('plastic', 0x16305C),
    # The metals that the casting floor asks for, in its own colors.
    # What glows by itself in the color it has, and gives no light: embers, and hot iron seen through a slot.
    'ember': ('hot', 0xFF5A14), 'embers': ('hot', 0xB82A08), 'deep': ('hot', 0x4A0E04), 'hot': ('hot', 0xFFB04A), 'day': ('hot', 0x9CC4E8), 'white': ('hot', 0xF6F9FF),
})
# The floors, as dark as a forge leaves them: setts of basalt, stone that metal has been spilled on, and what feet have worn bright.
FINISH.update({'sett': ('plastic', 0x434956), 'sett2': ('plastic', 0x4D5463), 'sett3': ('plastic', 0x393E49), 'burnt': ('plastic', 0x41332F), 'burnt2': ('plastic', 0x352C2D), 'worn': ('plastic', 0x6F7685), 'worn2': ('plastic', 0x646B7A), 'tread': ('plastic', 0x434956)})
SETTS = ('sett', 'sett2', 'sett', 'sett3', 'sett2', 'sett3')
STONES = ('basalt', 'basalt2', 'basalt', 'basalt3', 'basalt4', 'basalt')
BRICKS = ('clay', 'clay2', 'clay3', 'clay')
HOT = .08


def path(points, bend=.5, steps=4):
    """A line through the points with its corners rounded: places, and the way it goes at each."""
    p, out = [Vector(q) for q in points], []
    for i, q in enumerate(p):
        if i in (0, len(p) - 1): out.append(q); continue
        a, b = p[i - 1] - q, p[i + 1] - q
        k = min(bend, a.length * .49, b.length * .49)
        a, b = q + a.normalized() * k, q + b.normalized() * k
        out += [a.lerp(q, t).lerp(q.lerp(b, t), t) for t in (j / steps for j in range(steps + 1))]
    return out


class Smith(Carver):
    KINDS = {'glow': 'glow', 'fire': 'flame', 'cloth': 'cloth', 'flag': 'flag'}

    def use(self, col):
        kind, color = FINISH[col]
        self.m.tint = (*srgb(color), GILT if kind == 'gold' else HOT) if kind in ('gold', 'hot') else srgb(color)
        return self.KINDS.get(kind, 'ornament')

    # ---- iron
    def rivet(self, T, x, y, z=0, r=.055, col='steel'):
        if self.lod: return
        self.m.lathe([(r, 0), (r * .8, r * .55), (0, r * .75)], 6, self.use(col), T @ at(x, y, z) @ rot('X', 90), True)

    def rivets(self, T, x0, y0, x1, y1, step=.4, z=0, r=.055, col='steel'):
        """A row of them, from one end to the other."""
        n = max(1, round(math.hypot(x1 - x0, y1 - y0) / step))
        for i in range(n + 1): self.rivet(T, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, z, r, col)

    def plate(self, T, x0, x1, y0, y1, z=0, thick=.05, col='plate', step=.42, r=.05, edge=.1, cut=.02, bolt='steel'):
        """An iron plate riveted to what is behind it."""
        self.slab(T, x0, x1, y0, y1, z, z + thick, col, cut)
        if not step or x1 - x0 < 3 * edge: return
        z += thick
        for y in (y0 + edge, y1 - edge): self.rivets(T, x0 + edge, y, x1 - edge, y, step, z, r, bolt)
        n = round((y1 - y0 - 2 * edge) / step)
        for x in (x0 + edge, x1 - edge):
            for i in range(1, n): self.rivet(T, x, y0 + edge + (y1 - y0 - 2 * edge) * i / n, z, r, bolt)

    def ibeam(self, a, b, wide=.4, high=.6, col='iron', across=(0, 0, 1), t=.07, edge=None):
        """A rolled girder: two flanges and a web. `across` is the way its flanges are wide."""
        a, b, across = Vector(a), Vector(b), Vector(across).normalized()
        up = across.cross(b - a).normalized() * (high / 2 - t / 2)
        if self.lod: self.bar([a, b], wide, high, col, across); return
        self.bar([a, b], t, high - t, col, across, 0)
        for s in (-1, 1): self.bar([a + up * s, b + up * s], wide, t, edge or col, across, .3)

    def lattice(self, a, b, high=.9, wide=.3, col='iron', up=(0, 1, 0), step=None, rod=.09, edge=None):
        """An open girder: two rails, with crossing bars and an upright at each joint."""
        a, b, up = Vector(a), Vector(b), Vector(up)
        along = b - a
        across = up.cross(along).normalized()
        for s in (-1, 1): self.bar([a + up * s * high / 2, b + up * s * high / 2], wide, .12, edge or col, across, .3)
        n = max(1, round(along.length / (step or high * 1.1)))
        if self.lod: n = max(1, n // 3)
        for i in range(n):
            p, q = a + along * i / n, a + along * (i + 1) / n
            h = up * (high / 2 - .06)
            self.bar([p - h, q + h], rod, rod * .6, col, across, 0); self.bar([p + h, q - h], rod, rod * .6, col, across, 0)
            if i and not self.lod: self.bar([p - h, p + h], rod * 1.2, rod, col, across, 0)

    def rod(self, a, b, r, col, seg=8):
        """A round bar with closed ends."""
        a, b = Vector(a), Vector(b)
        T = Matrix.Translation(a) @ Vector((0, 1, 0)).rotation_difference(b - a).to_matrix().to_4x4()
        self.turned(T, [(0, 0), (r, 0), (r, (b - a).length), (0, (b - a).length)], seg, col, True)

    # ---- pipes
    def pipe(self, points, r, col='gun', seg=12, bend=None, collar='iron2', every=2.4, bolts=True, ends=True):
        """A pipe through some points, with bolted flanges at its ends, before and after its bends, and along its length."""
        line = path(points, bend or r * 2.4, 1 if self.lod else 4)
        n = max(6, seg // 2) if self.lod else seg
        side, rings = None, []
        for i, p in enumerate(line):
            d = (line[min(len(line) - 1, i + 1)] - line[max(0, i - 1)]).normalized()
            if side is None: side = d.orthogonal().normalized()
            side = (side - d * side.dot(d)).normalized(); up = d.cross(side)
            rings.append([p + side * r * math.cos(k * math.tau / n) + up * r * math.sin(k * math.tau / n) for k in range(n)])
        self.skin(rings, col)
        if self.lod or not collar: return
        pts = [Vector(p) for p in points]
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            d, long = (b - a).normalized(), (b - a).length
            k = bend or r * 2.4
            s, e = (.0 if i == 0 else min(k, long * .49) + .03), long - (0 if i == len(pts) - 2 else min(k, long * .49) + .03)
            if not ends: s, e = (s or 1e9), e
            m = max(1, round((e - s) / every))
            for j in range(m + 1): self.flange(a + d * (s + (e - s) * j / m), d, r, collar, bolts)

    def flange(self, p, way, r, col='iron2', bolts=True):
        T = Matrix.Translation(p) @ Vector((0, 1, 0)).rotation_difference(Vector(way)).to_matrix().to_4x4()
        t = min(.07, r * .3)
        self.turned(T, [(r * .95, -t), (r * 1.32, -t), (r * 1.32, t), (r * .95, t)], 12, col, False)
        if bolts and r > .16:
            for k in range(6): self.turned(T @ rot('Y', k * 60 + 30) @ at(r * 1.17, 0, 0), [(0, -t * 1.7), (r * .08 + .012, -t * 1.7), (r * .08 + .012, t * 1.7), (0, t * 1.7)], 5, 'steel', False)

    # ---- wheels
    def ring(self, T, r, wide, thick, col, seg=32, smooth=True):
        """A flat hoop about the axis z of its frame."""
        t = thick / 2
        self.turned(T @ rot('X', 90), [(r - wide, t), (r - wide, -t), (r, -t), (r, t), (r - wide, t)], seg, col, smooth)

    def gear(self, T, r, teeth, thick=.3, col='iron2', rim='steel', spokes=6, hub='brass'):
        """A cast wheel with teeth, seen from both sides, about the axis z of its frame."""
        t = thick / 2
        if self.lod: self.ring(T, r, r * .25, thick, col, 16); self.turned(T @ rot('X', 90), [(0, -t), (r * .2, -t), (r * .2, t), (0, t)], 8, hub); return
        k = math.tau / teeth
        out = [(q * math.cos((i + f) * k), q * math.sin((i + f) * k)) for i in range(teeth) for f, q in ((-.3, r * .9), (-.16, r), (.16, r), (.3, r * .9))]
        ins = [(r * .74 * math.cos(math.atan2(y, x)), r * .74 * math.sin(math.atan2(y, x))) for x, y in out]
        b, n = bmesh.new(), len(out)
        rows = [[b.verts.new((x, y, z)) for x, y in ps] for ps, z in ((ins, t), (out, t), (out, -t), (ins, -t))]
        for p, q in zip(rows, rows[1:] + rows[:1]):
            for i in range(n): b.faces.new((p[i], q[i], q[(i + 1) % n], p[(i + 1) % n]))
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        for e in b.edges: e.smooth = False
        self.m.add(b, self.use(col), T, False)
        self.ring(T, r * .86, r * .05, thick * 1.2, rim, 28)
        for i in range(spokes):
            a = i * math.tau / spokes; c, s = math.cos(a), math.sin(a)
            self.bar([(r * .12 * c, r * .12 * s, 0), (r * .77 * c, r * .77 * s, 0)], thick * .5, [r * .17, r * .1], col, (0, 0, 1), .3, T)
        self.hub(T, r * .22, thick * 1.7, hub)

    def hub(self, T, r, thick, col='brass'):
        t = thick / 2
        self.turned(T @ rot('X', 90), [(0, -t), (r * .7, -t), (r, -t * .7), (r, t * .7), (r * .7, t), (r * .42, t), (r * .42, t * 1.25), (0, t * 1.25)], 14, col)

    def handwheel(self, T, r, col='red', stem=.3):
        """What a valve is turned by. It stands `stem` out from its frame."""
        P = T @ at(0, 0, stem)
        self.m.torus(r, r * .1, 8 if self.lod else 18, 3 if self.lod else 6, self.use(col), P @ rot('X', 90))
        if self.lod: return
        for k in range(5):
            a = k * math.tau / 5; self.bar([(0, 0, 0), (r * math.cos(a), r * math.sin(a), 0)], r * .1, r * .13, col, (0, 0, 1), .2, P)
        self.turned(T @ rot('X', 90), [(r * .11, 0), (r * .11, stem + .03), (r * .2, stem + .03), (r * .2, stem + .09), (0, stem + .1)][::1], 8, 'brass')

    def gauge(self, T, r=.2, turn=40):
        """A dial without a word on it: ticks, a red stretch and a needle."""
        self.turned(T @ rot('X', 90), [(r, 0), (r, .09), (r * .88, .11), (r * .84, .07)], 16, 'brass')
        self.relief(T, disc(r * .86, 16), .07, 'paper')
        if self.lod: return
        for k in range(9):
            a = math.radians(225 - k * 270 / 8); R = T @ rot('Z', math.degrees(a) - 90)
            self.relief(R, [(-r * .035, r * .6), (r * .035, r * .6), (r * .035, r * .78), (-r * .035, r * .78)], .08, 'red' if k > 6 else 'soot', 0, .06)
        self.relief(T @ rot('Z', turn), [(-r * .07, -r * .18), (r * .07, -r * .18), (0, r * .68)], .095, 'soot', 0, .06)
        self.relief(T, disc(r * .1, 8), .105, 'brass', 0, .06)

    # ---- chains, lamps, grates
    def chain(self, a, b, size=.3, col='gun'):
        """Links from a to b, each a quarter turn from the last."""
        a, b = Vector(a), Vector(b)
        d = b - a
        if self.lod: self.bar([a, b], size * .4, size * .4, col, d.orthogonal(), 0); return
        n = max(1, round(d.length / (size * .72)))
        R = Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4()
        for i in range(n): self.link(Matrix.Translation(a + d * (i + .5) / n) @ R @ rot('Y', 45 + 90 * (i % 2)), size, col)

    def link(self, T, size, col):
        h, w, t = size * .5, size * .3, size * .085
        ring = [(w * math.sin(k), (h - w) * (1 if math.cos(k) > 0 else -1) + w * math.cos(k)) for k in (math.radians(q) for q in (20, 90 - 1, 91, 160, 200, 269, 271, 340))]
        b, n = bmesh.new(), len(ring)
        rows = []
        for i, (x, y) in enumerate(ring):
            o = Vector((x, y - (h - w) * (1 if y > 0 else -1), 0)).normalized()
            rows.append([b.verts.new(Vector((x, y, 0)) + o * p + Vector((0, 0, q))) for p, q in ((t, 0), (0, t), (-t, 0), (0, -t))])
        for i in range(n):
            p, q = rows[i], rows[(i + 1) % n]
            for k in range(4): b.faces.new((p[k], p[(k + 1) % 4], q[(k + 1) % 4], q[k]))
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        self.m.add(b, self.use(col), T, False)

    def hook(self, T, size=.5, col='steel'):
        """It hangs from its frame's origin."""
        s = size
        self.turned(T, [(0, -.3 * s), (.13 * s, -.3 * s), (.13 * s, 0), (0, 0)], 8, 'brass')
        self.bar([Vector((0, -.3 * s, 0)), Vector((0, -.62 * s, 0))] + [Vector((.27 * s * math.sin(t) - .0, -.89 * s + .27 * s * math.cos(t), 0)) for t in (k * .55 for k in range(9))], [.1 * s] * 2 + [.16 * s, .19 * s, .2 * s, .2 * s, .19 * s, .17 * s, .14 * s, .1 * s, .05 * s], .12 * s, col, (0, 0, 1), .3, T)

    def lamp(self, T, size=.3, hang=0):
        """A lantern in a cage of brass, with its foot at the origin, or hanging that far under it."""
        T, s = T @ at(0, -hang - size * 2.1 if hang else 0, 0), size
        if hang: self.rod(T @ Vector((0, s * 1.9, 0)), T @ Vector((0, s * 2.1 + hang, 0)), .025, 'soot', 5)
        self.turned(T, [(0, 0), (s * .55, 0), (s * .55, s * .18), (s * .4, s * .26)], 10, 'bronze2', False)
        self.turned(T, [(s * .36, s * .24), (s * .42, s * .7), (s * .36, s * 1.3)], 8, 'glow')
        self.turned(T, [(s * .42, s * 1.28), (s * .62, s * 1.3), (s * .3, s * 1.75), (s * .12, s * 1.8), (0, s * 1.95)], 10, 'bronze2')
        for k in range(4 if not self.lod else 0):
            a = (k + .5) * math.pi / 2; x, z = s * .5 * math.cos(a), s * .5 * math.sin(a)
            self.bar([(x, s * .15, z), (x, s * 1.32, z)], s * .07, s * .07, 'brass', (0, 0, 1), 0, T)
        if not self.lod: self.m.torus(s * .5, s * .035, 10, 4, self.use('brass'), T @ at(0, s * .78, 0))

    def grate(self, x0, x1, z0, z1, y, col='iron2', step=.16, along='x'):
        """Bars in a frame in the floor, with embers under them."""
        w = .12
        for a, b, c, d in ((x0, x1, z0, z0 + w), (x0, x1, z1 - w, z1), (x0, x0 + w, z0 + w, z1 - w), (x1 - w, x1, z0 + w, z1 - w)): self.box(a, b, y - .1, y, c, d, 'steel', .008)
        self.flat([(x, y - .085, z) for x, z in ((x0 + w, z0 + w), (x1 - w, z0 + w), (x1 - w, z1 - w), (x0 + w, z1 - w))], 'ember', (0, 1, 0))
        u0, u1 = (z0, z1) if along == 'x' else (x0, x1)
        n = round((u1 - u0 - 2 * w) / step) if not self.lod else 3
        for i in range(1, n):
            u = u0 + w + (u1 - u0 - 2 * w) * i / n
            self.box(*((x0 + w, x1 - w, y - .07, y - .008, u - .03, u + .03) if along == 'x' else (u - .03, u + .03, y - .07, y - .008, z0 + w, z1 - w)), col, 0)

    # ---- stone
    def arch(self, T, x, foot, spring, half, deep, z=0, thick=.5, n=11, cols=('coping', 'basalt4'), key='coping'):
        """The dressed stones around an opening with a round head: jambs in blocks, wedges over them, and a keystone."""
        for s in (-1, 1):
            k = max(1, round((spring - foot) / .62))
            for i in range(k):
                w = thick * (1.25 if i % 2 else 1)
                self.slab(T, *sorted((x + s * half, x + s * (half + w))), foot + (spring - foot) * i / k, foot + (spring - foot) * (i + 1) / k, z - deep, z + .09, cols[i % len(cols)], .025)
        for i in range(n):
            a, b = (math.pi * (i + e) / n for e in (.02, .98))
            r = half + thick * (1.45 if i == n // 2 else 1.2 if i % 2 == 0 else 1)
            ring = [(x + q * math.cos(t), spring + q * math.sin(t)) for q, t in ((half, a), (r, a), (r, b), (half, b), (half, (a + b) / 2))]
            self.relief(T, ring, z + (.16 if i == n // 2 else .09), key if i == n // 2 else cols[i % len(cols)], .025, z - deep)

    def sheet(self, T, pts, z, col):
        """One flat face on a wall."""
        self.flat([T @ Vector((x, y, z)) for x, y in pts], col, T.to_3x3() @ Vector((0, 0, 1)))

    def flat(self, pts, col, way):
        b = bmesh.new(); f = b.faces.new([b.verts.new(p) for p in pts]); f.normal_update()
        if f.normal.dot(Vector(way)) < 0: f.normal_flip()
        self.m.add(b, self.use(col), None, False)

    # ---- what runs
    def molten(self, rows, way=None):
        """Lava as a sheet. Each row lies across the stream: (place, meters down it, meters across, heat, speed) for every point."""
        m = self.m
        s = m.slot('lava')
        paint = lambda p: (min(1, p[1] / 40), p[3], p[2] / 16 + .5, p[4])
        for a, b in zip(rows, rows[1:]):
            for i in range(len(a) - 1):
                quad = [a[i], b[i], b[i + 1], a[i + 1]]
                for tri in ((0, 1, 2), (0, 2, 3)):
                    q = [quad[k] for k in tri]
                    n = (Vector(q[1][0]) - Vector(q[0][0])).cross(Vector(q[2][0]) - Vector(q[0][0]))
                    if n.length < 1e-7: continue
                    if way is not None and n.dot(Vector(way)) < 0: q.reverse()
                    f = m.bm.faces.new([m.bm.verts.new(p[0]) for p in q]); f.material_index, f.smooth = s, False
                    for l, p in zip(f.loops, q): l[m.col] = paint(p)

    def runnel(self, line, wide, y=0, heat=.9, fast=.25, start=0, steps=2):
        """Metal that runs along a line of places on the level, to be seen from above."""
        p, down, rows = [Vector(q) for q in line], start, []
        for i, q in enumerate(p):
            if i: down += (q - p[i - 1]).length
            d = (p[min(len(p) - 1, i + 1)] - p[max(0, i - 1)]); side = Vector((-d.z, 0, d.x)).normalized()
            rows.append([(q + side * wide * (k / steps - .5) + Vector((0, y, 0)), down, wide * (k / steps - .5), heat * (.72 if k in (0, steps) else 1), fast) for k in range(steps + 1)])
        self.molten(rows, (0, 1, 0))
        return down


# ---- the four walls as frames. Along each, x is: north the hall's x, south its x backwards, east its z, west its z backwards.
def north(z): return at(0, 0, z)
def south(z): return at(0, 0, z) @ rot('Y', 180)
def east(x): return at(x, 0, 0) @ rot('Y', -90)
def west(x): return at(x, 0, 0) @ rot('Y', 90)
