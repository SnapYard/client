"""The four walls of the forge hall. All have one order: a pale plinth, great courses of basalt, a riveted girder with brass along
its edges at the height of the galleries, smaller courses with windows in them, and iron over that up to the roof. Columns of
riveted plate stand before them, one under each truss."""
from forge_kit import *
from forge_plan import *

X0, X1, Z0, Z1 = HALL
BELT = 7.75, 8.55  # the girder that runs around the hall
EAVES = 14.6  # where the stone ends
WINDOW = (-22, -13.3, 8.7, 13.5)  # the great one toward the sea: z0, z1, low, high


def stones(c, T, x0, x1, y0, y1, holes=(), long=1.45, tall=.72, z=0):
    """Dressed basalt in courses before a sheet of mortar."""
    for a, b, p, q in minus((x0, x1, y0, y1), holes): c.sheet(T, [(a, p), (b, p), (b, q), (a, q)], z - .015, 'mortar')
    if c.lod:
        for a, b, p, q in minus((x0, x1, y0, y1), holes): c.sheet(T, [(a, p), (b, p), (b, q), (a, q)], z + .02, 'basalt')
        return
    gap = .014
    rows = max(1, round((y1 - y0) / tall))
    for r in range(rows):
        a, b = y0 + (y1 - y0) * r / rows, y0 + (y1 - y0) * (r + 1) / rows
        n = max(1, round((x1 - x0) / long))
        edges = [x0] + [x0 + (x1 - x0) * (i + (.5 if r % 2 else 0)) / n + c.rnd.uniform(-.12, .12) for i in range(0 if r % 2 else 1, n)] + [x1]
        for p, q in zip(edges, edges[1:]):
            col, out = c.rnd.choice(STONES), c.rnd.choice((.02, .035, .05))
            for u0, u1, v0, v1 in minus((p, q, a, b), holes):
                if u1 - u0 > .06 and v1 - v0 > .06: c.slab(T, u0 + gap, u1 - gap, v0 + gap, v1 - gap, z - .015, z + out, col, .022)


