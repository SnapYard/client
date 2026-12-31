"""The rooms of the temple, as they are carved: the hall, its raised middle, the sun wall, and the blue vault behind it."""
from temple_plan import *
from temple_treasure import *


WITHIN = .15  # how far the walls of the rooms stay behind the stones outside, over the roofs


def on_wall(side, x0=0, z0=0, y=FLOOR):
    """A frame on a wall of a room. `side` says which way the wall looks; its x runs to the right as one looks at it."""
    return at(x0, y, z0) @ rot('Y', {'+z': 0, '+x': 90, '-z': 180, '-x': -90}[side])


def rim(c, x0, x1, z0, z1, y, deep):
    """The gilded edge of an opening in a ceiling, and its sides."""
    T = at(0, y, 0) @ rot('X', 90)
    for a, b, p, q in ((x0 - .22, x1 + .22, z0 - .22, z0), (x0 - .22, x1 + .22, z1, z1 + .22), (x0 - .22, x0, z0, z1), (x1, x1 + .22, z0, z1)):
        c.slab(T, a, b, p, q, 0, .09, 'gold', .02)
    for side, x, z, w in (('+z', x0, z0, x1 - x0), ('-z', x1, z1, x1 - x0), ('+x', x0, z1, z1 - z0), ('-x', x1, z0, z1 - z0)):
        c.band(on_wall(side, x, z, y), 0, w, .08, .5, 0, .5, 'teal')


def grille(c, T, w, h):
    """Stone bars in a window, with a flower at each foot: they cut the light into blades."""
    n = max(2, round(w / .55))
    for i in range(n + 1): c.box(w * i / n - .06, w * i / n + .06, 0, h, -.12, .12, 'pale', .02, T)
    for y in (0, h * .62, h): c.box(0, w, y - .06, y + .06, -.13, .13, 'gold', .015, T)


def side_walls(c):
    kinds = ('reeds', 'barque', 'gifts', 'sun', 'worm')
    x1, z0, z1 = HALL[1], HALL[2], HALL[3]
    edges = (z1, *COLUMN_Z, z0)
    for s in (-1, 1):
        side = '+x' if s < 0 else '-x'
        for i, (a, b) in enumerate(zip(edges, edges[1:])):
            w = a - b
            T = on_wall(side, s * x1, a if s < 0 else b)
            tall = AISLE - FLOOR if i < 4 else HIGH - FLOOR
            if i < 4: bay(c, T, w, tall, kinds[(i * 2 + (s > 0)) % 5], scheme=i)
            else: tall_bay(c, T, w, tall, 'worm' if s > 0 else 'sun')
            if i: engaged(c, on_wall(side, s * x1, a), AISLE - FLOOR - .95 - .2, .27, i)


def tall_bay(c, T, w, h, kind):
    """The wall under the high ceiling: a bay as the others, and a row of carved flowers and a sun above."""
    bay(c, T, w, AISLE - FLOOR, kind)
    y = AISLE - FLOOR
    c.slab(T, 0, w, y, h, -.05, 0, 'pale', 0)
    c.band(T, 0, w, y + .15, y + .55, .02)
    c.blocks(T, 0, w, y + .55, h - 1.1, 1.5, .65)
    k = 5
    for i in range(k): c.lotus(T @ at(w * (i + .5) / k, y + 1.0, .02), .95, 0, ('gold', 'teal', 'coral') if i % 2 else ('gold', 'lapis', 'pale'), .4)
    c.cavetto(T, 0, w, h - 1.05, 1.05, .4, (0, 0))


