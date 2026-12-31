"""The temple from outside: two leaning gate towers with the sun coming up between them, the long walls, the roofs and the court."""
from temple_rooms import *

STONES = ('pale', 'stone', 'pale', 'pale', 'white')
BEHIND = .2  # how far the outside stays behind the walls of the rooms, which are another model


def lean(a, b, up):
    """A frame on a leaning wall: from `a` to `b` along its foot, both seen from outside with `a` on the left; `up` is where a's top is."""
    a, b, up = Vector(a), Vector(b), Vector(up)
    x = (b - a).normalized()
    v = up - a
    y = (v - x * v.dot(x)).normalized()
    z = x.cross(y)
    M = Matrix((x, y, z)).transposed().to_4x4(); M.translation = a
    return M


def leaning_face(c, a, b, ta, tb, rows, front=False):
    """Courses of stone on one side of a tower, and rolls of gold down its corners."""
    T = lean(a, b, ta)
    I = T.inverted()
    p, q, r, s = (I @ Vector(v) for v in (a, b, tb, ta))
    h = s.y
    left = lambda y: s.x * y / h
    right = lambda y: q.x + (r.x - q.x) * y / h
    n = rows if not c.lod else 1
    for i in range(n):
        y0, y1 = h * i / n, h * (i + 1) / n
        k = max(1, round((right(y0) - left(y0)) / 1.9)) if not c.lod else 1
        for j in range(k):
            f = lambda j_, y: left(y) + (right(y) - left(y)) * max(0, min(1, (j_ + (.25 if i % 2 else -.25) * (0 < j_ < k)) / k))
            c.relief(T, [(f(j, y0), y0), (f(j + 1, y0), y0), (f(j + 1, y1), y1), (f(j, y1), y1)], .05, c.rnd.choice(STONES) if not c.lod else 'stone', .014)
    return T, left, right, h


def pylon(c, s):
    (x0, x1, z0, z1), (u0, u1, w0, w1), top = PYLON
    mir = lambda x: s * x
    low = [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]
    high = [(u0, w1), (u1, w1), (u1, w0), (u0, w0)]
    if s < 0: low, high = ([(-x, z) for x, z in (p[1], p[0], p[3], p[2])] for p in (low, high))
    c.skin([[(x, y, z) for x, z in p] for p, y in ((low, 0), (high, top))], 'pale', False)
    for i in range(4):
        (ax, az), (bx, bz), (cx, cz), (dx, dz) = low[i], low[(i + 1) % 4], high[(i + 1) % 4], high[i]
        T, left, right, h = leaning_face(c, (ax, 0, az), (bx, 0, bz), (dx, top, dz), (cx, top, cz), 17)
        # A roll up each corner, and the foot.
        c.bar([T @ Vector((left(0), 0, .02)), T @ Vector((left(h), h, .02))], .34, .34, 'gold' if i in (0, 1) else 'pale', T.to_3x3() @ Vector((0, 0, 1)))
        c.slab(T, left(0) - .1, right(0) + .1, 0, .75, 0, .3, 'rock', .05); c.slab(T, left(1), right(1), .75, 1.0, 0, .22, 'pale', .03)
        c.band(T, left(1.3), right(1.3), 1.05, 1.6, .05, .6)
        c.frieze(T, left(h - 1.5) + .1, right(h - 1.5) - .1, h - 1.75, h - .55, .05, 'lapis'); 
        for y in (h - 1.85, h - .55): c.slab(T, left(y), right(y), y, y + .12, 0, .13, 'gold', .02)
        if i == 0: great_picture(c, T, (left(h / 2) + right(h / 2)) / 2, s)
        if i in (1, 3) and i == (1 if s > 0 else 3):  # the side that looks outward
            m = (left(h / 2) + right(h / 2)) / 2
            frame(c, T @ at(m - 1.35, 3.2, .06), 2.7, 8.4, 'lapis', .16, .12); c.sun(T @ at(m, 9.3, .08), .85, 24)
            for k in range(3): c.lotus(T @ at(m, 3.75 + k * 1.45, .08), 1.45, 0, stalk=.3)
    # The hollow cornice all around.
    for turn, half, out in ((0, (u1 - u0) / 2, (w1 - w0) / 2), (180, (u1 - u0) / 2, (w1 - w0) / 2), (90, (w1 - w0) / 2, (u1 - u0) / 2), (-90, (w1 - w0) / 2, (u1 - u0) / 2)):
        c.cavetto(at(mir((u0 + u1) / 2), 0, (w0 + w1) / 2) @ rot('Y', turn) @ at(0, 0, out), -half, half, top, 1.45, .75)
    a, b = sorted((mir(u0 - .7), mir(u1 + .7)))
    c.box(a, b, top + 1.2, top + 1.5, w0 - .7, w1 + .7, 'pale', .03)


