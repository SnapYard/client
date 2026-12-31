"""What goes on the shoulders, arms and legs. All of it is drawn on the figure itself, and cut in flats like its limbs."""
from wardrobe_shapes import *
from figure_body import arm
from figure_shapes import HEXAGON, OCTAGON, facet
from wardrobe_seat import lid

# Where the shaft of a boot stands, which is what greaves go around.
SHAFT, KNEE = .136, (.118, .4, -.1)
NUT = [(math.cos(i * math.pi / 3), math.sin(i * math.pi / 3)) for i in range(6)]
FORWARD = rot('X', -90)


def shell(m, rows, path=OCTAGON, t=.012, mat='plastic', matrix=None, bevel=.004, around=True):
    """A hollow plate, `t` thick, through each (y, half width, half depth) from the lowest up; a fourth number moves one back. It
    follows an outline seen from above: all the way around, or from one end of `path` to the other."""
    b = bmesh.new()
    loops = []
    for x, z in path:
        out = [Vector((x * w, y, sum(dz) + z * d)) for y, w, d, *dz in rows]
        back = [Vector((x * (w - t), y, sum(dz) + z * (d - t))) for y, w, d, *dz in reversed(rows)]
        loops.append([b.verts.new(p) for p in out + back])
    n = len(loops[0])
    for p, q in zip(loops, loops[1:] + loops[:1] if around else loops[1:]):
        for i in range(n):
            j = (i + 1) % n
            b.faces.new((p[i], p[j], q[j], q[i]))
    if not around:
        b.faces.new(loops[0])
        b.faces.new(loops[-1][::-1])
    soften(b, bevel, angle=.16)
    m.add(b, mat, matrix)


def outer(s, back=.62):
    """The outline of a limb without its inner side, where the other leg or the chest is."""
    return [(-s * .6, -1), (s * .6, -1), (s, -.52), (s, .52), (s * .6, 1), (-s * back, 1)]


def outward(s, x, y, z=0):
    """A frame on the outside of a limb, that faces away from the body."""
    return at(s * x, y, z) @ rot('Y', -90 * s)


# ---------------------------------------------------------------- shoulders

RING = [(math.sin(i * math.tau / 24), math.cos(i * math.tau / 24)) for i in range(24)]


def pauldron(m, T, mat='plastic'):
    """A cap cut in flats that takes in the whole shoulder, with the press stud at its side."""
    rows = [(-.075, .142, .124), (-.02, .143, .126), (.05, .13, .117), (.1, .098, .092), (.124, .058, .056)]
    facet(m, rows, OCTAGON, .009, mat, T)


@item('shoulders/round', 'armL', 'armR', fit='own')
@sides
def _(m, s):
    T = arm(s) @ rot('Z', s * 5)
    cap(m, .143, -.066, -.005, .137, .013, 36, matrix=T)
    lid(m, -.058, .134, .134, matrix=T, up=False, sides=RING)
    m.zone = 'trim'
    m.torus(.143, .011, 36, 8, matrix=T @ at(0, -.062, 0))
    # A raised comb from front to back, and a boss over the press stud.
    arc_ = [(math.sin(a) * .1435, -.005 + math.cos(a) * .1375) for a in (math.radians(v) for v in range(-84, 85, 12))]
    for (z0, y0), (z1, y1) in zip(arc_, arc_[1:]):
        m.rod(T @ Vector((0, y0, z0)), T @ Vector((0, y1, z1)), .0095, 'plastic', 8)
    seal(m, T @ outward(s, .141, .0), .034, 'main', 'trim', 6)


@item('shoulders/layered', 'armL', 'armR', fit='own')
@sides
def _(m, s):
    for i in (2, 1):
        T = arm(s) @ rot('Z', s * (4 + i * 5))
        y = -.065 - i * .043
        w, d = .138 + i * .004, .121 + i * .004
        m.zone = 'main'
        lame = [(y - .012, w + .01, d + .01), (y + .02, w + .003, d + .003), (y + .055, w - .008, d - .008)]
        shell(m, lame, outer(s), matrix=T, around=False)
        m.zone = 'trim'
        edge = [(y - .02, w + .0135, d + .0135), (y - .006, w + .0125, d + .0125)]
        shell(m, edge, outer(s), .016, matrix=T, bevel=.003, around=False)
    T = arm(s) @ rot('Z', s * 5)
    m.zone = 'main'
    pauldron(m, T)
    m.zone = 'trim'
    shell(m, [(-.084, .146, .128), (-.062, .146, .128)], t=.014, matrix=T, bevel=.003)
    seal(m, T @ outward(s, .142, -.005), .036, 'main', 'trim', 6)


