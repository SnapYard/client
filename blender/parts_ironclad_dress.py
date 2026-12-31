"""What drives, steers and dresses the forged flagship: screws, rudder, gunhouses, and the fittings of its decks.
The solid shapes are in src/core/catalog/ironclad.ts and ironclad-dress.ts.
"""
from parts_barque_dress import cloth
from parts_ironclad_hull import flame
from parts_ironclad_shapes import *


# ---- under the counter
def ironclad_screw(m, d, D):
    """A shaft in its bracket. The blades that turn are `screw_blades`."""
    top, p = d['h'] * PLATE, d['p']
    w, l = 1.5 * STUD - G, 2 * STUD - G
    s = 1
    m.box(-w, w, top - PLATE, top, -l, l, 'iron', .02 if D else 0, seg=s)
    y = p['y']
    n = 14 if D else 7
    # An A-bracket in front of the blades, and a streamlined pod that the shaft runs in.
    for k in (-1, 1):
        m.prism([(-.14, y), (.12, y), (.2, top - .1), (-.3, top - .1)], -.028, .028, 'plastic', .014 if D else 0, seg=1,
                matrix=at(k * .1, 0, 0) @ at(0, y, 0) @ rot('Z', -k * 14) @ at(0, -y, 0))
    T = at(0, y, 0) @ rot('X', 90)
    m.lathe([(0, -.66), (.06, -.62), (.115, -.5), (.135, -.3), (.135, .05), (.12, .28), (.1, .36), (0, .36)], n, 'plastic', T)
    for z in (-.32, .02, .24) if D else (0,):
        r = .14 if z < .2 else .128
        m.lathe([(r - .02, z - .035), (r + .012, z - .025), (r + .012, z + .025), (r - .02, z + .035)], n, 'gold', T)
    if D:
        rivets(m, [at(k * (w - .07), top - PLATE - .001, z) @ rot('X', 180) for k in (-1, 1) for z in (-l + .1, 0, l - .1)], .03, .02, 'gold')
    studs(m, d, 8 if D else 5)


def screw_blades(d, D):
    """Four broad blades of bronze, each twisted from its root to its tip."""
    m, p = Mesh(), d['p']
    T = at(0, p['y'], p['z']) @ rot('X', 90)
    m.lathe([(.1, -.13), (.105, -.06), (.1, .06), (.075, .14), (.035, .2), (0, .215)], 14 if D else 7, 'gold', T)
    R = p['r'] - .01
    for i in range(4):
        rings = []
        rows = ((.07, .07, 62), (.16, .13, 50), (.26, .175, 40), (.36, .18, 32), (.43, .13, 28), (R, .045, 26)) if D else ((.07, .07, 60), (.28, .17, 40), (R, .06, 26))
        for r, w, pitch in rows:
            a = math.radians(pitch)
            t = .02 * (1 - .7 * r / R)
            # A thin lens, swept back.
            sweep_ = .25 * (r / R) ** 2
            ring_ = []
            for u, o in ((-1, 0), (-.4, t), (.4, t), (1, 0), (.4, -t), (-.4, -t)):
                q = Vector((r, u * w * math.sin(a) + o * math.cos(a), u * w * math.cos(a) - o * math.sin(a)))
                ring_.append(rot('Y', math.degrees(sweep_)) @ q)
            rings.append(ring_)
        skin(m, rings, 'gold', T @ rot('Y', i * 90))
    return m


def ironclad_rudder(m, d, D):
    """The stock and its bearings. The blade that swings is `rudder_blade`."""
    top, z = d['h'] * PLATE, d['p']['z']
    m.box(-STUD / 2 + G, STUD / 2 - G, top - PLATE, top, -1.5 * STUD + G, 1.5 * STUD - G, 'iron', .02 if D else 0, seg=1)
    m.cyl(.1, top - .24, top - .1, 14 if D else 7, 'gold', .015 if D else 0, at(0, 0, z - .36))
    m.cyl(.05, .1, top - .1, 10 if D else 6, 'iron', .01 if D else 0, at(0, 0, z - .36))
    studs(m, d, 8 if D else 5)


