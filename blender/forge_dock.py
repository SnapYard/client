"""What the smiths have set into the cave: the ledge and its lit walk, the stage from which one goes aboard, the wall toward the hall,
the bridges over the berth, and the cradle and stagings that a ship is built in. forge_dock_plan.py has the measurements."""
from forge_kit import *
from forge_plan import *
from forge_dock_plan import *
from forge_dock_plan import STANDS as YARD
from forge_floor import FLAT, bollard, chevron, plates, setts, tile
from forge_roof import hood_lamp
from forge_sluice import LINTEL, emblem
from forge_walls import rail, stones

EDGE = BASIN[1]
OUT = WEST - .02  # the face of the wall toward the hall


def paving(c):
    """Setts as the hall has them, with the walk in plates of iron between two lines of brass. It comes through the opening in the wall
    and goes straight on to the stage, and past its arch around the end of the basin."""
    p, q = PATH
    pool = (X0, FALLS[3][0] + 1.5, Z0, FALLS[3][1] + 1.6)
    way = [(WALK[0], OUT, p, q), (WALK[0], WALK[1], q, Z1 - .5), (STAGE[0], STAGE[1], q, EDGE), (STAGE[1], WEST, q + .4, EDGE - .72)]
    holes = [*way, (*ROLLERS[:2], ROLLERS[2], p), (*ROLLERS[:2], q, ROLLERS[3]), pool]
    for u0, u1, v0, v1 in ((X0, WEST, Z0, EDGE), (X0, BASIN[0], EDGE, Z1)):
        if c.lod:
            for a, b, d, e in minus((u0, u1, v0, v1), way): c.flat([(x, FLOOR, z) for x, z in ((a, d), (b, d), (b, e), (a, e))], 'sett', (0, 1, 0))
            continue
        c.flat([(x, FLOOR - .06, z) for x, z in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))], 'mortar', (0, 1, 0))
        c.flat([(x, FLOOR - .03, z) for x, z in ((u0 - 1.6, v0 - 1.6 * (v0 == Z0)), (u1, v0 - 1.6 * (v0 == Z0)), (u1, v0) if v0 == Z0 else (u0, v0), (u0, v0) if v0 == Z0 else (u0, v1), *(((u0, v1), (u0 - 1.6, v1)) if v0 == Z0 else ((u0 - 1.6, v1),)))], 'cinder', (0, 1, 0))  # and on under the columns
        setts(c, (u0, u1, v0, v1), holes, 1.15, .72, lambda x, z: 'burnt' if -22 < z < -17 and hash2(round(x * 5), round(z * 5), 44) > .45 else None)
    for r in way[:2] + way[3:]:
        if c.lod: c.flat([(x, FLOOR, z) for x, z in ((r[0], r[2]), (r[1], r[2]), (r[1], r[3]), (r[0], r[3]))], 'iron2', (0, 1, 0)); continue
        plates(c, r, [(ROLLERS[0], ROLLERS[1], p, ROLLERS[3])], 1.35, 1.0, .002)
    e, (a, b, d, f) = .07, way[3]  # the lines of brass, and arrows from the hall to the stage
    for x0, x1, z0, z1 in ((WALK[1], OUT, p - e, p), (WALK[1], STAGE[0], q, q + e), (STAGE[1], OUT, q, q + e), (WALK[1], WALK[1] + e, q + e, Z1 - .6), (WALK[1], WALK[1] + e, Z0 + 5.4, p), (a, b, d - e, d), (a, b, f, f + e)):
        for u, v, w, t in minus((x0, x1, z0, z1), [(ROLLERS[0], ROLLERS[1], -20, -8)]): tile(c, u, v, w, t, FLOOR + .012, 'brass', .05, .008)
    if c.lod: return
    for x in (-2.5, -3.9, -7.85): chevron(c, x, (d + f) / 2, 90)
    # The threshold that the gate goes down through: bars of iron between two lines of brass.
    a, b = WEST, 0
    for k in range(5): tile(c, a + .06, b - .06, OPENING[0] + (QUAY - OPENING[0]) * k / 5 + .012, OPENING[0] + (QUAY - OPENING[0]) * (k + 1) / 5 - .012, FLOOR + .006, 'gun', .05)
    for x in (a, b): tile(c, x - .05, x + .05, OPENING[0], QUAY, FLOOR + .02, 'brass', .05, .015)


