"""What dresses the sun barge: inlaid decks, the runner, the dais, the standard, the brazier and the pavilion's cloth.
The solid shapes are in src/core/catalog/barque-dress.ts.
"""
from parts_barque import flat, petals, rail
from parts_shared import *
from mold import shell as skin

UP = rot('Z', 90)


def slab(m, outline, y0, y1, mat, bevel=0, matrix=None):
    """A flat piece between two heights, from an outline of (z, x)."""
    m.prism([(z, -x) for z, x in reversed(outline)], y0, y1, mat, bevel, seg=1, matrix=UP if matrix is None else matrix @ UP)


# ---- the decks
PLANK = STUD / 2
SEAM = .006


def plank(m, x0, x1, ends, D, mat='plastic', y=PLATE):
    """A board between x0 and x1. `ends` are (z at x0, z at x1) for its forward and its after end."""
    (a0, a1), (b0, b1) = ends
    k = SEAM / 2
    slab(m, [(a0 + k, x0 + k), (a1 + k, x1 - k), (b1 - k, x1 - k), (b0 - k, x0 + k)], .085, y, mat, .004 if D else 0)
    if D:
        for z in (max(a0, a1) + .03, min(b0, b1) - .03):
            m.cyl(.0105, y - .004, y + .0025, 6, 'gold', .002, at((x0 + x1) / 2, 0, z), bottom=False)


def barque_deck(m, d, D):
    """Boards that run fore and aft with dark seams. Every tile breaks its joints the same way, so rows of them run on."""
    w, l = d['w'] * STUD / 2, d['d'] * STUD / 2
    m.box(-w + G, w - G, 0, .1, -l + G, l - G, 'dark', 0, hollow=.06 if D else 0)
    breaks = (.38, .72, .2, .58)
    for i in range(d['w'] * 2):
        x = -w + i * PLANK
        c = -l + 2 * l * breaks[i % 4]
        for a, b in ((-l, c), (c, l)) if D else ((-l, l),):
            plank(m, x, x + PLANK, ((a, a), (b, b)), D)
    # Steps for a mast, on the decks that have them.
    for c in d['connectors']:
        if c['type'] == 'stud':
            m.cyl(.15, PLATE - .02, PLATE + .008, 16 if D else 8, 'gold', .005, at(c['pos'][0], 0, c['pos'][2]), bottom=False)
    studs(m, d, 10 if D else 5)


# Half the breadth of the open deck, `u` studs from the joint.
EDGE = [(0, 3.6), (2, 3.56), (4.1, 3.16), (5.2, 2.5), (6, 1.96), (7, 1.1)]


def breadth(u):
    for (a, x), (b, y) in zip(EDGE, EDGE[1:]):
        if u <= b:
            return x + (y - x) * (u - a) / (b - a)
    return 0


