"""The hull of the forged flagship: a ram bow, a middle and a round stern that meet end to end.

`u` is the distance from the joint toward the tip, in studs where it says so. The solid shapes in src/core/catalog/ironclad.ts
follow the same curves. The hull is plated in the player's color, with a belt of forged armor at the waterline.
"""
from parts_barque import lozenge
from parts_ironclad_shapes import *

# Half of the cross-section amidships, from the edge of the floor to the edge of the deck.
X = [(0, 1.4), (.18, 2.22), (.4, 2.66), (.5, 2.72), (.72, 2.72), (.78, 2.65), (1, 2.42)]
Y = [(0, 0), (.18, .27), (.4, .86), (.5, 1.1), (.72, 1.82), (.78, 1.94), (1, 2.5)]
# Where its courses lie.
BOTTOM = ((.0, .2), (.2, .43))
BELT = ((.43, .616), (.662, .765))
# The same abaft, in narrow strakes that can follow the run up to the counter.
RUN = tuple((.43 * i / 5, .43 * (i + 1) / 5) for i in range(5))
STRAKE = (.618, .66)
TOPSIDE, EDGE = ((.768, .84), (.84, .91)), (.922, 1)
FLOOR = 4 * STUD


def section(v):
    return line(X, v), line(Y, v)


def sheer(z):
    """How far the sides stand over the deck, `z` studs aft of the middle of the ship: least abaft the bridge, and most at the stem."""
    return .23 + (1.17 * ((5 - z) / 32.4) ** 2.1 if z < 5 else .42 * ((z - 5) / 21.5) ** 2)


def raised(y, v, z):
    return y + sheer(z) * max(0, (v - .72) / .28)


# ---- the ends
def bow(joint=9):
    """The side of the bow. It is finest at the floor and fullest at the deck, and its rail rises to the stem."""
    def face(t, v):
        x, y = section(v)
        long = line([(0, 13.6), (.5, 15.9), (.768, 15.35), (.84, 15.35), (.91, 15.45), (1, 15.7)], v)
        power = line([(0, 1.7), (.5, 2.1), (.768, 2.3), (.84, 2.4), (.91, 2.52), (1, 2.7)], v)
        x = mix(x, .07, t ** power)
        y = raised(y, v, -12 - t * long) + .14 * t ** 3 * max(0, 1 - v * 3)
        return x, y, (joint - t * long) * STUD + G * (1 - t) * -1
    return face


def stern(joint=7.5):
    """The side of the stern: round at the deck, and drawn up under the counter so that the screws have clear water."""
    def face(t, v):
        x, y = section(v)
        long = line([(0, 14.3), (.4, 14.6), (.72, 14.7), (1, 14.45)], v)
        t = math.sin(t * 1.5) / math.sin(1.5)  # as many steps around the end as along the side
        u = t * long
        up = smooth((u - .6) / 6.4)
        k = math.sqrt(max(0, 1 - t ** line([(0, 3.4), (.7, 3.4), (1, 4)], v)))
        low = line([(0, 1.4), (1.3, 1.45), (1.5, 1.5), (3, 3)], y) if y < 1.5 else y
        broad = mix(line(X, .72) * .86, x, smooth(v / .5))
        return max(.02, mix(x, broad, up) * k), raised(mix(y, low, up), v, 12 + u), (u - joint) * STUD + G * (1 - t)
    return face


