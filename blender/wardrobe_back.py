"""On the back: capes' clasps and collars, wings, packs, and swords on the back. Wings and the key are carried over from the dummy
in one piece. The rest is written on the figure, whose back is flat and widest at the shoulders."""
from wardrobe_chest import *

# Straps and clasps are worn over a shirt or over armor, so they are thick enough to show on both.
BODY = Chest(.004)
THICK = .023


def shoulder_straps(m, x=.128, mat='leather', half=.017, low=.772, buckles=True):
    """What holds a pack: down the front from the shoulders to the belt."""
    for s in (-1, 1):
        front = [(s * (x - .012), low), (s * x, .985), (s * (x + .004), 1.036), (s * (x + .022), 1.066)]
        BODY.brace(m, front, [(s * x, .95), *front[2:]], half, THICK, mat)
        if buckles:
            B = BODY.spot(s * (x - .004), .9, THICK - .002)
            m.box(-half - .006, half + .006, -.015, .015, -.006, .004, 'steel', .003, matrix=B)
            m.box(-half + .004, half - .004, -.007, .007, -.0075, .003, 'dark', .001, seg=1, matrix=B)


@item('back/clasp', 'torso', fit='own')
def _(m, _b):
    for s in (-1, 1):
        front = [(s * .148, 1.008), (s * .152, 1.036), (s * .16, 1.066)]
        BODY.brace(m, front, [(s * .15, 1.02), (s * .152, 1.036), (s * .16, 1.066)], .02, THICK)
        M = BODY.spot(s * .147, 1.004, .004)
        m.cyl(.034, -.012, THICK + .003, 6, 'main', .006, M @ FLIP)
        m.cyl(.021, .01, THICK + .012, 6, 'main', .005, M @ FLIP)


@item('back/ruff', 'torso', fit='own')
def _(m, _b):
    """Fur, thick over the shoulders and closed in front with a clasp."""
    rnd = random.Random(6)
    # It ends below the jaw, which sweeps a circle when the head turns.
    for y, w, d, count, r, start in ((1.066, .186, .164, 30, .034, 21), (1.036, .212, .184, 32, .041, 19)):
        for i in range(count):
            a = math.radians(start + (360 - 2 * start) * i / (count - 1))
            # It follows the cut corners of the collar.
            k = (abs(math.sin(a)) ** 3 + abs(math.cos(a)) ** 3) ** (-1 / 3)
            p = Vector((math.sin(a) * w * k, y + .004 * (i % 2), -math.cos(a) * d * k))
            blob(m, *p, r + rnd.random() * .006, s=(1, 1.03, 1), seg=9, rings=6)
    for i in range(13):
        a = math.radians(36 + 288 * i / 12)
        k = (abs(math.sin(a)) ** 3 + abs(math.cos(a)) ** 3) ** (-1 / 3)
        out = Vector((math.sin(a) * k * .247, 0, -math.cos(a) * k * .219))
        blob(m, out.x, 1.026 + .03 * (i % 2), out.z, .0125, 'dark', s=(1, 1.7, 1), seg=7, rings=5)
    M = BODY.spot(0, 1.004, .03)
    m.cyl(.033, -.04, .02, 6, 'gold', .005, M @ FLIP)
    m.cyl(.018, .01, .027, 6, 'red', .004, M @ FLIP)
    for s in (-1, 1): m.rod(M @ Vector((s * .02, .006, -.004)), M @ Vector((s * .1, .03, .004)), .008, 'gold', 8)