def great_picture(c, T, m, s):
    """The barge under the sun on the front of a tower, eight meters up."""
    w, h, y = 7.5, 6.2, 6.6
    P = T @ at(m - w / 2, y, .1)
    frame(c, P, w, h, 'lapis', .2, .16)
    water(c, P, .3, w - .3, .42, 3, .24)
    barque(c, P @ at(w / 2, 1.5, .02), 1.72)
    for x, q, r in ((.13, .84, .24), (.87, .84, .24), (.24, .92, .14), (.76, .92, .14), (.1, .62, .13), (.9, .62, .13)): star(c, P @ at(w * x, h * q, 0), r)
    n = 9
    for i in range(n if not c.lod else 0): bearer(c, T @ at(m - 4.1 + 8.2 * (i + .5) / n, 3.75, .06), 2.1, i, -s)
    c.slab(T, m - 4.3, m + 4.3, 3.6, 3.75, 0, .13, 'gold', .02); c.slab(T, m - 4.3, m + 4.3, 5.95, 6.1, 0, .13, 'gold', .02)


def gate_front(c):
    x = 6.75
    T = at(0, 0, FACE)
    for u0, u1, v0, v1 in minus((-x, x, 0, GATE_TOP), [(*ENTRY[:3], ENTRY[3] + .3)]): c.box(u0, u1, v0, v1, HALL[3] + .5, FACE, 'pale', 0)
    c.box(-3.1, 3.1, ENTRY[3], ENTRY[3] + .32, FACE - .25, FACE, 'pale', 0)
    c.blocks(T, -x, x, 0, GATE_TOP, 1.5, .7, [(-4.6, 4.6, 0, 8.7)], 0, STONES)
    portal(c, T, 6, ENTRY[3], .66)
    c.frieze(T, -4.55, 4.55, 8.75, 9.75, .3, 'teal'); c.slab(T, -4.6, 4.6, 8.68, 9.85, 0, .3, 'gold', .03)
    c.band(T, -x, x, 10.05, 10.75, .1, .7)
    c.cavetto(T, -x, x, GATE_TOP, 1.35, .7, (0, 0))
    c.box(-x, x, GATE_TOP, GATE_TOP + 1.3, HALL[3] + BEHIND, FACE, 'pale', 0)
    # The sun coming up out of the gate, seen from both sides.
    for turn in (0, 180): sunrise(c, at(0, GATE_TOP + 2.0, FACE - .3) @ rot('Y', turn) @ at(0, 0, .2), 3.1, 0, 1.9)
    c.turned(at(0, GATE_TOP + 2.3, FACE - .3) @ rot('X', 90), [(1.1, -.2), (1.1, .2)], 28, 'gold')
    c.box(-4.2, 4.2, GATE_TOP + 1.3, GATE_TOP + 1.75, FACE - .75, FACE + .15, 'pale', .04); c.box(-4.3, 4.3, GATE_TOP + 1.7, GATE_TOP + 1.85, FACE - .8, FACE + .2, 'gold', .02)


