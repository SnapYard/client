"""What stands on the sun barge's deck, and the pads that carry it: pavilion, sun disc, steering oar, lantern,
gunwale and hover pads. The solid shapes are in src/core/catalog/barque.ts and machines.ts.
"""
from parts_barque import flat, lotus, patch, petals, rail
from parts_barque_dress import drape, swag
from parts_shared import *
from mold import shell as skin


def ring(m, r0, r1, z0, z1, n, mats, T, bevel=.01, seg=1, skip=0):
    """Blocks that make a ring in the x-y plane."""
    for i in range(n):
        a, b = ((i + k) / n * math.tau for k in (.008, .992))
        c = (a + b) / 2
        w = 1 / math.cos((b - a) / 2)
        dots = [(r1, a), (r1 * w, c), (r1, b), (r0, b), (r0, a)] if n < 20 else [(r1, a), (r1, b), (r0, b), (r0, a)]
        flat(m, [(r * math.cos(t), r * math.sin(t)) for r, t in dots], z0, z1, mats[i % len(mats)], bevel, T, seg)


# ---- the pavilion
RIDGE = STUD
EAVE = 4 * STUD - G - .02


def pavilion_roof(top):
    """Half of the roof: t runs along the ridge, v from the eave (0) up to the ridge (1)."""
    half = 5 * STUD - G - .03

    def face(t, v):
        x = EAVE + (RIDGE - .03 - EAVE) * v
        f = max(0, (x - RIDGE) / (EAVE - RIDGE))
        k = abs(2 * t - 1)
        y = top - .04 - .56 * f ** 1.6 + .085 * max(0, f - .68) ** 2 / .1 + (.03 + .06 * f) * k ** 4
        return x, y, half * (1 - 2 * t)
    return face


def post(m, x, z, D):
    n = 12 if D else 7
    T = at(x, 0, z)
    m.box(-STUD / 2 + G, STUD / 2 - G, 0, PLATE, -STUD + G, STUD - G, hollow=.09 if D else 0, seg=2 if D else 1, matrix=T)
    m.box(-.145, .145, PLATE - .01, .21, -.2, .2, 'enamel', .014, seg=1, matrix=T)
    m.cyl(.135, .2, .25, n, 'gold', .012, T)
    # A bundle of reeds, bound three times, that opens into a flower under the beams.
    m.lathe([(.088, .24), (.112, .34), (.105, .55), (.088, 1.15), (.078, 1.78)], 8 if D else 6, 'panel', T, smooth=False)
    if D:
        for i in range(8):
            a = (i + .5) * math.tau / 8
            m.rod((x + .1 * math.cos(a), .25, z + .1 * math.sin(a)), (x + .072 * math.cos(a), 1.8, z + .072 * math.sin(a)), .02, 'panel', 3)
    for y, r in ((.62, .122), (1.2, .108)):
        m.cyl(r, y, y + .1, n, 'enamel', .008, T)
        for k in (y - .022, y + .092):
            m.cyl(r + .008, k, k + .03, n, 'gold', .006, T)
    m.cyl(.105, 1.72, 1.8, n, 'gold', .012, T)
    m.lathe([(.08, 1.79), (.085, 1.88), (.125, 2.04), (.19, 2.16), (.2, 2.19), (.17, 2.2), (0, 2.2)], n, 'enamel', T)
    petals(m, T @ at(0, 1.82, 0), .074, D, ('gold', 'panel'), 8 if D else 6, .125, .36, .05)
    m.box(-.15, .15, 2.19, 2.25, -.15, .15, 'gold', .012, seg=1, matrix=T)


