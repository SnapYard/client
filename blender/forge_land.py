"""The way in from the beach: a gatehouse of stone and iron in the forge's north wall, its forecourt, and the yard beside it with what a
forge leaves outside. forge_plan.py has the measurements."""
from forge_kit import *
from forge_plan import *
from forge_floor import FLAT, tile
from forge_front import big_lamp
from forge_furnace import skip
from forge_sluice import emblem
from forge_walls import stones
from forge_yard import anchor, coil, crates, plates, post

X0, X1, SILL, TOP = PORTAL
MID = (X0 + X1) / 2
EAVES = 10.3


def leaf(c, T, s):
    """One half of the door, thrown open against the pier beside it: red plate, straps of iron with brass bosses, and a ring."""
    w, h = 1.62, TOP - SILL - .12
    x = lambda u: s * u
    c.slab(T, *sorted((x(0), x(w))), .06, h, .0, .16, 'iron2', .03)
    for k in range(3):
        a, b = .14 + (h - .16) * k / 3, .06 + (h - .16) * (k + 1) / 3
        c.plate(T, *sorted((x(.14), x(w - .12))), a, b, .16, .05, ('red', 'red2', 'red')[k], .36, .045, .09, .02, 'steel')
    for y in (.62, 2.25, 3.9):
        c.relief(T, [(x(0), y - .13), (x(w * .62), y - .1), (x(w * .84), y), (x(w * .62), y + .1), (x(0), y + .13)], .3, 'iron2', .02, .18)
        for u in (.2, .6, .98): c.rivet(T, x(u), y, .3, .065, 'brass')
        c.rod(T @ Vector((x(-.02), y - .2, .14)), T @ Vector((x(-.02), y + .2, .14)), .1, 'brass', 10)
    if not c.lod: P = T @ at(x(w - .3), 1.6, .22); c.hub(P, .12, .08, 'brass'); c.m.torus(.17, .03, 12, 5, c.use('brass'), P @ at(0, -.18, .06) @ rot('X', 90))