def rollers(c):
    """The way from the hammer to the water: plates go down it to the ship. The rollers lie level with the floor."""
    x0, x1, z0, z1 = ROLLERS
    c.box(x0, x1, FLOOR - .3, FLOOR - .16, z0, z1, 'soot', 0)
    for a, b in ((x0, x0 + .16), (x1 - .16, x1)): c.box(a, b, FLOOR - .2, FLOOR + .01, z0, z1, 'iron2', .015)
    c.box((x0 + x1) / 2 - .06, (x0 + x1) / 2 + .06, FLOOR - .2, FLOOR - .02, z0, z1, 'iron', 0)
    n = round((z1 - z0) / .36) if not c.lod else 0
    for i in range(n):
        z = z0 + (i + .5) * (z1 - z0) / n
        for a, b in ((x0 + .18, (x0 + x1) / 2 - .08), ((x0 + x1) / 2 + .08, x1 - .18)): c.rod((a, FLOOR - .12, z), (b, FLOOR - .12, z), .115, 'steel', 8)
        if i % 3 == 0:
            for x in (x0 + .08, x1 - .08): c.rivet(FLAT, x, -z, FLOOR + .01, .045, 'brass')
    # A plate on its way, red hot at one end.
    c.box(x0 + .3, x1 - .3, FLOOR + .005, FLOOR + .07, -17.6, -15.4, 'gun', .012); c.box(x0 + .34, x1 - .34, FLOOR + .07, FLOOR + .078, -17.55, -16.5, 'embers', 0)


def quay(c):
    """The edge of the basin: a coping worn pale, the wall under it with weed along the water, and rings to tie up to."""
    for along, a, b in (('x', X0 + 2.0, WEST), ('z', EDGE, Z1 - .3)):
        n = round((b - a) / 1.45) if not c.lod else 1
        for i in range(n):
            u, v = a + (b - a) * i / n + .012, a + (b - a) * (i + 1) / n - .012
            r = (u, v, EDGE - .7, EDGE + .07) if along == 'x' else (BASIN[0] - .7, BASIN[0] + .07, u, v)
            c.box(r[0], r[1], 1.2, FLOOR + .05, r[2], r[3], ('worn', 'worn2')[i % 2], .035)
    for T, a, b in ((at(0, 0, EDGE), BASIN[0], WEST), (at(BASIN[0], 0, 0) @ rot('Y', 90), -Z1, -EDGE)):
        stones(c, T, a, b, BED, 1.2, (), 1.6, .65)
        c.slab(T, a, b, .16, .34, 0, .09, 'verdi2', .03); c.slab(T, a, b, -.3, .16, 0, .07, 'moss', .03)
        if c.lod: continue
        for i in range(round((b - a) / 2.6)):
            P = T @ at(a + 1.3 + i * 2.6, .86, .08); c.hub(P, .15, .1, 'iron2'); c.m.torus(.18, .03, 12, 5, c.use('steel'), P @ at(0, -.2, .08) @ rot('X', 90))
    for x in BOLLARDS: bollard(c, x, EDGE - 1.35)
    c.flat([(x, BED + .02, z) for x, z in ((BASIN[0], EDGE), (WEST + 1, EDGE), (WEST + 1, Z1 + .4), (BASIN[0], Z1 + .4))], 'basalt3', (0, 1, 0))
    # A line from the bollard by the stage, slack, over the edge and into the water.
    x, z = BOLLARDS[0], EDGE - 1.35
    c.pipe([(x + .25, FLOOR + .42, z + .1), (x + .55, FLOOR + .1, z + .5), (x + .5, FLOOR + .1, EDGE - .1), (x + .52, FLOOR - .1, EDGE + .16), (x + .58, -.5, EDGE + .2)], .045, 'sand', 7, .2, None)
    if c.lod: return
    for k in range(4): c.m.torus(.42 - .07 * (k % 2), .045, 18, 5, c.use('sand'), at(x - .95 + .02 * k, FLOOR + .05 + .075 * k, z - .15))


