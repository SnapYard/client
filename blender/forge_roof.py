"""Over people's heads: a roof of black iron on riveted trusses, open to the sky along its ridge, and the crane that runs under it."""
from forge_kit import *
from forge_plan import *
from forge_walls import X0, X1, Z0, Z1

RAILS = 13.2  # how high the crane runs
BRIDGE = LADLE[0]


def deck_plates(c):
    """The underside of the roof, bay by bay: sheets between purlins, with ribs."""
    pts = sorted((z, y - THICK - .1) for z, y in ROOF)
    marks = [X0, *TRUSSES[1:-1], X1]
    for (a, p), (b, q) in zip(pts, pts[1:]):
        if b - a < .01:  # the steps in it: louvers
            louvers(c, a, *sorted((p, q))); continue
        a1, b1 = max(a, Z0 - .05), min(b, Z1 + .05)
        if b1 <= a1: continue
        f = lambda z: p + (q - p) * (z - a) / (b - a)
        k = max(1, round((b1 - a1) / 1.55))
        for x0, x1 in zip(marks, marks[1:]):
            lit = a == 0 and any(l < (x0 + x1) / 2 < r for l, r in LIGHTS)
            for i in range(k):
                u, v = a1 + (b1 - a1) * i / k, a1 + (b1 - a1) * (i + 1) / k
                for l, r in ((x0, light_at(x0, x1)[0]), (light_at(x0, x1)[1], x1)) if lit else ((x0, x1),):
                    c.flat([(l, f(u), u), (r, f(u), u), (r, f(v), v), (l, f(v), v)], 'soot', (0, -1, 0))
                if lit:
                    l, r = light_at(x0, x1)
                    for s, t in ((u, min(v, GLASS[0])), (max(u, GLASS[1]), v)):
                        if t - s > .02: c.flat([(l, f(s), s), (r, f(s), s), (r, f(t), t), (l, f(t), t)], 'soot', (0, -1, 0))
                c.bar([(x0, f(u) - .1, u), (x1, f(u) - .1, u)], .16, .2, 'iron2', (0, 0, 1), .2)
            m = 5 if not c.lod else 0
            for j in range(1, m):
                x = x0 + (x1 - x0) * j / m
                if lit and light_at(x0, x1)[0] < x < light_at(x0, x1)[1]:
                    for s, t in ((a1, GLASS[0]), (GLASS[1], b1)): c.bar([(x, f(s) - .04, s), (x, f(t) - .04, t)], .1, .08, 'iron', (1, 0, 0), 0)
                else: c.bar([(x, f(a1) - .04, a1), (x, f(b1) - .04, b1)], .1, .08, 'iron', (1, 0, 0), 0)
            if lit:  # the frame of the open light, and its bars
                l, r = light_at(x0, x1); s, t = GLASS
                for u in (l, r): c.bar([(u, f(s) + .1, s), (u, f(t) + .1, t)], .14, .5, 'gun', (1, 0, 0), .2)
                for z in (s, t): c.bar([(l, f(z) + .1, z), (r, f(z) + .1, z)], .14, .5, 'gun', (0, 0, 1), .2)
                for j in range(1, 6): x = l + (r - l) * j / 6; c.bar([(x, f(s) + .3, s), (x, f(t) + .3, t)], .06, .14, 'iron2', (1, 0, 0), 0)
                c.bar([(l, f((s + t) / 2) + .3, (s + t) / 2), (r, f((s + t) / 2) + .3, (s + t) / 2)], .06, .14, 'iron2', (0, 0, 1), 0)


def light_at(x0, x1): return next(l for l in LIGHTS if x0 < sum(l) / 2 < x1)


