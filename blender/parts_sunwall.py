"""The wall of sun paths: stones, tiles with a channel for the light, the basalt board and its frame. Everything lies flat with
its face up. FACE turns the temple's wall ornaments to lie there too, with -z as the way up the wall."""
from parts_shared import G
from temple_reliefs import *

FACE = rot('X', -90)
MATERIAL = dict(gold='gold', bronze='gold', navy='enamel', lapis='enamel', pale='panel', white='panel', teal='plastic', dark='dark', glow='glow')
RIM, LIP, HALF, FLOOR = .02, .015, .056, .09  # of a tile: its gold edge, the channel's gold lips, half the channel, its floor
BEND = .15  # the radius the middle of the channel turns with


class Jeweler(Carver):
    """The temple's carver, in the finishes that pieces have. Teal stands for the color the player paints."""

    def use(self, col):
        return MATERIAL[col]


def carver(m, D):
    m.tint = (1, 1, 1)
    return Jeweler(m, 0 if D else 1)


def clean(m, ao=False):
    """The shade of every face is what `m.tint` was when it was drawn, and no smears spread from the inlays of large flat faces."""
    finish = m.finish
    m.finish = lambda name, **more: finish(name, **{**more, 'ao': ao, 'tinted': True})


def edged(c, w, l, high, wide, col='gold', y0=0):
    """A rim around a piece, half its sizes w and l."""
    w, l = w - G, l - G
    for a, b, p, q in ((-w, w, -l, -l + wide), (-w, w, l - wide, l), (-w, -w + wide, -l + wide, l - wide), (w - wide, w, -l + wide, l - wide)): c.slab(FACE, a, b, p, q, y0, high, col, .006)


BLACK = (.32, .37, .48)  # of the dark finish: near black and cool, so that the stones burn in it


def base(m, w, l, high, mat, D):
    m.tint = BLACK if mat == 'dark' else (1, 1, 1)
    m.box(-w + G, w - G, 0, high, -l + G, l - G, mat, 0, hollow=.05 if D else 0)
    m.tint = (1, 1, 1)


def gem(m, D):
    """A brilliant: a girdle of sixteen, a table of eight, and three rows of facets between, each in a shade of its own as in a
    cut stone, that no light in the room has to make."""
    ring = lambda q, r, y, t=0: [(r * math.cos((i + t) / q * math.tau), y, -r * math.sin((i + t) / q * math.tau)) for i in range(q)]
    low, girdle, mid, table = ring(16, .19, .165), ring(16, .222, .196), ring(8, .172, .25, .5), ring(8, .112, .27)
    faces = []
    for i in range(16 if D else 0): faces.append(((low[i - 1], low[i], girdle[i], girdle[i - 1]), .4))
    for i in range(8):
        j = (i + 1) % 8
        g0, g1, g2 = girdle[2 * i], girdle[2 * i + 1], girdle[(2 * i + 2) % 16]
        if D: faces += [((g0, g1, mid[i]), (.5, .72)[i % 2]), ((g1, g2, mid[i]), (.95, .56)[i % 2]), ((g2, mid[j], table[j]), .66), ((g2, table[j], mid[i]), 1), ((mid[i], table[j], table[i]), (.78, .6)[i % 2])]
        else: faces.append(((girdle[2 * i - 2], g0, table[i], table[i - 1]), (.6, .95)[i % 2]))
    faces.append((table, .5))
    for points, shade in faces:
        b = bmesh.new(); b.faces.new([b.verts.new(p) for p in points])
        m.tint = (shade,) * 3
        m.add(b, 'plastic', smooth=False)
    m.tint = (1, 1, 1)


