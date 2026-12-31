"""Outfits that belong together, from head to foot: the dungarees, and everything for the dunes."""
from wardrobe_shapes import *
from wardrobe_shared import DUMMY_RIGHT, lock
from wardrobe_seat import *
from figure_body import arm as shoulder, front


# ---------------------------------------------------------------- the one outfit with parts of its own

@item('shirt/dungarees', 'torso', 'hips')
def _(m, bone):
    if bone == 'hips':
        m.zone = 'dark'
        m.box(.2, .285, .53, .69, -.09, .09, 'leather', .018)
        # Hinge the tools with the belt so the bag follows the hips.
        m.box(.198, .295, .614, .702, -.095, .089, 'leather', .017)
        m.box(.232, .304, .556, .602, -.107, .109, 'dark', .009)
        A = at(.255, .663, .02) @ rot('Y', -90)
        m.cyl(.019, -.069, .085, 10, 'steel', .003, A)
        m.cyl(.027, .011, .044, 12, 'dark', .004, A)
        m.box(-.031, .072, .07, .114, -.024, .024, 'steel', .008, matrix=A)
        m.box(.062, .088, .062, .119, -.027, .027, 'dark', .005, matrix=A)
        B = at(-.238, .618, -.025)
        m.box(-.049, .019, -.072, .067, -.083, .095, 'leather', .017, matrix=B)
        m.box(-.058, .021, -.01, .063, -.086, .099, 'dark', .01, matrix=B)
        seal(m, B @ at(-.012, .024, -.088), .02, 'main', 'gold')
        tack(m, at(.255, .66, -.101), .015, 'gold')
        return
    m.zone = 'trim'
    m.box(-.14, .14, .7, .985, -.152, -.11, bevel=.014, matrix=at(0, 0, .006))
    with stiff(m):
        vest(m, [(.738, .013), (.744, .016), (.81, .016), (.818, .012)], bevel=.004)
    for s in (-1, 1):
        m.box(s * .105 - .026, s * .105 + .026, .94, 1.18, -.137, -.1, bevel=.008)
        m.box(s * .105 - .026, s * .105 + .026, 1.155, 1.185, -.13, .13, bevel=.008)
    # Raised bib, double-stitched pocket, pencil with ferrule and rubber.
    for s in (-1, 1):
        x = s * .105
        m.box(x - .032, x + .032, 1.003, 1.043, -.149, -.132, 'steel', .007)
        m.box(x - .019, x + .019, 1.013, 1.032, -.153, -.139, 'trim', .003)
        thread(m, at(s * .119, .761, -.147), .168, 'white', .0015, 9)
        thread(m, at(s * .117, 1.051, -.138), .101, 'white', .0013, 6)
        T = seat(m, at(x, .95, -.153))
        with stiff(m):
            m.cyl(.021, -.01, .01, 14, 'gold', .004, T @ FLIP)
            m.cyl(.009, .006, .013, 8, 'main', .002, T @ FLIP)
    m.box(-.088, .09, .807, .909, -.167, -.137, bevel=.009)
    m.box(-.09, .091, .894, .912, -.172, -.149, 'trim', .004)
    for s in (-1, 1):
        thread(m, at(s * .069, .821, -.168), .071, 'white', .0017, 4)
    thread(m, at(.068, .821, -.168) @ rot('Z', 90), .133, 'white', .0017, 7)
    M = at(.042, .882, -.154) @ rot('Z', -6)
    for y, h, c in ((0, .066, 'main'), (.065, .018, 'steel'), (.082, .019, 'red')):
        m.cyl(.011, y, y + h, 9, c, .002, M)
    m.box(-.059, -.006, .848, .877, -.172, -.162, 'main', .004)
    m.box(-.041, -.024, .852, .873, -.177, -.17, 'gold', .003)
    for s in (-1, 1):
        with stiff(m):
            m.box(s * .1 - .018, s * .1 + .018, .738, .812, -.158, -.14, 'leather', .005)
            tack(m, at(s * .1, .798, -.158), .009)
    # The back is the main view while building.
    for s in (-1, 1):
        strap = [(.116, 1.082), (.113, 1.04), (.098, .97), (.055, .885), (.02, .82)]
        with stiff(m):
            sweep(m, [Vector((s * x, y, front(x, y) + .006)) for x, y in strap], [.027, .027], 10, flat=.36, wide=(1, 0, 0))
    m.box(-.082, .082, .76, .882, .139, .157, 'leather', .012)
    for x in (-.062, .062):
        tack(m, at(x, .826, .16) @ rot('Y', 180))
    for i in range(2):
        m.box(-.034, .034, .791 + i * .032, .813 + i * .032, .156, .164, 'main', .003)