def nave(c):
    """The raised middle: painted beams on the columns, windows over them, and a ceiling of stars."""
    for s in (-1, 1):
        for i, z in enumerate(COLUMN_Z): column(c, at(s * COLUMN_X, FLOOR, z), BEAM - FLOOR, .56, i + (s > 0))
        z0, z1 = CROSS_IN, HALL[3]
        inward, outward = ('+x', '-x') if s < 0 else ('-x', '+x')
        T = on_wall(inward, s * NAVE_IN, z1 if s < 0 else z0, 0)
        w = z1 - z0
        across = lambda z: z1 - z if s < 0 else z - z0
        c.box(*sorted((s * NAVE_IN, s * NAVE_OUT)), BEAM, AISLE_TOP - .2, z0, z1, 'pale', 0); c.box(*sorted((s * NAVE_IN, s * (NAVE_OUT - WITHIN))), AISLE_TOP - .2, WINDOW[0], z0, z1, 'pale', 0)
        beam(c, T, 0, w, BEAM, BEAM + 1.35)
        c.band(on_wall(outward, s * NAVE_OUT, CROSS_OUT if s < 0 else z1, 0), 0, z1 - CROSS_OUT, BEAM + .08, BEAM + .55, .02)
        U = at(s * COLUMN_X, BEAM, (z0 + z1) / 2) @ rot('X', 90)
        c.slab(U, -.3, .3, -w / 2, w / 2, -.02, .03, 'teal', .01)
        holes = [(*sorted((across(a), across(b))), *WINDOW) for a, b in WINDOWS]
        for u0, u1, v0, v1 in minus((0, w, WINDOW[0], HIGH), holes): c.box(*sorted((s * NAVE_IN, s * (NAVE_OUT - WITHIN))), v0, v1, *sorted((z1 - u0, z1 - u1) if s < 0 else (z0 + u0, z0 + u1)), 'pale', 0)
        c.blocks(T, 0, w, BEAM + 1.35, HIGH - .95, 1.3, .55, [(a - .2, b + .2, v0 - .2, v1 + .2) for a, b, v0, v1 in holes])
        for a, b, v0, v1 in holes:
            for x0, x1, y0, y1 in ((a - .2, b + .2, v1, v1 + .2), (a - .2, b + .2, v0 - .2, v0), (a - .2, a, v0, v1), (b, b + .2, v0, v1)): c.slab(T, x0, x1, y0, y1, 0, .09, 'gold', .02)
        for z in COLUMN_Z: c.lotus(T @ at(across(z), WINDOW[0] + .15, .02), 1.5, 0, ('gold', 'teal', 'pale'), .4)
        c.cavetto(T, 0, w, HIGH - .95, .95, .36, (0, 0))
        # The end of the beam toward the crossing, and the wall over the side aisles there.
        E = on_wall('-z', s * NAVE_OUT if s > 0 else -NAVE_IN, z0, 0)
        for y0, y1, back in ((BEAM, AISLE_TOP - .2, 0), (AISLE_TOP - .2, HIGH, WITHIN)): c.box(*sorted((s * NAVE_OUT, s * HALL[1])), y0, y1, CROSS_IN, CROSS_OUT - back, 'pale', 0)
        W = at(0, BEAM, 0) @ rot('X', 90)
        a, b = sorted((s * NAVE_OUT, s * HALL[1]))
        c.slab(W, a, b, CROSS_IN + .12, CROSS_OUT - .12, -.02, .03, 'teal', .01)
        for i in range(6): c.lozenge(W, a + (b - a) * (i + .5) / 6, (CROSS_IN + CROSS_OUT) / 2, .5, .34, .03)
        B = on_wall('-z', HALL[1] if s > 0 else -NAVE_IN, CROSS_IN, 0)
        beam(c, B, 0, HALL[1] - NAVE_IN, BEAM, BEAM + 1.35)
        c.blocks(B, 0, HALL[1] - NAVE_IN, BEAM + 1.35, HIGH - .95, 1.5, .6)
        c.sun(B @ at((HALL[1] - NAVE_IN) / 2, 10.2, .02), .75, 24)
        c.cavetto(B, 0, HALL[1] - NAVE_IN, HIGH - .95, .95, .36, (0, 0))
    coffers(c, -NAVE_IN, NAVE_IN, CROSS_IN, HALL[3], HIGH, size=1.58)
    coffers(c, *HALL[:2], HALL[2], CROSS_IN, HIGH, [OCULUS, MOON], 1.4)
    for s in (-1, 1): coffers(c, *sorted((s * NAVE_OUT, s * HALL[1])), CROSS_OUT, HALL[3], AISLE, size=1.75)


