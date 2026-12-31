"""What is over one's head in the hall: the vault of honey-colored boards, its ribs of open ironwork, the slots, the crane, the lamps."""
from skyworks_kit import *
from skyworks_shell import in_slot, lengths, span, strips


def vault(c):
    """Boards along the hall between the ribs, with a joint here and there."""
    n = 0
    for u0, u1 in strips():
        slotted = in_slot(u0, u1)
        T, h, s = span(u0, u1, 0, True)
        for k in range(BAYS):
            a, b = -BAY * (k + 1), -BAY * k
            for lo, hi in lengths(a, b, slotted):
                if c.lod: c.sheet(T, [(p, q) for p, q in ((min(s * lo, s * hi), -h), (max(s * lo, s * hi), -h), (max(s * lo, s * hi), h), (min(s * lo, s * hi), h))], 0, 'oak'); continue
                p, q = sorted((s * lo, s * hi))
                m = 3
                for j in range(m):
                    y0, y1 = -h + 2 * h * j / m, -h + 2 * h * (j + 1) / m
                    cut = p + (q - p) * c.rnd.uniform(.3, .7)
                    for e, f in ((p, cut), (cut, q)): n += 1; c.board(T, e, f, y0, y1, 0, OAK[(n * 7 + j) % 6], 'beam2', .022)
    # Purlins of dark timber from rib to rib, and the great beam under the crown.
    for u in (.16, .36, .62, .82):
        for s in (-1, 1):
            u_ = u if s < 0 or not .3 < u < .65 else {.36: .315, .62: .61}[u]
            x, y = arc(s * u_, -.16)
            P, *_ = span(s * (u_ - .01), s * (u_ + .01), 0, True)
            across = P.to_3x3() @ Vector((0, 1, 0))
            c.bar([(x, y, SHUT), (x, y, 0)], .26, .34, 'beam', across)
    x, y = arc(0, -.35); c.bar([(0, y - .1, SHUT), (0, y - .1, 0)], .5, .55, 'beam', (1, 0, 0))
    if not c.lod: c.bar([(0, y - .4, SHUT), (0, y - .4, 0)], .3, .05, 'brass', (1, 0, 0), 0)


def rib(c, z):
    """An open arch of iron: two hoops with crossing bars between, plates of brass where they meet."""
    n = 16 if not c.lod else 7
    marks = [-1 + i / n for i in range(2 * n + 1)]
    outer, inner = [Vector((*arc(u, -.12), z)) for u in marks], [Vector((*arc(u, -RIB), z)) for u in marks]
    # The hoops under the crown meet in a point, so the middle is taken a little lower.
    inner[n] = Vector((0, (inner[n - 1].y + inner[n].y) / 2 + .12, z))
    for line, wide, high, col in ((outer, .6, .2, 'blue2'), (inner, .56, .16, 'blue')): c.bar(line, wide, high, col, (0, 0, 1), .2)
    if c.lod: return
    low = [p + (q - p).normalized() * -.1 for p, q in zip(inner, outer)]
    for s in (-1, 1): c.bar([p + Vector((0, 0, s * .23)) for p in low], .05, .05, 'brass', (0, 0, 1), 0)
    for i in range(2 * n):
        for s in (-.17, .17):
            o = Vector((0, 0, s))
            c.bar([outer[i] + o, inner[i + 1] + o] if i % 2 else [inner[i] + o, outer[i + 1] + o], .05, .1, 'blue3', (0, 0, 1), 0)
        c.bar([outer[i], inner[i]], .42, .09, 'blue', (0, 0, 1), 0)
    for i in range(1, 2 * n, 2):
        way = (outer[i + 1] - outer[i - 1]).normalized()
        for s in (-1, 1):
            F = Matrix((way * s, Vector((0, 0, s)).cross(way * s), Vector((0, 0, s)))).transposed().to_4x4()
            for p in (inner[i], ): F.translation = p + (outer[i] - p) * .16 + Vector((0, 0, s * .2)); c.relief(F, disc(.24, 8), .07, 'blue2', .015); [c.rivet(F, .15 * math.cos(a), .15 * math.sin(a), .07, .035, 'brass') for a in (0, 1.57, 3.14, 4.71)]
    # A boss of brass at the crown.
    for s in (-1, 1): T = at(0, inner[n].y + .45, z + s * .28) @ rot('Y', 0 if s > 0 else 180); c.relief(T, disc(.62, 20), .1, 'brass', .03, -.02); c.relief(T, disc(.5, 20), .14, 'night', 0, .05); c.kestrel(T @ at(0, -.04, 0), .4, .15, thick=.6)