def stage(c):
    """Where one goes aboard: a floor of plate at the edge of the ledge, rails of brass, an arch with the forge's sign, and a gangway
    on chains that reaches out to the ship's side."""
    x0, x1, z0, z1 = STAGE
    a, b, _, end = GANGWAY
    mid = (a + b) / 2
    n, m = 4, 3
    for i in range(n):
        for j in range(m):
            u, v, p, q = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n, z0 + (z1 - z0) * j / m, z0 + (z1 - z0) * (j + 1) / m
            tile(c, u + .01, v - .01, p + .01, q - .01, FLOOR + .008, 'gun', .05)
            if not c.lod:
                for s in (u + .13, v - .13):
                    for t in (p + .13, q - .13): c.rivet(FLAT, s, -t, FLOOR + .008, .05, 'brass')
    for r in ((x0, x1, z0, z0 + .12), (x0, x0 + .12, z0 + .12, z1), (x1 - .12, x1, z0 + .12, z1)): tile(c, *r, FLOOR + .03, 'brass', .06, .015)
    # A ring let into the floor where one stands.
    R = FLAT @ at(BERTH[0], -BERTH[1], FLOOR + .008)
    for r, wide, col in ((1.0, .1, 'brass'), (.78, .05, 'bronze2')): c.ring(R, r, wide, .03, col, 32)
    for k in range(8 if not c.lod else 0): c.relief(R @ rot('Z', k * 45), [(-.07, .82), (.07, .82), (0, .92 if k % 2 else .52)][::1], .014, 'brass', .004)
    # Rails to the west and along the water. Toward the hall it is open, between two posts with lamps.
    y = FLOOR + .01
    for p, q in (((x0, z0 + 1.2), (x0, z1 - .15)), ((x0, z1 - .15), (a, z1 - .15)), ((b, z1 - .15), (x1, z1 - .15))): rail(c, p, q, y, 1.08, .75, 'bronze2')
    P = at(x1, FLOOR, z1 - .15)
    c.turned(P, [(.2, 0), (.2, .1), (.12, .18), (.09, 1.4), (.14, 1.44), (.14, 1.54), (0, 1.58)], 12, 'iron2'); c.turned(P, [(.1, .9), (.13, .92), (.13, 1.0), (.1, 1.02)], 12, 'brass', False); c.lamp(P @ at(0, 1.56, 0), .36)
    # The arch over the way in, on two posts, and the sign of the forge in its crown.
    top = 4.9
    for x in (x0, x1):
        c.box(x - .24, x + .24, FLOOR, FLOOR + .42, z0 - .24, z0 + .24, 'coping2', .04); c.box(x - .13, x + .13, FLOOR + .42, top, z0 - .13, z0 + .13, 'iron2', .03)
        for h in (.42, 1.6, top - FLOOR - .2): c.box(x - .17, x + .17, FLOOR + h, FLOOR + h + .1, z0 - .17, z0 + .17, 'brass', .02)
        s = 1 if x == x0 else -1
        c.pipe([(x, 4.8, z0), (x - s * .1, 5.36, z0 - .3), (x - s * .1, 5.36, z0 - .52)], .035, 'brass', 7, .15, None); c.lamp(at(x - s * .1, 5.36, z0 - .55), .34, .05)
    arc = [(BERTH[0] + (x1 - x0) / 2 * math.cos(t), top + 1.0 * math.sin(t), z0) for t in (math.pi * k / 14 for k in range(15))]
    c.bar(arc, .2, .3, 'iron2', (0, 0, 1), .25); c.bar([(x, y + .19, z) for x, y, z in arc], .28, .07, 'brass', (0, 0, 1), .2); c.bar([(x0, top - .1, z0), (x1, top - .1, z0)], .16, .2, 'iron2', (0, 0, 1), .3)
    for k in range(2, 13, 2) if not c.lod else (): c.bar([arc[k], (arc[k][0], top - .05, z0)], .07, .07, 'bronze2', (0, 0, 1), .2)
    emblem(c, at(BERTH[0], top + .62, z0 - .2) @ rot('Y', 180), .7); emblem(c, at(BERTH[0], top + .62, z0 + .2), .7); c.turned(at(BERTH[0], top + .62, z0) @ rot('X', 90), [(.7, -.21), (.74, -.21), (.74, .21), (.7, .21)], 24, 'iron2')
    # The gangway: planks between two girders, falling away to nothing at the hull.
    up = lambda t: GANGWAY_UP * t
    P = [(z1 + (end - z1) * t, FLOOR + .012 + up(t)) for t in (0, .5, 1)]
    k = 17 if not c.lod else 1
    for i in range(k):
        t, u = i / k, (i + 1) / k
        z, w = z1 + (end - z1) * t, z1 + (end - z1) * u
        c.skin([[(x, FLOOR + .014 + up(t) + h, z + .012) for x, h in ((a + .06, 0), (b - .06, 0), (b - .06, -.06), (a + .06, -.06))], [(x, FLOOR + .014 + up(u) + h, w - .012) for x, h in ((a + .06, 0), (b - .06, 0), (b - .06, -.06), (a + .06, -.06))]], ('wood', 'wood2')[i % 2], False)
        if i % 2 and not c.lod: c.box(a + .1, b - .1, FLOOR + up(t) + .014, FLOOR + up(t) + .04, z + .05, z + .1, 'brass', .006)
    for x in (a, b):
        c.bar([(x, FLOOR - .14, z1), (x, FLOOR - .02 + GANGWAY_UP, end)], .1, [.42, .2], 'iron2', (1, 0, 0), .2); c.bar([(x, FLOOR + .08, z1), (x, FLOOR + .08 + GANGWAY_UP, end)], .14, .05, 'brass', (1, 0, 0), .2)
        posts = [(x, z1 + (end - z1) * t, FLOOR + up(t)) for t in (.02, .34, .66, .98)]
        for x_, z, y0 in posts: c.bar([(x_, y0, z), (x_, y0 + 1.15, z)], .06, .06, 'bronze2', (1, 0, 0), .2); c.ball(at(x_, y0 + 1.2, z), .075, 'brass', 8)
        for (_, z, y0), (_, w, y2) in zip(posts, posts[1:]):
            for h in (1.05, .58): c.pipe([(x, y0 + h, z), (x, (y0 + y2) / 2 + h - .1, (z + w) / 2), (x, y2 + h, w)], .03 if h > 1 else .022, 'sand', 6, .6, None)
        # It hangs from two posts, by chains that draw it up over a wheel.
        s = -1 if x == a else 1
        q = x + s * .42
        c.box(q - .1, q + .1, FLOOR, 4.6, z1 - .55, z1 - .35, 'iron2', .03); c.box(q - .15, q + .15, 4.5, 4.62, z1 - .6, z1 - .3, 'brass', .02)
        W = at(q - s * .2, 4.2, z1 - .3) @ rot('Y', 90); c.gear(W, .3, 12, .1, 'iron2', 'brass', 4); c.box(min(q, q - s * .3), max(q, q - s * .3), 4.14, 4.26, z1 - .36, z1 - .24, 'steel', .01)
        c.chain((q - s * .22, 4.35, z1 - .1), (x + s * .07, FLOOR + .3 + up(.66), z1 + (end - z1) * .66), .15, 'steel')
        c.lamp(at(q, 4.62, z1 - .45), .3)