@item('shoulders/spiked', 'armL', 'armR', fit='own')
@sides
def _(m, s):
    T = arm(s) @ rot('Z', s * 5)
    pauldron(m, T)
    m.zone = 'trim'
    shell(m, [(-.084, .146, .128), (-.06, .146, .128)], t=.014, matrix=T, bevel=.003)
    # One from the middle of each side but the inner, and a tall one from the top.
    for D, r, high in (
        (T @ at(0, .118, 0), .038, .115),
        (T @ at(s * .136, .005, 0) @ rot('Z', -s * 82), .036, .1),
        (T @ at(0, .02, -.118) @ rot('X', -76), .032, .085),
        (T @ at(0, .02, .118) @ rot('X', 76), .032, .085),
    ):
        facet(m, [(-.012, r * 1.2, r * 1.2), (.01, r * 1.2, r * 1.2), (.016, r, r)], NUT, .003, 'dark', D)
        facet(m, [(.0, r * .86, r * .86), (.02, r * .86, r * .86), (high, .002, .002)], NUT, 0, matrix=D)


@item('shoulders/samurai', 'armL', 'armR', fit='own')
@sides
def _(m, s):
    T = arm(s) @ outward(s, .141, .085)
    for i in range(5):
        m.zone = 'main'
        D = T @ at(0, -i * .054, -i * .007) @ rot('X', 7)
        k = i * .004
        plate(m, [(-.118 - k, 0), (.118 + k, 0), (.124 + k, -.062), (-.124 - k, -.062)], .015, matrix=D)
        m.zone = 'trim'
        for x in (-.088, -.044, 0, .044, .088):
            m.box(x - .008, x + .008, -.046, -.01, -.014, -.004, bevel=.002, matrix=D)
    plate(m, [(-.122, -.014), (.122, -.014), (.122, .022), (-.122, .022)], .024, matrix=T)
    for x in (-.1, .1):
        tack(m, T @ at(x, .004, -.014), .011)
    # The plate over the shoulder that it hangs from.
    m.zone = 'main'
    top = [(.04, .1, .108), (.092, .096, .104), (.108, .078, .084)]
    facet(m, top, OCTAGON, .006, matrix=arm(s) @ at(s * .024, 0, 0))
    m.zone = 'trim'
    for z in (-.052, .052):
        m.box(-.05, .13, .1, .114, z - .009, z + .009, bevel=.004, matrix=arm(s) @ scale(s, 1, 1))


@item('shoulders/fur', 'armL', 'armR', fit='own')
@sides
def _(m, s):
    rnd = random.Random(4)
    T = arm(s) @ at(s * .012, -.005, 0)
    n = 64
    for i in range(n):
        y = 1 - i / (n - 1) * 1.15
        r = math.sqrt(1 - y * y)
        d = Vector((r * math.cos(i * 2.4) * 1.06, y, r * math.sin(i * 2.4)))
        if d.x * s < -.75: continue
        p = d * .104
        q = d * (.172 + rnd.random() * .028) + Vector((0, -.05, 0))
        m.zone = 'trim' if i % 4 == 0 else 'main'
        sweep(m, [p, p.lerp(q, .6) + Vector((0, .014, 0)), q], [.036, .031, .002], 6, matrix=T, n=2)