# ---------------------------------------------------------------- for the dunes

@item('head/wrap', 'head')
def _(m, _b):
    cap(m, .205, 1.47, 1.49, .15)
    # Rolls of cloth, each leaning another way, up to a flat crown.
    for i, (y, r) in enumerate(((1.468, .214), (1.507, .208), (1.544, .192), (1.578, .162), (1.606, .122))):
        lean = lambda a: y + .017 * math.sin(math.radians(a + 40 + i * 130))
        coil(m, [polar(r, lean(a), a) for a in range(0, 360, 8)], .028, .025)
    lock(m, 62, 298, 1.19, 1.5, .234, .004, .024)  # neck cloth, with room for hair
    # The scarf goes around the collar and over the chin, and up into the neck cloth behind.
    for y, r, thick in ((1.172, .206, .03), (1.212, .215, .031), (1.25, .211, .026)):
        coil(m, [polar(r, y - .011 * math.cos(math.radians(a)), a) for a in range(0, 360, 8)], thick, .024)
    m.zone = 'trim'
    coil(m, [polar(.23, 1.488 + .007 * math.sin(math.radians(a + 100)), a) for a in range(0, 360, 8)], .012, .011, 8)
    sweep(
        m, [polar(.238, 1.478, 164), polar(.262, 1.4, 168), polar(.258, 1.26, 166), polar(.262, 1.12, 160)],
        [.018, .034, .036, .038], 10, flat=.22, wide=(1, 0, 0),
    )
    sweep(
        m, [polar(.238, 1.478, 166), polar(.256, 1.42, 180), polar(.25, 1.33, 186), polar(.256, 1.24, 190)],
        [.018, .03, .032, .034], 10, flat=.22, wide=(1, 0, 0),
    )
    T, K = seat(m, facing(.242, 1.488, 0), 'y'), seat(m, facing(.24, 1.482, 165), 'y')
    with stiff(m):
        m.ball(.034, matrix=K @ scale(1, .7, .9), seg=14, rings=8)
        m.cyl(.036, -.012, .014, 8, 'gold', .005, T)
        jewel(m, .023, 'trim', T @ at(0, .016, 0), 8)


@item('head/dustmask', 'head')
def _(m, _b):
    cap(m, .213, 1.185, 1.47, .172, seg=52)
    m.lathe([(.206, 1.18), (.223, 1.18), (.225, 1.205), (.213, 1.212), (.206, 1.18)], 52, 'leather')
    # The eyepiece: a dark plate from temple to temple with a round glass for each eye.
    arc(m, [(.218, 1.322), (.227, 1.334), (.227, 1.464), (.218, 1.476)], -58, 58, .016, 26, 'dark')
    arc(m, [(.217, 1.378), (.219, 1.386), (.219, 1.414), (.217, 1.422)], 57, 303, .01, 40, 'leather')
    m.zone = 'trim'
    sweep(
        m, [(0, 1.49, -.214), (0, 1.562, -.184), (0, 1.622, -.107), (0, 1.646, 0), (0, 1.622, .107), (0, 1.562, .184), (0, 1.45, .216)],
        [.01, .016, .02, .02, .016, .01], 8,
    )
    eyes = [seat(m, facing(.227, 1.4, s * 23), 'y') for s in (-1, 1)]
    ears = [seat(m, facing(.22, 1.4, s * 90), 'y') for s in (-1, 1)]
    cans = [seat(m, facing(.214, 1.252, s * 47), 'y') for s in (-1, 1)]
    snout = seat(m, facing(.213, 1.258, 0), 'y')
    with stiff(m):
        for E in eyes:
            m.lathe([(.07, -.02), (.071, .012), (.064, .026), (.054, .026), (.05, .012)], 30, matrix=E)
            m.lathe([(.053, .01), (.036, .02), (0, .025)], 26, 'lens', E)
        for E in ears:
            m.cyl(.036, -.014, .014, 8, bevel=.005, matrix=E)
            m.cyl(.015, .01, .02, 12, 'steel', .003, E)
        for E in cans:
            m.zone = 'main'
            m.cyl(.05, -.03, .034, 20, 'iron', .006, E)
            m.zone = 'trim'
            m.torus(.05, .007, 22, 7, matrix=E @ at(0, .03, 0))
            m.cyl(.036, .03, .038, 18, 'dark', .002, E)
        # The filter over the mouth, behind louvers.
        facet(m, [(-.03, .094, .058), (.03, .083, .05), (.044, .071, .04)], OCTAGON, .006, 'leather', snout)
        for i in range(4):
            y = -.027 + i * .018
            m.box(-.052, .052, .036, .052, y - .0048, y + .0048, bevel=.003, matrix=snout)


