"""What people walk on: setts of basalt, the iron path from the water to the casting floor, the curb around that floor and the runners
that bring metal to it and take it away, the quay with its coping, and the stairs out of the water."""
from forge_kit import *
from forge_plan import *
from forge_walls import X0, X1, Z0, stones

RUNNER_Y = FLOOR - .03  # how high the metal stands in a runner
DEEP = FLOOR - .1  # and the bottom of what is let into the floor. The island's own ground is just under it
C0, C1, D0, D1 = CAST[0] - RIM, CAST[1] + RIM, CAST[2] - RIM, CAST[3] + RIM  # the hole for the casting floor and its frame
CURB = .5
MIDDLE = 12.6
RUN = ((C0 + .02, -11.5), (5.35, -11.5), (5.35, -9.35), (-.12, -9.35))  # from the floor to the gate, as x and z
TRENCH = .62  # how wide a runner is with its lips
RAILWAY = 5.05, -20.2, -12.75  # the narrow rails: x, and from where to where
PATH = ((19.35, 21.35, -13.7, -7.0), (C1 + CURB, 19.35, -13.7, -11.7))  # the iron path, as x0, x1, z0, z1
GRATES = ((8.0, 10.2, -21.1, -20.55), (15.0, 17.2, -21.1, -20.55), (2.0, 4.3, -8.55, -7.45), (22.4, 24.3, -20.3, -18.9), (22.2, 24.0, -12.6, -11.2))


def trenches():
    w = TRENCH / 2
    out = [(MIDDLE - w, MIDDLE + w, FURNACE[3], D0)]
    for (a, b), (p, q) in zip(RUN, RUN[1:]): out.append((max(X0 - .1, min(a, p) - w), min(C0, max(a, p) + w), min(b, q) - w, max(b, q) + w))
    return out


def tile(c, x0, x1, z0, z1, y, col, thick=.05, cut=.012):
    """Something flat in the floor, to be seen from above."""
    c.slab(FLAT, x0, x1, -z1, -z0, y - thick, y, col, cut)


FLAT = rot('X', -90)  # a frame that lies on the ground: x east, y north, z up


# Where people walk most: from the beach door around the casting floor, along the quay and away to the dock, as x, z and how wide.
WAYS = (((21.9, -23.1), (21.6, -14.6), (20.4, -8.6), (12.6, -7.9), (6.0, -7.8), (-.1, -8.2)), 1.1), (((25.2, -15.0), (21.4, -14.8)), .9), (((6.0, -7.8), (5.9, -12.4)), .7)
SHEETS = ((C0 - CURB, C1 + CURB, D1 + CURB, D1 + CURB + 1.05), (C1 + CURB, C1 + CURB + 1.0, D0 - CURB, D1 + CURB + 1.05))  # plates of iron along two sides of the casting floor


def off_way(x, z):
    """How far a place is from where people walk: less than 1 is on it."""
    best = 9
    for line, wide in WAYS:
        for (ax, az), (bx, bz) in zip(line, line[1:]):
            t = max(0, min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))
            best = min(best, math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) / wide)
    return best


def spilled(x, z):
    """Whether metal has been spilled there: along the runners, before the furnace and around the basin of the stoves."""
    w = TRENCH / 2 + .75
    near = min(math.hypot(max(a - x, 0, x - b), max(d - z, 0, z - e)) for a, b, d, e in (*trenches(), (FURNACE[0] + 2, FURNACE[1] - 2, Z0, FURNACE[3] + .6)))
    return near < w * (.55 + .6 * hash2(round(x * 3), round(z * 3), 41))


