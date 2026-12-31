"""Raised details over the printed shirts, laid on the flats of the figure's chest where the print has them, and sashes over its belt.
No back piece is thicker than a cape clasp."""

from wardrobe_chest import *

# Just clear of the print.
SHIRT = Chest(.0025)


def spot(x, y, off=0, back=False):
    """A frame on the shirt, at a place in its print."""
    return SHIRT.spot(*printed(x, y), off, back)


def cut(points):
    return [printed(x, y) for x, y in points]


def piping(m, t=.005, mat='trim'):
    """An edge along the top of the raised collar."""
    facet(m, [(1.12, .176 + t, .152 + t), (1.127, .182 + t, .158 + t), (1.134, .184 + t, .16 + t), (1.139, .18, .156)], OCTAGON, .002, mat)


def neckerchief(m, mat):
    """Cloth rolled around the foot of the collar."""
    facet(m, [(1.05, .186, .158), (1.062, .194, .168), (1.082, .188, .164), (1.096, .168, .146)], OCTAGON, .008, mat, seg=3)


def medal(m, r, center, rim, sides_=6):
    """A badge over the figure's buckle."""
    seal(m, at(0, .735, -BUCKLE + .004), r, center, rim, sides_)


@item('shirt/tunic', 'torso', 'hips', fit='own')
def tunic(m, bone):
    # Folded lapels, a lace through rings across the opening, and a belt with studs and pouches.
    if bone == 'hips':
        girdle(m, mat='leather')
        for s in (-1, 1):
            for x in (.066, .088): tack(m, at(s * x, .735, -BELT_D - .007), .0065)
            P = at(s * .137, .728, -.136) @ rot('Y', -s * 24)
            m.box(-.03, .03, -.055, .028, -.034, .012, 'leather', .012, seg=3, matrix=P)
            plate(m, [(-.032, .032), (.032, .032), (.032, .006), (0, -.02), (-.032, .006)], .012, 'main', P @ at(0, 0, -.036), .004)
            tack(m, P @ at(0, -.004, -.044), .008)
        return
    F = SHIRT.cloth(m)
    for s in (-1, 1):
        plate(F, [(s * .052, 1.064), (s * .108, 1.064), (s * .15, 1.0), (s * .012, .884), (s * .005, .906)], .015, 'main', at(0, 0, -.004), .004)
        SHIRT.strap(m, [(s * .004, .906), (s * .049, 1.064)], .0055, .014, 'trim')
        for y in (1.036, 1.002, .968): tack(m, SHIRT.spot(s * (.052 * (y - .9) / .16 + .012), y, .013), .0075)
    for i, y in enumerate((1.036, 1.002, .968)):
        a, b = (.052 * (v - .9) / .16 + .012 for v in (y, y - .034))
        for s in (-1, 1):
            m.rod(SHIRT.at(s * a, y) + Vector((0, 0, -.017 - .002 * s)), SHIRT.at(-s * max(b, .008), y - .034) + Vector((0, 0, -.017 - .002 * s)), .0036, 'leather', 7)


@item('shirt/robe', 'torso', 'hips', fit='own')
def coat(m, bone):
    if bone == 'hips':
        girdle(m, mat='trim')
        medal(m, .044, 'glow', 'trim')
        return
    F = SHIRT.cloth(m)
    for s in (-1, 1):
        plate(F, [(s * .06, 1.064), (s * .118, 1.064), (s * .164, .985), (s * .02, .868), (s * .008, .9)], .015, 'main', at(0, 0, -.004 - .003 * (s > 0)), .005)
        sigil(m, spot(s * .128, .82, .003), .025, 'trim')
        for y in (.755, .885, .93): tack(m, spot(s * .13, y), .007, 'trim')
    # The sash lies where the print has it, over one shoulder and down to the other hip.
    way = cut([(-.073, 1.132), (-.03, 1.045), (.112, .73)])
    SHIRT.strap(m, way, .015, .016, 'trim')
    x, y = printed(.012, .955)
    seal(m, SHIRT.spot(x, y, .013), .038, 'glow', 'trim', 6)
    for y in (.88, .835, .79): tack(m, spot(-.03 + (1.045 - y) * .451, y, .016), .0065, 'main')


