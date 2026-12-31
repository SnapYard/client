"""In hand. The hand closes around its x axis; +x points forward when carried. Whatever goes through the hand has a `grasp` there,
as thick as the hollow of the hand, so that nothing rattles in it."""
from wardrobe_shapes import *
from wardrobe_shared import DUMMY_RIGHT, dummy_grip, mount
from figure_shapes import facet


@item('held/sword', 'handR')
def _(m, _b):
    M = DUMMY_RIGHT @ at(0, .115, 0)
    blade(m, M, .74, .042)
    hilt(m, DUMMY_RIGHT)


@item('held/shield', 'handR', 'armL')
def _(m, bone):
    if bone == 'handR':
        blade(m, DUMMY_RIGHT @ at(0, .115, 0), .62, .041)
        hilt(m, DUMMY_RIGHT)
        return
    heater(m)


def heater(m, large=False):
    S = mount() if large else dummy_arm(-1) @ at(-.158, -.275, 0) @ rot('Y', 90)
    o = [
        (-.2, .24),
        (-.1, .262),
        (0, .275),
        (.1, .262),
        (.2, .24),
        (.205, .02),
        (.16, -.15),
        (.08, -.26),
        (0, -.31),
        (-.08, -.26),
        (-.16, -.15),
        (-.205, .02),
    ]
    m.zone = 'trim'
    plate(m, [(x * 1.09, y * 1.07) for x, y in o], .026, matrix=S, bevel=.008)
    m.zone = 'main'
    plate(m, o, .042, matrix=S @ at(0, 0, -.004), bevel=.01)
    m.zone = 'trim'
    if large:
        # Cloisonné field inside the studded edge. Its crest comes from the wearer's emblem.
        plate(m, [(.84 * x, .84 * y) for x, y in o], .015, 'trim', S @ at(0, 0, -.026), .005)
        for i in range(len(o)):
            p, q = o[i], o[(i + 1) % len(o)]
            m.rod(
                S @ Vector((.84 * p[0], .84 * p[1], -.035)),
                S @ Vector((.84 * q[0], .84 * q[1], -.035)),
                .0045,
                'dark',
                6,
            )
    else:
        plate(m, star(.115, .05), .02, matrix=S @ at(0, .02, -.028))
    if not large:
        # Two straps hold it to the forearm.
        for y in (-.075, .005):
            m.box(-.052, .052, y - .014, y + .014, .01, .062, 'leather', .008, matrix=S)
    else:
        m.box(-.02, .02, -.05, .05, 0, .05, 'leather', .008, matrix=S)
    for s in (-1, 1):
        for i in range(6):
            j = (2 + s * i) % len(o)
            v, w = o[j], o[(j + s) % len(o)]
            m.rod(S @ Vector((v[0], v[1], -.024)), S @ Vector((w[0], w[1], -.024)), .008, 'gold', 7)
            tack(m, S @ at(v[0] * .88, v[1] * .86, -.028), .012, 'trim')
        for i in range(3):
            A = S @ at(0, -.11 - .041 * i, -.037 if large else -.027)
            plate(
                m,
                [(0, -.039), (s * (.118 - i * .025), .022), (s * (.116 - i * .025), .005), (0, -.06)],
                .01,
                'gold' if large else 'trim',
                A,
                .002,
            )
    if not large:
        seal(m, S @ at(0, .02, -.044), .058, 'trim', 'gold')


def broad(m, L=1.24, mat='plastic'):
    # Twice the sword: big enough to follow with the eye in a crowd.
    M = DUMMY_RIGHT @ at(0, .118, 0)
    blade(m, M, L, .082, mat, .022)
    m.zone = 'trim'
    for s in (-1, 1):
        m.box(-.013, .013, .06, L * .7, s * .021 - .006, s * .021 + .006, bevel=.004, matrix=M)
    m.box(-.17, .17, -.026, .03, -.034, .034, bevel=.012, matrix=M)
    [m.ball(.04, 'gold', M @ at(s * .175, .002, 0), 14, 10) for s in (-1, 1)]
    grasp(m, DUMMY_RIGHT, .08, cap='gold')
    m.cyl(.026, -.13, -.08, 14, 'leather', .003, DUMMY_RIGHT)
    m.ball(.045, 'gold', DUMMY_RIGHT @ at(0, -.162, 0), 16, 12)
    for s in (-1, 1):
        A = M @ rot('Y', 90 * (s + 1)) @ rot('Y', 90)
        seal(m, A @ at(0, .032, -.021), .052, 'trim', 'gold', 6)
        for i in range(3):
            sigil(m, A @ at(0, .14 + .066 * i, -.022), .028 - i * .004, 'gold')
    m.zone = 'main'


