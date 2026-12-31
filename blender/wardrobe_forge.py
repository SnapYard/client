"""From the Cinder Forge: what the admiral of the Emberkeel wears, in the ship's own black plates, brass and fire, and
the apron of the forgemaster. The ship's head is in parts_ironclad_crest.py.
"""
from wardrobe_shapes import *
from wardrobe_shared import cuirass
from wardrobe_seat import *
from figure_body import arm as shoulder


def facets(m, rings, mat='plastic'):
    """Rings of as many points each, joined by flat plates and closed at both ends."""
    b = bmesh.new()
    rows = [[b.verts.new(p) for p in r] for r in rings]
    for p, q in zip(rows, rows[1:]):
        for i in range(len(p)):
            j = (i + 1) % len(p)
            b.faces.new((p[i], p[j], q[j], q[i]))
    b.faces.new(rows[0])
    b.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    soften(b, .003, 1, .3)
    m.add(b, mat, smooth=False)


def ram_horn(m, s):
    """The ship's horn: back from the brow, down behind the ear and round to the front, in bands that close up."""
    bands, seg = 17, 10
    center = Vector((s * .245, 1.462, .06))

    def way(f):
        a = math.radians(58) + f * 1.3 * math.tau
        r = .178 * (1 - .6 * f ** .85)
        return center + Vector((s * (.02 + .17 * f ** 1.1), r * math.sin(a), -r * math.cos(a)))

    rings = []
    for i in range(bands):
        # Each band starts as a raised lip over the end of the one before, and narrows from there.
        for f, wide in ((i / bands, 1.06), ((i + .45) / bands, 1.04), ((i + 1) / bands, .93)):
            along = (way(min(1, f + .01)) - way(max(0, f - .01))).normalized()
            side = (Vector((s, 0, 0)) - along * along.x * s).normalized()
            up = along.cross(side)
            w = (.074 * (1 - f) ** .6 + .007) * wide
            turns = [(k + .5) / seg * math.tau for k in range(seg)]
            rings.append([way(f) + (side * math.cos(t) + up * math.sin(t)) * w for t in turns])
    facets(m, rings)


# The ram's face, from the brow to the nose: how far forward, how high, half its width, and its height above and below.
FACE = [
    (-.04, 1.655, .15, .085, .1),
    (-.165, 1.66, .15, .092, .088),
    (-.265, 1.612, .102, .074, .07),
    (-.355, 1.556, .078, .056, .058),
    (-.395, 1.522, .052, .026, .034),
]


def face(i, across, up):
    """A point on the face between its rows: `across` in half widths, and `up` in heights over the middle."""
    k = min(int(i), len(FACE) - 2)
    z, y, w, h, d = (a + (b - a) * (i - k) for a, b in zip(FACE[k], FACE[k + 1]))
    return Vector((across * w * 1.14, y + .01 + up * (h if up > 0 else d), z - .022))


@item('head/ramhelm', 'head')
def _(m, _b):
    cap(m, .222, 1.452, 1.48, .188, seg=44)
    # Two lames down the neck and the cheeks. Between them and over the brow it is brass.
    for i in range(2):
        y = 1.345 - i * .105
        m.zone = 'main'
        arc(m, [(.226 + i * .012, y), (.216 + i * .008, y + .118)], 72, 288, .013, 30)
        m.zone = 'trim'
        arc(m, [(.233 + i * .012, y - .004), (.232 + i * .012, y + .014)], 71, 289, .014, 30)
    arc(m, [(.23, 1.443), (.234, 1.452), (.231, 1.484)], -180, 180, .012, 44)
    rivets(m, .236, 1.468, [s * a for s in (-1, 1) for a in (16, 34, 52, 128, 146, 164)], .009, 'gold')
    # A keel over the crown, and fire behind three louvers at the back of the head.
    sweep(m, [(0, 1.668, -.04), (0, 1.684, .05), (0, 1.63, .16), (0, 1.5, .226)], [.022, .021, .015], 10)
    for s in (-1, 1):
        for i in range(3):
            M = seat(m, facing(.216 - i * .019, 1.525 + i * .038, s * 156, 17 + i * 13), 'y')
            with stiff(m):
                m.box(-.042, .042, -.012, .007, -.013, .013, 'dark', .004, matrix=M)
                m.box(-.034, .034, 0, .01, -.0075, .0075, 'amber', .002, matrix=M)

    boss = [seat(m, facing(.206, 1.56, s * 82, 14), 'y') for s in (-1, 1)]
    with stiff(m):
        for M in boss:
            m.cyl(.068, -.03, .022, 8, 'dark', .006, M)
        visor(m)


