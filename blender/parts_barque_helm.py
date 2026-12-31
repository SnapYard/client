"""What drives the sun barge: the pilot's throne with its helm, the lotus drives, and what they are built into.

The game works these the way it works the plain ones. Hands hold a rim of radius p.r at (0, p.y, p.z), raked by p.tilt,
and that mesh turns about its hub; see src/render/figure.ts. Flames start .33 above the foot and .72 behind the middle,
both times p.scale; see src/game/show.ts. The solid shapes are in src/core/catalog/barque.ts.
"""
from parts_barque import flat, petals, rail
from parts_barque_deck import barque_rail, ring
from parts_barque_dress import lozenges, sun_inlay
from parts_barque_trim import lighten
from parts_shared import *
from mold import shell as skin


# ---- the throne
HALO = 1.09


def arm_rest(m, x, D):
    """A side of the throne: a panel under a rest that rolls over into a scroll at the front."""
    k = 1 if x > 0 else -1
    s = 2 if D else 1
    m.box(x - .032, x + .032, .1, .34, -.2, .22, 'plastic', .012, seg=s)
    out = at(x + k * .032, 0, 0) @ rot('Y', 90)
    for i, z in enumerate((-.13, -.02, .09)):
        if not D and i != 1:
            continue
        w = .045 if D else .13
        flat(m, [(-z - w, .15), (-z + w, .15), (-z + w, .29), (-z - w, .29)], -.004, .006, 'enamel', .004 if D else 0, out)
        if D:
            flat(m, [(-z, .18), (-z + .024, .22), (-z, .26), (-z - .024, .22)], -.004, .012, 'gold', .003, out)
    n = 10 if D else 5
    scroll = [Vector((x, .315 + .052 * math.cos(a), -.2 - .052 * math.sin(a))) for a in (i / n * math.pi * 1.35 for i in range(n + 1))]
    rail(m, [Vector((x, .36, .24)), Vector((x, .365, .02)), *scroll], .084, .036, 'gold', cut=.008)
    m.cyl(.034, -.046, .046, 14 if D else 7, 'enamel', .006, at(x, .315, -.2) @ rot('Z', 90))
    if D:
        m.cyl(.018, -.052, .052, 10, 'gold', .005, at(x, .315, -.2) @ rot('Z', 90))


def fan(m, T, y, D):
    """An open lotus in inlay, drawn flat on the back of the throne: tall petals about a gold heart."""
    leaves = ((-64, .2, 'panel'), (64, .2, 'panel'), (-38, .27, 'gold'), (38, .27, 'gold'), (-19, .3, 'panel'), (19, .3, 'panel'), (0, .36, 'gold'))
    for i, (a, long, mat) in enumerate(leaves if D else leaves[2:]):
        w = long * .15
        P = T @ at(0, y, 0) @ rot('Z', a)
        flat(m, [(-w * .4, .05), (-w, long * .55), (-w * .55, long * .84), (0, long), (w * .55, long * .84), (w, long * .55), (w * .4, .05)],
             -.004, .012 + .0012 * i, mat, .004 if D else 0, P)
    m.cyl(.062, -.004, .026, 16 if D else 8, 'gold', .007, T @ at(0, y, 0) @ rot('X', 90))
    m.cyl(.036, .02, .034, 14 if D else 7, 'enamel', .005, T @ at(0, y, 0) @ rot('X', 90))