@item('shoulders/epaulettes', 'armL', 'armR', fit='own')
@sides
def _(m, s):
    T = arm(s) @ at(s * .02, .088, 0)
    board = [(-.016, .122, .112), (-.01, .13, .12), (.004, .13, .12), (.016, .112, .102), (.02, .09, .08)]
    facet(m, board, OCTAGON, .003, matrix=T)
    # A cord around the edge and a fringe that falls clear of the press stud.
    ring = [Vector((x * .124, -.004, z * .114)) for x, z in OCTAGON]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.zone = 'trim'
        m.rod(T @ a, T @ b, .0125, 'plastic', 8)
        m.ball(.0125, matrix=T @ Matrix.Translation(a), seg=8, rings=6)
        m.zone = 'main'
        count = max(2, round((b - a).length / .021))
        for i in range(count):
            p = a.lerp(b, (i + .5) / count)
            if p.x * s < -.1: continue
            q = p * 1.07 + Vector((0, -.082, 0))
            m.rod(T @ p, T @ q, .0098, 'plastic', 6)
    m.zone = 'trim'
    m.torus(.052, .01, 24, 8, matrix=T @ at(0, .02, 0))
    m.ball(.03, matrix=T @ at(0, .018, 0) @ scale(1, .6, 1), seg=14, rings=8)


@item('shoulders/tech', 'armL', 'armR', fit='own')
@sides
def _(m, s):
    T = arm(s) @ rot('Z', s * 4) @ at(s * .014, 0, 0)
    rows = [(-.1, .118, .114), (-.085, .134, .128), (.045, .134, .128), (.1, .106, .104), (.116, .088, .088)]
    facet(m, rows, OCTAGON, .008, matrix=T)
    m.zone = 'trim'
    facet(m, [(-.112, .108, .104), (-.095, .125, .12), (-.07, .125, .12)], OCTAGON, .004, matrix=T)
    A = T @ outward(s, .134, -.012)
    plate(m, [(-.052, -.052), (.052, -.052), (.062, .034), (.036, .056), (-.036, .056), (-.062, .034)], .026, matrix=A)
    m.box(-.034, .034, -.036, -.016, -.018, -.008, 'glow', .002, matrix=A)
    for y in (.006, .024):
        m.box(-.034, .034, y, y + .008, -.017, -.008, 'dark', .002, matrix=A)
    for z in (-1, 1):
        m.box(-.04, .04, .1, .122, z * .044 - .014, z * .044 + .014, bevel=.005, matrix=T)


# ---------------------------------------------------------------- arms

# A sleeve over the forearm, from the glove's cuff up to the elbow, a little outside of the figure's own.
FOREARM = [(-.322, .11, .114), (-.27, .11, .114), (-.215, .103, .107), (-.172, .083, .087)]


def band(m, y, w, d, high, T, mat='plastic', grow=.005):
    """A raised ring around a forearm."""
    k = high / 2
    shell(m, [(y - k, w + grow, d + grow), (y + k, w + grow, d + grow)], t=.013, mat=mat, matrix=T, bevel=.003)


@item('arms/gauntlets', 'armL', 'armR', 'handL', 'handR', fit='own')
def _(m, bone):
    s = -1 if bone.endswith('L') else 1
    T = arm(s)
    if bone.startswith('hand'):
        # The wrist goes with the hand. Its edge meets the arm's plate at every turn.
        shell(m, [(-.402, .088, .092), (-.388, .093, .097), (-.345, .113, .115), (-.326, .114, .116)], matrix=T)
        m.zone = 'trim'
        band(m, -.396, .089, .093, .016, T)
        # Two plates bridge the back of the hand down to the knuckles, turned over at their sides. The hand opens and closes
        # under them: they stand clear of the back of the closed one, and their sides reach down to the open one.
        back = [(-1, .4), (-1, .76), (-.68, 1), (.68, 1), (1, .76), (1, .4)]
        for low, high, w, d in ((-.488, -.436, .083, .095), (-.452, -.392, .087, .1)):
            m.zone = 'main'
            shell(m, [(low, w, d), (high, w + .001, d + .002)], back, .009, matrix=T, bevel=.003, around=False)
            m.zone = 'trim'
            rim = [(low - .002, w + .003, d + .003), (low + .007, w + .003, d + .003)]
            shell(m, rim, back, .01, matrix=T, bevel=.002, around=False)
        for x in (-.034, .034):
            tack(m, T @ at(x, -.42, .1) @ rot('Y', 180), .008)
        return
    shell(m, [(-.32, .114, .118), (-.29, .115, .119), (-.225, .115, .119), (-.16, .127, .131), (-.15, .128, .132)], matrix=T)
    lid(m, -.162, .118, .122, matrix=T)
    m.zone = 'trim'
    band(m, -.153, .127, .131, .018, T)
    band(m, -.311, .114, .118, .016, T)
    # A ridge over the front, and rivets where the plate is closed.
    A = T @ at(0, -.24, -.122) @ rot('X', -4)
    plate(m, [(-.036, .062), (.036, .062), (.026, -.036), (0, -.056), (-.026, -.036)], .018, matrix=A)
    seal(m, A @ at(0, .016, -.01), .021, 'main', 'gold', 6)
    for y in (-.283, -.203):
        tack(m, T @ outward(s, .1165, y, .036), .009)
        tack(m, T @ outward(s, .1165, y, -.036), .009)


