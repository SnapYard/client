"""Hats, crowns and other headwear: head/pumpkin to head/cinder. Helmets are in wardrobe_helmets.py."""
from head_shapes import *
from wardrobe_pumpkin import pumpkin
from cinder import crown
from figure_body import between


@item('head/pumpkin', 'head')
@lean
def _(m, _b):
    pumpkin(m)


@item('head/wizard', 'head')
@lean
def _(m, _b):
    b = bmesh.new()
    # The brim waves a little, and lifts over the face.
    n = 60
    edge = []
    rows = [[], [], [], [], [], []]
    for i in range(n):
        a = i * 360 / n
        t = math.radians(a)
        wave = .016 * math.cos(3 * t) + .012 * math.cos(t)
        for j, (r, y, k) in enumerate((
            (.196, 1.492, 0), (.28, 1.478, .4), (.366, 1.462, 1), (.366, 1.474, 1), (.28, 1.491, .4), (.196, 1.508, 0),
        )):
            v = polar(r, y + wave * k, a)
            # Narrower at the sides, clear of the hands on the bar of a glider.
            v.x *= 1 - .052 * k
            rows[j].append(b.verts.new(v))
        v = polar(.368, 1.468 + wave, a)
        v.x *= 1 - .052
        edge.append(v)
    for p, q in zip(rows, rows[1:] + rows[:1]):
        for i in range(n):
            b.faces.new((p[i], p[(i + 1) % n], q[(i + 1) % n], q[i]))
    soften(b, .004)
    m.add(b)
    sweep(m, edge + edge[:2], [.009, .009], 8, 'trim', n=1)
    # The cone, with two creases, falls over backward at its tip.
    cone = [
        (1.49, .212, 0, 0), (1.56, .189, 0, 0), (1.615, .164, 0, .004), (1.655, .152, 0, .008), (1.72, .121, .004, .018),
        (1.765, .108, .007, .03), (1.83, .078, .014, .062), (1.872, .058, .022, .105), (1.882, .041, .03, .152),
        (1.862, .025, .036, .192), (1.832, .01, .04, .215),
    ]
    k = 4
    fine = [
        (u.x, u.y, v.x, v.y)
        for u, v in zip(smooth_path([(y, r, 0) for y, r, _, _ in cone], k), smooth_path([(x, z, 0) for _, _, x, z in cone], k))
    ]
    rings = []
    for i, (y, r, x, z) in enumerate(fine):
        p, q = fine[max(0, i - 1)], fine[min(len(fine) - 1, i + 1)]
        d = Vector((q[2] - p[2], q[0] - p[0], q[3] - p[3])).normalized()
        side = Vector((1, 0, 0))
        side = (side - d * side.dot(d)).normalized()
        up = side.cross(d)
        rings.append([Vector((x, y, z)) + (side * math.cos(t) + up * math.sin(t)) * r for t in (g / 32 * math.tau for g in range(32))])
    skin(m, rings)
    careful(m)
    m.zone = 'trim'
    band(m, [(.219, 1.498), (.221, 1.504), (.208, 1.556), (.202, 1.561)], .014)
    for y, r in ((1.503, .223), (1.553, .211)):
        band(m, [(r, y - .004), (r - .001, y + .004)], .008, mat='gold', bevel=.002)
    with stiff(m, 0, 1.53, -.215):
        seal(m, at(0, 1.532, -.224) @ rot('X', 12), .046, 'glow', 'gold', 6)
    for a in (-120, -96, -72, -48, -24, 24, 48, 72, 96, 120):
        tack(m, at(*polar(.216, 1.529, a)) @ rot('Y', -a), .01)
    for a, y, z in ((-46, 1.625, .034), (34, 1.68, .028), (158, 1.6, .034), (-112, 1.66, .025), (84, 1.61, .03)):
        r = between([(c[0], c[1]) for c in cone], y)
        off = Vector((0, 0, between([(c[0], c[3]) for c in cone], y)))
        M = Matrix.Translation(polar(r + .004, y, a) + off) @ rot('Y', -a) @ rot('X', 22)
        plate(m, star(z, z * .42), .012, matrix=M, bevel=.002)
    for a, y in ((-12, 1.73), (-84, 1.66), (12, 1.607), (66, 1.71), (-150, 1.6)):
        r = between([(c[0], c[1]) for c in cone], y)
        off = Vector((0, 0, between([(c[0], c[3]) for c in cone], y)))
        sigil(m, Matrix.Translation(polar(r + .003, y, a) + off) @ rot('Y', -a) @ rot('X', 22), .019, 'trim')