def barque_deck_end(m, d, D):
    """The deck of a bow or a stern, cut to the hull with its tip toward -z. It is as many rows long as it is deep."""
    rows, back = d['d'], d['d'] * STUD / 2
    first = 6 - rows
    limit = d['w'] / 2 - .02
    place = lambda u: back - (u - first) * STUD
    half = lambda u: min(limit, breadth(u)) * STUD
    us = [first + .006, *[u for u, _ in EDGE if first < u < 5.99], 5.99]

    def shape(grow, trim=0):
        pts = [(min(place(u), back - G), half(u) - grow) for u in us]
        pts[-1] = (pts[-1][0] + trim, half(5.99 - trim / STUD) - grow)
        return pts + [(z, -x) for z, x in reversed(pts)]
    slab(m, shape(0), 0, .118, 'gold', .006 if D else 0)
    slab(m, shape(.035, .035), .1, .126, 'enamel')
    slab(m, shape(.085, .085), .1, .13, 'gold')
    slab(m, shape(.1, .1), .1, .132, 'dark')
    # Boards inside the border: each is cut along it.
    n = math.ceil(limit / .5)
    reach = 5.99 - .1 / STUD
    grid = [first + (reach - first) * i / 40 for i in range(41)]
    for i in range(-n, n):
        k = 1 if i >= 0 else -1
        x0, x1 = sorted((abs(i) * PLANK, abs(i + 1) * PLANK))
        x0, x1 = x0 + SEAM / 2, x1 - SEAM / 2
        inside = [(place(u), min(x1, half(u) - .103)) for u in grid if half(u) - .103 > x0 + .004]
        if len(inside) < 2:
            continue
        inside = [q for j, q in enumerate(inside) if j in (0, len(inside) - 1) or abs(q[1] - (inside[j - 1][1] + inside[j + 1][1]) / 2) > 1e-6]
        tip = inside[-1][0]
        c = tip + (back - tip) * (.42, .7, .3, .56)[i % 4]
        slab(m, [(back - SEAM / 2, k * x0), *[(min(z, back - SEAM / 2), k * x) for z, x in inside], (tip, k * x0)], .085, PLATE, 'plastic', .004 if D else 0)
        if D and back - tip > .5 and inside[0][1] - x0 > .1:
            if back - tip > .8:
                edge = min(x1, half((back - c) / STUD + first) - .104)
                m.box(min(k * x0, k * edge), max(k * x0, k * edge), PLATE - .02, PLATE + .0006, c - SEAM / 2, c + SEAM / 2, 'dark', 0)
            for z in (back - .03, c + .03, c - .03, tip + .05) if back - tip > .8 else (back - .03,):
                m.cyl(.0105, PLATE - .004, PLATE + .0025, 6, 'gold', .002, at(k * (x0 + x1) / 2, 0, z), bottom=False)
    if rows > 4:
        sun_inlay(m, at(0, PLATE - .003, 0), .82, D)
    studs(m, d, stud_seg(d, D))


def sun_inlay(m, T, r, D):
    """A sun let into a deck: a ring, long and short rays and a dark heart."""
    n = 40 if D else 16
    F = T @ rot('X', -90)
    for i in range(24):
        a = i * 15
        tall = i % 2 == 0
        r1, w = (r, .05) if tall else (r * .86, .036)
        flat(m, [(r * .62, -w), (r1 - .06, -w * .55), (r1, 0), (r1 - .06, w * .55), (r * .62, w)], 0, .009 if tall else .007,
             'gold' if tall else 'enamel', 0, F @ rot('Z', a))
    m.lathe([(r * .66, 0), (r * .66, .011), (r * .6, .011), (0, .011)], n, 'gold', T)
    m.lathe([(r * .6, .008), (r * .6, .013), (0, .013)], n, 'enamel', T)
    m.lathe([(r * .47, .01), (r * .47, .0155), (0, .0155)], n, 'panel', T)
    m.lathe([(r * .43, .012), (r * .43, .018), (0, .018)], n, 'enamel', T)


def lozenges(m, x, z, y, D, a, b):
    """A long cut stone in the middle of a runner, with a gold heart."""
    slab(m, [(z - a, x), (z, x + b), (z + a, x), (z, x - b)], y - .01, y + .004, 'panel', .002 if D else 0)
    slab(m, [(z - a * .55, x), (z, x + b * .55), (z + a * .55, x), (z, x - b * .55)], y - .01, y + .008, 'gold', .002 if D else 0)


def barque_runner(m, d, D):
    """A carpet in a gold and dark border. The pattern repeats at every stud, so it runs on from tile to tile."""
    w, l = STUD - G, d['d'] * STUD / 2 - .0004
    m.box(-w, w, 0, .1, -l, l, 'gold', 0, hollow=.06 if D else 0)
    for s in (-1, 1):
        for x0, x1, y, mat in ((.318, w, .13, 'gold'), (.262, .322, .124, 'enamel'), (.244, .264, .13, 'gold')):
            m.box(min(s * x0, s * x1), max(s * x0, s * x1), .09, y, -l, l, mat, 0)
    m.box(-.246, .246, .09, .127, -l, l, 'plastic', 0)
    for i in range(d['d']):
        z = (i - (d['d'] - 1) / 2) * STUD
        lozenges(m, 0, z, .127, D, .125, .085)
        for s in (-1, 1):
            # Half flowers along the edges, between the stones, and dots in the border.
            for k in (-.5, .5):
                q = z + k * STUD
                c = max(-l, min(l, q))
                o = [(c, s * .244), (c, s * .15), (c - k * .05, s * .175), (c - k * .11, s * .244)]
                slab(m, o, .12, .132, 'enamel', 0)
                o = [(c, s * .244), (c, s * .19), (c - k * .03, s * .205), (c - k * .06, s * .244)]
                slab(m, o, .12, .135, 'gold', 0)
            if D:
                for k in (-.25, .25):
                    m.cyl(.013, .12, .129, 6, 'panel', .002, at(s * .292, 0, z + k * STUD), bottom=False)