def long_wall(c, T, w, h, n, first=0, shared=None):
    """The outside of a long wall: a rock foot, half columns, and between them stone with a sign in blue, under a hollow cornice.
    `shared` is the half column, counted from 0, that the wall beside it has already."""
    c.slab(T, 0, w, 0, .6, 0, .42, 'rock', .05); c.slab(T, 0, w, .6, 1.1, 0, .3, 'pale', .03)
    c.band(T, 0, w, 1.12, 1.6, .03, .6)
    d = w / n
    for i in range(n):
        a = i * d
        c.blocks(T, a, a + d, 1.6, h - 1.42, 1.45, .62, [(a + d / 2 - .95, a + d / 2 + .95, 2.3, h - 2.3)], 0, STONES)
        P = T @ at(a + d / 2 - .95, 2.3, .03)
        pw, ph = 1.9, h - 4.6
        frame(c, P, pw, ph, 'lapis', .12, .14)
        if (i + first) % 2 == 0: c.sun(P @ at(pw / 2, ph * .62, 0), .52, 20); c.lotus(P @ at(pw / 2, .35, 0), 1.0, 0)
        else:
            for k in range(3): c.lotus(P @ at(pw / 2, .4 + k * (ph - .5) / 3, 0), 1.05, 0, ('gold', 'teal', 'coral') if k % 2 else ('gold', 'teal', 'pale'), .3)
    for i in range(n + 1):
        if i != shared: engaged(c, T @ at(i * d, 0, .02), h - .38, .3, i, 1.1)
    c.slab(T, -.5, w + .5, h - .18, h + .02, 0, .56, 'pale', .02)
    c.frieze(T, 0, w, h - 1.4, h - .55, .03, 'teal')
    for y in (h - 1.48, h - .55): c.slab(T, 0, w, y, y + .08, 0, .1, 'gold', .015)


def upper(c):
    """The raised middle and the crossing, over the side roofs, and the roofs themselves."""
    top = HIGH_TOP
    # side roofs, vault roof
    for s in (-1, 1): roof(c, *sorted((s * NAVE_OUT, s * WIDE)), CROSS_OUT, HALL[3], AISLE_TOP); roof(c, *sorted((s * RISE, s * WIDE)), VAULT[3], CROSS_OUT, AISLE_TOP)
    for u0, u1, v0, v1 in minus((-WIDE, WIDE, BACK, VAULT[3]), [SKYLIGHT]): roof(c, u0, u1, v0, v1, CELL_TOP)
    for u0, u1, v0, v1 in minus((-RISE, RISE, VAULT[3], CROSS_OUT), [OCULUS, MOON]): roof(c, u0, u1, v0, v1, top)
    roof(c, -NAVE_OUT, NAVE_OUT, CROSS_OUT, HALL[3], top)
    for s in (-1, 1):
        side = '+x' if s > 0 else '-x'
        z0, z1 = CROSS_OUT, HALL[3]
        T = on_wall(side, s * NAVE_OUT, z1 if s > 0 else z0, 0)
        across = lambda z: z1 - z if s > 0 else z - z0
        holes = [(*sorted((across(a), across(b))), *WINDOW) for a, b in WINDOWS]
        w = z1 - z0
        c.blocks(T, 0, w, AISLE_TOP, top, 1.5, .62, holes, 0, STONES); c.cavetto(T, 0, w, top, 1.0, .5, (0, 0))
        for a, b, v0, v1 in holes:
            for q0, q1, y0, y1 in ((a - .2, b + .2, v1, v1 + .22), (a - .2, b + .2, v0 - .2, v0), (a - .2, a, v0, v1), (b, b + .2, v0, v1)): c.slab(T, q0, q1, y0, y1, -.12, .12, 'gold', .02)
        for i in range(4): c.lotus(T @ at(w * (i + .02 + (i == 0) * .1) / 3.1, WINDOW[0] + .1, .03), 1.3, 0, stalk=.3)
        zc = VAULT[3]
        E = on_wall(side, s * RISE, CROSS_OUT if s > 0 else zc, 0)
        d = CROSS_OUT - zc
        c.box(*sorted((s * (HALL[1] + BEHIND), s * RISE)), AISLE_TOP, top, zc, CROSS_OUT, 'pale', 0)
        c.blocks(E, 0, d, AISLE_TOP, top, 1.5, .62, (), 0, STONES); c.sun(E @ at(d / 2, 11.2, .03), 1.05, 24); c.cavetto(E, 0, d, top, 1.0, .5)
        G = on_wall('+z', NAVE_OUT if s > 0 else -RISE, CROSS_OUT, 0)
        c.blocks(G, 0, RISE - NAVE_OUT, AISLE_TOP, top, 1.5, .62, (), 0, STONES); c.cavetto(G, 0, RISE - NAVE_OUT, top, 1.0, .5, (0, 1) if s > 0 else (1, 0))
    K = on_wall('-z', RISE, VAULT[3], 0)
    c.blocks(K, 0, 2 * RISE, CELL_TOP, top, 1.7, .7, (), 0, STONES); c.cavetto(K, 0, 2 * RISE, top, 1.0, .5)
    sunrise(c, K @ at(RISE, 9.6, .07), 1.9, 0, 2.6)
    grille(c, at(SKYLIGHT[0], CELL_TOP + .1, SKYLIGHT[3]) @ rot('X', -90), SKYLIGHT[1] - SKYLIGHT[0], SKYLIGHT[3] - SKYLIGHT[2])
    c.box(-WIDE, WIDE, CELL, CELL_TOP - .02, BACK, BACK + 1.5, 'pale', 0)