def sun_stone(m, d, D):
    """A cut jewel in a rayed setting. What glows is the star in its table and the ring of light that shows around its girdle."""
    c = carver(m, D)
    clean(m, True)
    n = 32 if D else 12
    base(m, STUD, STUD, .13, 'dark', D)
    edged(c, STUD, STUD, .166, .026)
    # A dark ground, so that the stone burns in it; a corner of its own color in gold on each side, and rays between.
    m.tint = BLACK
    c.relief(FACE, [(x * .32, y * .32) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], .148, 'dark', 0, .1)
    m.tint = (1, 1, 1)
    for q in range(4):
        R = FACE @ rot('Z', q * 90)
        c.relief(R, [(.312, .312), (.168, .312), (.255, .255), (.312, .168)], .16, 'gold', .003 if D else 0, .14)
        c.relief(R, [(.302, .302), (.198, .302), (.262, .262), (.302, .198)], .166, 'teal', 0, .14)
        if D: c.relief(R @ at(.286, .286, 0), disc(.011, 8), .176, 'pale', .004, .14)
    for i in range(24 if D else 8):
        k = 1 if D else 3
        a = i * 15 * k
        if D and a % 90 == 45: continue
        tall = a % 45 == 0 or a % 90 in (30, 60)
        r = .318 if a % 90 == 0 else .325 if tall else .304
        c.relief(FACE @ rot('Z', a), [(-.017, .25), (.017, .25), (.012, r - .028), (0, r), (-.012, r - .028)], .18 if tall else .17, 'gold' if tall else 'pale', .005 if D else 0, .14)
    # The setting: a heavy gold cup in two steps with a beaded edge, higher than the stone's girdle, and light at the bottom of it.
    c.turned(Matrix(), [(.29, .14), (.29, .178), (.283, .188), (.268, .19), (.268, .222), (.262, .234), (.25, .238), (.238, .233), (.233, .22), (.233, .15)], n, 'gold')
    c.turned(Matrix(), [(.235, .172), (.15, .172)], n, 'glow')
    for i in range(32 if D else 0): c.ball(rot('Y', i * 11.25) @ at(0, .19, .2795), .0105, 'gold', 6)
    gem(m, D)
    for i in range(8 if D else 0): c.skin([[(x, y, z) for x, y in ((-w, h - .014), (w, h - .014), (w * .5, h), (-w * .5, h))] for z, h, w in ((.25, .244, .017), (.215, .25, .013), (.186, .262, .006))], 'gold', False, rot('Y', 22.5 + i * 45))
    # The heart: a star that lies in the table.
    c.relief(FACE, disc(.094, 16 if D else 8), .2725, 'gold', 0, .26)
    k = 8
    c.relief(FACE, [(r * math.sin(i * math.pi / k), r * math.cos(i * math.pi / k)) for i in range(2 * k) for r in ((.09, .052)[i % 2],)], .2765, 'glow', .003 if D else 0, .26)


CHAIN = .205  # from the middle of a tile to the middle of the inlay on each side
EDGE = .036  # how wide the dark border inside the rim is


def inlaid(c, x, y, turn=0):
    """A white stone with a gold heart, set in gold between two leaves."""
    T = FACE @ at(x, y, 0) @ rot('Z', turn)
    for k, col, h in ((1, 'gold', PLATE + .0015), (.8, 'pale', PLATE + .003), (.4, 'gold', PLATE + .0045)): c.relief(T, [(.05 * k, 0), (0, .085 * k), (-.05 * k, 0), (0, -.085 * k)], h, col, 0, PLATE - .02)
    for s in (0, 180):
        for q in (-1, 1): c.relief(T @ rot('Z', s) @ at(0, .088, 0) @ rot('Z', q * 34), leaf(.062, .026, 3), PLATE + .002, 'gold', 0, PLATE - .02)


def bead(c, x, y):
    c.relief(FACE @ at(x, y, 0), disc(.0135, 8), PLATE + .002, 'gold', 0, PLATE - .02); c.relief(FACE @ at(x, y, 0), disc(.008, 6), PLATE + .0035, 'pale', 0, PLATE - .02)


