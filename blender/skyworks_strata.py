"""The face of Kestrel Rock: sandstone in courses. Massive ones lie between runs of thin ones, soft seams are eaten back, and every course
is broken into blocks by joints of its own. The blocks step in and out, their edges are worn round, and some have fallen away. How finely
all this is worked goes by how close somebody can come who sees it (`seen`), and there is no other kind of face, so nothing changes at a line."""
import functools
from skyworks_kit import *
from skyworks_rock import beside, hash2, noise

FINISH.update({'salt': ('plastic', 0xDCC8A0), 'damp': ('plastic', 0x5C4D3C), 'moss': ('plastic', 0x7E7D4A), 'ochre': ('plastic', 0xB07C46)})
# Eyes: the boat's last hundred meters, the quay, the way up and the grass beside it, the arch, the terrace, the apron, the runway and the east lawn.
EYES = ((-150, 5, 14), (-118, 5, 12), (-112, 5, 45), (-100, 5, -14), (-92, 4, 10), (-76, 4, 7), (-62, 3, 2), (-62, 3, 14), (-52, 4, -6), (-50, 4, 7), (-46, 5, 18), (-42, 6, -4), (-38, 7, 8), (-30, 7.5, 7),
        (-22, 7.6, 7), (-14, 7.6, 9), (-14, 7.6, 21), (-22, 7.6, 24), (0, 7.6, 8), (12, 7.6, 10), (24, 7.6, 12), (0, 7.6, 30), (11, 7.6, 50), (-11, 7.6, 50), (0, 7.6, 90), (30, 7, 24), (37, 7, 2), (33, 7, -15))
FINE, MIDDLE, BROAD = 11, 23, 54  # meters from the nearest eye, to which each way of working the stone goes
DEEP = 1.0  # how far a block goes back into the rock


def near(x, z, y=0):
    """Whether somebody on the way up sees what lies on a ledge there: 2 at arm's length, 1 a little farther off, or 0."""
    d = beside(x, z)
    return 2 if d < 9 and y < 13.5 or d < 11.5 and y < 9 else 1 if d < 25 and y < 23 else 0


def seen(net, x, y, z, nx, nz):
    """How far the nearest eye is that this face can be seen from, in meters: it looks that way, and no rock is between."""
    k = next((k for k, b in enumerate(net.beds) if b[1] > y), len(net.beds) - 1)
    for d, e in sorted((math.dist((x, y, z), e), e) for e in EYES if (e[0] - x) * nx + (e[2] - z) * nz > 0):
        q = k
        for i in range(2, 40):
            t = i * 1.6 / d
            if t > 1: return d
            v = y + (e[1] - y) * t
            while q and net.beds[q][0] > v: q -= 1
            while q < len(net.beds) - 1 and net.beds[q][1] < v: q += 1
            if v < 85 and net.deep(q, x + nx + (e[0] - x) * t, z + nz + (e[2] - z) * t) > .8: break
        else: return d
    return 99


@functools.lru_cache(None)
def courses(k, low, high, out, level):
    """A bed's courses from its foot up: (foot, top, what it is). A coarser level leaves joints out, and never has one where a finer has none."""
    tall, y, i, rows = high - low, low, 0, []
    def put(t, what): nonlocal y; rows.append((y, min(high, y + t), what)); y = rows[-1][1]
    if out < -.5: rows = [(low, low + .2 * tall, 'soft'), (low + .2 * tall, low + .72 * tall, 'thin'), (low + .72 * tall, high, 'soft')]
    elif tall < 1.4: rows = [(low, high, 'mass')]
    else:
        heavy = hash2(k, 1, 81) < .6
        while high - y > .02:
            left = high - y
            if heavy:
                t = .8 + 1.1 * hash2(i, k, 82); put(left if left - t < .4 else t, 'mass')
            else:
                for n in range(2 + int(3 * hash2(i, k, 83))):
                    t = .13 + .25 * hash2(n, i + 7 * k, 84)
                    if high - y < t + .12: break
                    put(t, 'thin')
                    if hash2(n, i + 7 * k, 85) < .5 and high - y > .5: put(.06 + .08 * hash2(n, i + 7 * k, 86), 'soft')
                if high - y < .4 and high - y > .02: put(high - y, 'thin')
            heavy = not heavy; i += 1
    if level < 2: return rows
    if level > 2: n = max(1, round(tall / 2.6)); return [(low + tall * i / n, low + tall * (i + 1) / n, 'mass') for i in range(n)]
    merged = []
    for a, b, what in rows:
        kind = 'mass' if what == 'mass' else 'run'
        if merged and merged[-1][2] == kind == 'run': merged[-1] = (merged[-1][0], b, 'mass' if 'mass' in (kind, merged[-1][2]) else 'run')
        else: merged.append((a, b, kind))
    # A run is two courses at least, or from the sea all beds would look alike.
    return [row for a, b, w in merged for row in ([(a, b, 'mass')] if w == 'mass' else [(a, b, 'thin')] if b - a < .5 else [(a, a + .38 * (b - a), 'thin'), (a + .38 * (b - a), b, 'thin')])]