def rudder_blade(d, D):
    m = Mesh()
    top, z = d['h'] * PLATE, d['p']['z']
    a, b = z - .42, 1.5 * STUD - .02
    out = [(a + .02, .06), (b - .2, .03), (b, .2), (b, .72), (b - .1, top - .3), (a, top - .25)]
    m.prism(out, -.05, .05, 'plastic', .024 if D else 0, seg=1)
    for y in (.2, .5, .8):
        m.box(-.064, .064, y - .035, y + .035, a - .02, b - .1, 'iron', .012 if D else 0, seg=1)
        m.cyl(.075, y - .05, y + .05, 10 if D else 6, 'gold', .01 if D else 0, at(0, 0, z - .36))
    if D:
        rivets(m, [at(s * .064, y, q) @ OUT['+x' if s > 0 else '-x'] for s in (-1, 1) for y in (.2, .5, .8) for q in (a + .2, a + .4, a + .6)], .017, .011, 'gold')
    return m


# ---- the gunhouse
def ironclad_turret(m, d, D):
    n = 40 if D else 16
    Z = 3 * STUD
    C = at(0, 0, Z)
    R = 3.42 * STUD
    # A ring of teeth on the deck that it seems to turn on, a barbette, and a house whose walls lean in to a domed roof.
    m.lathe([(R, 0), (R, .05), (R - .03, .07), (R - .12, .07)], n, 'iron', C)
    m.lathe([(R - .06, .06), (R - .06, .2), (R - .1, .22)], n, 'dark', C)
    if D:
        for i in range(40):
            m.box(R - .075, R - .02, .07, .19, -.035, .035, 'iron', .008, seg=1, matrix=C @ rot('Y', i * 9))
    m.lathe([(R - .1, .2), (R - .015, .215), (R - .005, .25), (R - .015, .29), (R - .08, .3)], n, 'gold', C)
    m.lathe([(R - .05, .29), (R - .075, .5), (R - .16, .745)], n, 'plastic', C)
    m.lathe([(R - .17, .72), (R - .12, .73), (R - .12, .765), (R - .17, .785)], n, 'gold', C)
    m.lathe([(R - .16, .77), (R - .24, .84), (R - .42, .91), (R - .7, .955), (.2, .975), (0, .975)], n, 'plastic', C)
    if D:
        heads = []
        for i in range(24):
            a = i * 15 + 7.5
            for r, y, lean in ((R - .052, .36, 82), (R - .13, .67, 72)):
                heads.append(C @ rot('Y', a) @ at(r, y, 0) @ rot('Z', -lean))
            if i % 2 == 0:
                heads.append(C @ rot('Y', a) @ at(R - .31, .875, 0) @ rot('Z', -18))
        rivets(m, heads, .021, .014, 'iron')
        # Seams of the wall, as straps.
        for a in (30, 0, -30, 180, 150, 210):
            m.box(-.25, .2, -.008, .018, -.035, .035, 'iron', .006, seg=1, matrix=C @ rot('Y', a) @ at(R - .1, .53, 0) @ rot('Z', -70 + 0) @ rot('Z', 0))
    # A glowing sight slit around the front, in a brass hood.
    F = C @ rot('Y', 90)  # +x now points forward
    for a in (-1, 1):
        S = F @ rot('Y', a * 42) @ at(R - .115, .6, 0) @ rot('Z', 18)
        m.box(-.03, .02, -.05, .05, -.16, .16, 'gold', .01 if D else 0, seg=1, matrix=S)
        m.box(.0, .026, -.022, .022, -.13, .13, 'ember', 0, matrix=S)
    # The face the guns come through, and the guns.
    m.box(-.62, .62, .3, .82, Z - R - .02, Z - R + .4, 'iron', .04 if D else 0, seg=2)
    m.box(-.64, .64, .26, .32, Z - R - .04, Z - R + .3, 'gold', .01 if D else 0, seg=1)
    if D:
        rivets(m, [at(x, y, Z - R - .02) @ OUT['-z'] for x in (-.56, 0, .56) for y in (.38, .56, .74)], .024, .015, 'gold')
    k = 18 if D else 8
    for s in (-1, 1):
        G_ = at(s * 1.05 * STUD, .57, Z - R + .05) @ rot('X', -88.5)
        m.lathe([(.2, .02), (.2, .1), (.17, .13)], k, 'gold', G_)
        far = Z - R + .05 + 4.85 * STUD
        m.lathe([(.16, .06), (.155, .42), (.128, .46), (.122, .95), (.1, .99), (.088, far - .22), (.115, far - .16), (.12, far - .06), (.105, far - .01), (.07, far), (.06, far - .12), (0, far - .14)], k, 'iron', G_)
        for y, r in ((.44, .155), (.97, .122)):
            m.lathe([(r - .02, y - .035), (r + .01, y - .025), (r + .01, y + .025), (r - .02, y + .035)], k, 'gold', G_)
        m.lathe([(.058, far - .11), (0, far - .1)], k, 'ember', G_)
    # On the roof: a hatch, two sighting hoods and a vent that glows.
    m.cyl(.26, .95, 1.0, 20 if D else 9, 'iron', .012 if D else 0, C @ at(0, 0, .3))
    m.cyl(.2, .99, 1.02, 20 if D else 9, 'gold', .008 if D else 0, C @ at(0, 0, .3))
    flame(m, C @ at(0, 1.022, .3) @ rot('X', -90), .13, D)
    for s in (-1, 1):
        m.lathe([(.12, 0), (.12, .08), (.09, .12), (0, .13)], 14 if D else 7, 'plastic', C @ at(s * .52, .9, -.38))
        m.box(-.08, .08, .03, .065, -.13, -.09, 'ember', 0, matrix=C @ at(s * .52, .9, -.38))
    if D:
        for i in range(4):
            m.rod(C @ Vector((-.16, .97, -.1 - .1 * i)), C @ Vector((.16, .97, -.1 - .1 * i)), .014, 'gold', 6)
        # Rungs up the back.
        for i in range(3):
            y = .38 + i * .13
            m.rod(C @ Vector((-.14, y, R - .02 - .05 * i)), C @ Vector((.14, y, R - .02 - .05 * i)), .015, 'gold', 6)