@item('arms/bracers', 'armL', 'armR', fit='own')
@sides
def _(m, s):
    T = arm(s)
    shell(m, FOREARM, matrix=T)
    lid(m, -.177, .078, .082, matrix=T)
    m.zone = 'trim'
    band(m, -.312, .11, .114, .018, T)
    band(m, -.178, .086, .09, .016, T)
    # Two buckled straps on the outside.
    for y in (-.28, -.236):
        band(m, y, .108, .112, .018, T, 'leather', .004)
        A = T @ outward(s, .114, y)
        m.box(-.02, .02, -.014, .014, -.006, .006, 'gold', .004, matrix=A)
        m.box(-.011, .011, -.006, .006, -.009, .0, 'dark', .002, matrix=A)
    A = T @ at(0, -.248, -.118) @ rot('X', 4)
    plate(m, [(-.044, .05), (.044, .05), (.036, -.026), (0, -.054), (-.036, -.026)], .02, 'trim', A)
    seal(m, A @ at(0, .01, -.013), .021, 'main', 'gold', 6)


@item('arms/spiked', 'armL', 'armR', fit='own')
@sides
def _(m, s):
    T = arm(s)
    shell(m, FOREARM, matrix=T)
    lid(m, -.177, .078, .082, matrix=T)
    m.zone = 'trim'
    for y, w, d in ((-.29, .11, .114), (-.232, .106, .11)):
        for i, (x, z) in enumerate(OCTAGON):
            u, v = OCTAGON[(i + 1) % 8]
            p = Vector(((x + u) / 2 * w, y, (z + v) / 2 * d))
            n = Vector(((v - z) * d, 0, -(u - x) * w))
            n = n.normalized() if n.dot(Vector((p.x, 0, p.z))) > 0 else -n.normalized()
            D = T @ Matrix.Translation(p) @ Vector((0, 1, 0)).rotation_difference(n).to_matrix().to_4x4()
            m.cyl(.0165, -.004, .008, 10, bevel=.002, matrix=D)
            m.cyl(.0125, .004, .047, 10, bevel=.0005, r1=.001, matrix=D)


@item('arms/wraps', 'armL', 'armR', fit='own')
@sides
def _(m, s):
    T = arm(s)
    # Strips of cloth, each laid at a slant over the one below it, on more of the same.
    shell(m, [(-.318, .105, .109), (-.225, .098, .102), (-.165, .072, .076)], matrix=T)
    strips = ((-.308, .106), (-.282, .108), (-.256, .106), (-.23, .102), (-.204, .093), (-.18, .081), (-.157, .07))
    for i, (y, w) in enumerate(strips):
        D = T @ at(0, y, 0) @ rot('Z', 5 if i % 2 else -5) @ rot('X', 4 if i % 2 else -4)
        rows = [(-.017, w - .006, w - .002), (-.009, w + .004, w + .008), (.008, w + .004, w + .008), (.017, w - .006, w - .002)]
        facet(m, rows, OCTAGON, .006, matrix=D, seg=2)
    # The end is tucked in and hangs out.
    A = T @ outward(s, .112, -.268, .03) @ rot('Z', 14)
    plate(m, [(-.013, .012), (.013, .012), (.016, -.07), (.004, -.062), (-.012, -.074)], .008, matrix=A @ rot('X', 7), bevel=.002)
    m.box(-.018, .018, -.004, .022, -.007, .007, bevel=.005, matrix=A)