def hall_wall(c):
    """The wall between dock and hall from this side: the same stone, the frame that the gate runs in, and pipes that go through."""
    T = at(OUT, 0, 0) @ rot('Y', -90)  # x is z, out of the wall is west
    a, b, top = OPENING
    stones(c, T, Z0 - .4, a - 1.3, FLOOR + .6, 12.6); stones(c, T, Z0 - .4, a - 1.3, 12.6, 18, (), 1.2, .6); stones(c, T, a - 1.3, Z1 + .3, LINTEL[1], 18.2, (), 1.2, .6); stones(c, T, b + .34, Z1 + .4, BED, LINTEL[1], (), 1.2, .6)
    c.slab(T, Z0, a - 1.3, FLOOR, FLOOR + .6, -.01, .2, 'coping2', .05)
    for x0, x1, foot in ((a - 1.3, a, FLOOR), (b, b + .34, BED)):
        c.slab(T, x0, x1, foot, LINTEL[0], -.1, .62, 'iron', .03); c.slab(T, *((x1 - .14, x1) if x0 < 0 else (x0, x0 + .14)), foot, LINTEL[0], -.1, .74, 'brass', .025)
        if x0 < 0:
            for k in range(6): c.plate(T, x0 + .08, x1 - .22, FLOOR + .15 + k * 1.8, FLOOR + 1.8 + k * 1.8, .62, .08, 'iron2', .5, .06, .12)
        for y in (3.4, 6.1, 8.8, 11.5): c.slab(T, x0 - (.18 if x0 < 0 else 0), x1 + (.18 if x0 > 0 else 0), y - .22, y + .22, .6, .84, 'gun', .04)
    y0, y1 = LINTEL
    c.slab(T, a - 1.42, b + .34, y0, y1, -.1, .8, 'iron2', .04)
    for p, q, z in ((y0, y0 + .16, .95), (y1 - .16, y1, .95)): c.slab(T, a - 1.46, b + .34, p, q, .7, z, 'iron', .03)
    c.slab(T, a - 1.44, b + .34, y0 + .16, y0 + .24, .7, .9, 'brass', .015); c.slab(T, a - 1.44, b + .34, y1 - .24, y1 - .16, .7, .9, 'brass', .015)
    k = 12
    for i in range(k + 1):
        x = a - 1.2 + (b - a + 1.3) * i / k; c.slab(T, x - .09, x + .09, y0 + .24, y1 - .24, .8, .92, 'iron', .02)
        if i < k and not c.lod: w = (b - a + 1.3) / k; c.slab(T, x + .2, x + w - .2, y0 + .42, y1 - .42, .8, .84, 'red2', .02)
    # Lamps under the lintel that show the back of the gate, higher than any ship.
    for x in GATE_LAMPS: c.bar([T @ Vector((x, y0 + .5, .8)), T @ Vector((x, y0 + .7, 1.5)), T @ Vector((x, y0 + .55, 2.1))], .12, .16, 'iron2', T.to_3x3() @ Vector((1, 0, 0)), .2); hood_lamp(c, *(T @ Vector((x, y0 - .1, 2.1))))
    # Lamps on brackets where the walk comes through.
    for x, y in ((a - .65, 5.2), (a - .65, 7.9)): c.pipe([T @ Vector((x, y, .7)), T @ Vector((x, y + .35, .95)), T @ Vector((x, y + .35, 1.3))], .045, 'brass', 7, .2, None); c.lamp(T @ at(x, y + .35, 1.3), .42, .06)
    # Pipes from the furnace: they bring its breath to the forges of the ledge.
    for i, (y, r, col) in enumerate(((9.4, .34, 'copper'), (10.4, .22, 'verdi'))):
        z = -16.4 - i * .1
        c.pipe([(WEST + .2, y, z), (-3.2 - i * .6, y, z), (-3.2 - i * .6, y, -21.2 + i * .5), (-18.2, y, -21.2 + i * .5)], r, col, 12, 1.0, 'brass', 2.6)