# ---- fittings
def ironclad_windlass(m, d, D):
    """Two gypsies on a shaft between iron cheeks, with the cable over them."""
    w, l = 2 * STUD - G, 1.5 * STUD - G
    n = 18 if D else 8
    m.box(-w, w, 0, .1, -l, l, 'plastic', .014 if D else 0, seg=1, hollow=.06 if D else 0)
    y, z = .37, .14
    for x in (-.62, 0, .62):
        m.prism([(z - .28, .09), (z + .28, .09), (z + .15, y + .1), (z + .06, y + .2), (z - .06, y + .2), (z - .15, y + .1)], x - .045, x + .045, 'iron', .014 if D else 0, seg=1)
        T = at(x, y, z) @ rot('Z', -90)
        m.cyl(.095, -.065, .065, n, 'gold', .01 if D else 0, T)
    T = at(0, y, z) @ rot('Z', -90)
    m.cyl(.05, -.66, .66, 10 if D else 6, 'iron', .01 if D else 0, T)
    for s in (-1, 1):
        S = at(s * .31, y, z) @ rot('Z', -90)
        m.lathe([(.05, -.21), (.21, -.2), (.21, -.165), (.14, -.12), (.13, 0), (.14, .12), (.21, .165), (.21, .2), (.05, .21)], n, 'plastic', S)
        # Cable: off the drum, along the deck and down a pipe.
        links = 13 if D else 0
        path = [Vector((s * .31, y - .16, z + .16)), Vector((s * .31, y + .02, z + .2)), Vector((s * .31, y + .17, z + .06)), Vector((s * .31, y + .16, z - .1)), Vector((s * .31, y - .02, z - .28)), Vector((s * .31, .15, z - .46)), Vector((s * .33, .13, -l + .06))]
        for i in range(links):
            f = i / (links - 1) * (len(path) - 1)
            k = min(int(f), len(path) - 2)
            p, q = path[k], path[k + 1]
            c = p.lerp(q, f - k)
            L = Matrix.Translation(c) @ Vector((0, 0, 1)).rotation_difference((q - p).normalized()).to_matrix().to_4x4() @ rot('Z', 90 * (i % 2))
            m.torus(.042, .0155, 8, 4, 'iron', L @ Matrix.Diagonal((.85, 1, 1.45, 1)))
        if not D:
            tuber(m, path, .035, 'iron', 4)
        m.cyl(.085, .09, .14, 12 if D else 6, 'gold', .01 if D else 0, at(s * .33, 0, -l + .11))
        # A warping head outside each cheek.
        O = at(s * .655, y, z) @ rot('Z', -90 * s)
        m.lathe([(.05, 0), (.12, .005), (.09, .02), (.03, .03)], 12 if D else 6, 'gold', O)
    # A big gear, and the brake wheel.
    if D:
        g = at(.12, y, z) @ rot('Z', -90)
        m.cyl(.23, -.025, .025, 24, 'iron', .005, g)
        for i in range(18):
            m.box(.215, .265, -.022, .022, -.02, .02, 'iron', 0, matrix=g @ rot('Y', i * 20))
        m.cyl(.14, -.032, .032, 16, 'gold', .005, g)
        rivets(m, [at(x, .1, q) for x in (-w + .08, w - .08) for q in (-l + .08, l - .08)], .028, .018, 'gold')


