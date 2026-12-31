"""The shield company and the pit ogre."""

from foes_shapes import *

MOSS, JAW = 0x5D883D, 0x456335
OGRE, CLAY, CINNAMON = 0xDE9560, 0xC36E48, 0x924A31


def cuirass(m, ogre):
    """Stacked collar and a chest plate that wraps around to the back."""
    w = .412 if ogre else .359
    carved(
        m,
        OGRE if ogre else MOSS,
        [
            (-.064, .31, .225),
            (.39, w, .276),
            (.686, w + .024, .235),
            (.77, w - .033, .182),
            (.809, .217, .173),
        ],
        rounding=.42,
    )
    if not ogre:
        for i, (c, y) in enumerate([(IRON, .155), (SHADE, .305), (IRON, .46)]):
            carved(
                m,
                c,
                [
                    (y - .105, .309 + i * .014, .276, -.014),
                    (y - .06, .377, .299, -.014),
                    (y + .064, .382, .288, -.014),
                    (y + .149, .341, .264, -.014),
                ],
                rounding=.47,
            )
        crest(
            m,
            RUBY,
            [(-.257, .715), (.258, .715), (.175, .438), (0, .304), (-.165, .421)],
            .068,
            T(0, 0, -.274),
            .014,
        )
        badge(m, T(0, .567, -.318), .118, ORANGE)
        for s in SIDES:
            for i in range(3):
                pin(m, T(s * .283, .126 + .157 * i, -.297), .025)
    else:
        # Leather bandolier is made to the belly's profile.
        ball(m, OGRE, 0, .267, -.074, .47, .463, .444, n=22)
        ball(m, CINNAMON, .12, .189, -.493, .029, .02, .017, n=8)
        for side in (1, -1):
            p = [
                (-.391, .72, .114),
                (-.368, .697, -.218),
                (-.281, .602, -.348),
                (-.174, .514, -.451),
                (-.038, .398, -.533),
                (.129, .279, -.537),
                (.257, .157, -.47),
                (.368, .029, -.316),
            ]
            if side < 0:
                p = [(-x * .98, y, -z * .76) for x, y, z in p]
            curl(m, HIDE, [(*v, .081, .036) for v in p], n=10)
        for x, y, z in [(-.284, .602, -.375), (-.163, .504, -.488), (.123, .274, -.57)]:
            pin(m, T(x, y, z), .036, STEEL)
        badge(m, T(-.031, .39, -.554), .118, RED)
        if not m.far:
            for i in range(3):
                M = T(.265, .405 - i * .04, -.413 - i * .008) @ rot('Y', -30) @ rot('Z', -17)
                block(m, CLAY, 0, 0, 0, .127, .016, .025, .005, M)
    rim(m, RUBY if not ogre else DARK, .332, .649, .789, scale(1.23, 1, .87), 18, edge=.025)
    rim(m, BRASS, .328, .755, .791, scale(1.24, 1, .89), 20)
    # Flared skirt, front cloth and a heavy buckle.
    A = T(0, 0, -.051) @ scale(1.164, 1, 1.31) if ogre else I
    carved(m, DARK, [(-.147, .379, .307), (-.072, .404, .309), (.088, .367, .298)], A, rounding=.54)
    block(m, HIDE, 0, -.006, 0, .79, .145, .639, .037, A)
    for s in SIDES:
        pin(m, A @ T(s * .254, .01, -.318), .029)
    crest(
        m,
        HIDE if ogre else RUBY,
        [
            (-.172, .028),
            (.172, .028),
            (.201, -.31),
            (.084, -.351),
            (.032, -.289),
            (-.015, -.389),
            (-.184, -.323),
        ],
        .06,
        A @ T(0, 0, -.305),
        .011,
    )
    badge(m, A @ T(0, -.028, -.346), .12, BONE if ogre else RED)


def brute_body(m, lod):
    cuirass(m, False)


def ogre_body(m, lod):
    cuirass(m, True)


