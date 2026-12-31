"""Armor and vests for the chest. All of it is written on the figure: wardrobe_chest.py has the shapes that follow its flats."""
from wardrobe_chest import *

# Where armor ends: just above the figure's belt, and under the flare of its collar.
WAIST, NECK = .768, 1.074


def neckline(m, c, y=NECK, t=.009):
    """A rolled edge around the opening for the collar."""
    w, d = c.size(y)
    facet(m, [(y - .012, w + t - .004, d + t - .004), (y + .004, w + t * .4, d + t * .4), (y + .008, w - .006, d - .006)], OUTLINE, .003)


def gorget(m, top=1.118, grow=.012):
    """Armor for the neck, around the raised collar and below the jaw."""
    rows = [(1.062, .166, .14), (1.084, .16, .138), (top - .01, .186 + grow * .5, .163 + grow * .5), (top, .186, .164)]
    facet(m, rows, OCTAGON, .005)


def crossed(half, arm_, wide):
    """The outline of a cross with flared ends, whose bar sits above its middle."""
    a, b, e = half, wide, wide * 1.7
    up = arm_ * .25
    return [
        (-e, -a * 1.25), (e, -a * 1.25), (b, up - b), (arm_, up - e), (arm_, up + e), (b, up + b), (e, a), (-e, a),
        (-b, up + b), (-arm_, up + e), (-arm_, up - e), (-b, up - b),
    ]


@item('chest/plate', 'torso', fit='own')
def _(m, _b):
    c = Chest(.016, .026, .012)
    c.shell(m, WAIST, NECK)
    m.zone = 'trim'
    c.band(m, WAIST - .004, WAIST + .02, .009)
    neckline(m, c)
    # Wings on the breast: three feathers a side, spread from the crest and folded around the corner of the chest.
    F = c.cloth(m)
    for s in (-1, 1):
        for i in range(3):
            x, y = .188 - i * .034, 1.018 - i * .044
            plate(
                F,
                [(s * .02, y - .062), (s * x * .72, y - .03), (s * x, y + .012), (s * x * .66, y + .004), (s * .02, y - .022)],
                .012 + .003 * i, 'trim', at(0, 0, -.006), .004,
            )
        for i in range(3):
            tack(m, c.spot(s * (.17 - i * .012), .915 - i * .042), .0085, 'trim')
    # A spine down the ridge, and the crest on it.
    c.strap(m, [(0, .795), (0, .9)], .008, .009, 'trim')
    seal(m, c.spot(0, .948, .012), .06, 'red', 'trim', 6)
    sigil(m, c.spot(0, .948, .056), .027, 'trim')
    # The back plate, with a raised spine and shoulder blades.
    B = c.cloth(m, True)
    plate(B, [(-.012, .79), (.012, .79), (.02, 1.045), (-.02, 1.045)], .012, 'trim', at(0, 0, -.003), .004)
    for s in (-1, 1):
        plate(B, [(s * .04, .87), (s * .135, .955), (s * .15, 1.02), (s * .04, 1.02)], .012, 'main', at(0, 0, -.004), .005)


@item('chest/knight', 'torso', 'hips', fit='own')
def _(m, bone):
    if bone == 'torso':
        c = Chest(.016, .034, .012)
        m.zone = 'main'
        c.shell(m, WAIST, NECK)
        gorget(m)
        m.zone = 'trim'
        c.band(m, WAIST - .004, WAIST + .018, .009)
        c.band(m, .806, .818, .005, bevel=.002)
        facet(m, [(1.108, .191, .169), (1.112, .196, .174), (1.121, .196, .174), (1.125, .19, .168)], OCTAGON, .003)
        facet(m, [(1.064, .172, .146), (1.076, .172, .146)], OCTAGON, .003)
        plate(m, crossed(.062, .056, .011), .034, matrix=c.spot(0, .935, .002), bevel=.004)
        # Plates that slide over each other below the shoulders, with a rivet at each corner of the breast.
        for s in (-1, 1):
            m.zone = 'main'
            plate(c.cloth(m), [(s * .095, 1.03), (s * .19, 1.03), (s * .205, .99), (s * .175, .93), (s * .15, .98), (s * .1, 1.005)], .012, matrix=at(0, 0, -.003), bevel=.004)
            m.zone = 'trim'
            for x, y in ((.112, 1.018), (.182, .962)): tack(m, c.spot(s * x, y, .008), .007)
        plate(c.cloth(m, True), [(-.01, .83), (.01, .83), (.016, 1.04), (-.016, 1.04)], .012, matrix=at(0, 0, -.003), bevel=.004)
    else:
        for s in (-1, 1):
            for i, T in enumerate(tassets(m, s, 1, 'trim')): tack(m, T @ at(.043, -.021, .006), .006, 'gold' if i == 2 else 'trim')