@item('head/sunhelm', 'head')
def _(m, _b):
    cap(m, .216, 1.45, 1.48, .17, seg=48)
    m.lathe([(.212, 1.452), (.268, 1.432), (.274, 1.438), (.268, 1.448), (.217, 1.492), (.212, 1.452)], 52)
    # Two lames over the neck, close behind the cheeks, with room for hair.
    arc(m, [(.232, 1.325), (.23, 1.45)], 72, 288, .013, 30)
    arc(m, [(.246, 1.185), (.237, 1.24), (.235, 1.335)], 74, 286, .013, 30)
    m.zone = 'trim'
    arc(m, [(.252, 1.18), (.248, 1.2)], 73, 287, .014, 30)
    arc(m, [(.242, 1.322), (.241, 1.338)], 73, 287, .013, 30)
    m.lathe([(.214, 1.49), (.224, 1.49), (.223, 1.508), (.214, 1.51), (.214, 1.49)], 52)
    keel = [(0, 1.62, -.12), (0, 1.652, 0), (0, 1.63, .108), (0, 1.57, .187), (0, 1.5, .216)]
    sweep(m, keel, [.012, .018, .017, .011], 8)
    with stiff(m):
        # The rising sun on the brow. Every other ray stands a little further back.
        S = at(0, 1.565, -.262) @ rot('X', -8)
        for i in range(9):
            long = i % 2 == 0
            m.zone = 'main' if long else 'trim'
            k = .165 if long else .125
            plate(
                m, [(-.03, .05), (.03, .05), (.006, .076 + k), (-.006, .076 + k)], .013,
                matrix=S @ rot('Z', (i - 4) * 20) @ at(0, 0, 0 if long else .014), bevel=.004,
            )
        m.zone = 'trim'
        m.cyl(.07, -.03, .024, 28, bevel=.007, matrix=S @ FLIP)
        m.torus(.057, .007, 28, 8, 'gold', S @ at(0, 0, -.024) @ FLIP)
        jewel(m, .043, 'gold', S @ at(0, 0, -.026) @ FLIP, 12)


# How high and how far forward a strap lies on the figure's chest.
on_front = lambda x, y, off: Vector((x, y, -(front(x, y) + off)))


@item('chest/carrier', 'torso', fit='own')
def _(m, _b):
    vest(m, [(.738, .017), (.744, .021), (.794, .021), (.8, .017)], bevel=.004)
    over = [on_front(x, y, .009) for x, y in ((-.17, .77), (-.1, .85), (.0, .93), (.09, 1.0), (.14, 1.045))]
    behind = [Vector((v.x, v.y, -v.z)) for v in over[::-1]]
    sweep(m, over + [Vector((.177, 1.082, 0))] + behind, [.03, .03], 10, flat=.32, wide=(1, -1, 0))
    # Four flasks in loops on the belt.
    for x, turn in ((-.145, 38), (-.066, 0), (.066, 0), (.145, -38)):
        T = Matrix.Translation(on_front(x, .775, .048)) @ rot('Y', turn)
        m.zone = 'trim'
        m.cyl(.034, 0, .108, 18, bevel=.012, matrix=T)
        m.cyl(.015, .1, .13, 12, 'gold', .004, T)
        m.zone = 'main'
        m.cyl(.0375, .022, .046, 18, bevel=.004, matrix=T)
        m.box(-.012, .012, .022, .046, 0, .05, bevel=.003, matrix=T)
    # What is left to drink, on a dial.
    G = Matrix.Translation(on_front(.012, .94, .018))
    m.zone = 'trim'
    m.cyl(.055, -.012, .018, 26, bevel=.005, matrix=G @ FLIP)
    m.cyl(.042, .012, .021, 24, 'glass', .003, G @ FLIP)
    m.cyl(.04, .01, .0165, 24, 'white', .001, G @ FLIP)
    m.box(-.0035, .0035, -.006, .03, -.021, -.0165, 'red', .001, matrix=G @ rot('Z', 38))
    m.torus(.049, .008, 28, 8, 'gold', G @ at(0, 0, -.018) @ FLIP)
    B = Matrix.Translation(on_front(-.03, .905, .02)) @ at(0, 0, 2 * front(-.03, .905) + .04) @ rot('Z', -39)
    m.box(-.036, .036, -.02, .02, -.006, .006, 'gold', .005, matrix=B)


