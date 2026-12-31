"""Kestrel Rock as it is drawn: every bed is a ring of broken blocks around its edge, with cracks between them and the grain of the stone
in layers across them, turf or bare ledge on top, and at the sea a dark band with weed. skyworks_rock.py says where there is rock,
skyworks_growth.py what lives on it."""
import numpy as np
from skyworks_kit import *
from skyworks_rock import PARTS, beds, carved, ceiling, grain, hash2, noise, solid, tilt
from skyworks_strata import Outline, crust, near

STONE = ('bed0', 'bed1', 'bed2', 'bed3', 'bed4')
WEST, NORTH, WIDE, DEEP = -80, -112, 130, 138  # the net: from where, and how far to the east and the south


def shade_of(col, k=1.0, to=None, by=0):
    r = srgb(FINISH[col][1])
    if to: q = srgb(FINISH[to][1]); r = [a + (b - a) * by for a, b in zip(r, q)]
    return (*(min(1, v * k) for v in r), 1)


class Net:
    """Where there is rock in every bed, on a square net."""
    def __init__(self, step, every=1):
        self.step, self.ni, self.nj = step, math.ceil(WIDE / step) + 1, math.ceil(DEEP / step) + 1
        i, j = np.meshgrid(np.arange(self.ni), np.arange(self.nj), indexing='ij')
        x, z = WEST + i.ravel() * step, NORTH + j.ravel() * step
        worn, all_ = grain(x, z), beds()
        self.beds = [(all_[k][0], all_[min(len(all_), k + every) - 1][1], all_[k][2] * (1 if every == 1 else .5), all_[k][3]) for k in range(0, len(all_), every)]
        self.field = [solid(x, (a + b) / 2, z, worn).reshape(self.ni, self.nj) for a, b, *_ in self.beds]

    def spot(self, i, j): return WEST + i * self.step, NORTH + j * self.step

    def deep(self, k, x, z):
        """How deep a place is in a bed."""
        if not 0 <= k < len(self.beds): return -9
        u, v = min(max((x - WEST) / self.step, 0), self.ni - 1.001), min(max((z - NORTH) / self.step, 0), self.nj - 1.001)
        i, j = int(u), int(v); u -= i; v -= j; f = self.field[k]
        return (f[i, j] * (1 - u) + f[i + 1, j] * u) * (1 - v) + (f[i, j + 1] * (1 - u) + f[i + 1, j + 1] * u) * v

    def rings(self, k):
        """The outlines of a bed, each a closed line of places with the rock on its left hand, seen from above with z down."""
        f, go = self.field[k], {}
        def cross(p, q):
            a, b = f[p], f[q]; t = min(.95, max(.05, a / (a - b)))
            (ax, az), (bx, bz) = self.spot(*p), self.spot(*q); return ax + (bx - ax) * t, az + (bz - az) * t
        edge = lambda p, q: (min(p, q), max(p, q))
        spots = {}
        near = f > 0
        mixed = near[:-1, :-1].astype(int) + near[1:, :-1] + near[:-1, 1:] + near[1:, 1:]
        for i, j in np.argwhere((mixed > 0) & (mixed < 4)):
            i, j = int(i), int(j)
            a, b, d, e = (i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)
            for tri in ((a, b, d), (a, d, e)):
                ins = [near[q] for q in tri]
                if all(ins) or not any(ins): continue
                out, back = None, None
                for n in range(3):
                    p, q = tri[n], tri[(n + 1) % 3]
                    if ins[n] and not ins[(n + 1) % 3]: out = edge(p, q); spots[out] = cross(p, q)
                    if not ins[n] and ins[(n + 1) % 3]: back = edge(p, q); spots[back] = cross(q, p)
                go[out] = back
        found = []
        while go:
            first = min(go); line, now = [], first
            while now in go: line.append(spots[now]); now = go.pop(now)
            if len(line) > 5: found.append(line)
        return found


