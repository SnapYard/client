"""The front of the Skyworks, toward the runway: two towers of pale stone and a great arch of riveted iron between them, under a gable
with the kestrel in it."""
from skyworks_kit import *

FACE = at(0, 0, FRONT)
H, FOOT, HIGH = MOUTH
RIM = 1.5  # how wide the iron arch is


def line(out=0, n=28):
    """The mouth's line, `out` meters outside it, from east to west."""
    return [((H + out) * math.cos(t), FOOT + (HIGH + out - FOOT) * math.sin(t) ** .92) for t in (math.pi * i / n for i in range(n + 1))]



def gable(c):
    n = 28 if not c.lod else 12
    outer = line(RIM * .8, n)
    # The wall over the arch, in columns that follow it, front and back.
    for (a, p), (b, q) in zip(outer, outer[1:]):
        if min(abs(a), abs(b)) > PIERS[0] + .2: continue
        top = GABLE - 3.6
        c.sheet(FACE, [(b, q), (a, p), (a, top), (b, top)], 0, 'ash')
        c.flat([(b, q, 0), (a, p, 0), (a, top, 0), (b, top, 0)], 'ash2', (0, 0, -1))
    y0 = HIGH + RIM + .1
    rows = [(PIERS[0], y0 + .1, GABLE - 3.6), (8.2, GABLE - 3.6, GABLE - 1.8), (5.4, GABLE - 1.8, GABLE), (2.6, GABLE, GABLE + 2.2)]
    for x, a, b in rows:
        if x < 9: c.sheet(FACE, [(-x, a), (x, a), (x, b), (-x, b)], 0, 'ash'); c.flat([(-x, a, 0), (x, a, 0), (x, b, 0), (-x, b, 0)], 'ash2', (0, 0, -1))
        for s in (-1, 1):
            if x < 9: c.flat([(s * x, a, 0), (s * x, a, FRONT), (s * x, b, FRONT), (s * x, b, 0)], 'ash2', (s, 0, 0))
            inner = {PIERS[0]: 8.2, 8.2: 5.4, 5.4: 2.6, 2.6: 0}[x]
            c.box(*sorted((s * (x + .25 if x < 9 else x), s * inner)), b, b + .4, -.25, FRONT + .35, 'step', .06)
            if inner and not c.lod: c.turned(at(s * (x - .3 if x < 9 else x - .6), b + .4, FRONT / 2 + .1), [(.42, 0), (.42, .2), (.2, .3), (.36, .62), (.3, .95), (0, 1.15)], 10, 'ash3')
    # Courses of stone where there is room between the arch and the gable's edge.
    if not c.lod:
        for y in [y0 + .1 + .62 * k for k in range(14)]:
            x = next((x for x, a, b in rows if a - .01 <= y + .3 < b), None)
            if x is None or y + .6 > GABLE + 2.2: continue
            m = max(3, round(2 * x / 1.5)); off = .5 * (round(y / .62) % 2)
            for i in range(m + 1):
                a, b = max(-x, -x + 2 * x * (i - off) / m), min(x, -x + 2 * x * (i + 1 - off) / m)
                if b - a > .15: c.slab(FACE, a + .014, b - .014, y + .014, y + .6, -.01, c.rnd.choice((.03, .05, .07)), c.rnd.choice(ASH), .02)
        # And in the corners beside the arch.
        for k in range(18):
            y = FOOT + .5 + k * .62
            if y + .62 > y0: break
            for s in (-1, 1):
                t = next((p for p in outer if p[1] >= y + .62 and p[0] > 0), None)
                if not t: continue
                x0 = t[0] + .3
                if PIERS[0] - x0 > .5: 
                    m = max(1, round((PIERS[0] - x0) / 1.4))
                    for i in range(m): a, b = sorted((s * (x0 + (PIERS[0] - x0) * i / m), s * (x0 + (PIERS[0] - x0) * (i + 1) / m))); c.slab(FACE, a + .014, b - .014, y + .014, y + .606, -.01, .05, c.rnd.choice(ASH), .02)
    # The kestrel on a disc of night blue, with a ring of brass and rays.
    E = FACE @ at(0, GABLE - 2.3, .1)
    c.relief(E, disc(2.55, 32), .22, 'brass', .05); c.relief(E, disc(2.3, 32), .26, 'night', 0, .1); c.relief(E, disc(2.05, 32), .28, 'blue', 0, .1)
    if not c.lod:
        for i in range(24): c.relief(E @ rot('Z', i * 15), [(-.05, 1.35), (.05, 1.35), (.12, 1.98), (-.12, 1.98)], .31, 'brass' if i % 2 else 'aqua', 0, .26)
        c.rivets(E, -.01, 2.42, .01, 2.42, 1, .22, .07)
        for i in range(24): a = i * math.tau / 24; c.rivet(E, 2.42 * math.cos(a), 2.42 * math.sin(a), .22, .07, 'steel')
    c.kestrel(E @ at(0, -.05, 0), 1.75, .32, thick=2.0, body='brass', wing='brass')
    c.rod((0, GABLE + 2.5, .8), (0, GABLE + 5.6, .8), .07, 'steel')
    if not c.lod:
        P = at(0, GABLE + 5.0, .8)
        for k, (l, col) in enumerate(((1.0, 'brass'), (1.0, 'brass'))): c.bar([(-l, 0, 0), (l, 0, 0)], .06, .06, col, (0, 1, 0), 0, P @ rot('Y', 90 * k))
        c.relief(P @ at(0, .45, 0) @ rot('Y', 25), [(-1.0, -.05), (.7, -.05), (.7, -.22), (1.1, 0), (.7, .22), (.7, .05), (-.7, .05), (-1.0, .3)], .03, 'brass', 0, -.03)