# ---- the dais
def barque_dais(m, d, D):
    """Two steps up from the front, with an inlaid top. The throne plugs on the four studs."""
    w, l, s = d['w'] * STUD / 2 - G, d['d'] * STUD / 2 - G, 2 if D else 1
    step = -2.9 * STUD
    m.box(-w, w, 0, PLATE, -l, l, seg=s, hollow=.08 if D else 0)
    m.box(-w + .012, w - .012, PLATE - .01, 2 * PLATE, step, l - .012, seg=s)
    for y, z0, z1, x in ((PLATE, -l, step + .02, w), (2 * PLATE, step, l - .012, w - .012)):
        # Gold nosing around each step.
        for k in (-1, 1):
            m.box(k * x - (.03 if k > 0 else 0), k * x + (.03 if k < 0 else 0), y - .03, y + .006, z0, z1, 'gold', .005 if D else 0, seg=1)
        m.box(-x, x, y - .03, y + .006, z0, z0 + .04, 'gold', .005 if D else 0, seg=1)
    m.box(-w + .012, w - .012, 2 * PLATE - .03, 2 * PLATE + .006, l - .05, l - .012, 'gold', .005 if D else 0, seg=1)
    # Risers: a dark band with stones, on the front and down the sides.
    for z, y0, half, n in ((-l, .02, w - .05, 7), (step, PLATE + .015, w - .06, 7)):
        F = at(0, 0, z) @ rot('Y', 180)
        flat(m, [(-half, y0), (half, y0), (half, y0 + .085), (-half, y0 + .085)], -.004, .0015 if z == -l else .008, 'enamel', 0, F)
        for i in range(n):
            x, c = (i - (n - 1) / 2) * 2 * half / n, y0 + .0425
            flat(m, [(x - .06, c), (x, c - .03), (x + .06, c), (x, c + .03)], 0, .0035 if z == -l else .013, 'panel' if i % 2 else 'gold', 0, F)
    for k in (-1, 1):
        F = at(k * (w - .012), 0, 0) @ rot('Y', 90 * k)
        half = (l - .012 - step) / 2
        c = -k * (step + l - .012) / 2
        flat(m, [(c - half + .04, .155), (c + half - .04, .155), (c + half - .04, .238), (c - half + .04, .238)], -.004, .005, 'enamel', 0, F)
        for i in range(11):
            x = c + (i - 5) * 2 * (half - .04) / 11
            flat(m, [(x - .06, .1965), (x, .1665), (x + .06, .1965), (x, .2265)], 0, .0085, 'panel' if i % 2 else 'gold', 0, F)
    # The top: a dark field in a gold line, with a carpet's stones up to the throne and a sun behind it.
    y = 2 * PLATE
    m.box(-w + .085, w - .085, y - .01, y + .003, step + .085, l - .1, 'gold', 0)
    m.box(-w + .1, w - .1, y - .01, y + .006, step + .1, l - .115, 'enamel', 0)
    m.box(-w + .1, w - .1, PLATE - .01, PLATE + .004, -l + .075, step - .05, 'enamel', 0)
    for i in range(-3, 4):
        lozenges(m, i * .165, (-l + step) / 2, PLATE + .003, D, .085, .055)
    for z in (-2.05, -1.15, -.25) if D else (-2.05, -1.15):
        for x in (-.36, 0, .36):
            lozenges(m, x, z * STUD, y + .006, D, .13, .085)
    sun_inlay(m, at(0, y + .003, 3 * STUD - .015), .31, D)
    for k in (-1, 1):
        lozenges(m, k * .46, 3 * STUD - .015, y + .006, D, .2, .07)
        lozenges(m, k * .5, 1 * STUD, y + .006, D, .24, .06)
    studs(m, d, stud_seg(d, D))