# ---- plating
def plating(m, face, D, cuts, armor, steps, holes=(), gems=(), last=.996, bottom_=BOTTOM, fair=1):
    """Both sides of a section: `cuts` part the plain courses, `armor` the belt, and `holes` have a scuttle each."""
    for side in (-1, 1):
        heads = []
        # A plain skin under it all, so that no seam shows the sea.
        fine = sorted({k / 2 for k in range(steps * 2 + 1) if k % 2 == 0 or k > steps * 1.5})
        rows = [[spot(face, min(i / steps, last), v, side) @ Vector((0, -.022, 0)) for v in (.0, .2, .43, .62, .72, .768, .84, .91, .97)] for i in fine]
        skin(m, [r + [Vector((q.x - side * .03, q.y, q.z)) for q in reversed(r)] for r in rows], 'dark')
        for i, (a, b) in enumerate(bottom_ if D else BOTTOM):
            run = cuts[i % len(cuts)] if D else (0, 1)
            for t0, t1 in zip(run, run[1:]):
                patch(m, face, t0 + .0008, t1 - .0008, max(1, round(steps * (t1 - t0) * (fair if D else 1))), a, b, side=side, lap=.012 if D and fair == 1 else 0, cut=.007 if fair == 1 else .003)
        for j, (a, b) in enumerate(BELT):
            run = armor if D else (0, 1)
            for t0, t1 in zip(run, run[1:]):
                patch(m, face, t0 + .0025, t1 - .0025, max(1, round(steps * (t1 - t0))), a, b, 'dark', .05 if j == 0 else .042, .06, side=side, facing=0, cut=.014)
                if D:
                    e = min(.07, .2 * (t1 - t0))
                    for t in (t0 + e * .8, (t0 + t1) / 2, t1 - e * .8):
                        for v in ((a + .035, b - .03) if j == 0 else ((a + b) / 2,)):
                            heads.append(spot(face, t, v, side) @ at(0, .05 if j == 0 else .042, 0))
        patch(m, face, 0, 1, steps, *STRAKE, 'gold', .058, .03, side=side, facing=0, cut=.012)
        run = cuts[-1] if D else (0, 1)
        for t0, t1 in zip(run, run[1:]):
            for j, (a, b) in enumerate(TOPSIDE):
                patch(m, face, t0 + .0008, t1 - .0008, max(1, round(steps * (t1 - t0) * (2.5 if D and t1 > .6 else 1))), a, b, side=side, facing=0, lap=.012 if j else 0, cut=.01)
            if D:
                for t in (t0 + .012, t1 - .012):
                    heads += [spot(face, max(.004, min(.99, t)), v, side) @ at(0, .014, 0) for v in (.782, .826, .856, .896)]
        patch(m, face, 0, 1, steps, .908, .924, 'gold', .026, .05, side=side, facing=0, cut=.008)
        patch(m, face, 0, 1, steps, *EDGE, 'dark', out=.03, thick=.07, side=side, facing=0, cut=.012)
        if D:
            n = max(6, round(26 * steps / 12)) if steps > 1 else 16
            heads += [spot(face, (i + .5) / n, .945, side) @ at(0, .03, 0) for i in range(n)]
        rivets(m, heads, .021, .013, 'iron')
        # The bulwark is lined with iron, down to the deck.
        inside = []
        for i in range(steps + 1):
            t = min(i / steps, last)
            x, y, z = face(t, 1)
            w = max(.01, x - .06)
            inside.append([(side * w, y - .012, z), (side * w, DECK - .04, z), (side * (w + .05), DECK - .04, z), (side * (w + .05), y - .012, z)])
        skin(m, inside, 'iron')
        # Along the upper belt, brass diamonds with a coal in each.
        for t in gems if D else ():
            lozenge(m, face, t, .713, .15, .062, 'gold', .058, side)
            lozenge(m, face, t, .713, .075, .031, 'ember', .068, side)
        for t in holes:
            port(m, spot(face, t, .84, side) @ at(0, .014, 0), .095, D)


def strap(m, face, t, long, D):
    """A butt strap over the seam where another section comes, bolted down. It reaches across, so that no light comes through."""
    e = .062 / long
    for side in (-1, 1):
        for a, b, o in ((.0, .43, .034), (.43, .765, .066), (.768, .995, .046)):
            wide = (t - e, t + e)
            rows = []
            for f in (0, .16, .84, 1):
                k = wide[0] + (wide[1] - wide[0]) * f
                rows.append([spot(lambda q, v: straight(face, q, v), k, mix(a, b, i / 4), side) @ Vector((0, o - (.012 if f in (0, 1) else 0), 0)) for i in range(5)])
            rings = [r + [Vector((p.x - side * .05, p.y, p.z)) for p in reversed(r)] for r in rows]
            skin(m, rings, 'iron', smooth=False)
            if D:
                rivets(m, [spot(lambda q, v: straight(face, q, v), t + s * e * .5, mix(a, b, (i + .5) / 4), side) @ at(0, o, 0) for i in range(4) for s in (-1, 1)], .018, .012, 'gold')


def straight(face, t, v):
    """The surface, carried on past its ends in a straight line."""
    if 0 <= t <= 1:
        return face(t, v)
    a, b = (0, .01) if t < 0 else (1, .99)
    p, q = Vector(face(a, v)), Vector(face(b, v))
    return p + (q - p) * ((t - a) / (b - a))


def gunwale(m, face, D, steps, lift=.018):
    """A brass rail along the top of each side."""
    for side in (-1, 1):
        path = []
        for i in range(steps + 1):
            x, y, z = face(i / steps, 1)
            path.append(Vector(((x - .03) * side, y + lift, z)))
        rail(m, path, .085, .04, 'gold')