def sun_tile(m, d, D):
    """Enamel between gold edges, with a channel down the middle and a chain of inlay on each side that run on from tile to tile."""
    c = carver(m, D)
    clean(m)
    w, l = STUD - G, d['d'] * STUD / 2 - G
    base(m, STUD, l + G, FLOOR - .004, 'plastic', D)
    c.slab(FACE, -HALF, HALF, -l, l, FLOOR - .01, FLOOR, 'dark', 0)
    if D: c.slab(FACE, -.006, .006, -l, l, FLOOR - .004, FLOOR + .003, 'gold', 0)
    for s in (-1, 1):
        run = lambda a, b, y0, y1, h, col, cut=0, z=FLOOR - .01: c.slab(FACE, *sorted((s * a, s * b)), y0, y1, z, h, col, cut)
        run(w - RIM, w, -l, l, PLATE + .003, 'gold', .005, 0)
        run(HALF, HALF + LIP, -l, l, PLATE + .003, 'gold', .004)
        run(w - RIM - EDGE, w - RIM, -l, l, PLATE - .003, 'navy')
        run(HALF + LIP, w - RIM - EDGE, -l, l, PLATE, 'teal')
        run(w - RIM - EDGE - .004, w - RIM - EDGE + .005, -l, l, PLATE + .002, 'gold')
        for i in range(d['d'] // 2 if D else 0):
            y = (i + .5) * 2 * STUD - d['d'] * STUD / 2
            inlaid(c, s * CHAIN, y)
            for e in (-1, 1):
                run(CHAIN - .003, CHAIN + .003, *sorted((y + e * .135, y + e * (STUD - G))), PLATE + .0015, 'gold')
                bead(c, s * CHAIN, y + e * .235)


def sun_tile_corner(m, d, D):
    """The same, turning from the -z side to the +x side."""
    c = carver(m, D)
    clean(m)
    w = STUD - G
    base(m, STUD, STUD, FLOOR - .004, 'plastic', D)
    n = 8 if D else 3

    def line(o, end=w):
        """The channel's middle moved over by o, away from the inside of the turn. In the face's x and y, where the way in is +y."""
        r = BEND + o
        arc = [(BEND - r * math.cos(i / n * math.pi / 2), BEND - r * math.sin(i / n * math.pi / 2)) for i in range(n + 1)]
        return [(-o, end)] + arc + [(end, -o)]
    band = lambda a, b, h, col, cut=0: c.relief(FACE, line(a) + line(b)[::-1], h, col, cut, FLOOR - .01)
    band(-HALF, HALF, FLOOR, 'dark')
    if D: band(-.006, .006, FLOOR + .003, 'gold')
    for a, b in ((HALF, HALF + LIP), (-HALF - LIP, -HALF)): band(a, b, PLATE + .003, 'gold')
    e, k = w - RIM, w - RIM - EDGE
    c.relief(FACE, line(HALF + LIP) + [(w, -k), (-k, -k), (-k, w)], PLATE, 'teal', 0, FLOOR - .01)
    c.relief(FACE, line(-HALF - LIP) + [(w, k), (k, k), (k, w)], PLATE, 'teal', 0, FLOOR - .01)
    for x0, x1, y0, y1 in ((-e, -k, -k, w), (-e, w, -e, -k), (k, e, k, w), (e, w, k, e)): c.slab(FACE, x0, x1, y0, y1, FLOOR - .01, PLATE - .003, 'navy', 0)
    for x0, x1, y0, y1 in ((-k - .005, -k + .004, -k + .004, w), (-k - .005, w, -k - .005, -k + .004), (k - .004, k + .005, k - .004, w), (k + .005, w, k - .004, k + .005)): c.slab(FACE, x0, x1, y0, y1, FLOOR - .01, PLATE + .002, 'gold', 0)
    c.slab(FACE, -w, -e, -w, w, 0, PLATE + .003, 'gold', .005); c.slab(FACE, -e, w, -w, -e, 0, PLATE + .003, 'gold', .005)
    c.slab(FACE, e, w, e, w, 0, PLATE + .003, 'gold', .004)
    if not D: return
    # The chain goes around the outside of the turn; a small sun fills the corner, and a stone the inside.
    band(CHAIN - .003, CHAIN + .003, PLATE + .0015, 'gold')
    r = BEND + CHAIN
    for a in (22.5, 67.5): bead(c, BEND - r * math.cos(math.radians(a)), BEND - r * math.sin(math.radians(a)))
    for x, y in ((-CHAIN, .235), (.235, -CHAIN)): bead(c, x, y)
    T = FACE @ at(-k, -k, 0)
    for i in range(7): c.relief(T @ rot('Z', -6 - i * 13), [(-.008, .062), (.008, .062), (0, .118 if i % 2 == 0 else .095)], PLATE + .003, 'gold' if i % 2 == 0 else 'pale', 0, PLATE - .02)
    c.relief(T, [(0, 0)] + [(.054 * math.cos(i / 6 * math.pi / 2), .054 * math.sin(i / 6 * math.pi / 2)) for i in range(7)], PLATE + .004, 'gold', .003, PLATE - .02)
    q = .178
    for k_, col, h in ((1, 'gold', .0015), (.76, 'pale', .003), (.38, 'gold', .0045)): c.relief(FACE @ at(q, q, 0), [(.055 * k_, 0), (0, .055 * k_), (-.055 * k_, 0), (0, -.055 * k_)], PLATE + h, col, 0, PLATE - .02)
    for x0, x1, y0, y1 in ((CHAIN - .003, CHAIN + .003, .26, w), (.26, w, CHAIN - .003, CHAIN + .003)): c.slab(FACE, x0, x1, y0, y1, PLATE - .02, PLATE + .0015, 'gold', 0)
    for x, y in ((CHAIN, .26), (.26, CHAIN)): bead(c, x, y)


def sunwall_board(m, d, D):
    """Black basalt with a gold line around every cell of two by two, and a star in the middle of each."""
    c = carver(m, D)
    w, l = d['w'] * STUD / 2, d['d'] * STUD / 2
    base(m, w, l, PLATE - .003, 'dark', D)
    line = lambda a, b, p, q: c.slab(FACE, max(a, -w + G), min(b, w - G), max(p, -l + G), min(q, l - G), PLATE - .02, PLATE - .0005, 'gold', 0)
    for i in range(d['w'] // 2 + 1): line(-w + i * 2 * STUD - .0065, -w + i * 2 * STUD + .0065, -l, l)
    for k in range(d['d'] // 2 + 1):
        for i in range(d['w'] // 2): line(-w + i * 2 * STUD + .0065, -w + (i + 1) * 2 * STUD - .0065, -l + k * 2 * STUD - .0065, -l + k * 2 * STUD + .0065)
    for i in range(d['w'] // 2):
        for k in range(d['d'] // 2):
            T = FACE @ at(-w + (2 * i + 1) * STUD, -l + (2 * k + 1) * STUD, 0)
            pts = [((.062, .018)[j % 2] * math.sin(j * math.pi / 4), (.062, .018)[j % 2] * math.cos(j * math.pi / 4)) for j in range(8)]
            c.relief(T, pts, PLATE - .0005, 'gold', 0, PLATE - .02)
    m.tint = BLACK
    for q in d['connectors']:
        if q['type'] == 'stud': m.stud(q['pos'][0], PLATE - .003, q['pos'][2], 12 if D else 6, 'dark')


HIGH = 3 * PLATE


def sunwall_edge(m, d, D):
    """The top or bottom of the frame: a gilded roll outside, blue enamel with cut stones, and a bright lip against the field."""
    c = carver(m, D)
    w, l = 2 * STUD - G, STUD / 2 - G
    base(m, 2 * STUD, STUD / 2, HIGH - .09, 'dark', D)
    c.slab(FACE, -w, w, -l + .05, l - .1, HIGH - .1, HIGH - .05, 'navy', 0)
    c.slab(FACE, -w, w, -l, -l + .05, 0, HIGH - .02, 'gold', .012)
    k = 7 if D else 3
    arc = [(-l + .055 - .055 * math.cos(i / k * math.pi), HIGH - .06 + .055 * math.sin(i / k * math.pi)) for i in range(k + 1)]
    c.skin([[(x, y, z) for z, y in [(-l, HIGH - .1)] + arc + [(-l + .11, HIGH - .1)]] for x in (-w, w)], 'gold')
    for i in range(8):
        x = (i - 3.5) * STUD / 2
        if i % 2: c.relief(FACE, [(x + a * .062, -.026 + b * .055) for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))], HIGH - .03, 'pale', .006 if D else 0, HIGH - .06); c.relief(FACE, [(x + a * .03, -.026 + b * .027) for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))], HIGH - .02, 'gold', 0, HIGH - .06)
        elif D: c.slab(FACE, x - .034, x + .034, -.074, .022, HIGH - .06, HIGH - .036, 'teal', .006); c.slab(FACE, x - .012, x + .012, -.074, .022, HIGH - .06, HIGH - .03, 'gold', .003)


def panel(m, d, D):
    """The bed of a side panel: basalt, two gold edges with a painted line between them, and a blue ground at 0 in the frame it gives back."""
    c = carver(m, D)
    w, l = d['w'] * STUD / 2, d['d'] * STUD / 2
    base(m, w, l, HIGH - .13, 'dark', D)
    P = FACE @ at(0, 0, HIGH - .12)
    c.slab(P, -w + .03, w - .03, -l + G, l - G, -.02, 0, 'navy', 0)
    for s in (-1, 1):
        for a, b, h, col in ((G, .055, .1, 'gold'), (.055, .115, .06, 'teal'), (.115, .14, .08, 'gold')): c.slab(P, *sorted((s * (w - a), s * (w - b))), -l + G, l - G, -.02, h, col, .008)
        for i in range(d['d'] * 2 if D else 0): c.relief(P, disc(.016, 8, s * (w - .085), -l + (i + .5) * STUD / 2), .072, 'pale', .004, .05)
    return c, P, w, l


def sunwall_sun(m, d, D):
    """The sun in a ring of cut stones, with a flower in each corner."""
    c, P, w, l = panel(m, d, D)
    for y in (-1, 1): c.slab(P, -w + .14, w - .14, *sorted((y * (l - G), y * (l - .03))), -.02, .06, 'gold', .008)
    c.sun(P, .335, 24, 0, 'gold', long=.38, fine=True)
    for x in (-1, 1):
        for y in (-1, 1): c.lotus(P @ at(x * .435, y * .51, 0) @ rot('Z', -x * (45 if y > 0 else 135)) @ at(0, -.04, 0), .19, 0, fine=True)


def sunwall_lotus(m, d, D):
    """A lotus that opens on a tall stalk between two buds, with a small sun over it. It grows toward -z."""
    c, P, w, l = panel(m, d, D)
    foot = -l + .1
    c.ribbon(P, [(0, foot), (0, .12)], .034, .03, 'teal')
    for s in (-1, 1):
        c.ribbon(P, [(p.x, p.y) for p in smooth_line([(s * .02, foot, 0), (s * .2, foot + .16, 0), (s * .3, foot + .5, 0), (s * .33, foot + .75, 0)], 3 if D else 1)], .026, .025, 'teal')
        B = P @ at(s * .335, foot + .74, 0) @ rot('Z', -s * 8)
        for a, col, h in ((-20, 'teal', .035), (20, 'teal', .035), (0, 'gold', .055)): c.relief(B @ rot('Z', a), leaf(.27, .11, 5), h, col, .008 if D else 0)
        for i in range(2 if D else 1): c.relief(P @ at(0, foot + .28 + i * .33, 0) @ rot('Z', -s * 58), leaf(.25, .095, 5), .04, 'gold' if i else 'teal', .008 if D else 0)
        c.lotus(P @ at(s * .36, foot + .06, 0), .26, 0, fine=True)
    c.relief(P, [(-.13, foot - .07), (.13, foot - .07), (.05, foot + .1), (-.05, foot + .1)], .06, 'gold', .01 if D else 0)
    c.lotus(P @ at(0, .16, 0), .5, 0, fine=True)
    c.sun(P @ at(0, .735, 0), .078, 12, 0, 'gold') if D else c.relief(P @ at(0, .735, 0), disc(.09, 8), .03, 'gold')