def gatehouse(c):
    n = PORTAL_OUT + .4
    a, b = X0 - 1.8, X1 + 1.8
    T = south(n)
    # Two piers and what lies over the way between them.
    for p, q, low in ((a, X0, .5), (X1, b, .5), (X0, X1, TOP)): c.box(p, q, low, EAVES, n, NORTH + .2, 'mortar', 0)
    stones(c, T, -b, -a, SILL + .75, EAVES - .5, [(-X1 - .5, -X0 + .5, 0, TOP + .75)], 1.05, .74)
    for U, u, v, low in ((west(b), -NORTH, -n, .8), (east(a), n, NORTH, 2.6)): stones(c, U, u, v, low, EAVES - .5, (), 1.4, .74)
    for p, q in ((a, X0 - .06), (X1 + .06, b)):  # plinths
        c.box(p - .2, q + (.0 if q < MID else .2), .5, SILL + .5, n - .28, n + .3, 'basalt4', .06); c.box(p - .26, q + (.02 if q < MID else .26), SILL + .5, SILL + .75, n - .36, n + .3, 'coping', .05)
    for s, x in ((-1, a), (1, b)):  # pale corners
        for k in range(8 if not c.lod else 0):
            y = SILL + .78 + k * .755; w = .85 if k % 2 else .5
            c.slab(T, *sorted((-x, -x + s * w)), y, y + .735, -.02, .12, ('coping', 'coping2')[k % 2], .035)
    # The frame of iron around the opening, and its reveal.
    for x, s in ((-X1, -1), (-X0, 1)):
        c.plate(T, *sorted((x, x + s * .5)), SILL, TOP + .3, -.05, .22, 'iron2', .42, .055, .12, .03, 'brass'); c.slab(T, *sorted((x, x + s * .1)), SILL, TOP, -.05, .24, 'brass', .02)
        U, u, v = (east(X1), n + .1, HALL[2]) if s < 0 else (west(X0), -HALL[2], -n - .1)
        stones(c, U, u, v, SILL + .75, TOP, (), 1.25, .76); c.slab(U, u, v, SILL, SILL + .75, 0, .1, 'coping2', .04)
        c.slab(U, u, v, TOP - .5, TOP - .2, 0, .16, 'iron2', .03); c.slab(U, u, v, TOP - .56, TOP - .5, 0, .19, 'brass', .01)
    c.plate(T, -X1 - .5, -X0 + .5, TOP, TOP + .75, -.05, .34, 'red2', .42, .06, .13, .03, 'brass'); c.slab(T, -X1 - .56, -X0 + .56, TOP + .72, TOP + .86, -.05, .42, 'brass', .02)
    c.flat([(x, TOP - .02, z) for x, z in ((X0, n), (X1, n), (X1, HALL[2]), (X0, HALL[2]))], 'iron', (0, -1, 0))
    for s, x in ((-1, -X1 - .06), (1, -X0 + .06)): leaf(c, T @ at(x + s * .02, SILL + .8 * 0, .3), s)
    # The floor of the way through: ribbed plate, clear over the grass.
    k = 4 if not c.lod else 1
    for i in range(k):
        p, q = n - .35 + (NORTH - n + .4) * i / k, n - .35 + (NORTH - n + .4) * (i + 1) / k
        c.box(X0, X1, SILL - .1, SILL + .12, p + .015, q - .015, 'iron2', .02)
        for j in range(5 if not c.lod else 0): z = p + (q - p) * (j + .5) / 5; c.box(X0 + .3, X1 - .3, SILL + .11, SILL + .135, z - .045, z + .045, 'gun', 0)
    for x in (X0, X1): c.box(x - .06, x + .06, SILL, SILL + .15, n - .35, NORTH, 'brass', .01) if not c.lod else None
    # A slot over the lintel with the fire's light in it, behind bars.
    c.slab(T, -MID - 1.75, -MID + 1.75, TOP + 1.02, TOP + 1.78, 0, .14, 'iron2', .03); c.sheet(T, [(-MID - 1.6, TOP + 1.14), (-MID + 1.6, TOP + 1.14), (-MID + 1.6, TOP + 1.66), (-MID - 1.6, TOP + 1.66)], .17, 'ember')
    for k in range(9 if not c.lod else 3): u = -MID - 1.5 + 3.0 * k / (8 if not c.lod else 2); c.slab(T, u - .05, u + .05, TOP + 1.06, TOP + 1.74, .17, .26, 'soot', .01)
    # The cornice on brackets, and the crest over it in a gable with a round head.
    c.slab(T, -b - .15, -a + .15, EAVES - .5, EAVES - .1, -.1, .42, 'coping', .06); c.slab(T, -b - .1, -a + .1, EAVES - .1, EAVES + .06, -.1, .36, 'brass', .03)
    for k in range(9 if not c.lod else 0): u = -b + .3 + (b - a - .6) * k / 8; c.slab(T, u - .13, u + .13, EAVES - .86, EAVES - .5, -.02, .3, 'basalt4', .04)
    y, r = EAVES + 1.85, 1.72
    k = 14 if not c.lod else 7
    head = [(-MID + 2.35 * math.cos(math.pi * i / k), y + 2.35 * math.sin(math.pi * i / k)) for i in range(k + 1)]
    outline = [(-MID - 3.3, EAVES + .06), (-MID + 3.3, EAVES + .06), (-MID + 3.1, EAVES + .6), (-MID + 2.5, EAVES + 1.1)] + head + [(-MID - 2.5, EAVES + 1.1), (-MID - 3.1, EAVES + .6)]
    c.relief(T, outline, .22, 'basalt3', .03, -.5)
    B = north(n + .5)
    c.relief(B, [(-u, v) for u, v in outline], .02, 'basalt3', 0, 0)
    for i in range(k if not c.lod else 0):
        p, q = (math.pi * (i + e) / k for e in (.03, .97)); ring = [(-MID + d * math.cos(t), y + d * math.sin(t)) for d, t in ((1.98, p), (2.45, p), (2.45, q), (1.98, q))]
        c.relief(T, ring, .34, ('coping', 'coping2')[i % 2], .03, -.52)
    c.relief(T, disc(r * 1.12, 32 if not c.lod else 12, -MID, y), .27, 'ember'); emblem(c, T @ at(-MID, y, .28), r)
    # Its roof of green copper, with seams, against the hall.
    lo = [(a - .3, n - .25), (b + .3, n - .25), (b + .3, NORTH), (a - .3, NORTH)]; hi = [(MID - 1.6, n + 1.4), (MID + 1.6, n + 1.4), (MID + 1.6, NORTH), (MID - 1.6, NORTH)]
    c.skin([[(x, h, z) for x, z in p] for p, h in ((lo, EAVES), (lo, EAVES + .16), (hi, EAVES + 2.9))], 'verdi2', False)
    if not c.lod:
        for s in (-1, 1):
            for i in range(5): z = n + 1.6 + i * .75; c.bar([(MID + s * (X1 - MID + 2.1), EAVES + .2, z - .5 + i * .06), (MID + s * 1.6, EAVES + 2.96, z)], .07, .08, 'verdi', (0, 0, 1), 0)
    c.bar([(MID, EAVES + 2.95, n + 1.35), (MID, EAVES + 2.95, NORTH)], 3.3, .16, 'verdi2', (1, 0, 0), .1); c.bar([(MID, EAVES + 3.1, n + 1.3), (MID, EAVES + 3.1, NORTH)], .24, .16, 'brass', (1, 0, 0), .2)
    for s in (-1, 1): big_lamp(c, T @ at(-MID + s * 2.75, TOP - .05 + .9, .12), .52, .72)