def round_head(c, T, x, half, spring, top, z, col, n=8):
    """The stone between a round opening and the square hole left for it."""
    p = [(x + half * math.cos(math.pi * i / n), spring + half * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for (a, u), (b, v) in zip(p, p[1:]): c.sheet(T, [(b, v), (a, u), (a, top), (b, top)], z, col)


def belt(c, T, x0, x1, y=BELT, z=0):
    """The riveted girder."""
    low, high = y
    c.slab(T, x0, x1, low + .06, high - .06, 0, z + .16, 'iron2', 0)
    for a, b in ((low, low + .14), (high - .14, high)): c.slab(T, x0, x1, a, b, 0, z + .3, 'iron', .02)
    c.slab(T, x0, x1, high, high + .05, 0, z + .24, 'brass', .01); c.slab(T, x0, x1, low - .05, low, 0, z + .24, 'brass', .01)
    if c.lod: return
    n = max(1, round((x1 - x0) / 1.4))
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        if i not in (0, n): c.slab(T, x - .07, x + .07, low + .14, high - .14, z + .16, z + .26, 'iron', .012)
    c.rivets(T, x0 + .12, (low + high) / 2 + .16, x1 - .12, (low + high) / 2 + .16, .35, z + .16, .045); c.rivets(T, x0 + .12, (low + high) / 2 - .16, x1 - .12, (low + high) / 2 - .16, .35, z + .16, .045)


def column(c, T, x, foot=FLOOR, top=CHORD, half=.5, z=0):
    """A post of riveted plate on a block of basalt, with a bracket on top that carries the truss."""
    c.slab(T, x - half - .22, x + half + .22, foot, foot + .5, 0, z + .95, 'coping2', .05); c.slab(T, x - half - .12, x + half + .12, foot + .5, foot + 1.5, 0, z + .82, 'basalt4', .05)
    c.slab(T, x - half - .2, x + half + .2, foot + 1.5, foot + 1.68, 0, z + .9, 'coping', .04)
    low = foot + 1.68
    c.slab(T, x - half, x + half, low, top, 0, z + .3, 'iron', .02)
    c.slab(T, x - .1, x + .1, low, top, z + .3, z + .6, 'iron2', 0)
    c.slab(T, x - half * .8, x + half * .8, low, top, z + .6, z + .68, 'gun', .015)
    for y, h in ((low, .34), (BELT[0] - .15, 1.1), (top - 1.5, .26)):
        c.slab(T, x - half - .06, x + half + .06, y, y + h, 0, z + .74, 'iron2', .025)
        for e in (y, y + h): c.slab(T, x - half - .1, x + half + .1, e - .03, e + .03, 0, z + .79, 'brass', .01)
    if c.lod: return
    for y0, y1 in ((low + .5, BELT[0] - .35), (BELT[1] + .6, top - 1.7)):
        for s in (-1, 1): c.rivets(T, x + s * half * .6, y0, x + s * half * .6, y1, .42, z + .68, .05)
    # Knees under the truss.
    for s in (-1, 1): c.relief(T, [(x + s * .1, top - 1.2), (x + s * (half + .75), top), (x + s * .1, top)], z + .52, 'iron2', .015, z + .4)


def corbels(c, T, x0, x1, y=EAVES, z=0):
    """Where the stone ends: a pale course on brackets, and plates of black iron over it."""
    c.slab(T, x0, x1, y, y + .28, 0, z + .3, 'coping2', .04)
    n = max(1, round((x1 - x0) / .9)) if not c.lod else 0
    for i in range(n):
        x = x0 + (x1 - x0) * (i + .5) / n
        c.slab(T, x - .13, x + .13, y - .42, y, 0, z + .22, 'basalt4', .03)


def fire_window(c, T, x, half, foot, spring, deep=.35, warm='embers', out=0):
    """A tall window with a round head and iron bars, behind which something burns. Where the wall is solid it stands `out` from it."""
    if out: T = T @ at(0, 0, out)
    n = 10 if not c.lod else 5
    head = [(x + half * math.cos(math.pi * i / n), spring + half * math.sin(math.pi * i / n)) for i in range(n + 1)]
    c.sheet(T, [(x - half, foot), (x + half, foot)] + head, -deep, warm)
    if not c.lod: c.sheet(T, [(x - half * .8, foot), (x + half * .8, foot), (x + half * .55, foot + (spring - foot) * .45), (x, foot + (spring - foot) * .7), (x - half * .55, foot + (spring - foot) * .45)], -deep + .03, 'ember')
    for s in (-1, 1): c.flat([T @ Vector((x + s * half, y, z)) for y, z in ((foot, -deep), (spring, -deep), (spring, 0), (foot, 0))], 'clay3', T.to_3x3() @ Vector((-s, 0, 0)))
    for (a, u), (b, v) in zip(head, head[1:]): c.flat([T @ Vector(q) for q in ((a, u, -deep), (b, v, -deep), (b, v, 0), (a, u, 0))], 'clay3', T.to_3x3() @ Vector((x - (a + b) / 2, spring - .3 - (u + v) / 2, 0)))
    c.flat([T @ Vector((x + s * half, foot, z)) for s, z in ((-1, -deep), (1, -deep), (1, 0), (-1, 0))], 'coping2', (0, 1, 0))
    bars = 3 if not c.lod else 1
    for i in range(1, bars + 1):
        u = -half + 2 * half * i / (bars + 1)
        c.slab(T, x + u - .045, x + u + .045, foot, spring + math.sqrt(half * half - u * u), -.16, -.08, 'soot', .01)
    m = max(2, round((spring - foot) / .8))
    for i in range(1, m + 1): y = foot + (spring - foot) * i / m; c.slab(T, x - half, x + half, y - .045, y + .045, -.15, -.06, 'soot', .01)
    c.arch(T, x, foot, spring, half, .1 + out, thick=.32, n=9)
    c.slab(T, x - half - .5, x + half + .5, foot - .26, foot, -out, .24, 'coping', .04)


def gable(c, T, flip, x0, x1, low, z=0):
    """Plates of black iron from `low` up to the roof, with a rib at each joint."""
    n = max(1, round((x1 - x0) / 1.4))
    up = lambda x: roof_at(-x if flip else x) - .12
    marks = sorted({x0 + (x1 - x0) * i / n for i in range(n + 1)} | {q for q in (-13.31, -13.29, -4.21, -4.19, 0, 4.19, 4.21) for q in (-q if flip else q,) if x0 < q < x1})
    for a, b in zip(marks, marks[1:]):
        if min(up(a), up(b)) < low + .1 or b - a < .1: continue
        c.sheet(T, [(a, low), (b, low), (b, up(b)), (a, up(a))], z, 'soot')
        c.slab(T, a - .06, a + .06, low, min(up(a), up(a + .07)), z, z + .12, 'iron', .015)
        h = min(up(a), up(b)) - low
        if c.lod or h < 1.4: continue
        for y in [low + 1.6 * k for k in range(1, int(h / 1.6) + 1)]: c.slab(T, a + .06, b - .06, y - .05, y + .05, z, z + .07, 'iron', .012)
        c.rivets(T, a + .16, low + .2, a + .16, min(up(a), up(b)) - .2, .55, z, .04, 'gun')


def north_wall(c):
    T = north(Z0)
    p0, p1, _, top = PORTAL
    holes = [(FURNACE[0], FURNACE[1], FLOOR, 10.9), (p0 - .45, p1 + .45, FLOOR, top + .45), (20.55, 23.25, 9.6, 14.1), (2.5, 4.7, 9.6, 14.1)]
    stones(c, T, X0, X1, FLOOR + .6, BELT[0], holes); stones(c, T, X0, X1, BELT[1], EAVES, holes, 1.15, .56)
    for a, b, *_ in minus((X0, X1, 0, 1), [(h[0], h[1], 0, 1) for h in holes[:2]]): c.slab(T, a, b, FLOOR, FLOOR + .6, -.01, .2, 'coping2', .05)
    for x, half in ((21.9, 1.05), (3.6, .8)):
        round_head(c, T, x, half, 14.05 - half - .3, 14.1, .02, 'basalt3')
        for s in (-1, 1): c.sheet(T, [(x + s * half, 9.6), (x + s * (half + .4), 9.6), (x + s * (half + .4), 14.1), (x + s * half, 14.1)][::s], .02, 'basalt3')
        fire_window(c, T, x, half, 9.6, 14.05 - half - .3)
    for a, b in ((X0, FURNACE[0]), (FURNACE[1], X1)): belt(c, T, a, b)
    corbels(c, T, X0, X1)
    c.sheet(T, [(X0, EAVES + .28), (X1, EAVES + .28), (X1, 15.85), (X0, 15.85)], 0, 'soot')
    for x in (.7, 6.3, 18.9, 24.5): column(c, T, x, half=.42 if x in (.7, 24.5) else .5)
    # The way in from the beach: an iron frame with a lamp on either side and a wheel over it.
    for s, x in ((-1, p0), (1, p1)):
        c.plate(T, *sorted((x, x + s * .42)), FLOOR, top + .42, -.02, .3, 'iron2', edge=.1)
        c.slab(T, *sorted((x, x + s * .1)), FLOOR, top + .05, -.02, .34, 'brass', .02)
        c.flat([(x - s * .015, y, z) for y, z in ((FLOOR, Z0 - 2.2), (top, Z0 - 2.2), (top, Z0), (FLOOR, Z0))], 'basalt3', (-s, 0, 0))
    c.plate(T, p0 - .42, p1 + .42, top, top + .62, -.02, .4, 'iron2'); c.slab(T, p0, p1, top, top + .08, -.02, .44, 'brass', .02)
    c.flat([(x, top - .015, z) for x, z in ((p0, Z0 - 2.2), (p1, Z0 - 2.2), (p1, Z0), (p0, Z0))], 'iron', (0, -1, 0))
    W = T @ at((p0 + p1) / 2, top + .95, .28)
    c.gear(W, .62, 14, .18, 'iron2', 'brass', 5)
    for s in (-1, 1): c.lamp(T @ at((p0 + p1) / 2 + s * 1.25, top + .68, .2), .3)


def south_wall(c):
    """It stands in the water. Three bays hold the hot mains of the forge behind iron bars, and the fall has the fourth."""
    T = south(Z1)
    back = NICHE[3] - Z1 - .1
    nx, nh = -(NICHE[0] + NICHE[1]) / 2, (NICHE[1] - NICHE[0]) / 2
    spring, foot = 7.0, 1.95
    holes = [(-x - h - .02, -x + h + .02, foot, spring + h + .02) for x, h in BAYS] + [(nx - nh, nx + nh, .3, NICHE[2])]
    stones(c, T, -X1, -X0, .75, 10.6, holes, 1.6, .74); stones(c, T, -X1, -X0, 11.1, EAVES, holes, 1.2, .58)
    for a, b, p, q in minus((-X1, -X0, BED, .75), [(nx - nh, nx + nh, .3, 9)]): c.sheet(T, [(a, p), (b, p), (b, q), (a, q)], .03, 'basalt3')
    for a, b in ((-X1, nx - nh - .7), (nx + nh + .7, -X0)):
        c.slab(T, a, b, .45, .85, 0, .34, 'coping2', .06); c.slab(T, a, b, .3, .45, 0, .2, 'verdi2', .02)
        belt(c, T, a, b, (10.0, 10.62)); corbels(c, T, a, b)
        c.sheet(T, [(a, EAVES + .28), (b, EAVES + .28), (b, 16.4), (a, 16.4)], 0, 'soot')
    for x, h in BAYS: bay(c, T, -x, h, foot, spring, back)
    for x in (.7, 18.9, 24.5): column(c, T, -x, .85, half=.42 if x != 18.9 else .5)
    for x in (.35, 19.0, 24.85, 13.0):  # rings to moor by
        P = T @ at(-x, 1.35, .32)
        c.hub(P, .14, .1, 'iron2'); c.m.torus(.16, .028, 12, 5, c.use('steel'), P @ at(0, -.17, .08) @ rot('X', 90))
    gallery(c)


def bay(c, T, x, half, foot, spring, back):
    """A deep arch with three hot mains running through it, their collars black against the glow."""
    n = 10 if not c.lod else 5
    head = [(x + half * math.cos(math.pi * i / n), spring + half * math.sin(math.pi * i / n)) for i in range(n + 1)]
    round_head(c, T, x, half, spring, spring + half + .02, .02, 'basalt3', n)
    c.sheet(T, [(x - half, foot), (x + half, foot)] + head, -back, 'clay3')
    side = lambda pts, way: c.flat([T @ Vector(p) for p in pts], 'clay', T.to_3x3() @ Vector(way))
    for s in (-1, 1): side([(x + s * half, y, z) for y, z in ((foot, -back), (spring, -back), (spring, 0), (foot, 0))], (-s, 0, 0))
    for (a, u), (b, v) in zip(head, head[1:]): side([(a, u, -back), (b, v, -back), (b, v, 0), (a, u, 0)], (x - (a + b) / 2, spring - .3 - (u + v) / 2, 0))
    c.flat([T @ Vector((x + s * half, foot, z)) for s, z in ((-1, -back), (1, -back), (1, 0), (-1, 0))], 'coping2', (0, 1, 0))
    if not c.lod:
        for k in range(1, 9): y = foot + (spring - foot) * k / 9; c.slab(T, x - half, x + half, y - .02, y + .02, -back, -back + .02, 'clay2', 0)
    pipes(c, T, x, half, foot, spring, back, next(i for i, q in enumerate(BAYS) if abs(q[0] + x) < .01))
    c.arch(T, x, foot, spring, half, .3, .02, .5, 11)
    c.slab(T, x - half - .55, x + half + .55, foot - .34, foot, 0, .4, 'coping', .05)
    # Bars before them, with brass at each crossing.
    for i in range(1, 5):
        u = -half + 2 * half * i / 5
        c.slab(T, x + u - .05, x + u + .05, foot, spring + math.sqrt(half * half - u * u), -.3, -.2, 'iron', .015)
        for y in (3.6, 5.6, 7.3):
            if not c.lod: c.turned(T @ at(x + u, y, -.18) @ rot('X', 90), [(.1, 0), (.07, .07), (0, .09)], 8, 'brass')
    for y in (3.6, 5.6, 7.3): c.slab(T, x - half, x + half, y - .05, y + .05, -.26, -.16, 'iron', .015)


def collar(c, P, r, u):
    c.turned(P, [(r * .98, u - .4), (r * 1.06, u - .4), (r * 1.06, u - .3), (r * 1.18, u - .3), (r * 1.18, u - .2), (r * 1.06, u - .2), (r * 1.06, u + .3), (r * .98, u + .3)], 14, 'gun', False)


def pipes(c, T, x, half, foot, spring, back, kind):
    """What burns in a bay. By the gate three mains run across. In the middle one great main lies under a row of organ pipes. By the
    sea a boiler stands on end, with a fire under it and a wheel to shut it."""
    if kind == 0:
        for y, r, col in ((3.05, .5, 'ember'), (4.85, .7, 'ember'), (6.9, .52, 'embers')):
            P = T @ at(x, y, -back * .5) @ rot('Z', 90)
            c.turned(P, [(r, -half), (r, half)], 14, col)
            for u in (-.78, -.26, .26, .78): collar(c, P, r, u * half)
    elif kind == 1:
        P = T @ at(x, 3.35, -back * .55) @ rot('Z', 90)
        c.turned(P, [(1.05, -half), (1.05, half)], 18, 'ember')
        for u in (-.72, 0, .72): collar(c, P, 1.05, u * half)
        for k in range(5):
            u = (k - 2) * half * .38
            P, top = T @ at(x + u, 0, -back * .55), spring + math.sqrt(half * half - u * u) - .25
            c.turned(P, [(.26, 4.2), (.26, top)], 10, 'embers'); c.turned(P, [(.25, 4.2), (.4, 4.25), (.4, 4.55), (.27, 4.6)], 10, 'brass', False)
            for y in (5.4, 6.6, 7.8):
                if y < top: c.turned(P, [(.26, y), (.33, y + .02), (.33, y + .5), (.26, y + .52)], 10, 'gun', False)
    else:
        P = T @ at(x, 0, -back * .55)
        c.turned(P, [(1.25, foot), (1.25, foot + 1.3)], 18, 'ember'); c.turned(P, [(1.25, foot + 1.25), (1.42, foot + 1.3), (1.42, foot + 1.6), (1.3, foot + 1.65), (1.3, 6.3), (1.1, 7.1), (.6, 7.6), (.3, 7.75), (.3, 8.6)], 20, 'copper')
        for y in (4.0, 5.1, 6.2): c.turned(P, [(1.3, y), (1.38, y + .02), (1.38, y + .18), (1.3, y + .2)], 20, 'brass', False)
        for k in range(9): t = math.pi * k / 8; c.slab(P, 1.33 * math.cos(t) - .06, 1.33 * math.cos(t) + .06, foot, foot + 1.3, 1.33 * math.sin(t) - .05, 1.33 * math.sin(t) + .05, 'gun', .01)
        if not c.lod: c.gauge(P @ at(0, 5.72, 1.36), .3)
        c.handwheel(P @ at(0, 4.6, 1.4), .36, 'red')


def rail(c, a, b, y, high=1.05, step=1.3, col='gun'):
    """A handrail along the edge of a gallery, from a to b (x, z)."""
    a, b = Vector((a[0], y, a[1])), Vector((b[0], y, b[1]))
    n = max(1, round((b - a).length / step))
    across = (b - a).cross(Vector((0, 1, 0))).normalized()
    for h, w, k in ((high, .09, 'brass'), (high * .55, .05, col), (.12, .05, col)): c.bar([a + Vector((0, h, 0)), b + Vector((0, h, 0))], w, w, k, across, .3)
    for i in range(n + 1):
        p = a.lerp(b, i / n)
        c.bar([p, p + Vector((0, high, 0))], .07, .07, col, across, .3)
        if not c.lod: c.ball(at(p.x, p.y + high + .05, p.z), .075, 'brass', 8)


def deck(c, x0, x1, z0, z1, y, col='iron2'):
    """The floor of a gallery: a plate with ribs under it and a bright edge."""
    c.box(x0, x1, y - .1, y, z0, z1, col, .02); c.box(x0, x1, y - .36, y - .1, z0, z0 + .12, 'iron', .02); c.box(x0, x1, y - .36, y - .1, z1 - .12, z1, 'iron', .02)
    c.box(x0 - .01, x1 + .01, y - .05, y + .02, z0 - .03, z0, 'brass', 0)
    n = round((x1 - x0) / .9) if not c.lod else 0
    for i in range(1, n): x = x0 + (x1 - x0) * i / n; c.box(x - .04, x + .04, y - .28, y - .1, z0 + .12, z1 - .12, 'iron', 0)


LEDGE = 1.7  # from the west wall to where the south gallery begins: the counterweights of the gate hang there


def gallery(c):
    y, z = 11.1, Z1 - 1.28
    for a, b in ((LEDGE, NICHE[0] - .3), (NICHE[1] + .3, X1)):
        deck(c, a, b, z, Z1, y); rail(c, (a + .05, z + .08), (b - .05, z + .08), y)
        n = max(2, round((b - a) / 3))
        for i in range(n + 1):  # brackets, curved like the leaf of a spring
            x = a + .25 + (b - a - .5) * i / n
            line = [Vector((x, y - .36 - 1.35 * (1 - math.sin(t)), Z1 - .05 - 1.45 * (1 - math.cos(t)))) for t in (k / 5 * math.pi / 2 for k in range(6))]
            c.bar(line, .14, .12, 'iron2', (1, 0, 0), .2); c.box(x - .06, x + .06, y - 1.75, y - .36, Z1 - .12, Z1 - .02, 'iron', 0)
    T = south(Z1)
    for x in (4.3, 14.6, 17.0, 21.7): fire_window(c, T, -x, .55, 11.9, 13.4, .25)
    for x in (2.6, 13.3, 22.9): c.lamp(T @ at(-x, 11.1, 1.45), .34)


def east_wall(c):
    """Toward the sea: the water gate with its portcullis drawn up over it, the people's door, and the great window."""
    T = east(X1)
    a, b, top = DOOR
    w0, w1, low, high = WINDOW
    holes = [(-RADIUS, RADIUS, BED, SPRING + RADIUS), (a, b, FLOOR, top), (w0, w1, low, high)]
    stones(c, T, Z0, QUAY, FLOOR + .6, BELT[0], holes); stones(c, T, Z0, QUAY, BELT[1], EAVES, holes + [(w0, w1, low - .2, high + .2)], 1.15, .56)
    stones(c, T, QUAY, Z1, 5.4, 13.9, holes, 1.4, .7)
    n = 14
    head = [(RADIUS * math.cos(math.pi * i / n), SPRING + RADIUS * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for p, q in zip(head, head[1:]): c.sheet(T, [q, p, (p[0], SPRING + RADIUS), (q[0], SPRING + RADIUS)], .03, 'basalt3')
    c.arch(T, 0, BED, SPRING, RADIUS, .3, .02, .62, 21)
    for u, v in ((Z0, a - .4), (b + .4, QUAY - .9)): c.slab(T, u, v, FLOOR, FLOOR + .6, -.01, .2, 'coping2', .05)
    belt(c, T, Z0, w1 + .4); belt(c, T, w1 + .4, QUAY - .9)
    c.slab(T, Z0, Z1, 13.9, 14.3, 0, .34, 'coping2', .04)
    gable(c, T, False, Z0, Z1, 14.3, .02)
    column(c, T, -8.0, half=.5); column(c, T, -22.5, half=.42)
    # The people's door.
    for s, z in ((-1, a), (1, b)): c.plate(T, *sorted((z, z + s * .42)), FLOOR, top + .4, -.02, .3, 'iron2'); c.slab(T, *sorted((z, z + s * .1)), FLOOR, top + .05, -.02, .34, 'brass', .02)
    c.plate(T, a - .42, b + .42, top, top + .6, -.02, .4, 'iron2'); c.slab(T, a, b, top, top + .08, -.02, .44, 'brass', .02)
    for z in (a, b): c.flat([(x, y, z + (.015 if z == a else -.015)) for x, y in ((X1, FLOOR), (FACE - .1, FLOOR), (FACE - .1, top), (X1, top))], 'basalt3', (0, 0, 1 if z == a else -1))
    c.flat([(x, top - .015, z) for x, z in ((X1, a), (FACE - .1, a), (FACE - .1, b), (X1, b))], 'iron', (0, -1, 0))
    c.lamp(T @ at((a + b) / 2, top - .05, .5), .3, .25)
    # The great window: iron tracery in front of the open lights of the shell.
    for u, v, p, q in ((w0 - .25, w0, low - .2, high + .2), (w1, w1 + .25, low - .2, high + .2), (w0 - .25, w1 + .25, low - .3, low), (w0 - .25, w1 + .25, high, high + .3)): c.slab(T, u, v, p, q, -.4, .22, 'iron2', .03)
    c.slab(T, w0 - .1, w1 + .1, low, low + .06, -.4, .26, 'brass', .015)
    for i in range(1, 6): z = w0 + (w1 - w0) * i / 6; c.slab(T, z - .08, z + .08, low, high, -.12, .1, 'iron', .02)
    for i in range(6):  # a round head in each light
        z, r = w0 + (w1 - w0) * (i + .5) / 6, (w1 - w0) / 12 - .08
        arc = [(z + r * math.cos(t), high - r - .05 + r * math.sin(t)) for t in (k / 6 * math.pi for k in range(7))]
        c.relief(T, arc + [(z - r, high), (z + r, high)], .04, 'iron', 0, -.08) if c.lod else [c.relief(T, [p, (p[0], high), (q[0], high), q], .05, 'iron', 0, -.08) for p, q in zip(arc, arc[1:])]
    portcullis(c)
    c.gear(T @ at(0, 20.3, .5), 1.9, 28, .3, 'iron2', 'brass', 8)
    c.turned(T @ at(0, 20.3, .03) @ rot('X', 90), [(2.5, 0), (2.5, .34), (2.2, .34), (2.15, .05), (0, .05)], 28, 'iron2')
    c.relief(T, disc(2.12, 20, 0, 20.3), .1, 'embers', 0, .06)


def gateway(c):
    """Under the arch of the water gate, from the hall out to the porch: a barrel of dressed wedges on courses of basalt, iron hoops
    bolted to it, a tide line, and a lamp on either side."""
    a, b, r = X1 + .02, PORCH - .02, RADIUS - .03
    lanes, wedges, courses = (4, 19, 11) if not c.lod else (1, 9, 1)
    def block(p, q, x0, x1, col, inward, out=.05):
        """A stone from p to q (z, y) on the arch, dressed on its face."""
        g = .018
        d = Vector((0, q[1] - p[1], q[0] - p[0])).normalized() * g
        lift = Vector(inward).normalized() * out
        v = lambda x, e, s: Vector((x, e[1], e[0])) + d * s
        back = [v(x0, p, 0), v(x1, p, 0), v(x1, q, 0), v(x0, q, 0)]
        face = [v(x0 + g, p, 1) + lift, v(x1 - g, p, 1) + lift, v(x1 - g, q, -1) + lift, v(x0 + g, q, -1) + lift]
        c.flat(face, col, inward)
        if c.lod: return
        mid = sum(face, Vector()) / 4
        for k in range(4):
            m = (k + 1) % 4
            c.flat([back[k], back[m], face[m], face[k]], 'mortar', (face[k] + face[m]) / 2 - mid)
    on = lambda t, q=r: (q * math.cos(t), SPRING + q * math.sin(t))
    for i in range(wedges):
        t0, t1 = math.pi * i / wedges, math.pi * (i + 1) / wedges
        m = (t0 + t1) / 2
        for j in range(lanes):
            e = .5 if i % 2 and lanes > 1 else 0
            x0, x1 = a + (b - a) * max(0, j - e) / lanes, a + (b - a) * (j + 1 - e) / lanes if j < lanes - 1 or not e else b
            block(on(t0), on(t1), x0, x1, c.rnd.choice(STONES), (0, -math.sin(m), -math.cos(m)))
    for s in (-1, 1):
        for i in range(courses):
            y0, y1 = BED + (SPRING - BED) * i / courses, BED + (SPRING - BED) * (i + 1) / courses
            for j in range(lanes):
                e = .5 if i % 2 and lanes > 1 else 0
                x0, x1 = a + (b - a) * max(0, j - e) / lanes, a + (b - a) * (j + 1 - e) / lanes if j < lanes - 1 or not e else b
                block((s * r, y0), (s * r, y1), x0, x1, 'verdi2' if y0 < .3 < y1 and not c.lod else c.rnd.choice(STONES), (0, 0, -s))
        T = south(s * r) if s > 0 else north(s * r)
        u0, u1 = sorted((-a, -b)) if s > 0 else (a, b)
        c.slab(T, u0, u1, SPRING - .16, SPRING + .16, 0, .2, 'coping', .04); c.slab(T, u0, u1, .55, .85, 0, .14, 'coping2', .04)
        c.lamp(T @ at((u0 + u1) / 2, SPRING - .7, .1), .42)
    # The hoops: a web with a brass lip, and a bolt at every other wedge.
    for x in (a + .75, b - .75):
        for i in range(24 if not c.lod else 8):
            n = 24 if not c.lod else 8
            t0, t1 = math.pi * i / n, math.pi * (i + 1) / n
            for wide, deep, col in ((.5, .12, 'iron2'), (.2, .2, 'gun'), (.07, .235, 'brass')):
                p, q = on(t0, r - deep), on(t1, r - deep)
                m = (t0 + t1) / 2; way = (0, -math.sin(m), -math.cos(m))
                c.flat([(x - wide / 2, p[1], p[0]), (x + wide / 2, p[1], p[0]), (x + wide / 2, q[1], q[0]), (x - wide / 2, q[1], q[0])], col, way)
                for e in (-1, 1):
                    o, w = on(t0, r), on(t1, r)
                    c.flat([(x + e * wide / 2, *p[::-1]), (x + e * wide / 2, *q[::-1]), (x + e * wide / 2, *w[::-1]), (x + e * wide / 2, *o[::-1])], col, (e, 0, 0))
            if not c.lod and i % 2:
                for e in (-.17, .17):
                    y, z = on(t0, r - .12)[1], on(t0, r - .12)[0]
                    c.ball(at(x + e, y, z), .055, 'steel', 6)
        for s in (-1, 1): c.box(x - .25, x + .25, BED, SPRING, *sorted((s * r, s * (r - .12))), 'iron2', .02); c.box(x - .04, x + .04, BED, SPRING, *sorted((s * r, s * (r - .17))), 'brass', .01)


def portcullis(c):
    """Drawn up over the water gate, in rails on both sides, with the chains and the drum that lift it."""
    T = east(X1 - .35)
    low, high = 12.35, 14.9
    for i in range(13):
        z = -5.7 + i * .95
        c.slab(T, z - .09, z + .09, low, high, 0, .16, 'iron2', .03)
        if not c.lod: c.relief(T, [(z - .15, low + .02), (z + .15, low + .02), (z, low - .5)], .2, 'steel', .03, -.02)
    for y in (12.75, 13.6, 14.5): c.slab(T, -6, 6, y - .1, y + .1, .16, .28, 'iron', .02); c.rivets(T, -5.7, y, 5.7, y, .95, .28, .06, 'brass')
    for s in (-1, 1):
        c.slab(T, *sorted((s * 6.0, s * 6.35)), 5.5, 16.2, -.33, .4, 'iron2', .03); c.slab(T, *sorted((s * 6.0, s * 6.08)), 5.5, 16.2, .4, .44, 'brass', .01)
        c.chain((X1 - .75, 14.6, s * 3.6), (X1 - .75, 17.0, s * 3.6), .34)
    c.rod((X1 - .75, 17.2, -5.2), (X1 - .75, 17.2, 5.2), .16, 'steel', 10)
    for z in (-3.6, 3.6): c.turned(at(X1 - .75, 17.2, z) @ rot('X', 90), [(0, -.4), (.5, -.4), (.5, -.3), (.34, -.26), (.34, .26), (.5, .3), (.5, .4), (0, .4)], 14, 'iron2')
    for z in (-5.2, -1.6, 1.6, 5.2): c.box(X1 - 1.0, X1, 16.85, 17.05, z - .14, z + .14, 'iron', .02); c.hub(at(X1 - .75, 17.2, z), .3, .24, 'brass')


def walls(c):
    for make in (north_wall, south_wall, east_wall, gateway): make(c)