@item('shirt/gi', 'torso', 'hips', fit='own')
def gi(m, bone):
    if bone == 'hips':
        girdle(m, .7, .768, .008, 'trim')
        # The knot lies over the buckle.
        for s in (-1, 1):
            plate(m, [(-.015, 0), (.015, 0), (.022, -.115), (-.02, -.132)], .013, 'trim', at(s * .014, .728, -.176) @ rot('Z', s * 20) @ rot('X', 5), .003)
            m.box(-.028, .028, -.021, .021, -.015, .025, 'trim', .009, matrix=at(s * .034, .742, -.168) @ rot('Z', s * 12))
        m.box(-.021, .021, -.044, .048, -.026, .02, 'trim', .009, matrix=at(0, .736, -.17))
        return
    # The left side crosses over the right, as it is printed, and both run up to the collar.
    SHIRT.strap(m, cut([(.082, 1.135), (-.025, .906)]), .02, .0065, 'main')
    way = cut([(-.107, 1.135), (.0, .848)])
    SHIRT.strap(m, way, .021, .0105, 'main')
    for a, b, off in ((way[0], cut([(-.003, .857)])[0], .012), (*cut([(.082, 1.135), (.002, .964)]), .008)):
        for i in range(14):
            p = [SHIRT.spot(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, off) @ Vector((0, 0, 0)) for k in ((i + .1) / 14, (i + .62) / 14)]
            m.rod(*p, .0026, 'trim', 6)
    Chest(.004).band(m, .762, .84, .009, 'trim')
    for y in (.792, .816): Chest(.013).band(m, y - .0015, y + .0015, .002, 'trim', .001)


@item('shirt/racer', 'torso', 'hips', fit='own')
def racer(m, bone):
    # Shoulder tabs, slashes at the waist, and a two-row finish flag on the back.
    if bone == 'hips':
        girdle(m, mat='dark')
        for s in (-1, 1): m.box(-.03, .03, -.009, .009, -.006, .006, 'trim', .003, matrix=at(s * .085, .735, -BELT_D - .007))
        return
    F, B = SHIRT.cloth(m), SHIRT.cloth(m, True)
    for s in (-1, 1):
        way = [(s * .15, 1.0), (s * .152, 1.066)]
        SHIRT.brace(m, way, [(s * .152, 1.03), (s * .152, 1.066)], .024, .012, 'main')
        for y in (1.008, 1.022, 1.036): m.box(-.019, .019, -.0042, .0042, -.004, .004, 'trim', .002, seg=1, matrix=SHIRT.spot(s * .15, y, .012))
        for i in range(3):
            y = .872 - i * .028
            plate(F, [(s * .096, y), (s * .104, y + .012), (s * .172, y + .038), (s * .172, y + .026)], .008, 'dark', at(0, 0, -.002), .002)
    plate(B, [(-.128, 1.024), (.128, 1.024), (.134, .965), (0, .856), (-.134, .965)], .012, 'trim', at(0, 0, -.003), .004)
    for x in range(6):
        for y in range(2):
            if (x + y) % 2: continue
            u, v = (x - 2.5) * .04, .97 + y * .034
            plate(B, [(u - .02, v - .017), (u + .02, v - .017), (u + .02, v + .017), (u - .02, v + .017)], .005, 'dark', at(0, 0, -.0095), .001, 1)
    piping(m)


@item('shirt/captain', 'torso', 'hips', fit='own')
def admiral(m, bone):
    if bone == 'hips':
        girdle(m, mat='trim')
        return
    for s in (-1, 1):
        for i in range(4):
            y = .785 + i * .07
            tack(m, spot(s * .088, y), .0115, 'trim')
            x, up = printed(s * .1, y)
            SHIRT.strap(m, [(x, up), (x + s * .03, up - .003), (x + s * .058, up + .006)], .0055, .009, 'trim', n=4)
    # Ruffled linen at the neck.
    F = SHIRT.cloth(m)
    for i in range(3):
        w, y = .056 - i * .009, 1.046 - i * .037
        for x in (-1, 0, 1):
            plate(F, [(x * w * .5 - w * .3, y + .016), (x * w * .5 + w * .3, y + .016), (x * w * .72 + w * .4, y - .022), (x * w * .72, y - .031), (x * w * .72 - w * .4, y - .022)],
                  .014, 'white', at(0, 0, -.017 + i * .005 - .003 * (x == 0)), .005)
    seal(m, SHIRT.spot(0, 1.042, .02), .024, 'main', 'trim', 6)
    piping(m)
    # The back seam of a long coat, with two buttons at the waist.
    SHIRT.strap(m, [(0, .77), (0, 1.03)], .004, .006, 'trim', back=True)
    for s in (-1, 1):
        SHIRT.strap(m, [(s * .05, .8), (s * .095, .93), (s * .14, 1.02)], .004, .006, 'trim', back=True)
        tack(m, SHIRT.spot(s * .046, .795, 0, True), .0115, 'trim')


@item('shirt/hero', 'torso', 'hips', fit='own')
def heroic(m, bone):
    if bone == 'hips':
        girdle(m, .702, .766, .009, 'trim')
        medal(m, .049, 'main', 'trim')
        sigil(m, at(0, .735, -BUCKLE - .034), .021, 'gold')
        return
    # Panels wrap the corners of the chest, in front and behind.
    for back in (False, True):
        F = SHIRT.cloth(m, back)
        for s in (-1, 1):
            plate(F, [(s * .118, .79), (s * .126, .87), (s * .162, 1.0), (s * .178, 1.034), (s * .214, 1.02), (s * .224, .985), (s * .168, .8), (s * .15, .782)],
                  .014, 'main', at(0, 0, -.004), .005)
            for i in range(3): tack(m, SHIRT.spot(s * (.133 + i * .007), .826 + i * .03, .01, back), .008, 'trim')
    piping(m)