def ironclad_bollards(m, d, D):
    w, l = STUD / 2 - G, 1.5 * STUD - G
    n = 16 if D else 8
    m.box(-w, w, 0, .08, -l, l, 'plastic', .012 if D else 0, seg=1, hollow=.04 if D else 0)
    for s in (-1, 1):
        T = at(0, 0, s * .85 * STUD)
        m.lathe([(.125, .07), (.125, .1), (.1, .13), (.088, .2), (.092, .29), (.125, .33), (.132, .37), (.11, .41), (.06, .425), (0, .428)], n, 'iron', T)
        m.lathe([(.1, .285), (.118, .295), (.126, .322), (.11, .33)], n, 'gold', T)
        m.cyl(.055, .42, .44, n, 'gold', .006 if D else 0, T)
    m.rod((0, .2, -.85 * STUD), (0, .2, .85 * STUD), .03, 'gold', 8 if D else 4)
    if D:
        # A turn of rope around both.
        tuber(m, [Vector((.125 * math.sin(a * 1), .155, 0)) + Vector((0, 0, (.85 * STUD + .118) * math.cos(a))) for a in (i / 20 * math.tau for i in range(21))], .024, 'panel', 6)
        rivets(m, [at(x, .08, z) for x in (-w + .05, w - .05) for z in (-l + .06, 0, l - .06)], .018, .012, 'gold')