def setts(c, area, holes, long=1.0, deep=.62, col=None):
    """Setts of basalt in rows, dark, worn paler where people walk and burnt where metal has run."""
    x0, x1, z0, z1 = area
    rows, n = max(1, round((z1 - z0) / deep)), max(1, round((x1 - x0) / long))
    for r in range(rows):
        w0, w1 = z0 + (z1 - z0) * r / rows, z0 + (z1 - z0) * (r + 1) / rows
        marks = [x0] + [x0 + (x1 - x0) * (i + (.5 if r % 2 else 0)) / n for i in range(0 if r % 2 else 1, n)] + [x1]
        for a, b in zip(marks, marks[1:]):
            low, mid = c.rnd.choice((0, .005, .01, .016)), ((a + b) / 2, (w0 + w1) / 2)
            shade = col(*mid) if col else None
            for u0, u1, v0, v1 in minus((a, b, w0, w1), holes):
                if u1 - u0 > .06 and v1 - v0 > .06: tile(c, u0 + .014, u1 - .014, v0 + .014, v1 - .014, FLOOR - low, shade or c.rnd.choice(SETTS), .05, .016)


def shade(x, z):
    """What color the hall's setts are at a place, where they are not plain."""
    k = off_way(x, z) + .5 * (hash2(round(x * 7), round(z * 7), 42) - .5)
    if spilled(x, z): return ('burnt', 'burnt2')[hash2(round(x * 5), round(z * 5), 43) > .5]
    return 'worn' if k < .5 else 'worn2' if k < .95 else None


def plates(c, area, holes=(), long=1.3, deep=1.0, high=0):
    """Sheets of iron, bolted down at their corners, every other one with a raised pattern."""
    x0, x1, z0, z1 = area
    n, m = max(1, round((x1 - x0) / long)), max(1, round((z1 - z0) / deep))
    for i in range(n):
        for j in range(m):
            for a, b, p, q in minus((x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n, z0 + (z1 - z0) * j / m, z0 + (z1 - z0) * (j + 1) / m), holes):
                if b - a < .1 or q - p < .1: continue
                tile(c, a + .012, b - .012, p + .012, q - .012, FLOOR + high, ('plate', 'iron2')[(i + j) % 2])
                if c.lod: continue
                for x in (a + .11, b - .11):
                    for z in (p + .11, q - .11): c.rivet(FLAT, x, -z, FLOOR + high, .042, 'steel')
                if (i + j) % 2: tread(c, a + .24, b - .24, p + .2, q - .2, FLOOR + high)


def tread(c, a, b, p, q, y):
    """The raised pattern on a plate that feet are not to slip on."""
    n, m = max(1, round((b - a) / .27)), max(1, round((q - p) / .27))
    for u in range(n):
        for v in range(m):
            s = .08 if (u + v) % 2 else -.08
            c.relief(FLAT @ at(a + (b - a) * (u + .5) / n, -(p + (q - p) * (v + .5) / m), y), [(-.08, -s - .02), (.08, s - .02), (.08, s + .02), (-.08, -s + .02)], .012, 'gun')


def flags(c):
    """Setts of basalt round everything that is let into them, and iron along the casting floor."""
    x, a, b = RAILWAY
    whole = (C0 - CURB, C1 + CURB, D0 - CURB, D1 + CURB)
    holes = [whole, *trenches(), *PATH, *GRATES, (x - .62, x + .62, a, b), (X0, STAIRS[0], QUAY - .72, QUAY + 1), (X0, 3.62, Z0, -11.9), (FURNACE[0], FURNACE[1], Z0, FURNACE[3] - .02)]
    p0, p1 = PORTAL[:2]
    for u0, u1, w0, w1 in minus((X0, X1, Z0, QUAY), [whole, *trenches(), holes[-2], holes[-1]]): c.flat([(u, FLOOR - .055, w) for u, w in ((u0, w0), (u1, w0), (u1, w1), (u0, w1))], 'mortar', (0, 1, 0))
    if c.lod:
        for u0, u1, w0, w1 in minus((X0, X1, Z0, QUAY), holes): c.flat([(u, FLOOR, w) for u, w in ((u0, w0), (u1, w0), (u1, w1), (u0, w1))], 'sett', (0, 1, 0))
        return
    for s in SHEETS: plates(c, s, holes)
    setts(c, (X0, X1, Z0, QUAY), holes + list(SHEETS), col=shade)
    # The wall under the sill of the beach door's steps, and what is seen of them from in here.
    for (z, y), (w, _) in zip(STEPS, STEPS[1:]): c.box(p0, p1, y - .3, y, z, w + .02, 'worn', .02); c.box(p0 + .1, p1 - .1, y - .02, y + .006, w - .06, w - .01, 'brass', 0)