def visor(m):
    """The ship's own head, pushed up off the face, and its horns."""
    m.zone = 'main'
    half = [(0, 1), (.62, .8), (1, .08), (.86, -.62), (.4, -1)]
    whole = half + [(-x, y) for x, y in reversed(half[1:])]
    facets(m, [[face(i, x * .97, y * .97) for x, y in whole] for i in range(len(FACE))], 'dark')
    # Hammered plates over a dark core, as at the ship's bow: pale down the nose, black at the cheeks and the muzzle.
    for k in range(len(FACE) - 1):
        for j in range(len(whole)):
            a, b = whole[j], whole[(j + 1) % len(whole)]
            if a[1] < -.9 and b[1] < -.9:
                continue
            q = [face(k + .04, *a), face(k + .04, *b), face(k + .96, *b), face(k + .96, *a)]
            mid = sum(q, Vector()) / 4
            out = (q[1] - q[0]).cross(q[3] - q[0]).normalized() * .008
            if out.dot(mid - face(k + .5, 0, 0)) < 0:
                out = -out
            q = [p.lerp(mid, .05) for p in q]
            nose = a[1] > .05 and b[1] > .05
            facets(m, [[p - out for p in q], [p + out for p in q]], 'iron' if nose or k == 3 else 'plastic')
    m.zone = 'trim'
    sweep(m, [face(i, 0, 1.06) for i in (0, 1, 2, 3, 4)], [.026, .024, .018], 10, flat=.7, wide=(1, 0, 0))
    for s in (-1, 1):
        # An eye with fire in it, under a heavy brow.
        eye = [face(i, s * x, y) for i, x, y in ((1.02, 1.0, .1), (1.12, .82, .72), (1.8, .74, .72), (1.98, 1.0, .08))]
        out = Vector((s * .013, .009, -.007))
        facets(m, [[p - out for p in eye], [p + out for p in eye]], 'amber')
        m.zone = 'main'
        sweep(
            m, [face(.62, s * 1.08, .5), face(1.2, s * .86, 1.02), face(2.0, s * .66, 1.06)], [.018, .026, .015], 8,
            'gold', n=3,
        )
        nose = [face(i, s * x, y) for i, x, y in ((3.02, 1, .0), (3.1, .8, .6), (3.7, .8, .5), (3.75, 1, -.1))]
        facets(m, [[p - out for p in nose], [p + out * .8 for p in nose]], 'amber')
        m.zone = 'trim'
        sweep(m, [face(i, s * 1.0, -.55) for i in (1, 2, 3, 4)], [.009, .009, .007], 7, n=3)
        for i in (1.1, 2.1, 2.7):
            m.ball(.009, 'gold', Matrix.Translation(face(i, s * .98, -.22)), 8, 5)
        ram_horn(m, s)


def funnel(m, s):
    """One of the ship's two funnels, raked back, with its fire seen through the slots and at the mouth."""
    T = at(s * .108, 1.09, .288) @ rot('Z', -s * 6) @ rot('X', 18)
    m.zone = 'main'
    m.lathe([(0, -.03), (.05, -.03), (.066, 0), (.06, .06), (.057, .165)], 24, matrix=T)
    m.lathe([(.057, .222), (.06, .23), (.07, .258), (.071, .27), (.056, .27), (.048, .215)], 24, matrix=T)
    m.cyl(.049, .16, .228, 20, 'amber', 0, T)
    m.cyl(.055, .24, .25, 20, 'glow', 0, T)
    for i in range(10):
        a = i * math.tau / 10
        m.box(-.006, .006, .16, .228, -.006, .006, 'dark', 0, matrix=T @ at(.054 * math.cos(a), 0, .054 * math.sin(a)))
    m.zone = 'trim'
    for y, r in ((.012, .068), (.085, .061), (.16, .061), (.226, .063), (.268, .067)):
        m.torus(r, .0085, 24, 7, matrix=T @ at(0, y, 0))