def jowls(m, ogre):
    s1, s2 = (OGRE, CLAY) if ogre else (MOSS, JAW)
    A = T(0, .032, -.047) @ scale(1.14, 1.04, 1.14) if ogre else I
    carved(
        m,
        s1,
        [
            (-.045, .195, .176, -.043),
            (.056, .266, .216, -.026),
            (.241, .247, .241, -.023),
            (.36, .204, .187),
            (.402, .115, .124),
        ],
        A,
        18,
        .68,
    )
    block(m, s2, 0, -.018, -.12, .46, .223, .36, .078, A, 3)
    block(m, s1, 0, -.017, -.18, .414, .193, .274, .065, A, 3)
    crest(
        m,
        INK,
        [
            (-.196, .082),
            (-.167, .021),
            (.095, .008),
            (.183, .049),
            (.202, .091),
            (.079, .059),
            (-.069, .078),
        ],
        .079,
        A @ T(0, 0, -.277),
        .015,
    )
    eyes(m, .119, .183, -.241, .067 if ogre else .061, EYE if ogre else ORANGE, A, 19, glow=not ogre)
    for s in SIDES:
        tusk(m, A @ T(s * .15, -.002, -.307) @ rot('Y', -12 * s), .046, .165 if ogre else .156, s * .28)
        if not m.far:
            for x in (.022, .063):
                cone(m, .018, 0, .035, A @ T(s * x, .071, -.323) @ rot('X', 180), TOOTH, 7)
        ball(m, s1, s * .19, .109, -.178, .067, .059, .075, A)
        ball(m, s2, s * .058, .13, -.28, .061, .046, .06, A)
        ball(m, DARK, s * .055, .124, -.332, .022, .011, .012, A, n=8)
    ball(m, s1, 0, .157, -.278, .076, .067, .062, A, n=14)
    return A


def brute_head(m, lod):
    jowls(m, False)
    carved(
        m,
        SHADE,
        [
            (.221, .29, .287, -.021),
            (.266, .291, .289, -.021),
            (.387, .222, .216),
            (.444, .136, .131),
            (.467, .096, .085),
        ],
        n=20,
        rounding=.61,
    )
    for s in SIDES:
        M = T(s * .134, .234, -.28) @ rot('Y', -s * 13) @ rot('Z', s * 13)
        block(m, BRASS, 0, 0, 0, .312, .058, .061, .009, M)
        pin(m, M @ T(s * .058, 0, -.028), .021)
        block(m, IRON, s * .251, .143, -.031, .093, .281, .348, .031)
        A = T(s * .225, .317, .02) @ rot('Z', -s * 74)
        rim(m, BRASS, .092, -.023, .089, A, 10)
        tusk(m, A @ T(0, .071, 0), .067, .246, -.47 * s)
    crest(
        m,
        STEEL,
        [(-.064, .334), (0, .452), (.064, .334), (.03, .105), (-.026, .105)],
        .077,
        T(0, 0, -.275),
        .01,
    )
    badge(m, T(0, .312, -.32), .063, RUBY)
    rim(m, BRASS, .109, .433, .474, n=14)
    for i in range(5):
        x = .442 - min(.18, .031 * abs(i - 1))
        block(m, RED, 0, x, -.13 + .065 * i, .094, .177, .071, .017, T(0, 0, 0) @ rot('X', (i - 2) * 4))


def ogre_head(m, lod):
    A = jowls(m, True)
    for s in SIDES:
        B = A @ T(.116 * s, .242, -.234) @ rot('Y', -s * 15) @ rot('Z', s * 17)
        ball(m, CINNAMON, 0, 0, 0, .156, .044, .049, B, n=12)
        ball(m, CLAY, s * .254, .178, .001, .085, .104, .047, A)
        if not lod:
            tint(m, GOLD)
            m.torus(.058, .014, 13, 6, matrix=A @ T(s * .287, .068, -.029) @ FRONT)
    for i in range(7):
        z = -.141 + i * .066
        h = .53 - .013 * (i - 1) ** 2
        curl(
            m,
            RED if i % 2 else RUBY,
            [
                (0, h - .21, z, .064),
                (0, h - .072, z + .004, .076),
                (-.022, h, z + .084, .042),
                (-.031, h + .017, z + .123, .009),
            ],
            A,
        )
    if not lod:
        for i in range(5):
            cone(
                m,
                .022,
                0,
                .062 - abs(i - 2) * .012,
                A @ T(.048 * (i - 2), -.071, -.289) @ rot('X', -154),
                CINNAMON,
                6,
            )
        tint(m, GOLD)
        m.torus(.045, .01, 16, 6, matrix=A @ T(0, .1, -.349) @ FRONT)