def path_plates(c):
    """Iron with a raised pattern, edged with brass: it leads from the stairs to the casting floor."""
    for k, (x0, x1, z0, z1) in enumerate(PATH):
        n = max(1, round((z1 - z0) / 1.3)) if x1 - x0 < z1 - z0 else 1
        m = 1 if n > 1 else 2
        for i in range(n):
            for j in range(m):
                a, b, p, q = x0 + (x1 - x0) * j / m, x0 + (x1 - x0) * (j + 1) / m, z0 + (z1 - z0) * i / n, z0 + (z1 - z0) * (i + 1) / n
                tile(c, a + .012, b - .012, p + .012, q - .012, FLOOR - .006, 'iron2')
                if not c.lod: tread(c, a + .24, b - .24, p + .16, q - .12, FLOOR - .006)
    a, b, p, q = PATH[0]; u, v, w, t = PATH[1]
    e = .09
    for x0, x1, z0, z1 in ((a, a + e, t, q), (b - e, b, p, q), (u, b, p, p + e), (u, a + e, t - e, t), (a, b, q - e, q)): tile(c, x0, x1, z0, z1, FLOOR + .008, 'brass', .05, .01)
    for i in range(4):  # arrows of brass, up the path and around its corner
        z = -7.7 - i * 1.25; chevron(c, (a + b) / 2, z, 180)
    chevron(c, u + .75, (w + t) / 2, 270)


def chevron(c, x, z, turn):
    c.relief(FLAT @ at(x, -z, 0) @ rot('Z', turn), [(-.55, .3), (0, -.22), (.55, .3), (.55, .08), (0, -.44), (-.55, .08)], FLOOR + .01, 'brass', .008, FLOOR - .02)


def curb(c):
    """Cast iron around the casting floor, in lengths that are bolted together, with a line of brass along its inner edge."""
    y = FLOOR + .05
    a, b, p, q = C0 - CURB, C1 + CURB, D0 - CURB, D1 + CURB
    gaps = [(MIDDLE - TRENCH / 2, MIDDLE + TRENCH / 2)]
    for z0, z1 in ((p, D0), (D1, q)):
        n = 8
        for i in range(n):
            x0, x1 = C0 + (C1 - C0) * i / n, C0 + (C1 - C0) * (i + 1) / n
            for u0, u1, v0, v1 in minus((x0, x1, z0, z1), [(*gaps[0], p - 1, D0 + 1)] if z0 == p else []):
                tile(c, u0 + .01, u1 - .01, v0, v1, y, 'iron', .1, .03)
                if not c.lod and u1 - u0 > .5:
                    for u in (u0 + .14, u1 - .14): c.rivet(FLAT, u, -(z0 + z1) / 2, y, .055, 'brass')
    for x0, x1 in ((a, C0), (C1, b)):
        n = 8
        for i in range(n):
            z0, z1 = D0 + (D1 - D0) * i / n, D0 + (D1 - D0) * (i + 1) / n
            for u0, u1, v0, v1 in minus((x0, x1, z0, z1), [(a - 1, C0 + 1, RUN[0][1] - TRENCH / 2, RUN[0][1] + TRENCH / 2)] if x0 == a else []):
                tile(c, u0, u1, v0 + .01, v1 - .01, y, 'iron', .1, .03)
                if not c.lod and v1 - v0 > .5:
                    for v in (v0 + .14, v1 - .14): c.rivet(FLAT, (x0 + x1) / 2, -v, y, .055, 'brass')
    for x in (a + CURB / 2, b - CURB / 2):  # bosses at its corners
        for z in (p + CURB / 2, q - CURB / 2):
            tile(c, x - CURB / 2 - .06, x + CURB / 2 + .06, z - CURB / 2 - .06, z + CURB / 2 + .06, y + .03, 'iron2', .13, .04); c.hub(FLAT @ at(x, -z, y + .03), .2, .09, 'brass')
    e = .07
    for x0, x1, z0, z1 in ((C0, MIDDLE - TRENCH / 2, D0 - e, D0), (MIDDLE + TRENCH / 2, C1, D0 - e, D0), (C0, C1, D1, D1 + e), (C0 - e, C0, D0 - e, RUN[0][1] - TRENCH / 2), (C0 - e, C0, RUN[0][1] + TRENCH / 2, D1 + e), (C1, C1 + e, D0 - e, D1 + e)): tile(c, x0, x1, z0, z1, y + .012, 'brass', .06, .01)