def joint(m, z, s, D, stud):
    """The flat end where another section goes on. `s` is the way it faces."""
    out = [section(v) for v in (0, .18, .4, .5, .72, .78, 1)]
    out = [(x - .035, y + (.015 if i == 0 else 0)) for i, (x, y) in enumerate(out)]
    out[-1] = (out[-1][0], DECK - .03)
    # One of the two plates that meet reaches across the seam, or the light would show through it.
    deep = -2 * G if stud else .078
    flat(m, out + [(-x, y) for x, y in reversed(out)], *sorted((z - s * deep, z - s * .128)), 'dark', 0)
    n = 8 if D else 5
    for i in range(10):
        for y in (6, 12):
            x = (i - 4.5) * STUD
            if stud:
                m.stud(0, 0, 0, n, matrix=at(x, y * PLATE, z) @ rot('X', 90 * s))
            else:
                m.tube(STUD * .42, STUD * .31, 0, .076, n, matrix=at(x, y * PLATE, z - s * .001) @ rot('X', -90 * s))


def sockets(m, z0, z1, D):
    """The middle of the floor, where a jack goes on: tubes between its studs."""
    m.box(-2 * STUD, 2 * STUD, 0, .2, z0, z1, hollow=.14 if D else 0, bevel=0)
    if D:
        for x in (-1, 0, 1):
            for i in range(round((z1 - z0) / STUD) - 1):
                m.tube(STUD * .407, STUD * .3, .004, .14, 6, matrix=at(x * STUD, 0, z0 + (i + 1) * STUD))


def bottom(m, face, steps, up=.004):
    """The floor between the two sides, `up` from their lower edges."""
    pts = [face(i / steps, 0) for i in range(steps + 1)]
    skin(m, [[(-x, y + up, z), (x, y + up, z), (x, y + .06, z), (-x, y + .06, z)] for x, y, z in pts], 'plastic')


def deck_plate(m, edge, D):
    """The iron of the deck, cut to the hull. `edge` is a list of (half its breadth, z)."""
    outline = [(z, x) for x, z in edge] + [(z, -x) for x, z in reversed(edge)]
    m.prism(outline, DECK - .06, DECK, 'iron', 0, matrix=rot('Z', 90))


def coal_port(m, T, D):
    """A square lid in the side that coal comes in by, hinged at its top over a brass sill."""
    m.box(-.13, .13, -.02, .03, -.17, .17, 'gold', .01 if D else 0, seg=1, matrix=T)
    m.box(-.105, .105, .01, .05, -.145, .145, 'iron', .012 if D else 0, seg=1, matrix=T)
    m.box(-.05, .05, .045, .058, -.09, .09, 'ember', 0, matrix=T)
    for i in range(4) if D else ():
        z = -.075 + i * .05
        m.box(-.06, .06, .05, .07, z - .009, z + .009, 'iron', 0, matrix=T)
    for z in (-.09, .09):
        m.box(.06, .15, .04, .068, z - .02, z + .02, 'gold', .005 if D else 0, seg=1, matrix=T)


def side_ladder(m, face, D):
    """The accommodation ladder, stowed against the side: it lies between the rail and the armor, which stands out farther."""
    for side in (-1, 1):
        S = lambda t, v, o: spot(face, t, v, side) @ Vector((0, o, 0))
        a, b = (.2, .955), (.76, .8)
        for up in (0, .062):
            tuber(m, [S(mix(a[0], b[0], f), mix(a[1], b[1], f) + up, .075) for f in (0, .33, .67, 1)], .017, 'gold', 6 if D else 4)
        n = 13 if D else 6
        for i in range(n):
            f = (i + .5) / n
            t, v = mix(a[0], b[0], f), mix(a[1], b[1], f)
            m.rod(S(t, v, .07), S(t, v + .062, .07), .016, 'timber', 5 if D else 3)
        # Its landing, folded up at the foot, and the falls that lower it.
        T = spot(face, .84, .835, side)
        m.box(-.12, .12, .02, .07, -.2, .2, 'timber', .008 if D else 0, seg=1, matrix=T)
        for z in (-.2, .2):
            m.box(-.13, .13, .015, .082, z - .016, z + .016, 'gold', 0, matrix=T)
        for f in (.1, .9):
            t = mix(a[0], b[0], f)
            m.rod(S(t, .995, .03), S(t, mix(a[1], b[1], f), .08), .009, 'iron', 4)