def arch(c):
    """The iron: three rings, one over another, riveted, with a brass line on each, and a keystone with a lamp."""
    n = 28 if not c.lod else 14
    for w0, w1, z0, z1, col in ((-.02, .55, -.6, .75, 'blue'), (.55, RIM, -.2, .55, 'blue2'), (RIM, RIM + .45, -.1, .8, 'step')):
        a, b = line(w0, n), line(w1, n)
        for i in range(n): c.relief(FACE, [a[i], b[i], b[i + 1], a[i + 1]], z1, col, 0, z0)
        for s in (-1, 1): c.slab(FACE, *sorted((s * (H + w0), s * (H + w1))), FLOOR - .1, FOOT, z0, z1, col, .02)
        # What shows from under the arch, right through the front.
        if w0 < 0:
            for (x, y), (u, v) in zip(a, a[1:]): c.flat([(x, y, -.05), (u, v, -.05), (u, v, FRONT - .55), (x, y, FRONT - .55)], 'blue3', (-(x + u), FOOT - 2 * y, 0) if y > FOOT + 1 else (-x, 0, 0))
            for s in (-1, 1): c.flat([(s * (H + w0), y, z) for y, z in ((FLOOR - .1, -.05), (FOOT, -.05), (FOOT, FRONT - .55), (FLOOR - .1, FRONT - .55))], 'blue3', (-s, 0, 0))
    for w, z in ((.02, .8), (.55, .8), (RIM - .06, .6)):
        a, b = line(w - .06, n), line(w + .06, n)
        for i in range(n): c.relief(FACE, [a[i], b[i], b[i + 1], a[i + 1]], z, 'brass', 0, z - .15)
        for s in (-1, 1): c.slab(FACE, *sorted((s * (H + w - .06), s * (H + w + .06))), FLOOR, FOOT, z - .15, z, 'brass', .01)
    if not c.lod:
        for w, r in ((.28, .085), (1.02, .11)):
            z = .75 if w < .5 else .55
            for x, y in line(w, 44): c.rivet(FACE, x, y, z, r, 'brass' if w > .5 else 'steel')
            for s in (-1, 1): c.rivets(FACE, s * (H + w), FLOOR + .5, s * (H + w), FOOT - .3, .62, z, r, 'brass' if w > .5 else 'steel')
        # Panels in the middle ring.
        for i, (x, y) in enumerate(line(1.02, 22)):
            if i % 2: c.relief(FACE @ at(x, y, 0), disc(.3, 10), .66, 'brass', .03, .5); c.relief(FACE @ at(x, y, 0), disc(.2, 10), .7, 'glow', 0, .6)
    c.relief(FACE, [(-.75, HIGH - .35), (.75, HIGH - .35), (1.15, HIGH + 2.2), (-1.15, HIGH + 2.2)], 1.15, 'blue', .05)
    c.relief(FACE, [(-.5, HIGH), (.5, HIGH), (.78, HIGH + 1.9), (-.78, HIGH + 1.9)], 1.25, 'brass', .04, 1.0)
    if not c.lod: c.lamp(at(0, HIGH - .3, FRONT + .75), .42, .55)


