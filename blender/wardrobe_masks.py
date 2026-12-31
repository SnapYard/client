"""Visors, masks and hoods, from the racing helmet to the rogue's cloak."""
from head_shapes import *


@item('head/racer', 'head')
@lean
def _(m, _b):
    chin = [(.204, 1.18), (.217, 1.192), (.228, 1.21), (.236, 1.232), (.242, 1.258), (.246, 1.29), (.247, 1.314)]
    crown = bowl(.249, 1.48, 1.48, .18, 2.25)
    window = [(.247, 1.316, 74), (.249, 1.36, 74), (.25, 1.4, 74), (.25, 1.44, 74), (.249, 1.476, 74)]
    shell(m, [(r, y, 0) for r, y in chin] + window + [(r, y, 0) for r, y in crown], .018)
    arc(m, [(.253, 1.305), (.26, 1.35), (.26, 1.44), (.254, 1.488)], -77, 77, .01, 34, 'lens')
    careful(m)
    for s in (-1, 1):
        M = facing(.252, 1.4, s * 81)
        m.cyl(.034, -.004, .018, 6, 'dark', .005, M)
        m.cyl(.023, .014, .024, 12, 'steel', .003, M)
        m.cyl(.012, .021, .028, 6, 'trim', .001, M)
        for i in range(3):
            m.box(-.009, .009, -.008, .004, -.02, .02, 'dark', .004, matrix=facing(.24, 1.258 + i * .005, s * (24 + i * 8)))
    arc(m, [(.255, 1.482), (.253, 1.502)], -80, 80, .014, 32, 'trim')
    arc(m, [(.256, 1.304), (.257, 1.317)], -78, 78, .014, 32, 'dark')
    arc(m, [(.2285, 1.196), (.2395, 1.219)], 24, 336, .012, 44, 'trim')
    # One broad stripe over the crown between two fine ones.
    strap(m, crown[1:], .032, .007, 'trim')
    for s in (-1, 1):
        strap(m, crown[1:-1], .006, .006, 'trim', x=s * .052)
    with stiff(m, 0, 1.25, -.24):
        plate(m, [(-.052, 1.217), (.052, 1.217), (.064, 1.287), (-.064, 1.287)], .024, 'trim', at(0, 0, -.24))
        m.box(-.038, .038, 1.234, 1.269, -.258, -.245, 'dark', .005)
        for y in (1.243, 1.252, 1.261):
            m.box(-.034, .034, y - .002, y + .002, -.261, -.255, 'steel', .001)


@item('head/space', 'head')
@lean
def _(m, _b):
    """A clear bowl in a hard shell, sealed on a ring that rests on the collar."""
    slim(m, .982)
    m.lathe([(.225, 1.2), (.246, 1.176), (.262, 1.19), (.264, 1.225), (.247, 1.245), (.23, 1.235), (.225, 1.2)], 48)
    line = smooth_line([
        (.243, 1.238), (.28, 1.31), (.295, 1.4), (.288, 1.5), (.252, 1.59), (.184, 1.655), (.09, 1.688), (.004, 1.697),
    ], 3)
    arc(m, line, 78, 282, .016, 40, bevel=0)
    m.zone = 'trim'
    for s in (-1, 1):
        arc(m, [(r + .005, y) for r, y in line[:-3]], s * 73, s * 80, .022, 2)
    careful(m)
    for y in (1.208, 1.234):
        band(m, [(.267, y - .006), (.265, y + .006)], .011, mat='dark', bevel=.002)
    for s in (-1, 1):
        with stiff(m, *polar(.29, 1.4, s * 88)):
            S = facing(.288, 1.4, s * 88)
            m.cyl(.06, -.02, .02, 6, 'trim', .006, S)
            m.cyl(.043, .018, .028, 18, 'steel', .003, S)
            m.cyl(.026, .026, .033, 16, 'lens', .003, S)
            m.cyl(.015, .032, .037, 9, 'glow', .002, S)
            if s > 0:
                m.rod((.315, 1.42, .02), (.33, 1.72, .045), .006, 'steel', 8)
                m.cyl(.013, 0, .05, 8, 'dark', .003, at(.315, 1.42, .02))
                m.ball(.019, 'glow', at(.33, 1.73, .046), 12, 8)
        for i in range(4):
            m.cyl(.012, -.005, .008, 6, 'steel', .002, facing(.267, 1.22, s * (14 + i * 17)))
        sweep(
            m, [polar(.262, 1.372, s * 68), polar(.272, 1.29, s * 58), polar(.262, 1.235, s * 44)], [.013, .013], 10,
            'steel', n=6,
        )
    # A raised, ribbed sun visor, with a fine seal around the glass.
    for a in range(-60, 70, 20):
        arc(m, [(.194, 1.655), (.15, 1.682), (.1, 1.699)], a - 8, a + 8, .02, 4, 'steel', bevel=.003)
    for r, y, c in ((.232, 1.622, 'lens'), (.214, 1.643, 'trim')):
        arc(m, [(r, y - .009), (r + .012, y + .005)], -78, 78, .023, 30, c, bevel=.003)
    for s in (-1, 1):
        with stiff(m, *polar(.292, 1.485, 50 * s)):
            M = facing(.297, 1.485, 50 * s)
            m.box(-.033, .033, -.024, .019, -.036, .036, 'lens', .01, matrix=M)
            m.cyl(.025, .017, .024, 14, 'gold', .002, M)
            m.cyl(.018, .024, .03, 12, 'glow', .002, M)
    m.lathe([(max(0, r - .006 if r > .01 else 0), y - .003) for r, y in line], 40, 'glass')