def louvers(c, z, low, high):
    """Slats in the sides of the lantern, cold with the day behind them, and warm in the step of the long slope."""
    s = 1 if z > 0 else -1
    T = (south if s > 0 else north)(z - s * .08)
    cold = abs(z) < 5
    ends = (X0, X1) if s < 0 else (-X1, -X0)
    c.sheet(T, [(ends[0], low), (ends[1], low), (ends[1], high), (ends[0], high)], -.02, 'soot')
    for k in range(10):
        x = (.9 + k * 2.5) * -s
        c.sheet(T, [(x - .1, low + .3), (x + (1.9 if s < 0 else -1.9), low + .3), (x + (1.9 if s < 0 else -1.9), high - .25), (x - .1, high - .25)], .0, 'day' if cold else 'embers')
        a, b = sorted((x, x + (1.9 if s < 0 else -1.9)))
        for j in range(4 if not c.lod else 2): y = low + .35 + (high - low - .7) * j / 3; c.slab(T, a - .15, b + .12, y, y + .16, .0, .14, 'iron', .02)
        c.slab(T, a - .24, a - .1, low, high, 0, .2, 'iron2', .02)


def truss(c, x):
    """Two chords of plate with braces between them, and an arched rib under it that comes down on the columns."""
    z0, z1 = Z0 + .2, Z1 - .2
    y = CHORD + .3
    for s in (-1, 1): c.bar([(x + s * .24, CHORD + .06, z0), (x + s * .24, CHORD + .06, z1)], .3, .12, 'iron2', (1, 0, 0), .3)
    c.bar([(x, y, z0), (x, y, z1)], .1, .5, 'iron', (1, 0, 0), 0)
    c.bar([(x, CHORD + .6, z0), (x, CHORD + .6, z1)], .62, .1, 'iron2', (1, 0, 0), .3)
    c.bar([(x, CHORD + .67, z0), (x, CHORD + .67, z1)], .3, .05, 'brass', (1, 0, 0), .2)
    feet = (z0, -20.4, -17.2, -13.4, -10.4, -7.3, -4.3, 0, 4.3, z1)
    peak = lambda z: roof_at(z) - .42
    for i, (a, b) in enumerate(zip(feet, feet[1:])):
        ends = (peak(a + .02), peak(b - .02))
        c.bar([(x, ends[0], a), (x, ends[1], b)], .44, .34, 'iron2', (1, 0, 0), .3)
        up = i % 2 == 0
        c.bar([(x, CHORD + .6, a if up else b), (x, ends[1] if up else ends[0], b if up else a)], .26, .22, 'iron', (1, 0, 0), .3)
        if i and ends[0] - CHORD > 1.2: c.bar([(x, CHORD + .6, a), (x, max(peak(a - .02), ends[0]), a)], .3, .2, 'gun', (1, 0, 0), .3)
        if c.lod or not i: continue
        for s in (-1, 1):  # gussets where they meet
            G = at(x + s * .2, CHORD + .62, a) @ rot('Y', 90 * s)
            c.relief(G, [(-.7, 0), (.7, 0), (.3, .62), (-.3, .62)], .05, 'gun', .015, -.02)
            for u, v in ((-.42, .12), (0, .12), (.42, .12), (-.2, .42), (.2, .42)): c.rivet(G, u, v, .05, .055, 'brass')
    if not c.lod:
        for s in (-1, 1): c.rivets(at(x + s * .06, 0, 0) @ rot('Y', 90 * s), -s * z0, y, -s * z1, y, .62, 0, .05)
    # A bow under it over the water, for looks as much as for strength.
    for a, b, h in ((-21.9, -8.2, 2.6), (-7.0, 5.7, 2.6)):
        if x == TRUSSES[1] or a < -8 and x == TRUSSES[2]: continue
        arc = [(x, CHORD - h * (1 - math.sin(t)) ** 1.6, (a + b) / 2 - (b - a) / 2 * math.cos(t)) for t in (k / 12 * math.pi for k in range(13))]
        c.bar(arc, .3, .2, 'iron', (1, 0, 0), .3)
        if c.lod: continue
        for k in (1, 2, 3, 9, 10, 11): c.bar([arc[k], (x, CHORD + .05, arc[k][2])], .14, .1, 'iron2', (1, 0, 0), .2)


