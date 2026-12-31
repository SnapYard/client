"""The mountain's own fire: a breach in the south wall framed in ironwork, the lava that comes in through it, the basin it falls
into, and the trough over people's heads that takes a part of it across the hall to the furnace."""
from forge_kit import *
from forge_plan import *
from forge_walls import Z1

MID, TOP = FALL
A, B, HIGH, BACK = NICHE[0], NICHE[1], NICHE[2], NICHE[3] - .12
TROUGH = ((8.35, 13.05, 7.0), (6.3, 12.95, 5.2), (6.3, 12.3, -19.6), (8.6, 12.05, -20.9))  # the way it takes, falling all along


def breach(c):
    """Raw rock behind, black iron before it: columns of basalt that the lava has broken its way through, red where it runs."""
    c.flat([(A, .2, BACK - .02), (B, .2, BACK - .02), (B, HIGH, BACK - .02), (A, HIGH, BACK - .02)], 'soot', (0, 0, -1))
    for x, s in ((A + .05, 1), (B - .05, -1)): c.flat([(x, .2, Z1), (x, .2, BACK), (x, HIGH, BACK), (x, HIGH, Z1)], 'soot', (s, 0, 0))
    r = .27 if not c.lod else .6
    step, spots = r * 1.74, []
    for row in range(3):
        n = round((B - A) / step)
        for i in range(n + 1):
            x = A + .1 + (B - A - .2) * (i + .5 * (row % 2)) / n
            far = abs(x - MID) / ((B - A) / 2)
            if x < B: spots.append((x, BACK - .1 - row * r * 1.5, HIGH if row == 0 else .6 + (HIGH - 2) * max(0, far - (.36 if row == 1 else .62)) * (1.5 if row == 1 else 1.7) * (.55 + .75 * hash2(i, row, 51))))
    for i in range(round((BACK - Z1) / step)): spots += [(x, Z1 + .3 + i * step, 3 + (HIGH - 3) * hash2(i, k, 52)) for k, x in enumerate((A + .16, B - .16))]
    for n, (x, z, h) in enumerate(spots):
        if h < 1: continue
        near, y, T = abs(x - MID) < 1.5, .1, at(x, 0, z) @ rot('Y', 8 * hash2(n, 3))
        while y < h - .05:  # drum on drum, each with its edges worn
            t = min(h, y + .8 + 1.1 * hash2(n, int(y * 5), 53)); t = h if h - t < .4 else t
            col = ('scorch', 'red2', 'cinder', 'scorch')[int(4 * hash2(n, int(y * 9), 54))] if near else ('basalt3', 'cinder', 'cinder2', 'soot', 'scorch')[int(5 * hash2(n, int(y * 9), 54))]
            c.turned(T, [(r * .9, y), (r, y + .04), (r, t - .04), (r * .9, t), (0, t)][:4 if t < h else 5] if not c.lod else [(r, y), (r, t), (0, t)], 6, col, False); y = t
    c.flat([(A, HIGH, Z1), (B, HIGH, Z1), (B, HIGH, BACK), (A, HIGH, BACK)], 'iron', (0, -1, 0))
    # The frame: two posts of plate, a lintel with teeth, and struts across the corners.
    T = at(0, 0, Z1) @ rot('Y', 180)
    for x, s in ((-A, 1), (-B, -1)):
        a, b = sorted((x - s * .12, x + s * .62))
        c.slab(T, a, b, .3, HIGH + .1, -.3, .5, 'iron', .04)
        for k in range(6): c.plate(T, a + .08, b - .08, 1.0 + k * 2.18, 3.18 + k * 2.18, .5, .08, 'iron2', .45, .06, .12)
        c.slab(T, *sorted((x - s * .12, x - s * .02)), .3, HIGH, -.3, .62, 'brass', .02)
        c.slab(T, a - .1, b + .1, .3, 1.0, -.2, .74, 'coping2', .06)
        c.bar([T @ Vector((x - s * .1, HIGH - 2.0, .3)), T @ Vector((x - s * 1.7, HIGH, .3))], .26, .3, 'iron2', (0, 0, 1), .3)
        for y in (4.2, 8.0, 11.6): c.slab(T, a - .06, b + .06, y - .2, y + .2, .5, .76, 'gun', .04); c.rivets(T, a + .1, y, b - .1, y, .27, .76, .07, 'brass')
    c.slab(T, -B - .75, -A + .75, HIGH, HIGH + 1.0, -.2, .66, 'iron2', .05)
    for y in (HIGH, HIGH + .88): c.slab(T, -B - .8, -A + .8, y, y + .12, .5, .76, 'brass', .02)
    c.rivets(T, -B - .5, HIGH + .5, -A + .5, HIGH + .5, .42, .66, .075, 'steel')
    # The lip: a spout of cast iron, propped, with a brass edge.
    for s in (-1, 1):
        c.skin([[(MID + s * a, y, z) for a, y in ((1.12, TOP - .5), (1.12, TOP + .42), (1.36, TOP + .42), (1.36, TOP - .5))] for z in (BACK, Z1 + .15)], 'iron2', False)
        c.bar([(MID + s * 1.24, TOP + .45, BACK), (MID + s * 1.24, TOP + .45, Z1 + .1)], .32, .08, 'brass', (1, 0, 0), .2)
        c.bar([(MID + s * 1.24, TOP - .45, Z1 + .3), (MID + s * 1.24, TOP - 2.0, BACK - .5)], .2, .24, 'iron', (1, 0, 0), .2)
    c.box(MID - 1.36, MID + 1.36, TOP - .62, TOP - .3, Z1 + .15, BACK, 'iron', .03)