def bilge_keel(m, long, D):
    """A fin along the turn of the bilge, which steadies the ship as it rolls."""
    for s in (-1, 1):
        rings = []
        for i in range(9 if D else 5):
            f = i / (8 if D else 4)
            k = min(1, 5 * min(f, 1 - f) + .08)
            z = mix(-long + .02, long - .02, f) if i else -long + .02
            p, q = Vector((s * 2.1, .24, z)), Vector((s * (2.1 + .3 * k), .24 - .2 * k, z))
            u = (q - p).cross(Vector((0, 0, 1))).normalized() * .022
            rings.append([p + u, q + u * .5, q - u * .5, p - u])
        skin(m, rings, 'iron', smooth=False)


def ironclad_hull(m, d, D):
    """The middle of the ship, before and abaft of its own middle: `p.at` says where along it a section lies, in studs."""
    at_ = d['p']['at']
    long = d['d'] * STUD / 2 - G

    def face(t, v):
        x, y = section(v)
        z = long - 2 * long * t
        return x, raised(y, v, at_ + z / STUD), z
    after = at_ > 0
    quarter = (0, .25, .5, .75, 1)
    plating(m, face, D, ((0, .36, 1), (0, .3, .72, 1), (0, 1 / 3, 2 / 3, 1)), quarter, 6 if D else 2, (1 / 6,) if after else (1 / 6, 5 / 6), [(i + .5) / 8 for i in range(8)])
    if after:
        side_ladder(m, lambda t, v: face(1 - t, v), D)
    else:
        for s in (-1, 1):
            coal_port(m, spot(face, .5, .84, s) @ at(0, .014, 0), D)
    m.box(-FLOOR - .01, FLOOR + .01, .004, .08, -long, long, bevel=0)
    sockets(m, -long, long, D)
    deck_plate(m, [(2.44, -long), (2.44, long)], D)
    planks(m, -5 * STUD, 5 * STUD, -long, long, D)
    for s in (-1, 1):
        m.box(s * 1.765 - .018, s * 1.765 + .018, DECK - .02, DECK + .012, -long, long, 'gold', 0)
        # The keelsons that run along under the turn of the bilge.
        m.box(s * 1.47 - .05, s * 1.47 + .05, .0, .05, -long, long, 'iron', .01 if D else 0, seg=1)
        # Freeing ports at the foot of the bulwark, and knees that hold it up.
        for i in range(4) if D else ():
            z = mix(-long, long, (i + .5) / 4)
            _, y, _ = face(.5 - z / long / 2, 1)
            m.prism([(-.028, DECK), (.028, DECK), (.028, y - .03), (-.028, y - .03)], -.05, .03, 'iron', .006, seg=1, matrix=at(s * 2.34, 0, z))
    bilge_keel(m, long, D)
    gunwale(m, face, D, 6 if D else 2)
    joint(m, -long, -1, D, True)
    joint(m, long, 1, D, False)
    strap(m, face, 1, 2 * long, D)
    studs(m, dict(d, connectors=[c for c in d['connectors'] if c['dir'][1] > .5]), 10 if D else 5)


# ---- the bow
def anchor(m, T, D):
    """A stocked anchor, hung with its ring up. x is up, y out and z along the hull."""
    n = 8 if D else 5
    c = lambda x, y, z: T @ Vector((x, y, z))
    m.rod(c(.4, .08, 0), c(-.34, .07, 0), .034, 'iron', n)
    m.rod(c(.27, .09, -.24), c(.27, .09, .24), .022, 'gold', n)
    arms = [(-.12, .1, -.33), (-.25, .09, -.24), (-.34, .08, -.1), (-.36, .07, 0), (-.34, .08, .1), (-.25, .09, .24), (-.12, .1, .33)]
    tuber(m, [c(*p) for p in arms], [.018, .032, .04, .045, .04, .032, .018], 'iron', n)
    for s in (-1, 1):
        ring_ = [[c(-.2 + a, .1 + o, s * (.24 + b)) for a, b in ((.15, .1), (.02, .13), (-.05, .02), (.06, -.05))] for o in (-.018, .022)]
        skin(m, ring_, 'iron', smooth=False)
        m.ball(.034, 'gold', Matrix.Translation(c(.27, .09, s * .24)), 8 if D else 5, 4)
    m.torus(.062, .015, 12 if D else 6, 5 if D else 3, 'iron', T @ at(.45, .08, 0))


TIP = 18.55