def girders(c):
    """Lengthwise: lattices over the edge of the quay, and the rails of the crane on brackets."""
    for z in (-6.9, -13.35): c.lattice((X0 + .1, 17.0, z), (X1 - .1, 17.0, z), 1.0, .3, 'iron', edge='iron2', step=1.4)
    for z, s in ((Z0 + .95, 1), (Z1 - .7, -1)):
        a = LEDGE_X if s < 0 else X0
        c.ibeam((a, RAILS - .35, z), (X1, RAILS - .35, z), .42, .62, 'iron', edge='iron2'); c.bar([(a, RAILS + .02, z), (X1, RAILS + .02, z)], .13, .13, 'steel', (0, 0, 1), .3)
        for x in (3.4, 9.6, 15.7, 21.8) if s > 0 else (3.4, 5.6, 13.2, 15.7, 20.4, 23.6):
            if s > 0 and 7 < x < 18: continue
            c.box(x - .14, x + .14, RAILS - .95, RAILS - .66, *sorted((z + s * .2, z - s * 1.0)), 'iron2', .03)


LEDGE_X = 1.7


def crane(c):
    """A bridge of two lattices from wall to wall, a crab on it with its drum, and the ladle that hangs over the floor's corner."""
    x, z = LADLE
    a, b, y = Z0 + .95, Z1 - .7, RAILS + .75
    for d in (-1.0, 1.0):
        c.lattice((x + d, y, a), (x + d, y, b), 1.1, .3, 'red2', edge='red', step=1.35, rod=.12)
        c.bar([(x + d, y + .62, a + .2), (x + d, y + .62, b - .2)], .1, .12, 'steel', (1, 0, 0), .2)
    for w in (a, b):  # the carriages at its ends
        c.box(x - 1.6, x + 1.6, RAILS + .16, RAILS + .7, w - .24, w + .24, 'iron2', .04)
        for d in (-1.2, 1.2): c.turned(at(x + d, RAILS + .26, w) @ rot('X', 90), [(0, -.12), (.24, -.12), (.3, -.08), (.3, .08), (.24, .12), (0, .12)], 14, 'steel')
        c.box(x - 1.62, x + 1.62, RAILS + .6, RAILS + .72, w - .27, w + .27, 'brass', .02)
    # The crab.
    t = y + .72
    c.box(x - 1.3, x + 1.3, t, t + .26, z - 1.1, z + 1.1, 'iron2', .04)
    c.turned(at(x, t + .72, z) @ rot('Z', 90), [(0, -.85), (.5, -.85), (.5, -.75), (.36, -.7), (.36, .7), (.5, .75), (.5, .85), (0, .85)], 16, 'gun')
    c.gear(at(x + 1.0, t + .72, z) @ rot('Y', 90), .62, 18, .14, 'iron2', 'brass', 5); c.gear(at(x + 1.0, t + .56, z + .78) @ rot('Y', 90), .26, 9, .14, 'bronze2', 'steel', 0)
    for d in (-1.12, .82): c.box(x + d, x + d + .16, t + .26, t + .95, z - .3, z + .3, 'iron', .03)
    # Down through the bridge: two falls of chain, a block with sheaves, a hook, and the yoke.
    block = LADLE_TOP + 1.9
    for d in (-.3, .3):
        for e in (-.16, .16): c.chain((x + d, t + .3, z + e), (x + d, block + .5, z + e), .34)
    c.box(x - .52, x + .52, block - .1, block + .5, z - .24, z + .24, 'red', .06)
    for d in (-.3, .3): c.turned(at(x + d, block + .32, z) @ rot('Z', 90), [(0, -.09), (.36, -.09), (.3, 0), (.36, .09), (0, .09)], 16, 'brass')
    c.hook(at(x, block - .05, z), .85)
    ladle(c, x, z)


LADLE_TOP = 8.0