def porthole(m, y, a, r, tilt=0, guard=False, out=.262):
    """A round window in a brass ring with hexagonal nuts."""
    with stiff(m, *polar(out, y, a)):
        F = facing(out, y, a, tilt)
        m.lathe([(r + .026, -.07), (r + .026, .014), (r + .022, .03), (r + .008, .038), (r - .004, .03), (r - .006, .012)],
                32, 'trim', F)
        m.cyl(r, -.03, .02, 32, 'lens', .003, F)
        for i in range(8):
            t = i * math.pi / 4 + math.pi / 8
            m.cyl(.0095, .02, .044, 6, 'trim', .002, F @ at((r + .01) * math.cos(t), 0, (r + .01) * math.sin(t)))
        if guard:
            for k in (-1, 1):
                h = math.sqrt(r * r - (k * r * .34) ** 2)
                for p, q in (((k * r * .34, .036, -h), (k * r * .34, .036, h)), ((-h, .036, k * r * .34), (h, .036, k * r * .34))):
                    m.rod(F @ Vector(p), F @ Vector(q), .0065, 'trim', 8)


@item('head/diver', 'head')
@lean
def _(m, _b):
    """A beaten copper bonnet bolted to a broad flange, with four windows."""
    dome = smooth_line([
        (.238, 1.21), (.258, 1.28), (.268, 1.38), (.262, 1.48), (.228, 1.58), (.15, 1.645), (.06, 1.668), (.004, 1.671),
    ], 3)
    band(m, dome, .014, 48, bevel=0)
    band(m, [(.25, 1.178), (.284, 1.184), (.288, 1.196), (.284, 1.208), (.252, 1.222), (.24, 1.23)], .014, 48)
    m.zone = 'trim'
    band(m, [(.246, 1.234), (.253, 1.24), (.257, 1.252), (.252, 1.262)], .012)
    strap(m, [q for q in dome if q[1] > 1.62], .016, .007)
    porthole(m, 1.383, 0, .098, guard=True)
    porthole(m, 1.39, 92, .062)
    porthole(m, 1.39, -92, .062)
    porthole(m, 1.578, 0, .04, 38, out=.222)
    # A lifting eye on a foot, and the elbow where the air comes in.
    with on_top(m, 1.67):
        m.box(-.02, .02, 1.655, 1.69, -.05, .05, bevel=.006)
        m.torus(.034, .0105, 24, 8, matrix=at(0, 1.712, 0) @ rot('Z', 90))
    with stiff(m, *polar(.262, 1.4, 180)):
        B = facing(.262, 1.4, 180)
        m.cyl(.05, -.03, .016, 6, bevel=.005, matrix=B)
        sweep(m, [(0, 1.4, .26), (0, 1.398, .31), (0, 1.375, .335), (0, 1.33, .34)], [.032, .032], 14, 'plastic', n=5)
        m.cyl(.041, 1.318, 1.34, 6, 'trim', .004, at(0, 0, .34))
    careful(m)
    for i in range(12):
        m.cyl(.0125, 0, .03, 6, 'trim', .003, Matrix.Translation(polar(.265, 1.196, 15 + i * 30)))


