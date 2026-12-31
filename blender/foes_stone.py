"""Two stone guardians. The first carries a ruined garden. The mountain is a walking forge.
The two halves of the breastplate are separate joints. Breaking the stone skin exposes its heart.
"""

from foes_shapes import *

SLATE, GRANITE, PALE, SHALE = 0x435963, 0x758A98, 0xA2BAC1, 0x263A47
TURF, LICHEN, FERN = 0x4D7B2B, 0x97BD43, 0x205F46
REEF, AQUA, POOL = 0x35FFE3, 0x4ECED1, 0x127C91
BASALT, COAL, CHAR, LAVA, HOT = 0x37344B, 0x201D30, 0x584C60, 0xFF541B, 0xFFBB27


def slab(m, c, p, size, turn=0, M=I):
    """A short, raked crag with broken corners."""
    x, y, z = size
    carved(
        m,
        c,
        [
            (-y * .5, x * .84, z * .84),
            (-y * .29, x, z),
            (y * .28, x * .98, z * .96, .035 * z),
            (y * .5, x * .71, z * .79, .092 * z, .064 * x),
        ],
        M @ T(*p) @ rot('Y', turn),
        8,
        .46,
        False,
        LEATHER,
    )


def spire(m, c, M, r, h, light=False):
    carved(
        m,
        c,
        [
            (0, r * .85, r * .88),
            (.18 * h, r, r),
            (.73 * h, .8 * r, .87 * r),
            (.91 * h, r * .36, .5 * r, .077 * r),
            (h, .045 * r, .041 * r, -.11 * r, .092 * r),
        ],
        M,
        7,
        .78,
        False,
        LIT if light else 1,
    )


def growth(m, M, giant):
    """The ridge silhouettes are picked out against the sky even from the far side of the field."""
    if giant:
        for i in (-1, 0, 1):
            A = M @ T(i * .197, 0, i * .083) @ rot('Z', -23 * i - 14)
            spire(m, LAVA, A, .148, .47 - i * .082, True)
            spire(m, CHAR, A, .188, .38 - i * .067)
    else:
        slab(m, TURF, (0, .037, 0), (.318, .191, .29), 17, M)
        for i in (-1, 0, 1):
            A = M @ T(.185 * i, .056, .089 * i) @ rot('Z', -22 * i + 9)
            spire(m, AQUA if i != 0 else POOL, A, .097, .389 - i * .104)
        if not m.far:
            for x, z in ((-.21, -.143), (.102, .219), (.18, -.153)):
                ball(m, LICHEN, x, .123, z, .152, .078, .103, M, n=8)


def shoulder(m, s, giant):
    A = T(s * .101, .068, 0) @ rot('Z', -s * 13)
    slab(m, COAL if giant else SHALE, (0, -.031, .02), (.509, .587, .528), 13, A)
    slab(m, LAVA if giant else POOL, (0, .124, 0), (.51, .298, .532), 8, A)
    slab(m, CHAR if giant else GRANITE, (0, .227, 0), (.531, .448, .541), 6, A)
    slab(m, BASALT if giant else SLATE, (s * .111, -.163, 0), (.458, .257, .518), 6, A)
    growth(m, A @ T(0, .371, 0) @ rot('Y', 83 if s == -1 else -45), giant)
    if giant:
        slab(m, COAL, (s * .252, .311, .059), (.293, .472, .387), 13, A)
        horn = A @ T(s * .33, .385, 0) @ rot('Z', s * -57)
        rim(m, BRASS, .202, -.05, .112, horn, 8)
        spire(m, CHAR, horn, .184, .52)
    else:
        slab(m, TURF, (s * .223, .282, -.201), (.266, .18, .193), 31, A)
        if s == 1:
            # Old root winding over the rock.
            for i in (0, 1):
                curl(
                    m,
                    FERN,
                    [
                        (.223 - i * .197, .286, -.279, .042),
                        (.292 - i * .162, .205, -.501, .037),
                        (.31 - i * .189, -.116, -.48, .029),
                        (.247 - i * .158, -.347 + i * .09, -.439, .012),
                    ],
                    A,
                    n=6,
                )


def heart(m, giant):
    A = T(0, .813, -.619)
    for r, c, y in [
        (.527, SHALE if not giant else COAL, 0),
        (.466, POOL if not giant else BRASS, .061),
        (.421, INK, .089),
        (.364, SLATE if not giant else BASALT, .109),
    ]:
        rim(m, c, r, y, y + .09, A @ FRONT, 8, edge=.024)
    for i in range(6):
        B = A @ rot('Z', i * 60)
        crest(
            m,
            LAVA if giant else REEF,
            [(-.092, .147), (.097, .147), (.036, .337), (-.032, .35)],
            .05,
            B @ T(0, 0, -.203),
            .009,
            LIT,
        )
    gem(m, HOT if giant else REEF, A @ T(0, 0, -.24) @ FRONT, .155, True)