def barque_pavilion(m, d, D):
    top = d['h'] * PLATE
    under = 16 * PLATE
    for x in (-2.5, 2.5):
        for z in (-3, 3):
            post(m, x * STUD, z * STUD, D)
    # The beams, with a frieze of colored blocks around the outside.
    X, Z = 2.5 * STUD + .13, 3 * STUD + .22
    s = 2 if D else 1
    for k in (-1, 1):
        m.box(k * X - .1, k * X + .1, under, under + .23, -Z - .1, Z + .1, 'plastic', .014, seg=s)
        m.box(-X, X, under, under + .23, k * Z - .1, k * Z + .1, 'plastic', .014, seg=s)
        for turn, reach, half in ((0, Z, X), (90, X, Z)):
            T = rot('Y', turn) @ at(0, 0, k * reach)
            count = 9 if turn == 0 else 11
            m.box(-half - .115, half + .115, under + .2, under + .235, -.125, .125, 'gold', .008, seg=1, matrix=T)
            for i in range(count):
                c = (i - (count - 1) / 2) * 2 * half / count
                m.box(c - half / count * .82, c + half / count * .82, under + .035, under + .175, k * .1 - .012, k * .1 + .012,
                      ('enamel', 'panel')[i % 2], .006, seg=1, matrix=T)
                if i % 2 == 0:
                    m.box(c - .03, c + .03, under + .075, under + .135, k * .1 - .02, k * .1 + .02, 'gold', .006, seg=1, matrix=T)
    # Curtains tied back to the posts along the sides, and swags between them.
    for k in (-1, 1):
        for e in (-1, 1):
            drape(m, k * .925, e * 3 * STUD, -e, D)
        swag(m, (k * .945, under + .01, -k * .44), (k * .945, under + .01, k * .44), D, .12)
        for a, b in ((-.8, 0), (0, .8)):
            swag(m, (k * a, under + .01, k * Z), (k * b, under + .01, k * Z), D, .17)
    # The roof: long boards that lap over each other down from the ridge and turn up at the edge.
    face = pavilion_roof(top)
    laps = (0, .13, .35, .57, .79, 1)
    cuts = ((0, 1), (0, .37, 1), (0, .64, 1), (0, .3, 1), (0, .55, 1))
    for side in (-1, 1):
        for i, (a, b) in enumerate(zip(laps, laps[1:])):
            for t0, t1 in zip(cuts[i], cuts[i][1:]) if D else ((0, 1),):
                patch(m, face, t0 + .0008, t1 - .0008, max(3, round(14 * (t1 - t0))) if D else 6, a, b, 'gold' if i == 0 else 'plastic',
                      .02, .035, .018 if i else .024, side, .009, 1)
        # Gable boards that follow the curve at both ends.
        for t, k in ((0, 1), (1, -1)):
            n = 9 if D else 5
            path = [Vector(face(t, i / n)) for i in range(n + 1)]
            path = [Vector((p.x * side, p.y - .012, p.z + k * .005)) for p in path]
            rail(m, path, .05, .13, 'gold', across=(0, 0, 1), cut=.01)
    ridge = 3 * STUD
    m.box(-RIDGE + G, RIDGE - G, top - .13, top, -ridge, ridge, seg=s)
    for k in (-1, 1):
        # The ridge sweeps up into a crest at each end, with a sun over the gable.
        path = [Vector((0, top - .08 + .13 * f ** 2.2, k * (ridge - .03 + .56 * f))) for f in (0, .25, .5, .75, 1)]
        rail(m, path, [.62, .56, .44, .3, .16], [.1, .1, .1, .09, .06], 'plastic', cut=.014)
        rail(m, [p + Vector((0, .058, 0)) for p in path], [.2, .18, .16, .13, .1], .04, 'gold', cut=.01)
        T = at(0, top + .1, k * (ridge + .56)) @ rot('X', 90 * k)
        n = 18 if D else 9
        m.cyl(.16, -.035, .035, n, 'gold', .012, T)
        m.cyl(.115, -.045, .045, n, 'enamel', .006, T)
        m.cyl(.07, -.062, .062, n, 'glow', .014, T)
        G_ = at(0, top - .3, k * (5 * STUD - .05))
        m.cyl(.19, -.03, .03, n, 'enamel', .01, G_ @ rot('X', 90))
        ring(m, .13, .2, -.04, .04, 12, ('gold', 'panel'), G_, .006)
        m.cyl(.07, -.05, .05, n, 'gold', .012, G_ @ rot('X', 90))
    over = lambda x: face(.5, (EAVE - x) / (EAVE - RIDGE + .03))[1]
    # Walls under the eaves, and a ceiling like a night sky.
    for k in (-1, 1):
        m.box(k * X - .03, k * X + .03, under + .2, over(X) - .02, -Z, Z, 'plastic', 0)
    m.box(-X, X, under + .1, under + .13, -Z, Z, 'enamel', 0)
    if D:
        for i in range(5):
            for j in range(7):
                if (i + j) % 2 == 0:
                    ring_ = at((i - 2) * .36, under + .1, (j - 3) * .34) @ rot('X', 180)
                    m.cyl(.045 if (i, j) != (2, 3) else .12, -.002, .014, 6, 'gold' if (i, j) != (2, 3) else 'panel', 0, ring_, bottom=False)
    # What closes the gable behind the boards, set back under the roof.
    for k in (-1, 1):
        z = k * (Z + .02)
        outline = [(x, over(x) - .01) for x in (X + .03, .85, .7, .55, RIDGE)]
        flat(m, [(X + .03, under + .2)] + outline + [(-x, y) for x, y in reversed(outline)] + [(-X - .03, under + .2)], z - .03, z + .03, 'plastic', 0)
    studs(m, d, stud_seg(d, D))