def fall(c):
    """The sheet: slow and thick at the lip, then fast, torn at its edges, with strands that run apart from it."""
    n, rows = (12, 26) if not c.lod else (4, 7)
    foot, lip = .42, Z1 + .2
    def row(k):
        t = k / rows
        fallen = t ** 1.15 * (TOP - foot)
        y = TOP + .06 - fallen
        reach = .75 * min(1, math.sqrt(fallen / 3.2))
        wide = 1.0 + .85 * t ** .9 + .5 * max(0, t - .86) * 5 * .3
        out = []
        for i in range(n + 1):
            u = 2 * i / n - 1
            rag = (.16 * noise(k * .55, 3 * math.copysign(1, u), 71) + .1 * noise(k * 1.3, u * 4, 73)) * min(1, t * 5) * abs(u) ** 3
            x = MID + (wide + rag) * u
            z = lip - reach - .34 * (1 - u * u) * min(1, t * 6) + .1 * noise(i * 1.1, k * .5, 75)
            out.append(((x, y, z), 2.2 + fallen, wide * u, max(.3, .74 + .13 * noise(u * 2.6 + 4, k * .28, 57) - .34 * abs(u) ** 2.4 - .06 * t), .95))
        return out
    lead = [[((MID + 1.1 * u, TOP + .06 + .05 * (1 - u * u), z), 2.2 - (z - lip), 1.1 * u, .78 - .2 * u * u, .5) for u in (2 * i / n - 1 for i in range(n + 1))] for z in (BACK - .1, BACK - .9, lip + .5)]
    c.molten(lead + [row(0)], (0, 1, 0)); c.molten([row(k) for k in range(rows + 1)], (0, 0, -1))
    for x, y0, w, z in ((MID - 2.05, 11.2, .16, 7.9), (MID + 2.0, 9.3, .22, 8.0), (MID + 1.75, 12.0, .1, 7.8), (MID - 1.75, 7.4, .12, 7.8)):  # what finds its own way down the rock
        line = [((x + .12 * noise(k * .8, x, 77)), y0 + (foot - y0) * k / 9, z - .28 - .05 * k / 9) for k in range(10)]
        c.molten([[((px + w * u * (.6 + .5 * k / 9), py, pz), y0 - py, w * u, .85 - .25 * abs(u), .55) for u in (-1, 0, 1)] for k, (px, py, pz) in enumerate(line)], (0, 0, -1))
    # The basin. It is hottest where the fall goes in, and black at its edges.
    pool = []
    for j in range(8):
        z = POOL + .35 + (BACK - .3 - POOL - .35) * j / 7
        pool.append([((x, foot + .05 * noise(x * 2, z * 2, 79), z), math.hypot(x - MID, z - 6.7) + .4, x - MID, max(.3, 1.0 - .24 * max(0, math.hypot((x - MID) * .8, z - 6.6) - .9)), .1) for x in (A + .1 + (B - A - .2) * i / 9 for i in range(10))])
    c.molten(pool, (0, 1, 0))
    # Where it lands: it is thrown up in a crown, and what has been thrown burns.
    z = 6.55
    crown = [[((MID + (1.35 * r + .1 * math.sin(5 * a)) * math.cos(a) * 1.25, foot + h * (.72 + .28 * math.sin(4 * a + r) + .3 * hash2(i % n, 7, 58)), z + (.62 * r + .06 * math.sin(4 * a)) * math.sin(a)), r * 1.6, 2 * math.sin(a), heat, .5) for i, a in enumerate(k / n * math.tau for k in range(n + 1))] for r, h, heat in ((.75, .1, 1.0), (.95, .62, .98), (1.12, .74, .9), (1.24, .36, .82), (1.5, .03, .72))]
    c.molten(crown, (0, 1, -.6))
    for x, dz, s in ((-1.3, -.25, 1.0), (-.55, -.65, 1.25), (.35, -.72, 1.15), (1.2, -.35, 1.05), (0, -.35, 1.5)): c.flame(at(MID + x, foot + .1, z + dz), s)
    if not c.lod:
        for i in range(16):  # drops, and the glowing crumbs that lie where they fell
            a, q = hash2(i, 1, 59) * math.pi, 1.5 + 1.0 * hash2(i, 2, 59); c.ball(at(MID + q * math.cos(a) * 1.05, foot + .42 * (1 - (q - 1.5)) * hash2(i, 3, 59) + .05, z - .95 * q * .45 * math.sin(a)), .035 + .05 * hash2(i, 4, 59), ('hot', 'ember')[i % 2], 6)