def ladle(c, x, z):
    y = LADLE_TOP
    T = at(x, y - 2.5, z)
    c.bar([(x, y + 1.28, z - 1.55), (x, y + 1.42, z), (x, y + 1.28, z + 1.55)], .3, .26, 'iron2', (1, 0, 0), .3); c.hub(at(x, y + 1.38, z) @ rot('Y', 90), .22, .42, 'brass')
    for s in (-1, 1): c.bar([(x, y + 1.36, z + s * 1.5), (x, y - .9, z + s * 1.5)], .22, .12, 'steel', (1, 0, 0), .3); c.hub(at(x, y - .8, z + s * 1.5), .3, .22, 'brass'); c.rod((x, y - .8, z + s * 1.2), (x, y - .8, z + s * 1.62), .12, 'steel')
    c.turned(T, [(0, 0), (.85, 0), (1.0, .14), (1.24, 2.3), (1.34, 2.34), (1.34, 2.5), (1.12, 2.5), (1.08, 2.3)], 28, 'gun')
    for h, q in ((.35, 1.045), (1.45, 1.165), (2.0, 1.22)): c.turned(T, [(q - .03, h), (q + .06, h + .02), (q + .08, h + .2), (q, h + .22)], 28, 'brass' if h == 1.45 else 'iron2', False)
    for k in range(18 if not c.lod else 0):
        a = k * 20
        for h, q in ((.8, 1.1), (1.85, 1.205)): c.rivet(T @ rot('Y', a) @ at(0, h, q), 0, 0, 0, .05)
    # Its lip, the wheel that tips it, and what is in it.
    c.skin([[(-1.2 + dx, 2.5, -.3), (-1.2 + dx, 2.5, .3), (-1.2 + dx - .05, 2.2, .2), (-1.2 + dx - .05, 2.2, -.2)] for dx in (0, -.42)], 'gun', False, T)
    c.gear(at(x, y - .8, z + 1.78), .45, 14, .1, 'iron2', 'steel', 5); c.handwheel(at(x, y - .8, z + 1.8), .3, 'red', .2)
    pool = [[(T @ Vector((1.1 * r * math.cos(t), 2.36, 1.1 * r * math.sin(t))), r * 1.4, r * math.sin(t), .95 - .3 * r, .05) for t in (k / 12 * math.tau for k in range(13))] for r in (.05, .55, 1)]
    c.molten(pool, (0, 1, 0))


def ducts(c):
    """The breath of the forge: a great flue along the north side, and smoke pipes from the stoves up through the roof."""
    c.pipe([(1.0, 13.6, -21.6), (1.0, 14.6, -15.0), (4.2, 14.6, -11.0), (4.2, roof_at(-11) - .1, -11.0)], .42, 'iron2', 14, 1.0, 'gun')
    c.pipe([(18.4, 14.5, -21.7), (24.0, 14.5, -21.7), (24.0, 14.5, -14.5), (24.0, roof_at(-14.5) - .1, -14.5)], .5, 'gun', 14, 1.1, 'brass')
    c.pipe([(24.6, FLOOR, -9.3), (24.6, 9.3, -9.3), (24.6, 9.3, -12.6), (24.6, roof_at(-12.6) - .1, -12.6)], .2, 'verdi', 10, .7, 'brass')
    for x, z, y, _ in HANGING: c.rod((x, y + .6, z), (x, CHORD if abs(z) < 3 else 16.5, z), .03, 'soot', 5); hood_lamp(c, x, y, z)


def white_ring(c):
    """Ten white lamps for the casting floor, each at the top of a deep shade with bars across its mouth, on a hoop close under the trusses.
    The shades keep their light on the floor and the walk around it. None of it is lower than a player's camera can go up."""
    x, z, y, r = RING
    T = at(x, y, z)
    for q, wide in ((r + .5, .1), (r - .5, .08)): c.turned(T, [(q - wide, 0), (q + wide, 0), (q + wide, .2), (q - wide, .2), (q - wide, 0)], 40 if not c.lod else 16, 'iron2', False)
    c.turned(T, [(r + .6, .06), (r + .64, .06), (r + .64, .14), (r + .6, .14)], 40 if not c.lod else 16, 'brass', False)
    for k in range(RING_LAMPS):
        a = math.tau * k / RING_LAMPS; L = T @ at(r * math.cos(a), 0, r * math.sin(a))
        c.turned(L, [(.44, -SHADE), (.36, -.5), (.2, .1), (.1, .3), (0, .32)], 16, 'verdi2'); c.turned(L, [(0, .1), (.17, .08), (.33, -.5), (.41, -SHADE)], 16, 'soot'); c.turned(L, [(.4, -SHADE - .03), (.47, -SHADE - .03), (.47, -SHADE + .06), (.4, -SHADE + .06)], 16, 'brass', False)
        if c.lod: continue
        c.turned(L, [(0, -.16), (.1, -.1), (.12, .02), (0, .08)], 10, 'white')
        for t in (0, 60, 120): c.bar([L @ rot('Y', t) @ Vector((u, -SHADE - .02, 0)) for u in (-.43, .43)], .025, .03, 'brass', (0, 1, 0), 0)
        c.bar([T @ Vector((q * math.cos(a), .1, q * math.sin(a))) for q in (r - .5, r + .5)], .1, .12, 'iron2', (0, 1, 0), .2)
    for k in range(4):  # held to the trusses by plates
        a = math.radians(k * 90 + 45); p = (x + (r + .5) * math.cos(a), z + (r + .5) * math.sin(a))
        c.bar([(p[0], y + .1, p[1]), (p[0], roof_at(p[1]) - .2, p[1])], .07, .07, 'gun', (0, 0, 1), 0)