def roof(c, x0, x1, z0, z1, y):
    c.box(x0, x1, y - .36, y - .02, z0, z1, 'pale', 0)
    F = at(0, y - .02, 0) @ rot('X', -90)
    n, m = max(1, round((x1 - x0) / 2)), max(1, round((z1 - z0) / 2))
    if c.lod: n = m = 1
    for i in range(n):
        for k in range(m): c.slab(F, x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n, -z1 + (z1 - z0) * k / m, -z1 + (z1 - z0) * (k + 1) / m, 0, .02, c.rnd.choice(('stone', 'sand', 'pale')), .01)


def passage(c):
    """The way in through the front: its floor, its carved sides and its painted ceiling. It belongs to the outside, so that the
    first steps indoors are always drawn in full."""
    z, d = HALL[3], FACE - HALL[3]
    tiles(c, -3, 3, z, FACE, FLOOR, 1.38); tiles(c, -ROAD[0], ROAD[0], FACE, APRON[1], FLOOR, 1.45, bed='joint')
    for s in (-1, 1): tiles(c, *sorted((s * ROAD[0], s * GATE_HALF)), FACE, TERRACE[1], FLOOR, 1.5, bed='joint')
    runner(c, 0, z + .3, z + 3.6, FLOOR, 2.3)
    for s in (-1, 1):
        side = on_wall('-x' if s > 0 else '+x', s * 3, z if s > 0 else FACE)
        c.box(*sorted((s * 3.04, s * 3.5)), FLOOR - .1, ENTRY[3], z + BEHIND, FACE, 'pale', 0)
        # The end of the wall's facing, or one would look in behind it from the forecourt.
        c.slab(at(0, 0, FACE - .04), *sorted((s * 2.985, s * 3.3)), 0, ENTRY[3], 0, 0, 'pale', 0)
        c.slab(side, 0, d, 0, .3, 0, .06, 'navy', .02); c.blocks(side, 0, d, .3, 1.36, 1.2, .5); c.band(side, 0, d, 1.36, 1.74, .0)
        picture(c, side @ at(.2, 1.9, .03), d - .4, 3.2, 'gifts'); c.frieze(side, 0, d, 5.3, 6.0, 0, 'teal'); c.blocks(side, 0, d, 6.05, ENTRY[3] - FLOOR, 1.2, .5)
    coffers(c, -3, 3, z, FACE - .25, ENTRY[3], size=1.5)


def openings(c):
    """The edges of the holes in the roof, and the stone bars in the windows, which are seen from both sides."""
    for o in (OCULUS, MOON): rim(c, *o, HIGH, HIGH_TOP - HIGH)
    rim(c, *SKYLIGHT, CELL, CELL_TOP - CELL)
    for s in (-1, 1):
        for a, b in WINDOWS: grille(c, on_wall('+x' if s < 0 else '-x', s * (NAVE_IN + NAVE_OUT) / 2, b if s < 0 else a, 0) @ at(0, WINDOW[0], 0), b - a, WINDOW[1] - WINDOW[0])


