"""The great furnace, which is the altar of the hall: a hearth of firebrick bound in iron, a riveted shell over it that swells and
draws in again, the ring of pipe that blows it, and what stands beside it: the blowing engine, the hoist and the gallery."""
from forge_kit import *
from forge_plan import *
from forge_walls import Z0, deck, rail

CX, CZ = (FURNACE[0] + FURNACE[1]) / 2, -25.0  # the middle of the shell, which is mostly in the mountain
FRONT = FURNACE[3]
HALF, SILL, CROWN = 1.62, 3.05, 4.75  # its mouth: half as wide, its foot, and where its arch springs
TAP = 2.42
RING = 8.75, 5.05, .46  # the pipe around it: height, radius, thickness
SHELL = ((7.3, 4.05), (8.0, 4.25), (9.4, 4.75), (10.2, 4.8), (12.0, 4.3), (14.0, 3.7), (16.0, 3.3))
SPOUT = (-20.62, 1.98)  # where the metal leaves it: z and height


def radius(y):
    for (a, p), (b, q) in zip(SHELL, SHELL[1:]):
        if y <= b: return p + (q - p) * (max(y, a) - a) / (b - a)
    return SHELL[-1][1]


def round_plate(c, y0, y1, a0, a1, col, out=0, n=4):
    """A bent plate of the shell between two heights and two bearings, in degrees from due south."""
    rows = []
    for y in (y0, y1):
        r = radius(y) + out
        rows.append([(CX + r * math.sin(math.radians(a0 + (a1 - a0) * i / n)), y, CZ + r * math.cos(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)])
    for i in range(n): c.flat([rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]], col, (math.sin(math.radians(a0 + (a1 - a0) * (i + .5) / n)), 0, math.cos(math.radians(a0 + (a1 - a0) * (i + .5) / n))))


def hoop(c, y, high, out, col, wide=80, n=28):
    """A band around the shell."""
    n = n if not c.lod else 10
    ring = []
    for i in range(n + 1):
        a = math.radians(-wide + 2 * wide * i / n)
        p = lambda r, h: (CX + r * math.sin(a), h, CZ + r * math.cos(a))
        ring.append([p(radius(y) - .05, y), p(radius(y) + out, y + high * .12), p(radius(y + high) + out, y + high * .88), p(radius(y + high) - .05, y + high)])
    c.skin(ring, col, False)


def shell(c):
    rows = (7.3, 8.0, 9.4, 10.2, 11.4, 12.7, 14.0, 16.0)
    for k, (y0, y1) in enumerate(zip(rows, rows[1:])):
        n = 9
        for i in range(n):
            a0, a1 = -78 + 156 * i / n, -78 + 156 * (i + 1) / n
            round_plate(c, y0, y1, a0, a1, ('gun', 'plate', 'iron2')[(i * 2 + k) % 3], .0, 3 if not c.lod else 1)
            if c.lod: continue
            # A strap over each joint, with rivets on both sides of it.
            a = math.radians(a0); r0, r1 = radius(y0), radius(y1)
            for s in (-1, 1):
                for j in range(3 if y1 - y0 > 1 else 2):
                    t = (j + .5) / (3 if y1 - y0 > 1 else 2); r, y = r0 + (r1 - r0) * t, y0 + (y1 - y0) * t
                    b = a + s * .13 / r
                    c.rivet(at(CX + r * math.sin(b), y, CZ + r * math.cos(b)) @ rot('Y', math.degrees(b)), 0, 0, 0, .055)
            c.bar([(CX + (r0 + .02) * math.sin(a), y0, CZ + (r0 + .02) * math.cos(a)), (CX + (r1 + .02) * math.sin(a), y1, CZ + (r1 + .02) * math.cos(a))], .12, .06, 'iron', (math.cos(a), 0, -math.sin(a)), 0)
    for y, h, o, col in ((9.55, .42, .13, 'iron'), (9.62, .28, .2, 'brass'), (11.35, .3, .12, 'iron'), (12.6, .34, .16, 'brass'), (13.9, .3, .12, 'iron')): hoop(c, y, h, o, col)
    # Where it glows through: a row of peepholes with brass rims.
    for a in (-46, -23, 0, 23, 46):
        r = radius(10.75) + .01
        P = at(CX + r * math.sin(math.radians(a)), 10.85, CZ + r * math.cos(math.radians(a))) @ rot('Y', a)
        c.turned(P @ rot('X', 90), [(.3, -.1), (.3, .12), (.22, .14), (.2, .02), (0, .02)], 14, 'brass'); c.relief(P, disc(.2, 10), .05, 'hot', 0, .02)


