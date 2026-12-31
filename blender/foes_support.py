"""The ward keeper with the skull crown, and the fidgety sapper."""

from foes_goblins import *


def shaman_body(m, lod):
    carved(
        m,
        INDIGO,
        [
            (-.45, .287, .236),
            (-.395, .306, .257),
            (-.104, .241, .197),
            (.062, .215, .184),
            (.306, .232, .167),
            (.416, .17, .144),
        ],
        n=18,
        rounding=.81,
    )
    for y, r, h, c in [
        (-.415, .309, .078, PLUM),
        (-.414, .313, .018, GOLD),
        (-.341, .302, .02, ORCHID),
        (.001, .239, .091, HIDE),
        (.026, .241, .021, BRASS),
        (.296, .268, .11, PLUM),
    ]:
        rim(m, c, r, y, y + h, scale(1, 1, .85), 18, r - .018)
    for a in range(-135, 181, 45):
        A = rot('Y', a) @ T(0, -.239, -.208) @ rot('X', 10)
        crest(m, PLUM, [(-.067, .232), (.072, .232), (.082, -.087), (0, -.163), (-.084, -.09)], .037, A)
        if not lod:
            crest(m, ORCHID, [(0, .127), (.047, -.035), (0, -.106), (-.047, -.035)], .019, A @ T(0, 0, -.021))
            gem(m, GOLD, A @ T(0, -.032, -.034) @ FRONT, .038, False, 4)
    badge(m, T(0, .021, -.215), .078, MINT, True)
    for i in range(-4, 5):
        A = rot('Y', i * 20) @ T(0, .32 - abs(math.cos(i * .42)) * .054, -.212)
        ball(m, GOLD, 0, 0, 0, .028, M=A, n=8)
        tusk(m, A @ rot('Z', 180) @ rot('X', -4), .029, .092 + (4 - abs(i)) * .012)
    ball(m, PLUM, 0, .35, .159, .216, .102, .079)


def shaman_head(m, lod):
    gob_face(m, 'shaman')
    rim(m, INDIGO, .254, .224, .316, n=18)
    # Hollow, ram-like skull. Horns turn out, then back in at their tips.
    carved(
        m,
        BONE,
        [
            (.243, .179, .196, -.024),
            (.309, .252, .25, -.027),
            (.396, .207, .204, -.021),
            (.458, .147, .167),
            (.492, .076, .106),
        ],
        n=18,
        rounding=.69,
    )
    for s in SIDES:
        A = T(s * .11, .349, -.241) @ rot('Y', -s * 23) @ rot('Z', s * 16)
        ball(m, DARK, 0, 0, 0, .077, .055, .039, A, 12)
        gem(m, MINT, A @ T(0, 0, -.04) @ FRONT, .024)
        curl(
            m,
            BONE,
            [
                (s * .166, .367, 0, .094),
                (s * .292, .411, .024, .079),
                (s * .357, .503, .029, .066),
                (s * .347, .622, .012, .042),
                (s * .288, .693, -.026, .024),
                (s * .224, .71, -.059, .004),
            ],
            n=12,
        )
        rim(m, BRASS, .089, -.023, .026, T(s * .28, .412, .018) @ rot('Z', -s * 56), 12)
        if not lod:
            rim(m, GOLD, .05, -.011, .011, T(s * .345, .594, .02) @ rot('Z', s * 9), 12)
            for i in range(2):
                q = T(s * .202, .184 - i * .048, -.069)
                tusk(m, q @ rot('X', 145) @ rot('Z', s * 20), .023, .083)
    crest(m, TOOTH, [(-.083, .347), (.08, .347), (.058, .231), (0, .202), (-.071, .239)], .093, T(0, 0, -.245))
    for s in SIDES:
        ball(m, DARK, s * .024, .267, -.293, .013, .023, .009, n=8)
    gem(m, PLUM, T(0, .422, -.212) @ FRONT, .049, False, 4)


def shaman_arm(m, lod):
    gob_arm('shaman')(m, lod)
    A = T(0, -.381, -.039) @ FRONT
    rim(m, WOOD, .03, -.778, .731, A, 10, end=.043)
    for a in (-.78, -.19, .091, .584, .684):
        rim(m, BRASS, .046, a, a + .051, A, 10)
    gem(m, MINT, A @ T(0, .929, 0) @ scale(1, 1.79, 1), .118)
    for s in SIDES:
        curl(
            m,
            BRASS,
            [
                (s * .009, .696, 0, .054),
                (s * .135, .767, 0, .038),
                (s * .172, .917, 0, .031),
                (s * .132, 1.039, 0, .014),
                (s * .092, 1.091, 0, .004),
            ],
            A,
            n=8,
        )
    ball(m, INDIGO, 0, .74, 0, .091, M=A, n=12)
    badge(m, A @ T(0, .741, -.081), .066, MINT, True)


def bomb(m, lod):
    gob_face(m, 'sapper')
    M = T(0, .025, .011)
    carved(m, 0xF07A13, [(.19, .243, .231), (.271, .232, .211), (.335, .193, .177), (.356, .132, .127)], M)
    rim(m, SHADE, .248, .209, .271, M, 18)
    for s in SIDES:
        A = T(s * .108, .267, -.202) @ rot('Y', -s * 21) @ FRONT
        rim(m, BRASS, .086, -.047, .023, A, 14, edge=.011)
        rim(m, INK, .069, .021, .034, A, 14)
        ball(m, 0x49CDF1, 0, .028, 0, .056, .02, .056, A, 12)
        if not lod:
            ball(m, LIGHT, .017, .049, -.016, .013, M=A, n=7)
    B = T(0, .752, .026)
    ball(m, SHADE, 0, 0, 0, .376, M=B, n=24)
    rim(m, INK, .385, -.089, .068, B, 26, edge=.013)
    rim(m, ORANGE, .389, -.059, .043, B, 26)
    for i in range(12):
        A = B @ rot('Y', i * 30) @ T(0, 0, -.387)
        block(m, INK, 0, -.008, 0, .076, .108, .016, .004, A @ rot('Z', -26))
    for y in (-.105, .052):
        rim(m, BRASS, .382, y, y + .032, B, 26)
    badge(m, B @ T(0, 0, -.381), .124, ORANGE, True)
    if not lod:
        for s in SIDES:
            for i in range(1, 5):
                pin(m, B @ rot('Y', s * i * 35) @ T(0, .061, -.38), .019)
    for y0, r, h, c in (
        (.331, .149, .042, IRON),
        (.363, .133, .023, GOLD),
        (.384, .089, .082, BRASS),
        (.441, .108, .034, SHADE),
    ):
        rim(m, c, r, y0, y0 + h, B, 12)
    cord = [(0, .449, 0, .031), (.016, .536, .002, .029), (.112, .581, 0, .024), (.177, .556, -.01, .021)]
    curl(m, BONE, cord, B)
    ball(m, ORANGE, .175, .552, -.008, .07, M=B, n=10, finish=LIT)
    curl(
        m, EYE, [(.177, .546, -.029, .056), (.188, .631, -.04, .04), (.153, .677, -.04, .008)], B, finish=LIT
    )
    for i in range(5):
        A = B @ T(.172, .551, -.02) @ rot('Z', i * 72 + 11)
        gem(m, LIGHT, A @ T(0, .108, 0) @ scale(1, 2, 1), .022)