def plan_board(c):
    """High on that wall, for all to work from: the ship herself, drawn white on blue, from the side and from above."""
    T = at(OUT, 6.35, -17.3) @ rot('Y', -90)
    w, h = 3.6, 1.55
    c.slab(T, -w - .16, w + .16, -h - .16, h + .16, 0, .12, 'iron2', .03); c.slab(T, -w, w, -h, h, .12, .14, 'ink', 0)
    for a, b, p, q in ((-w - .1, w + .1, h, h + .09), (-w - .1, w + .1, -h - .09, -h), (-w - .09, -w, -h, h), (w, w + .09, -h, h)): c.slab(T, a, b, p, q, .1, .19, 'brass', .02)
    if c.lod: return
    line = lambda pts, wide=.035: c.ribbon(T, pts, wide, .16, 'paper', .14)
    line([(-3.0, .5), (-2.7, -.12), (2.5, -.12), (3.1, .72), (2.2, .42), (-2.2, .4), (-3.0, .5)], .05); line([(-3.4, .1), (3.4, .1)], .018)
    line([(-1.3, .41), (-1.3, .72), (1.0, .72), (1.0, .42)]); line([(.1, .72), (.1, 1.0), (.9, 1.0), (1.0, .72)]); line([(.45, 1.0), (.4, 1.42)], .025)
    for x in (-.35, -.85): line([(x - .14, .72), (x - .22, 1.22), (x + .1, 1.22), (x + .14, .72)])
    for x in (-1.9, 1.65): line([(x - .32, .42), (x - .26, .6), (x + .26, .6), (x + .32, .42)]); line([(x, .54), (x + (.62 if x > 0 else -.62), .56)], .03)
    for k in range(9): c.ring(T @ at(-2.0 + k * .48, .24, .14), .055, .02, .01, 'paper', 10)
    y = -.85
    for s in (-1, 1): line([(-2.95, y), (-2.8, y + s * .3), (-1.6, y + s * .42), (1.4, y + s * .4), (2.5, y + s * .2), (3.1, y)], .05)
    line([(-3.3, y), (3.3, y)], .018)
    for k in range(13): x = -2.5 + k * .4; v = .4 if -1.7 < x < 1.5 else .24; line([(x, y - v), (x, y + v)], .014)
    for x in (-1.9, 1.65): c.ring(T @ at(x, y, .14), .24, .04, .012, 'paper', 16)
    for x in (-.35, -.85): c.ring(T @ at(x, y, .14), .13, .03, .012, 'paper', 14)
    for x in (-2.4, 0, 2.4): c.pipe([T @ Vector((x, h + .1, .1)), T @ Vector((x, h + .45, .3)), T @ Vector((x, h + .45, .62))], .03, 'brass', 7, .15, None); c.turned(T @ at(x, h + .36, .66), [(.2, -.1), (.17, 0), (.06, .11), (0, .13)], 12, 'verdi2'); c.turned(T @ at(x, h + .36, .66), [(0, -.08), (.19, -.1)], 12, 'coping'); c.ball(T @ at(x, h + .3, .66), .055, 'glow', 8)