# ---- the sun disc
def sun_disc(m, d, D):
    y = d['h'] * PLATE - 4 * STUD + G + .01
    T = at(0, y, 0)
    s = 2 if D else 1
    # The foot is long and narrow, so that it stands along the ridge of the pavilion as well as on a deck.
    foot = 2 * STUD - G
    m.box(-STUD + G, STUD - G, 0, PLATE, -foot, foot, hollow=.09 if D else 0, seg=s)
    if D:
        for z in (-1, 0, 1):
            m.tube(STUD * .407, STUD * .3, .004, .09, 10, matrix=at(0, 0, z * STUD))
    m.box(-STUD + .05, STUD - .05, PLATE - .01, .19, -foot + .06, foot - .06, 'gold', .014, seg=s)
    m.box(-.24, .24, .18, .27, -foot + .13, foot - .13, 'enamel', .016, seg=s)
    for k in (-1, 1):
        # Scrolls that run in from both ends and hold the cradle, with a bead at each tip.
        line = [(.56, .3), (.47, .3), (.37, .33), (.28, .41), (.2, .55), (.14, .72)]
        rail(m, [Vector((0, v, k * u)) for u, v in line], [.3, .3, .28, .25, .21, .16], [.06, .075, .08, .075, .06, .04], 'plastic', cut=.014)
        rail(m, [Vector((0, v + .042, k * (u + .012))) for u, v in line[1:-1]], .09, .025, 'gold', cut=.006)
        m.cyl(.062, -.17, .17, 14 if D else 7, 'gold', .01, at(0, .315, k * .57) @ rot('Z', 90))
        m.cyl(.034, -.182, .182, 12 if D else 6, 'enamel', .006, at(0, .315, k * .57) @ rot('Z', 90))
    # Two horns of a cradle hold the ring.
    n = 9 if D else 5
    for k in (-1, 1):
        arc = [math.radians(-90 + k * a) for a in (0 + i * 62 / n for i in range(n + 1))]
        path = [Vector((1.03 * math.cos(a), y + 1.03 * math.sin(a), 0)) for a in arc]
        rail(m, path, [.34 - .2 * i / n for i in range(n + 1)], [.2 - .13 * i / n for i in range(n + 1)], 'gold', across=(0, 0, 1), cut=.02)
    m.box(-.2, .2, .26, y - .95, -.15, .15, 'plastic', .02, seg=s)
    ring(m, .74, .98, -.085, .085, 24, ('plastic', 'enamel', 'plastic', 'panel'), T, .014 if D else 0)
    q = 32 if D else 18
    for r, w in ((.745, .035), (.975, .035)):
        for k in (-1, 1):
            m.torus(r, w * .8, q, 5 if D else 4, 'gold', T @ at(0, 0, k * .07) @ rot('X', 90))
    # Tall and short rays outside the ring, each a cut wedge.
    rays = 24 if D else 24
    for i in range(rays):
        a = i * 360 / rays
        if -128 < ((a + 180) % 360) - 180 < -52:
            continue  # the cradle is there
        tall = i % 2 == 0
        r1, w, z = (4 * STUD - G - .012, .1, .05) if tall else (1.235, .062, .04)
        R = T @ rot('Z', a)
        shape = [(1.0, -w), (r1 - .1, -w * .62), (r1, 0), (r1 - .1, w * .62), (1.0, w)]
        flat(m, shape, -z, z, 'gold' if tall else 'plastic', .012 if D else 0, R)
        if tall:
            flat(m, [(1.05, -.034), (r1 - .15, -.02), (r1 - .15, .02), (1.05, .034)], -z - .008, z + .008, 'panel', .004, R)
    # Stepped spokes between the ring and the heart, open between them.
    for i in range(12):
        R = T @ rot('Z', i * 30)
        for r0, r1, w, z in ((.42, .56, .075, .06), (.55, .66, .055, .05), (.65, .76, .036, .04)) if D else ((.42, .76, .055, .05),):
            m.box(r0, r1, -w, w, -z, z, 'gold' if i % 2 == 0 else 'enamel', .008 if D else 0, seg=1, matrix=R)
        for k in (-1, 1):
            a = math.radians(i * 30 + 15)
            m.cyl(.034, 0, .02, 10 if D else 5, 'gold', .007, T @ at(.86 * math.cos(a), .86 * math.sin(a), k * .083) @ rot('X', 90 * k))
    for k in (-1, 1):
        U = T @ rot('X', 90 * k)
        m.lathe([(.46, -.01), (.46, .075), (.43, .105), (.385, .105), (.365, .085)], q, 'gold', U)
        m.lathe([(.37, .07), (.33, .105), (.22, .14), (.1, .155), (0, .158)], q, 'glow', U)
        # A small gold star over the light.
        m.cyl(.075, .14, .178, 14 if D else 8, 'gold', .012, U)
        for i in range(12):
            rail(m, [U @ rot('Y', i * 30) @ Vector(v) for v in ((.12, .156, 0), (.21, .147, 0), (.31, .116, 0))],
                 [.03, .024, .008], .014, 'gold', across=(U @ rot('Y', i * 30)).to_3x3() @ Vector((0, 0, 1)), cut=.004)