def sun_wall(c):
    """The back of the hall: the picture to be mended in its frame, the way to the vault in another, and the sun over both."""
    z = HALL[2]
    T = on_wall('+z', 0, z, 0)
    holes = [NICHE, GATE]
    x0, x1 = HALL[:2]
    for u0, u1, v0, v1 in minus((x0, x1, FLOOR, HIGH), holes): c.box(u0, u1, v0, v1, z - .6, z, 'pale', 0)
    altar(c, T @ at(NICHE[0], NICHE[2], 0), NICHE[1] - NICHE[0], NICHE[3] - NICHE[2], 1.15, 1.75)
    c.box(*NICHE, NICHE_BACK - .2, NICHE_BACK, 'navy', 0)
    altar(c, T @ at(GATE[0], FLOOR, 0), GATE[1] - GATE[0], GATE[3] - FLOOR, 1.15, 1.75)
    for a, b, kind in ((-.31 + .02, 4.16 - .02, 'barque'), (8.44 + .02, 11, 'reeds')):
        w = b - a
        P = T @ at(a, FLOOR, 0)
        c.slab(P, 0, w, 0, .3, 0, .12, 'navy', .02); c.slab(P, 0, w, .3, .36, 0, .14, 'gold', .012)
        c.blocks(P, 0, w, .36, 1.36, 1, .5)
        c.band(P, 0, w, 1.36, 1.74, .02); picture(c, P @ at(.1, 1.95, .02), w - .2, 3.3, kind)
        c.frieze(P, 0, w, 5.4, 6.0, .02, 'navy')
    c.blocks(T, x0, x1, 7.0, HIGH - 1.95, 1.5, .62)
    c.frieze(T, x0, x1, HIGH - 1.9, HIGH - 1.1, .02, 'teal')
    # The great sun of the hall, on its axis, over a field of stars.
    frame(c, T @ at(-2.55, 6.55, .03), 5.7, 4.0, 'lapis', .18, .16)
    sunrise(c, T @ at(.3, 8.0, .04), 1.6, 0, 1.75)
    for x, y, r in ((-2.0, 9.9, .17), (2.6, 9.9, .17), (-1.2, 10.1, .1), (1.8, 10.1, .1), (-2.1, 9.2, .1), (2.7, 9.2, .1)): star(c, T @ at(x, y, .04), r)
    water(c, T @ at(0, 0, .04), -2.25, 2.85, 6.95, 2, .2)
    c.cavetto(T, x0, x1, HIGH - 1.05, 1.05, .4, (0, 0))


def door_wall(c):
    """The inside of the front: a picture on each side of the way out, and the sun over it."""
    z = HALL[3]
    T = on_wall('-z', 0, z, 0)
    for s in (-1, 1):
        a = 3 if s > 0 else -11
        c.box(*sorted((s * NAVE_OUT, s * 11)), FLOOR, AISLE_TOP - .75, z + .06, z + .5, 'pale', 0); c.box(*sorted((s * 3.1, s * NAVE_OUT)), FLOOR, HIGH, z + .06, z + .5, 'pale', 0)
        P = on_wall('-z', 11 if s > 0 else -NAVE_OUT, z)
        bay(c, P, 11 - NAVE_OUT, AISLE - FLOOR, 'gifts' if s > 0 else 'barque', scheme=s > 0)
        for y0, y1 in ((0, .3),): c.slab(T, *sorted((-s * 3.5, -s * NAVE_OUT)), FLOOR, FLOOR + y1, 0, .12, 'navy', .02)
        c.blocks(T, *sorted((-s * 3.5, -s * NAVE_OUT)), FLOOR + .3, 7.6, 1.1, .6)
        for i in range(4): c.sun(T @ at(-s * 4.45, 1.7 + i * 1.55, .02), .4, 16) if i % 2 == 0 else c.lotus(T @ at(-s * 4.45, 1.35 + i * 1.55, .02), .85, 0)
        for g, t, h, col in ((0, .14, .14, 'gold'), (.14, .2, .1, 'navy'), (.34, .12, .16, 'gold')): c.slab(T, *sorted((-s * (3 + g), -s * (3 + g + t))), FLOOR, ENTRY[3] + g, 0, h, col, .015)
    c.box(-3, 3, ENTRY[3] + .03, HIGH, z, z + .5, 'pale', 0)
    for g, t, h, col in ((0, .14, .14, 'gold'), (.14, .2, .1, 'navy'), (.34, .12, .16, 'gold')): c.slab(T, -3 - g - t, 3 + g + t, ENTRY[3] + g, ENTRY[3] + g + t, 0, h, col, .015)
    c.frieze(T, -NAVE_IN, NAVE_IN, 7.75, 8.45, .02, 'navy')
    c.blocks(T, -NAVE_IN, NAVE_IN, 8.5, HIGH - .95, 1.3, .55)
    sunrise(c, T @ at(0, 9.35, .03), 1.6, 0, 1.75)
    c.cavetto(T, -NAVE_IN, NAVE_IN, HIGH - .95, .95, .36, (0, 0))


