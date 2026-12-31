"""The foot soldiers. Each head is built around a brow line and a hinged, underbitten jaw."""

from foes_shapes import *

PLUM, ORCHID = 0x6B3394, 0xAB57BB


def ears(m, color, size=1):
    for s in SIDES:
        A = T(s * .162, .18, .01) @ rot('Y', -s * 17) @ scale(size, size, size)
        points = [(0, -.08), (.09, -.042), (.23, .105), (.092, .068), (0, .055)]
        crest(m, color, [(s * x, y) for x, y in points], .073, A, .017)
        crest(
            m,
            0xC88352,
            [(s * x, y) for x, y in [(.034, -.036), (.087, -.017), (.17, .066), (.049, .041)]],
            .018,
            A @ T(0, 0, -.036),
            .006,
        )
        if s == 1 and not m.far:
            tint(m, GOLD)
            m.torus(.039, .009, 13, 6, matrix=A @ T(.087, -.045, -.01) @ FRONT)


def gob_face(m, kind):
    runt = kind == 'runt'
    skin = {'shaman': 0x70AB64, 'rider': 0x78A33B, 'sapper': 0xAFC339, 'runt': LIME}.get(kind, SKIN)
    chin = 0x93AB2B if runt else 0x599435
    carved(
        m,
        skin,
        [
            (-.022, .124, .127, -.029),
            (.017, .183, .172, -.03),
            (.163, .234, .215),
            (.268, .214, .208, .005),
            (.352, .14, .161),
            (.37, .056, .09),
        ],
        n=20,
        rounding=.84,
    )
    ears(m, skin, 1.16 if runt else .91)
    ball(m, chin, 0, .012, -.117, .175, .087, .134, n=16)
    # A crooked grin with rooted teeth.
    crest(
        m,
        INK,
        [(-.128, .051), (-.10, .018), (.046, .005), (.124, .035), (.137, .071), (.06, .047), (-.09, .059)],
        .057,
        T(0, 0, -.22),
        .006,
    )
    for s in SIDES:
        ball(m, skin, s * .151, .108, -.134, .064, .058, .069)
        if s > 0 or not runt:
            tusk(m, T(s * .096, .021, -.25) @ rot('Y', s * 11), .02, .063 if not runt else .087, s * .16)
    if not m.far:
        for x in (-.035, 0, .035):
            cone(m, .013, 0, .024, T(x, .049, -.253) @ rot('X', 180), BONE, 6)
    eyes(m, .101, .163, -.192, .065 if runt else .059, EYE if not runt else 0xFFF8D6, angle=21)
    for s in SIDES:
        A = T(s * .101, .211, -.19) @ rot('Y', -s * 20) @ rot('Z', s * (8 if runt and s == 1 else 21))
        ball(m, DEEP, 0, 0, 0, .095, .027, .042, A)
    nose = .057 if runt else .088
    carved(
        m,
        chin,
        [
            (.073, .02, .025, -.233),
            (.088, nose * .7, nose * .73, -.239),
            (.124, nose * .74, nose, -.231),
            (.195, .025, .032, -.204),
        ],
        n=12,
        rounding=.86,
    )
    if not m.far:
        for s in SIDES:
            ball(m, DEEP, s * nose * .38, .108, -.235 - nose * .83, .012, .007, .008, n=7)
        if kind == 'goblin':
            rod(m, BONE, (-.158, .071, -.2), (-.186, .127, -.192), .009)
        if kind == 'runt':
            for x, y in [(.164, .107), (.182, .093), (.143, .085)]:
                ball(m, DEEP, x, y, -.202, .007, n=6)


def helm(m, rider=False):
    M = T(0, .006, .013)
    carved(
        m,
        IRON if not rider else SHADE,
        [(.222, .256, .25), (.26, .253, .251), (.36, .209, .205), (.395, .155, .162), (.421, .095, .094)],
        M,
        20,
        .88,
    )
    rim(m, SHADE, .262, .21, .264, M, 24, edge=.012)
    rim(m, GOLD if rider else STEEL, .268, .22, .241, M, 24)
    if not m.far:
        for i in range(-2, 3):
            pin(m, M @ rot('Y', i * 32) @ T(0, .234, -.27), .013)
    # Flared cheek pieces and a metal ridge over the crown.
    for s in SIDES:
        block(m, IRON, s * .214, .16, .05, .059, .188, .196, .02, M)
        if rider:
            tusk(m, M @ T(s * .18, .33, 0) @ rot('Z', -s * 54), .063, .22, -s * .38)
        else:
            pin(m, T(s * .22, .12, -.046), .023, STEEL)
    crest(
        m,
        BRASS if rider else STEEL,
        [(-.055, .26), (0, .208), (.055, .26), (.03, .343), (0, .378), (-.03, .343)],
        .045,
        T(0, 0, -.21),
        .008,
    )
    rim(m, BRASS if rider else SHADE, .104, .387, .436, M)
    if rider:
        curl(
            m,
            RED,
            [
                (0, .42, 0, .078),
                (0, .532, .071, .079),
                (0, .526, .202, .055),
                (0, .42, .338, .034),
                (0, .366, .35, .006),
            ],
            M,
            9,
        )
    else:
        rim(m, STEEL, .072, .422, .473, M)