class Outline:
    """The edge of a bed as a line with a length: the place and the way out at any distance along it."""
    def __init__(self, net, k, line):
        pts = [((3 * a[0] + b[0]) / 4 if e else (a[0] + 3 * b[0]) / 4, (3 * a[1] + b[1]) / 4 if e else (a[1] + 3 * b[1]) / 4) for a, b in zip(line, line[1:] + line[:1]) for e in (1, 0)]
        self.pts, self.run = pts, [0]
        for a, b in zip(pts, pts[1:] + pts[:1]): self.run.append(self.run[-1] + math.dist(a, b))
        self.long, self.side, self.deep = self.run[-1], 1, lambda x, z: net.deep(k, x, z)
        votes = 0
        for i in range(0, len(pts), max(1, len(pts) // 12)): (x, z), (nx, nz) = self.at(self.run[i]), self.out(self.run[i]); votes += 1 if net.deep(k, x + nx, z + nz) < net.deep(k, x - nx, z - nz) else -1
        self.side = 1 if votes >= 0 else -1

    def at(self, s):
        import bisect
        s %= self.long; j = min(len(self.pts) - 1, max(0, bisect.bisect_right(self.run, s) - 1))
        a, b = self.pts[j], self.pts[(j + 1) % len(self.pts)]; t = (s - self.run[j]) / max(1e-6, self.run[j + 1] - self.run[j])
        return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t

    def out(self, s, r=.7):
        a, b = self.at(s - r), self.at(s + r); l = max(1e-6, math.dist(a, b))
        return (b[1] - a[1]) / l * self.side, -(b[0] - a[0]) / l * self.side


    def room(self, x, z, nx, nz, far):
        """How far in one can go from here, up to `far`, without coming out on another side of the rock. At a corner the way in swings
        round, so every place has to be asked for itself."""
        t, last = 0, self.deep(x, z)
        while t < far:
            now = self.deep(x - nx * (t + .3), z - nz * (t + .3))
            if now < min(.05, last): break
            t += .3; last = now
        return min(t, far)


def tone(shade_of, col, k, own, what, low):
    """The colors of one block: buff and gray, each a little its own, bleached at its upper edge, dark where the wet comes down, and
    here and there gray-green. By the sea it is wet, with weed."""
    base = 'bed3' if own > .62 else 'bed4' if own < .22 else 'bed0'
    bed = .76 + .42 * hash2(k, 5, 34)  # some beds are darker than others right around the rock
    if what == 'soft': col, base = 'damp', col
    def tint(x, y, z, up, shade=1):
        s = shade * bed * (.84 + .28 * own) * (.82 + .32 * hash2(round(x * 23), round(z * 23), round(y * 9)))
        if y < 1.5: return shade_of('wet', s, 'weed', .7 if own > .35 and y > .2 else .25)
        if y < 2.7: return shade_of(col, .55 * s, 'weed', .4 if own > .5 else .15)
        wet, old = float(noise(x * .8, z * .8, 12)), float(noise(x * .23 + 3, z * .23 + y * .17, 8))
        if wet > .38: return shade_of(col, s * .82, 'damp', min(.6, 1.3 * (wet - .38) + .2))
        if up > .9: return shade_of(col, 1.04 * s, 'salt', .32)
        if old > .4: return shade_of(col, s, 'moss', min(.3, old - .15))
        return shade_of(col, s * (.9 + .12 * up), base, .45)
    return tint


def block(face, way, s0, s1, y0, y1, e, level, tint, own, back=DEEP, below=DEEP, top=None, thin=False, open_=(True, True, True, True)):
    """One block between two joints. Its edges are worn round, its upper corners may be chipped, and it goes `back` into the rock.
    `open_` says which of its other sides show: its foot, its top, its first end and its last."""
    long, tall = s1 - s0, y1 - y0
    fine = level < 2
    b = min(.28 * tall, long * .22, (.03 + .07 * own) * (1 if fine else 1.3)) * (1.7 if own > .85 else 1)
    ends = [s0, s0 + b * .9] + [s0 + long * i / n for n in [max(1, round(long / (.8, 1.7, 2.4, 3.4, 5)[level]))] for i in range(1, n)] + [s1 - b * .9, s1]
    if level > 2 or level and thin: ends = [ends[0], *ends[2:-2], ends[-1]]
    ends = sorted(set(ends)); m = len(ends) - 1
    rows = [(y0, -b * .55), (y0 + b * .7, 0)] if fine and not thin else [(y0, 0)]
    if level == 0 and not thin and tall > .5:
        n = round(tall / .42); rows += [(y0 + b * .7 + (tall - 1.7 * b) * (i + .5 * (hash2(i, round(s0 * 5), 31) - .5)) / n + q, .09 * (hash2(i + (q > 0), round(s0 * 5), 32) - .55)) for i in range(1, n) for q in (0, .025)]
    elif tall > .75 and fine: rows += [(y0 + tall * (.4 + .2 * own), .035)]
    rows += [(y1 - b, 0), (y1, -b * 1.1)] if level < 4 else [(y1, 0)]
    (ax, az), (bx, bz) = way.at(s0), way.at(s1)
    turn = (.16 if fine else .1) * (hash2(round(s0 * 7), round(y0 * 5), 21) - .5) * min(1, long)
    dip = .05 * (hash2(round(s0 * 7), round(y0 * 5), 22) - .5) if fine else 0
    chip = [int(4 * hash2(round(s0 * 9), round(y0 * 9), 23)) for _ in (0,)][0] if fine and not thin and own < .75 else 9
    grid = []
    for i, s in enumerate(ends):
        t = (s - s0) / long; (x, z), (nx, nz) = way.at(s), way.out(s)
        # Straighter than the line it follows: stone breaks flat.
        w = .55 if long < 3.2 else .25
        x += (ax + (bx - ax) * t - x) * w; z += (az + (bz - az) * t - z) * w
        edge = -b if i in (0, m) and level < 3 and not (level and thin) else 0
        col = []
        for r, (y, o) in enumerate(rows):
            rough = (.13 if level == 0 and not thin else .075 if fine else .12) * (hash2(round(s * 17), round(y * 17), 24) - .5) if 0 < i < m and 0 < r < len(rows) - 1 else 0
            d = e + turn * (t - .5) * 2 + edge + o + rough
            v = y + (dip * (t - .5) * 2 if 0 < r < len(rows) - 1 else 0)
            if level == 0 and not thin and 1 < r < len(rows) - 2: v += .16 * (hash2(round(s * 17), r // 2, 33) - .5)  # no seam in it runs straight
            if chip in (0, 1) and r >= len(rows) - 2 and i in ((0, 1) if chip == 0 else (m - 1, m)): d -= .1 + .12 * own; v -= .05 if r == len(rows) - 2 else 0
            col.append((Vector((x + nx * d, v, z + nz * d)), (v - y0) / tall))
        deep = lambda far, y: Vector((x - nx * far, y, z - nz * far))
        grid.append((col, deep(way.room(x, z, nx, nz, below), y0), deep(way.room(x, z, nx, nz, back), y1)))
    flip = way.side < 0
    def put(pts, cols, side=None):
        if side is None and flip: pts, cols = pts[::-1], cols[::-1]
        face(pts, cols, side)
    c = lambda q, shade=1, up=None: tint(q[0].x, q[0].y, q[0].z, q[1] if up is None else up, shade)
    for (P, pl, ph), (Q, ql, qh) in zip(grid, grid[1:]):
        for r in range(len(rows) - 1):
            q = (Q[r], P[r], P[r + 1], Q[r + 1]); put([v[0] for v in q], [c(v, .86 if r == 0 and len(rows) > 3 else 1) for v in q])
        q = (P[-1], Q[-1]); lit = top or c(P[-1], 1.0, 1)
        if open_[1]: put([q[0][0], q[1][0], qh, ph], [lit] * 4, 1)
        if open_[0]: put([P[0][0], Q[0][0], ql, pl], [c(P[0], .72, .3), c(Q[0], .72, .3), c(Q[0], .6, .3), c(P[0], .6, .3)], -1)
    for (P, pl, ph), first in ((grid[0], True), (grid[-1], False)):
        if not open_[2 if first else 3]: continue
        pts = [v[0] for v in P] + [Vector((ph.x, y1, ph.z)), Vector((pl.x, y0, pl.z))]; cols = [c(v, .74) for v in P] + [c(P[-1], .55), c(P[0], .55)]
        along = Vector((bx - ax, 0, bz - az)) * (-1 if first else 1)
        if (pts[1] - pts[0]).cross(pts[-1] - pts[0]).dot(along) < 0: pts, cols = pts[::-1], cols[::-1]
        face(pts, cols)


def under(face, way, s0, s1, low, e, deep, tint, level):
    """The underside of a bed that hangs over: it has come away in flakes, more of them farther in."""
    n = max(1, round((s1 - s0) / (.6, 1.3, 2.4, 9, 9)[level])); rows = ((0, .35, .9, 1.5, deep), (0, .9, deep), (0, deep))[min(level, 2)]
    def spot(i, r):
        s = s0 + (s1 - s0) * i / n; (x, z), (nx, nz) = way.at(s), way.out(s); d = max(e - rows[r], -way.room(x, z, nx, nz, 4)) if r else e
        return Vector((x + nx * d, low + (.24 * hash2(round(s * 20), r, 44) if 0 < r < len(rows) - 1 and 0 < i < n else .015), z + nz * d))
    for i in range(n):
        for r in range(len(rows) - 1): p = spot(i, r); face([p, spot(i + 1, r), spot(i + 1, r + 1), spot(i, r + 1)], tint(p.x, max(3, p.y), p.z, .2, .58 + .26 * hash2(i, r, 45)), -1)


def crust(face, net, k, line, bed, shade_of, col, tell):
    """The whole edge of one bed. `tell(x, z, nx, nz, own)` says what is over and under a place: None if nothing is drawn there, or
    how far the underside goes in, the color of an open ledge or None, and how far that goes in."""
    low, high, out = bed
    way = Outline(net, k, line)
    # How finely each few meters are worked. The changes are ragged, for every stretch has a limit a little its own.
    n = max(1, round(way.long / 3.4)); level = []
    for i in range(n):
        s = way.long * (i + .5) / n; (x, z), (nx, nz) = way.at(s), way.out(s, 1.6)
        d = seen(net, x, (low + high) / 2, z, nx, nz) * (.88 + .24 * hash2(i, k, 25))
        level.append(0 if d < FINE else 1 if d < MIDDLE else 2 if d < BROAD else 3 if d < 99 * .88 else 4)
    spans, i = [], 0
    while i < n:
        j = i
        while j + 1 < n and level[j + 1] == level[i]: j += 1
        spans.append((way.long * i / n, way.long * (j + 1) / n, level[i])); i = j + 1
    for a, b, lv in spans:
        rows = courses(k, low, high, out, lv)
        yield lv
        laid = []
        for r, (y0, y1, what) in enumerate(rows):
            tall, s, m, line_ = y1 - y0, a, 0, []
            wide = {'mass': (.75 + .55 * tall, 1.5 * tall), 'thin': (.6 + tall, 1.7), 'soft': (2.2, 1.5)}[what]
            scale = (1, 1.25, 1.7, 2.0, 2.8)[lv]
            while s < b - .01:
                h = hash2(m, r + 40 * k, 26 + round(a) % 7); t = scale * (wide[0] + wide[1] * h); m += 1
                end = b if b - s - t < .55 * scale else s + t
                step = hash2(round(s * 5), r + 9 * k, 28)
                if what == 'mass': e = -.2 + .48 * step if step > .12 else -.66
                elif what == 'thin': e = -.3 + .36 * step if step > .14 else -.6
                else: e = -.42 + .08 * step
                if lv > 1: e = max(1.25 * e, -.55)
                line_.append((s, end, min(e, .1) if low < .5 else e)); s = end
            laid.append(line_)
        # A side shows where what lies against it stands less far out, or not much farther: edges are worn, and nothing is quite straight.
        shows = lambda e, others: any(f < e + .12 for f in others)
        over = lambda r, s, end: [f for p, q, f in laid[r] if p < end and q > s]
        for r, (y0, y1, what) in enumerate(rows):
            last = r == len(rows) - 1
            for m, (s, end, e) in enumerate(laid[r]):
                own = hash2(round(s * 5), r + 9 * k, 27)
                x, z = way.at((s + end) / 2); nx, nz = way.out((s + end) / 2)
                about = tell(x, z, nx, nz, own)
                if not about: continue
                below, top, back = about
                hung = below and not r
                open_ = (not r and not hung or r and shows(e, over(r - 1, s, end)), last or shows(e, over(r + 1, s, end)),
                         not m or laid[r][m - 1][2] < e + .02, m == len(laid[r]) - 1 or laid[r][m + 1][2] <= e + .02)
                paint = tone(shade_of, 'ochre' if own > .955 and what != 'soft' else col, k, own, what, low)
                block(face, way, s, end, y0, y1, out + e, lv, paint, own, back if last else min(DEEP - out, back), min(DEEP - out, back), top if last else None, what != 'mass', open_)
                if hung: under(face, way, s, end, low, out + e, below, paint, lv)