def stone_body(giant):
    def draw(m, lod):
        c = COAL if giant else SHALE
        carved(
            m,
            c,
            [
                (-.131, .549, .438),
                (.142, .61, .427),
                (.611, .79, .561, -.012),
                (1.177, .979, .627),
                (1.454, .903, .588),
                (1.658, .612, .413),
            ],
            n=12,
            rounding=.51,
            smooth=False,
        )
        slab(m, CHAR if giant else GRANITE, (0, 1.321, .161), (.968, .733, .615), 0)
        slab(m, BASALT if giant else SLATE, (0, .794, .186), (.876, .496, .565), 7)
        if giant:
            for i in (-1, 0, 1):
                A = T(i * .414, 1.434, .484) @ rot('X', 27) @ rot('Z', -i * 22)
                spire(m, LAVA, A, .282, 1.139 - abs(i) * .172, True)
                spire(m, BASALT, A, .323, 1.021 - abs(i) * .161)
        else:
            for i in (-1, 0, 1):
                A = T(i * .519, 1.483, .309) @ rot('Y', i * 41)
                growth(m, A, False)
            slab(m, TURF, (0, 1.112, .641), (.732, .292, .229), 3)
        for i in (0, 1):
            slab(
                m,
                BASALT if giant else GRANITE,
                (0, .188 + i * .272, -.044),
                (.691 + i * .078, .294, .523 + i * .051),
                0,
            )
        for s in SIDES:
            for i in range(3):
                A = T(s * (.605 + .085 * i), .516 + .266 * i, -.418) @ rot('Z', -s * 22) @ rot('Y', -s * 17)
                slab(m, c, (0, 0, 0), (.211, .372, .197), 0, A)
                slab(m, CHAR if giant else SLATE, (0, .067, -.053), (.197, .232, .184), 12, A)
            if giant:
                badge(m, T(.767 * s, 1.263, -.578) @ rot('Y', -s * 22), .114, LAVA, True)
        heart(m, giant)
        rim(m, DARK if not giant else COAL, .774, -.185, .053, scale(1, 1, .79), 14, edge=.028)
        rim(m, BRASS if giant else HIDE, .787, -.133, .006, scale(1, 1, .79), 14, edge=.028)
        badge(m, T(0, -.067, -.61), .19, HOT if giant else REEF, True)
        for s in SIDES:
            for i in range(3):
                A = rot('Y', s * (i * 32 + 24)) @ T(0, -.093, -.672)
                if giant:
                    crest(
                        m,
                        CHAR,
                        [(-.139, .082), (.14, .082), (.098, -.276), (0, -.451), (-.126, -.331)],
                        .117,
                        A,
                        .028,
                    )
                else:
                    tusk(m, A @ rot('X', -173), .087, .295)
                pin(m, A @ T(0, .018, -.078), .047)

    return draw


def stone_plate(s, giant):
    def draw(m, lod):
        # Seams line up across the two halves about x=0, in their closed pose.
        A = rot('Y', -s * 12)

        def inset(c, xy, z, d, b=.014, finish=None):
            crest(m, c, [(s * x, y) for x, y in xy], d, A @ T(0, 0, z), b, finish)

        edge = [
            (.014, .346),
            (.294, .515),
            (.739, .427),
            (.685, .068),
            (.442, -.255),
            (.157, -.414),
            (.018, -.319),
            (.185, -.121),
            (.101, .004),
            (.029, .17),
        ]
        inset(BASALT if giant else GRANITE, edge, 0, .172, .037, LEATHER)
        if giant:
            inset(
                BRASS,
                [(.013, .367), (.317, .527), (.756, .436), (.692, .348), (.319, .409), (.023, .257)],
                -.079,
                .076,
            )
            inset(CHAR, [(.225, .302), (.56, .26), (.656, .154), (.427, -.14), (.327, -.104)], -.09, .059)
            inset(
                LAVA,
                [
                    (.429, .264),
                    (.51, .16),
                    (.251, -.075),
                    (.358, -.023),
                    (.214, -.228),
                    (.272, -.078),
                    (.196, -.077),
                ],
                -.126,
                .034,
                .005,
                LIT,
            )
        else:
            inset(
                PALE,
                [(.071, .346), (.331, .472), (.727, .419), (.607, .278), (.377, .324), (.154, .121)],
                -.076,
                .066,
            )
            inset(
                SLATE,
                [(.158, .142), (.496, .217), (.652, .247), (.503, .024), (.332, -.18), (.232, -.154)],
                -.079,
                .051,
            )
            inset(
                REEF,
                [(.257, .077), (.497, .182), (.321, -.049), (.275, -.037), (.388, .088)],
                -.101,
                .024,
                .005,
                LIT,
            )

    return draw