def hood(m):
    # Back of the cowl deliberately clears the eyes. The trim curves away over both ears.
    carved(
        m,
        RUBY,
        [
            (.01, .217, .15, .09),
            (.25, .257, .216, .052),
            (.39, .201, .15, .075),
            (.48, .116, .109, .138),
            (.512, .052, .06, .215),
            (.463, .008, .011, .317),
        ],
        rounding=.85,
    )
    carved(
        m,
        RED,
        [
            (.225, .254, .246),
            (.278, .251, .25),
            (.37, .217, .196, .017),
            (.451, .151, .13, .073),
            (.50, .078, .073, .161),
        ],
        n=20,
        rounding=.85,
    )
    rim(m, RUBY, .258, .214, .261, n=24)
    rim(m, BRASS, .262, .217, .232, n=24)
    crest(m, GOLD, [(-.045, .297), (0, .212), (.045, .297), (0, .357)], .04, T(0, 0, -.232))
    gem(m, JADE, T(0, .288, -.258) @ FRONT, .028)
    crest(
        m,
        TOOTH,
        [
            (-.148, .31),
            (-.297, .476),
            (-.25, .482),
            (-.34, .539),
            (-.369, .651),
            (-.246, .596),
            (-.169, .475),
        ],
        .026,
        T(0, 0, .034),
        .006,
    )
    rod(m, BRASS, (-.14, .287, .018), (-.318, .568, .018), .011)
    for s in SIDES:
        curl(
            m,
            RED,
            [
                (s * .216, .234, -.041, .058),
                (s * .21, .115, -.051, .048),
                (s * .185, .013, -.028, .055),
                (s * .124, -.05, -.115, .053),
            ],
        )


def gob_head(kind):
    def draw(m, lod):
        gob_face(m, kind)
        if kind == 'runt':
            for i in range(5):
                a = .49 - abs(i - 1) * .055
                curl(
                    m,
                    ORANGE if i % 2 else 0xDB3F1C,
                    [
                        (0, .292, -.126 + i * .067, .066),
                        (0, a - .05, -.106 + i * .089, .054),
                        (.018, a + .025, -.05 + i * .103, .024),
                        (.023, a + .054, i * .101, .004),
                    ],
                    n=7,
                )
            rim(m, RED, .222, .246, .289, n=16)
        elif kind == 'archer':
            hood(m)
        else:
            helm(m, kind == 'rider')

    return draw


def quiver(m, M):
    rim(m, HIDE, .086, -.28, .22, M, 12)
    for h in (-.286, .201):
        rim(m, BRASS, .092, h, h + .027, M, 12)
    for i in range(3):
        A = M @ T((i - 1) * .047, .18 + i * .033, .022 if i == 1 else -.017) @ rot('Z', 10 * (1 - i))
        rim(m, WOOD, .011, 0, .21, A, 7)
        block(m, TOOTH, 0, .165, 0, .043, .091, .022, .005, A)
        block(m, RED, 0, .17, 0, .047, .031, .024, .004, A)


def belt(m, M=I, rugged=False):
    block(m, DARK, 0, .008, 0, .433, .107, .343, .029, M)
    block(m, HIDE, 0, .012, 0, .448, .07, .349, .016, M)
    block(m, BRASS if rugged else GOLD, 0, .014, -.179, .129, .092, .041, .012, M)
    block(m, INK, 0, .014, -.2, .075, .048, .016, .006, M)
    pin(m, M @ T(.018, .012, -.213), .014)
    if not m.far:
        for s in SIDES:
            pin(m, M @ T(s * .142, .016, -.181), .013, BRASS)


