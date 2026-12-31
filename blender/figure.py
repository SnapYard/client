"""The figure: our own toy person in rigid pieces, each pivoted where it moves. A smooth head, broad at the brow, sits in a body
cut in flats, with work gloves (figure_hands.py) and tall boxed boots. Its measurements are in figure_body.py.
Materials are zones ('skin', 'shirt', 'trousers'); the game paints them. What it wears is in wardrobe.py."""

from kit import *
from parts_shared import at, rot
from figure_body import PIVOT, HEAD, CHIN, JAW, CROWN, FLAT, SIDE, HIP, WIDTH, DEPTH, arm, around, rounding, between
from figure_hands import HANDS
from figure_shapes import HEXAGON, OCTAGON, Zoned, facet, skin, snap

FORWARD = rot('X', -90)  # turns a y axis to face forward (-z)
CHEST = [(FLAT, -1), (1, -SIDE), (1, SIDE), (FLAT, 1), (-FLAT, 1), (-1, SIDE), (-1, -SIDE), (-FLAT, -1)]
NUT = [(math.cos(i * math.pi / 3), math.sin(i * math.pi / 3)) for i in range(6)]
SOLE = [(.78, -1), (1, -.86), (1, .84), (.76, 1), (-.76, 1), (-1, .84), (-1, -.86), (-.78, -1)]
TOE = [(.78, -1), (1, -.55), (1, 1), (-1, 1), (-1, -.55), (-.78, -1)]


def piece(name, bone, draw, reach=.35):
    m = Zoned()
    draw(m)
    m.finish(name, origin=PIVOT[bone], samples=32, reach=reach)


def out(s, x, y):
    """A frame on the outside of a leg, whose y axis points away from the body."""
    return at(s * x, y, 0) @ rot('Z', -90 * s)


# ---------------------------------------------------------------- head

def ring(y, k=1, seg=52):
    return [
        Vector((math.sin(a) * r, y, -math.cos(a) * r))
        for a in (-i / seg * math.tau for i in range(seg))
        for r in (around(a, y) * k,)
    ]


def head(m):
    """Smooth all around, down to two crisp flats under the jaw that lie in the flats of the collar."""
    m.zone = 'skin'
    k = rounding(JAW)
    rows = [(CHIN, k * .69), (CHIN + .004, k * .72), (JAW - .003, k * .985), (JAW + .002, k)]
    rise = CROWN - JAW
    rows += [(JAW + rise * i / 8, rounding(JAW + rise * i / 8)) for i in range(1, 7)]
    top = JAW + rise * 6 / 8
    rows += [
        (y, rounding(y))
        for y in (top + (CROWN - top) * math.sin(i / 9 * math.pi / 2) for i in range(1, 10))
    ]
    skin(m, [ring(y, k) for y, k in rows])
    crisp(m, (CHIN + .004, JAW - .003))


def crisp(m, heights):
    """Keeps the edges at these heights sharp to the light."""
    for e in m.bm.edges:
        a, b = (v.co.y for v in e.verts)
        if abs(a - b) < 1e-5 and any(abs(a - h) < 1e-4 for h in heights):
            e.smooth = False


def ears(m):
    m.zone = 'skin'
    for s in (-1, 1):
        A = at(s * (HEAD[0] - .012), 1.312, .008) @ rot('Z', s * -88)
        facet(m, [(-.02, .052, .054), (.022, .05, .052), (.034, .039, .041)], NUT, .008, matrix=A)
        m.lathe([(.029, .033), (.027, .037), (.021, .037), (.018, .03)], 16, matrix=A)


# ---------------------------------------------------------------- body

def torso(m):
    m.zone = 'shirt'
    rows = [(y, between(WIDTH, y) - .004, between(DEPTH, y) - .003) for y in (.745, .79, .985, 1.035)]
    facet(m, rows + [(1.09, .15, .115)], CHEST, .013, seg=3)
    # A welt at the waist, and a collar whose flats open to take the jaw.
    facet(m, [(.748, .17, .129), (.772, .172, .1305)], CHEST, .006)
    collar = [(1.07, .142, .118), (1.094, .15, .128), (1.13, .184, .16), (1.138, .181, .157)]
    facet(m, collar, OCTAGON, .005)
    # The mouth of the collar, which shows as a dark line around the jaw.
    facet(m, [(1.13, .17, .147), (1.1385, .17, .147)], OCTAGON, .001, 'dark')


def neck(m):
    """Stands in the mouth of the collar. The head hides it until it tips far back or forward."""
    facet(m, [(1.13, .112, .094), (1.2, .092, .078)], OCTAGON, .006, 'skin')