def shell(c):
    passage(c); openings(c)
    for s in (-1, 1): pylon(c, s)
    gate_front(c)
    zv = VAULT[3]
    for s in (-1, 1):
        side = '+x' if s > 0 else '-x'
        for a, b, h, n, k in ((HALL[3], zv, AISLE_TOP, 5, 0), (zv, BACK, CELL_TOP, 3, 1)):
            c.box(*sorted((s * (WIDE - .8), s * WIDE)), 0, h, b, a, 'pale', 0)
            T = on_wall(side, s * WIDE, a if s > 0 else b, 0)
            long_wall(c, T, a - b, h, n, k, None if not k else 0 if s > 0 else n)
            past = .4 * (h == CELL_TOP)  # the corner at the back is .4 further out, like the cornice
            c.cavetto(T @ at(0, 0, .4), -past * (s < 0), a - b + past * (s > 0), h, 1.0, .5, ((0, 0) if h == AISLE_TOP else (0, 1)) if s > 0 else ((0, 0) if h == AISLE_TOP else (1, 0)))
    B = on_wall('-z', WIDE, BACK, 0)
    long_wall(c, B, 2 * WIDE, CELL_TOP, 7); c.cavetto(B @ at(0, 0, .4), -.4, 2 * WIDE + .4, CELL_TOP, 1.0, .5)
    upper(c)
    # The low walls beside the way in, and the posts that carry fire.
    a, b, z0, z1, h = CURB
    for s in (-1, 1):
        c.box(*sorted((s * a, s * b)), 0, h - .15, z0, POST[2], 'pale', .02); c.box(*sorted((s * (a - .07), s * (b + .07))), h - .12, h, z0, POST[2], 'white', .02); c.box(*sorted((s * (a - .04), s * (b + .04))), h - .19, h - .11, z0, POST[2], 'gold', .01)
        c.band(on_wall('-x' if s > 0 else '+x', s * a, z0 if s > 0 else POST[2], 0), 0, POST[2] - z0, .15, .65, .0, .5)
        x0, x1, p, q, top = POST
        for lo, hi, y0, y1, col in ((0, 0, 0, .3, 'sand'), (.08, .08, .28, top - .2, 'pale'), (0, 0, top - .22, top, 'gold')): c.box(*sorted((s * (x0 + lo), s * (x1 - hi))), y0, y1, p + lo, q - hi, col, .02)
        c.lotus(on_wall('+z', s * (x0 + x1) / 2, q - .08, .55), .8, 0)


def court(c):
    """The terrace before the temple, one plate thick and level with the floor indoors, so that it stands clear of the studs in
    the ground: a road of blue and gold, a great sun where the ways cross, and a border."""
    y, (w, z0, z1), (road, end) = FLOOR, TERRACE, ROAD
    for a, b, p, q in ((-w, w, z0, z1), (-road, road, z1, end)): c.box(a, b, -.4, y - .03, p, q, 'rock', 0)
    e = road - .5
    # The flags, between the bands.
    for a, b, p, q in ((-w + .5, -road, z0, z1 - .5), (road, w - .5, z0, 36.3), (road, w - .5, 40.7, z1 - .5)): tiles(c, a, b, p, q, y, 2.75, ('sand', 'court', 'court2'), .03, 'joint')
    tiles(c, -e, e, APRON[1], 33.3, y, 1.45, bed='joint'); tiles(c, -e, e, 43.7, end, y, 1.45, bed='joint'); tiles(c, 5.4, w - .5, 36.8, 40.2, y, 1.6, bed='joint'); tiles(c, -road, road, 33.3, 43.7, y, 2.6, ('sand', 'court', 'court2'), .03, 'joint'); tiles(c, road, 5.4, 36.3, 40.7, y, 2.2, ('sand', 'court', 'court2'), .03, 'joint')
    # Bands lie in the plane of the flags, a hair over them.
    band = lambda a, b, p, q, col: (c.slab(at(0, y, 0) @ rot('X', -90), a, b, -q, -p, -.06, 0, 'gold', 0), c.slab(at(0, y, 0) @ rot('X', -90), a + .08, b - .08, -q + .08, -p - .08, 0, .012, col, 0))
    for s in (-1, 1):
        for p, q in ((APRON[1], 33.3), (43.7, end)): band(*sorted((s * e, s * road)), p, q, 'teal')
        band(*sorted((s * (w - .5), s * w)), z0, z1, 'lapis')
        band(*sorted((s * road, s * (w - .5))), z1 - .5, z1, 'lapis')
    for p in (36.3, 40.2): band(5.4, w - .5, p, p + .5, 'teal')
    sun_floor(c, 0, 38.5, y, 5.2)