def shield_wall(m):
    """A reinforced tower shield. Three nested bevels outline a painted beast face."""
    S = T(.051, -.604, -.269) @ rot('X', -28)
    shape = [
        (-.488, .427),
        (-.284, .596),
        (0, .55),
        (.284, .596),
        (.488, .427),
        (.426, -.379),
        (.316, -.546),
        (0, -.722),
        (-.326, -.546),
        (-.426, -.379),
    ]
    for c, w, z, d in [
        (SHADE, 1.046, .041, .128),
        (BRASS, 1.02, -.033, .067),
        (IRON, .951, -.055, .059),
        (DARK, .868, -.069, .054),
        (RED, .829, -.091, .032),
    ]:
        crest(m, c, [(x * w, y * w) for x, y in shape], d, S @ T(0, 0, z), .018)
    for s in SIDES:

        def relief(col, outline, z=-.127):
            crest(m, col, [(s * x, y) for x, y in outline], .042, S @ T(0, 0, z), .008)

        relief(RUBY, [(.013, .37), (.325, .36), (.32, -.27), (.075, -.488)])
        relief(BRASS, [(0, .202), (.335, .373), (.298, .127), (.164, -.116), (0, -.267)], -.165)
        relief(SHADE, [(0, .147), (.261, .28), (.238, .119), (.126, -.077), (0, -.214)], -.191)
        relief(GOLD, [(.039, .044), (.184, .118), (.154, .029), (.081, -.013)], -.219)
        relief(TOOTH, [(.112, -.114), (.232, -.059), (.172, -.303)], -.192)
        for x, y in ((.406, .38), (.405, .121), (.37, -.219), (.316, -.424), (.189, .49)):
            pin(m, S @ T(x * s, y, -.09), .031)
    badge(m, S @ T(0, -.086, -.222), .092, RED)
    badge(m, S @ T(0, -.494, -.099), .061, GOLD)


def mace(m, ogre):
    M = T(0, -.581, -.034) @ FRONT
    rim(m, WOOD, .048, -.253, .851, M, 12)
    for y, c in [(-.266, BRASS), (-.177, DARK), (.117, IRON), (.439, BRASS)]:
        rim(m, c, .067, y, y + .073, M, 10)
    A = M @ T(0, .714, 0)
    if ogre:
        block(m, SHADE, 0, 0, 0, .556, .442, .415, .055, A)
        # The end of the haft is visible head-on when the ogre drops the hammer.
        end = A @ T(0, .226, 0) @ BACK
        block(m, IRON, 0, 0, 0, .29, .296, .056, .029, end)
        badge(m, end @ T(0, 0, -.039), .109, ORANGE, True)
        for i in SIDES:
            for j in SIDES:
                pin(m, end @ T(i * .107, j * .107, -.032), .018)
        for s in SIDES:
            B = A @ rot('Z', -s * 90)
            rim(m, BRASS, .289, .189, .273, B, 8)
            rim(m, STEEL, .246, .25, .33, B, 8, edge=.02)
            block(m, IRON, 0, 0, s * .214, .296, .285, .061, .04, A)
            badge(m, A @ rot('Y', 90 * (s + 1)) @ T(0, 0, -.247), .122, ORANGE)
    else:
        rim(m, IRON, .186, -.183, .191, A, 9, edge=.031)
        for y in (-.152, .105):
            rim(m, BRASS, .191, y, y + .049, A, 9)
        for i in range(9):
            cone(m, .056, 0, .142, A @ rot('Y', i * 40) @ T(0, 0, -.177) @ FRONT, STEEL, 7)
        cone(m, .087, .165, .317, A, STEEL, 8)


def brute_arm(s, ogre=False, shield=True):
    def draw(m, lod):
        skin = OGRE if ogre else MOSS
        ball(m, skin, 0, -.173, 0, .165, .287, .17, n=14)
        rim(m, DARK, .153, -.516, -.263, n=12, end=.17)
        for y in (-.493, -.313):
            rim(m, BRASS if ogre else STEEL, .173, y, y + .047, n=12)
        block(m, skin, 0, -.578, -.041, .282, .259, .29, .083, seg=3)
        ball(m, skin, -s * .103, -.55, -.111, .084, .07, .107)
        for i in range(3):
            ball(m, skin, s * (i - 1) * .077, -.596, -.168, .048, .082, .046, n=9)
        A = T(s * .035, .01, 0)
        carved(
            m,
            IRON if not ogre else RUBY,
            [(-.103, .211, .207), (-.008, .213, .217), (.093, .182, .19), (.157, .109, .124)],
            A,
            n=14,
            rounding=.62,
        )
        rim(m, BRASS, .235, -.119, -.064, A, n=14, edge=.011)
        for a in (-47, 0, 47):
            cone(
                m, .055, 0, .174, A @ T(s * .036, .069, 0) @ rot('Z', -s * 27) @ rot('X', a) @ T(0, .035, 0), BONE, 8
            )
        if s > 0:
            mace(m, ogre)
        elif shield:
            shield_wall(m)

    return draw


def brute_leg(m, lod):
    block(m, HIDE, 0, -.13, 0, .316, .361, .32, .048)
    carved(m, IRON, [(-.61, .147, .151), (-.373, .153, .187), (-.271, .155, .166)], n=12, rounding=.5)
    rim(m, BRASS, .184, -.361, -.311, n=12)
    block(m, SHADE, 0, -.64, -.075, .322, .183, .454, .049)
    block(m, STEEL, 0, -.651, -.19, .334, .136, .224, .04)
    block(m, DARK, 0, -.718, -.075, .336, .058, .467, .018)