def cranes(c):
    """Two bridges over the berth on rails: posts on the ledge carry one, and the other hangs from the rock. All of it is higher than any mast."""
    a, b = X0 + 1.2, OUT
    c.ibeam((a, RAIL - .35, RAIL_N), (b, RAIL - .35, RAIL_N), .4, .6, 'iron', edge='iron2'); c.bar([(a, RAIL + .01, RAIL_N), (b, RAIL + .01, RAIL_N)], .12, .12, 'steel', (0, 0, 1), .3)
    c.ibeam((a + 1, RAIL - .3, RAIL_S), (b, RAIL - .3, RAIL_S), .36, .5, 'iron', edge='iron2'); c.bar([(a + 1, RAIL + .01, RAIL_S), (b, RAIL + .01, RAIL_S)], .12, .12, 'steel', (0, 0, 1), .3)
    for x in (-21.6, -17.8, -13.4, -9.2, -5.2): c.rod((x, RAIL - .1, RAIL_S), (x, max(RAIL + .6, ceiling(x, RAIL_S) + .4), RAIL_S), .07, 'gun', 7); c.box(x - .2, x + .2, RAIL - .66, RAIL - .5, RAIL_S - .3, RAIL_S + .3, 'steel', .02)
    for x in POSTS:
        z = RAIL_N
        c.box(x - .42, x + .42, FLOOR, FLOOR + .36, z - .42, z + .42, 'coping2', .05)
        c.ibeam((x, FLOOR + .36, z), (x, RAIL - .65, z), .42, .42, 'red2', (1, 0, 0), .07, 'red')
        for y in (FLOOR + .36, 4.6, 8.2): c.box(x - .26, x + .26, y, y + .12, z - .26, z + .26, 'brass', .02)
        for s in (-1, 1): c.bar([(x, RAIL - 2.6, z), (x + s * 1.7, RAIL - .66, z)], .2, .2, 'red2', (0, 0, 1), .3)
    for n, x in enumerate(CRANES):
        y, z0, z1 = RAIL + .75, -14.6, RAIL_S + .3
        for d in (-.75, .75):
            c.lattice((x + d, y, z0), (x + d, y, z1), 1.0, .24, 'red2', edge='red', step=1.25, rod=.1); c.bar([(x + d, y + .56, z0), (x + d, y + .56, z1)], .09, .1, 'steel', (1, 0, 0), .2)
        for w in (RAIL_N, RAIL_S):
            c.box(x - 1.3, x + 1.3, RAIL + .14, RAIL + .32, w - .2, w + .2, 'iron2', .03)
            for d in (-.9, .9): c.turned(at(x + d, RAIL + .22, w) @ rot('X', 90), [(0, -.1), (.2, -.1), (.25, -.07), (.25, .07), (.2, .1), (0, .1)], 12, 'steel')
        for w in (z0, z1): c.box(x - .95, x + .95, y - .55, y + .6, w - .08, w + .08, 'red', .03)
        for w, low in ((-12.5, (7.4, 7.6)[n]), (-1.2, 11.55)):  # a hoist over the ledge, and one over the ship that stays high
            t = y + .62
            c.box(x - .95, x + .95, t, t + .18, w - .6, w + .6, 'iron2', .03); c.turned(at(x, t + .5, w) @ rot('Z', 90), [(0, -.6), (.36, -.6), (.36, -.52), (.27, -.48), (.27, .48), (.36, .52), (.36, .6), (0, .6)], 14, 'gun'); c.gear(at(x + .72, t + .5, w) @ rot('Y', 90), .44, 14, .1, 'iron2', 'brass', 5)
            for e in (-.16, .16): c.chain((x + e, t, w), (x + e, low + .3, w), .24 if low > 9 else .3, 'gun')
            c.box(x - .3, x + .3, low - .1, low + .34, w - .15, w + .15, 'red', .04); c.turned(at(x, low + .14, w) @ rot('Z', 90), [(0, -.33), (.12, -.33), (.12, .33), (0, .33)], 8, 'brass')
            if low < 9: c.hook(at(x, low - .08, w), .6)
    # What they carry over the ledge: a blade of a screw, and a ring of a boiler.
    x = CRANES[0]; c.chain((x, 7.0, -12.5), (x, 6.6, -12.5), .2, 'steel'); T = at(x, 5.75, -12.5) @ rot('Y', 25)
    c.ring(T, .85, .1, .5, 'iron2', 24); c.ring(T, .88, .06, .1, 'brass', 24); c.ring(T @ at(0, 0, .22), .88, .1, .07, 'steel', 24); c.ring(T @ at(0, 0, -.22), .88, .1, .07, 'steel', 24)