def barque_throne(m, d, D):
    w = STUD - G
    s, n = (1, 18) if D else (1, 10)
    # A stepped plinth.
    m.box(-w, w, 0, .09, -w, w, hollow=.07 if D else 0, seg=s)
    if D:
        m.tube(STUD * .407, STUD * .3, .004, .07, 10)
    m.box(-w + .02, w - .02, .085, .115, -w + .04, w - .02, 'gold', .008, seg=1)
    m.box(-.255, .255, .11, .2, -.25, .22, 'enamel', .032, seg=3 if D else 1)
    if D:
        for x in (-.14, 0, .14):
            m.box(x - .05, x + .05, .122, .163, -.262, -.2, 'panel', .006, seg=1)
            m.box(x - .02, x + .02, .128, .157, -.27, -.2, 'gold', .005, seg=1)
    for x in (-.297, .297):
        arm_rest(m, x, D)
    # The back narrows upwards in steps, and opens into a ring behind the head.
    outline = [(-.335, .1), (.335, .1), (.335, .42), (.3, .47), (.3, .68), (.255, .74), (.255, .87), (-.255, .87), (-.255, .74), (-.3, .68), (-.3, .47), (-.335, .42)]
    flat(m, outline, .215, .3, 'plastic', .014 if D else 0, seg=s)
    flat(m, [(-.23, .19), (.23, .19), (.23, .66), (.17, .76), (-.17, .76), (-.23, .66)], .185, .22, 'enamel', .018 if D else 0, seg=s)
    for y in (.3, .42, .54, .66) if D else ():
        m.box(-.19, .19, y - .045, y + .045, .175, .2, 'enamel', .015, seg=2)
        m.box(-.2, .2, y + .052, y + .062, .172, .2, 'gold', .003, seg=1)
    # What a camera behind sees: a lotus on a dark panel, in a gold frame.
    B = at(0, 0, .3)
    frame = [(-.27, .13), (.27, .13), (.27, .44), (.235, .5), (.235, .69), (.19, .75), (.19, .82), (-.19, .82), (-.19, .75), (-.235, .69), (-.235, .5), (-.27, .44)]
    flat(m, frame, -.004, .01, 'gold', .004 if D else 0, B)
    flat(m, [(x * .915, .47 + (y - .47) * .93) for x, y in frame], -.004, .015, 'enamel', .003 if D else 0, B)
    fan(m, B @ at(0, 0, .012), .36, D)
    if D:
        for x in (-.18, -.06, .06, .18):
            flat(m, [(x - .042, .18), (x, .21), (x + .042, .18), (x, .15)], 0, .024, 'panel' if abs(x) > .1 else 'gold', .003, B)
    H = at(0, HALO, .257)
    for x in (-.278, .278):
        # A bud on each shoulder of the back.
        m.cyl(.034, .675, .7, 12 if D else 6, 'gold', .006, at(x, 0, .257))
        m.lathe([(.022, .695), (.036, .735), (.033, .78), (.016, .83), (0, .85)], 12 if D else 6, 'enamel', at(x, 0, .257))
        if D:
            petals(m, at(x, .695, .257), .024, D, ('gold',), 6, .02, .075, .017)
    ring(m, .195, .272, -.032, .032, 16, ('plastic', 'enamel', 'plastic', 'panel'), H, .006 if D else 0)
    for r in (.197, .272):
        for z in (-.028, .028) if D else (0,):
            m.torus(r, .0125 if D else .03, 28 if D else 14, 5 if D else 4, 'gold', H @ at(0, 0, z) @ rot('X', 90))
    # Rays over the top half, the tallest in the middle.
    for i in range(13):
        a = i * 15
        tall = i % 2 == 0
        r1 = min((.36 + .085 * math.sin(math.radians(a)) ** 2) if tall else .33 + .03 * math.sin(math.radians(a)), .34 / max(.2, abs(math.cos(math.radians(a)))))
        b = .03 if tall else .019
        flat(m, [(.27, -b), (r1 - .035, -b * .7), (r1, 0), (r1 - .035, b * .7), (.27, b)], -.018, .018, 'gold' if tall else 'plastic', .005 if D else 0, H @ rot('Z', a))
    # A light in the crown and the post of the helm.
    m.cyl(.032, -.042, .042, 12 if D else 6, 'glow', .008, H @ at(0, .2345, 0) @ rot('X', 90))
    p = d['p']
    T = at(0, p['y'], p['z']) @ rot('X', p['tilt'])
    foot, top = Vector((0, .09, -w + .05)), T @ Vector((0, -.05, 0))
    m.box(-.07, .07, .085, .13, -w + .005, -w + .1, 'gold', .012, seg=s)
    m.rod(foot, top, .021, 'plastic', 12 if D else 6)
    along = top - foot
    for f in (.2, .62, .93) if D else (.93,):
        m.rod(foot + along * (f - .035), foot + along * (f + .035), .028, 'gold', 12 if D else 6)