FLARE = 17


def tassets(m, s, f, last='main'):
    """Three plates over a thigh, in front or behind, which hang from the hips. They end where even a running leg swings clear of them,
    and are narrower than the thigh, which hides them when the figure sits. Returns the frame of each."""
    frames = []
    for i in range(3):
        m.zone = last if i == 2 else 'main'
        T = at(s * .117, .708, f * -.151) @ rot('Z', s * 2) @ scale(s, 1, f) @ rot('X', FLARE) @ at(0, -i * .034, -i * .004)
        lame(m, T, .064 + i * .001, .042, flare=.001, turn=.026)
        frames.append(T)
    return frames


@item('chest/samurai', 'torso', 'hips', fit='own')
def _(m, bone):
    if bone == 'torso':
        c = Chest(.007, 0, .003)
        rows = 5
        step = (1.036 - WAIST) / rows
        for i in range(rows):
            y = WAIST + i * step
            m.zone = 'main'
            # Each plate overlaps the one above it, so its upper edge goes in.
            Chest(.017, 0, .012).shell(m, y, y + step + .006, bevel=.004, lift=.007)
            m.zone = 'trim'
            for back in (False, True):
                for j in range(7):
                    M = Chest(.017, 0, .012).spot((j - 3) * .042 * (1 + .06 * i), y + step * .62, 0, back)
                    m.box(-.007, .007, -.014, .014, -.005, .006, bevel=.002, seg=1, matrix=M)
        c.shell(m, 1.03, NECK, bevel=.005)
        neckline(m, c)
        way = [(.128, .99), (.134, 1.036), (.154, 1.066)]
        for s in (-1, 1):
            turned = [(s * x, y) for x, y in way]
            Chest(.012).brace(m, turned, turned, .018, .013)
            for back in (False, True): m.cyl(.011, 0, .018, 6, 'gold', .002, Chest(.012).spot(s * .129, 1.002, 0, back) @ FLIP)
        m.cyl(.026, -.004, .012, 6, 'gold', .003, c.spot(0, 1.018, .009) @ FLIP)
        m.cyl(.013, .01, .017, 6, 'trim', .002, c.spot(0, 1.018, .009) @ FLIP)
    elif bone == 'hips':
        # A sash with its knot over the buckle.
        m.zone = 'trim'
        girdle(m, .7, .768, .01)
        for s in (-1, 1):
            m.box(-.03, .03, -.024, .024, -.018, .03, bevel=.009, matrix=at(s * .034, .74, -.168) @ rot('Z', s * 14))
            plate(m, [(-.012, 0), (.012, 0), (.019, -.105), (-.013, -.12)], .012, matrix=at(s * .012, .722, -.184) @ rot('Z', s * 11) @ rot('X', 3), bevel=.004)
        m.box(-.021, .021, -.046, .05, -.026, .02, bevel=.009, matrix=at(0, .735, -.17))
        # The laced skirt, in front and behind.
        for s in (-1, 1):
            for f in (1, -1):
                frames = tassets(m, s, f)
                m.zone = 'trim'
                for T in frames:
                    for x in (-.05, -.022, .006): m.box(x - .006, x + .006, -.034, -.01, -.004, .004, bevel=.002, seg=1, matrix=T)