def hoods(c):
    """Lamps under shades of enamel, over the works, the walk and the ship."""
    for x, z, y, _ in HOODS: hood_lamp(c, x, y, z); c.rod((x, y + .6, z), (x, max(RAIL + .3, ceiling(x, z) + .3) if abs(z) > 7 else RAIL + .3, z), .03, 'soot', 5)


def cradle(c):
    """Arms of iron that stand up out of the water on both sides of the berth, drawn back from the ship, and what they hold her with."""
    for x in CRADLE:
        for s in (-1, 1):
            foot, knee, head = Vector((x, BED, s * 7.05)), Vector((x, .2, s * 7.1)), Vector((x, 3.1, s * (8.1 if s < 0 else 7.75)))
            if s < 0: head = Vector((x, 3.0, -7.95))
            c.bar([foot, knee, (knee + head) / 2 + Vector((0, -.1, s * .1)), head], [.34, .34, .32, .26], [.5, .46, .4, .3], 'iron2', (1, 0, 0), .25)
            c.bar([knee + Vector((0, .3, -s * .16)), (knee + head) / 2 + Vector((0, 0, -s * .1)), head + Vector((0, 0, -s * .1))], .1, .08, 'brass', (1, 0, 0), .2)
            # The pad, faced with timber, on a screw with a wheel on its end.
            p = Vector((x, 2.2, s * 7.5)); way = Vector((0, -.12, -s)).normalized()
            c.rod(p - way * .5, p + way * .42, .07, 'steel', 8); q = p + way * .42
            c.box(x - .34, x + .34, q.y - .26, q.y + .26, *sorted((q.z, q.z - s * .1)), 'iron2', .02); c.box(x - .36, x + .36, q.y - .28, q.y + .28, *sorted((q.z - s * .1, q.z - s * .2)), 'wood2', .02)
            c.hub(at(p.x, p.y, p.z) @ rot('Y', 0 if s < 0 else 180), .2, .3, 'brass'); c.handwheel(at(x, p.y + .05, p.z + s * .28) @ rot('Y', 0 if s > 0 else 180), .28, 'red', .2)
    for s in (-1, 1): c.bar([(CRADLE[0], .42, s * 7.12), (CRADLE[-1], .42, s * 7.12)], .2, .24, 'iron', (0, 0, 1), .3)