def helm(d, D):
    """The wheel of a ship: a rim with inlays, and eight spokes that pass through it to a grip each.
    The figure's hands close on the rim to the left and right, so no spoke is there."""
    p, m = d['p'], Mesh()
    r = p['r']
    T = at(0, p['y'], p['z']) @ rot('X', p['tilt'])
    n = 40 if D else 16
    m.lathe([(r - .017, -.012), (r - .009, -.018), (r + .009, -.018), (r + .017, -.012), (r + .017, .012), (r + .009, .018), (r - .009, .018), (r - .017, .012), (r - .017, -.012)],
            n, 'plastic', T)
    m.torus(r - .017, .007, n, 6 if D else 4, 'gold', T)
    m.cyl(.05, -.05, .016, 20 if D else 8, 'gold', .01 if D else 0, T)
    m.cyl(.034, .012, .024, 18 if D else 8, 'enamel', .004 if D else 0, T)
    m.cyl(.017, .02, .033, 12 if D else 6, 'glow', .005 if D else 0, T)
    for i in range(8):
        R = T @ rot('Y', i * 45 + 22.5)
        m.box(.04, r - .012, -.0085, .0085, -.0085, .0085, 'gold', .003 if D else 0, seg=1, matrix=R)
        if not D:
            m.box(r, r + .056, -.01, .01, -.01, .01, 'gold', 0, matrix=R)
            continue
        m.lathe([(.013, r - .02), (.0145, r + .019), (.008, r + .024), (.0115, r + .036), (.0125, r + .046), (.008, r + .056), (0, r + .058)],
                8, 'gold', R @ rot('Z', -90))
        m.lathe([(.013, .068), (.0145, .078), (.013, .088)], 8, 'panel', R @ rot('Z', -90))
    # One grip is marked, so that the turn of the wheel can be read.
    m.ball(.016, 'panel', T @ at(0, .017, -r), 12 if D else 6, 6 if D else 4)
    return m


# ---- the drives
def bell(m, T, k, D):
    """Eight broad gold petals that make the bell, and dark ones that clasp the foot of it."""
    broad = ((.40, .168), (.45, .2), (.51, .228), (.57, .252), (.63, .282), (.672, .312))
    clasp = ((.385, .196), (.43, .212), (.48, .236), (.53, .26), (.565, .286))
    if not D:
        m.lathe([(r * k, z * k) for z, r in broad[1::2]], 10, 'gold', T)
        m.lathe([(r * k, z * k) for z, r in clasp[::2]], 8, 'enamel', T)
        return
    count = 8
    for line, turn, wide, mat, thick in ((broad, 0, 1.03, 'gold', .02), (clasp, 22.5, .74, 'enamel', .016)):
        for i in range(count):
            rings = []
            for j, (z, r) in enumerate(line):
                f = j / (len(line) - 1)
                half = math.pi / count * wide * (1 if f < .55 else 1 - .93 * ((f - .55) / .45) ** 1.7)
                across = (-1, -.5, 0, .5, 1) if D and k == 1 and mat == 'gold' else (-1, 0, 1)
                dots = [((r + o + .014 * (1 - c * c)) * k, half * c) for o, cs in ((0, across), (-thick, across[::-1])) for c in cs]
                rings.append([(q * math.cos(h), z * k, q * math.sin(h)) for q, h in dots])
            R = T @ rot('Y', i * 360 / count + turn)
            skin(m, rings, mat, R)
            if D and k == 1 and mat == 'enamel':
                # A bead at the tip of each clasp.
                z, r = line[-1]
                m.ball(.017 * k, 'panel', R @ at((r + .004) * k, z * k, 0), 6, 4)


def throat(m, T, k, n, D, wide=1):
    """The flower, and the fire inside: a deep glowing cup, a gold ring, and a pointed heart. A `wide` cup shows more of the fire."""
    P = lambda pts: [(r * k, y * k) for r, y in pts]
    bell(m, T, k, D)
    m.lathe(P([(.285, .655), (.262, .63), (.215, .54), (.17, .47), (.15, .455)]), n, 'gold', T)
    m.lathe(P([(.228 * wide, .575 + .04 * (wide - 1) / .15), (.19 * wide, .5), (.14 * wide, .46), (0, .45)]), n, 'glow', T)
    m.torus(.232 * wide * k, .013 * k, n, 6 if D else 4, 'enamel' if wide == 1 else 'gold', T @ at(0, (.577 + .04 * (wide - 1) / .15) * k, 0))
    m.lathe(P([(.075, .45), (.078, .49), (.05, .56), (.018, .62), (0, .635)]), 16 if D else 7, 'gold', T)
    for i in range(8):
        m.box(.07 * k, .2 * k, .474 * k, .492 * k, -.009 * k, .009 * k, 'gold', .003 * k, seg=1, matrix=T @ rot('Y', i * 45 + 22.5))