@item('shirt/check', 'torso', fit='own')
def bandanna(m, _):
    neckerchief(m, 'trim')
    F = SHIRT.cloth(m)
    # It hangs in a point in front, in folds, with a pale edge.
    plate(F, [(-.158, 1.062), (.158, 1.062), (.15, 1.034), (.012, .908), (-.012, .908), (-.15, 1.034)], .018, 'trim', at(0, 0, -.007), .005)
    plate(F, [(-.1, 1.058), (.1, 1.058), (.012, .962), (-.012, .962)], .014, 'trim', at(0, 0, -.018), .006)
    for s in (-1, 1):
        SHIRT.strap(m, [(s * .134, 1.026), (s * .008, .912)], .004, .019, 'white')
        plate(F, [(s * .062, .835), (s * .148, .835), (s * .152, .905), (s * .066, .905)], .012, 'main', at(0, 0, -.003), .005)
        plate(F, [(s * .059, .885), (s * .153, .885), (s * .155, .912), (s * .06, .912)], .012, 'trim', at(0, 0, -.009), .004)
        tack(m, SHIRT.spot(s * .107, .896, .014), .008)
        # The knot behind.
        plate(SHIRT.cloth(m, True), [(s * .004, 1.05), (s * .03, 1.044), (s * .062, .965), (s * .034, .958)], .014, 'trim', at(0, 0, -.006), .004)
    m.box(-.026, .026, -.02, .02, -.018, .02, 'trim', .009, matrix=SHIRT.spot(0, 1.05, .012, True))
    sigil(m, SHIRT.spot(0, .99, .024), .033, 'gold', 5)


@item('shirt/scrubs', 'torso', 'hips', fit='own')
def whites(m, bone):
    if bone == 'hips':
        # The band of an apron, tied behind.
        girdle(m, mat='dark')
        for s in (-1, 1):
            plate(m, [(0, -.012), (s * .06, -.026), (s * .064, .016), (0, .008)], .012, 'dark', at(0, .738, .152), .004)
            plate(m, [(-.012, 0), (.012, 0), (.018, -.1), (-.014, -.112)], .01, 'dark', at(s * .012, .73, .154) @ rot('Z', s * 12) @ rot('X', -5), .003)
        return
    # Two rows of buttons where they are printed, and a red kerchief.
    for i in range(4):
        for x in (.062, -.034): tack(m, spot(x, .785 + i * .07), .0105, 'dark')
    neckerchief(m, 'red')
    F = SHIRT.cloth(m)
    for s in (-1, 1):
        plate(F, [(s * .002, 1.052), (s * .022, 1.056), (s * .062, .994), (s * .036, .974), (s * .024, .99)], .016, 'red', at(0, 0, -.008 - .003 * (s > 0)), .005)
    m.box(-.019, .019, -.017, .017, -.016, .02, 'red', .008, matrix=SHIRT.spot(0, 1.05, .015))
    M = SHIRT.spot(-.118, .915, .002)
    m.box(-.034, .034, -.05, .03, -.012, .008, 'main', .006, matrix=M)
    m.box(-.036, .036, .018, .032, -.0145, .008, 'main', .004, matrix=M)
    for i in (-1, 1):
        m.rod(M @ Vector((i * .013, 0, -.003)), M @ Vector((i * .017, .062, -.008)), .005, 'steel', 7)
        m.ball(.0135, 'steel', M @ at(i * .017, .066, -.009) @ scale(1, 1.15, .5), 10, 6)


@item('shirt/flowers', 'torso', 'hips', fit='own')
def garland(m, bone):
    def blossom(M, r, mat='trim'):
        for j in range(5): m.ball(r * .62, mat, M @ rot('Z', j * 72 + 18) @ at(r * .72, 0, -.002) @ scale(1.15, .8, .5), 9, 5)
        tack(m, M @ at(0, 0, -.006), r * .5)

    if bone == 'hips':
        girdle(m, mat='trim')
        blossom(at(0, .735, -BUCKLE - .002), .044, 'glow')
        return
    # A string of blossoms, around the collar and down to the breast.
    n = 22
    for i in range(n):
        a = (i + .5) / n * math.tau
        x, dip = math.sin(a), max(0, math.cos(a)) ** 1.5
        if math.cos(a) > 0:
            M = SHIRT.spot(x * .163, 1.062 - .098 * dip, .009)
        else:
            M = SHIRT.spot(x * .163, 1.06 - .012 * abs(math.cos(a)), .009, True)
        blossom(M, .0215)
    # Over the shoulders it lies on the slope beside the collar.
    for s in (-1, 1):
        a, b = SHIRT.at(s * .161, 1.062), SHIRT.at(s * .161, 1.06, True)
        for i in range(1, 6): blossom(Matrix.Translation(a.lerp(b, i / 6) + Vector((s * .004, .008, 0))) @ rot('Z', -s * 29) @ rot('X', 90), .0215)