def gob_body(kind):
    def draw(m, lod):
        tabard = {'runt': 0xC45725, 'archer': RED, 'rider': IRON, 'goblin': HIDE, 'sapper': 0xBC5524}[kind]
        carved(
            m,
            tabard,
            [
                (-.043, .171, .134),
                (.067, .202, .157),
                (.301, .216, .163),
                (.402, .192, .132),
                (.433, .136, .109),
            ],
            rounding=.42,
        )
        if kind == 'runt':
            crest(m, ORANGE, [(-.14, .331), (.17, .36), (.085, .234), (-.01, .16)], .04, T(0, 0, -.157))
            rim(m, RED, .228, .323, .41, M=scale(1, 1, .85), n=14)
        else:
            block(m, SHADE if kind in ('sapper', 'rider') else RUBY, 0, .369, 0, .447, .131, .361, .056)
            for s in SIDES:
                A = T(s * .086, .214, -.157) @ rot('Z', -s * 39)
                block(m, DARK, 0, 0, 0, .074, .316, .034, .009, A)
                pin(m, A @ T(0, .083, -.018), .016, BRASS)
            badge(m, T(0, .136, -.176), .063, EYE if kind == 'sapper' else RUBY)
            if kind == 'archer':
                quiver(m, T(.114, .327, .206) @ rot('Z', -32))
            if kind == 'sapper':
                for x in (-.092, 0, .092):
                    rim(m, RED, .04, 0, .26, T(x, .097, .17), 9)
                block(m, SHADE, 0, .235, .2, .282, .043, .041)
            if kind == 'goblin':
                block(m, BRASS, .192, .046, .03, .11, .146, .172, .026)
                block(m, HIDE, .204, .079, .024, .109, .083, .186, .022)
        belt(m, rugged=kind == 'runt')
        if kind not in ('rider', 'runt'):
            crest(
                m,
                RUBY if kind == 'archer' else tabard,
                [(-.11, -.036), (.108, -.036), (.101, -.131), (.01, -.208), (-.091, -.159)],
                .037,
                T(0, 0, -.145),
            )

    return draw


def bow(m):
    A = T(0, -.386, -.068) @ FRONT
    for s in SIDES:
        knots = [
            (0, 0, 0, .022),
            (0, s * .22, .066, .028),
            (0, s * .39, .144, .019),
            (0, s * .49, .123, .021),
            (0, s * .554, .158, .009),
        ]
        curl(m, WOOD, knots, A)
        # The bindings mark the notches for the moving string in render/foes/bow.ts.
        rim(m, BRASS, .03, -.032, .031, A @ T(0, s * .35, .123) @ rot('X', s * 23), 9)
        rim(m, GOLD, .018, -.018, .018, A @ T(0, s * .542, .151) @ rot('X', s * 26), 8)
        if not m.far:
            for i in range(3):
                rim(
                    m,
                    RED,
                    .031,
                    -.011,
                    .011,
                    A @ T(0, s * (.122 + i * .032), .036 + i * .009) @ rot('X', s * 17),
                    8,
                )
    rim(m, GOLD, .03, -.105, .105, A, 10)


def fist(m, c, M=I):
    block(m, c, 0, -.391, -.047, .155, .135, .154, .048, M, 3)
    ball(m, c, 0, -.35, -.104, .068, .04, .04, M)
    if not m.far:
        for i in range(3):
            ball(m, c, 0, -.37 - i * .033, -.11, .062, .022, .026, M, n=9)


def gob_arm(kind='goblin', s=1):
    def draw(m, lod):
        runt = kind == 'runt'
        skin = LIME if runt else SKIN
        ball(m, skin, 0, -.024, 0, .089, n=14)
        carved(m, skin, [(-.363, .054, .055, -.048), (-.207, .069, .064, 0), (-.06, .081, .077)], n=12)
        A = T(0, -.268, -.022) @ rot('X', 15)
        rim(m, HIDE if kind != 'sapper' else IRON, .081, -.062, .056, A, 12, edge=.012)
        rim(m, BRASS if not runt else RED, .083, -.065, -.043, A, 12)
        fist(m, skin if runt else HIDE)
        if not runt:
            tint_ = RED if kind == 'archer' else PLUM if kind == 'shaman' else IRON
            carved(
                m,
                tint_,
                [(-.08, .114, .117), (-.021, .111, .117), (.056, .091, .1), (.086, .048, .058)],
                n=12,
            )
            rim(m, BRASS if kind != 'sapper' else GOLD, .119, -.083, -.054, n=12)
            pin(m, T(0, 0, -.118))
        if kind == 'goblin' and s == 1:
            blade(m, T(0, -.387, -.04) @ FRONT, .625, .079)
        if kind == 'sapper':
            m.bm.transform(scale(1, 1.37, 1))
        if kind == 'archer' and s == -1:
            bow(m)

    return draw


def gob_leg(m, lod):
    block(m, HIDE, 0, -.11, 0, .191, .266, .212, .037)
    rim(m, DEEP, .073, -.389, -.197, n=12)
    rim(m, DARK, .093, -.418, -.283, n=12)
    rim(m, BRASS, .098, -.31, -.279, n=12)
    block(m, DEEP, 0, -.419, -.054, .184, .12, .291, .039)
    block(m, INK, 0, -.462, -.052, .19, .044, .287, .015)
    for x in (-.052, 0, .052):
        curl(m, BONE, [(x, -.417, -.171, .026), (x, -.419, -.203, .021), (x, -.433, -.224, .004)], n=6)