# ---- the steering oar
def barque_oar(m, d, D):
    """The foot is over the origin's front end. The blade trails behind it and hangs below the deck."""
    s, n = (2, 12) if D else (1, 6)
    z0 = -(d['d'] / 2 - 1) * STUD
    T = at(0, 0, z0)
    w = STUD / 2 - G
    m.box(-w, w, 0, PLATE, -STUD + G, STUD - G, hollow=.09 if D else 0, seg=s, matrix=T)
    m.lathe([(0, .004), (STUD * .19, .004), (STUD * .19, .09)], 8, matrix=T)
    m.box(-.12, .12, PLATE - .01, .2, -.2, .2, 'gold', .014, seg=s, matrix=T)
    m.lathe([(.09, .19), (.1, .28), (.07, .56), (.075, .75), (0, .75)], n, 'plastic', T)
    for y in (.3, .57):
        m.cyl(.105 if y < .4 else .088, y, y + .05, n, 'gold', .01, T)
    # The fork, with a pin through the shaft.
    for k in (-1, 1):
        m.box(k * .078 - .02, k * .078 + .02, .69, 1.01, -.06, .06, 'gold', .012, seg=s, matrix=T)
    m.box(-.09, .09, .67, .74, -.07, .07, 'gold', .012, seg=s, matrix=T)
    lean = OAR
    S = at(0, .91, z0) @ rot('X', lean)
    m.cyl(.045, -.115, .115, n, 'enamel', .01, S @ rot('Z', 90))
    # From here the shaft runs along +z, down to the blade.
    long = 2.85
    m.cyl(.042, -.62, long - .5, n, 'plastic', .01, S @ rot('X', 90))
    for z, r in ((-.42, .056), (.3, .056), (.62, .056), (1.55, .058)):
        m.cyl(r, z, z + .07, n, 'gold', .01, S @ rot('X', 90))
        if D:
            m.cyl(r - .004, z + .07, z + .17, n, 'enamel', .006, S @ rot('X', 90))
    m.ball(.075, 'gold', S @ at(0, 0, -.66), n, 6 if D else 4)
    # The blade: a long leaf, broad at the end, edged in gold with colored bands.
    leaf = [(1.65, .045), (1.83, .13), (2.13, .23), (2.48, .29), (2.73, .27), (long, .15)]
    outline = lambda g: [(z + (g if i == 0 else -g if i == len(leaf) - 1 else 0), max(.012, y - g)) for i, (z, y) in enumerate(leaf)]
    both = lambda o: o + [(z, -y) for z, y in reversed(o)]
    m.prism(both(outline(0)), -.026, .026, 'gold', .01 if D else 0, seg=s, matrix=S)
    m.prism(both(outline(.03)), -.036, .036, 'plastic', .006 if D else 0, seg=1, matrix=S)
    for z, y0, y1, mat in ((2.01, .13, .15, 'enamel'), (2.15, .17, .185, 'panel'), (2.63, .235, .235, 'enamel')):
        m.prism([(z, -y0), (z + .1, -y1), (z + .1, y1), (z, y0)], -.041, .041, mat, .004 if D else 0, seg=1, matrix=S)
    for k in (-1, 1):
        U = S @ at(k * .034, 0, 2.43) @ rot('Z', -90 * k)
        m.cyl(.1, 0, .014, 18 if D else 8, 'gold', .005, U)
        m.cyl(.07, .01, .02, 18 if D else 8, 'enamel', .003, U)
        m.cyl(.035, .016, .03, 12 if D else 6, 'glow', .006, U)