@item('chest/muscle', 'torso', 'hips', fit='own')
def _(m, bone):
    if bone == 'hips':
        # Leather strips all around, with gold ends, under a rolled edge.
        m.zone = 'trim'
        for back in (False, True):
            f = -1 if back else 1
            strips = [(x * .046, -.157, 0) for x in (-2, -1, 0, 1, 2)] + [(s * .138, -.139, s * 32) for s in (-1, 1)]
            for x, z, turn in strips:
                T = at(x, .714, f * z) @ rot('Y', -turn * f) @ rot('Y', 180 if back else 0) @ rot('X', FLARE)
                plate(m, [(-.0205, 0), (.0205, 0), (.0205, -.094), (0, -.113), (-.0205, -.094)], .012, matrix=T, bevel=.003)
                tack(m, T @ at(0, -.09, -.006), .009)
                tack(m, T @ at(0, -.035, -.006), .006)
        return
    c = Chest(.014, 0, .012)
    c.shell(m, WAIST, NECK)
    F = c.cloth(m)
    # Muscles cut in flats, as the body is.
    for s in (-1, 1):
        plate(
            F, [(s * .008, .95), (s * .07, .932), (s * .15, .958), (s * .172, 1.004), (s * .145, 1.036), (s * .01, 1.036)],
            .05, matrix=at(0, 0, 0), bevel=.019, seg=3,
        )
        for i in range(3):
            y, w = .922 - i * .046, .066 - i * .005
            plate(F, [(s * .007, y - .04), (s * (w - .008), y - .038), (s * w, y - .006), (s * .007, y)], .034, bevel=.012, seg=3)
        plate(F, [(s * .084, .93), (s * .122, .944), (s * .128, .86), (s * .1, .81), (s * .082, .84)], .022, bevel=.009, seg=3)
    B = c.cloth(m, True)
    for s in (-1, 1):
        plate(B, [(s * .012, .9), (s * .1, .93), (s * .158, .985), (s * .14, 1.034), (s * .014, 1.034)], .036, bevel=.015, seg=3)
        plate(B, [(s * .012, .796), (s * .08, .806), (s * .098, .9), (s * .014, .876)], .028, bevel=.012, seg=3)
    m.zone = 'trim'
    c.band(m, WAIST - .004, WAIST + .02, .008)
    neckline(m, c)


@item('chest/scale', 'torso', fit='own')
def _(m, _b):
    c = Chest(.008, 0, .006)
    m.zone = 'main'
    c.shell(m, WAIST + .01, NECK)
    count, rows = 28, 7
    for r in range(rows):
        y = 1.034 - r * .04
        m.zone = 'trim' if r == rows - 1 else 'main'
        wide = c.size(y)[0] / .234 * .0275
        for M in around(c, y, count, .5 * (r % 2)):
            scaled(m, M @ rot('X', -9), wide)
    m.zone = 'trim'
    neckline(m, c)
    c.band(m, 1.05, 1.062, .006, bevel=.002)


def scaled(m, M, w):
    """A scale with a ridge down its middle. Only its outside and its edge are there: the rest lies under the next row."""
    rim = [(-w, .016), (-w, -.014), (-w * .62, -.034), (0, -.043), (w * .62, -.034), (w, -.014), (w, .016)]
    b = bmesh.new()
    edge = [b.verts.new((x, y, .002)) for x, y in rim]
    face = [b.verts.new((x * .9, y * .93, -.0085)) for x, y in rim]
    top, low = b.verts.new((0, .016, -.013)), b.verts.new((0, -.022, -.014))
    for i in range(6):
        b.faces.new((edge[i], face[i], face[i + 1], edge[i + 1]))
        b.faces.new((face[i], low, face[i + 1]))
    b.faces.new((face[0], top, low))
    b.faces.new((top, face[6], low))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    if sum(f.normal.z for f in b.faces) > 0: bmesh.ops.reverse_faces(b, faces=b.faces[:])
    m.add(b, 'plastic', M, smooth=False)


@item('chest/harness', 'torso', 'hips', fit='own')
def _(m, bone):
    if bone == 'hips':
        m.zone = 'main'
        girdle(m, .706, .764, .006)
        for s in (-1, 1):
            for x in (.082, .142):
                y, z = .73, -.148 if x < .1 else -.142
                P = at(s * x, y, z) @ rot('Y', 0 if x < .1 else -s * 14)
                m.box(-.026, .026, -.05, .024, -.03, .012, 'leather', .009, matrix=P)
                m.box(-.028, .028, -.006, .028, -.035, .012, 'dark', .007, matrix=P)
                tack(m, P @ at(0, .003, -.034), .008)
        return
    c = Chest()
    m.zone = 'main'
    for s in (-1, 1):
        c.brace(m, [(-s * .118, .768), (s * .015, .925), (s * .12, 1.034), (s * .148, 1.066)],
                [(-s * .118, .768), (s * .015, .925), (s * .12, 1.034), (s * .148, 1.066)], .019, .012 + .004 * (s > 0))
        for x, y in ((-.082, .81), (-.05, .848), (.055, .967), (.093, 1.005)):
            tack(m, c.spot(s * x, y, .014), .0075)
    m.zone = 'trim'
    for back in (False, True):
        M = c.spot(0, .907, .014, back)
        seal(m, M, .045, 'main' if back else 'trim', 'steel' if back else 'gold', 6)
    sigil(m, c.spot(0, .907, .047), .02, 'main')


