"""The enemy foundry. Cast metal, colored resin, horn and hide share one draw per joint."""

from mold import *

T = at
SKIN, DEEP, LIME = 0x77B743, 0x365B30, 0xBDD83C
HIDE, DARK, INK, WOOD = 0x794229, 0x291E23, 0x161627, 0xA36539
IRON, STEEL, EDGE, SHADE = 0x4D6279, 0x8EA9BC, 0xDAEBE8, 0x273047
RUST, GOLD, BRASS = 0xAC5730, 0xFFBE49, 0xAF702E
BONE, TOOTH, EYE, LIGHT = 0xEED8AC, 0xFFF6DC, 0xFFBD14, 0xFFFFDC
RED, RUBY, ORANGE = 0xBF2336, 0x811935, 0xFF6023
MINT, JADE, INDIGO = 0x9EFF54, 0x1C9C72, 0x473075
SIDES = (-1, 1)
FRONT = rot('X', -90)
BACK = rot('X', 90)
FACE = rot('Y', 90)  # Maps (z, y) of prism to (x, y) facing the camera.
# Correspond to the three ranges in plastic() in shaders.ts. Unmarked colors are glossy plastic.
ALLOY, LEATHER, LIT = .36, .7, .09
METALS = {IRON, STEEL, EDGE, SHADE, RUST, GOLD, BRASS}
SOFT = {HIDE, WOOD, RED, RUBY, INDIGO}


def tint(m, c, finish=None):
    if finish is None:
        finish = ALLOY if c in METALS else LEATHER if c in SOFT else 1
    m.tint = (*srgb(c), finish)


def ball(m, c, x, y, z, w, h=None, d=None, M=I, n=12, finish=None):
    tint(m, c, finish)
    n = max(7, n // 2) if m.far else n
    m.ball(1, matrix=M @ T(x, y, z) @ scale(w, h or w, d or w), seg=n, rings=max(4, n // 2))


def block(m, c, x, y, z, w, h, d, b=.01, M=I, seg=2, finish=None):
    """A tile with full dimensions."""
    tint(m, c, finish)
    m.box(-w / 2, w / 2, -h / 2, h / 2, -d / 2, d / 2, bevel=b, seg=1 if m.far else seg, matrix=M @ T(x, y, z))


def crest(m, c, outline, depth, M=I, b=.004, finish=None):
    tint(m, c, finish)
    m.prism(outline, -depth / 2, depth / 2, bevel=b, seg=1 if m.far else 2, matrix=M @ FACE)


def rim(m, c, r, a, b, M=I, n=16, end=None, edge=.005):
    tint(m, c)
    m.cyl(r, a, b, max(7, n // 2) if m.far else n, bevel=min((b - a) * .32, edge, r * .36), matrix=M, r1=end)


def rod(m, c, a, b, r, M=I, n=8):
    tint(m, c)
    m.rod(tuple(M @ Vector(a)), tuple(M @ Vector(b)), r, 'plastic', 5 if m.far else n)


def cone(m, r, y0, y1, M, c, seg=10):
    tint(m, c)
    m.lathe([(0, y0), (r, y0), (r * .71, y0 + (y1 - y0) * .36), (.002, y1)], 6 if m.far else seg, matrix=M)


def curl(m, c, p, M=I, n=9, smooth=True, finish=None):
    tint(m, c, finish)
    sweep(m, p, matrix=M, seg=5 if m.far else n, smooth=smooth)


def carved(m, c, rows, M=I, n=16, rounding=.6, smooth=True, finish=None):
    tint(m, c, finish)
    loft(m, rows, matrix=M, seg=max(8, n // 2) if m.far else n, roundness=rounding, smooth=smooth)


def pin(m, M, r=.019, c=GOLD):
    if not m.far:
        rim(m, c, r, -.35 * r, .5 * r, M @ FRONT, 8, edge=r * .25)


def gem(m, c, M, r, light=True, n=6):
    tint(m, c, LIT if light else 1)
    jewel(m, r, matrix=M, seg=n)


def eyes(m, x, y, z, r, c=EYE, M=I, angle=18, pupil=INK, glow=False):
    """An inset socket and a bright iris. Look slightly inward, even in three-quarter profile."""
    for s in SIDES:
        E = M @ T(s * x, y, z) @ rot('Y', -s * angle) @ rot('Z', s * 12)
        ball(m, INK, 0, 0, .004, 1.28 * r, 1.12 * r, .69 * r, E, 12)
        ball(m, c, 0, 0, -.23 * r, 1.12 * r, .9 * r, .67 * r, E, 14, LIT if glow else 1)
        if pupil:
            ball(m, pupil, -.21 * s * r, -.02 * r, -.8 * r, .45 * r, .71 * r, .23 * r, E, 10)
            if not m.far:
                ball(m, LIGHT, (-.15 - .19 * s) * r, .3 * r, -1.01 * r, .185 * r, M=E, n=8, finish=LIT)


def badge(m, M, r, stone=RUBY, bright=False):
    rim(m, DARK, r * 1.12, -r * .5, r * .1, M @ FRONT, 8)
    rim(m, GOLD, r, 0, r * .29, M @ FRONT, 8, edge=r * .12)
    gem(m, stone, M @ FRONT @ T(0, r * .33, 0), r * .71, bright)


def tusk(m, M, r, h, lean=.2):
    curl(
        m,
        TOOTH,
        [
            (0, 0, 0, r * .83),
            (0, .16 * h, 0, r),
            (lean * h * .15, .56 * h, -.14 * h, r * .6),
            (lean * h * .56, .84 * h, -.13 * h, r * .27),
            (lean * h, h, -.03 * h, r * .04),
        ],
        M,
    )


def blade(m, M, length, w):
    """Copper-backed, notched falchion with a separately ground cutting edge."""
    Tm = M @ scale(w, length, w)
    crest(
        m,
        STEEL,
        [(-.6, 0), (-1, .5), (-.52, .59), (-.96, .6), (-.69, .79), (.67, 1), (.95, .5), (.56, 0)],
        .38,
        Tm,
        .033,
    )
    for s in SIDES:
        crest(m, EDGE, [(.17, 0), (.47, .49), (.67, 1), (.95, .5), (.56, 0)], .04, Tm @ T(0, 0, s * .202), 0)
    rim(m, WOOD, .029, -.2, .025, M, 10)
    block(m, GOLD, 0, .065, 0, .255, .038, .077, .01, M)
    rim(m, BRASS, .042, -.207, -.155, M, 9)