# ---- cloth
def cloth(m, face, nu, nv, u0, u1, v0, v1, mat, thick=.012, lift=0):
    """A thin sheet with two sides on the surface face(u, v), closed at its edges."""
    e = 1e-3

    def spot(u, v, o):
        p = Vector(face(u, v))
        n = (Vector(face(u + e, v)) - Vector(face(u - e, v))).cross(Vector(face(u, v + e)) - Vector(face(u, v - e)))
        return p + n.normalized() * o
    rings = []
    for i in range(nu + 1):
        u = u0 + (u1 - u0) * i / nu
        vs = [v0 + (v1 - v0) * j / nv for j in range(nv + 1)]
        rings.append([spot(u, v, thick / 2 + lift) for v in vs] + [spot(u, v, -thick / 2 - lift) for v in reversed(vs)])
    skin(m, rings, mat)


def flag(u, v):
    """The standard's cloth, streaming aft. u runs from the pole to the tail, v from the lower edge to the upper."""
    u = max(0, u)
    fly = 1.66 * (1 - .2 * (1 - abs(2 * v - 1)) * u)
    ripple = (.2 + .8 * u) * (.085 * math.sin(u * 8.2 - v * 1.1) + .02 * math.sin(u * 19 + v * 2.5))
    tall = .86 - .16 * u
    return ripple, 1.83 + .06 * u + (v - .5) * tall - .13 * u ** 1.4 + .025 * math.sin(u * 7 + 1), FRONT + .045 + fly * u


FRONT = -2.5 * STUD


def barque_standard(m, d, D):
    s, n = (1, 10) if D else (1, 6)
    top = d['h'] * PLATE
    T = at(0, 0, FRONT)
    w = STUD / 2 - G
    m.box(-w, w, 0, PLATE, -w, w, hollow=.09 if D else 0, seg=s, matrix=T)
    m.box(-.125, .125, PLATE - .01, .18, -.125, .125, 'gold', .012, seg=1, matrix=T)
    m.lathe([(.1, .175), (.09, .22), (.05, .3), (.032, .42), (.028, top - .27), (0, top - .27)], n, 'panel', T)
    for y in (.4, .9, 1.3, 2.33):
        m.cyl(.042, y, y + .035, n, 'gold', .008, T)
        m.cyl(.038, y + .035, y + .09, n, 'enamel', .005, T)
    # The finial: a lotus that carries a small sun.
    petals(m, T @ at(0, top - .36, 0), .03, D, ('gold', 'enamel'), 8 if D else 5, .07, .13, .03)
    y = top - .155
    F = T @ at(0, y, 0) @ rot('Y', 90)
    m.cyl(.1, -.022, .022, 24 if D else 10, 'gold', .008, F @ rot('X', 90))
    m.cyl(.066, -.032, .032, 18 if D else 8, 'glow', .008, F @ rot('X', 90))
    for i in range(12 if D else 6):
        a = i * (30 if D else 60)
        r = .15 if i % 2 == 0 else .13
        flat(m, [(.09, -.018), (r, 0), (.09, .018)], -.012, .012, 'gold', 0, F @ rot('Z', a))
    # The cloth, its borders and the device on both of its sides.
    nu, nv = (18, 4) if D else (7, 2)
    cloth(m, flag, nu, nv, 0, 1, 0, 1, 'flag')
    for a, b, mat, lift in ((0, .07, 'flag-spring', .004), (.93, 1, 'flag-spring', .004), (.1, .15, 'flag-enamel', .002), (.85, .9, 'flag-enamel', .002)):
        cloth(m, flag, nu, 1, 0, 1, a, b, mat, lift=lift)
    cloth(m, flag, 1, nv * 2 if D else 2, .955, 1, 0, 1, 'flag-spring', lift=.005)
    cloth(m, flag, 1, nv if D else 2, 0, .045, 0, 1, 'flag-enamel', lift=.005)
    if D:
        # A fringe along the tail.
        for i in range(15):
            v = (i + .5) / 15
            p, q = Vector(flag(1, v)), Vector(flag(1.045, v))
            m.rod(p, q, .012, 'flag-spring', 4)
        for v in (.08, .36, .64, .92):
            m.torus(.04, .009, 8, 4, 'gold', T @ at(0, flag(0, v)[1], 0))
    c, r, seg = (.42, .5), .17, 16 if D else 10
    for side in (-1, 1):
        def on(rad, a, o):
            # Round on the cloth, although its threads run together toward the notch in the tail.
            v, u = c[1] + rad * math.sin(a) / .8, c[0]
            for _ in range(5):
                u = (.62 + rad * math.cos(a)) / (1.66 * (1 - .2 * (1 - abs(2 * v - 1)) * u))
            p = Vector(flag(u, v))
            return p + Vector((side * o, 0, 0))
        for r0, o, mat in ((r, .013, 'flag-spring'), (r * .76, .017, 'flag-enamel'), (r * .5, .021, 'flag-spring')):
            rings = [[on(r0 * f, i / seg * math.tau, h) for i in range(seg)] for f, h in ((1, 0), (1, o), (.5, o), (.02, o))]
            skin(m, rings, mat)
        for i in range(12):
            a = i * math.tau / 12
            r1 = r * (1.62 if i % 2 == 0 else 1.42)
            rings = [[on(r * 1.08, a - .13, h), on(r1, a, h), on(r * 1.08, a + .13, h)] for h in (0, .013)]
            skin(m, rings, 'flag-panel' if i % 2 else 'flag-spring', smooth=False)