def flat_top(c, holes):
    """Setts of basalt in rows, laid around what is let into them."""
    x0, x1, z0, z1 = COURT
    y = SILL
    parts = [COURT, YARD]
    if c.lod:
        for p in parts:
            for a, b, d, e in minus(p, holes): c.flat([(x, y, z) for x, z in ((a, d), (b, d), (b, e), (a, e))], 'basalt4', (0, 1, 0))
        return
    for p in parts:
        for a, b, d, e in minus(p, holes[:1]): c.flat([(x, y - .06, z) for x, z in ((a, d), (b, d), (b, e), (a, e))], 'mortar', (0, 1, 0))
        rows, n = round((p[3] - p[2]) / .82), round((p[1] - p[0]) / 1.12)
        for r in range(rows):
            d, e = p[2] + (p[3] - p[2]) * r / rows, p[2] + (p[3] - p[2]) * (r + 1) / rows
            marks = [p[0]] + [p[0] + (p[1] - p[0]) * (i + (.5 if r % 2 else 0)) / n for i in range(0 if r % 2 else 1, n)] + [p[1]]
            for a, b in zip(marks, marks[1:]):
                low, col = c.rnd.choice((0, .006, .012)), c.rnd.choice(('basalt', 'basalt4', 'basalt2', 'plate2', 'basalt'))
                for u0, u1, v0, v1 in minus((a, b, d, e), holes):
                    if u1 - u0 > .08 and v1 - v0 > .08: tile(c, u0 + .016, u1 - .016, v0 + .016, v1 - .016, y - low, col, .06, .018)


def forecourt(c):
    """In front of it: setts with a road of iron plate from the steps to the door between two lines of brass, low walls around it, and
    the palm that has always stood there in a well of its own."""
    x0, x1, z0, z1 = COURT
    y = SILL
    road = (X0 + .1, X1 - .1, z0, PORTAL_OUT + .4)
    flat_top(c, [WELL, road])
    k = 6 if not c.lod else 1
    for i in range(k):
        for j in range(2 if not c.lod else 1):
            m = 2 if not c.lod else 1
            a, b = road[0] + (road[1] - road[0]) * j / m, road[0] + (road[1] - road[0]) * (j + 1) / m; p, q = z0 + (road[3] - z0) * i / k, z0 + (road[3] - z0) * (i + 1) / k
            tile(c, a + .012, b - .012, p + .012, q - .012, y - .004, 'iron2')
            if c.lod: continue
            for u in range(5):
                for v in range(4):
                    s = .085 if (u + v) % 2 else -.085
                    c.relief(FLAT @ at(a + .32 + u * .25, -(p + .3 + v * .26), y - .004), [(-.085, -s - .022), (.085, s - .022), (.085, s + .022), (-.085, -s + .022)], .012, 'gun')
    for x in (road[0], road[1]): tile(c, x - .05, x + .05, z0, road[3], y + .012, 'brass', .05, .01)
    for i in range(4 if not c.lod else 0): c.relief(FLAT @ at(MID, 36.9 - i * 1.7, 0) @ rot('Z', 180), [(-.55, .3), (0, -.22), (.55, .3), (.55, .08), (0, -.44), (-.55, .08)], y + .014, 'brass', .008, y - .02)
    # What it stands on, with walls down into the hillside.
    for a, b, d, e in minus(COURT, [WELL]) + [YARD]: c.box(a, b, -.8, y - .08, d, e, 'mortar', 0)
    for T, u0, u1, low in ((south(z0), -x1, -COURT_STEPS[1], .2), (west(x1), -YARD[3], -z0, -.6)): stones(c, T, u0, u1, low, y - .1, (), 1.3, .62)
    for k, (a, b, d, e, top) in enumerate(court_steps()): c.box(a, b, top - .26, top, d, e + .05, ('coping2', 'coping')[k % 2], .035); c.box(a + .06, b - .06, top - 1.9, top - .24, d + .08, e + .05, 'mortar', 0); stones(c, south(d + .08), -b + .06, -a - .06, top - 1.9, top - .27, (), 1.2, .56); c.box(a + .2, b - .2, top - .02, top + .005, d + .05, d + .1, 'brass', 0) if not c.lod else None
    for a, b, d, e in CURBS:  # the low walls, with a coping and a rail
        long = b - a > e - d
        c.box(a, b, y - .3, y + .62, d, e, 'basalt2', .03)
        n = round((b - a if long else e - d) / 1.25) if not c.lod else 1
        for i in range(n):
            q = (a - .06, b + .06, d + (e - d) * i / n + .01, d + (e - d) * (i + 1) / n - .01) if not long else (a + (b - a) * i / n + .01, a + (b - a) * (i + 1) / n - .01, d - .06, e + .06)
            c.box(q[0], q[1], y + .62, y + .84, q[2], q[3], ('coping', 'coping2')[i % 2], .04)
    a, b, d, e = BANK
    c.box(a, b, y - .5, y + .24, d, e, 'coping2', .05)
    a, b, d, e = WELL  # the well of the palm
    for p, q, u, v in ((a - .28, b + .28, d - .28, d), (a - .28, b + .28, e, e + .28), (a - .28, a, d, e), (b, b + .28, d, e)): c.box(p, q, y - .4, y + .28, u, v, 'coping', .05)
    c.flat([(x, y - .1, z) for x, z in ((a, d), (b, d), (b, e), (a, e))], 'soil', (0, 1, 0))
    # Down to the landing ground.
    for k, (a, b, d, e, top) in enumerate(yard_steps()): c.box(a, b, top - .6, top, d, e + .05, ('coping2', 'coping')[k % 2], .035)
    s = yard_steps()
    c.pipe([(s[0][1] + .1, y + .95, s[0][2] - .3), (s[0][1] + .1, FLOOR + .95, s[-1][3] + .3), (s[0][1] + .1, FLOOR, s[-1][3] + .3)], .045, 'brass', 8, .2, None); c.rod((s[0][1] + .1, y, s[0][2] - .3), (s[0][1] + .1, y + 1.0, s[0][2] - .3), .045, 'brass')