@item('chest/space', 'torso', 'hips', fit='own')
def _(m, bone):
    if bone == 'hips':
        m.zone = 'trim'
        girdle(m, .7, .768, .012, 'lens', .006)
        m.box(-.052, .052, -.045, .048, -.03, .02, 'steel', .009, matrix=at(0, .735, -.156))
        m.box(-.03, .03, -.01, .01, -.034, -.02, 'dark', .004, matrix=at(0, .735, -.156))
        for s in (-1, 1): m.box(-.022, .022, -.028, .028, -.02, .02, bevel=.007, matrix=at(s * .1, .734, -.15))
        return
    c = Chest(.018, 0, .014)
    m.zone = 'main'
    c.shell(m, WAIST, NECK, bevel=.02)
    # The ring that a helmet locks onto.
    m.zone = 'trim'
    facet(m, [(1.062, .176, .15), (1.082, .176, .15), (1.09, .166, .142)], OCTAGON, .005)
    facet(m, [(1.07, .18, .154), (1.076, .18, .154)], OCTAGON, .001, 'dark')
    c.band(m, WAIST - .002, WAIST + .016, .005)
    # The control box.
    P = c.spot(0, .932, .002)
    m.box(-.118, .118, -.075, .078, -.012, .02, 'dark', .012, seg=3, matrix=P)
    m.box(-.108, .108, -.066, .069, -.046, .0, bevel=.013, seg=3, matrix=P)
    m.box(-.092, .02, -.002, .054, -.05, -.036, 'lens', .004, matrix=P)
    for i, h in enumerate((.012, .027, .016, .036, .027, .017)):
        x = -.081 + .0155 * i
        m.box(x, x + .009, .006, .006 + h, -.0525, -.045, 'glow', .001, matrix=P)
    m.cyl(.02, -.01, .008, 6, 'steel', .002, P @ at(.062, .026, -.046) @ FLIP)
    m.cyl(.014, 0, .012, 6, 'glow', .002, P @ at(.062, .026, -.046) @ FLIP)
    for i, color in enumerate(('glow', 'white', 'gold', 'white', 'dark')):
        x = -.076 + i * .038
        m.box(x - .011, x + .011, -.045, -.024, -.053, -.04, color, .004, matrix=P)
    for s in (-1, 1):
        # Hoses from under the box to a coupler on each side of the waist.
        J = c.spot(s * .142, .826, -.002)
        for i, (r, color) in enumerate(((.036, 'dark'), (.03, 'steel'), (.022, 'trim'))):
            m.cyl(r, i * .007, i * .007 + .011, 12, color, .003, J @ FLIP)
        a, b = P @ Vector((s * .07, -.062, -.026)), J @ Vector((0, 0, -.02))
        sweep(m, [a, a + Vector((0, -.036, -.012)), b + Vector((-s * .018, -.012, -.03)), b], [.0125, .0125], 9, 'dark')
        for y in (1.048, 1.03, 1.012):
            plate(c.cloth(m), [(s * .125, y), (s * .182, y - .012), (s * .182, y - .004), (s * .125, y + .008)], .012, 'steel', at(0, 0, -.003), .002)
    # Behind, a panel where a pack plugs in.
    R = c.cloth(m, True)
    plate(R, [(-.11, .84), (.11, .84), (.13, .99), (.1, 1.02), (-.1, 1.02), (-.13, .99)], .014, 'trim', at(0, 0, -.002), .005)
    for s in (-1, 1): m.cyl(.021, -.004, .012, 6, 'dark', .003, c.spot(s * .06, .93, .007, True) @ FLIP)