@item('held/broad', 'handR', 'armL')
def _(m, bone):
    heater(m, True) if bone == 'armL' else broad(m)


@item('held/round', 'handR', 'armL')
def _(m, bone):
    if bone == 'handR':
        axe(m)
        return
    S = dummy_arm(-1) @ at(-.158, -.275, 0) @ rot('Z', 90)
    for y in (-.05, .03):
        m.box(y - .014, y + .014, -.062, .0, -.052, .052, 'leather', .008, matrix=S)
    m.lathe([(0, -.012), (.255, -.012), (.262, .004), (.25, .016), (.1, .045), (0, .05)], 44, 'plastic', S)
    m.zone = 'trim'
    m.torus(.255, .018, 44, 10, matrix=S)
    m.ball(.07, 'steel', S @ at(0, .035, 0) @ scale(1, .7, 1), 22, 12)
    for i in range(4):
        m.box(.06, .24, .012, .05, -.022, .022, bevel=.006, matrix=S @ rot('Y', i * 90 + 45) @ rot('Z', -9))
        m.ball(.012, 'steel', S @ rot('Y', i * 90) @ at(.21, .032, 0), 8, 6)


def axe(m):
    M = DUMMY_RIGHT
    m.cyl(.021, -.24, .46, 14, 'wood', .005, M)
    grasp(m, M)
    o = [(0, -.05), (.07, -.075), (.15, -.14), (.185, -.03), (.185, .04), (.15, .14), (.07, .07), (0, .05)]
    for s in (-1, 1):
        m.zone = 'steel'
        plate(m, o, .024, 'steel', M @ at(0, .38, 0) @ scale(s, 1, 1), .008)
    m.zone = 'trim'
    m.cyl(.03, .32, .45, 16, matrix=M)
    facet(m, [(-.262, .02, .02), (-.252, .033, .033), (-.228, .033, .033), (-.218, .024, .024)], NUT, .004, matrix=M)
    m.zone = 'main'


DUMMY_LEFT = dummy_grip(-1) @ rot('Z', 90)


@item('held/daggers', 'handR', 'handL')
def _(m, bone):
    M = DUMMY_RIGHT if bone == 'handR' else DUMMY_LEFT
    blade(m, M @ at(0, .115, 0), .36, .04)
    hilt(m, M, .066)


@item('held/longknives', 'handR', 'handL')
def _(m, bone):
    G = DUMMY_RIGHT if bone == 'handR' else DUMMY_LEFT
    M = G @ at(0, .118, 0)
    blade(m, M, .74, .062, t=.018)
    m.zone = 'trim'
    for s in (-1, 1):
        m.box(-.01, .01, .05, .46, s * .017 - .005, s * .017 + .005, bevel=.003, matrix=M)
    m.box(-.12, .12, -.022, .024, -.028, .028, bevel=.01, matrix=M)
    grasp(m, G, .08, cap='gold')
    m.ball(.04, 'gold', G @ at(0, -.112, 0), 14, 10)
    m.zone = 'main'

    # A gilt leaf-shaped guard and a central fuller.
    for s in (-1, 1):
        A = M @ rot('Y', 90 * (1 + s))
        seal(m, A @ at(0, 0, -.033), .037, 'trim')
        plate(m, [(-.034, .061), (0, .144), (.034, .061), (0, .083)], .009, 'gold', A @ at(0, 0, -.021), .002)
        B = M @ at(s * .087, .006, 0) @ rot('Z', -s * 28)
        m.cyl(.025, -.021, .029, 10, 'gold', .005, B)
        jewel(m, .023, 'trim', B @ at(0, .034, 0))