@item('head/robot', 'head', fit='own')
@lean
def _(m, _b):
    """A box of folded sheet, broad at the brow like the head within, with a jaw of its own."""
    box = [(.88, -1), (1, -.86), (1, .86), (.88, 1), (-.88, 1), (-1, .86), (-1, -.86), (-.88, -1)]
    facet(m, [(1.095, .196, .18), (1.112, .213, .196), (1.247, .238, .216), (1.254, .232, .21)], box, .009)
    facet(m, [(1.24, .222, .2), (1.28, .222, .2)], box, .002, 'dark')
    facet(m, [(1.266, .234, .211), (1.273, .241, .218), (1.5, .279, .243), (1.6, .283, .246), (1.63, .262, .226)], box, .012)
    # The front leans, and so does all that is on it: a frame at the height of the eyes.
    F = at(0, 1.34, -.2255) @ rot('X', -6.2)
    m.box(-.212, .212, -.036, .104, -.012, .03, 'dark', .016, matrix=F)
    for s in (-1, 1):
        M = F @ at(s * .096, .034, -.01) @ FLIP
        m.torus(.05, .0075, 24, 8, 'steel', M @ at(0, .004, 0))
        m.cyl(.046, 0, .008, 24, 'glow', .003, M)
        m.cyl(.021, .006, .012, 14, 'lens', .002, M)
        m.cyl(.0075, .012, .015, 9, 'white', .001, M @ at(.008, 0, -.008))
        m.box(-.052, .052, -.009, .009, -.012, .01, 'trim', .005, matrix=F @ at(s * .1, .136, -.002) @ rot('Z', -s * 7))
        for x, y in ((.226, .218), (.196, -.052)):
            tack(m, F @ at(s * x, y, -.003), .0115, 'steel')
        # Six-sided bolts for ears.
        N = at(s * .251, 1.335, .008) @ rot('Z', -s * 99)
        m.cyl(.072, -.02, .022, 6, 'trim', .008, N)
        m.cyl(.05, .018, .034, 20, 'dark', .004, N)
        m.cyl(.033, .03, .043, 6, 'steel', .004, N)
    m.box(-.125, .125, -.206, -.12, -.022, .03, 'trim', .012, matrix=F)
    for i in range(6):
        x = (i - 2.5) * .036
        m.box(x - .0095, x + .0095, -.19, -.136, -.027, -.012, 'dark', .003, matrix=F)
    # The service door at the back.
    B = at(0, 1.34, .2255) @ rot('X', 6.2)
    m.box(-.168, .168, -.045, .2, -.03, .008, 'dark', .012, matrix=B)
    for i in range(5):
        m.box(-.14, .14, -.02 + i * .042, .004 + i * .042, -.01, .018, 'steel', .005, matrix=B)
    # An aerial on a folded foot.
    facet(m, [(1.622, .085, .075), (1.636, .078, .068), (1.662, .034, .03)], HEXAGON,
          .005, 'trim')
    m.rod((0, 1.655, 0), (0, 1.79, 0), .009, 'steel', 8)
    for y in (1.69, 1.712, 1.734):
        m.torus(.013, .005, 12, 6, 'steel', at(0, y, 0))
    m.ball(.032, 'glow', at(0, 1.812, 0), 16, 10)


def snout(m):
    """The upper jaw over the wearer's brow, drawn on the figure in one piece."""
    A = at(0, 1.538, -.2) @ rot('X', -86)
    rows = [
        (-.04, .2, .09, .002), (.03, .19, .085, 0), (.09, .162, .072, -.006), (.15, .128, .056, -.014), (.2, .112, .049, -.017),
        (.24, .104, .044, -.018), (.268, .084, .033, -.019), (.281, .05, .018, -.02),
    ]
    loft(m, rows, 3.2, 28, matrix=A)
    for s in (-1, 1):
        # An eye with a slit in it, deep under a heavy brow.
        E = at(s * .122, 1.612, -.262)
        m.ball(.041, 'glow', E, 18, 12)
        m.ball(.041, 'dark', E @ rot('Y', -s * 14) @ rot('X', 4) @ at(0, 0, -.004) @ scale(.2, .74, 1), 10, 8)
        sweep(
            m, [(s * .035, 1.606, -.35), (s * .095, 1.648, -.312), (s * .168, 1.667, -.262), (s * .222, 1.645, -.19), (s * .252, 1.608, -.09)],
            [.014, .027, .033, .033, .008], 12, n=5,
        )
        sweep(m, [(s * .05, 1.587, -.33), (s * .075, 1.586, -.4), (s * .062, 1.575, -.452)], [.012, .02, .016], 10, n=4)
        m.ball(.0125, 'dark', at(s * .062, 1.567, -.466) @ scale(1.1, .8, .7), 10, 6)
        for i, (f, w, h) in enumerate(((.05, .16, .036), (.1, .138, .046), (.155, .108, .036), (.205, .094, .034), (.245, .07, .056))):
            y = 1.538 - (.062 - .1 * f)
            m.cyl(.0145, -.012, h, 8, 'white', .001, at(s * w, y - .018, -.2 - f) @ rot('X', 180), r1=.002)