def runner(c, line):
    """A channel of cast iron let into the floor, lined with sand."""
    w = TRENCH / 2
    pts = [Vector((x, 0, z)) for x, z in line]
    out = []
    for i, p in enumerate(pts):
        a = (p - pts[i - 1]).normalized() if i else (pts[1] - p).normalized()
        b = (pts[i + 1] - p).normalized() if i < len(pts) - 1 else a
        n = Vector((-a.z - b.z, 0, a.x + b.x)).normalized(); k = max(.6, n.dot(Vector((-a.z, 0, a.x))))
        out.append((p, n / k))
    for (p, n), (q, m) in zip(out, out[1:]):
        lift = lambda v, y: Vector((v.x, y, v.z))
        for s in (-1, 1):
            i0, o0, i1, o1 = p + n * s * (w - .11), p + n * s * w, q + m * s * (w - .11), q + m * s * w
            c.flat([lift(i0, FLOOR + .03), lift(o0, FLOOR + .03), lift(o1, FLOOR + .03), lift(i1, FLOOR + .03)], 'steel', (0, 1, 0))
            c.flat([lift(o0, FLOOR - .04), lift(o1, FLOOR - .04), lift(o1, FLOOR + .03), lift(o0, FLOOR + .03)], 'iron2', n * s)
            c.flat([lift(i0, DEEP), lift(i1, DEEP), lift(i1, FLOOR + .03), lift(i0, FLOOR + .03)], 'iron2', n * -s)
        c.flat([lift(p + n * -w, DEEP), lift(p + n * w, DEEP), lift(q + m * w, DEEP), lift(q + m * -w, DEEP)], 'coal', (0, 1, 0))


def runners(c):
    runner(c, [(MIDDLE, FURNACE[3] + .02), (MIDDLE, D0)])
    c.runnel([Vector((MIDDLE, FLOOR - .035, z)) for z in (FURNACE[3] + .95 - .1, -20.2, D0)], .4, 0, .95, .3, 2)
    runner(c, RUN)
    if c.lod: return
    # Iron stops that are drawn when the metal is let go, one at each end.
    for x, z, turn in ((C0 - .28, RUN[0][1], 90), (1.1, RUN[-1][1], 90)):
        T = at(x, FLOOR, z) @ rot('Y', turn)
        for s in (-1, 1): c.box(s * .4 - .07, s * .4 + .07, -.02, .5, -.08, .08, 'iron2', .02, T)
        c.box(-.46, .46, .42, .52, -.07, .07, 'gun', .02, T); c.box(-.2, .2, .1, .42, -.03, .03, 'steel', .01, T); c.handwheel(T @ at(0, .52, 0) @ rot('X', -90), .17, 'red', .1)


def rails(c):
    x, a, b = RAILWAY
    tile(c, x - .6, x + .6, a + .02, b - .02, FLOOR - .02, 'mortar')
    for i in range(round((b - a) / .62) if not c.lod else 0): z = a + .32 + i * .62; tile(c, x - .55, x + .55, z - .11, z + .11, FLOOR - .002, 'wood', .04, .015)
    for s in (-1, 1): c.box(x + s * .36 - .035, x + s * .36 + .035, FLOOR - .02, FLOOR + .06, a + .05, b - .05, 'steel', .012)
    for z in (a + .12, b - .12): c.box(x - .5, x + .5, FLOOR, FLOOR + .34, z - .07, z + .07, 'red', .03); c.box(x - .2, x + .2, FLOOR + .1, FLOOR + .28, z - .1, z + .1, 'steel', .02)