def ironclad_hatch(m, d, D):
    """A coaming with a grating over the stokehold. The fires show through it."""
    w, l = 2 * STUD - G, 1.5 * STUD - G
    m.box(-w, w, 0, .1, -l, l, 'plastic', .012 if D else 0, seg=1, hollow=.06 if D else 0)
    a, b, y = w - .06, l - .06, .235
    for s in (-1, 1):
        m.box(min(s * a, s * (a - .11)), max(s * a, s * (a - .11)), .09, y, -b, b, 'iron', .014 if D else 0, seg=1)
        m.box(-a + .1, a - .1, .09, y, min(s * b, s * (b - .11)), max(s * b, s * (b - .11)), 'iron', .014 if D else 0, seg=1)
        m.box(-a + .09, a - .09, y - .02, y + .012, min(s * (b - .1), s * (b - .13)), max(s * (b - .1), s * (b - .13)), 'gold', 0)
        m.box(min(s * (a - .1), s * (a - .13)), max(s * (a - .1), s * (a - .13)), y - .02, y + .012, -b + .1, b - .1, 'gold', 0)
    m.box(-a + .1, a - .1, .09, .15, -b + .1, b - .1, 'ember', 0)
    m.box(-.3, .3, .14, .156, -.18, .18, 'coals', 0)
    for i in range(9 if D else 5):
        x = ((i + .5) / (9 if D else 5) - .5) * 2 * (a - .13)
        m.box(x - .014, x + .014, .17, .22, -b + .12, b - .12, 'iron', 0)
    for z in (-.14, .14) if D else ():
        m.box(-a + .12, a - .12, .165, .212, z - .014, z + .014, 'iron', 0)
    if D:
        rivets(m, [at(s * (a - .055), y, z) for s in (-1, 1) for z in (-.36, -.12, .12, .36)] + [at(x, y, s * (b - .055)) for s in (-1, 1) for x in (-.36, -.12, .12, .36)], .02, .013, 'gold', domed=True)


def ironclad_lantern(m, d, D):
    n = 12 if D else 6
    w = STUD / 2 - G
    m.box(-w, w, 0, PLATE, -w, w, 'plastic', .012 if D else 0, seg=1, hollow=.09 if D else 0)
    m.lathe([(.13, .13), (.125, .165), (.07, .2), (.045, .28), (.045, .36), (.075, .41), (.125, .44), (.14, .47), (.14, .5), (0, .5)], n, 'iron')
    m.lathe([(.05, .29), (.066, .3), (.066, .33), (.05, .34)], n, 'gold')
    m.lathe([(.138, .47), (.152, .478), (.152, .502), (.13, .51)], n, 'gold')
    m.lathe([(.095, .5), (.118, .56), (.118, .7), (.095, .76)], n, 'ember')
    k = 6 if D else 3
    for i in range(k):
        R = rot('Y', i * 360 / k)
        m.box(.117, .138, .49, .775, -.012, .012, 'iron', .004 if D else 0, seg=1, matrix=R)
    if D:
        m.lathe([(.118, .62), (.14, .622), (.14, .642), (.118, .644)], n, 'iron')
    m.lathe([(.1, .755), (.165, .765), (.165, .785), (.12, .83), (.07, .865), (.06, .9), (.035, .92), (.045, .945), (.02, .965), (0, .97)], n, 'plastic')
    m.lathe([(.16, .758), (.172, .765), (.172, .782), (.158, .79)], n, 'gold')


def ironclad_cowl(m, d, D):
    """A ventilator that turns its trumpet to the wind, with the light of the stokehold in its mouth."""
    n = 16 if D else 8
    up = (d['h'] - 8) * PLATE  # a tall one has a longer neck
    k = 1.12 if up else 1
    m.cyl(.28, 0, .1, n, 'plastic', .012 if D else 0)
    m.lathe([(.235, .095), (.235, .13), (.17, .17), (.165, .2)], n, 'gold')
    pts = [(0, .15, 0), (0, .5 + up * .9, 0), (0, .66 + up, -.01), (0, .79 + up, -.055), (0, .86 + up, -.14), (0, .875 + up, -.22)]
    sweep(m, [(*p, r) for p, r in zip(pts, (.155, .15, .155, .175, .215 * k, .25 * k))], 'plastic', seg=n)
    if up:
        for y in (.75, 1.1) if D else (.9,):
            m.lathe([(.15, y), (.172, y + .01), (.172, y + .045), (.15, y + .055)], n, 'gold')
    T = at(0, .877 + up, -.22) @ rot('X', -79.4) @ Matrix.Diagonal((k, 1, k, 1))
    m.lathe([(.235, -.02), (.262, -.015), (.275, .01), (.262, .035), (.235, .035), (.215, .0)], n, 'gold', T)
    m.lathe([(.225, .024), (0, .03)], n, 'ember', T)
    if D:
        for a in (0, 60, 120):
            m.box(-.225, .225, .026, .044, -.012, .012, 'iron', 0, matrix=T @ rot('Y', a))
        m.lathe([(.15, .4), (.166, .41), (.166, .45), (.15, .46)], n, 'gold')
        rivets(m, [rot('Y', i * 60) @ at(.255, .1, 0) for i in range(6)], .018, .012, 'iron')