@item('chest/reactor', 'torso', fit='own')
def _(m, _b):
    c = Chest(.016, .02, .012)
    m.zone = 'main'
    c.shell(m, WAIST, NECK)
    F, P = c.cloth(m), c.spot(0, .955, .004)
    # A six-sided core in a clamped frame.
    m.cyl(.068, -.03, .014, 6, 'dark', .005, P @ FLIP)
    m.zone = 'trim'
    m.lathe([(.044, .0), (.044, .024), (.05, .03), (.061, .026), (.066, .012), (.066, -.02)], 6, 'plastic', P @ FLIP, smooth=False)
    m.cyl(.046, -.01, .018, 6, 'glow', .003, P @ FLIP)
    m.cyl(.024, .012, .026, 6, 'steel', .003, P @ FLIP)
    m.cyl(.013, .02, .029, 6, 'glow', .001, P @ FLIP)
    for j in range(3): m.box(-.006, .006, .024, .05, -.026, -.012, 'steel', .002, matrix=P @ rot('Z', 30 + j * 120))
    for s in (-1, 1):
        plate(F, [(s * .066, .985), (s * .1, 1.03), (s * .175, 1.03), (s * .19, 1.0), (s * .115, .985), (s * .078, .957)], .018, matrix=at(0, 0, -.004), bevel=.005)
        plate(F, [(s * .07, .925), (s * .11, .957), (s * .172, .962), (s * .16, .9), (s * .12, .884)], .012, 'dark', at(0, 0, -.002), .004)
        for i in range(2):
            y = .862 - i * .042
            plate(F, [(s * .014, y - .012), (s * .088, y + .004), (s * (.13 - i * .01), y + .012), (s * (.125 - i * .01), y - .018), (s * .014, y - .036)],
                  .016, matrix=at(0, 0, -.004), bevel=.005)
    neckline(m, c)
    c.band(m, WAIST - .004, WAIST + .012, .008)
    # Cooling fins down the back.
    B = c.cloth(m, True)
    plate(B, [(-.05, .81), (.05, .81), (.062, 1.0), (.04, 1.03), (-.04, 1.03), (-.062, 1.0)], .012, 'dark', at(0, 0, -.002), .004)
    for i in range(5):
        y = .838 + i * .037
        m.box(-.042, .042, -.008, .008, -.022, .0, bevel=.004, matrix=c.spot(0, y, .004, True))
    for s in (-1, 1):
        plate(B, [(s * .075, .93), (s * .155, .985), (s * .145, 1.025), (s * .075, 1.025)], .014, matrix=at(0, 0, -.003), bevel=.005)


@item('chest/vest', 'torso', fit='own')
def _(m, _b):
    c = Chest(.014, 0, .012)
    m.zone = 'main'
    c.shell(m, WAIST - .004, NECK - .004, bevel=.012)
    # The shirt shows in the opening at the neck.
    F = c.cloth(m)
    c.strap(m, [(0, .77), (0, 1.03)], .008, .005, 'dark')
    m.box(-.008, .008, -.026, .004, -.012, 0, 'steel', .003, matrix=c.spot(0, 1.022, .003))
    m.zone = 'trim'
    c.band(m, .83, .864, .004, bevel=.002)
    for s in (-1, 1):
        way = [(s * .118, .772), (s * .13, .985), (s * .134, 1.034), (s * .152, 1.066)]
        c.brace(m, way, way, .018, .0065)
        m.zone = 'main'
        # Pockets below, and a pen in one of them above.
        plate(F, [(s * .03, .776), (s * .096, .776), (s * .096, .822), (s * .03, .822)], .012, matrix=at(0, 0, -.005), bevel=.004)
        plate(F, [(s * .034, .9), (s * .096, .9), (s * .1, .965), (s * .034, .965)], .012, matrix=at(0, 0, -.005), bevel=.004)
        plate(F, [(s * .031, .946), (s * .101, .946), (s * .103, .97), (s * .031, .97)], .012, matrix=at(0, 0, -.01), bevel=.003)
        tack(m, c.spot(s * .067, .957, .016), .006, 'steel')
        m.zone = 'trim'
    for i, color in enumerate(('dark', 'white')):
        m.rod(c.spot(.052 + i * .018, .955, .012) @ Vector((0, 0, 0)), c.spot(.052 + i * .018, .99, .012) @ Vector((0, 0, 0)), .0055, color, 7)