def sun_drive(m, d, D):
    """A closed lotus bud ahead, a banded barrel, and an open flower that the fire leaves by."""
    k = (d.get('p') or {}).get('scale', 1)
    n, s = ((24, 2) if k == 1 else (18, 1)) if D else (12, 1)
    P = lambda pts: [(r * k, y * k) for r, y in pts]
    T = at(0, .33 * k, 0) @ rot('X', 90)
    # A stepped foot, and a cradle that curls up around the barrel.
    m.box(-.31 * k, .31 * k, 0, .07 * k, -.66 * k, .5 * k, bevel=.012 * k, seg=s)
    m.box(-.25 * k, .25 * k, .065 * k, .1 * k, -.58 * k, .42 * k, 'gold', .008 * k, seg=1)
    for z in (-.3, .26):
        for side in (-1, 1):
            c = 6 if D else 3
            path = [Vector((side * .283 * k * math.sin(a), .33 * k - .283 * k * math.cos(a), z * k)) for a in (math.radians(8 + i * 92 / c) for i in range(c + 1))]
            rail(m, path, .085 * k, [(.055 - .03 * i / c) * k for i in range(c + 1)], 'plastic', across=(0, 0, 1), cut=.01 * k)
            m.ball(.026 * k, 'gold', at(side * .287 * k, .352 * k, z * k), 8 if D else 6, 4)
    # The barrel, with a dark band of inlays between gold hoops.
    m.lathe(P([(0, -.44), (.16, -.44), (.215, -.38), (.248, -.28), (.258, -.1), (.258, .16), (.244, .28), (.2, .36), (.165, .41), (0, .41)]), n, 'plastic', T)
    m.lathe(P([(.25, -.12), (.267, -.115), (.267, .115), (.25, .12)]), n, 'enamel', T)
    for y in (-.135, .135, .335):
        r = .264 if y < .3 else .216
        m.lathe(P([(r - .02, y - .026), (r + .006, y - .022), (r + .012, y), (r + .006, y + .022), (r - .02, y + .026)]), n, 'gold', T)
    for i in range(10):
        R = T @ rot('Y', i * 36 + 18) @ at(.265 * k, 0, 0) @ rot('Y', 90)
        flat(m, P([(0, -.085), (.048, 0), (0, .085), (-.048, 0)]), -.006 * k, .009 * k, 'panel', .003 * k, R)
        flat(m, P([(0, -.045), (.025, 0), (0, .045), (-.025, 0)]), 0, .016 * k, 'gold', .003 * k, R)
    # The bud: petals that close on a point of light.
    m.lathe(P([(0, -.655), (.05, -.64), (.115, -.575), (.155, -.5), (.165, -.43), (0, -.43)]), n, 'enamel', T)
    F = T @ at(0, -.36 * k, 0) @ rot('X', 180)
    count = 8
    for i in range(count):
        R = F @ rot('Y', i * 360 / count)
        rings = []
        for f, r, y in ((0, .222, 0), (.3, .218, .08), (.6, .172, .175), (.85, .105, .245), (1, .062, .278)):
            half = math.pi / count * (1.0 if f < .5 else 1 - .9 * ((f - .5) / .5) ** 1.5)
            rings.append([(q * k * math.cos(half * c) + b * k, y * k, q * k * math.sin(half * c)) for q, c, b in
                          ((r, -1, 0), (r, 0, .012), (r, 1, 0), (r - .03, 1, 0), (r - .03, 0, 0), (r - .03, -1, 0))])
        skin(m, [x[::-1] for x in rings], ('plastic', 'gold')[i % 2], R)
    m.lathe(P([(.222, -.375), (.236, -.36), (.236, -.33), (.222, -.315)]), n, 'gold', T)
    m.ball(.045 * k, 'glow', T @ at(0, -.655 * k, 0), 12 if D else 6, 6 if D else 4)
    throat(m, T, k, n, D)