@item('held/titanaxe', 'handR')
def _(m, _b):
    # The great axe, half as big again, with its edges ground bright.
    M = DUMMY_RIGHT
    m.cyl(.026, -.5, .98, 16, 'wood', .006, M)
    o = [
        (0, -.11),
        (.14, -.15),
        (.32, -.33),
        (.41, -.14),
        (.425, .03),
        (.385, .22),
        (.29, .38),
        (.14, .16),
        (0, .11),
    ]
    for s in (-1, 1):
        plate(m, o, .034, 'steel', M @ at(0, .78, 0) @ scale(s, 1, 1), .013)
        m.zone = 'main'
        plate(m, [(x * .66, y * .66) for x, y in o], .058, matrix=M @ at(0, .78, 0) @ scale(s, 1, 1), bevel=.01)
    m.zone = 'trim'
    m.cyl(.048, .64, .92, 20, matrix=M)
    m.cyl(.03, .92, 1.08, 14, 'steel', matrix=M, r1=.004)
    m.ball(.046, matrix=M @ at(0, -.5, 0), seg=16, rings=10)
    grasp(m, M)
    grasp(m, M @ at(0, -.3, 0), .07, cap='gold')
    m.zone = 'main'

    for s in (-1, 1):
        A = M @ at(0, .78, 0) @ rot('Y', 90 * (1 + s))
        seal(m, A @ at(0, 0, -.048), .087, 'main', 'trim')
        sigil(m, A @ at(0, 0, -.113), .053, 'trim', 4)
        for k in (-1, 1):
            B = A @ scale(k, 1, 1)
            crest = [(.055, 0), (.193, .113), (.141, .014), (.202, -.1)]
            plate(m, crest, .014, 'trim', B @ at(0, 0, -.034), .003)
            for y in (-.116, .144):
                tack(m, B @ at(.187, y, -.031), .014, 'gold')
    for y in (.231, .528, .613, -.451):
        m.cyl(.034, y, y + .032, 14, 'trim', .006, M)


@item('held/greataxe', 'handR')
def _(m, _b):
    M = DUMMY_RIGHT
    m.cyl(.021, -.42, .66, 14, 'wood', .005, M)
    o = [(0, -.07), (.09, -.1), (.21, -.21), (.265, -.09), (.275, .02), (.25, .14), (.19, .24), (.09, .1), (0, .07)]
    for s in (-1, 1):
        plate(m, o, .026, 'steel', M @ at(0, .52, 0) @ scale(s, 1, 1), .01)
        m.zone = 'trim'
        plate(m, [(x * .62, y * .62) for x, y in o], .042, matrix=M @ at(0, .52, 0) @ scale(s, 1, 1), bevel=.008)
    m.cyl(.036, .42, .62, 18, matrix=M)
    m.ball(.036, matrix=M @ at(0, -.42, 0), seg=14, rings=9)
    grasp(m, M)
    grasp(m, M @ at(0, -.27, 0), .065, cap='gold')
    m.zone = 'main'


@item('held/bow', 'handL')
def _(m, _b):
    bow(m)


@item('held/hunter', 'handL', 'handR')
def _(m, bone):
    bow(m) if bone == 'handL' else broad(m, 1.05, 'white')