def hall_floor(c):
    x0, x1, z0, z1 = HALL
    tiles(c, x0, x1, z0, z1, FLOOR, 1.38)
    y = FLOOR
    for s in (-1, 1):
        inlay(c, *sorted((s * 3.92, s * 4.17)), CROSS_IN + .4, z1, y); inlay(c, *sorted((s * 10.35, s * 10.6)), z0 + .5, z1, y, 'lapis')
        for z in COLUMN_Z:
            F = at(s * COLUMN_X, y, z) @ rot('X', -90)
            c.relief(F, [(-1.02, -1.02), (1.02, -1.02), (1.02, 1.02), (-1.02, 1.02)], .01, 'gold'); c.relief(F, [(-.96, -.96), (.96, -.96), (.96, .96), (-.96, .96)], .02, 'lapis')
    inlay(c, x0 + .6, x1 - .6, CROSS_IN + .15, CROSS_IN + .4, y, 'lapis')
    sun_floor(c, 0, -5.6, y, 2.15)
    runner(c, 0, CROSS_IN + .7, z1 - .35, y, 2.3)


def hangings(c):
    """Cloth between the columns, and the lamps down the middle."""
    x = COLUMN_X
    for s in (-1, 1):
        for a, b in zip(COLUMN_Z, COLUMN_Z[1:]):
            p, q = (s * (x + .0), BEAM - .12, a - .62), (s * (x + .0), BEAM - .12, b + .62)
            if s < 0: p, q = q, p
            swag(c, p, q, 1.0, .75, 'cloth' if a == COLUMN_Z[1] else 'dye')


def hall(c):
    hall_floor(c); side_walls(c); nave(c); sun_wall(c); door_wall(c); hangings(c)


def vault_wall(c, T, w, h, kind=None):
    """Blue enamel under a field of gold stars, between ribs, on a carved foot."""
    c.slab(T, 0, w, 0, h, -.05, 0, 'lapis', 0)
    c.slab(T, 0, w, 0, .35, 0, .14, 'gold', .02); c.slab(T, 0, w, .35, 1.0, 0, .06, 'pale', .01); c.band(T, 0, w, 1.0, 1.4, .06)
    c.frieze(T, 0, w, h - 1.65, h - .95, .02, 'teal'); c.slab(T, 0, w, h - 1.72, h - 1.65, 0, .08, 'gold', .012)
    c.cavetto(T, 0, w, h - .95, .95, .42, (0, 0))
    n = max(2, round(w / 2.4))
    for i in range(n + 1): c.slab(T, max(0, w * i / n - .07), min(w, w * i / n + .07), 1.4, h - 1.7, 0, .09, 'gold', .02)
    if c.lod: return
    step = .52
    for i in range(int(w / step)):
        for k in range(int((h - 3.3) / step)):
            x, y = (i + .5 + .5 * (k % 2)) * step, 1.75 + k * step
            if any(abs(x - w * q / n) < .2 for q in range(n + 1)) or x > w - .2: continue
            if kind and abs(x - w / 2) < kind[0] and abs(y - kind[1]) < kind[2]: continue
            star(c, T @ at(x, y, 0), .1 if (i + k) % 3 else .15)