def staging(c):
    """Timber and planks against the far wall, as high as a ship's rail and her bridge, with ladders and lamps."""
    z0, z1 = CLEAR + .06, 7.75
    for n, (a, b) in enumerate(STAGINGS):
        k = max(2, round((b - a) / 1.7))
        for i in range(k + 1):
            x = a + (b - a) * i / k
            c.bar([(x, BED, z0 + .08), (x, DECKS[-1] + 1.05, z0 + .08)], .15, .15, 'wood', (1, 0, 0), .2)
            for y in DECKS: c.box(x - .06, x + .06, y - .24, y - .08, z0 - .02, z1, 'wood', .015); c.box(x - .1, x + .1, y - .28, y - .02, z0, z0 + .16, 'iron2', .015)
        for y in DECKS:
            m = 3
            for j in range(m): c.box(a - .2, b + .2, y - .08, y - .015 * (j % 2), z0 + .18 + (z1 - z0 - .2) * j / m, z0 + .16 + (z1 - z0 - .2) * (j + 1) / m, ('wood2', 'wood', 'wood2')[j], .012)
            c.bar([(a - .1, y + .95, z0 + .02), (b + .1, y + .95, z0 + .02)], .08, .1, 'wood2', (0, 0, 1), .2); c.bar([(a - .1, y + .5, z0 + .02), (b + .1, y + .5, z0 + .02)], .05, .08, 'wood', (0, 0, 1), .2)
        for i in range(k):  # braces
            x, w = a + (b - a) * i / k, a + (b - a) * (i + 1) / k
            if i % 2 == n % 2: c.bar([(x, .5, z0 + .02), (w, DECKS[0] - .1, z0 + .02)], .05, .12, 'wood', (0, 0, 1), .1); c.bar([(w, DECKS[1] + .1, z0 + .02), (x, DECKS[2] - .1, z0 + .02)], .05, .12, 'wood', (0, 0, 1), .1)
        for (y0, y1), x in zip(((-.6, DECKS[0]), (DECKS[0], DECKS[1]), (DECKS[1], DECKS[2])), (a + .6, b - .7, a + .7)):
            for s in (-.2, .2): c.bar([(x + s, y0, z0 - .02), (x + s, y1 + .8, z0 + .06)], .05, .06, 'wood2', (1, 0, 0), .2)
            for i in range(round((y1 - y0 + .6) / .32) if not c.lod else 0): c.bar([(x - .2, y0 + .2 + i * .32, z0 + .0), (x + .2, y0 + .2 + i * .32, z0 + .0)], .035, .035, 'wood', (0, 1, 0), 0)
        for x, y in ((a + (b - a) * .3, DECKS[1]), (a + (b - a) * .8, DECKS[2]), (a + (b - a) * .62, DECKS[0])): c.lamp(at(x, y - .28, z0 + .34), .26, .12)
        for x, y, col in ((a + 1.5, DECKS[0], 'red2'), (b - 1.6, DECKS[1], 'verdi2')): c.turned(at(x, y, z1 - .3), [(.17, 0), (.2, .2), (.17, .42), (0, .42)], 12, col); c.turned(at(x, y, z1 - .3), [(.19, .1), (.21, .12), (.21, .16), (.19, .18)], 12, 'brass', False)


def dock(c):
    import forge_yard
    from forge_cave import cave
    made = [cave, paving, rollers, quay, stage, hall_wall, plan_board, cranes, hoods, cradle, staging]
    for make in made:
        before = len(c.m.bm.faces); make(c); print(f'-- {make.__name__}: {len(c.m.bm.faces) - before} faces', flush=True)
    before = len(c.m.bm.faces)
    for name, x, z, turn, k, _ in YARD:
        if not c.lod or name in ('hearth', 'hammer', 'screws', 'post', 'plates'): place(c, getattr(forge_yard, name), x, FLOOR, z, turn, **k)
    print(f'-- yard: {len(c.m.bm.faces) - before} faces', flush=True)