def stone_head(giant):
    def draw(m, lod):
        c = CHAR if giant else GRANITE
        dark = BASALT if giant else SLATE
        light = HOT if giant else REEF
        A = T(0, .037, -.1)
        slab(m, dark, (0, .303, .074), (.558, .826, .536), 0, A)
        slab(m, INK, (0, .302, -.252), (.515, .454, .317), 0, A)
        slab(m, c, (0, .436, .157), (.624, .539, .412), 4, A)
        # The sunken eyes sit under two raked lintels.
        for s in SIDES:
            B = A @ T(s * .239, .305, -.56) @ rot('Y', -s * 14) @ rot('Z', s * 17)
            block(m, INK, 0, 0, 0, .359, .216, .192, .066, B)
            if giant:
                crest(
                    m,
                    LAVA,
                    [(s * -.182, .081), (s * .155, .102), (s * .097, -.059), (s * -.119, -.064)],
                    .086,
                    B @ T(0, 0, -.103),
                    .017,
                    LIT,
                )
                gem(m, LIGHT, B @ T(-s * .018, .001, -.149) @ FRONT, .072, True, 4)
            else:
                ball(m, light, 0, 0, -.066, .132, .092, .078, B, 14, LIT)
                ball(m, INK, -.012 * s, 0, -.139, .039, .079, .022, B, 9)
            slab(m, c, (0, .181, -.024), (.305, .207, .182), 0, B)
            slab(m, dark, (s * .524, .247, -.213), (.124, .374, .227), -s * 31, A)
            # Faceted jaw and tight row of stones.
            for i in range(2):
                block(
                    m, PALE if not giant else BRASS, s * (.065 + i * .117), .064, -.644, .09, .099, .113, .015, A
                )
        slab(m, c, (0, -.003, -.343), (.536, .312, .428), 0, A)
        slab(m, dark, (0, -.147, -.369), (.416, .173, .329), 0, A)
        crest(
            m,
            INK,
            [(-.338, .096), (.339, .096), (.25, .009), (-.116, -.039), (-.295, .016)],
            .12,
            A @ T(0, 0, -.728),
            .012,
        )
        for i in range(5):
            x = (i - 2) * .102
            block(m, PALE if not giant else GOLD, x, .078, -.795, .081, .061 + (i % 2) * .031, .045, .013, A)
        slab(m, c, (0, .292, -.625), (.145, .297, .139), 0, A)
        for s in SIDES:
            A1 = A @ T(s * .396, -.047, -.664) @ rot('Z', -s * 13)
            if giant:
                rim(m, BRASS, .132, 0, .093, A1, 9)
                tusk(m, A1 @ T(0, .064, 0), .098, .42, s * .046)
                H = A @ T(s * .44, .452, 0) @ rot('Z', -s * 57)
                rim(m, BRASS, .205, -.057, .163, H, 10)
                curl(
                    m,
                    0xC18144,
                    [
                        (0, .057, 0, .177),
                        (0, .26, .029, .153),
                        (-.089 * s, .438, .012, .121),
                        (-.296 * s, .544, -.027, .079),
                        (-.455 * s, .568, -.088, .005),
                    ],
                    H,
                    n=9,
                    smooth=False,
                )
            else:
                tusk(m, A1, .086, .316, -s * .14)
                slab(m, TURF, (s * .412, .502, .208), (.245, .314, .192), 5, A)
        if giant:
            for i in range(-2, 3):
                B = A @ T(i * .192, .546, -.242) @ rot('Z', -21 * i)
                spire(m, BRASS, B, .167, .593 - abs(i) * .099)
            crest(m, BRASS, [(-.18, .629), (0, .319), (.18, .629), (0, .809)], .132, A @ T(0, 0, -.547), .026)
            gem(m, LAVA, A @ T(0, .601, -.634) @ FRONT, .117, True, 4)
        else:
            slab(m, TURF, (0, .648, .036), (.466, .173, .422), -6, A)
            growth(m, A @ T(-.093, .613, .035) @ rot('Y', 138), False)
            slab(m, LICHEN, (.23, .707, -.116), (.27, .13, .218), 14, A)

    return draw