def ram(m, D):
    """The beak: it swells out of the forefoot without a step, in forged rings, with a hard edge along the top."""
    n = 20 if D else 10
    T = rot('X', -90)  # y of the loft runs forwards, its depth goes up
    z = lambda u: -(9 - u) * STUD
    # How far along, half its width, half its height and the height of its middle.
    body = [(11.6, .8, .5, 1.24), (12.8, .84, .56, 1.25), (13.8, .735, .575, 1.26), (14.8, .585, .56, 1.275), (15.7, .44, .5, 1.3), (16.6, .31, .4, 1.33), (17.4, .19, .28, 1.36), (18.05, .095, .16, 1.38), (TIP - .1, .03, .06, 1.39), (TIP, .008, .015, 1.39)]
    rows = lambda list_, grow=0: [(z(u), w + grow, h + grow, y) for u, w, h, y in list_]
    loft(m, rows(body), 'iron', T, n, .84)

    def size(u):
        return [line([(b[0], b[k]) for b in body], u) for k in (1, 2, 3)]
    # Bands that lap over one another toward the hull.
    for u0, u1, mat, g in ((13.3, 14.5, 'plastic', .03), (14.5, 14.72, 'gold', .045), (14.72, 15.9, 'plastic', .022), (15.9, 16.1, 'gold', .034)):
        loft(m, [(z(mix(u0, u1, f)), *(q + (o if k < 2 else 0) for k, q in enumerate(size(mix(u0, u1, f))))) for f, o in ((0, g - .03), (.02, g - .008), (.1, g), (.9, g), (.98, g - .008), (1, g - .03))], mat, T, n, .84)
    # Three ridges that run out to the point.
    for a in (90, 25, 155) if D else (90,):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        path = [(c * size(u)[0], size(u)[2] + s * size(u)[1], -z(u)) for u in (15.9, 16.6, 17.4, 18.05, TIP - .06)]
        tuber(m, path, [.04, .036, .03, .022, .01], 'iron', 6)
    if D:
        bolts = []
        for s in (-1, 1):
            for u in (13.55, 14.25, 14.95, 15.65):
                w, h, y = size(u)
                for dy in (-.3, -.1, .1, .3):
                    x = (w + .026) * (1 - (abs(dy) / (h + .03)) ** 2.38) ** (1 / 2.38)
                    bolts.append(at(s * x, y + dy, -z(u)) @ OUT['+x' if s > 0 else '-x'])
        rivets(m, bolts, .026, .018, 'gold')


PAD = 26  # plates from the keel to the head of the stem, where a crest goes on


def stem_head(m, D):
    """The root of the crest: shoulders of plate that rise out of the deck between the bulwarks and narrow into the stem."""
    top, base = PAD * PLATE, DECK - .02
    z = lambda u: (9 - u) * STUD
    rings = []
    for y, w, a, b in ((base, .72, 12.05, 15.0), (base + .3, .62, 12.4, 15.2), (base + .7, .48, 12.7, 15.35), (top - .04, .38, 13.0, 15.4), (top, .365, 13.03, 15.36)):
        rings.append([(-w, y, z(a)), (w, y, z(a)), (w, y, z(mix(a, b, .55))), (w * .3, y, z(b)), (-w * .3, y, z(b)), (-w, y, z(mix(a, b, .55)))])
    skin(m, rings, 'plastic', smooth=False)
    # Lames across its back, each over the one below.
    for i in range(3 if D else 0):
        f = i / 3
        y0, y1 = mix(base + .06, top - .1, f), mix(base + .06, top - .1, f + .36)
        u0, u1 = mix(12.07, 12.98, f), mix(12.07, 12.98, f + .3)
        w0, w1 = mix(.7, .4, f), mix(.7, .4, f + .3)
        skin(m, [[(-w0, y0, z(u0) + .03), (-w1, y1, z(u1) + .02), (-w1, y1, z(u1) - .06), (-w0, y0, z(u0) - .06)], [(w0, y0, z(u0) + .03), (w1, y1, z(u1) + .02), (w1, y1, z(u1) - .06), (w0, y0, z(u0) - .06)]], 'iron', smooth=False)
        rivets(m, [at(x, mix(y0, y1, .5), mix(z(u0), z(u1), .5) + .026) @ rot('X', 62) for x in [mix(-w1, w1, (k + .5) / 5) for k in range(5)]], .018, .012, 'gold')