@item('shoulders/funnels', 'torso', 'armL', 'armR', fit='own')
def _(m, bone):
    if bone == 'torso':
        # A yoke over the shoulders carries the funnels on two arms, clear of a cape and of a helmet.
        vest(m, [(.985, .036, .044, .024), (1.038, .034, .044, .03), (1.096, .024, .03)], bevel=.01)
        m.zone = 'trim'
        vest(m, [(.975, .042, .05, .03), (.997, .042, .05, .03)], bevel=.004)
        hoop(m, [(1.074, .186, .162), (1.104, .196, .172)], .036)
        for s in (-1, 1):
            for x in (.05, .13):
                tack(m, at(s * x, 1.02, -(between(DEPTH, 1.02) + .046)), .011)
            m.zone = 'main'
            m.box(s * .108 - .034, s * .108 + .034, 1.05, 1.086, .09, .315, bevel=.009)
            funnel(m, s)
        return
    s = -1 if bone.endswith('L') else 1
    # Like the ship's turrets: a low hood of plates in a brass ring, with a glowing slot, over one hanging lame.
    T = shoulder(s) @ rot('Z', s * 8)
    m.zone = 'main'
    bell(m, [(-.06, .15, .156), (.03, .143, .149), (.084, .108, .114), (.1, .07, .076)], .014, matrix=T, bevel=.009)
    hoop(m, [(-.165, .16, .166), (-.05, .146, .152)], .013, matrix=T)
    lid(m, -.156, .152, .158, matrix=T, up=False)
    m.zone = 'trim'
    hoop(m, [(-.178, .166, .172), (-.154, .165, .171)], .02, matrix=T)
    hoop(m, [(-.072, .156, .162), (-.044, .155, .161)], .02, matrix=T)
    hoop(m, [(.088, .066, .07), (.118, .06, .064)], .016, matrix=T)
    facet(m, [(.09, .05, .054), (.108, .05, .054)], OCTAGON, .002, 'amber', T)
    for turn, off in ((0, .1585), (-49, .1475), (-90, .1525), (-131, .1475), (-180, .1585)):
        A = T @ rot('Y', s * turn) @ at(0, -.112, -off)
        for x in (-.034, .034):
            tack(m, A @ at(x, 0, 0), .0095)
        if turn in (-49, -90, -131):
            S = T @ rot('Y', s * turn) @ at(0, .0, -off + .011)
            m.box(-.04, .04, -.015, .015, -.006, .006, 'dark', .004, matrix=S)
            m.box(-.032, .032, -.007, .007, -.009, .004, 'amber', .002, matrix=S)


def arch(w, foot, spring, n=9):
    """The outline of a door with a round head."""
    return [(-w, foot)] + [(-w * math.cos(i / n * math.pi), spring + w * math.sin(i / n * math.pi)) for i in range(n + 1)] + [(w, foot)]


FLAME = [
    (0, .098), (.022, .058), (.019, .034), (.036, .052), (.046, .012), (.034, -.03), (0, -.05), (-.034, -.03), (-.045, .008),
    (-.032, .034), (-.02, .022), (-.022, .056),
]


@item('chest/furnace', 'torso', 'legL', 'legR')
def _(m, bone):
    if bone != 'torso':
        s = -1 if bone == 'legL' else 1
        with stiff(m):
            for y, f, x in ((.49, .168, .238), (.592, .176, .243)):
                m.zone = 'main'
                skirt(m, s, [(y, f, x), (y + .108, f - .014, x - .03)], back=.0)
                m.zone = 'trim'
                skirt(m, s, [(y - .01, f + .005, x + .005), (y + .01, f + .004, x + .003)], .022, back=.003)
                for px in (.055, .15):
                    tack(m, at(s * px, y + .034, -f - .001), .0095)
        return
    # Its back is flat, so that a cape can hang over it and the fan.
    shaped = m.carry
    m.carry = lambda v: Vector((*shaped(v).xy, min(shaped(v).z, .168)))
    cuirass(m, .02, belly=.035)
    m.carry = shaped
    with stiff(m):
        base(m)
    m.zone = 'trim'
    loft(m, [(.732, .28, .163), (.768, .279, .165)], 6, 48, bevel=.006)
    # The door of a furnace: fire behind bars, in a brass arch.
    A = seat(m, at(0, .915, -.18))
    B = at(0, .875, .168) @ rot('Y', 180)
    with stiff(m):
        hoop(m, [(1.068, .184, .16), (1.1, .194, .17)], .034)
        fire(m, A @ scale(.92, .92, 1), B)
    for s in (-1, 1):
        for y in (.79, .86, .93, 1.0, 1.065):
            m.ball(.0095, 'gold', at(s * (.206 - (y - .8) * .07), y, -.163 + .02 * (y - .8)), 8, 5)