def hearth(c):
    """The square front that people see: brick in an iron frame, around the mouth."""
    T = north(FRONT)
    w = 3.35
    top = 7.45
    # Brick, in fine courses, with the mouth left open.
    rows = 21 if not c.lod else 5
    y0, y1 = FLOOR, top
    arc = lambda y: HALF if y < CROWN else math.sqrt(max(0, HALF ** 2 - (y - CROWN) ** 2))
    c.sheet(T, [(-w + CX, y0), (CX - HALF, y0), (CX - HALF, y1), (-w + CX, y1)], -.02, 'mortar'); c.sheet(T, [(CX + HALF, y0), (w + CX, y0), (w + CX, y1), (CX + HALF, y1)], -.02, 'mortar'); c.sheet(T, [(CX - HALF, y0), (CX + HALF, y0), (CX + HALF, SILL), (CX - HALF, SILL)], -.02, 'mortar')
    c.sheet(T, [(CX - HALF, CROWN + HALF), (CX + HALF, CROWN + HALF), (CX + HALF, y1), (CX - HALF, y1)], -.02, 'mortar')
    n = 10
    head = [(CX + HALF * math.cos(math.pi * i / n), CROWN + HALF * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for p, q in zip(head, head[1:]): c.sheet(T, [q, p, (p[0], CROWN + HALF), (q[0], CROWN + HALF)], -.02, 'clay3')
    for k in range(rows):
        a, b = y0 + (y1 - y0) * k / rows, y0 + (y1 - y0) * (k + 1) / rows
        inside = arc((a + b) / 2) + .3 if a + .1 > SILL and a < CROWN + HALF + .2 else 0
        for u0, u1 in (((-w, -inside), (inside, w)) if inside else ((-w, w),)):
            m = max(1, round((u1 - u0) / .62))
            off = .5 if k % 2 else 0
            marks = sorted({u0, u1} | {u0 + (u1 - u0) * (i + off) / m for i in range(1, m)})
            for p, q in zip(marks, marks[1:]):
                if q - p > .1: c.slab(T, CX + p + .012, CX + q - .012, a + .012, b - .012, -.02, c.rnd.choice((.01, .02, .035)), c.rnd.choice(BRICKS), .012)
    c.arch(T, CX, SILL, CROWN, HALF, .5, .02, .52, 13, ('coping2', 'clay2'), 'coping')
    # The sill, and the frame: posts of plate, a beam over them, straps with bolts.
    c.slab(T, CX - 2.35, CX + 2.35, SILL - .3, SILL, -.3, .34, 'iron2', .04); c.slab(T, CX - 2.35, CX + 2.35, SILL - .07, SILL, .3, .39, 'brass', .015)
    for s in (-1, 1):
        a, b = sorted((CX + s * (w - .2), CX + s * (w + .55)))
        c.slab(T, a, b, FLOOR, top + .1, -1.6, .3, 'iron', .04); c.plate(T, a + .08, b - .08, FLOOR + .5, top, .3, .07, 'iron2', .5, .065, .12, .02, 'brass')
        c.slab(T, a - .08, b + .08, FLOOR, FLOOR + .5, -1.6, .46, 'coping2', .05)
        c.flat([(CX + s * (w + .55), y, z) for y, z in ((FLOOR, FRONT - 1.7), (top, FRONT - 1.7), (top, FRONT), (FLOOR, FRONT))], 'iron', (s, 0, 0))
        for y in (2.5, 6.55): c.slab(T, *sorted((CX + s * 2.3, CX + s * (w + .1))), y - .16, y + .16, 0, .14, 'iron2', .025); c.rivets(T, CX + s * 2.42, y, CX + s * (w - .3), y, .3, .14, .06, 'brass')
    c.slab(T, CX - w - .7, CX + w + .7, top - .15, top + .4, -1.8, .5, 'iron2', .05)
    for y in (top - .15, top + .32): c.slab(T, CX - w - .74, CX + w + .74, y, y + .08, .3, .56, 'brass', .015)
    c.rivets(T, CX - w - .5, top + .12, CX + w + .5, top + .12, .34, .5, .06, 'steel')
    # Inside: a throat of glowing brick that goes back to a white heat, and the bed of the fire.
    deep = 1.72
    ring = [(CX - HALF, SILL)] + head[::-1] + [(CX + HALF, SILL)]
    for (z0, z1, col0) in ((0, -.45, 'clay2'), (-.45, -1.05, 'embers'), (-1.05, -deep, 'deep')):
        for (a, u), (b, v) in zip(ring, ring[1:]): c.flat([T @ Vector(q) for q in ((a, u, z0), (b, v, z0), (b, v, z1), (a, u, z1))], col0, (CX - (a + b) / 2, CROWN - (u + v) / 2, 0))
    c.sheet(T, ring, -deep, 'deep')
    bed, rnd = [], random.Random(9)
    for j in range(5):
        z = FRONT - .24 - j * .35
        bed.append([((CX + HALF * u, SILL + .1 + .16 * j + .13 * math.sin(i * 2.1 + j), z), 3 + j * .5, HALF * u, .62 + .09 * j, .04) for i, u in enumerate((-1, -.6, -.2, .2, .6, 1))])
    c.molten(bed, (0, 1, 0))
    for k in range(17 if not c.lod else 0):  # lumps of coke at its edge
        x, r = CX + rnd.uniform(-HALF, HALF) * .94, rnd.uniform(.1, .2)
        c.turned(at(x, SILL + .04, FRONT - .2 - rnd.random() * .5) @ rot('Y', rnd.random() * 90) @ rot('X', rnd.random() * 40), [(0, -r * .7), (r, -r * .3), (r * .8, r * .5), (0, r * .8)], 6, c.rnd.choice(('coal', 'embers', 'coal')), False)
    for x, z, s in ((-.8, -.85, 1.6), (.1, -1.1, 2.0), (.9, -.8, 1.7)): c.flame(at(CX + x, SILL + .25, FRONT + z), s)
    # Drip bricks and a peel of iron: a gate of bars that is drawn up over the mouth by two chains.
    for s in (-1, 1): c.chain((CX + s * 1.1, 8.5, FRONT + .42), (CX + s * 1.1, 7.0, FRONT + .42), .26)
    for i in range(9): u = -1.32 + i * .33; c.slab(T, CX + u - .05, CX + u + .05, 6.05 + .0, 7.0, .34, .44, 'iron', .015)
    for y in (6.12, 6.9): c.slab(T, CX - 1.45, CX + 1.45, y - .07, y + .07, .4, .5, 'steel', .02)


def tap(c):
    """The hole at its foot, and the spout that the metal leaves by."""
    T = north(FRONT)
    P = T @ at(CX, TAP, 0)
    c.slab(P, -.62, .62, -.55, .42, 0, .14, 'iron2', .04)
    for x in (-.5, .5):
        for y in (-.43, .3): c.rivet(P, x, y, .14, .07, 'brass')
    c.turned(P @ rot('X', 90), [(.38, .1), (.38, .26), (.26, .3), (.2, .16), (0, .16)], 18, 'brass'); c.relief(P, disc(.2, 12), .2, 'hot', 0, .16)
    z, y = SPOUT
    # A trough on two legs, lined with sand.
    for s in (-1, 1): c.skin([[(CX + s * .24, 2.12 + .14, FRONT + .2), (CX + s * .36, 2.12 + .14, FRONT + .2), (CX + s * .36, 1.92, FRONT + .2), (CX + s * .24, 1.92, FRONT + .2)], [(CX + s * .2, y + .12, z), (CX + s * .32, y + .12, z), (CX + s * .32, y - .2, z), (CX + s * .2, y - .2, z)]], 'iron2', False)
    c.skin([[(CX - .3, 2.02, FRONT + .1), (CX + .3, 2.02, FRONT + .1), (CX + .3, 1.86, FRONT + .1), (CX - .3, 1.86, FRONT + .1)], [(CX - .28, y - .08, z), (CX + .28, y - .08, z), (CX + .28, y - .2, z), (CX - .28, y - .2, z)]], 'iron', False)
    row = lambda y, z, w, d, h=1, f=.5: [((CX + w * k, y, z), d, w * k, h * (.8 if k else 1), f) for k in (-1, 0, 1)]
    c.molten([row(TAP - .1, FRONT + .22, .13, 0), row(2.12, FRONT + .32, .2, .4), row(y + .02, z, .2, 1), row(y - .16, z + .12, .19, 1.3, 1, .9), row(FLOOR - .04, z + .17, .17, 1.8, 1, .9)], (0, .6, 1))


def bustle(c):
    """The ring that the hot wind comes around in, and the pipes that carry it down into the hearth."""
    y, r, t = RING
    n = 25 if not c.lod else 11
    line = [(CX + r * math.sin(a), y, CZ + r * math.cos(a)) for a in (math.radians(-66 + 132 * i / (n - 1)) for i in range(n))]
    rings = []
    m = 14 if not c.lod else 7
    for i, p in enumerate(line):
        a = math.radians(-66 + 132 * i / (n - 1)); out = Vector((math.sin(a), 0, math.cos(a)))
        rings.append([Vector(p) + out * t * math.cos(k * math.tau / m) + Vector((0, t * math.sin(k * math.tau / m), 0)) for k in range(m)])
    c.skin(rings, 'copper')
    for a in (-54, -36, -18, 0, 18, 36, 54):
        p = Vector((CX + r * math.sin(math.radians(a)), y, CZ + r * math.cos(math.radians(a))))
        c.flange(p, (math.cos(math.radians(a)), 0, -math.sin(math.radians(a))), t, 'brass')
        if a and not c.lod: c.bar([p + Vector((0, t, 0)), (CX + (r - .2) * math.sin(math.radians(a)), 10.6, CZ + (r - .2) * math.cos(math.radians(a)))], .08, .08, 'iron', (1, 0, 0), .2)
    for a, s in ((-45, -1), (-27, -1), (27, 1), (45, 1)):
        p = Vector((CX + r * math.sin(math.radians(a)), y - t * .8, CZ + r * math.cos(math.radians(a))))
        x = CX + s * (2.72 if abs(a) == 27 else 3.62)
        z = FRONT + .5
        c.pipe([p, (x, 7.2, max(p.z, z)), (x, 5.75, z + .12), (x, 5.0, FRONT - .1)], .2, 'verdi', 10, .4, 'brass', 9)
        c.hub(at(x, 5.02, FRONT + .12), .36, .2, 'brass')
        c.handwheel(at(x, 6.35, z + .28), .24, 'red', .12)


def flanks(c):
    """The stone on both sides of the hearth, set back from it."""
    from forge_walls import stones
    T = north(FURNACE[3] - 1.0)
    for a, b, s in ((FURNACE[0], CX - 3.9, -1), (CX + 3.9, FURNACE[1], 1)):
        stones(c, T, a, b, FLOOR + .6, 9.9); c.slab(T, a, b, FLOOR, FLOOR + .6, -.01, .16, 'coping2', .05); c.slab(T, a - .1, b + .1, 9.9, 10.3, -.3, .3, 'coping2', .05)
        x = a if s < 0 else b
        c.flat([(x, y, z) for y, z in ((FLOOR, Z0 - .1), (9.9, Z0 - .1), (9.9, FURNACE[3] - 1.0), (FLOOR, FURNACE[3] - 1.0))], 'basalt3', (s, 0, 0))
        m = (a + b) / 2
        for y, turn in ((4.6, 30), (3.7, -50)): c.gauge(T @ at(m - .1 * s, y, .06), .34 if y > 4 else .24, turn)
        c.pipe([(m + s * .42, FLOOR + .2, FURNACE[3] - .7), (m + s * .42, 6.4, FURNACE[3] - .7), (m + s * .42, 6.4, FURNACE[3] - 1.2)], .11, 'verdi', 8, every=1.8)
        c.pipe([(m - .1 * s, 5.0, FURNACE[3] - .86), (m - .1 * s, 6.9, FURNACE[3] - .86), (m + s * .8, 6.9, FURNACE[3] - .86)], .07, 'copper', 7, every=9)
        c.lamp(T @ at(m, 7.7, .35), .32)
        c.slab(T, m - .25, m + .25, 7.55, 7.7, 0, .6, 'iron2', .03)


def top(c):
    """The gallery that it is fed from, and the hood that takes its smoke."""
    x0, x1, z, y = FURNACE[0] - .1, FURNACE[1] + 2.0, -19.75, 10.95
    z1 = z - 1.15
    deck(c, x0, x1, z1, z, y); c.box(x0, x1, y - .1, y - .02, Z0, z1, 'iron2', 0)
    rail(c, (x0 + .05, z - .06), (x1 - .05, z - .06), y); rail(c, (x1 - .06, z - .1), (x1 - .06, Z0 + .3), y); rail(c, (x0 + .06, z - .1), (x0 + .06, Z0 + .3), y)
    for x in (x0 + .3, CX - 5.0, CX + 5.0, x1 - .3):
        c.bar([(x, y - .3, z - .15), (x, y - 2.5, Z0 + .8), (x, y - 2.9, Z0 + .05)], .16, .2, 'iron2', (1, 0, 0), .2)
    # The hood: a skirt with a brass hem, in ribs, that goes up through the roof.
    T = at(CX, 0, CZ + .2)
    n = 12
    low, high = 13.3, 16.2
    ring = lambda r, y, k: (r * math.sin(math.radians(-81 + 162 * k / n)), y, r * math.cos(math.radians(-81 + 162 * k / n)))
    for k in range(n):
        a = math.radians(-81 + 162 * (k + .5) / n)
        c.flat([T @ Vector(p) for p in (ring(5.6, low, k), ring(5.6, low, k + 1), ring(4.1, high, k + 1), ring(4.1, high, k))], ('gun', 'plate')[k % 2], (math.sin(a), .4, math.cos(a)))
        c.flat([T @ Vector(p) for p in (ring(5.55, low, k), ring(5.55, low, k + 1), ring(4.0, high, k + 1), ring(4.0, high, k))], 'soot', (-math.sin(a), -.4, -math.cos(a)))
        c.bar([T @ Vector(ring(5.62, low, k)), T @ Vector(ring(4.12, high, k))], .12, .1, 'iron', (math.cos(a), 0, -math.sin(a)), 0)
        c.bar([T @ Vector(ring(5.64, low + .02, k)), T @ Vector(ring(5.64, low + .02, k + 1))], .26, .12, 'brass', (0, 1, 0), .2)
        if not c.lod:
            for t in (.2, .45, .7): p = Vector(ring(5.6, low, k + .15)).lerp(Vector(ring(4.1, high, k + .15)), t); c.rivet(T @ at(*p) @ rot('Y', math.degrees(a)) @ rot('X', -25), 0, 0, 0, .055)
    # Skips of ore and coke waiting to be tipped.
    for x, col in ((CX - 6.0, 'ore'), (CX + 5.7, 'coal'), (CX + 6.9, 'ore')): skip(c, x, y, z - .6, col)
    ladder(c, x1 - 1.0, Z0 + .28, FLOOR, y + 1.1)


def skip(c, x, y, z, load, s=1.0):
    """An iron tub on four wheels, heaped up."""
    T = at(x, y, z) @ Matrix.Scale(s, 4)
    c.skin([[(-.42, .22, -.3), (.42, .22, -.3), (.42, .22, .3), (-.42, .22, .3)], [(-.62, .85, -.44), (.62, .85, -.44), (.62, .85, .44), (-.62, .85, .44)]], 'iron2', False, T)
    for a, b in (((-.64, .85, -.46), (.64, .85, -.46)), ((.64, .85, -.46), (.64, .85, .46)), ((.64, .85, .46), (-.64, .85, .46)), ((-.64, .85, .46), (-.64, .85, -.46))): c.bar([a, b], .1, .1, 'steel', (0, 1, 0), .3, T)
    for u in (-.36, .36):
        for v in (-.34, .34): c.turned(T @ at(u, .17, v) @ rot('X', 90), [(0, -.045), (.17, -.045), (.17, .045), (0, .045)], 12, 'gun')
    for u in (-.3, .3): c.bar([(u * 1.1, .24, .36), (u * 1.45, .85, .47)], .09, .04, 'brass', (1, 0, 0), 0, T)
    rnd = random.Random(int(x * 7) + 3)
    for k in range(13 if not c.lod else 3):
        r = rnd.uniform(.13, .22); u, v = rnd.uniform(-.42, .42), rnd.uniform(-.26, .26)
        c.turned(T @ at(u, .86 + .16 * (1 - abs(u) * 1.6), v) @ rot('Y', rnd.random() * 90) @ rot('Z', rnd.random() * 50), [(0, -r * .7), (r, -r * .3), (r * .8, r * .5), (0, r * .8)], 6, load, False)


def ladder(c, x, z, y0, y1, turn=0):
    """Rungs between two rails, in a cage of hoops from over a head's height on."""
    T = at(x, 0, z) @ rot('Y', turn)
    for s in (-1, 1): c.bar([(s * .27, y0, 0), (s * .27, y1, 0)], .07, .07, 'gun', (1, 0, 0), .2, T)
    if c.lod: return
    for k in range(int((y1 - y0) / .34)): c.bar([(-.27, y0 + .3 + k * .34, 0), (.27, y0 + .3 + k * .34, 0)], .045, .045, 'steel', (0, 1, 0), .2, T)
    k = y0 + 3.05
    while k < y1:
        c.bar([(.3 * math.cos(t) * 1.25, k, .62 * math.sin(t)) for t in (j / 6 * math.pi for j in range(7))], .07, .025, 'gun', (0, 1, 0), 0, T); k += .95
    for t in (.9, 1.57, 2.24): c.bar([(.375 * math.cos(t), y0 + 3.05, .62 * math.sin(t)), (.375 * math.cos(t), k - .95, .62 * math.sin(t))], .05, .025, 'gun', (1, 0, 0), 0, T)


def engine(c):
    """It blows the furnace: two cylinders, a beam that rocks over them, and a flywheel as tall as two people."""
    x0, x1, z = 4.0, 6.75, Z0
    c.box(x0 - .1, x1 + .1, FLOOR, FLOOR + .42, z + .05, z + 2.55, 'coping2', .05); c.box(x0, x1, FLOOR + .42, FLOOR + .62, z + .15, z + 2.45, 'iron2', .03); c.box(x0 - .02, x1 + .02, FLOOR + .54, FLOOR + .58, z + 2.4, z + 2.48, 'brass', .01)
    for x in (4.6, 6.15):
        P = at(x, FLOOR + .62, z + .95)
        c.turned(P, [(.62, 0), (.62, .14), (.52, .18), (.52, 2.0), (.62, 2.04), (.62, 2.18), (.3, 2.3), (.16, 2.34), (.16, 2.55), (0, 2.55)], 20, 'verdi')
        for y in (.24, 1.02, 1.8): c.turned(P, [(.53, y), (.57, y + .02), (.57, y + .12), (.53, y + .14)], 20, 'brass', False)
        if not c.lod:
            for k in range(8): c.turned(P @ rot('Y', k * 45) @ at(.56, 2.18, 0), [(.04, 0), (.04, .06), (0, .07)], 6, 'steel', False)
        c.rod((x, FLOOR + 3.1, z + .95), (x, 6.3, z + .95), .06, 'steel')
    # The beam on its trestle.
    y, m = 6.45, (4.6 + 6.15) / 2
    c.relief(at(0, y, z + 1.08), [(4.35, -.12), (m, -.32), (6.4, -.12), (6.4, .12), (m, .32), (4.35, .12)], .0, 'iron2', .03, -.26); c.relief(at(0, y, z + .82) @ rot('Y', 180), [(-6.4, -.12), (-m, -.32), (-4.35, -.12), (-4.35, .12), (-m, .32), (-6.4, .12)], 0, 'iron2', .03, -.26)
    c.hub(at(m, y, z + .95), .26, .5, 'brass')
    for s in (-1, 1): c.bar([(m + s * .75, FLOOR + .6, z + .5), (m, y - .1, z + .7)], .16, .16, 'iron', (0, 0, 1), .2); c.bar([(m + s * .75, FLOOR + .6, z + 1.4), (m, y - .1, z + 1.2)], .16, .16, 'iron', (0, 0, 1), .2)
    # The wheel in front, its axle in two bearings, and the rod that turns it.
    W = at(m, 3.75, z + 2.05)
    c.ring(W, 1.78, .3, .26, 'red', 40); c.ring(W, 1.82, .1, .3, 'steel', 40)
    for k in range(6):
        a = k * math.pi / 3 + .3; c.bar([(.2 * math.cos(a), .2 * math.sin(a), 0), (1.5 * math.cos(a), 1.5 * math.sin(a), 0)], .1, [.24, .14], 'red2', (0, 0, 1), .3, W)
    c.hub(W, .36, .44, 'brass'); c.rod((m, 3.75, z + 1.3), (m, 3.75, z + 2.5), .1, 'steel')
    c.bar([(m - .55, 4.1, z + 2.3), (4.6, 6.4, z + 1.35)], .1, .13, 'steel', (0, 0, 1), .3); c.hub(at(m - .55, 4.1, z + 2.3), .14, .16, 'brass'); c.bar([(m, 3.75, z + 2.3), (m - .55, 4.1, z + 2.3)], .1, .2, 'iron2', (0, 0, 1), .3)
    # Its breath, on the way to the ring.
    c.pipe([(4.6, FLOOR + 1.0, z + .4), (3.85, FLOOR + 1.0, z + .4), (3.85, 7.0, z + .4), (6.9, 7.0, z + .4), (7.7, 8.4, z + 1.0), (8.3, 8.7, -21.9)], .24, 'gun', 12, .6)
    c.gauge(at(4.3, FLOOR + 1.3, z + 2.46), .17, 70); c.handwheel(at(6.3, FLOOR + 1.25, z + 2.35), .26, 'red', .16)


def furnace(c):
    for make in (hearth, tap, shell, bustle, flanks, top, engine): make(c)