def basket(c, x, z, y):
    """A cauldron of fire on a block of stone."""
    c.box(x - .82, x + .82, y - 1.4, y - .16, z - .82, z + .82, 'basalt4', .07); c.box(x - .92, x + .92, y - .16, y, z - .92, z + .92, 'coping', .05); c.box(x - .86, x + .86, y - .34, y - .26, z - .86, z + .86, 'brass', .02)
    T = at(x, y, z)
    c.turned(T, [(.5, 0), (.44, .12), (.2, .24), (.17, .5), (.3, .62), (.74, 1.0), (.88, 1.3), (.9, 1.42), (.78, 1.42), (.6, 1.1), (0, 1.0)], 18, 'iron2')
    c.turned(T, [(.86, 1.27), (.94, 1.29), (.94, 1.41), (.88, 1.43)], 18, 'brass', False); c.turned(T, [(.16, .34), (.25, .36), (.25, .48), (.17, .5)], 14, 'brass', False)
    for k in range(4 if not c.lod else 0): R = T @ rot('Y', 45 + k * 90) @ at(0, .92, .68) @ rot('X', -38); c.relief(R, [(-.13, -.2), (.13, -.2), (.09, .1), (0, .3), (-.09, .1)], .07, 'brass', .015, -.02)
    rnd = random.Random(int(x))
    for k in range(12 if not c.lod else 3): a, r = k * 2.4, .1 + .45 * rnd.random(); c.turned(at(x + r * math.cos(a), y + 1.22, z + r * math.sin(a)) @ rot('X', k * 40), [(0, -.12), (.17, -.04), (.13, .1), (0, .15)], 6, ('coal', 'ember', 'embers')[k % 3], False)
    c.flame(at(x, y + 1.16, z), 1.75)


def big_gear(c):
    """A cast wheel that was too big for its job, stood up in a cradle by the way in: what the smiths have for a sign."""
    c.box(-1.0, 1.0, 0, .34, -.5, .5, 'coping2', .05)
    for s in (-1, 1): c.bar([(s * .85, .3, -.32), (s * .3, 1.75, 0)], .16, .16, 'wood', (0, 0, 1), .2); c.bar([(s * .85, .3, .32), (s * .3, 1.75, 0)], .16, .16, 'wood', (0, 0, 1), .2)
    c.gear(at(0, 1.92, 0), 1.6, 24, .34, 'iron2', 'brass', 8, 'brass')


def yard(c):
    """What a forge leaves outside its door: plates on edge, an anchor on a block, a coil of cable, stores, and an ore cart on a bit of rail."""
    y = SILL
    for name, x, z, turn, scale in OUTDOORS: place(c, {'plates': plates, 'anchor': anchor, 'coil': coil, 'crates': crates, 'post': post, 'gear': big_gear}[name], x, y, z, turn, scale)
    x, z = CART
    for s in (-1, 1): c.box(x - 1.5, x + 1.2, y + .0, y + .08, z + s * .36 - .04, z + s * .36 + .04, 'steel', .01)
    for i in range(5 if not c.lod else 0): c.box(x - 1.3 + i * .6 - .1, x - 1.3 + i * .6 + .1, y - .01, y + .04, z - .6, z + .6, 'wood', .01)
    skip(c, x, y + .06, z, 'ore', 1.2)
    for x, z in BASKETS: basket(c, x, z, y + 1.1)


def land(c):
    for make in (gatehouse, forecourt, yard): make(c)