def hammer(m, M):
    """A stone maul held together by roots and iron collars."""
    curl(
        m,
        WOOD,
        [(0, -.522, 0, .108), (0, -.32, 0, .091), (0, .642, .006, .084), (-.022, 1.227, -.038, .123)],
        M,
        n=12,
    )
    for y in (-.529, -.271, .245, .592):
        rim(m, BRASS, .129, y, y + .107, M, 10, edge=.021)
    A = M @ T(0, 1.197, 0)
    slab(m, SLATE, (0, 0, 0), (.661, .846, .416), 0, A)
    for s in SIDES:
        B = A @ rot('Z', s * 90)
        rim(m, HIDE, .489, .268, .41, B, 8, edge=.018)
        rim(m, GRANITE, .479, .398, .607, B, 8, edge=.035)
        rim(m, PALE, .391, .589, .646, B, 8, edge=.016)
        badge(m, A @ rot('Y', 90 * (s + 1)) @ T(0, 0, -.419), .23, REEF, True)
    # At rest it is the end of the handle that faces the player. Echo the chest's broken diamond.
    slab(m, TURF, (0, .367, .031), (.354, .152, .316), 4, A)
    face = A @ T(0, .442, .037) @ BACK
    for c, r, z in ((SHALE, .309, 0), (BRASS, .254, -.033), (SLATE, .203, -.056)):
        rim(m, c, r, 0, .065, face @ T(0, 0, z) @ FRONT, 8, edge=.012)
    for s in SIDES:
        crest(
            m,
            REEF,
            [(0, .178), (.144 * s, .018), (.069 * s, -.084), (.085 * s, .015), (0, .098)],
            .021,
            face @ T(0, 0, -.123),
            .004,
            LIT,
        )
    gem(m, AQUA, face @ T(0, -.041, -.121) @ FRONT, .061, True, 4)
    if not m.far:
        for s in SIDES:
            C = A @ rot('Y', 90 * (s + 1))
            curl(
                m,
                FERN,
                [
                    (-.294, .366, -.303, .023),
                    (-.244, .457, -.256, .03),
                    (.034, .46, -.212, .019),
                    (.263, .36, -.305, .007),
                ],
                C,
                n=7,
            )
            for i in (-1, 0, 1):
                ball(m, LICHEN, .295 * s, .419 + i * .009, i * .135, .073, .055, .081, A, n=8)


def stone_arm(s, giant):
    def draw(m, lod):
        shoulder(m, s, giant)
        c = CHAR if giant else GRANITE
        dark = BASALT if giant else SLATE
        slab(m, dark, (0, -.43, 0), (.352, .809, .364), 12)
        ball(m, COAL if giant else SHALE, 0, -.814, -.013, .349, n=12)
        for i in range(2):
            A = T(s * .05, -.868 - .262 * i, -.041)
            rim(m, dark, .44, -.128, .124, A, 9, edge=.034)
            rim(m, BRASS if giant else SHALE, .459, -.136, -.051, A, 9)
            if giant:
                tint(m, LAVA, LIT)
                m.cyl(.432, .059, .126, 9, bevel=.01, matrix=A)
            slab(m, c, (s * .046, .031, -.081), (.438, .196, .397), 0, A)
        A = T(0, -1.566, -.09)
        slab(m, dark, (0, .006, .015), (.439, .696, .394), 0, A)
        for i in range(4):
            B = A @ T((i - 1.5) * .199, .037, -.296)
            block(m, c, 0, 0, 0, .193, .502, .357, .061, B)
            if giant:
                block(m, BRASS, 0, .092, -.162, .202, .197, .149, .034, B)
                gem(m, LAVA, B @ T(0, .088, -.249) @ FRONT, .069, True, 4)
        block(m, c, -s * .358, .016, -.167, .262, .337, .421, .072, A)
        if giant:
            for x in (-.2, .161):
                spire(m, BASALT, A @ T(s * .372, .003, x) @ rot('Z', -s * 89), .171, .411)
        elif s == 1:
            hammer(m, A @ FRONT)

    return draw


def stone_leg(giant):
    def draw(m, lod):
        c = CHAR if giant else GRANITE
        dark = COAL if giant else SLATE
        slab(m, dark, (0, -.279, 0), (.348, .859, .293), -8)
        slab(m, c, (0, -.579, -.173), (.349, .481, .23), 0)
        slab(m, dark, (0, -.93, 0), (.392, .476, .352), 0)
        rim(m, BRASS if giant else HIDE, .406, -.92, -.778, n=10, edge=.026)
        slab(m, c, (0, -1.094, -.143), (.398, .308, .561), 0)
        for i in (-1, 0, 1):
            block(m, dark, i * .252, -1.134, -.504, .244, .24, .424, .061)
            if giant:
                block(m, LAVA, i * .252, -1.122, -.712, .121, .049, .033, .011, finish=LIT)
            else:
                spire(m, PALE, T(i * .252, -1.162, -.63) @ FRONT, .101, .184)
        if not giant:
            slab(m, TURF, (0, -.527, -.323), (.297, .174, .106), 8)

    return draw