def tower(c, s):
    x0, x1 = PIERS
    m, w = s * (x0 + x1) / 2, (x1 - x0) / 2
    F = at(m, 0, FRONT + .6)
    d0, d1 = -2.4, FRONT + .6
    faces = [(F, w), (at(m + w, 0, (d0 + d1) / 2) @ rot('Y', 90), (d1 - d0) / 2), (at(m - w, 0, (d0 + d1) / 2) @ rot('Y', -90), (d1 - d0) / 2), (at(m, 0, d0) @ rot('Y', 180), w)]
    for k, (T, h) in enumerate(faces):
        low = GROUND - 1.2
        c.stones(T, -h, h, GROUND + 2.0, PIER_TOP - 4.6, (), 1.6, .82)
        c.slab(T, -h - .25, h + .25, low, GROUND + 1.7, -.2, .3, 'ash4', .06); c.slab(T, -h - .32, h + .32, GROUND + 1.7, GROUND + 2.0, -.2, .4, 'step', .05)
        for e in (-1, 1): c.slab(T, *sorted((e * h, e * (h - .8))), GROUND + 2.0, PIER_TOP - 4.6, 0, .22, 'ash3', .04)
        # Under the top: a belt of iron and brass, then louvers between posts.
        c.slab(T, -h - .1, h + .1, PIER_TOP - 4.6, PIER_TOP - 4.0, -.2, .35, 'blue', .03); c.slab(T, -h - .1, h + .1, PIER_TOP - 4.0, PIER_TOP - 3.9, -.2, .42, 'brass', .02)
        if not c.lod: c.rivets(T, -h + .2, PIER_TOP - 4.3, h - .2, PIER_TOP - 4.3, .5, .35, .07, 'brass')
        c.sheet(T, [(-h, PIER_TOP - 3.9), (h, PIER_TOP - 3.9), (h, PIER_TOP - .7), (-h, PIER_TOP - .7)], -.1, 'night')
        bays = 3 if h > 3 else 2
        for i in range(bays + 1): x = -h + 2 * h * i / bays; c.slab(T, max(-h, x - .32), min(h, x + .32), PIER_TOP - 3.9, PIER_TOP - .7, -.1, .22, 'ash3', .04)
        if not c.lod:
            for i in range(bays):
                a, b = -h + 2 * h * i / bays + .32, -h + 2 * h * (i + 1) / bays - .32
                for j in range(9): y = PIER_TOP - 3.8 + j * .35; c.flat([T @ Vector(q) for q in ((a, y, .12), (b, y, .12), (b, y + .28, -.06), (a, y + .28, -.06))], 'oak2', T.to_3x3() @ Vector((0, .5, 1)))
        for y0, y1, o, col in ((-.7, -.25, .3, 'ash2'), (-.25, .15, .75, 'step'), (.15, .4, .55, 'ash3')): c.slab(T, -h - o, h + o, PIER_TOP + y0, PIER_TOP + y1, -.5, o, col, .05)
        if not c.lod:
            for i in range(round(2 * h / .8)): x = -h + (i + .5) * 2 * h / round(2 * h / .8); c.slab(T, x - .16, x + .16, PIER_TOP - .68, PIER_TOP - .26, .2, .62, 'ash3', .03)
    # The roof of the tower: a steep pyramid of copper, bent out at the eaves, and a wind wheel over it.
    zc = (d0 + d1) / 2; hw, hd = w + .75, (d1 - d0) / 2 + .75
    ring = lambda k, y: [(m - hw * k, y, zc - hd * k), (m + hw * k, y, zc - hd * k), (m + hw * k, y, zc + hd * k), (m - hw * k, y, zc + hd * k)]
    c.skin([ring(1.0, PIER_TOP + .4), ring(.98, PIER_TOP + .6), ring(.68, PIER_TOP + 1.7), ring(.2, PIER_TOP + 5.4), ring(.12, PIER_TOP + 5.6)], 'verdi2', False)
    if not c.lod:
        for i in range(4):
            line_ = [Vector(ring(k, y + .05)[i]) for k, y in ((.98, PIER_TOP + .6), (.68, PIER_TOP + 1.7), (.2, PIER_TOP + 5.4))]
            c.bar(line_, .22, .16, 'copper', (1, 0, 0))
            for f in (.25, .5, .75):
                p = [Vector(ring(k, y + .03)[i]).lerp(Vector(ring(k, y + .03)[(i + 1) % 4]), f) for k, y in ((.98, PIER_TOP + .6), (.68, PIER_TOP + 1.7), (.2, PIER_TOP + 5.4))]
                c.bar(p, .1, .09, 'verdi3', (1, 0, 0) if i % 2 == 0 else (0, 0, 1), 0)
    c.turned(at(m, PIER_TOP + 5.5, zc), [(.75, 0), (.75, .3), (.4, .5), (.3, 1.6), (.45, 1.8), (.2, 2.1), (0, 2.2)], 12, 'brass')
    # What the wind turns over it: four cups on arms.
    if not c.lod:
        for k in range(4):
            a = k * math.pi / 2 + .5; u, v = math.cos(a), math.sin(a)
            c.bar([(m, PIER_TOP + 7.6, zc), (m + 1.5 * u, PIER_TOP + 7.6, zc + 1.5 * v)], .07, .07, 'steel', (0, 1, 0), 0)
            c.turned(at(m + 1.5 * u, PIER_TOP + 7.6, zc + 1.5 * v) @ rot('Y', -math.degrees(a)) @ rot('X', 90), [(.36, 0), (.3, .22), (0, .36), (0, .34), (.27, .2), (.33, 0)], 10, 'signal')
    # A tall window in its front, lit from within, over a panel of iron with the wind's rose.
    T = F
    y0, y1, hw = GROUND + 12.4, GROUND + 16.0, 1.15
    n = 10 if not c.lod else 5
    c.sheet(T, [(-hw, y0), (hw, y0)] + [(hw * math.cos(math.pi * i / n), y1 + hw * math.sin(math.pi * i / n)) for i in range(n + 1)], .08, 'lit')
    if not c.lod:
        c.arch(T, 0, y0, y1, hw, 0, .06, .42, 9, ('step', 'ash4'), 'step'); c.slab(T, -hw - .6, hw + .6, y0 - .35, y0, 0, .5, 'step', .05)
        for u in (-.38, .38): c.slab(T, u - .05, u + .05, y0, y1 + .95, .08, .2, 'blue', .01)
        for k in range(1, 6): c.slab(T, -hw, hw, y0 + k * .72 - .04, y0 + k * .72 + .04, .08, .18, 'blue', .01)
    R = T @ at(0, GROUND + 9.4, .06)
    c.relief(R, disc(1.75, 28), .16, 'step', .04)
    c.rose(R, 1.5, .16)
    # A banner under it, from a pole of brass.
    B = T @ at(0, GROUND + 7.1, .5)
    c.rod(B @ Vector((-1.75, 0, 0)), B @ Vector((1.75, 0, 0)), .07, 'brass')
    for e in (-1, 1): c.ball(B @ at(e * 1.8, 0, 0), .15, 'brass', 10); c.bar([B @ Vector((e * 1.5, 0, 0)), B @ Vector((e * 1.5, .1, -.5))], .09, .09, 'blue', (1, 0, 0), 0)
    def cloth(u, v): p = B @ Vector(((v - .5) * 2.9 * (1 if u < .8 else 1), -.06 - 4.3 * u - (.55 * (1 - abs(2 * v - 1)) * max(0, u - .8) * 5 if u > .8 else 0), .05 + .08 * math.sin(v * 9 + u * 3) * u)); return p
    c.cloth(cloth, 10, 8, 'sailred' if s < 0 else 'sailblue')
    if not c.lod:
        for v0, v1, col in ((.08, .13, 'sail'), (.87, .92, 'sail'), (.42, .58, 'sail')): c.cloth(cloth, 10, 2, col, .012, (.04, .82, v0, v1), .02)
    # Lamps on arms, low down on both sides of the mouth.
    for y in (GROUND + 4.6,):
        L = at(s * (H + RIM + .75), y, FRONT + .95)
        if not c.lod: c.bar([L @ Vector((0, .9, -.6)), L @ Vector((0, 1.25, 0)), L @ Vector((0, 1.0, .35))], .09, .12, 'blue', (1, 0, 0)); c.lamp(L @ at(0, 0, .35), .48)