def basin(c):
    rnd = random.Random(4)
    # Its rim in the water: a curb of iron staves with a brass band, and rock heaped against it.
    z = POOL
    k = 9
    for i in range(k):
        x0, x1 = A - .1 + (B - A + .2) * i / k, A - .1 + (B - A + .2) * (i + 1) / k
        c.box(x0 + .02, x1 - .02, BED, .78, z, z + .36, ('iron', 'iron2', 'gun')[i % 3], .03)
    c.box(A - .16, B + .16, .5, .64, z - .06, z + .42, 'brass', .02); c.box(A - .14, B + .14, .1, .24, z - .05, z + .1, 'gun', .02)
    c.box(A - .1, A + .3, BED, .8, z + .36, Z1, 'iron2', .03); c.box(B - .3, B + .1, BED, .8, z + .36, Z1, 'iron2', .03)
    for i in range(16 if not c.lod else 5):  # crust that swims in it, and lumps on the rim
        x, zz, r = rnd.uniform(A + .4, B - .4), rnd.uniform(z + .6, BACK - .6), rnd.uniform(.14, .42)
        if math.hypot(x - MID, zz - 6.3) < 1.5: continue
        m = 6; c.turned(at(x, .4, zz) @ rot('Y', rnd.random() * 60), [(r, -.05), (r * .85, .1 + r * .2), (r * .3, .16 + r * .35), (0, .17 + r * .35)], m, ('coal', 'soot', 'clay3')[i % 3], False)
    for x, zz, r in ((A + .2, 7.4, .8), (B - .3, 7.2, .85), (A + .5, 8.3, 1.2), (B - .5, 8.3, 1.15), (A + .15, 6.6, .5), (B - .15, 6.55, .52)):
        c.turned(at(x, .2, zz) @ rot('Y', rnd.random() * 60), [(r * 1.1, 0), (r * .95, r * .6), (r * .5, r * 1.1), (0, r * 1.2)], 7, ('soot', 'basalt3', 'clay3')[int(r * 10) % 3], False)