def blocks(line, k, long):
    """An outline cut into blocks of stone: for each its two ends, how far it stands out, and whether it is a crack."""
    n = len(line)
    run = [0]
    for i in range(n): run.append(run[-1] + math.dist(line[i], line[(i + 1) % n]))
    whole, cuts, s = run[-1], [], 0
    i = 0
    while s < whole - long[0] * .6:
        cuts.append(s); h = hash2(i, k, round(line[0][0] * 3) % 97); i += 1
        # Smaller where one walks close by, on the way up.
        x, z = line[max(0, min(n - 1, int(np.searchsorted(run, s, 'right')) - 1))]
        if long[1] < 5 and -50 < x < -17 and -14 < z < 22 and k < 14: s += .3 if h > .86 and i > 1 else .9 + 1.3 * hash2(i, k, 5); continue
        if 4 < long[1] < 5 and z < -84: s += 3.2 + hash2(i, k, 5); continue
        s += .32 if h > .9 and i > 1 and long[1] < 5 else long[0] + (long[1] - long[0]) * hash2(i, k, 5)
    def at_(s):
        j = max(0, min(n - 1, int(np.searchsorted(run, s, 'right')) - 1)); t = (s - run[j]) / max(1e-6, run[j + 1] - run[j]); a, b = line[j], line[(j + 1) % n]
        return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
    pts = [at_(s) for s in cuts]
    for m, s in enumerate(cuts):
        end = cuts[m + 1] if m + 1 < len(cuts) else whole
        yield pts[m], pts[(m + 1) % len(pts)], -.75 if end - s < .4 else (-.24, .04, .04, .32)[int(4 * hash2(m // 2, k, 11))], end - s < .4


def near_face(net, k, face, whole, ledges):
    """The edge of a bed as it is seen from close by, and the ledges on it."""
    low, high, out, kind = net.beds[k]
    def tell(x, z, nx, nz, own):
        if high < 12.6 and z < -2 and carved(x, high, z) < .9: return None  # it looks at the building's wall, a hand away
        open_ = net.deep(k + 1, x + nx * out, z + nz * out) < .95 - (net.beds[k + 1][2] if k + 1 < len(net.beds) else 0)
        # No farther in than the middle of the rock, or it would come out on the other side.
        at_ = lambda t: net.deep(k, x - nx * t, z - nz * t)
        def far(t, slack):
            while t < 4 and at_(t + .4) > at_(t) - slack: t += .4
            return t
        room = far(1.2, .06)
        top, back = None, room
        if open_:
            back = min(2.5, room)
            broad = net.deep(k + 1, x - nx * 2.2, z - nz * 2.2) < 0
            if broad and high > 3.4 and noise(x * .07 + k * .3, z * .07, 5) > -.7: top = shade_of(('turf', 'turf2', 'turf3')[int(own * 3)], .92 + .16 * own)
            # Where the gulls sit: high up, and on the ledges over the path that nobody can climb to.
            elif own > .45 and (high > 12 and not broad or high > 7 and near(x, z, high)): top = shade_of(STONE[kind], 1.05, 'guano', .7)
            else: top = shade_of(STONE[kind], 1.0 + .1 * own, 'salt', .45)
        hangs = k and low > .2 and net.deep(k - 1, x + nx * out, z + nz * out) < .95 - net.beds[k - 1][2]
        return min(3.4 + out, far(.4, 0)) if hangs else 0, top, back
    for line in net.rings(k):
        # A stub that is left over by itself, with nothing on it, is too small to be built of blocks.
        way = Outline(net, k, line); mx, mz = (sum(v[i] for v in line) / len(line) for i in (0, 1))
        if way.long < 9 and net.deep(k + 1, mx, mz) < 0: continue
        for level in crust(face, net, k, line, (low, high, out), shade_of, STONE[kind], tell): whole[0] = int(level < 2)
        n = max(1, round(way.long / 1.7))
        for i in range(n if high > 2.2 else 0):
            s = way.long * (i + .5) / n; (x, z), (nx, nz) = way.at(s), way.out(s); own = hash2(i, k, 29)
            if (about := tell(x, z, nx, nz, own)) and about[1]:
                room = next((e for e in (.6, 1.2, 2, 3, 4.5) if net.deep(k + 1, x - nx * e, z - nz * e) > -.3), 6)
                ledges.append((x + nx * (out - .5), high, z + nz * (out - .5), nx, nz, room, high - low, hash2(own * 91, k, 9)))
    whole[0] = 0


def rock(c):
    """All of it. Gives back the ledges, as (x, y, z, the way out as x and z, how deep the ledge is, how tall its cliff, a number of its own)."""
    net = Net(1.6 if not c.lod else 3.4, 1 if not c.lod else 3)
    m, slot, ledges = c.m, c.m.slot('rock'), []
    keep, whole = m.bm.faces.layers.int.new('keep'), [0]  # the faces that `finished` in skyworks.py must not take for hidden

    def lifted(p):
        """Where a corner is drawn: where the beds' dip puts it, and over the ceiling of a room that is under it."""
        y, room = p.y + tilt(*p), ceiling(p.x, p.z)
        return Vector((p.x, max(y, room[1]) if room and y > room[0] else y, p.z))

    def face(pts, rgba, up=None):
        if up is not None and (pts[1] - pts[0]).cross(pts[2] - pts[0]).y * up < 0:
            pts = pts[::-1]
            if isinstance(rgba, list): rgba = rgba[::-1]
        try: f = m.bm.faces.new([m.bm.verts.new(lifted(p)) for p in pts])
        except ValueError: return
        f.material_index, f.smooth, f[keep] = slot, False, whole[0]
        for l, col in zip(f.loops, rgba if isinstance(rgba, list) else [rgba] * len(pts)): l[m.col] = col
    for k, (low, high, out, kind) in enumerate(net.beds):
        tall = high - low
        n = 1 if c.lod else max(1, round(tall / (.95 if low < 16 else 1.3 if low < 26 else 1.7)))
        worn = .16 if not c.lod else 0
        levels = [low + (tall - worn) * i / n for i in range(n + 1)] + ([high] if worn else [])
        # The layers run right around the bed, each a little farther in or out than the next.
        lean = [0 if i in (0, n) else .16 * (hash2(i, k, 21) - .4) for i in range(n + 1)] + ([-.17] if worn else [])
        if not c.lod: near_face(net, k, face, whole, ledges)
        for line in net.rings(k) if c.lod else ():
            wall, tops = [], []
            for a, b, d, crack in blocks(line, k, (min(2.7, 1.8 + .025 * max(0, low)), 4.1) if not c.lod else (3.6, 6.5)):
                long = math.dist(a, b)
                if long < .05: continue
                nx, nz = (b[1] - a[1]) / long, -(b[0] - a[0]) / long
                if net.deep(k, (a[0] + b[0]) / 2 + nx * .9, (a[1] + b[1]) / 2 + nz * .9) > net.deep(k, (a[0] + b[0]) / 2 - nx * .9, (a[1] + b[1]) / 2 - nz * .9): nx, nz = -nx, -nz
                d = (d if not c.lod else 0) + out
                own = hash2(round(a[0] * 7), round(a[1] * 7), k)
                wall.append((a, b, nx, nz, d, crack, own))
            # Two blocks that stand out alike share their corner, and there is nothing to draw between them.
            joined, corner_ = [], []
            for w, (a, b, nx, nz, d, crack, own) in enumerate(wall):
                a2, _, ux, uz, d2, crack2, _ = wall[(w + 1) % len(wall)]
                l = math.hypot(nx + ux, nz + uz)
                joined.append(crack == crack2 and abs(d - d2) < .01 and l > 1.2); corner_.append(((nx + ux) / max(l, .1), (nz + uz) / max(l, .1)))
            # How the stone is chipped at each corner of a block, at each of its layers.
            chip = lambda x, z, i: (.42 * (hash2(round(x * 9), round(z * 9), i + 50) - .5) if 0 < i else 0) if not c.lod else 0
            sag = lambda x, z, i: .5 * (hash2(round(x * 9), round(z * 9), i + 70) - .5) if 0 < i < n else 0
            for w, (a, b, nx, nz, d, crack, own) in enumerate(wall):
                mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
                (px, pz), (qx, qz) = corner_[w - 1] if joined[w - 1] else (nx, nz), corner_[w] if joined[w] else (nx, nz)
                if high < 12.6 and mz < -2 and carved(mx, high, mz) < .9: continue  # it looks at the building's wall, a hand away
                A = [Vector((a[0] + px * (d + e + chip(*a, i)), y + sag(*a, i), a[1] + pz * (d + e + chip(*a, i)))) for i, (y, e) in enumerate(zip(levels, lean))]
                B = [Vector((b[0] + qx * (d + e + chip(*b, i)), y + sag(*b, i), b[1] + qz * (d + e + chip(*b, i)))) for i, (y, e) in enumerate(zip(levels, lean))]
                (a2, _, ux, uz, d2, crack2, own2) = wall[(w + 1) % len(wall)]
                C = [Vector((a2[0] + ux * (d2 + e + chip(*a2, i)), y + sag(*a2, i), a2[1] + uz * (d2 + e + chip(*a2, i)))) for i, (y, e) in enumerate(zip(levels, lean))]
                # Whether the next bed stands back from this one's edge, and so leaves a ledge.
                open_ = net.deep(k + 1, mx + nx * d, mz + nz * d) < .95 - (net.beds[k + 1][2] if k + 1 < len(net.beds) else 0)
                broad = net.deep(k + 1, mx - nx * 2.2, mz - nz * 2.2) < 0
                grass = open_ and broad and high > 3.4 and noise(mx * .07 + k * .3, mz * .07, 5) > -.7
                old = noise(mx * .11, mz * .11 + high * .06, 8)
                col = STONE[kind]
                for i in range(len(levels) - 1):
                    y = (levels[i] + levels[i + 1]) / 2
                    lit = (.86 + .3 * hash2(i, k, 3) + .3 * (own - .5)) * (.68 if c.lod else 1) * (.55 if crack else 1)
                    last = worn and i == len(levels) - 2
                    if y < 1.5: tint = shade_of('wet', lit, 'weed', .8 if own > .35 and y > .2 else .25)
                    elif y < 2.7: tint = shade_of(col, .5 * lit, 'weed', .45 if own > .5 else .15)
                    elif last and grass: tint = shade_of('turf2', .9 + .2 * own)
                    elif last and not crack: tint = shade_of(col, 1.12 * lit, 'bed3', .5)
                    else: tint = shade_of(col, lit, 'lichen' if old > .25 else 'rust' if old < -.35 else 'bed3', min(.5, abs(old) * (.35 + .5 * hash2(w, i, k))))
                    face([A[i], B[i], B[i + 1], A[i + 1]] if (B[i] - A[i]).cross(Vector((0, 1, 0))).dot(Vector((nx, 0, nz))) > 0 else [B[i], A[i], A[i + 1], B[i + 1]], tint)
                    # From the end of this block to the beginning of the next: the side of the crack, or of whichever stands farther out.
                    if not joined[w]:
                        way = Vector((nx + ux, 0, nz + uz)); dark = tuple(v * .86 for v in tint[:3]) + (1,)
                        q = [B[i], C[i], C[i + 1], B[i + 1]]
                        # The walk around the edge goes on the same way, so the rock is on the same side of it.
                        if (B[i] - A[i]).cross(Vector((0, 1, 0))).dot(Vector((nx, 0, nz))) < 0: q = q[::-1]
                        face(q, dark)
                if open_:
                    far = 2.5 if not c.lod else 3.6
                    drop = .05 + .04 * own
                    p, q = A[-1], B[-1]
                    white = own > .45 and high > 12 and not broad
                    top = shade_of(('turf', 'turf2', 'turf3')[int(own * 3)], .92 + .16 * own) if grass else shade_of(col, 1.0 + .1 * own, 'guano' if white else 'bed3', .4)
                    face([p, q, Vector((b[0] - qx * far, high - drop, b[1] - qz * far)), Vector((a[0] - px * far, high - drop, a[1] - pz * far))], top, 1)
                    if not joined[w]: face([q, C[-1], Vector((a2[0] - ux * far, high - drop - .01, a2[1] - uz * far)), Vector((b[0] - nx * far, high - drop - .01, b[1] - nz * far))], top, 1)
                    room = next((e for e in (.6, 1.2, 2, 3, 4.5) if net.deep(k + 1, mx - nx * e, mz - nz * e) > -.3), 6)
                    if not crack and high > 2.2: ledges.append((mx + nx * (d - .55), high, mz + nz * (d - .55), nx, nz, room, tall, hash2(own * 91, k, 9)))
                if k and net.deep(k - 1, mx + nx * d, mz + nz * d) < .95 - net.beds[k - 1][2] and low > .2:
                    face([A[0], B[0], Vector((b[0] - qx * 1.6, low, b[1] - qz * 1.6)), Vector((a[0] - px * 1.6, low, a[1] - pz * 1.6))], shade_of(col, .8), -1)
                    if not joined[w]: face([B[0], C[0], Vector((a2[0] - ux * 1.6, low, a2[1] - uz * 1.6)), Vector((b[0] - nx * 1.6, low, b[1] - nz * 1.6))], shade_of(col, .78), -1)
        whole[0] = 0
        # What is broad on top: turf that rolls a little, or bare stone. And the roofs of arches and overhangs.
        f, o = net.field[k], net.field[k + 1] if k + 1 < len(net.beds) else np.full_like(net.field[k], -9)
        u = net.field[k - 1] if k else f
        corner = lambda g, t: (g[:-1, :-1] > t).astype(int) + (g[1:, :-1] > t) + (g[:-1, 1:] > t) + (g[1:, 1:] > t)
        inside = corner(f, .55) == 4
        lid = inside & (corner(o, 1.9) < 4)
        def patch(i, j, e):
            q = [(i, j), (i, j + e), (i + e, j + e), (i + e, j)]
            x, z = net.spot(i + e / 2, j + e / 2)
            green = high > 3.4 and o[i, j] < -.4 and noise(x * .07 + k * .3, z * .07, 5) > -.7
            lump = lambda p: high - .06 + (.16 * hash2(*p, k) if green and f[p] > 2 else -.05 * hash2(*p, k))
            tints = [shade_of(('turf', 'turf2', 'turf3')[int(3 * hash2(*p, 31))], .92 + .16 * hash2(*p, 32)) if green else shade_of(STONE[kind], .94 + .16 * hash2(*p, 33), 'lichen' if hash2(*p, 34) > .6 else 'bed3', .3) for p in q]
            P = [Vector((net.spot(*p)[0], lump(p), net.spot(*p)[1])) for p in q]
            face(P, tints, 1)
        # Four cells in one where it can be, away from the edge.
        for i, j in np.argwhere(lid):
            i, j = int(i), int(j)
            if not lid[i, j]: continue
            if not c.lod and lid[i:i + 2, j:j + 2].sum() == 4: lid[i:i + 2, j:j + 2] = False; patch(i, j, 2)
            else: patch(i, j, 1)
        if low > .2:
            roof = inside & (corner(u, 1.7) < 4)
            for i, j in np.argwhere(roof):
                i, j = int(i), int(j)
                if not roof[i, j]: continue
                e = 2 if not c.lod and roof[i:i + 2, j:j + 2].sum() == 4 else 1
                roof[i:i + e, j:j + e] = False
                spot = net.spot(i + e / 2, j + e / 2)
                n = 4 * e if not c.lod and near(*spot, low) > 1 else 1
                # The underside of an arch over the way has come down in slabs, and is not flat.
                hang = lambda u, v: low + .04 + (.34 * hash2(round(u * n) + i * 8, round(v * n) + j * 8, 43) if n > 1 and 0 < u < 1 and 0 < v < 1 else 0)
                for a in range(n):
                    for b in range(n):
                        P = []
                        for u, v in ((a, b), (a, b + 1), (a + 1, b + 1), (a + 1, b)): x, z = net.spot(i + e * u / n, j + e * v / n); P.append(Vector((x, hang(u / n, v / n), z)))
                        face(P, shade_of(STONE[kind], .62 + .22 * hash2(i * 8 + a, j * 8 + b, 41), 'bed4' if (a + b) % 3 else 'damp', .55), -1)
    return ledges


def foam_line(c, mine):
    """The sea's white edge around one part of the rock, wider in one place than in the next."""
    net = Net(1.6 if not c.lod else 3.4)
    for line in net.rings(1):
        for e, (a, b, _, _) in enumerate(blocks(line, 77, (.9, 1.9) if not c.lod else (3, 5))):
            long = math.dist(a, b)
            if long < .1 or not mine(*a): continue
            nx, nz = (b[1] - a[1]) / long, -(b[0] - a[0]) / long
            if net.deep(1, a[0] + nx, a[1] + nz) > net.deep(1, a[0] - nx, a[1] - nz): nx, nz = -nx, -nz
            h, g = hash2(e, 3, 7), hash2(e + 1, 3, 7)
            P = lambda p, d, y: (p[0] + nx * d, y, p[1] + nz * d)
            c.flat([P(a, -.3, .62), P(b, -.3, .62), P(b, 1.1 + 1.6 * g, .16), P(a, 1.1 + 1.6 * h, .16)], 'foam', (0, 1, 0))


def boulder(c, own=0, col='bed1'):
    """A fallen block, a meter and a half across, with its corners off."""
    pts = [(math.cos(a) * r, math.sin(a) * r) for a, r in ((k * math.tau / 7 + .3, .62 + .3 * hash2(k, own, 61)) for k in range(7))]
    rows = [[(x * w + s, y, z * w) for x, z in pts] for y, w, s in ((-.7, .8, 0), (-.05, 1.05, 0), (.5, .95, .06 * own), (.86 - .1 * own, .55, .12))]
    c.skin(rows, col, False)


def foot(c, k):
    """What lies at the foot of a part of the rock: foam, and the blocks that have fallen from it."""
    mine = PARTS[k][3]
    foam_line(c, mine)
    if c.lod: return
    net = Net(1.6)
    for line in net.rings(2):
        for e, (a, b, d, _) in enumerate(blocks(line, 5, (1.6, 4.4))):
            if hash2(e, k, 71) < .58 or not mine(*a) or (abs(a[0]) < 26 and a[1] > -4): continue
            long = max(.1, math.dist(a, b)); nx, nz = (b[1] - a[1]) / long, -(b[0] - a[0]) / long
            if net.deep(2, a[0] + nx, a[1] + nz) > net.deep(2, a[0] - nx, a[1] - nz): nx, nz = -nx, -nz
            for q in range(1 + int(2.4 * hash2(e, k, 72))):
                s = (.7, 1.1, 1.7)[int(3 * hash2(e, q, 73))]; far = 1.0 + 1.5 * q + hash2(e, q, 74); side = 1.6 * (hash2(e, q, 75) - .5)
                place(c, boulder, a[0] + nx * far - nz * side, .15 - .2 * q, a[1] + nz * far + nx * side, 90 * int(4 * hash2(e, q, 76)), s, own=int(3 * hash2(e, q, 77)), col=('bed1', 'bed0', 'wet', 'bed4')[int(4 * hash2(e, q, 78))])