@item('chest/padded', 'torso', 'legL', 'legR')
def _(m, bone):
    if bone != 'torso':
        s = -1 if bone.endswith('L') else 1
        with stiff(m):
            # The two layers of thigh padding meet the leg all the way up to its pivot.
            skirt(m, s, [(.455, .15, .227), (.465, .155, .232), (.555, .156, .233), (.575, .15, .226)], .065, back=.0, bevel=.01)
            skirt(m, s, [(.565, .156, .232), (.575, .164, .238), (.64, .151, .224), (.675, .125, .212)], .068, back=.0, bevel=.01)
        return
    with stiff(m):
        base(m)
    for f in (-1, 1):
        for r in range(4):
            y = 1.08 - r * .092
            # The clasps of a cape lie beside the highest roll in front, and the cape itself over those behind.
            w = .098 if f < 0 and not r else .2 + r * .012
            z = -.15 if f < 0 else .127
            for s in (-1, 1):
                m.box(
                    min(s * .012, s * w), max(s * .012, s * w), y - .042, y + .042, z - .018, z + .018,
                    bevel=.018, seg=3,
                )
    m.zone = 'trim'
    with stiff(m):
        coil(m, oval(.176, .152, 1.086, .006), .027, .024, 12)
        ys = (.8, .85, .9, .95, 1.0, 1.04)
        sweep(m, [Vector((0, y, -(between(DEPTH, y) + .032))) for y in ys], [.014, .014], 10, wide=(1, 0, 0))
        for r in range(4):
            y = 1.026 - r * .0675
            m.cyl(.021, -.012, .016, 6, bevel=.004, matrix=at(0, y, -(between(DEPTH, y) + .036)) @ FLIP)


@item('shoulders/mantle', 'torso', 'armL', 'armR', fit='own')
def _(m, bone):
    if bone != 'torso':
        s = -1 if bone.endswith('L') else 1
        T = shoulder(s) @ rot('Z', s * 6)
        rows = [(-.182, .146, .15), (-.11, .137, .142), (.04, .124, .13), (.092, .09, .096), (.108, .05, .054)]
        bell(m, rows, .014, matrix=T, bevel=.012)
        m.zone = 'trim'
        hoop(m, [(-.188, .15, .154), (-.16, .1495, .1535)], .014, matrix=T)
        hoop(m, [(-.146, .1455, .1495), (-.137, .145, .149)], .012, matrix=T, bevel=.003)
        # A lappet on each flat but the ones that face the body.
        for turn, off in ((0, .1385), (-49, .1295), (-90, .1335), (-131, .1295), (-180, .1385)):
            A = T @ rot('Y', s * turn) @ at(0, -.065, -off) @ rot('X', 5)
            plate(m, [(-.029, .05), (.029, .05), (.025, -.024), (0, -.056), (-.025, -.024)], .014, 'trim', A, .004)
            tack(m, A @ at(0, .014, -.008), .0095)
        return
    # Flatter behind, where a cape hangs.
    vest(m, [(.918, .03, .05, .032), (.99, .032, .052, .028), (1.036, .026, .05, .034), (1.094, .022, .034)], bevel=.012)
    m.zone = 'trim'
    vest(m, [(.908, .036, .056, .04), (.94, .036, .056, .035)], bevel=.005)
    vest(m, [(.956, .035, .055, .033), (.964, .035, .055, .032)], bevel=.003)
    coil(m, oval(.18, .157, 1.09, .008), .03, .026, 12)
    M = at(0, 1.04, -.206) @ rot('X', 14)
    m.cyl(.036, -.014, .012, 8, 'gold', .005, M @ FLIP)
    jewel(m, .024, 'trim', M @ at(0, 0, -.013) @ FLIP, 8)