OAR = 15


# ---- the lantern and the gunwale
def sun_lantern(m, d, D):
    s, n = (2, 16) if D else (1, 7)
    w = STUD / 2 - G
    top = d['h'] * PLATE
    m.box(-w, w, 0, PLATE, -w, w, hollow=.09 if D else 0, seg=s)
    m.box(-.13, .13, PLATE - .01, .175, -.13, .13, 'gold', .012, seg=s)
    m.lathe([(.1, .17), (.075, .22), (.05, .3), (.055, .36), (.13, .43), (.15, .47), (0, .47)], n, 'plastic', None)
    m.cyl(.066, .27, .31, n, 'gold', .01)
    m.cyl(.16, .45, .49, n, 'gold', .012)
    m.lathe([(.07, .48), (.112, .54), (.122, .63), (.112, .72), (.07, .78)], n, 'glow')
    for i in range(6 if D else 4):
        R = rot('Y', i * 360 / (6 if D else 4))
        rail(m, [R @ Vector(p) for p in ((.12, .48, 0), (.146, .56, 0), (.152, .63, 0), (.146, .7, 0), (.12, .78, 0))],
             .026, .02, 'gold', across=R.to_3x3() @ Vector((0, 0, 1)), cut=.005)
    m.cyl(.155, .77, .8, n, 'gold', .01)
    m.lathe([(.172, .795), (.165, .825), (.1, .87), (.06, .93), (0, .94)], n, 'plastic')
    m.lathe([(.05, .92), (.03, .945), (.045, top - .012), (.02, top), (0, top)], n, 'gold')


def barque_rail(m, d, D):
    """A low gunwale whose ends curl down to the deck."""
    l, w, s = d['d'] * STUD / 2 - G, STUD / 2 - G, 2 if D else 1
    m.box(-w, w, 0, PLATE, -l, l, hollow=.09 if D else 0, seg=s)
    if D:
        for i in range(d['d'] - 1):
            m.lathe([(0, .004), (STUD * .19, .004), (STUD * .19, .09)], 8, matrix=at(0, 0, (i - (d['d'] - 2) / 2) * STUD))
    m.box(-.1, .1, PLATE - .01, .4, -l + .34, l - .34, 'enamel', .012, seg=s)
    count = d['d'] - 2
    # A piece with something of its own in the middle keeps only some of the panels.
    for i in d.get('bays') or range(count):
        z = (i - (count - 1) / 2) * STUD
        m.box(-.115, .115, PLATE, .41, z - .155, z - .115, 'gold', .006, seg=1)
        m.box(-.115, .115, PLATE, .41, z + .115, z + .155, 'gold', .006, seg=1)
        for k in (-1, 1):
            T = at(k * .099, .27, z) @ rot('Y', 90 * k)
            flat(m, [(0, -.1), (.07, 0), (0, .1), (-.07, 0)], -.004, .014, 'panel', .004, T)
            flat(m, [(0, -.05), (.035, 0), (0, .05), (-.035, 0)], .004, .024, 'gold', .004, T)
    n = 7 if D else 4
    path = []
    for k in (-1, 1):
        curl = [Vector((0, .14 + .3 * math.sin(a), k * (l - .37 + .33 * math.cos(a)))) for a in (i / n * math.pi / 2 for i in range(n + 1))]
        path += curl if k < 0 else curl[::-1]
    rail(m, path, .25, .075, 'plastic', cut=.016)
    rail(m, [p + Vector((0, .04, 0)) for p in path[1:-1]], .09, .025, 'gold', cut=.006)
    # Each curl is filled, with a gold sun on both sides.
    fan = [(0, 0)] + [(.3 * math.cos(a), .27 * math.sin(a)) for a in (i / n * math.pi / 2 for i in range(n + 1))]
    for k in (-1, 1):
        m.prism([(k * (l - .37 + z), .13 + y) for z, y in fan], -.075, .075, 'plastic', 0)
        for x in (-1, 1):
            T = at(x * .074, .235, k * (l - .26)) @ rot('Z', -90 * x)
            m.cyl(.07, 0, .02, 14 if D else 6, 'gold', .006, T)
            m.cyl(.04, .01, .028, 12 if D else 6, 'enamel', .004, T)