@item('head/pirate', 'head')
@lean
def _(m, _b):
    band(m, bowl(.2, 1.462, 1.48, .125, 2.3), .012)
    b = bmesh.new()
    n = 60
    low, top = [], []
    for i in range(n):
        a = i * 360 / n
        k = .5 + .5 * math.cos(math.radians((a - 180) * 3))
        r = .3 - .075 * (1 - k)
        low.append(polar(.214, 1.468, a))
        top.append(polar(r, 1.512 + .115 * (1 - k) + .01 * k, a))
    mid = [l.lerp(t, .5) + Vector((0, -.012, 0)) for l, t in zip(low, top)]
    g = [[b.verts.new(v) for v in row] for row in (low, mid, top)]
    for p, q in zip(g, g[1:]):
        for i in range(n):
            j = (i + 1) % n
            b.faces.new((p[i], p[j], q[j], q[i]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    bmesh.ops.solidify(b, geom=list(b.faces), thickness=.008)
    soften(b, .003, 1)
    m.add(b)
    m.zone = 'trim'
    e = top + [top[0], top[1]]
    for i in range(0, n, 6):
        sweep(m, [e[i], e[i + 2], e[i + 4], e[(i + 6) % n]], [.0105, .0105], 8, n=2)
    band(m, [(.206, 1.456), (.219, 1.46), (.219, 1.473), (.206, 1.477)], .014)
    with stiff(m, 0, 1.56, -.245):
        S = at(0, 1.565, -.256) @ rot('X', -14)
        m.ball(.038, 'white', S @ scale(1, .95, .5), 18, 12)
        m.box(-.02, .02, -.05, -.02, -.014, .014, 'white', .006, matrix=S)
        for s in (-1, 1):
            m.ball(.0108, 'dark', S @ at(s * .0145, 0, -.0165), 10, 6)
            m.rod(S @ Vector((-.062, -.05 * s - .012, .004)), S @ Vector((.062, .05 * s - .012, .004)), .0082, 'white', 8)
            for x in (-1, 1):
                m.ball(.0125, 'white', S @ at(x * .064, s * .052 - .012, .004), 8, 6)


@item('head/cowboy', 'head')
@lean
def _(m, _b):
    b = bmesh.new()
    n = 48
    g = []
    for r, y, lift in ((.2, 1.485, 0), (.27, 1.478, .012), (.33, 1.478, .055), (.355, 1.485, .1)):
        g.append(
            [
                b.verts.new(
                    polar(r, 0, i * 360 / n)
                    + Vector(
                        (
                            0,
                            y
                            + lift * abs(math.sin(math.radians(i * 360 / n))) ** 2.2
                            - lift * .3 * abs(math.cos(math.radians(i * 360 / n))) ** 3,
                            0,
                        )
                    )
                )
                for i in range(n)
            ]
        )
    for p, q in zip(g, g[1:]):
        for i in range(n):
            j = (i + 1) % n
            b.faces.new((p[i], p[j], q[j], q[i]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    bmesh.ops.solidify(b, geom=list(b.faces), thickness=.008)
    soften(b, .003, 1)
    m.add(b)
    b = bmesh.new()
    g = []
    for y, r, dent in (
        (1.48, .205, 0),
        (1.56, .19, 0),
        (1.63, .176, .02),
        (1.67, .15, .05),
        (1.665, .08, .09),
        (1.65, .002, .09),
    ):
        g.append(
            [
                b.verts.new(
                    Vector(
                        (
                            r
                            * math.sin(i * math.tau / n)
                            * (1 - dent * (1.6 if math.cos(i * math.tau / n) > 0 else .4)),
                            y - dent * .35 * (1 - abs(math.sin(i * math.tau / n))),
                            -r * math.cos(i * math.tau / n) * 1.04,
                        )
                    )
                )
                for i in range(n)
            ]
        )
    for p, q in zip(g, g[1:]):
        for i in range(n):
            j = (i + 1) % n
            b.faces.new((p[i], p[j], q[j], q[i]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b)
    m.zone = 'trim'
    band(m, [(.215, 1.494), (.207, 1.533)], .014)
    careful(m)
    with stiff(m, 0, 1.529, -.214):
        seal(m, at(0, 1.529, -.217), .044, 'main', 'gold', 10)
        sigil(m, at(0, 1.529, -.257), .036, 'gold', 5)
    for s in (-1, 1):
        for i in range(6):
            a = s * (24 + i * 20)
            tack(m, at(*polar(.214, 1.514, a)) @ rot('Y', -a), .009, 'gold')
    # Stitched rolled edge follows the turned-up sides of the brim.
    edge = []
    for a in range(0, 361, 10):
        t = math.radians(a)
        edge.append(polar(.352, 1.485 + .10 * abs(math.sin(t)) ** 2.2 - .03 * abs(math.cos(t)) ** 3, a))
    sweep(m, edge, [.006, .006], 7, 'leather', n=2)


@item('head/tophat', 'head')
@lean
def _(m, _b):
    m.lathe(
        [
            (0, 1.48),
            (.2, 1.476),
            (.3, 1.478),
            (.316, 1.489),
            (.311, 1.498),
            (.296, 1.494),
            (.212, 1.492),
            (.199, 1.51),
            (.189, 1.58),
            (.188, 1.65),
            (.196, 1.73),
            (.207, 1.782),
            (.204, 1.794),
            (.19, 1.801),
            (0, 1.804),
        ],
        48,
    )
    m.zone = 'trim'
    band(m, [(.212, 1.489), (.213, 1.5), (.202, 1.556), (.197, 1.561)], .014)
    with stiff(m, .115, 1.54, -.178):
        M = at(.119, 1.54, -.186) @ rot('Y', -33)
        for i in (-1, 1):
            N = M @ rot('Z', -15 * i - 4)
            plate(
                m, [(-.012, .018), (-.036, .08), (-.034, .14), (-.004, .196), (.022, .15), (.026, .08), (.01, .018)], .01,
                'trim', N, .003,
            )
            m.rod(N @ Vector((-.002, .031, -.008)), N @ Vector((-.004, .165, -.008)), .004, 'gold', 6)
        seal(m, M @ at(0, 0, -.004), .044, 'main', 'gold')
        sigil(m, M @ at(0, 0, -.045), .024, 'trim')


@item('head/crown', 'head')
@lean
def _(m, _b):
    """Eight points on a broad band around a soft velvet cap."""
    band(m, bowl(.212, 1.492, 1.51, .105, 2.4), .012, mat='trim', bevel=0)
    for i in range(4):
        strap(m, bowl(.212, 1.51, 1.51, .105, 2.4)[1:], .009, .011, bevel=.004, turn=i * 45 + 22.5)
    m.lathe([(0, 1.6), (.034, 1.612), (.026, 1.632), (.012, 1.64), (.02, 1.652), (.017, 1.668), (0, 1.676)], 8)
    pts, n = 8, 64
    b = bmesh.new()
    g = [[], [], []]
    for i in range(n):
        a = i * 360 / n
        k = 1 - abs((a * pts / 360 + .5) % 1 - .5) * 2
        tall = .066 + .098 * k ** 1.4
        for j, (r, y) in enumerate(((.228, 1.496), (.23, 1.545), (.232 + tall * .2, 1.496 + tall))):
            g[j].append(b.verts.new(polar(r, y, a)))
    for p, q in zip(g, g[1:]):
        for i in range(n):
            j = (i + 1) % n
            b.faces.new((p[i], p[j], q[j], q[i]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    bmesh.ops.solidify(b, geom=list(b.faces), thickness=.014)
    soften(b, .003)
    m.add(b)
    for y in (1.496, 1.544):
        band(m, [(.234, y - .009), (.239, y - .004), (.239, y + .004), (.234, y + .009)], .012, 56, bevel=.003)
    careful(m)
    for i in range(pts):
        a = i * 45
        m.ball(.0185, matrix=Matrix.Translation(polar(.265, 1.669, a)), seg=14, rings=8)
        m.zone = 'trim'
        jewel(m, .023 if i % 2 else .03, 'trim', facing(.238 if i % 2 else .249, 1.52 if i % 2 else 1.576, a), 8 if i % 2 else 4)
        m.zone = 'main'


@item('head/cap', 'head')
@lean
def _(m, _b):
    crown = smooth_line([(.206, 1.462), (.204, 1.49), (.194, 1.535), (.166, 1.578), (.115, 1.608), (.055, 1.622), (.004, 1.625)], 2)
    band(m, crown, .014, bevel=0)
    for i in range(3):
        strap(m, crown[1:], .0035, .0035, bevel=0, turn=30 + i * 60)
    # A flat covered button where the seams meet.
    with on_top(m, 1.625):
        m.ball(.024, matrix=at(0, 1.625, 0) @ scale(1, .28, 1), seg=16, rings=8)
    m.zone = 'trim'
    edge = peak(m, .204, 1.474, .165, 64, .006, .012, dip=.03)
    for k in (.965, .925):
        sweep(m, [Vector((p.x * k, p.y + .004 + (1 - k) * .13, p.z * k)) for p in edge[1:-1]], [.0022, .0022], 5, 'main', n=2)
    band(m, [(.2085, 1.461), (.2095, 1.466), (.2095, 1.474), (.2085, 1.479)], .01, bevel=.002)
    with stiff(m, 0, 1.55, -.196):
        plate(m, star(.052, .022), .014, matrix=at(0, 1.55, -.199) @ rot('X', 14), bevel=.003)


@item('head/beanie', 'head')
@lean
def _(m, _b):
    """Knitted: the ribs of the crown run together under the pompom."""
    crown = bowl(.206, 1.48, 1.49, .185, 2)
    band(m, crown, .014)
    for i in range(24):
        a = i * 15 + 7.5
        sweep(m, [polar(r + .001, y, a) for r, y in crown[1:-1:2] + [crown[-2]]], [.0125, .011, .008, .003], 6, n=2, flat=.6)
    m.zone = 'trim'
    band(m, [(.21, 1.452), (.221, 1.46), (.224, 1.483), (.22, 1.507), (.21, 1.514)], .016)
    for i in range(40):
        a = i * 9
        sweep(m, [polar(.219, 1.455, a), polar(.2265, 1.483, a), polar(.2175, 1.511, a)], [.0085, .0085], 6, n=2)
    rnd = random.Random(3)
    with on_top(m, 1.675, 1.25):
        for i in range(30):
            v = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized() * .034
            blob(m, v.x, 1.7 + v.y, v.z, .024, seg=8, rings=6)


@item('head/chef', 'head')
@lean
def _(m, _b):
    m.lathe([(0, 1.5), (.2, 1.462), (.208, 1.462), (.21, 1.575), (.2, 1.58), (0, 1.585)], 48)
    for i in range(9):
        blob(m, *(polar(.13, 1.65, i * 40)), .1, s=(1, .95, 1), seg=16, rings=10)
    blob(m, 0, 1.69, 0, .14)
    m.zone = 'trim'
    band(m, [(.211, 1.461), (.215, 1.466), (.215, 1.496), (.211, 1.501)], .012)
    careful(m)
    for a in range(0, 360, 12):
        m.box(-.014, .014, -.012, .007, -.029, .034, 'white', .005, matrix=facing(.213, 1.538, a))
    with stiff(m, 0, 1.52, -.213):
        seal(m, at(0, 1.52, -.224), .042, 'red', 'gold', 12)
        sigil(m, at(0, 1.52, -.262), .024, 'white', 5)


@item('head/jester', 'head')
@lean
def _(m, _b):
    """Four horns in turns of the two colors, each with its bell."""
    for a, z in ((-90, 'main'), (0, 'trim'), (90, 'main'), (180, 'trim')):
        m.zone = z
        p = [polar(.03, 1.525, a), polar(.09, 1.595, a), polar(.205, 1.675, a), polar(.3, 1.635, a), polar(.335, 1.535, a)]
        sweep(m, p, [.15, .142, .098, .056, .02], 20, n=5)
        with stiff(m, *polar(.335, 1.52, a)):
            B = Matrix.Translation(polar(.338, 1.503, a))
            m.ball(.033, 'gold', B, 16, 10)
            m.torus(.033, .0045, 16, 6, 'gold', B)
            m.box(-.004, .004, -.034, -.012, -.02, .02, 'dark', .002, matrix=B)
    m.zone = 'main'
    band(m, bowl(.207, 1.47, 1.48, .1, 2.3), .014)
    m.zone = 'trim'
    band(m, [(.212, 1.453), (.219, 1.459), (.219, 1.49), (.212, 1.496)], .014)
    careful(m)
    for i in range(12):
        a = 15 + i * 30
        plate(m, [(0, -.015), (.012, 0), (0, .015), (-.012, 0)], .008, 'gold', at(*polar(.22, 1.4745, a)) @ rot('Y', -a), .002)


@item('head/halo', 'head')
@lean
def _(m, _b):
    # High enough for hair that stands up.
    with on_top(m, 1.535):
        m.torus(.18, .0185, 56, 12, 'glow', at(0, 1.812, .01) @ rot('X', 8))


@item('head/ears', 'head')
@lean
def _(m, _b):
    # As close as it goes, so that hair covers the band and only the ears come through.
    line = [(.193, 1.385), (.185, 1.455), (.16, 1.51), (.103, 1.539), (.05, 1.547), (.004, 1.548)]
    strap(m, smooth_line(line, 3), .014, .012, turn=90)
    for s in (-1, 1):
        with stiff(m, s * .125, 1.555, .02):
            E = at(s * .128, 1.553, 0) @ rot('Z', -s * 14)
            m.zone = 'main'
            plate(m, [(-.08, -.045), (.08, -.045), (.082, .01), (.066, .07), (s * .03 + .012, .158), (s * .03 - .012, .158), (-.066, .07), (-.082, .01)], .05, matrix=E,
                  bevel=.014, seg=3)
            m.zone = 'trim'
            plate(m, [(-.05, .02), (.05, .02), (.042, .062), (s * .022 + .006, .118), (s * .022 - .006, .118), (-.042, .062)], .012,
                  matrix=E @ at(0, 0, -.026), bevel=.004)


@item('head/phones', 'head')
@lean
def _(m, _b):
    m.zone = 'trim'
    # The headband goes over the hair.
    line = [(.236, 1.39), (.238, 1.47), (.226, 1.54), (.19, 1.59), (.12, 1.618), (.004, 1.628)]
    strap(m, smooth_line(line, 3), .021, .014, bevel=.005, turn=90)
    strap(m, smooth_line(line[2:], 3), .027, .02, 'dark', bevel=.006, turn=90)
    careful(m)
    for s in (-1, 1):
        with stiff(m, s * .205, 1.375, 0):
            F = at(s * .207, 1.375, .006) @ rot('Z', -s * 90)
            m.torus(.056, .026, 28, 10, 'dark', F)
            m.zone = 'main'
            m.cyl(.076, .018, .058, 6, bevel=.014, matrix=F)
            m.zone = 'trim'
            m.cyl(.042, .055, .066, 20, bevel=.003, matrix=F)
            m.zone = 'main'
            m.cyl(.018, .064, .07, 6, bevel=.002, matrix=F)
    sweep(m, [(-.262, 1.35, -.02), (-.262, 1.285, -.12), (-.13, 1.262, -.235)], [.007, .007], 8, 'dark', n=7)
    with stiff(m, -.11, 1.26, -.24):
        blob(m, -.112, 1.262, -.24, .019, 'dark', s=(1.3, 1, 1))


@item('head/cinder', 'head')
@lean
def cinder_crown(m, _b):
    # Its teeth and stones keep their shape and stand around the head; only the bands bend with it.
    careful(m, .3)
    add = m.add

    def forward(part, mat='plastic', matrix=None, smooth=True):
        # The stones and their settings stand in front of the glowing shards.
        if matrix is not None: part.transform(matrix)
        c = sum((v.co for v in part.verts), Vector()) / len(part.verts)
        c.y = 0
        if m.zone in ('gold', 'glow') and c.length > .1: part.transform(Matrix.Translation(c.normalized() * .02))
        add(part, mat, None, smooth)

    m.add = forward
    crown(m)