def ironclad_bow(m, d, D):
    face = bow()
    steps = 24 if D else 8
    plating(m, face, D, ((0, .42, 1), (0, .28, .66, 1), (0, .2, .42, .66, 1)), (0, .16, .32, .48, .64, .8, .93, 1), steps, (.1, .31, .5), [(i + .5) / 13 for i in range(10)])
    bottom(m, face, steps)
    joint(m, 9 * STUD - G, 1, D, False)
    sockets(m, 9 * STUD - G - 5 * STUD, 9 * STUD - G - .1, D)
    ts = [i / 28 for i in range(28)] if D else [i / 8 for i in range(8)]
    half = lambda u: 6.8 * (1 - (min(u, 15.3) / 15.4) ** 2.7) * STUD + .1
    edge = [(half(t * 15.4) - .05, (9 - t * 15.4) * STUD - G) for t in ts] + [(.08, (9 - 15.1) * STUD)]
    deck_plate(m, edge, D)
    # Planks, cut where the iron at the side begins.
    inner = lambda u: half(u) - .68

    def ends(x):
        lo, hi = 0, 13
        for _ in range(20):
            q = (lo + hi) / 2
            lo, hi = (q, hi) if inner(q) > x else (lo, q)
        return (9 - lo) * STUD, 9 * STUD - G
    planks(m, -5 * STUD, 5 * STUD, -9 * STUD, 9 * STUD - G, D, ends=ends)
    k = 12 if D else 5
    for s in (-1, 1):
        last = 11.9
        rail(m, [Vector((s * (inner(last * i / k) + .012), DECK + .002, (9 - last * i / k) * STUD - G)) for i in range(k + 1)], .036, .02, 'gold', cut=.004)
    # The inside of the bulwark is paneled, with stanchions.
    if D:
        for s in (-1, 1):
            for u in (6.5, 8, 9.5, 11, 12.4):
                x, y, z = face(u / 15.4, 1)
                m.prism([(-.03, DECK), (.03, DECK), (.03, y - .02), (-.03, y - .02)], -.05, .05, 'iron', .006, seg=1, matrix=at(s * (x - .1), 0, z))
                m.prism([(-.04, DECK), (.04, DECK), (.04, DECK + .04), (-.04, DECK + .04)], -.09, .06, 'gold', 0, matrix=at(s * (x - .1), 0, z))
    gunwale(m, face, D, steps)
    # Fire streams back from the stem along both bows, in brass.
    for s in (-1, 1):
        for path in (((.985, .884, .014), (.93, .879, .018), (.86, .868, .018), (.79, .866, .013), (.71, .886, .002)),
                     ((.985, .842, .015), (.92, .836, .02), (.83, .824, .018), (.73, .825, .012), (.62, .85, .002)),
                     ((.985, .796, .013), (.93, .791, .016), (.86, .784, .013), (.79, .787, .008), (.71, .8, .002))):
            tongue(m, face, path, s, D)
    # The cutwater, from the keel up over the ram to the head of the stem.
    line_ = [Vector(face(1, v)) for v in (0, .2, .4)]
    rail(m, [Vector((0, p.y, p.z)) for p in line_], .17, .12, 'iron', cut=.03)
    line_ = [Vector(face(1, v)) for v in (.7, .78, .85, .93, 1)]
    rail(m, [Vector((0, p.y, p.z - .02)) for p in line_], [.16, .15, .15, .16, .18], .12, 'gold', cut=.03)
    ram(m, D)
    stem_head(m, D)
    for s in (-1, 1):
        # A hawse pipe, its chain and the anchor under it.
        T = spot(face, .66, .87, s)
        m.lathe([(.13, 0), (.13, .03), (.1, .06), (.07, .06), (.06, .02), (0, .015)], 14 if D else 7, 'gold', T @ at(0, .02, 0))
        A = spot(face, .665, .7, s)
        anchor(m, A @ at(0, .055, 0), D)
        if D:
            for i in range(2):
                c = A @ at(.5 + i * .085, .11, 0) @ rot('Y', 90) @ rot('X', 90 * (i % 2))
                m.torus(.034, .012, 8, 4, 'iron', c @ Matrix.Diagonal((1, 1, 1.45, 1)))
    studs(m, dict(d, connectors=[c for c in d['connectors'] if c['dir'][1] > .5]), 10 if D else 5)