# ---- the outrigger that carries a drive
def barque_outrigger(m, d, D):
    """The foot stands on the deck inside the bulwark, and two ribs cross over it and curl around the drive outside.
    Both ends are alike, so the same piece turned about serves the other side."""
    s, n = (2, 14) if D else (1, 6)
    X = 1.5 * STUD
    l = 2 * STUD - G
    foot, deck = 5 * PLATE, 6 * PLATE
    # The foot, planked like the deck, with room between the ribs.
    x0, x1 = -2.5 * STUD + G, -.5 * STUD - G
    m.box(x0, x1, foot, deck - .035, -l, l, 'plastic', .006, hollow=.08 if D else 0, seg=1)
    m.box(x0, x1, deck - .04, deck - .012, -l, l, 'gold', .004 if D else 0, seg=1)
    m.box(x0 + .035, x1 - .035, deck - .03, deck - .004, -l + .035, l - .035, 'enamel', 0)
    m.box(x0 + .055, x1 - .055, deck - .03, deck - .001, -l + .055, l - .055, 'gold', 0)
    m.box(x0 + .067, x1 - .067, deck - .03, deck + .002, -l + .067, l - .067, 'enamel', 0)
    c = (x0 + x1) / 2
    sun_inlay(m, at(c, deck, 0), .27, D)
    for k in (-1, 1):
        for x, z, a, b in ((c - .14, k * .48, .13, .075), (c - .24, k * .27, .06, .04), (c + .2, k * .27, .06, .04)):
            lozenges(m, x, z, deck + .001, D, a, b)
    studs(m, dict(d, connectors=[c for c in d['connectors'] if c['pos'][1] > .5]), stud_seg(d, D))
    # The pod under the drive: a small hull of its own, pointed at both ends.
    ends = ((-1, .62, .1), (-.95, .94, .06), (-.82, .97, .025), (-.5, 1, 0), (.5, 1, 0), (.82, .97, .025), (.95, .94, .06), (1, .62, .1))
    wide = STUD - .02
    top = 2 * PLATE

    def hull(grow, y0, y1, mat, low=1):
        rings = []
        for f, w, rise in ends if D else (ends[0], ends[2], ends[5], ends[7]):
            hw, z = wide * w + (grow if abs(f) < 1 else 0), (l - .004) * f
            b = y0 + rise * low
            k = min(.6, .35 + .25 * w)
            if low:
                rings.append([(X - hw, y1, z), (X - hw * .97, (b + y1) / 2, z), (X - hw * k, b + .02, z), (X, b, z), (X + hw * k, b + .02, z), (X + hw * .97, (b + y1) / 2, z), (X + hw, y1, z)])
            else:
                rings.append([(X - hw, y0, z), (X + hw, y0, z), (X + hw, y1, z), (X - hw, y1, z)])
        skin(m, rings, mat)
    hull(0, 0, top - .075, 'plastic')
    hull(.004, top - .085, top - .03, 'enamel', 0)
    hull(.01, top - .095, top - .08, 'gold', 0)
    hull(.012, top - .034, top - .012, 'gold', 0)
    m.box(X - .31, X + .31, top - .06, top, -l + .05, l - .05, 'plastic', .008 if D else 0, seg=1)
    for z in (-1.5, -.5, .5, 1.5):
        for x in (1, 2):
            m.stud(x * STUD, top, z * STUD, 12 if D else 6)
    if D:
        for i in range(7):
            z = (i - 3) * .155
            F = at(X + wide - .002, 0, z) @ rot('Y', 90)
            if abs(i - 3) < 3:
                flat(m, [(-.045, top - .057), (0, top - .08), (.045, top - .057), (0, top - .034)], 0, .012, 'panel' if i % 2 else 'gold', 0, F)
    # The ribs. Each starts in a scroll on the foot, passes over the bulwark and closes on the drive.
    Y, R = top + .33, .325
    k = 14 if D else 9
    for z in (-.4, .4):
        turn = [(X + R * math.cos(a), Y + R * math.sin(a)) for a in (math.radians(112 - i * 178 / k) for i in range(k + 1))]
        path = [(-.115, deck - .01), (-.112, deck + .03), (-.08, deck + .062), (.0, deck + .078), (.13, deck + .083), (.27, deck + .092), *turn]
        q = len(path)
        tall = [.05 + .012 * math.sin(i / q * math.pi) for i in range(q)]
        for i in range(k // 2, k + 1):
            tall[q - 1 - k + i] = .034
        rail(m, [Vector((x, y, z)) for x, y in path], .1, [min(v, .04) if i > 5 else v for i, v in enumerate(tall)], 'plastic', across=(0, 0, 1), cut=.01)
        outer = [Vector((x, y, z)) + Vector((x - X, y - Y, 0)).normalized() * .017 if i > 5 else Vector((x, y + .026, z)) for i, (x, y) in enumerate(path)]
        rail(m, outer[1:], .045, .018, 'gold', across=(0, 0, 1), cut=.005)
        # The scroll at its foot, and studs of gold where it is strapped.
        m.cyl(.05, z - .056, z + .056, n, 'gold', .008, at(-.118, deck + .04, 0) @ rot('X', 90))
        m.cyl(.026, z - .064, z + .064, n, 'enamel', .005, at(-.118, deck + .04, 0) @ rot('X', 90))
        m.box(-.168, -.07, deck - .005, deck + .018, z - .066, z + .066, 'gold', .006, seg=1)
        # A post between the pod and the rib on the side of the hull.
        m.box(X - .3475, X - .318, top - .06, deck + .07, z - .04, z + .04, 'plastic', .006 if D else 0, seg=1)
        m.box(X - .3475, X - .314, .52, .6, z - .05, z + .05, 'gold', .006 if D else 0, seg=1)
        # A clasp over the crown.
        T = at(X, Y + R, z)
        m.cyl(.052, -.012, .03, 16 if D else 7, 'gold', .008, T)
        m.cyl(.03, .02, .038, 12 if D else 6, 'glow', .006, T)
        # And a boss where the rib meets the pod.
        m.cyl(.03, 0, .02, 10 if D else 6, 'gold', .006, at(X + .322, top + .06, z) @ rot('Z', -90))
    # A tread between the ribs, over the bulwark.
    for i in range(4):
        x = -.045 + i * .068
        m.box(x - .03, x + .03, deck + .04, deck + .066, -.36, .36, 'plastic', .005 if D else 0, seg=1)
    # A beam along the inside joins both ribs.
    m.box(-.15, -.09, deck - .005, deck + .045, -.36, .36, 'enamel', .01 if D else 0, seg=1)


# ---- a drive built into the rail
class Turned(Mesh):
    """Draws into another mesh, turned."""

    def __init__(self, m, T):
        self.m, self.T = m, T
        lighten(self, m.near)

    def add(self, part, mat='plastic', matrix=None, smooth=True):
        self.m.add(part, mat, self.T if matrix is None else self.T @ matrix, smooth)


def barque_side_drive(m, d, D):
    """A section of the rail, along x, with a lotus nozzle that fires out of its face, along +z."""
    k = d['p']['scale']
    n, s = (18, 1) if D else (12, 1)
    long = d['w'] * STUD / 2
    barque_rail(Turned(m, rot('Y', -90)), dict(d, d=d['w'], bays=(0, d['w'] - 3)), D)
    y = .33 * k
    T = at(0, y, 0) @ rot('X', 90)
    P = lambda pts: [(r * k, z * k) for r, z in pts]
    # A housing that swells out of the panel on both sides.
    for z, deep, mat in ((0, .118, 'plastic'),):
        flat(m, [(-.27, .13), (.27, .13), (.25, .3), (.17, .4), (-.17, .4), (-.25, .3)], -deep, deep, mat, .014 if D else 0, seg=s)
    for side in (-1, 1):
        F = at(0, 0, side * .118) @ rot('Y', 0 if side > 0 else 180)
        arch = [Vector((x, h, 0)) for x, h in ((-.245, .15), (-.225, .285), (-.155, .375), (.155, .375), (.225, .285), (.245, .15))]
        rail(m, [F @ p for p in arch], .02, .024, 'gold', across=(0, 0, 1), cut=.004)
        for x in (-.185, .185):
            flat(m, [(x, .15), (x + .03, .2), (x, .25), (x - .03, .2)], -.004, .01, 'panel', .003, F)
            flat(m, [(x, .175), (x + .015, .2), (x, .225), (x - .015, .2)], 0, .017, 'gold', .003, F)
    # The barrel and its flower, the same as the drive's from there on.
    m.lathe(P([(0, .1), (.27, .1), (.285, .16), (.28, .3), (.23, .37), (.165, .41), (0, .41)]), n, 'plastic', T)
    m.lathe(P([(.27, .23), (.297, .24), (.3, .27), (.297, .3), (.265, .32)]), n, 'gold', T)
    # A lit seam behind the flower: it is a strong drive for its size.
    m.lathe(P([(.24, .325), (.285, .33), (.285, .36), (.23, .366)]), n, 'glow', T)
    m.lathe(P([(.22, .36), (.288, .362), (.288, .384), (.2, .39)]), n, 'gold', T)
    throat(m, T, k, n, D, 1.15)
    # On the deck's side, a closed bud with a light in it.
    U = at(0, .235, -.118) @ rot('X', -90)
    m.cyl(.1, -.01, .02, n, 'gold', .006, U)
    m.cyl(.078, .01, .03, n, 'enamel', .005, U)
    petals(m, U @ at(0, .02, 0), .03, False, ('gold', 'panel'), 8 if D else 6, .036, .03, .018)
    m.ball(.024, 'glow', U @ at(0, .034, 0), 10 if D else 6, 6 if D else 4)