def hips(m):
    m.zone = 'trousers'
    facet(m, [(.575, .12, .098), (.622, .19, .149), (.698, .194, .152), (.732, .165, .127)], HEXAGON, .012, seg=3)
    m.zone = 'boots'
    facet(m, [(.71, .173, .131), (.715, .179, .137), (.755, .179, .137), (.759, .173, .131)], CHEST, .004)
    buckle = at(0, .735, -.139) @ FORWARD
    facet(m, [(-.01, .046, .046), (.018, .046, .046), (.024, .04, .04)], NUT, .005, 'steel', buckle)
    m.cyl(.022, .02, .0255, 14, 'boot-edge', .002, buckle)


# ---------------------------------------------------------------- legs

def leg(m, s):
    A = at(s * .118, 0, 0)
    m.zone = 'trousers'
    thigh = [
        (.2, .08, .088), (.27, .09, .1), (.47, .074, .086), (.6, .076, .088), (.652, .06, .068), (.668, .03, .035),
    ]
    facet(m, thigh, OCTAGON, .012, matrix=A)
    knee = [(-.052, .052, .03), (-.03, .066, .042), (.03, .062, .042), (.052, .046, .03)]
    facet(m, knee, OCTAGON, .008, 'cuffs', A @ at(0, .4, -.074) @ rot('X', 5))
    snap(m, out(s, .192, HIP[1]), .056)
    boot(m, s)


def boot(m, s):
    """Boxed: a thick sole, a square toe under a cap, and a tall shaft that opens at the top."""
    A = at(s * .136, 0, 0) @ Matrix.Diagonal((1.06, 1.12, .95, 1))
    m.zone = 'boots'
    shaft = [
        (.04, .114, .18, -.047), (.098, .115, .18, -.047), (.13, .108, .13, -.002), (.175, .108, .121, .004),
        (.255, .119, .128, .004), (.262, .112, .121, .004),
    ]
    facet(m, shaft, SOLE, .012, matrix=A)
    top = [(.225, .117, .126, .004), (.23, .1245, .1335, .004), (.262, .1275, .1365, .004), (.267, .121, .13, .004)]
    facet(m, top, SOLE, .005, 'boot-edge', A)
    facet(m, [(.03, .117, .183, -.045), (.062, .118, .184, -.045)], SOLE, .007, 'boot-welt', A)
    facet(m, [(.0, .11, .175, -.045), (.012, .121, .188, -.045), (.036, .121, .188, -.045)], SOLE, .006, 'dark', A)
    cap = [(.05, .1185, .06, -.171), (.092, .1185, .06, -.171), (.107, .108, .05, -.169)]
    facet(m, cap, TOE, .008, 'boot-edge', A)
    for i in range(3):
        lace = A @ at(0, .136 + i * .036, -.12 + i * .008) @ rot('X', -14)
        m.box(-.056, .056, -.009, .009, -.015, .015, 'boot-welt', .007, seg=1, matrix=lace)


# ---------------------------------------------------------------- arms

def limb(m, s):
    A = arm(s)
    m.zone = 'sleeve'
    upper = [(-.2, .058, .062), (-.08, .062, .068), (-.045, .088, .096), (.04, .088, .096), (.082, .056, .062)]
    facet(m, upper, OCTAGON, .012, matrix=A)
    facet(m, [(-.305, .08, .084), (-.29, .096, .1), (-.225, .09, .094), (-.165, .06, .065)], OCTAGON, .01, matrix=A)
    cuff = [(-.318, .092, .096), (-.314, .1, .104), (-.282, .1, .104), (-.278, .092, .096)]
    facet(m, cuff, OCTAGON, .004, 'sleeve-cuff', A)
    facet(m, [(-.37, .055, .058), (-.29, .055, .058)], OCTAGON, .004, 'skin', A)
    m.zone = 'sleeve'
    snap(m, A @ at(s * .086, -.002, 0) @ rot('Z', -90 * s), .062)


def build():
    piece('hips', 'hips', hips)
    for s, n in ((-1, 'L'), (1, 'R')):
        piece('leg' + n, 'leg' + n, lambda m: leg(m, s))
        piece('arm' + n, 'arm' + n, lambda m: limb(m, s))
        for shape, draw in HANDS.items():
            piece(f'hand{n}~{shape}', 'hand' + n, lambda m: draw(m, s))
    piece('torso', 'torso', torso)
    piece('neck', 'torso', neck)
    piece('head', 'head', head)
    piece('ears', 'head', ears)