# ---- the stern
def ironclad_stern(m, d, D):
    face = stern()
    steps = 28 if D else 12
    plating(m, face, D, ((0, .4, 1), (0, .26, .62, 1), (0, .3, .6, .82, 1)), (0, .14, .28, .42, .56, .7, .84, 1), steps, (.1, .28), [(i + .5) / 13 for i in range(13)], 1, RUN, 1.3)
    bottom(m, face, steps, -.022)  # below the corners of the plates, which turn sharply here
    joint(m, -7.5 * STUD + G, -1, D, True)
    strap(m, face, 0, 14.6 * STUD, D)
    sockets(m, -7.5 * STUD + G + .1, -7.5 * STUD + G + 2 * STUD, D)
    # Sockets in the counter, for the screws and the rudder.
    y = 10 * PLATE
    for s in (-1, 1):
        for x in (2, 3, 4):
            for u in (7.5, 8.5, 9.5, 10.5) if D else ():
                m.tube(STUD * .36, STUD * .3, y - .004, y + .02, 8, 'iron', matrix=at(s * x * STUD, 0, (u - 7.5) * STUD))
    # The deadwood, with an iron shoe.
    for w, a, mat in ((.115, 0, 'plastic'), (.125, None, 'iron')):
        z = lambda u: (u - 7.5) * STUD
        if a is None:
            out = [(z(2.6), .0), (z(10.9), .07), (z(10.9), .17), (z(2.6), .1)]
        else:
            out = [(z(2), .06), (z(10.85), .12), (z(10.85), 1.42), (z(4), 1.42)]
        m.prism(out, -w, w, mat, .02 if D else 0, seg=1)
    # The deck.
    n = 26 if D else 10
    half = lambda u: 7 * math.sqrt(max(0, 1 - (u / 14.6) ** 4)) * STUD + .02
    us = [14.4 * math.sin(i / n * math.pi / 2) for i in range(n)] + [14.4]
    deck_plate(m, [(max(.03, half(u) - .05), (u - 7.5) * STUD + (G if u == 0 else 0)) for u in us], D)
    inner = lambda u: half(u) - .68

    def ends(x):
        lo, hi = 0, 13.8
        for _ in range(20):
            q = (lo + hi) / 2
            lo, hi = (q, hi) if inner(q) > x and q < 12.6 else (lo, q)
        return -7.5 * STUD + G, (lo - 7.5) * STUD
    planks(m, -5 * STUD, 5 * STUD, -7.5 * STUD + G, 7.5 * STUD, D, ends=ends)
    k = 14 if D else 6
    for s in (-1, 1):
        rail(m, [Vector((s * (inner(12.6 * i / k) + .012), DECK + .002, (12.6 * i / k - 7.5) * STUD + G)) for i in range(k + 1)], .036, .02, 'gold', cut=.004)
    x = inner(12.6) + .03
    m.box(-x, x, DECK - .02, DECK + .012, 5.1 * STUD - .018, 5.1 * STUD + .018, 'gold', 0)
    gunwale(m, face, D, steps)
    sternwalk(m, face, D)
    studs(m, dict(d, connectors=[c for c in d['connectors'] if c['dir'][1] > .5]), 10 if D else 5)


def flame(m, T, r, D, mat='ember', core='coals'):
    """The badge of the forge: a flame with three tongues, flat on z = 0 of T, with a hot heart."""
    out = [(0, -.8), (.45, -.72), (.72, -.38), (.74, .02), (.52, .42), (.46, .12), (.3, .3), (.24, .72), (0, 1.05),
           (-.2, .62), (-.24, .28), (-.42, .1), (-.56, .52), (-.76, .05), (-.7, -.4), (-.45, -.72)]
    flat(m, [(x * r, y * r) for x, y in out], -.004, .012, mat, 0, T)
    flat(m, [(x * r * .5, y * r * .5 - r * .3) for x, y in out], 0, .02, core, 0, T)


WALK = .775  # how high up the side the floor of the sternwalk is