@item('head/dragon', 'head')
@ajar
def _(m, _b):
    rows = [(.206, 1.183, 52), (.222, 1.21, 55), (.226, 1.27, 57), (.225, 1.35, 57), (.224, 1.42, 55), (.223, 1.45, 48), (.223, 1.458, 0)]
    crown = bowl(.223, 1.468, 1.468, .19, 2)
    shell(m, rows + [(r, y, 0) for r, y in crown])
    for edge in rim(rows):
        sweep(m, edge, [.009, .009], 8, 'trim', n=3)
    careful(m)
    # Three rows of scales down the neck.
    for j in range(3):
        for i in range(8 - j % 2):
            a = 76 + (i + j % 2 / 2) * 29.7
            S = Matrix.Translation(polar(.226, 1.226 + j * .058, a)) @ rot('Y', -a) @ rot('X', 9)
            plate(m, [(0, -.044), (.044, -.012), (.056, .036), (-.056, .036), (-.044, -.012)], .018, 'main', S, .006)
    with plain(m):
        snout(m)
        m.zone = 'trim'
        for s in (-1, 1):
            sweep(
                m, [(s * .15, 1.61, -.02), (s * .205, 1.7, .05), (s * .245, 1.765, .17), (s * .23, 1.87, .285)],
                [.046, .038, .025, .002], 12, n=6,
            )
            for i in range(3):
                y, x = 1.405 - i * .078, .272 - i * .013
                sweep(
                    m, [(s * (x - .02), y, .02), (s * (x + .05), y + .012, .08), (s * (x + .1 - i * .015), y + .045, .185 - i * .015)],
                    [.032, .023, .002], 8, flat=.42, n=4,
                )
    m.zone = 'trim'
    for i in range(7):
        t = math.radians(-6 + i * 19)
        y, z = 1.468 + .19 * math.cos(t), .223 * math.sin(t)
        k = 1.15 - .09 * abs(i - 2)
        base, tip = Vector((0, y - .012, z)), Vector((0, y + k * .078 * math.cos(t), z + k * (.075 * math.sin(t) + .035)))
        along = Vector((0, -math.sin(t), math.cos(t))) * .03
        # Four-sided spines that come to a point from the front too.
        ring = [base - along, base + Vector((.021, 0, 0)), base + along, base - Vector((.021, 0, 0))]
        skin(m, [ring, [tip.lerp(p, .02) for p in ring]], bevel=.003, seg=1, angle=.6)


@item('head/ninja', 'head')
@lean
def _(m, _b):
    """Wound cloth with a slit for the eyes, as close to the head as it goes."""
    rows = [
        (.187, 1.188, 0), (.2, 1.208, 0), (.207, 1.25, 0), (.208, 1.337, 0), (.208, 1.341, 24), (.208, 1.348, 46),
        (.208, 1.362, 57), (.208, 1.39, 61), (.208, 1.42, 59), (.208, 1.438, 50), (.208, 1.448, 30), (.208, 1.452, 0),
    ]
    shell(m, rows + [(r, y, 0) for r, y in bowl(.208, 1.468, 1.475, .112, 2.4)])
    right, left = rim(rows, .001)
    loop = right + left[::-1]
    sweep(m, loop + loop[:2], [.007, .007], 8, n=2)
    # Two turns of the cloth cross under the eyes.
    for y, turn, r in ((1.243, 4, .2125), (1.29, -4, .2145)):
        T = at(0, y, 0) @ rot('Z', turn) @ at(0, -y, 0)
        band(m, [(r - .006, y - .034), (r, y - .028), (r + .001, y + .024), (r - .006, y + .031)], .01, matrix=T)
    m.zone = 'trim'
    band(m, [(.213, 1.46), (.217, 1.465), (.217, 1.503), (.212, 1.508)], .012)
    careful(m)
    for y in (1.469, 1.495):
        band(m, [(.2195, y), (.2195, y + .005)], .006, mat='dark', bevel=.001)
    with stiff(m, 0, 1.484, -.217):
        plate(m, [(-.066, -.026), (.066, -.026), (.066, .026), (-.066, .026)], .014, 'steel', at(0, 1.484, -.223))
        for s in (-1, 1):
            tack(m, at(.052 * s, 1.484, -.23), .0065, 'gold')
        sigil(m, at(0, 1.484, -.231), .023, 'dark')
    with stiff(m, 0, 1.484, .217):
        blob(m, 0, 1.484, .23, .03, s=(1.15, .9, .8))
        for s in (-1, 1):
            sweep(
                m, [(s * .008, 1.482, .235), (s * .06, 1.45, .29), (s * .07, 1.36, .318), (s * .115, 1.27, .35)],
                [.012, .028, .03, .024], 10, flat=.25, n=7,
            )