def far_slope(c):
    """The long side of the roof: rods that brace it from truss to truss, a vent in each bay, and lanterns on the trusses."""
    under = lambda z: roof_at(z) - .5
    for x, w in zip(TRUSSES, TRUSSES[1:]):
        for a, b in ((-22.4, -18.2), (-18.2, -13.9), (-12.6, -8.6)):
            for p, q in ((a, b), (b, a)): c.rod((x + .2, under(p) + .06, p), (w - .2, under(q) + .06, q), .035, 'steel', 6)
            if not c.lod: m = ((x + w) / 2, (under(a) + under(b)) / 2 + .06, (a + b) / 2); c.turned(at(*m), [(0, -.05), (.17, -.04), (.17, .04), (0, .05)], 10, 'brass')
    for x, z in HIGH_LAMPS: c.box(x - .14, x + .14, CHORD - .3, CHORD - .06, z - .14, z + .14, 'iron2', .02); c.lamp(at(x, CHORD - .3, z), .42, .15)


def smoke_hoods(c):
    """Under the flues that go out through the roof (forge_towers.py): a bell of ribbed plate with a brass hem, hung on four rods."""
    for x, z, r in ((5, -9, 1.0), (15.4, -8, 1.25), (12, 5.2, .85)):
        top = roof_at(z) + .1; low = max(CHORD + 1.0, top - 3.0)
        T = at(x, 0, z)
        c.turned(T, [(r * 2.05, low), (r * 2.05, low + .3), (r * 1.15, low + 1.7), (r * 1.1, top)], 16, 'plate'); c.turned(T, [(r * 1.04, top), (r * 1.08, low + 1.7), (r * 1.98, low + .3), (r * 1.98, low)], 16, 'soot')
        c.turned(T, [(r * 1.96, low - .06), (r * 2.12, low - .06), (r * 2.12, low + .12), (r * 2.05, low + .14)], 16, 'brass'); c.turned(T, [(r * 1.1, low + 1.66), (r * 1.26, low + 1.7), (r * 1.26, low + 1.9), (r * 1.1, low + 1.94)], 16, 'brass', False)
        for k in range(8):
            t = math.radians(k * 45)
            c.bar([(x + q * math.sin(t), y, z + q * math.cos(t)) for q, y in ((r * 2.07, low + .1), (r * 2.07, low + .3), (r * 1.17, low + 1.68))], .1, .08, 'gun', (math.cos(t), 0, -math.sin(t)), 0)


def hood_lamp(c, x, y, z):
    """A lamp under a wide enameled shade."""
    T = at(x, y, z)
    c.turned(T, [(.62, 0), (.58, .1), (.22, .42), (.12, .6), (0, .62)], 18, 'verdi2'); c.turned(T, [(0, .08), (.56, .02), (.6, 0)], 18, 'coping'); c.turned(T, [(0, -.16), (.13, -.08), (.15, .06), (0, .1)], 10, 'glow'); c.turned(T, [(.6, -.03), (.65, -.03), (.65, .04), (.6, .04)], 18, 'brass', False)


def roof(c):
    deck_plates(c)
    for x in TRUSSES: truss(c, x)
    for make in (girders, crane, ducts, white_ring, far_slope, smoke_hoods): make(c)