def quay(c):
    """The coping along the water, the wall under it, the stairs, and what boats are tied to."""
    s = STAIRS[0]
    n = 15
    for i in range(n):
        a, b = X0 + s * i / n, X0 + s * (i + 1) / n
        c.box(a + .012, b - .012, 1.2, FLOOR + .05, QUAY - .7, QUAY + .08, ('worn', 'worn2')[i % 2], .035)
        if i and not c.lod: c.box(a - .2, a + .2, FLOOR + .045, FLOOR + .062, QUAY - .4, QUAY - .3, 'iron2', .006)
    T = south_quay()
    stones(c, T, X0, s, BED, 1.2, (), 1.6, .65)
    c.slab(T, X0, s, .28, .42, 0, .12, 'verdi2', .03)
    stones(c, T, s, X1, BED, 1.24, (), 1.5, .65)
    for i in range(4): a, b = s + (X1 - s) * i / 4, s + (X1 - s) * (i + 1) / 4; c.box(a + .012, b - .012, 1.2, FLOOR + .004, QUAY - .7, QUAY + .06, ('worn', 'worn2')[i % 2], .03)
    c.flat([(x, FLOOR, z) for x, z in ((s, QUAY - .02), (X1 + 1.4, QUAY - .02), (X1 + 1.4, QUAY), (s, QUAY))], 'worn', (0, 1, 0))
    for x in (1.6, 6.4, 11.2, 16.0, 19.6):  # fenders of timber in iron shoes
        c.box(x - .17, x + .17, -.9, 1.32, QUAY + .05, QUAY + .3, 'wood', .05)
        for y in (-.2, 1.0): c.box(x - .2, x + .2, y, y + .14, QUAY + .05, QUAY + .34, 'iron2', .02)
    for x in (4.2, 8.8, 13.4): P = T @ at(x, .82, .1); c.hub(P, .15, .1, 'iron2'); c.m.torus(.18, .03, 12, 5, c.use('steel'), P @ at(0, -.2, .08) @ rot('X', 90))
    water_stairs(c)
    for x, z in ((3.4, QUAY - 1.1), (9.4, QUAY - 1.1), (11.3, QUAY - .9), (18.9, QUAY - .9)): bollard(c, x, z)