@item('head/hood', 'head')
@ajar
def _(m, _b):
    # The peak comes down to a point between the brows. Two folded sides stay clear of face prints.
    rows = [(.247, 1.15, 54), (.248, 1.207, 54), (.232, 1.27, 54), (.226, 1.33, 54), (.225, 1.44, 54), (.225, 1.475, 50), (.225, 1.48, 0)]
    shell(m, rows + [(r, y, 0) for r, y in bowl(.225, 1.49, 1.495, .15, 2.3)], .022, bevel=.005)
    sweep(
        m,
        [(0, 1.53, .07), (0, 1.578, .165), (0, 1.56, .245), (0, 1.49, .29), (0, 1.41, .287)],
        [.13, .108, .08, .048, .014],
        18,
        flat=.88,
        n=7,
    )
    band(m, [(.253, 1.15), (.269, 1.179), (.247, 1.207)], .028, 48, 'trim')
    band(m, [(.26, 1.197), (.255, 1.228)], .016, 48)
    for s in (-1, 1):
        path = [
            (s * .172, 1.19, -.152),
            (s * .178, 1.277, -.149),
            (s * .178, 1.407, -.138),
            (s * .14, 1.488, -.19),
            (s * .07, 1.499, -.232),
            (0, 1.478, -.244),
        ]
        sweep(m, path, [.035, .029, .034, .047, .041, .029], 10)
        sweep(m, [(x, y - .012, z - .022) for x, y, z in path], [.009, .008], 8, 'trim')
        strap(m, bowl(.225, 1.5, 1.5, .147, 2.3)[2:], .006, .007, 'trim', back=False, x=s * .056)
        for i in range(3):
            a = s * (72 + i * 28)
            A = at(*polar(.239, 1.245, a)) @ rot('Y', -a)
            plate(
                m,
                [(-.038, .117), (.018, .124), (.042, .014), (0, -.042), (-.029, .019)],
                .021,
                'main',
                A,
                .007,
            )
    careful(m)
    # A swept leaf held by the clasp.
    with stiff(m, .2, 1.47, -.16):
        A = at(.177, 1.464, -.149) @ rot('Y', -42) @ rot('Z', -34)
        plate(
            m,
            [
                (0, 0),
                (.044, .048),
                (.035, .126),
                (-.006, .218),
                (-.052, .128),
                (-.019, .113),
                (-.052, .101),
                (-.04, .046),
            ],
            .019,
            'trim',
            A,
            .004,
        )
        m.rod(A @ Vector((0, 0, -.013)), A @ Vector((-.008, .18, -.013)), .005, 'gold', 7)
        seal(m, A @ at(0, 0, -.018), .038, 'main')
    seal(m, at(0, 1.181, -.269), .038, 'main')
    # The rim has to sit proud of the rolled cloth or the stitching disappears from the front.
    for s in (-1, 1):
        hem = [
            (0, 1.479, -.276),
            (.071 * s, 1.498, -.273),
            (.153 * s, 1.477, -.224),
            (.193 * s, 1.397, -.172),
            (.197 * s, 1.31, -.175),
            (.201 * s, 1.206, -.175),
        ]
        sweep(m, hem, [.008, .006], 8, 'trim', n=3)
        for i in range(4):
            y = 1.271 + i * .045
            m.rod((.184 * s, y, -.174), (.188 * s, y + .017, -.175), .003, 'gold', 6)
    A = at(0, 1.532, -.243)
    plate(m, [(-.039, .019), (.0, .076), (.039, .019), (0, -.049)], .023, 'trim', A, .005)
    sigil(m, A @ at(0, .016, -.017), .033, 'gold', 4)
    tack(m, A @ at(0, .016, -.021), .008, 'main')