def vault(c):
    x0, x1, z0, z1 = VAULT
    y, h, w, d = FLOOR, CELL - FLOOR, x1 - x0, z1 - z0
    tiles(c, x0, x1, z0, z1, y, 1.2, ('pale', 'white'))
    inlay(c, x0 + .5, x1 - .5, z0 + .5, z0 + .75, y, 'lapis'); inlay(c, x0 + .5, x1 - .5, z1 - .75, z1 - .5, y, 'lapis')
    for x in (x0 + .5, x1 - .75): inlay(c, x, x + .25, z0 + .75, z1 - .75, y, 'lapis')
    # The back wall, with the sun coming up over the dais.
    cx = (DAIS[0] + DAIS[1]) / 2
    B = on_wall('+z', x0, z0)
    vault_wall(c, B, w, h, (3.9, 3.4, 1.9))
    sunrise(c, B @ at(cx - x0, 2.75, .05), 1.95, 0, 1.75)
    for side, x, z, kind in (('+x', x0, z1, 'worm'), ('-x', x1, z0, 'barque')):
        T = on_wall(side, x, z)
        vault_wall(c, T, d, h, (2.0, 3.2, 1.8)); picture(c, T @ at(d / 2 - 1.75, 1.62, .06), 3.5, 3.4, kind)
    F = on_wall('-z', x1, z1)
    gate = (x1 - GATE[1], x1 - GATE[0], 0, GATE[3] - FLOOR)
    for a, b in ((0, gate[0]), (gate[1], w)): vault_wall(c, F @ at(a, 0, 0), b - a, h)
    c.slab(F, gate[0], gate[1], gate[3], h, -.05, 0, 'lapis', 0); c.cavetto(F, gate[0], gate[1], h - .95, .95, .42, (0, 0)); c.lotus(F @ at((gate[0] + gate[1]) / 2, gate[3] + .3, 0), .8, 0)
    # Corner columns.
    for x in (x0 + .36, x1 - .36):
        for z in (z0 + .36, z1 - .36):
            out = Vector((x - cx, 0, z - (z0 + z1) / 2)); out = Vector((math.copysign(.7071, out.x), 0, math.copysign(.7071, out.z)))
            place(c, column, x, y, z, unseen=lambda n: n.dot(out) > .45, T=Matrix.Diagonal((.62, 1, .62, 1)), h=h, r=.56, scheme=1)
    # The ceiling: night, with ribs of gold that run out from the opening.
    a0, a1, b0, b1 = SKYLIGHT
    C = at(0, CELL, 0) @ rot('X', 90)
    for u0, u1, v0, v1 in minus((x0, x1, z0, z1), [SKYLIGHT]): c.slab(C, u0, u1, v0, v1, -.1, 0, 'navy', 0)
    ribs = [((a0, b0), (x0, z0)), ((a1, b0), (x1, z0)), ((a0, b1), (x0, z1)), ((a1, b1), (x1, z1)), ((cx, b0), (cx, z0)), ((cx, b1), (cx, z1)), ((a0, (b0 + b1) / 2), (x0, (b0 + b1) / 2)), ((a1, (b0 + b1) / 2), (x1, (b0 + b1) / 2))]
    for p, q in ribs: c.ribbon(C, [p, q], .16, .07, 'gold')
    for i in range(17 if not c.lod else 0):
        for k in range(14):
            x, z = x0 + (i + .5 + .5 * (k % 2)) * .7, z0 + (k + .5) * .71
            if a0 - .4 < x < a1 + .4 and b0 - .4 < z < b1 + .4 or x > x1 - .3: continue
            star(c, C @ at(x, z, 0), .11 if (i * 3 + k) % 4 else .18)
    # The dais: two steps of pale stone with gilded edges, and a sun in its top.
    a0, a1, b0, b1 = DAIS
    for g, t0, t1 in ((.55, y - .05, y + .14), (0, y + .13, DAIS_TOP)):
        c.box(a0 - g, a1 + g, t0, t1 - .035, b0 - g, b1 + g, 'white', .01); c.box(a0 - g - .03, a1 + g + .03, t1 - .04, t1, b0 - g - .03, b1 + g + .03, 'gold', .01)
        c.box(a0 - g + .05, a1 + g - .05, t1 - .03, t1 + .01, b0 - g + .05, b1 + g - .05, 'white', 0)
    sun_floor(c, cx, (b0 + b1) / 2, DAIS_TOP + .01, 1.8)
    place(c, pedestal, cx, DAIS_TOP, (b0 + b1) / 2)