@item('arms/tech', 'armL', 'armR', fit='own')
@sides
def _(m, s):
    T = arm(s)
    shell(m, [(-.322, .108, .112), (-.305, .117, .121), (-.2, .117, .121), (-.168, .094, .098)], t=.014, matrix=T, bevel=.005)
    lid(m, -.174, .09, .094, matrix=T)
    m.zone = 'trim'
    band(m, -.192, .113, .117, .014, T)
    A = T @ outward(s, .12, -.258)
    plate(m, [(-.052, -.046), (.052, -.046), (.052, .03), (.036, .046), (-.036, .046), (-.052, .03)], .026, matrix=A)
    m.box(-.034, .034, -.03, .014, -.018, -.008, 'glow', .003, matrix=A)
    B = T @ at(0, -.255, -.121)
    m.box(-.04, .04, -.034, .034, -.008, .01, bevel=.006, matrix=B)
    for y in (-.018, 0, .018):
        m.box(-.026, .026, y - .004, y + .004, -.012, -.004, 'dark', .002, matrix=B)


# ---------------------------------------------------------------- legs

def shaft(m, s, rows, **more):
    """A plate around the front, the outside and the back of a boot, as square as the boot is."""
    path = [(-s * .78, -1), (s * .78, -1), (s, -.86), (s, .84), (s * .76, 1), (-s * .7, 1)]
    shell(m, rows, path, matrix=at(s * SHAFT, 0, 0), around=False, **more)


def collar(m, s, t):
    """A plate that hugs the shaft of a boot, 3 mm off it, out around the edge at its top."""
    boot = [(.169, .1175, .1238, -.0018), (.2, .1175, .1233, -.0013), (.247, .1265, .1235, .0025), (.258, .1355, .1303, .0038)]
    shaft(m, s, [(y, w + t, d + t, z) for y, w, d, z in boot + [(.3, .138, .1328, .0038)]], t=t, bevel=.003)


def brim(m, s, w, d):
    """The top of a collar, turned in over the edge of the boot, so that nothing gapes between them."""
    shaft(m, s, [(.2996, w, d, .0038), (.3065, w - .001, d - .001, .0038)], t=.034, bevel=.002)


def strap(m, s, y, w, d, high=.024, mat='leather'):
    """A belt around the thigh."""
    k = high / 2
    shell(m, [(y - k, w, d), (y + k, w, d)], t=.012, mat=mat, matrix=at(s * KNEE[0], 0, 0), bevel=.003)


def instep(m, s, rows, t=.016, mat='plastic'):
    """Plates that lie on top of the foot, each over the one in front of it: (z, half width)."""
    for z, w in rows:
        M = at(s * SHAFT, .146 + (z + .125) * .4 + t / 2, z) @ rot('X', -21)
        facet(m, [(-t, w, .03), (0, w, .032), (t / 2, w - .008, .024)], OCTAGON, .004, mat, M)


@item('legs/greaves', 'legL', 'legR', fit='own')
@sides
def _(m, s):
    A = at(s * SHAFT, 0, 0)
    collar(m, s, .011)
    instep(m, s, ((-.19, .113), (-.153, .115)))
    # The keel down the shin.
    keel = [(-.05, .32), (.05, .32), (.062, .292), (.034, .205), (0, .18), (-.034, .205), (-.062, .292)]
    plate(m, keel, .02, matrix=A @ at(0, .26, -.147) @ rot('X', -3) @ at(0, -.26, 0))
    m.zone = 'trim'
    shaft(m, s, [(.287, .152, .1468, .0038), (.302, .152, .1468, .0038)], t=.013, bevel=.003)
    brim(m, s, .152, .1468)
    shaft(m, s, [(.165, .132, .1383, -.0018), (.178, .132, .1383, -.0018)], t=.013, bevel=.003)
    B = A @ at(0, .256, -.161) @ rot('X', -3)
    plate(m, [(0, -.05), (.03, .01), (0, .052), (-.03, .01)], .012, 'trim', B)
    plate(m, [(0, -.026), (.015, .01), (0, .03), (-.015, .01)], .014, 'main', B @ at(0, 0, -.005))
    # The knee: a cop with a fan at its side, on a strap.
    m.zone = 'main'
    K = at(s * KNEE[0], KNEE[1], -.1) @ rot('X', 4) @ FORWARD
    facet(m, [(-.01, .078, .07), (.03, .074, .066), (.052, .046, .04), (.06, .024, .02)], HEXAGON, .006, matrix=K)
    m.zone = 'trim'
    facet(m, [(-.014, .084, .076), (.012, .084, .076), (.016, .08, .072)], HEXAGON, .004, matrix=K)
    seal(m, at(s * KNEE[0], KNEE[1] + .001, -.158) @ rot('X', 4), .024, 'main', 'trim', 6)
    strap(m, s, .4, .093, .105)
    F = outward(s, .206, .4)
    plate(m, [(-.05, .0), (-.03, .042), (.03, .042), (.05, 0), (.03, -.042), (-.03, -.042)], .016, 'main', F)
    tack(m, F @ at(0, 0, -.008), .013)
    for y, w in ((.213, .131), (.272, .1475)):
        for z in (-.045, .045):
            tack(m, outward(s, SHAFT + w, y, z), .009)