def fire(m, A, B):
    """The furnace door on the chest, at A, and the fan behind, at B."""
    plate(m, arch(.118, -.128, .03), .05, 'dark', A @ at(0, 0, .018))
    plate(m, arch(.094, -.108, .03), .012, 'amber', A @ at(0, 0, -.006), .001)
    plate(m, [(x * 1.5, y * 1.5 - .02) for x, y in FLAME], .008, 'glow', A @ at(0, 0, -.013), .001)
    for x in (-.056, 0, .056):
        m.box(x - .0065, x + .0065, -.112, .03 + math.sqrt(.094 ** 2 - x * x), -.03, -.016, 'dark', .003, matrix=A)
    m.box(-.096, .096, .024, .036, -.032, -.016, 'dark', .003, matrix=A)
    sweep(m, [A @ Vector((x, y, -.014)) for x, y in arch(.108, -.124, .03, 8)], [.0155, .0155], 8, n=2)
    m.box(-.126, .126, -.142, -.112, -.038, .03, bevel=.006, matrix=A)
    # A fan like the ship's between the shoulder blades, for those who wear no cape.
    m.cyl(.09, -.02, .006, 26, 'amber', .002, B @ FLIP)
    m.torus(.09, .013, 28, 8, matrix=B @ at(0, 0, -.006) @ FLIP)
    for i in range(3):
        m.box(-.007, .007, -.088, .088, -.014, -.004, 'dark', .002, matrix=B @ rot('Z', i * 60))
    m.cyl(.02, 0, .02, 14, matrix=B @ FLIP)


@item('chest/apron', 'torso', 'legL', 'legR')
def _(m, bone):
    if bone != 'torso':
        s = -1 if bone == 'legL' else 1
        with stiff(m):
            skirt(m, s, [(.35, .172, .222), (.5, .178, .24), (.62, .178, .236), (.692, .166, .218)], .02, inner=.006, bevel=.007)
            skirt(m, s, [(.344, .177, .227), (.372, .178, .229)], .03, 'dark', inner=.004)
            for px, y in ((.05, .62), (.17, .62)):
                tack(m, at(s * px, y, -.179), .0105)
        return
    # Thick hide from the breast down, on two straps that cross behind, with a wide belt for the tongs.
    with stiff(m):
        base(m, top=.985)
    plate(m, [(-.2, .98), (.2, .98), (.15, 1.115), (.12, 1.128), (-.12, 1.128), (-.15, 1.115)], .024, matrix=at(0, 0, -.139), bevel=.008)
    m.box(-.148, .148, 1.092, 1.106, -.157, -.148, 'dark', .003)
    for s in (-1, 1):
        sweep(m, [(s * .128, 1.1, -.146), (s * .142, 1.172, -.1), (s * .142, 1.18, .06), (s * .09, 1.1, .136), (-s * .16, .79, .15)], [.027, .027], 8, 'leather', flat=.32, wide=(1, 0, 0))
        T = seat(m, at(s * .124, 1.086, -.156))
        with stiff(m):
            m.cyl(.026, -.008, .013, 16, 'gold', .005, T @ FLIP)
            m.cyl(.012, .01, .017, 10, 'dark', .002, T @ FLIP)
    loft(m, [(.742, .275, .16), (.806, .274, .159)], 6, 44, 'leather', bevel=.007)
    m.zone = 'trim'
    T, P = seat(m, at(0, .782, -.17)), seat(m, at(.108, .925, -.152))
    with stiff(m):
        m.box(-.05, .05, -.036, .036, -.02, .012, bevel=.011, seg=3, matrix=T)
        m.box(-.029, .029, -.017, .017, -.026, -.016, 'dark', .005, matrix=T)
        m.zone = 'main'
        m.box(-.058, .058, -.052, .04, -.022, .012, bevel=.009, seg=3, matrix=P)
        m.box(-.061, .061, .024, .044, -.026, .012, 'dark', .005, matrix=P)
        # Tongs and a file in the pocket.
        for x, lean in ((-.026, 7), (-.004, -7)):
            m.rod(P @ Vector((x, .0, -.008)), P @ Vector((x + lean * .0028, .112, -.014)), .0075, 'steel', 8)
        m.box(.024, .038, 0, .096, -.012, -.002, 'steel', .003, matrix=P)