@item('legs/wraps', 'legL', 'legR', fit='own')
@sides
def _(m, s):
    A = at(s * .118, 0, 0)
    # At a deep bend, the bands on the thigh and shin part. A lining turns with the
    # knee between them, covering the pad even at the sides of the joint.
    lining = [(0, -.089), (.065, -.089), (.08, -.086), (.095, -.076), (.111, -.058), (.112, -.045),
              (.112, .045), (.111, .058), (.095, .076), (.08, .086), (.065, .089), (0, .089)]
    m.lathe(lining, 32, matrix=A @ at(0, .4, -.015) @ rot('Z', 90))
    # Wrap the middle band a little more tightly over the pad.
    wide = lambda y: .09 - .016 * min(1, max(0, (y - .27) / .2))
    knee = lambda y: .02 * math.exp(-((y - .4) / .06) ** 2)
    for i in range(5):
        y = .318 + i * .045
        w, k = wide(y), knee(y)
        rows = [(y + up, w + off, w + .01 + off + k, -k) for up, off in ((-.032, .004), (-.016, .013), (.012, .014), (.03, .005))]
        facet(m, rows, OCTAGON, .007, matrix=A @ at(0, y, 0) @ rot('Z', (-1) ** i * 3.5) @ at(0, -y, 0))
    m.zone = 'trim'
    facet(m, [(.517, .091, .103), (.545, .091, .103)], OCTAGON, .005, matrix=A)
    m.box(-.026, .026, .511, .551, -.116, -.098, 'gold', .005, matrix=A)
    m.box(-.014, .014, .522, .54, -.12, -.112, 'dark', .002, matrix=A)


@item('back/dew', 'torso', fit='own')
def _(m, _b):
    m.box(-.11, .11, .775, 1.02, .1, .17, 'leather', .018, seg=3)
    m.zone = 'trim'
    facet(m, [(.765, .1, .045), (.785, .116, .055), (1.01, .122, .058), (1.04, .1, .044)], OCTAGON, .009, matrix=at(0, 0, .21))
    for s in (-1, 1):
        # A strap over the shoulder and under the arm.
        strap = [(s * .1, 1.0, .15), (s * .152, 1.074, .1), (s * .176, 1.085, 0)]
        strap += [on_front(s * x, y, .008) for x, y in ((.15, 1.05), (.14, .98), (.145, .88), (.155, .79))]
        sweep(m, strap, [.022, .022], 8, 'leather', flat=.36, wide=(1, 0, 0))
        T = at(s * .172, 0, .21)
        m.cyl(.045, .775, .985, 20, 'glass', .01, T)
        m.cyl(.036, .78, .92, 18, 'glow', .008, T)
        m.cyl(.05, .765, .79, 20, bevel=.005, matrix=T)
        m.cyl(.05, .972, 1.0, 20, bevel=.006, matrix=T)
        sweep(m, [T @ Vector(p) for p in ((0, .99, 0), (0, 1.045, .004), (-s * .06, 1.075, .01), (-s * .13, 1.05, .01))], [.011, .011], 8, 'gold')
    m.rod((0, 1.03, .21), (0, 1.3, .286), .017, 'gold')
    m.cyl(.03, 1.03, 1.06, 16, 'gold', .005, at(0, 0, .213))
    seal(m, at(0, .91, .262) @ rot('Y', 180), .034, 'main', 'gold')
    F = at(0, 1.29, .29) @ rot('X', 13)
    for i in range(9):
        m.zone = 'main' if i % 2 == 0 else 'trim'
        # A fan that gathers the morning dew.
        plate(
            m, [(-.012, .02), (.012, .02), (.071, .33), (.05, .365), (-.05, .365), (-.071, .33)], .012,
            matrix=F @ rot('Z', (i - 4) * 21) @ at(0, 0, (i % 2) * .009), bevel=.003,
        )
    m.zone = 'trim'
    m.cyl(.045, -.022, .03, 22, bevel=.006, matrix=F @ rot('X', 90))
    m.ball(.022, 'gold', F @ at(0, 0, .032), 12, 8)


@item('held/shovel', 'handR')
def _(m, _b):
    M = DUMMY_RIGHT
    m.cyl(.0165, -.42, .5, 14, 'wood', .005, M)
    m.zone = 'trim'
    m.torus(.05, .013, 20, 8, matrix=M @ at(0, -.46, 0) @ rot('X', 90))
    m.zone = 'main'
    m.cyl(.026, .42, .54, 16, matrix=M)
    plate(
        m, [(-.1, .52), (.1, .52), (.115, .7), (.07, .8), (0, .84), (-.07, .8), (-.115, .7)], .018, matrix=M,
        bevel=.006,
    )
    m.box(-.012, .012, .52, .74, -.018, .018, bevel=.006, matrix=M)