def standing(m, table, grow, t, mat):
    """A stiff collar that stands behind the head, folded in flats. The table has, from the front around to the back, the angle, the
    foot (x, z) and the tip (x, y, z)."""
    half = [(foot, tip) for foot, tip in table]
    ring = [(Vector((-f[0], 1.062, f[1])), Vector((-p[0], *p[1:]))) for f, p in half]
    ring += [(Vector((f[0], 1.062, f[1])), Vector(p)) for f, p in half[::-1]]
    b = bmesh.new()
    rows = []
    for low, top in ring:
        out = Vector((low.x, 0, low.z)).normalized()
        rows.append([b.verts.new(low.lerp(top, k) + out * (grow + bow)) for k, bow in ((0, 0), (.4, .018), (1, 0))])
    for p, q in zip(rows, rows[1:]):
        for i in range(2): b.faces.new((p[i], q[i], q[i + 1], p[i + 1]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    if sum(f.normal.dot(f.calc_center_median()) for f in b.faces) < 0: bmesh.ops.reverse_faces(b, faces=b.faces[:])
    bmesh.ops.solidify(b, geom=list(b.faces), thickness=t)
    m.add(b, mat, smooth=False)


@item('back/collar', 'torso', fit='own')
def _(m, _b):
    # It bows out around the circle that the corners of the head and the ears sweep when the head turns.
    table = [
        ((.12, -.158), (.2, 1.13, -.235)), ((.178, -.09), (.292, 1.205, -.13)), ((.186, .07), (.306, 1.235, .09)),
        ((.128, .15), (.215, 1.325, .262)), ((.0, .156), (.0, 1.35, .316)),
    ]
    standing(m, table, .012, .011, 'main')
    m.zone = 'trim'
    standing(m, [(f, (x * .985, y - .012, z * .985)) for f, (x, y, z) in table], .004, .006, 'trim')
    m.zone = 'main'
    facet(m, [(1.052, .182, .16), (1.064, .196, .174), (1.08, .19, .168), (1.086, .176, .154)], OCTAGON, .004)
    M = BODY.spot(0, 1.036, .018)
    m.cyl(.03, -.018, .012, 6, 'gold', .004, M @ FLIP)
    m.cyl(.017, 0, .019, 6, 'red', .003, M @ FLIP)


def feather(m, a, b, w, mat='plastic', t=.012):
    a, b = Vector(a), Vector(b)
    sweep(
        m, [a, a.lerp(b, .5), a.lerp(b, .85), b], [w * .6, w, w * .8, .004], 8, mat, n=3, flat=t / w, wide=(1, 0, 0)
    )


@item('back/angel', 'wingL', 'wingR')
@sides
def _(m, s):
    if True:
        root = Vector((s * .06, 1.05, .15))
        arm_ = smooth_path([root, (s * .24, 1.28, .22), (s * .46, 1.4, .27), (s * .62, 1.33, .29)], 6)
        m.zone = 'main'
        sweep(m, [root, (s * .24, 1.28, .22), (s * .46, 1.4, .27), (s * .62, 1.33, .29)], [.035, .045, .038, .02], 10)
        for i in range(11):
            p = arm_[min(len(arm_) - 1, 2 + round(i * 1.55))]
            L = .34 + .045 * i - (.03 * (i - 8) if i > 8 else 0)
            feather(m, p, p + Vector((s * (.05 + i * .022), -L, .03 + (i % 2) * .012)), .042)
        m.zone = 'trim'
        for i in range(9):
            p = arm_[min(len(arm_) - 1, 2 + round(i * 1.8))]
            for z in (-.018, .02):
                feather(m, p + Vector((0, .01, z)), p + Vector((s * (.03 + i * .012), -.17 - .012 * i, z * .7)), .036)


@item('back/dragon', 'wingL', 'wingR')
@sides
def _(m, s):
    if True:
        R, E, W = Vector((s * .06, 1.05, .15)), Vector((s * .28, 1.4, .24)), Vector((s * .46, 1.5, .28))
        tips = [
            Vector((s * .92, 1.3, .36)), Vector((s * .82, .98, .36)), Vector((s * .6, .8, .33)),
            Vector((s * .34, .76, .28)),
        ]
        m.zone = 'main'
        sweep(m, [R, E, W], [.034, .032, .024], 10)
        [sweep(m, [W, W.lerp(t, .5) + Vector((0, .05, .01)), t], [.02, .014, .003], 8) for t in tips]
        m.cyl(.016, 0, .08, 10, 'white', .001, Matrix.Translation(W), r1=.002)
        m.zone = 'trim'
        edge = [W] + tips + [R]
        for a, c in zip(edge[1:], edge[2:]):
            b = bmesh.new()
            mid = (a + c) / 2 + (W - (a + c) / 2) * .16 + Vector((0, 0, .02))
            g = []
            for i in range(7):
                t = i / 6
                e = a * (1 - t) ** 2 + mid * 2 * t * (1 - t) + c * t * t
                g.append([
                    b.verts.new(
                        W.lerp(e, k / 5) + Vector((0, 0, .025 * math.sin(k / 5 * math.pi) * math.sin(t * math.pi)))
                    )
                    for k in range(1, 6)
                ])
            o = b.verts.new(W)
            for p, q in zip(g, g[1:]):
                b.faces.new((o, p[0], q[0]))
                for k in range(4):
                    b.faces.new((p[k], p[k + 1], q[k + 1], q[k]))
            bmesh.ops.recalc_face_normals(b, faces=b.faces)
            bmesh.ops.solidify(b, geom=list(b.faces), thickness=.008)
            bmesh.ops.recalc_face_normals(b, faces=b.faces)
            m.add(b)


@item('back/fairy', 'wingL', 'wingR', fit='own')
@sides
def _(m, s):
    # They stand clear of the back, which is broad at the shoulders, and spread behind the arms. `plate` turns x around.
    D = at(s * .03, .955, .198) @ rot('Y', -s * 24) @ scale(-s, 1, 1)
    for pts in (
        [(0, .01), (.09, .2), (.27, .37), (.47, .37), (.52, .22), (.38, .05), (.14, -.01)],
        [(0, -.01), (.15, -.02), (.32, -.1), (.38, -.24), (.29, -.34), (.15, -.26), (.05, -.12)],
    ):
        o = [(v.x, v.y) for v in smooth_path([(x, y, 0) for x, y in pts + [pts[0]]], 4)[:-1]]
        c = Vector((sum(x for x, _ in o) / len(o), sum(y for _, y in o) / len(o)))
        inner = lambda k: [((x - c.x) * k + c.x, (y - c.y) * k + c.y) for x, y in o]
        m.zone = 'main'
        plate(m, o, .014, matrix=D, bevel=.004, seg=1)
        m.zone = 'trim'
        plate(m, inner(.7), .022, 'plastic', D, .004, 1)
        plate(m, inner(.36), .029, 'white', D, .004, 1)
    # The peg that holds them, half on each.
    m.zone = 'trim'
    m.ball(.03, matrix=at(s * .015, .955, .19) @ scale(1, 2.4, 1), seg=12, rings=10)


@item('back/jetpack', 'torso', fit='own')
def _(m, _b):
    shoulder_straps(m, mat='dark')
    c = Chest(.004)
    # A frame against the back, and a tank on each side of it.
    plate(c.cloth(m, True), [(-.11, .81), (.11, .81), (.15, 1.03), (-.15, 1.03)], .04, 'dark', at(0, 0, -.014), .008)
    m.box(-.042, .042, .8, 1.03, .16, .262, 'dark', .014)
    m.box(-.03, .03, .93, 1.0, .25, .274, 'steel', .006)
    m.box(-.018, .018, .95, .98, .27, .278, 'glow', .003)
    for s in (-1, 1):
        x, z = s * .112, .262
        m.zone = 'main'
        m.lathe([(0, .66), (.06, .66), (.084, .7), (.088, .76), (.088, .99), (.07, 1.06), (.034, 1.1), (0, 1.108)], 28, matrix=at(x, 0, z))
        m.zone = 'trim'
        for y in (.77, .97): m.torus(.088, .009, 28, 8, matrix=at(x, y, z))
        m.lathe([(0, 1.092), (.024, 1.092), (.03, 1.1), (.022, 1.116), (0, 1.12)], 16, matrix=at(x, 0, z))
        m.lathe([(.034, .67), (.045, .66), (.07, .585), (.062, .58), (.03, .64)], 24, 'steel', at(x, 0, z))
        m.cyl(.045, .592, .61, 18, 'glow', .003, at(x, 0, z))
        plate(m, [(0, .02), (.055, -.05), (.055, -.13), (0, -.09)], .014, matrix=at(s * .194, .82, z) @ scale(-s, 1, 1))


@item('back/backpack', 'torso', fit='own')
def _(m, _b):
    shoulder_straps(m)
    m.zone = 'main'
    # A pack cut like the chest, close against it.
    P = at(0, 0, .235)
    facet(m, [(.7, .148, .07), (.73, .166, .084), (.95, .178, .09), (1.02, .168, .084), (1.05, .14, .06)], OUTLINE, .016, matrix=P, seg=3)
    m.zone = 'trim'
    facet(m, [(.728, .112, .03), (.745, .12, .038), (.838, .12, .038), (.856, .112, .03)], OUTLINE, .008, matrix=at(0, 0, .322), seg=2)
    # The flap over the top, with two belts down to the pocket.
    facet(m, [(.945, .182, .096), (.985, .182, .096), (1.028, .172, .088), (1.058, .14, .062)], OUTLINE, .012, matrix=P, seg=3)
    for s in (-1, 1):
        m.box(s * .07 - .012, s * .07 + .012, .89, 1.0, .32, .338, 'leather', .004)
        m.box(s * .07 - .017, s * .07 + .017, .9, .925, .324, .344, 'steel', .004)
        # Side pockets.
        m.box(s * .172 - .018, s * .172 + .018, .735, .86, .195, .275, bevel=.01)
    m.cyl(.05, -.165, .165, 24, matrix=at(0, 1.094, .252) @ AXLE, bevel=.014)
    for x in (-.105, .105): m.torus(.051, .009, 20, 8, 'leather', at(x, 1.094, .252) @ AXLE)


@item('back/quiver', 'torso', fit='own')
def _(m, _b):
    # One strap, over the right shoulder and down to the other hip, in front and behind.
    way = [(-.15, .768), (.02, .92), (.13, 1.034), (.152, 1.066)]
    BODY.brace(m, way, way, .018, THICK, 'leather')
    M = BODY.spot(.02, .92, THICK - .003) @ rot('Z', -42)
    m.box(-.017, .017, -.024, .024, -.007, .004, 'gold', .003, matrix=M)
    m.box(-.008, .008, -.015, .015, -.0085, .003, 'leather', .001, seg=1, matrix=M)

    T = at(.045, .895, .25) @ rot('Z', -30)
    m.zone = 'main'
    m.lathe([(0, -.25), (.052, -.25), (.066, -.235), (.07, .19), (.078, .2), (.078, .222), (.064, .224), (.062, .19), (0, .19)], 26, matrix=T)
    m.box(-.03, .03, -.1, .1, -.095, -.05, 'leather', .01, matrix=T)
    m.zone = 'trim'
    m.lathe([(.067, -.07), (.075, -.062), (.075, -.038), (.068, -.03)], 26, matrix=T)
    rnd = random.Random(1)
    for i in range(6):
        q = T @ at(.036 * math.cos(i * 1.05), .1, .036 * math.sin(i * 1.05)) @ rot('X', rnd.uniform(-4, 4))
        L = .29 + rnd.random() * .09
        m.rod(q @ Vector((0, 0, 0)), q @ Vector((0, L, 0)), .006, 'wood', 6)
        for k in range(3):
            m.zone = 'trim' if i % 2 else 'white'
            plate(
                m, [(0, 0), (.03, .015), (.031, .107), (.012, .084), (0, .101)], .004,
                matrix=q @ at(0, L - .1, 0) @ rot('Y', k * 120), bevel=0,
            )
    for r, y in ((.071, -.222), (.0745, .15), (.082, .206)): m.torus(r, .007, 20, 6, 'gold', T @ at(0, y, 0))
    seal(m, T @ at(0, .05, .066) @ rot('Y', 180), .04, 'trim')


@item('back/swords', 'torso', fit='own')
def _(m, _b):
    # Two straps cross on the breast, and two sheaths on the back with the blades in them.
    for s in (-1, 1):
        way = [(-s * .14, .77), (s * .02, .92), (s * .13, 1.034), (s * .152, 1.066)]
        BODY.brace(m, way, way, .015, THICK - (0 if s > 0 else .005), 'leather')
        M = at(s * .165, 1.095, .205 + .03 * (s > 0)) @ rot('Z', 180 + s * -34)
        m.zone = 'main'
        blade(m, M, .56, .029)
        hilt(m, M @ at(0, -.115, 0))
        m.zone = 'trim'
        for y in (.1, .33): m.box(-.036, .036, y - .016, y + .016, -.02, .02, 'leather', .006, matrix=M)
    seal(m, BODY.spot(0, .905, THICK - .002), .034, 'trim', 'steel', 6)
    m.cyl(.052, -.02, .062, 6, 'leather', .008, at(0, .876, .16) @ rot('X', 90))
    m.cyl(.03, .05, .108, 6, 'trim', .006, at(0, .876, .16) @ rot('X', 90))


@item('back/key', 'key')
def _(m, _b):
    m.cyl(.052, .11, .145, 6, 'dark', .005, matrix=at(0, .95, 0) @ rot('X', 90))
    m.cyl(.034, .13, .165, 6, 'steel', .005, matrix=at(0, .95, 0) @ rot('X', 90))
    m.cyl(.02, .13, .3, 16, matrix=at(0, .95, 0) @ rot('X', 90))
    for s in (-1, 1):
        m.torus(.07, .021, 32, 12, matrix=at(s * .083, .95, .32) @ rot('X', 90) @ scale(1, 1, 1))
    m.zone = 'trim'
    m.ball(.032, matrix=at(0, .95, .32), seg=16, rings=10)


@item('back/shell', 'torso', fit='own')
def _(m, _b):
    shoulder_straps(m, buckles=False)
    # Its rim ends below the jaw, so the head turns clear of it. Domed, and longer than wide: `up` is how far it stands off the back at a place on it.
    W, H, D = .222, .25, .135
    O = at(0, .826, .176) @ rot('X', -4)
    up = lambda x, y: D * max(0, 1 - ((abs(x) / W) ** 2.4 + (abs(y) / H) ** 2.4)) ** .62

    def bent(part, mat):
        divide(part, .03)
        for v in part.verts: v.co.z += up(v.co.x, v.co.y)
        m.add(part, mat, O)

    b = bmesh.new()
    n, rows = 40, 9
    rim = lambda a, k: (
        math.copysign(abs(math.cos(a)) ** (2 / 2.4), math.cos(a)) * W * k, math.copysign(abs(math.sin(a)) ** (2 / 2.4), math.sin(a)) * H * k)
    grid = []
    for j in range(rows):
        k = math.sin((j + 1) / rows * math.pi / 2)
        grid.append([b.verts.new((*rim(i / n * math.tau, k), 0)) for i in range(n)])
    for v in b.verts: v.co.z = up(v.co.x, v.co.y)
    middle = b.verts.new((0, 0, D))
    for i in range(n):
        b.faces.new((middle, grid[0][i], grid[0][(i + 1) % n]))
        for p, q in zip(grid, grid[1:]): b.faces.new((p[i], q[i], q[(i + 1) % n], p[(i + 1) % n]))
    m.zone = 'main'
    m.add(b, 'plastic', O)
    # The rim, and the plate that lies on the back.
    m.zone = 'trim'
    path = [Vector((*rim(i / 40 * math.tau, 1), 0)) for i in range(40)]
    edge = bmesh.new()
    section = [(-.03, -.022), (.018, -.022), (.026, -.01), (.026, .008), (.014, .02), (-.012, .02)]
    rings = []
    for i, p in enumerate(path):
        d = (path[(i + 1) % 40] - path[i - 1]).normalized()
        out = d.cross(Vector((0, 0, 1)))
        rings.append([edge.verts.new(p + out * a + Vector((0, 0, c))) for a, c in section])
    for p, q in zip(rings, rings[1:] + rings[:1]):
        for i in range(6): edge.faces.new((p[i], q[i], q[(i + 1) % 6], p[(i + 1) % 6]))
    edge.faces.new([r[0] for r in rings])
    bmesh.ops.recalc_face_normals(edge, faces=edge.faces)
    m.add(edge, 'plastic', O)
    # Six-sided tiles, bent to the dome.
    for i in range(7):
        a = math.radians(i * 60 + 30)
        cx, cy = (0, 0) if i == 6 else (math.cos(a) * .118, math.sin(a) * .15)
        size = .066 if i == 6 else .055
        part = bmesh.new()
        layers = [
            [part.verts.new((cx + math.cos(j * math.pi / 3 + (math.pi / 2)) * size * k, cy + math.sin(j * math.pi / 3 + (math.pi / 2)) * size * 1.12 * k, z)) for j in range(6)]
            for k, z in ((1, -.02), (1, .007), (.86, .015))
        ]
        for p, q in zip(layers, layers[1:]):
            for j in range(6): part.faces.new((p[j], p[(j + 1) % 6], q[(j + 1) % 6], q[j]))
        part.faces.new(layers[-1])
        bmesh.ops.recalc_face_normals(part, faces=part.faces)
        if sum(f.normal.z for f in part.faces) < 0: bmesh.ops.reverse_faces(part, faces=part.faces[:])
        bent(part, 'plastic')


@item('back/rocket', 'torso', fit='own')
def _(m, _b):
    shoulder_straps(m, mat='dark')
    plate(Chest(.004).cloth(m, True), [(-.08, .82), (.08, .82), (.15, .98), (.15, 1.03), (-.15, 1.03), (-.15, .98)], .036, 'dark', at(0, 0, -.012), .008)
    T = at(0, .85, .288)
    body = [(0, -.26), (.07, -.26), (.1, -.2), (.113, -.05), (.113, .08), (.101, .165)]
    m.zone = 'main'
    m.lathe([*body, (0, .165)], 32, matrix=T)
    m.zone = 'trim'
    m.lathe([(0, .16), (.106, .16), (.108, .172), (.1, .18), (.072, .25), (.036, .3), (0, .318)], 32, matrix=T)
    m.lathe([(.11, -.09), (.1175, -.086), (.1175, -.064), (.112, -.06)], 32, matrix=T)
    for a in (-30, 210, 90): plate(m, [(.085, -.05), (.2, -.19), (.2, -.29), (.075, -.22)], .02, matrix=T @ rot('Y', a))
    P = T @ at(0, .045, .1)
    m.cyl(.044, -.01, .02, 20, 'steel', .005, P @ rot('X', 90))
    m.cyl(.033, .01, .023, 20, 'lens', .003, P @ rot('X', 90))
    m.lathe([(.04, -.25), (.055, -.255), (.075, -.31), (.065, -.312), (.035, -.27)], 24, 'steel', T)
    m.cyl(.05, -.302, -.285, 18, 'glow', .003, T)
    m.box(-.05, .05, -.1, .12, -.13, -.08, 'dark', .01, matrix=T)