def bow(m):
    # Upright once the arm is raised, with the string toward the shoulder.
    M = DUMMY_LEFT
    grasp(m, M, .08, cap='gold')
    for s in (-1, 1):
        sweep(
            m,
            [
                M @ Vector((x, y * s, 0))
                for x, y in ((-.012, .05), (-.045, .2), (-.01, .42), (.1, .6), (.085, .68))
            ],
            [.021, .021, .017, .012, .006],
            10,
        )
        m.zone = 'trim'
        m.torus(.022, .007, 16, 6, matrix=M @ at(-.018, .085 * s, 0))
        m.ball(.013, matrix=M @ at(.09, .665 * s, 0), seg=10, rings=6)
        m.zone = 'main'
        # Gold limbs and raised nocks trace a recurve silhouette at fighting distance.
        A = M @ scale(1, s, 1)
        plate(
            m,
            [
                (-.029, .077),
                (-.08, .207),
                (-.074, .308),
                (-.018, .443),
                (.022, .41),
                (-.008, .236),
                (.008, .109),
            ],
            .038,
            'trim',
            A,
            .007,
        )
        plate(m, [(-.026, .14), (-.059, .257), (-.02, .364), (-.028, .253)], .046, 'main', A, .005)
        sweep(
            m,
            [(.021, .467, 0), (.091, .574, 0), (.103, .624, 0), (.086, .701, 0)],
            [.016, .024, .021, .008],
            9,
            'trim',
            A,
        )
        jewel(m, .021, 'glow', A @ at(.084, .678, 0))
        for side in (-1, 1):
            seal(m, A @ at(-.039, .18, side * .026) @ rot('Y', 90 * (side + 1)), .025, 'main')
    m.cyl(.004, -.672, .672, 6, 'cord', 0, M @ at(.09, 0, 0))  # Drawn to the fingers in battle.


@item('held/hammer', 'handR')
def _(m, _b):
    m.zone = 'trim'
    m.cyl(.022, -.22, .42, 14, 'wood', .005, DUMMY_RIGHT)
    grasp(m, DUMMY_RIGHT)
    m.zone = 'main'
    m.box(-.16, .16, .36, .52, -.08, .08, bevel=.02, seg=3, matrix=DUMMY_RIGHT)
    m.zone = 'trim'
    [m.box(s * .13 - .018, s * .13 + .018, .35, .53, -.09, .09, bevel=.01, matrix=DUMMY_RIGHT) for s in (-1, 1)]
    facet(m, [(-.244, .022, .022), (-.234, .036, .036), (-.21, .036, .036), (-.2, .026, .026)], NUT, .004, matrix=DUMMY_RIGHT)


@item('held/staff', 'handR')
def _(m, _b):
    M = DUMMY_RIGHT
    sweep(
        m,
        [M @ Vector(p) for p in ((0, -.46, 0), (.008, -.1, 0), (-.006, .3, 0), (0, .56, 0))],
        [.017, .021, .02, .026],
        12,
        'wood',
    )
    grasp(m, M)
    m.zone = 'trim'
    m.torus(.027, .01, 18, 8, matrix=M @ at(0, .5, 0))
    for i in range(4):
        sweep(
            m,
            [
                M @ rot('Y', i * 90) @ Vector(p)
                for p in ((.015, .54, 0), (.075, .6, 0), (.07, .68, 0), (.025, .745, 0))
            ],
            [.017, .014, .003],
            8,
            'wood',
        )
    # An armillary cage holds the crystal. Leave open bands between the arcs.
    C = M @ at(0, .646, 0)
    # Set the luminous center inside a deep-cut bezel. Side facets stay readable against clouds.
    jewel(m, .081, 'lens', C @ scale(1, 2.24, 1), 8)
    for i in range(6):
        B = C @ rot('Y', i * 60)
        plate(m, [(0, -.086), (-.029, -.007), (0, .084), (.03, -.007)], .019, 'glow', B @ at(0, 0, -.076), .003)
        tack(m, B @ at(0, -.012, -.092), .01, 'trim')
    jewel(m, .036, 'glow', C @ at(0, .119, 0), 7)
    for a in (0, 87):
        m.torus(.119, .011, 28, 7, 'trim', C @ rot('Y', a) @ rot('X', 71))
    for y in (.17, .201, .442, .529, -.264, -.417):
        m.cyl(.031, y, y + .018, 14, 'trim', .004, M)
    for s in (-1, 1):
        B = M @ at(0, .54, 0) @ rot('Y', 90 * (s + 1))
        plate(m, [(0, -.113), (-.034, -.045), (0, .03), (.034, -.045)], .041, 'trim', B @ at(0, 0, -.013))
        seal(m, B @ at(0, -.037, -.034), .023, 'glow', 'trim', 6)
    jewel(m, .038, 'glow', M @ at(0, -.46, 0), 6)