def slot_rims(c):
    for k in SLOTS:
        m = MIDDLE(k)
        T, h, s = span(1 - SLOT[2], 1 - SLOT[1], 0, True)
        a, b = sorted((s * (m - SLOT[0]), s * (m + SLOT[0])))
        for p, q, r, t in ((a - .3, a, -h - .3, h + .3), (b, b + .3, -h - .3, h + .3), (a, b, -h - .3, -h), (a, b, h, h + .3)):
            c.slab(T, p, q, r, t, -.05, .16, 'blue', .02); 
            if not c.lod: c.slab(T, p + .1, q - .1, r + .1, t - .1, .1, .19, 'brass', .01)


def crane(c):
    """Rails on brackets along both sides, and the gantry with its crab, chain and hook."""
    y = RAIL_Y
    xr = 11.1
    for s in (-1, 1):
        c.ibeam((s * xr, y, SHUT + .1), (s * xr, y, -.3), .42, .56, 'blue', (1, 0, 0), .08, 'blue2')
        c.bar([(s * xr, y + .36, SHUT + .1), (s * xr, y + .36, -.3)], .14, .12, 'steel', (1, 0, 0), .2)
        for k in range(1, 8 if not c.lod else 1):
            z = -BAY * k + (.35 if k == 7 else 0); c.bar([(s * (HALF - RIB + .1), y - 1.5, z), (s * (xr + .1), y - .32, z)], .3, .16, 'blue3', (0, 0, 1)); c.bar([(s * (HALF - .3), y - .3, z), (s * (xr - .25), y - .3, z)], .4, .14, 'blue', (0, 0, 1))
    z = CRANE_Z
    for d in (-.9, .9): c.lattice((-xr, y + 1.05, z + d), (xr, y + 1.05, z + d), 1.0, .24, 'signal', (0, 1, 0), 1.3, .1, 'signal')
    for s in (-1, 1):
        c.box(s * xr - .32, s * xr + .32, y + .42, y + .82, z - 1.5, z + 1.5, 'signal2', .03)
        if not c.lod:
            for d in (-1.05, 1.05): c.turned(at(s * xr, y + .55, z + d) @ rot('Z', 90), [(0, -.12), (.26, -.12), (.26, .12), (0, .12)], 14, 'steel', False)
    if c.lod: return
    X = -4.6
    c.box(X - .75, X + .75, y + 1.62, y + 1.86, z - 1.15, z + 1.15, 'blue3', .03); c.box(X - .5, X + .5, y + 1.86, y + 2.5, z - .75, z + .2, 'blue', .05)
    c.turned(at(X, y + 2.15, z + .55) @ rot('Z', 90), [(0, -.55), (.36, -.55), (.36, -.48), (.27, -.45), (.27, .45), (.36, .48), (.36, .55), (0, .55)], 16, 'brass')
    c.gear(at(X + .64, y + 2.15, z + .55) @ rot('Y', 90), .46, 18, .1, 'steel', 'brass', 5)
    # Its hook is drawn up, out of the way of whatever goes by below.
    c.chain((X, y + 1.6, z), (X, y + 1.1, z), .3, 'steel')
    c.box(X - .22, X + .22, y + .55, y + 1.1, z - .16, z + .16, 'signal', .04); c.hook(at(X, y + .55, z), .75)


def pendants(c):
    """Great shades on long rods under the crown, and lamps on brackets at each rib."""
    top = arc(0, -.7)[1]
    for z in PENDANTS:
        for s in (-1, 1):
            x = s * 3.4
            c.rod((x, PENDANT_Y, z), (x, vault_over(x) - .1, z), .035, 'blue3', 6)
            c.bowl(at(x, PENDANT_Y, z), .78, 'blue')
    for z in BRACKETS:
        for s in (-1, 1):
            x = s * (HALF - RIB)
            y = BRACKET_Y
            if not c.lod: c.bar([(x, y - .35, z), (x - s * .5, y + .15, z), (x - s * .85, y + .05, z)], .07, .1, 'brass', (0, 0, 1)); c.lamp(at(x - s * .85, y + .06, z), .32, .02)


def roof(c):
    vault(c); slot_rims(c); crane(c); pendants(c)
    for k in range(8): rib(c, -BAY * k + (-.32 if k == 0 else .34 if k == 7 else 0))