def bowls(c):
    """A fire on each side of the way in, in a bowl of copper on a block of stone."""
    for x, z in BOWLS:
        T = at(x, GROUND, z)
        c.box(-.95, .95, -1, .4, -.95, .95, 'ash4', .06, T); c.box(-.75, .75, .4, 1.5, -.75, .75, 'ash', .05, T); c.box(-.88, .88, 1.5, 1.7, -.88, .88, 'step', .05, T)
        c.turned(T, [(.3, 1.7), (.25, 1.95), (.85, 2.35), (1.0, 2.62), (.9, 2.62), (.7, 2.4), (0, 2.35)], 16, 'copper'); c.turned(T, [(.98, 2.55), (1.07, 2.55), (1.07, 2.68), (.98, 2.68)], 16, 'brass', False)
        c.flame(T @ at(0, 2.42, 0), 1.25)


APRON = FRONT + .5  # as far as the tiles of the land go that have no studs


def apron(c):
    """What one walks on in the mouth: slabs of pale stone, a sill of brass, and the line that points the way out."""
    from skyworks_floor import level, taxi_line
    T, wide = flat_at(LAID), H + RIM + .3
    c.sheet(T, [(-wide, -APRON), (wide, -APRON), (wide, .06), (-wide, .06)], 0, 'step')
    c.flat([(-wide, FLOOR - .2, APRON), (wide, FLOOR - .2, APRON), (wide, LAID, APRON), (-wide, LAID, APRON)], 'step', (0, 0, 1))
    if c.lod: return
    n = 22
    for i in range(n):
        for k in range(2): a, b = -wide + 2 * wide * i / n, -wide + 2 * wide * (i + 1) / n; c.board(T, a, b, -APRON + k * APRON / 2, -APRON + (k + 1) * APRON / 2, 0, ('step', 'ash3', 'step', 'ash')[(i * 3 + k) % 4], 'ash4', .02)
    c.sheet(T, [(-H, -FRONT + .12), (H, -FRONT + .12), (H, -FRONT + .3), (-H, -FRONT + .3)], .004, 'brass'); taxi_line(c, T, -APRON, .06, .008)
    level(c, -.1, APRON + .1)


def front(c):
    gable(c); arch(c); tower(c, -1); tower(c, 1); bowls(c); apron(c)