# ---- the hover pads
def hover(m, d, D):
    """A square deck with studs over a round, domed housing. The face underneath and the slot around it are `glow`."""
    w, h = d['w'] * STUD / 2 - G, d['h'] * PLATE
    big = d['w'] > 2
    s, n = (1, 32 if big else 24) if D else (1, 12)
    r, k = w * .985, 1.6 if big else 1
    m.box(-w, w, h - PLATE, h, -w, w, seg=s)
    m.box(-w + .02, w - .02, h - PLATE - .02 * k, h - PLATE + .01, -w + .02, w - .02, 'enamel', .006, seg=1)
    studs(m, d, 10 if D else 6)
    lip = .035 * k
    y1 = h - PLATE - .015 * k
    m.lathe([(r * .84, lip + .012), (r * .97, lip + .012), (r, lip + .03), (r * .985, lip + (y1 - lip) * .5), (r * .9, y1), (r * .5, y1)], n, 'plastic')
    m.lathe([(r * .86, lip * .3), (r * .955, lip * .3), (r * .965, lip * .6), (r * .965, lip + .02), (r * .8, lip + .02)], n, 'glow')
    m.lathe([(r * .8, .004), (r * .985, 0), (r * 1.0, .006), (r * .985, lip * .42), (r * .8, lip * .42)], n, 'gold')
    m.lathe([(r * .88, y1 - .035 * k), (r * .955, y1 - .035 * k), (r * .955, y1 - .012 * k), (r * .88, y1 - .012 * k)], n, 'gold')
    # Eight gold clasps around the housing, and feet at the corners of the deck.
    for i in range(8 if D else 4):
        T = rot('Y', i * 45 + 22.5 if D else i * 90 + 45)
        m.box(-.035 * k, .035 * k, lip * .2, y1, r * .93, r * 1.012, 'gold', .008, seg=1, matrix=T)
    for i in range(4):
        T = rot('Y', i * 90 + 45)
        m.box(-.05 * k, .05 * k, lip + .02, h - PLATE, r * .9, w * 1.26, 'plastic', .012, seg=1, matrix=T)
    # The emitter: a dark dish, a bright ring and heart, with vanes across.
    m.lathe([(0, .03), (r * .82, .03), (r * .82, .02)], n, 'dark')
    m.lathe([(r * .5, .012), (r * .78, .012), (r * .78, .034)], n, 'glow')
    m.lathe([(r * .5, .034), (r * .5, .012)], n, 'glow')
    m.lathe([(0, .01), (r * .3, .01), (r * .32, .034)], n, 'glow')
    m.lathe([(r * .36, .032), (r * .37, .006), (r * .45, .006), (r * .46, .032)], n, 'gold')
    for i in range(12 if D else 6):
        T = rot('Y', i * (30 if D else 60))
        m.box(-.011 * k, .011 * k, .003, .03, r * .44, r * .84, 'dark', .003 if D else 0, seg=1, matrix=T)
