"""The upperworks of the forged flagship: the furnace citadel, the helm and the raked funnels.
The solid shapes are in src/core/catalog/ironclad-dress.ts.
"""
from parts_ironclad_hull import flame
from parts_ironclad_shapes import *

ROOF = 8 * PLATE


def wall(z0, z1, lean, w):
    """A side of the citadel: it leans in toward the roof."""
    return lambda t, v: (w - lean * v, .02 + v * (ROOF - .16), mix(z0, z1, t))


def casemate(m, T, bow, D):
    """A gun port: a round shield that stands out of the wall, two shutters folded back, and a short gun laid forward along the side.
    T stands at the foot of the wall, x along it, y up and z out. `bow` is the way along x that the bow lies."""
    n = 14 if D else 7
    arc = lambda r, k=1: [(r * math.cos(a), r * k * math.sin(a)) for a in (math.pi * i / n for i in range(n + 1))]
    for y0, y1, r, mat, c in ((.12, .3, .33, 'plastic', .014), (.62, .84, .33, 'plastic', .014), (.08, .14, .36, 'iron', .012), (.29, .335, .35, 'gold', .008), (.585, .63, .35, 'gold', .008), (.83, .88, .355, 'iron', .012)):
        pts = arc(r, .62)
        m.prism(pts, y0, y1, mat, c if D else 0, seg=1, matrix=T @ Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    # The fire behind the opening, and the posts of it.
    skin(m, [[T @ Vector((p, y, q)) for p, q in arc(.25, .5) + [(0, -.02)]] for y in (.32, .6)], 'ember')
    for a in (12, 62, 118, 168):
        p, q = .315 * math.cos(math.radians(a)), .315 * .62 * math.sin(math.radians(a))
        m.rod(T @ Vector((p, .32, q)), T @ Vector((p, .6, q)), .02, 'iron', 6 if D else 4)
    # Shutters, thrown back against the wall.
    for s in (-1, 1):
        S = T @ at(s * .46, .46, .03) @ rot('Y', s * 7)
        m.box(-.09, .09, -.16, .16, -.01, .02, 'iron', .01 if D else 0, seg=1, matrix=S)
        for y in (-.1, .1) if D else ():
            m.box(-.1, .09, y - .015, y + .015, .015, .03, 'gold', .004, seg=1, matrix=S)
    G_ = T @ at(bow * .06, .46, .1) @ rot('Y', 90 * bow - bow * 24) @ rot('X', 90)
    k = 14 if D else 7
    m.lathe([(0, .0), (.075, .0), (.075, .2), (.06, .23), (.056, .42), (.048, .45), (.044, .6), (.06, .62), (.06, .665), (.036, .67), (.03, .62), (0, .61)], k, 'iron', G_)
    for y in (.21, .44):
        m.lathe([(.05, y - .02), (.078 - .1 * (y - .21), y - .014), (.078 - .1 * (y - .21), y + .014), (.05, y + .02)], k, 'gold', G_)


def ironclad_citadel(m, d, D):
    w = 4 * STUD - G
    z0, z1 = -10 * STUD + G, 7 * STUD
    face = wall(z0 + .1, z1 - .05, .1, w - .05)
    m.box(-w + .16, w - .16, .02, ROOF - .1, z0 + .14, z1 - .1, 'dark', 0)
    # A heavy foot all the way around.
    for s in (-1, 1):
        m.box(s * (w - .06) - .06, s * (w - .06) + .06, 0, .15, z0 + .3, z1, 'iron', .02 if D else 0, seg=1)
    fires, guns = (.185, .5, .815), (.335, .665)
    cuts = (0, .1, .27, .4, .6, .73, .9, 1)
    turned = Matrix(((0, 1, 0, 0), (0, 0, 1, 0), (1, 0, 0, 0), (0, 0, 0, 1)))  # x along the wall, y up and z out
    for s in (-1, 1):
        heads = []
        for t0, t1 in zip(cuts, cuts[1:]) if D else ((0, 1),):
            patch(m, face, t0 + .001, t1 - .001, 1, 0, 1, side=s, thick=.09, cut=.014)
        for t in cuts[1:-1]:
            # A buttress over each seam, bolted down.
            T = spot(face, t, .5, s)
            half = (ROOF - .16) / 2
            m.box(-half + .02, half, .0, .06, -.05, .05, 'iron', .014 if D else 0, seg=1, matrix=T)
            if D:
                heads += [T @ at(-half + .16 + k * .2, .06, 0) for k in range(5)]
        rivets(m, heads, .02, .013, 'gold')
        for t in fires:
            # The one in the middle is a pair of mouths under one brass hood.
            twin = t == .5
            for o in (-.29, .29) if twin else (0,):
                furnace(m, spot(face, t, 0, s) @ at(.25, .012, o) @ turned, .46, .6 if twin else .54, D)
            if twin:
                m.prism([(.01, 0), (.1, 0), (.1, .03), (.01, .08)], -.66, .66, 'gold', .008 if D else 0, seg=1, matrix=spot(face, t, 0, s) @ at(.89, 0, 0) @ turned)
            elif D:
                m.box(-.025, .025, 0, .035, -.16, .16, 'gold', .008, seg=1, matrix=spot(face, t, .93, s))
        for t in guns:
            casemate(m, spot(face, t, 0, s) @ at(.0, .012, 0) @ turned, s, D)
        # At the ends: a coaling scuttle before, and a door abaft.
        T = spot(face, .05, .4, s)
        m.cyl(.13, -.01, .03, 18 if D else 8, 'gold', .008 if D else 0, T)
        m.cyl(.105, .02, .045, 18 if D else 8, 'iron', .008 if D else 0, T)
        m.box(-.07, .07, .04, .062, -.012, .012, 'gold', .004 if D else 0, seg=1, matrix=T)
        port(m, spot(face, .05, .78, s) @ at(0, .012, 0), .075, D)
        T = spot(face, .95, 0, s) @ at(0, .012, 0) @ turned
        flat(m, [(-.21, .1), (.21, .1), (.21, .84), (.14, .92), (-.14, .92), (-.21, .84)], -.01, .028, 'iron', .012 if D else 0, T)
        m.box(-.07, .07, .6, .72, .025, .04, 'ember', 0, matrix=T)
        if D:
            m.torus(.05, .01, 12, 5, 'gold', T @ at(0, .42, .045) @ OUT['+z'])
            for y in (.24, .76):
                m.box(-.23, -.12, y - .02, y + .02, .02, .045, 'gold', .005, seg=1, matrix=T)
    # The front is a glacis that slopes back, with the badge of the forge on it.
    front = [(-w + .05, .02), (w - .05, .02), (w - .15, ROOF - .1), (-w + .15, ROOF - .1)]
    F = at(0, 0, z0 + .16) @ OUT['-z'] @ rot('X', 90)
    F = at(0, 0, z0 + .06) @ rot('Y', 180) @ rot('X', -5)
    flat(m, front, -.12, .02, 'plastic', .014 if D else 0, F)
    m.box(-w + .1, w - .1, 0, .15, z0, z0 + .12, 'iron', .02 if D else 0, seg=1)
    if D:
        rivets(m, [F @ at(s * (w - .13 - .1 * y / ROOF), y, .02) @ OUT['+z'] for s in (-1, 1) for y in (.22, .4, .58, .76, .92)], .022, .013, 'gold')
    B = F @ at(0, .56, .02)
    m.cyl(.36, -.02, .03, 32 if D else 12, 'gold', .014 if D else 0, B @ OUT['+z'])
    m.cyl(.3, .02, .045, 32 if D else 12, 'iron', .008 if D else 0, B @ OUT['+z'])
    flame(m, B @ at(0, .01, .045), .24, D)
    for s in (-1, 1):
        furnace(m, F @ at(s * .82, .28, .02), .42, .5, D, 3)
        if D:
            for i in range(3):
                m.box(s * .4, s * (.6 + .06 * i), .4 + .14 * i, .44 + .14 * i, .015, .04, 'gold', .006, seg=1, matrix=F) if s > 0 else \
                    m.box(s * (.6 + .06 * i), s * .4, .4 + .14 * i, .44 + .14 * i, .015, .04, 'gold', .006, seg=1, matrix=F)
    # The roof stands out over the walls, on brackets, with a brass edge.
    m.box(-w, w, ROOF - .13, ROOF, z0, z1 - .005, 'plastic', .012 if D else 0, seg=1)
    for s in (-1, 1):
        m.box(s * w - (.03 if s > 0 else 0), s * w + (.03 if s < 0 else 0), ROOF - .095, ROOF - .04, z0 + .01, z1 - .02, 'gold', 0)
    m.box(-w + .01, w - .01, ROOF - .095, ROOF - .04, z0 - .001, z0 + .02, 'gold', 0)
    planks(m, -2.95 * STUD, 2.95 * STUD, z0 + .1, z1 - .1, D, y=ROOF)
    # The after end: a wall with a door on each side of the steps.
    E = at(0, 0, z1 - .06)
    flat(m, [(-w + .05, .02), (w - .05, .02), (w - .15, ROOF - .1), (-w + .15, ROOF - .1)], -.06, .02, 'plastic', .012 if D else 0, E)
    for s in (-1, 1):
        port(m, E @ at(s * 1.03, .66, .02) @ OUT['+z'], .13, D)
        if D:
            rivets(m, [E @ at(s * 1.24, y, .02) @ OUT['+z'] for y in (.2, .4, .6, .8)], .02, .013, 'gold')
    # Three steps, with brass nosings and a glow under each.
    for i, h in enumerate((6, 4, 2)):
        a = z1 + i * STUD
        y = h * PLATE
        m.box(-2 * STUD, 2 * STUD, 0, y, a, a + STUD - .001, 'plastic', .01 if D else 0, seg=1)
        m.box(-2 * STUD + .02, 2 * STUD - .02, y - .035, y + .006, a + STUD - .045, a + STUD + .004, 'gold', .006 if D else 0, seg=1)
        m.box(-.5, .5, y - .17, y - .08, a + STUD - .01, a + STUD + .004, 'ember', 0)
        if D:
            for x in (-.3, -.1, .1, .3):
                m.box(x - .015, x + .015, y - .18, y - .07, a + STUD - .005, a + STUD + .012, 'iron', 0)
            for k in range(6):
                m.box(-.6, .6, y, y + .008, a + .04 + k * .043, a + .06 + k * .043, 'iron', 0)
    for s in (-1, 1):
        # A handrail beside them.
        x = s * (2 * STUD - .04)
        top, low = Vector((x, ROOF + .02, z1 + .0)), Vector((x, 2 * PLATE + .55, z1 + 2.5 * STUD))
        tuber(m, [(x, ROOF - .02, z1 - .03), (x, ROOF + .5, z1 - .02), (x, ROOF + .55, z1 + .08), (x, 4 * PLATE + .6, z1 + 1.4 * STUD), (x, 2 * PLATE + .52, z1 + 2.6 * STUD), (x, 2 * PLATE + .42, z1 + 2.72 * STUD), (x, 2 * PLATE, z1 + 2.72 * STUD)],
              .026, 'gold', 7 if D else 4)
    studs(m, d, 9 if D else 5)


# ---- the helm
def ironclad_helm(m, d, D):
    """A captain's chair in iron and leather. The wheel that turns is `iron_wheel`."""
    w = STUD - G
    s, n = (2, 16) if D else (1, 8)
    m.box(-w, w, 0, .09, -w, w, 'iron', .012 if D else 0, hollow=.07 if D else 0, seg=1)
    m.box(-w + .03, w - .03, .085, .11, -w + .05, w - .03, 'gold', .008 if D else 0, seg=1)
    m.box(-.24, .24, .1, .2, -.24, .24, 'plastic', .035 if D else 0, seg=3)
    for x in (-.3, .3):
        # Arms that roll over at the front.
        m.box(x - .03, x + .03, .1, .33, -.2, .3, 'iron', .012 if D else 0, seg=1)
        path = [Vector((x, .35, .27)), Vector((x, .36, .02)), Vector((x, .35, -.17)), Vector((x, .31, -.24)), Vector((x, .25, -.24)), Vector((x, .235, -.19))]
        rail(m, path, .085, .04, 'gold', cut=.01)
        if D:
            rivets(m, [at(x + (.03 if x > 0 else -.03), y, z) @ OUT['+x' if x > 0 else '-x'] for y in (.16, .28) for z in (-.15, 0, .15)], .014, .01, 'gold')
    back = [(-.31, .1), (.31, .1), (.32, .62), (.27, .84), (.12, .95), (0, .97), (-.12, .95), (-.27, .84), (-.32, .62)]
    flat(m, back, .235, .305, 'iron', .014 if D else 0)
    ring(m, back, [(x * .88, .1 + (y - .1) * .95) for x, y in back], .29, .318, 'gold', Matrix.Identity(4), .006 if D else 0)
    ring(m, [(-x, y) for x, y in back], [(-x * .88, .1 + (y - .1) * .95) for x, y in back], .0, .03, 'gold', at(0, 0, .24) @ rot('Y', 180), .006 if D else 0)
    # Buttoned leather.
    for i, y in enumerate((.3, .47, .64) if D else (.47,)):
        for x in (-.125, .125) if D else (0,):
            a, b = (.115, .075) if D else (.24, .27)
            m.box(x - a, x + a, y - b, y + b, .185, .245, 'plastic', .035 if D else 0, seg=3)
    if D:
        m.box(-.15, .15, .74, .87, .195, .245, 'plastic', .035, seg=3)
        rivets(m, [at(0, y, .2) @ OUT['-z'] for y in (.385, .555)], .018, .012, 'gold', 6)
    flame(m, at(0, .56, .306), .2, D)
    # The column of the helm.
    p = d['p']
    T = at(0, p['y'], p['z']) @ rot('X', p['tilt'])
    foot, top = Vector((0, .09, -w + .06)), T @ Vector((0, -.05, 0))
    m.box(-.08, .08, .085, .135, -w + .005, -w + .12, 'gold', .012 if D else 0, seg=1)
    m.rod(foot, top, .026, 'iron', n)
    for f in (.2, .9) if D else (.9,):
        m.rod(foot + (top - foot) * (f - .05), foot + (top - foot) * (f + .05), .034, 'gold', n)


def iron_wheel(d, D):
    """The wheel of a ship: a timber rim bound in brass, and eight spokes that run on to a grip each."""
    p, m = d['p'], Mesh()
    r = p['r']
    T = at(0, p['y'], p['z']) @ rot('X', p['tilt'])
    n = 36 if D else 14
    m.lathe([(r - .018, -.012), (r - .009, -.018), (r + .009, -.018), (r + .018, -.012), (r + .018, .012), (r + .009, .018), (r - .009, .018), (r - .018, .012), (r - .018, -.012)], n, 'timber', T)
    for q in (r - .018, r + .018) if D else ():
        m.torus(q, .006, n, 5, 'gold', T)
    m.cyl(.052, -.05, .018, 18 if D else 8, 'gold', .01 if D else 0, T)
    m.cyl(.03, .012, .028, 14 if D else 6, 'ember', .005 if D else 0, T)
    for i in range(8):
        R = T @ rot('Y', i * 45 + 22.5) @ rot('Z', -90)
        if D:
            m.lathe([(.013, .04), (.009, .08), (.013, .115), (.009, r - .015)], 7, 'gold', R)
            m.lathe([(.012, r + .015), (.0145, r + .024), (.009, r + .032), (.0135, r + .055), (.009, r + .072), (0, r + .075)], 7, 'gold' if i else 'ember', R)
        else:
            m.box(-.01, .01, .04, r + .07, -.01, .01, 'gold', 0, matrix=R)
    return m


# ---- the funnel
def ironclad_funnel(m, d, D):
    """An oval stack that leans aft, in courses of riveted plate, with brass hoops, a steam pipe and fire in its throat.
    It is drawn 23 plates high, and made as low as it has to be for the captain to be seen over it from astern."""
    n = 28 if D else 12
    rake = .078 * STUD / PLATE  # meters aft for each meter up
    c = lambda y: -.6 * STUD + rake * (y - PLATE)

    def hoop(rows, mat, smooth_=True, close=True):
        """`rows` are (height, half the width). It is .11 deeper than wide. Closed, it has a lid at both ends, which whoever looks down the throat would see."""
        rings = [[(w * math.cos(a), y, c(y) + (w + .11) * math.sin(a)) for a in (i / n * math.tau for i in range(n))] for y, w in rows]
        if close:
            return skin(m, rings, mat)
        b = bmesh.new()
        vs = [[b.verts.new(v) for v in r] for r in rings]
        for p, q in zip(vs, vs[1:]):
            for i in range(n):
                b.faces.new((p[i - 1], q[i - 1], q[i], p[i]))
        m.add(b, mat)

    def lid(y, w):
        b = bmesh.new()
        b.faces.new([b.verts.new((w * math.cos(a), y, c(y) + (w + .11) * math.sin(a))) for a in (-i / n * math.tau for i in range(n))])
        return b
    # A stepped foot that stands level.
    w, z0, z1 = 1.8 * STUD, -2.5 * STUD + .02, 1.5 * STUD - .02
    m.box(-w, w, 0, .11, z0, z1, 'plastic', .014 if D else 0, seg=1)
    m.box(-w + .05, w - .05, .1, .2, z0 + .05, z1 - .05, 'iron', .02 if D else 0, seg=1)
    if D:
        zs = [mix(z0 + .1, z1 - .1, i / 4) for i in range(5)]
        rivets(m, [at(s * (w - .1), .2, z) for s in (-1, 1) for z in zs] + [at(x, .2, z) for x in (-.27, 0, .27) for z in (z0 + .1, z1 - .1)], .024, .015, 'gold')
    TOP, BED = 22.6 * PLATE, 2.87  # the mouth, and the fire down in it
    hoop([(.15, .54), (.24, .52), (.42, .455), (.5, .45)], 'iron')
    hoop([(.46, .445), (1.2, .435), (1.2, .428), (1.95, .42), (1.95, .413), (2.55, .405)], 'plastic')
    for y in (.5, 1.2, 1.95):
        r = .45 - .012 * y
        hoop([(y - .045, r), (y - .035, r + .022), (y + .035, r + .022), (y + .045, r)], 'gold')
    # The head: a collar of slits that show the fire, under a flared lip.
    hoop([(2.5, .402), (2.93, .4)], 'ember', close=False)
    for i in range(n if D else 8):
        a = (i + .5) / (n if D else 8) * math.tau
        for y0, y1 in ((2.52, 2.92),):
            p = Vector((.412 * math.cos(a), y0, c(y0) + (.412 + .11) * math.sin(a)))
            q = Vector((.41 * math.cos(a), y1, c(y1) + (.41 + .11) * math.sin(a)))
            m.rod(p, q, .026, 'iron', 5 if D else 3)
    hoop([(2.49, .41), (2.5, .44), (2.56, .44), (2.57, .41)], 'gold')
    hoop([(2.88, .4), (2.9, .435), (3.0, .45), (3.08, .475), (TOP - .03, .49), (TOP, .48), (TOP, .42), (TOP - .05, .39), (BED - .03, .365)], 'plastic', close=False)
    hoop([(TOP - .085, .482), (TOP - .075, .505), (TOP - .03, .51), (TOP - .015, .485), (TOP - .085, .482)], 'gold', close=False)
    # Down the throat a heap of coals: a crust that glows between the lumps, hottest at the top.
    heap = lambda r: BED + .12 * (1 - (r / .375) ** 2)
    hoop([(heap(r) - (r > .37) * .02, r) for r in (.375, .3, .19)], 'ember', close=False)
    hoop([(heap(r), r) for r in (.19, .09)], 'coals', close=False)
    m.add(lid(heap(.09), .09), 'coals')
    for i in range(22 if D else 7):
        a = i * 2.4
        r = .08 + .26 * ((i + .5) / (22 if D else 7)) ** .7
        k = .034 + .012 * math.sin(i * 5.1)
        lump = at(r * math.cos(a), heap(r), c(BED) + (r + .11 * r / .375) * math.sin(a)) @ rot('Y', i * 47) @ rot('X', 18 + 9 * math.sin(i * 3.3))
        m.box(-k * 1.3, k * 1.3, -.03, k, -k, k, ('dark', 'ember', 'dark', 'dark', 'coals')[i % 5], 0, matrix=lump)
    # The fire stands upright on the heap, in the middle between its foot and the mouth, so that it clears the leaning wall. It is tall
    # enough to be seen over the rim from the deck.
    y, z = heap(.09) - .02, c((BED + TOP) / 2)
    skin(m, [[(r * math.cos(a), h, z + r * math.sin(a)) for a in (i / 7 * math.tau for i in range(7))] for h, r in ((y, .2), (y + .25, .3), (y + .6, .16), (y + .92, .02))], 'flame-deep')
    if D:
        # Rivets down the seams, front and back and on both sides.
        heads = []
        for a in (0, 90, 180, 270):
            for i in range(11):
                y = .62 + i * .175
                if min(abs(y - k) for k in (1.2, 1.95)) < .07:
                    continue
                r = .447 - .0125 * y
                g = math.radians(a)
                p = Vector((r * math.cos(g), y, c(y) + (r + .11) * math.sin(g)))
                heads.append(Matrix.Translation(p) @ Vector((0, 1, 0)).rotation_difference(Vector((math.cos(g), 0, math.sin(g)))).to_matrix().to_4x4())
        rivets(m, heads, .017, .011, 'iron')
    # Steam pipes up its back, bound to it, each with a whistle.
    for s in (-1, 1):
        x = s * .24
        k = lambda y, o=0: (x, y, c(y) + .5 - .012 * y + .05 + o)
        tuber(m, [k(.15, .04), k(.6), k(1.6), k(2.5), k(3.2), k(3.42)], .032, 'gold', 7 if D else 4)
        m.lathe([(.034, 0), (.055, .02), (.055, .05), (.04, .06), (.04, .17), (.05, .18), (.03, .22), (0, .23)], 10 if D else 5, 'gold', Matrix.Translation(k(3.4)))
        for y in (.95, 1.7, 2.35) if D else ():
            m.box(x - .05, x + .05, y - .02, y + .02, k(y)[2] - .1, k(y)[2] + .045, 'iron', .006, seg=1)
    m.bm.transform(Matrix.Diagonal((1, d['h'] / 23, 1, 1)))