def trough(c):
    """Cast iron, hung from the trusses. Through slots in its sides one sees what runs in it."""
    pts = [Vector(p) for p in TROUGH]
    line = path(pts, 1.2, 1 if c.lod else 3)
    fine = [line[0]]
    for a, b in zip(line, line[1:]):
        n = max(1, round((b - a).length / 1.6)) if not c.lod else 1
        fine += [a.lerp(b, i / n) for i in range(1, n + 1)]
    sides = [], []
    for i, p in enumerate(fine):
        d = fine[min(len(fine) - 1, i + 1)] - fine[max(0, i - 1)]; side = Vector((-d.z, 0, d.x)).normalized()
        for s, rows in zip((-1, 1), sides): rows.append([p + side * s * a + Vector((0, y, 0)) for a, y in ((.34, -.3), (.5, .3), (.6, .3), (.44, -.38))])
    for rows in sides: c.skin(rows, 'iron2', False)
    c.skin([[r[0] + Vector((0, .02, 0)), l[0] + Vector((0, .02, 0)), l[3] + Vector((0, -.04, 0)), r[3] + Vector((0, -.04, 0))] for r, l in zip(*sides)], 'iron', False)
    for rows, s in zip(sides, (-1, 1)):
        for a, b in zip(rows, rows[1:]): c.bar([(a[1] + a[2]) / 2, (b[1] + b[2]) / 2], .16, .09, 'brass', (b[1] - a[1]).cross(Vector((0, 1, 0))), .2)
        for a, b in zip(rows, rows[1:]) if not c.lod else ():  # the slots
            if (b[2] - a[2]).length < 1.1: continue
            p = lambda t, k: a[3].lerp(b[3], t).lerp(a[2].lerp(b[2], t), k)
            out = (a[2] - a[1]).normalized() * .012
            c.flat([p(.2, .38) + out, p(.8, .38) + out, p(.8, .6) + out, p(.2, .6) + out], 'ember', out)
            c.bar([p(.0, 0) + out * 2, p(.0, 1) + out * 2], .12, .08, 'gun', (b[2] - a[2]).normalized(), .2)
    down, rows = 0, []
    for i, p in enumerate(fine):
        if i: down += (p - fine[i - 1]).length
        d = fine[min(len(fine) - 1, i + 1)] - fine[max(0, i - 1)]; side = Vector((-d.z, 0, d.x)).normalized()
        rows.append([(p + side * .42 * k + Vector((0, .1, 0)), down, .42 * k, .95 - .2 * abs(k), .3) for k in (-1, 0, 1)])
    c.molten(rows, (0, 1, 0))
    e, d = fine[-1], (fine[-1] - fine[-2]).normalized()
    # Its end over the gallery: it pours into the side of the furnace.
    side = Vector((-d.z, 0, d.x)).normalized()
    c.molten([[(e + d * f + side * .3 * k + Vector((0, .1 - g, 0)), down + g * 2, .3 * k, .95, .8) for k in (-1, 0, 1)] for f, g in ((0, 0), (.3, .12), (.5, .6), (.6, 1.3))], (0, .3, 1))
    for z in (4.0, .2, -3.8, -7.8, -11.8, -15.8, -19.0):  # hangers up to the truss over it
        t = (z - TROUGH[1][2]) / (TROUGH[2][2] - TROUGH[1][2]); y = TROUGH[1][1] + (TROUGH[2][1] - TROUGH[1][1]) * t
        for s in (-1, 1): c.bar([(6.3 + s * .62, y - .5, z), (6.3 + s * .62, CHORD - .1, z)], .08, .08, 'gun', (0, 0, 1), .2)
        c.box(5.6, 7.0, y - .56, y - .42, z - .1, z + .1, 'iron2', .03)


def lava_fall(c):
    for make in (breach, fall, basin, trough): make(c)