# ---- the ensign
FRONT = -1.5 * STUD
FLY, HOIST = 1.06, .74
CLOTH = 2.32  # the height of its middle


def ensign(u, v):
    """The cloth, streaming aft in a long swallowtail. `u` runs from the staff, `v` from the lower edge up."""
    u = max(0, u)
    fly = FLY * (1 - .26 * (1 - abs(2 * v - 1)) * u)
    ripple = (.15 + .85 * u) * (.075 * math.sin(u * 7.6 - v * 1.2) + .022 * math.sin(u * 17 + v * 2.2))
    tall = HOIST - .12 * u
    return ripple, CLOTH + (v - .5) * tall - .16 * u ** 1.4 + .03 * math.sin(u * 6.5 + 1), FRONT + .05 + fly * u


def ironclad_ensign(m, d, D):
    n = 10 if D else 6
    top = d['h'] * PLATE
    T = at(0, 0, FRONT)
    w = STUD / 2 - G
    m.box(-w, w, 0, PLATE, -w, w, 'iron', .012 if D else 0, seg=1, hollow=.09 if D else 0, matrix=T)
    m.lathe([(.13, .135), (.12, .18), (.06, .24), (.034, .34), (.026, top - .2), (0, top - .2)], n, 'gold', T)
    for y in (.36, .95, 1.6) if D else ():
        m.lathe([(.03, y), (.048, y + .01), (.048, y + .04), (.03, y + .05)], n, 'iron', T)
    # A lantern at the truck.
    m.lathe([(.03, top - .23), (.075, top - .2), (.075, top - .18), (0, top - .18)], n, 'gold', T)
    m.lathe([(.05, top - .185), (.064, top - .15), (.05, top - .09)], n, 'ember', T)
    m.lathe([(.08, top - .1), (.05, top - .06), (.02, top - .03), (0, top)], n, 'gold', T)
    nu, nv = (18, 4) if D else (7, 2)
    cloth(m, ensign, nu, nv, 0, 1, 0, 1, 'flag')
    for a, b in ((0, .075), (.925, 1)):
        cloth(m, ensign, nu, 1, 0, 1, a, b, 'flag-spring', lift=.004)
    cloth(m, ensign, 1, nv * 2 if D else 2, .955, 1, 0, 1, 'flag-spring', lift=.005)
    if D:
        for v in (.08, .36, .64, .92):
            m.torus(.036, .009, 8, 4, 'gold', T @ at(0, ensign(0, v)[1], 0))
    # The badge of the forge on both sides, drawn on the cloth.
    disc, tongue = [(math.cos(i / 20 * math.tau), math.sin(i / 20 * math.tau)) for i in range(20)], \
        [(0, -.8), (.45, -.72), (.72, -.38), (.74, .02), (.52, .42), (.46, .12), (.3, .3), (.24, .72), (0, 1.05), (-.2, .62), (-.24, .28), (-.42, .1), (-.56, .52), (-.76, .05), (-.7, -.4), (-.45, -.72)]
    for side in (-1, 1):
        def on(x, y, o):
            v, u = .5 + y / .69, .4
            for _ in range(5):
                u = (.42 + x) / (FLY * (1 - .26 * (1 - abs(2 * v - 1)) * u))
            return Vector(ensign(u, v)) + Vector((side * o, 0, 0))
        for shape, r, o, mat in ((disc, .225, .02, 'flag-spring'), (disc, .19, .032, 'flag-soft'), (tongue, .155, .048, 'flag-spring')):
            skin(m, [[on(x * r * f, y * r * f, h) for x, y in shape] for f, h in ((1, 0), (1, o), (.75, o), (.5, o), (.25, o), (.02, o))], mat)