def drape(m, x, z, out, D):
    """A curtain gathered to a post. `out` is the way it hangs open, along z."""
    HIGH, TIE, LOW = 2.25, 1.08, .4

    def wide(y):
        y = max(LOW, y)
        if y > TIE:
            return .1 + .56 * ((y - TIE) / (HIGH - TIE)) ** 1.7
        return .1 + .22 * ((TIE - y) / (TIE - LOW)) ** .8

    def face(u, v):
        y = HIGH + (LOW - HIGH) * u
        w = wide(y)
        deep = .02 + .024 * min(1, abs(y - TIE) / .4)
        sweep = .05 * math.sin(max(0, min(1, (HIGH - y) / (HIGH - TIE))) * math.pi)
        return x + deep * math.cos(v * math.tau * 4.5) + .012 * math.sin(y * 9 + v * 5), y - .07 * v * (y < TIE), z + out * (.115 + v * w - sweep * v)
    nu, nv = (9, 15) if D else (4, 6)
    cloth(m, face, nu, nv, 0, 1, 0, 1, 'cloth-panel', .014)
    cloth(m, face, 1, nv, .945, .999, 0, 1, 'cloth-spring', .014, .004)
    cloth(m, face, 1, nv, .885, .915, 0, 1, 'cloth-enamel', .014, .003)
    # The tie, with a tassel.
    T = at(x, TIE, z + out * .165)
    m.lathe([(.066, -.035), (.078, -.02), (.078, .02), (.066, .035)], 14 if D else 6, 'gold', T @ Matrix.Diagonal((.8, 1, 1.05, 1)))
    for k in (-1, 1) if D else ():
        q = T @ Vector((k * .058, 0, 0))
        m.rod(q, q + Vector((0, -.13, 0)), .008, 'gold', 5)
        m.lathe([(.012, -.12), (.02, -.14), (.024, -.22), (0, -.22)], 7, 'gold', Matrix.Translation(q) @ Matrix.Diagonal((1, 1, 1, 1)), smooth=True)