def sternwalk(m, face, D):
    """A gallery of tall lights around the stern, and in front of them a walk with a brass rail."""
    lights = (.4, .475, .55, .625, .7, .775, .85, .925)
    for s in (-1, 1):
        for t in lights:
            T = spot(face, t, .848, s) @ at(0, .014, 0)
            w, h = .1, .175
            arch = [(-w, -h), (w, -h), (w, h - .07), (w * .72, h - .02), (0, h), (-w * .72, h - .02), (-w, h - .07)]
            F = T @ Matrix(((0, 1, 0, 0), (0, 0, 1, 0), (1, 0, 0, 0), (0, 0, 0, 1)))  # x along, y up and z out
            grow = lambda g: [(x * (1 + g / w), y * (1 + g / h)) for x, y in arch]
            ring(m, grow(.042), grow(.0), -.02, .034, 'gold', F, .008 if D else 0)
            flat(m, arch, -.01, .012, 'glow', 0, F)
            if D:
                m.box(-.009, .009, -h, h - .01, .01, .026, 'iron', 0, matrix=F)
                for y in (-.06, .055):
                    m.box(-w, w, y - .008, y + .008, .01, .024, 'iron', 0, matrix=F)
    # The floor grows out of the quarters, and stands on brackets.
    a, n = .36, 26 if D else 10

    def edge(t, out, y):
        p = Vector(face(min(t, 1), WALK))
        # Out along the plan of the stern.
        e = 1e-3
        d_ = Vector(face(min(1, t + e), WALK)) - Vector(face(t - e, WALK))
        o = Vector((d_.z, 0, -d_.x)).normalized() if t < 1 else Vector((0, 0, 1))
        k = smooth((t - a) / .3) * .37 * out
        q = p + o * k
        return Vector((max(0, q.x) if t < 1 else 0, y, q.z))
    ts = [mix(a, 1, i / n) for i in range(n + 1)]
    y = DECK - .56
    for s in (-1, 1):
        side = lambda p: Vector((p.x * s, p.y, p.z))
        skin(m, [[side(edge(t, o, h)) for o, h in ((-.1, y - .02), (.8, y - .05), (1, y - .035), (1, y + .025), (.97, y + .035), (-.1, y + .035))] for t in ts], 'iron')
        skin(m, [[side(edge(t, o, h)) for o, h in ((.05, y + .03), (.9, y + .03), (.9, y + .045), (.05, y + .045))] for t in ts[2:]], 'timber')
        rail(m, [side(edge(t, 1.015, y)) for t in ts], .03, .05, 'gold', cut=.008)
        tuber(m, [side(edge(t, .93, y + .52)) for t in ts[2:]], .021, 'gold', 7 if D else 4)
        tuber(m, [side(edge(t, .93, y + .28)) for t in ts[2:]], .012, 'gold', 5 if D else 3)
        posts = 11 if D else 6
        for i in range(posts):
            t = mix(a + .07, .985, i / (posts - 1))
            p = side(edge(t, .93, y + .03))
            m.lathe([(.034, 0), (.03, .03), (.014, .06), (.013, .24), (.024, .27), (.013, .3), (.013, .47)] if D else [(.02, 0), (.015, .48)], 7 if D else 4, 'gold', Matrix.Translation(p))
            m.ball(.03, 'gold', Matrix.Translation(p + Vector((0, .5, 0))), 7 if D else 4, 4 if D else 3)
        for i in range(6 if D else 3):
            # Scrolled brackets down to the armor.
            t = mix(.56, .97, i / (5 if D else 2))
            p, q, r_ = edge(t, .9, y - .04), edge(t, 0, y - .04), edge(t, .0, y - .4)
            rail(m, [side(p), side(p.lerp(r_, .35) + (q - r_) * .08), side(r_)], .05, .045, 'gold', across=side(Vector((p - q)).cross(Vector((0, 1, 0)))).normalized() if (p - q).length > .02 else (1, 0, 0), cut=.01)
    # The ship's plate, with nothing on it.
    for s in (-1, 1):
        patch(m, face, .9, 1, 5 if D else 2, .926, .994, 'gold', .055, .05, side=s, facing=0, cut=.01)
        patch(m, face, .908, 1, 5 if D else 2, .937, .983, 'iron', .066, .03, side=s, facing=0, cut=.006)
    q = Vector(face(1, .96))
    lo, hi = Vector(face(1, .93)).y, Vector(face(1, .99)).y
    m.box(-.13, .13, lo, hi, q.z - .04, q.z + .057, 'gold', 0)
    m.box(-.13, .13, mix(lo, hi, .16), mix(lo, hi, .84), q.z, q.z + .068, 'iron', 0)
    # The sternpost covers the seam where the two sides meet.
    p = [Vector(face(1, v)) for v in (.44, .5, .58, .66, .72)]
    rail(m, [Vector((0, q.y, q.z + .012)) for q in p], .15, .11, 'gold', cut=.02)
    p = [Vector(face(1, v)) for v in (.79, .85, .94)]
    rail(m, [Vector((0, q.y, q.z + .012)) for q in p], .13, .07, 'gold', cut=.02)
    q = edge(1, 1, y)
    B = at(0, y + .28, q.z + .015) @ OUT['+z']
    m.cyl(.2, -.03, .02, 22 if D else 9, 'gold', .012 if D else 0, B)
    m.cyl(.16, .01, .034, 22 if D else 9, 'iron', .006 if D else 0, B)
    flame(m, B @ at(0, .03, .02) @ rot('X', -90), .13, D)