def water_stairs(c):
    """Out of the water: ten steps of pale stone, hollowed by feet, green as far up as the water comes, with a rail of brass and a lamp."""
    z0, z1 = QUAY, QUAY + STAIRS[3]
    steps = stairs()
    for n, (x0, x1, y) in enumerate(steps):
        wet = y < .4
        c.box(x0, x1 + .02, BED, y - .1, z0, z1, ('basalt4', 'basalt2')[n % 2], 0)
        cols = ('moss', 'moss', 'verdi2') if y < 0 else ('moss', 'coping2', 'moss') if wet else ('coping2', 'coping', 'coping2')
        for (a, b, low), col in zip(((z0 - .01, z0 + .42, 0), (z0 + .42, z1 - .4, .012), (z1 - .4, z1 + .03, 0)), cols):  # where feet go it is worn down
            c.box(x0 - .02, x1 + .012, y - .1, y - low, a + .004, b - .004, col, .02)
        if not c.lod:
            c.box(x1 - .07, x1 - .02, y - .02, y + .006, z0 + .1, z1 - .16, 'brass', 0)
            c.slab(at(0, 0, z1), x0 + .06, x1 - .04, max(BED, y - 1.2), y - .16, 0, .03, 'moss' if y < .5 else 'basalt4', .02)
    if not c.lod:  # weed along the water, on the steps' side and on the wall over them
        for i in range(26):
            x, long, w = steps[0][0] + .1 + 4.3 * hash2(i, 1, 81), .16 + .3 * hash2(i, 2, 81), .05 + .06 * hash2(i, 3, 81)
            c.skin([[(x - w, .16, z1 + .035), (x + w, .16, z1 + .035), (x + w, .16, z1 + .05), (x - w, .16, z1 + .05)], [(x - w * .8, .1 - long * .5, z1 + .05), (x + w * .8, .1 - long * .5, z1 + .05), (x + w * .8, .1 - long * .5, z1 + .075), (x - w * .8, .1 - long * .5, z1 + .075)], [(x - .012, .1 - long, z1 + .05), (x + .012, .1 - long, z1 + .05), (x + .012, .1 - long, z1 + .06), (x - .012, .1 - long, z1 + .06)]], ('moss', 'verdi2')[i % 3 == 0], False)
    # The rail, on posts that stand on the steps, and the lamp at its head.
    z = z1 - .14
    foot = lambda k: Vector(((steps[k][0] + steps[k][1]) / 2, steps[k][2], z))
    spots = [foot(k) for k in (0, 2, 4, 6, 8)]
    up = Vector((0, 1.0, 0))
    for p in spots: c.bar([p - Vector((0, .02, 0)), p + up], .06, .06, 'bronze2', (1, 0, 0), .2); c.hub(FLAT @ at(p.x, -p.z, p.y), .09, .05, 'brass'); c.ball(at(p.x, p.y + 1.04, p.z), .07, 'brass', 8)
    c.pipe([spots[0] + up, spots[-1] + up, spots[-1] + Vector((.45, .72, 0)), spots[-1] + Vector((.45, -.3, 0))], .042, 'brass', 8, .2, None); c.pipe([spots[0] + up * .52, spots[-1] + up * .52], .028, 'bronze2', 6, .2, None)
    P = at(STAIRS[0] - .3, FLOOR, QUAY - .32)
    c.turned(P, [(.2, 0), (.2, .1), (.12, .16), (.1, .5), (.065, .56), (.055, 2.0), (.09, 2.04), (.09, 2.12), (0, 2.16)], 12, 'iron2')
    for y in (.52, 1.2): c.turned(P, [(.06, y), (.1, y + .02), (.1, y + .08), (.06, y + .1)], 12, 'brass', False)
    c.lamp(P @ at(0, 2.14, 0), .34)
    c.pipe([P @ Vector((0, 1.0, .06)), P @ Vector((.3, 1.0, .9)), spots[0] + up], .042, 'brass', 8, .2, None)


def south_quay(): return at(0, 0, QUAY)


def bollard(c, x, z):
    T = at(x, FLOOR, z)
    c.turned(T, [(.42, 0), (.42, .08), (.3, .14), (.21, .3), (.2, .58), (.36, .66), (.4, .76), (.34, .88), (.14, .95), (0, .96)], 16, 'iron2')
    c.turned(T, [(.205, .5), (.24, .5), (.24, .56), (.205, .56)], 16, 'brass', False)
    if c.lod: return
    for k in range(4): c.rivet(FLAT @ at(x + .33 * math.cos(k * 1.57 + .8), -z + .33 * math.sin(k * 1.57 + .8), FLOOR + .08), 0, 0, 0, .05)
    for y, r in ((.27, .27), (.34, .255), (.41, .265)): c.m.torus(r, .04, 14, 5, c.use('sand'), T @ at(0, y, 0) @ rot('X', 4))


def bed(c):
    """What the water stands on, dark, with a line of warm light where the fall colors it."""
    c.flat([(x, BED + .02, z) for x, z in ((X0 - 1.4, QUAY), (X1 + 1.4, QUAY), (X1 + 1.4, 7.0), (X0 - 1.4, 7.0))], 'basalt3', (0, 1, 0))
    for x, z in ((X1 + 1.3, QUAY),): c.flat([(X1, y, z) if k else (x, y, z) for k, y in ((0, BED), (1, BED), (1, FLOOR), (0, FLOOR))], 'basalt3', (0, 0, 1))


def floor(c):
    for make in (flags, path_plates, curb, runners, rails, quay, bed): make(c)
    for x in (6.1, 1.0) if not c.lod else (): chevron(c, x, -7.95, 90)  # and on to the dock
    for g in GRATES: c.grate(*g, FLOOR, along='z' if g[1] - g[0] > g[3] - g[2] else 'x')