def swag(m, a, b, D, deep=.2):
    """Cloth that hangs in a curve under a beam from a to b, with a fringe."""
    a, b = Vector(a), Vector(b)
    side = (b - a).cross(Vector((0, 1, 0))).normalized()

    def face(u, v):
        sag = math.sin(u * math.pi) ** .8 if 0 < u < 1 else 0
        fall = .075 + deep * sag
        p = a.lerp(b, u) - Vector((0, fall * v, 0))
        return p + side * ((.012 + .02 * sag) * math.sin(v * math.pi * 3.2) + .01 * math.sin(u * math.tau * 3) * v)
    cloth(m, face, 9 if D else 5, 5 if D else 2, .004, .996, 0, 1, 'cloth-panel', .012)
    cloth(m, face, 9 if D else 5, 1, .004, .996, .87, 1.03, 'cloth-spring', .012, .005)
    if D:
        for u in (.005, .995):
            p = a.lerp(b, u)
            m.ball(.035, 'gold', at(p.x, p.y - .03, p.z), 8, 5)
            m.lathe([(0, -.2), (.026, -.2), (.02, -.1), (.012, -.05), (0, -.04)], 7, 'gold', at(p.x, p.y, p.z))


# ---- the brazier
def barque_brazier(m, d, D):
    """An offering fire in a broad bowl on a lotus stalk."""
    n, s = (24, 1) if D else (10, 1)
    m.lathe([(.5, 0), (.5, .06), (.485, .075), (0, .075)], 8, 'plastic', rot('Y', 22.5), smooth=False)
    m.lathe([(.43, .07), (.43, .1), (.415, .115), (0, .115)], 8, 'gold', rot('Y', 22.5), smooth=False)
    m.lathe([(.36, .11), (.36, .155), (.34, .175), (0, .175)], 8, 'enamel', rot('Y', 22.5), smooth=False)
    m.lathe([(.2, .17), (.13, .23), (.1, .3), (.105, .36), (.16, .43), (0, .43)], n, 'plastic')
    m.lathe([(.115, .285), (.132, .3), (.132, .33), (.115, .345)], n, 'gold')
    m.lathe([(.12, .4), (.25, .45), (.38, .53), (.455, .63), (.475, .69), (.475, .715), (.44, .715), (.43, .68), (.36, .62), (0, .6)], n, 'gold')
    petals(m, at(0, .37, 0), .15, D, ('enamel', 'plastic'), 12 if D else 6, .3, .27, .075)
    m.torus(.458, .018, n, 6 if D else 4, 'gold', at(0, .715, 0))
    for i in range(12 if D else 0):
        R = rot('Y', i * 30)
        m.ball(.021, 'panel', R @ at(.478, .672, 0), 8, 5)
    # Coals, and a fire of pointed leaves about a tall one.
    m.lathe([(.43, .65), (.3, .69), (0, .7)], n, 'dark')
    for i in range(13 if D else 0):
        a = i * 2.4
        r = .1 + .27 * (i / 13) ** .6
        m.box(-.05, .05, -.03, .035, -.04, .04, 'dark' if i % 3 else 'glow', .012, seg=1, matrix=at(r * math.cos(a), .7, r * math.sin(a)) @ rot('Y', i * 47) @ rot('X', 14))
    for count, r, tall, wide, turn in ((7, .2, .24, .085, 0), (5, .1, .37, .08, 20), (1, 0, .5, .085, 0)) if D else ((5, .15, .3, .09, 0), (1, 0, .5, .1, 0)):
        for i in range(count):
            T = rot('Y', turn + i * 360 / count) @ at(r, .68, 0)
            rings = []
            for f, w in ((0, .55), (.2, 1), (.45, .82), (.72, .42), (1, .03)):
                q = 7 if D else 5
                lean = -r * .35 * f + .03 * math.sin(f * 4 + i)
                rings.append([(lean + wide * w * .7 * math.cos(k / q * math.tau), tall * f, .02 * math.sin(f * 5 + i * 2) + wide * w * math.sin(k / q * math.tau)) for k in range(q)])
            skin(m, rings, 'flame', T)
    for i in range(4):
        # Four scrolls that brace the bowl.
        R = rot('Y', 45 + i * 90)
        path = [R @ Vector(p) for p in ((.35, .19, 0), (.27, .22, 0), (.215, .3, 0), (.235, .39, 0), (.32, .47, 0))]
        rail(m, path, .055, [.05, .045, .035, .035, .03], 'gold', across=R.to_3x3() @ Vector((0, 0, 1)), cut=.008)