@item('held/spear', 'handR')
def _(m, _b):
    M = DUMMY_RIGHT
    m.cyl(.0185, -.6, .72, 14, 'wood', .005, M)
    grasp(m, M, cap='gold')
    facet(m, [(-.64, .004, .004), (-.6, .024, .024), (-.57, .024, .024), (-.56, .019, .019)], NUT, .002, 'steel', M)
    plate(m, [(-.02, .7), (-.055, .78), (0, .97), (.055, .78), (.02, .7)], .022, 'steel', M, .008)
    m.zone = 'main'
    m.cyl(.026, .66, .73, 16, matrix=M)
    [
        sweep(
            m, [M @ rot('Y', i * 72) @ Vector(p) for p in ((.02, .67, 0), (.05, .63, 0), (.055, .56, 0))],
            [.012, .018, .003], 7,
        )
        for i in range(5)
    ]


@item('held/energy', 'handR')
def _(m, _b):
    M = DUMMY_RIGHT
    facet(m, [(-.13, .026, .026), (-.12, .034, .034), (-.085, .034, .034), (-.08, .03, .03)], NUT, .003, matrix=M)
    grasp(m, M, .08, 'dark')
    facet(m, [(.08, .034, .034), (.088, .044, .044), (.112, .04, .04), (.122, .03, .03)], NUT, .003, matrix=M)
    m.zone = 'trim'
    m.box(.034, .05, .088, .108, -.011, .011, 'glow', .002, matrix=M)
    # A flat blade of light, cut like a crystal, between the two prongs that hold it.
    for k in (-1, 1):
        prong = [(k * .018, .112), (k * .05, .118), (k * .062, .19), (k * .046, .262), (k * .036, .2), (k * .03, .15)]
        plate(m, prong, .03, 'main', M, .005)
        plate(m, [(k * .046, .135), (k * .054, .19), (k * .046, .232), (k * .042, .19)], .036, 'trim', M, .003)
    crystal = [(0, .125), (.026, .15), (.033, .24), (.036, .7), (0, .86), (-.036, .7), (-.033, .24), (-.026, .15)]
    plate(m, crystal, .02, 'glow', M, .006)


@item('held/wrench', 'handR')
def _(m, _b):
    M = DUMMY_RIGHT @ rot('Y', 90)
    m.box(-.022, .022, -.13, .36, -.014, .014, bevel=.007, matrix=M)
    o = [
        (.03 * 0 - .03, .34), (.03, .34), (.075, .39), (.085, .45), (.06, .5), (.032, .51), (.032, .435),
        (-.032, .435), (-.032, .51), (-.06, .5), (-.085, .45), (-.075, .39),
    ]
    plate(m, o, .036, matrix=M, bevel=.007)
    grasp(m, DUMMY_RIGHT, .08, 'dark', 'steel')
    m.torus(.036, .016, 24, 8, matrix=M @ at(0, -.15, 0) @ rot('X', 90))


@item('held/flag', 'handR')
def _(m, _b):
    M = DUMMY_RIGHT
    m.cyl(.0165, -.5, .82, 14, 'wood', .004, M)
    grasp(m, M, cap='gold')
    m.ball(.026, 'gold', M @ at(0, -.5, 0), 12, 8)
    m.ball(.028, 'gold', M @ at(0, .83, 0), 14, 10)
    b = bmesh.new()
    for z, x0, x1 in (('main', 0, 1),):
        g = [
            [
                b.verts.new(
                    M @ Vector((
                        -(.012 + .36 * i / 16), .79 - .27 * k / 6 - .03 * i / 16,
                        .028 * math.sin(i / 16 * 9) * (i / 16),
                    ))
                )
                for k in range(7)
            ]
            for i in range(17)
        ]
        for p, q in zip(g, g[1:]):
            for k in range(6):
                b.faces.new((p[k], p[k + 1], q[k + 1], q[k]))
    bmesh.ops.solidify(b, geom=list(b.faces), thickness=.007)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b)