@item('legs/kneepads', 'legL', 'legR', fit='own')
@sides
def _(m, s):
    K = at(s * KNEE[0], KNEE[1], -.1) @ rot('X', 4)
    pad = [(-.082, .058, .026), (-.056, .077, .044), (.05, .077, .046), (.076, .058, .028)]
    facet(m, pad, OCTAGON, .009, matrix=K)
    strap(m, s, .43, .09, .102, .022, 'dark')
    strap(m, s, .366, .096, .107, .022, 'dark')
    m.zone = 'trim'
    cap_ = [(-.042, .046, .018), (-.026, .055, .026), (.026, .055, .026), (.042, .046, .018)]
    facet(m, cap_, OCTAGON, .005, matrix=K @ at(0, 0, -.034))
    for y in (-.016, 0, .016):
        m.box(-.032, .032, y - .0035, y + .0035, -.063, -.055, 'dark', .002, matrix=K)
    for y, x in ((.43, .208), (.366, .214)):
        m.box(-.017, .017, -.014, .014, -.006, .004, bevel=.004, matrix=outward(s, x, y))


@item('legs/kilt', 'legL', 'legR', 'hips', fit='own')
def _(m, bone):
    if bone == 'hips':
        band_ = [(.628, .245, .172), (.64, .25, .177), (.69, .222, .165), (.722, .19, .148)]
        facet(m, band_, OCTAGON, .006, 'leather')
        m.zone = 'trim'
        facet(m, [(.62, .244, .171), (.625, .252, .179), (.64, .254, .181), (.645, .249, .176)], OCTAGON, .003)
        for z in (-1, 1):
            A = at(0, .676, z * .171) @ rot('Y', 90 * (z + 1)) @ rot('X', 14)
            if z < 0: seal(m, A @ at(0, -.008, -.002), .04, 'trim', 'gold')
            for x in (-.105, -.068, .068, .105):
                tack(m, A @ at(x, 0, -.001), .011)
        return
    s = -1 if bone == 'legL' else 1
    # Straps of leather all around the leg but on its inner side. Those at the side hang outside of the press stud.
    straps = [(x, f * .162, 90 * (f + 1)) for f in (-1, 1) for x in (.028, .079, .13)]
    straps += [(.196, -.146, -38), (.196, .146, -142)] + [(.246, z, -90) for z in (-.088, -.03, .03, .088)]
    for i, (x, z, a) in enumerate(straps):
        A = at(s * x, .634, z) @ rot('Y', a * s) @ rot('X', 8)
        wide = .044 if a in (-38, -142) else .0245
        m.zone = 'trim' if i % 2 else 'main'
        plate(m, [(-wide, 0), (wide, 0), (wide + .003, -.225), (0, -.246), (-wide - .003, -.225)], .015, matrix=A, bevel=.004)
        m.box(-wide, wide, -.206, -.19, -.0105, .0105, 'gold', .003, matrix=A)
        tack(m, A @ at(0, -.07, -.008), .0105)
    # A broad tasset in front.
    A = at(s * .1, .628, -.184) @ rot('X', 9)
    plate(m, [(-.056, .0), (.056, .0), (.064, -.125), (0, -.172), (-.064, -.125)], .022, 'main', A, .007)
    seal(m, A @ at(0, -.082, -.014), .032, 'trim', 'gold', 6)


@item('legs/robe', 'hips', fit='own')
def _(m, _b):
    # The braids use the same cross-sections as the silk. Even the smallest valleys between
    # the twelve folds have a continuous gold edge, without a flat ring cutting through.
    n = 96
    profile = [
        (.035, .342, .305, .028),
        (.1, .33, .293, .026),
        (.39, .276, .226, .016),
        (.62, .244, .18, .004),
        (.735, .196, .154, 0),
    ]

    def point(a, y, lift=0):
        low, high = next((p, q) for p, q in zip(profile, profile[1:]) if p[0] <= y <= q[0])
        t = (y - low[0]) / (high[0] - low[0])

        def section(r):
            _, w, d, k = r
            f = 1 + k * math.cos(a * 12)

            def soft(c):
                return math.copysign(abs(c) ** .72, c)

            return Vector((soft(math.sin(a)) * (w * f + lift), y, -soft(math.cos(a)) * (d * f + lift)))

        return section(low).lerp(section(high), t)

    def cloth(rows, zone, thick):
        b = bmesh.new()
        rings = [[b.verts.new(point(i / n * math.tau, y, h)) for i in range(n)] for y, h in rows]
        for lower, upper in zip(rings, rings[1:]):
            for i in range(n):
                b.faces.new((lower[i - 1], upper[i - 1], upper[i], lower[i]))
        bmesh.ops.solidify(b, geom=list(b.faces), thickness=thick)
        soften(b, .0017)
        m.add(b, zone)

    # In short steps, so that the shade in the folds runs down them evenly.
    low, high = profile[0][0], profile[-1][0]
    cloth([(low + (high - low) * i / 14, 0) for i in range(15)], 'main', .012)
    for y, d in [(.052, .023), (.098, .014)]:
        cloth([(y, .005), (y + d, .005)], 'trim', .006)
    loft(m, [(.708, .211, .167), (.75, .2, .158)], 5, 48, 'trim', bevel=.008)
    # An embroidered stole follows the fall of the skirt.
    for p, q in zip(profile, profile[1:]):
        v = point(0, max(.068, p[0]), .008)
        w = point(0, q[0], .008)
        A = Matrix.Translation(v) @ rot('X', math.degrees(math.atan2(w.z - v.z, w.y - v.y)))
        m.box(-.031, .031, -.002, (w - v).length + .002, -.006, .015, 'trim', .002, matrix=A)
    seal(m, at(0, .716, -.186), .046, 'main', 'trim', 6)
    for y in (.24, .38, .52):
        sigil(m, Matrix.Translation(point(0, y, .016)) @ rot('X', 13), .021, 'main')
    for s in (-1, 1):
        for i in range(5):
            a = (i + 1) * s * math.pi / 12
            M = Matrix.Translation(point(a, .182, .004)) @ rot('Y', -a * 43) @ rot('X', 14)
            sigil(m, M, .031 if i % 2 else .017, 'trim')


@item('legs/tech', 'legL', 'legR', fit='own')
@sides
def _(m, s):
    A = at(s * SHAFT, 0, 0)
    collar(m, s, .013)
    brim(m, s, .151, .1458)
    instep(m, s, ((-.176, .114),), .024)
    K = at(s * KNEE[0], KNEE[1], -.1) @ rot('X', 4)
    facet(m, [(-.066, .06, .03), (-.046, .08, .05), (.04, .08, .05), (.064, .06, .032)], OCTAGON, .008, matrix=K)
    m.zone = 'trim'
    strap(m, s, .4, .096, .108, .05, 'dark')
    m.box(-.042, .042, -.026, .024, -.062, -.04, bevel=.007, matrix=K)
    plate(m, [(-.05, -.066), (.05, -.066), (.06, .036), (.04, .057), (-.04, .057), (-.06, .036)], .03, matrix=A @ at(0, .25, -.146))
    m.box(-.009, .009, -.045, .042, -.021, -.01, 'glow', .003, matrix=A @ at(0, .25, -.146))
    B = outward(s, SHAFT + .144, .25)
    plate(m, [(-.06, -.05), (.06, -.05), (.06, .034), (.042, .05), (-.042, .05), (-.06, .034)], .03, matrix=B)
    for z in (-.03, 0, .03):
        m.box(z - .008, z + .008, -.032, .032, -.018, -.01, 'dark', .003, matrix=B)
