"""Football helmets, pads, ball and field equipment. Team colors are painted by the game.

The kit is drawn on the figure itself (fit='own'). The helmet is the figure's own head, a few centimeters bigger all around: broad
at the brow, narrow at the jaw. Its cage passes above and below the mouth, so that the face shows. The pads carry the chest's
wide shoulders and narrow waist outward, with one flat in front and one behind for the numbers.
"""
from kit import Mesh, Matrix, Vector, bmesh, srgb, math
from fitting import piece
from figure_body import CROWN, FLAT, SIDE, arm, around, rounding
from figure_shapes import OCTAGON, facet, skin
from wardrobe_shapes import sweep
from parts import at, rot

MIDDLE = 1.31
# How far the shell stands off the head, how thick it is, and the heights of its crown, its brow and its lower edge.
OFF, THICK, TOP, BROW, LOW = .037, .034, 1.578, 1.436, 1.172
CHEST = [(FLAT, -1), (1, -SIDE), (1, SIDE), (FLAT, 1), (-FLAT, 1), (-1, SIDE), (-1, -SIDE), (-FLAT, -1)]
HEXAGON = [(math.cos(i * math.pi / 3), math.sin(i * math.pi / 3)) for i in range(6)]


def out(a, y, off=OFF):
    """How far the helmet is from the middle of the head, `a` from the front."""
    if y > MIDDLE: y = MIDDLE + (y - MIDDLE) * (CROWN - MIDDLE) / (TOP - MIDDLE)
    return (around(a, y) + off) * rounding(y)


def spot(a, y, off=OFF):
    r = out(a, y, off)
    return Vector((math.sin(a) * r, y, -math.cos(a) * r))


def crown(x, turn):
    """The point of the shell `turn` over the top from the front, `x` from its middle."""
    near, far = 0, .4
    for _ in range(30):
        d = (near + far) / 2
        y, z = MIDDLE + math.sin(turn) * d, -math.cos(turn) * d
        if y < TOP and math.hypot(x, z) < out(math.atan2(x, -z), y): near = d
        else: far = d
    return Vector((x, MIDDLE + math.sin(turn) * near, -math.cos(turn) * near))


def sheet(m, rows, thick, mat, closed=False, bevel=.006, holes=None):
    """A molded sheet through rows of points, its thickness inward."""
    b = bmesh.new()
    v = [[b.verts.new(p) for p in row] for row in rows]
    n = len(rows[0])
    for j, (p, q) in enumerate(zip(v, v[1:])):
        for i in range(n if closed else n - 1):
            k = (i + 1) % n
            if not (holes and holes(i, j)): b.faces.new((p[i], p[k], q[k], q[i]))
    if closed: b.faces.new(v[-1])
    bmesh.ops.delete(b, geom=[p for p in b.verts if not p.link_faces], context='VERTS')
    b.normal_update()
    if sum(f.normal.dot(f.calc_center_median() - Vector((0, MIDDLE - .1, 0))) for f in b.faces) < 0:
        bmesh.ops.reverse_faces(b, faces=b.faces[:])
        b.normal_update()
    bmesh.ops.solidify(b, geom=b.faces[:], thickness=thick)
    if bevel:
        edges = [e for e in b.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .9]
        bmesh.ops.bevel(b, geom=edges, offset=bevel, segments=2, profile=.5, affect='EDGES', clamp_overlap=True)
    m.add(b, mat)


def opening(y):
    """Half the angle of the face opening. Its upper corners are round."""
    wide, r = math.radians(55), .055
    t = max(0, (y - (BROW - r)) / r)
    return wide - .26 * (1 - math.sqrt(max(0, 1 - t * t)))


def shell(m):
    front, back = 14, 46
    heights = [LOW + (BROW - .055 - LOW) * i / 6 for i in range(7)]
    heights += [BROW - .055 + .055 * math.sin(i / 6 * math.pi / 2) for i in range(1, 7)]
    first = len(heights) - 1  # the row along the brow
    knee = BROW + (TOP - BROW) * .35
    heights += [BROW + (knee - BROW) * i / 3 for i in range(1, 4)]
    heights += [knee + (TOP - .0006 - knee) * math.sin(i / 10 * math.pi / 2) for i in range(1, 11)]
    rows = []
    for y in heights:
        w = opening(min(y, BROW))
        angles = [-w + 2 * w * i / front for i in range(front)]
        angles += [w + (math.tau - 2 * w) * i / back for i in range(back)]
        # The lower edge rises to the cheeks and dips behind the ears.
        rows.append([spot(a, y + (.022 * math.cos(a) * max(0, 1 - (y - LOW) / .13))) for a in angles])
    sheet(m, rows, THICK, 'main', closed=True, bevel=.007, holes=lambda i, j: i < front and j < first)
    # A dark pad along the brow, and one inside each cheek.
    for y, r in ((BROW - .004, .013),):
        sweep(m, [spot(math.radians(a), y, .012) for a in range(-40, 41, 10)], [r, r], 8, 'dark', n=2)
    for s in (-1, 1):
        a = math.radians(52)
        sweep(m, [spot(s * a, y, .011) for y in (1.19, 1.25, 1.31, 1.37)], [.013, .013], 8, 'dark', n=3)
    crest(m)
    for s in (-1, 1): side(m, s)
    cage(m)


def crest(m):
    """Two stripes one on the other, from the brow over the top to the nape. The upper one stays clear of .008, where the bake of the
    shade looks out from the lower one: right on it, a corner now and then comes out black."""
    start, end = .5, math.pi + .3
    for half, up, mat in ((.056, .004, 'white'), (.034, .007, 'trim')):
        rows = []
        for i in range(41):
            t = start + (end - start) * i / 40
            row = []
            for x in (-half, -half * .5, 0, half * .5, half):
                p = crown(x, t)
                row.append(p + (p - Vector((x, MIDDLE - .05, 0))).normalized() * up)
            rows.append(row)
        sheet(m, rows, .012, mat, bevel=.0015)


def frame(p, normal):
    """A frame on a surface, whose y axis points out of it."""
    return Matrix.Translation(p) @ Vector((0, 1, 0)).rotation_difference(normal).to_matrix().to_4x4()


def side(m, s):
    # Slots to let the heat out, on either side of the crest.
    for t in (1.12, 1.5, 1.88):
        p, q, u = crown(s * .125, t), crown(s * .125, t + .05), crown(s * .135, t)
        n = (q - p).cross(u - p).normalized()
        n = n if n.y > 0 else -n
        along = (q - p).normalized()
        M = Matrix.Translation(p) @ Matrix((n.cross(along), n, along)).transposed().to_4x4()
        m.box(-.013, .013, -.012, .0025, -.03, .03, 'dark', .0025, matrix=M)
    # The ear: a six-sided boss with a socket, as at the figure's own joints.
    ear = at(s * (out(math.pi / 2, 1.268) - .006), 1.268, .02) @ rot('Z', -90 * s)
    facet(m, [(-.02, .062, .062), (.01, .062, .062), (.018, .054, .054)], HEXAGON, .005, 'trim', ear)
    m.cyl(.034, .012, .0195, 18, 'dark', .001, ear)
    m.cyl(.016, .014, .024, 14, 'steel', .003, ear)


def cage(m):
    """Bars bent around the face, above and below the mouth, on two white clips."""
    def bar(y, off, wide, r, z=0):
        path = []
        for i in range(13):
            a = math.radians(-wide + 2 * wide * i / 12)
            path.append(spot(a, y, off * (1 - .55 * (abs(i - 6) / 6) ** 2.2)) + Vector((0, 0, z)))
        sweep(m, path, [r, r], 10, 'steel', n=3)
        return path
    top, low = bar(1.293, .092, 60, .0135), bar(1.152, .1, 52, .0125)
    for i in (4, 8): m.rod(top[i], low[i], .0105, 'steel', 10)
    for s in (-1, 1):
        a, b = top[0 if s < 0 else -1], low[0 if s < 0 else -1]
        up = spot(s * math.radians(62), 1.372, OFF + .012)
        sweep(m, [up, a.lerp(up, .4) + Vector((s * .004, 0, 0)), a, a.lerp(b, .5), b], [.0125, .0125], 10, 'steel', n=5)
        for y in (1.372, 1.293):
            p = spot(s * math.radians(63), y, OFF)
            n = Vector((p.x, 0, p.z)).normalized()
            m.box(-.021, .021, -.012, .021, -.018, .018, 'white', .006, matrix=frame(p, n))
        # The chin strap, from the lower edge of the shell to the cup.
        strap = [spot(s * math.radians(v), y, off) for v, y, off in ((66, 1.2, .03), (50, 1.172, .022), (32, 1.15, .02), (14, 1.143, .02))]
        sweep(m, strap, [.013, .013], 8, 'white', n=4, flat=.45, wide=(0, 1, 0))
    # The chin cup.
    rows = [[spot(math.radians(v), y, off) for v in range(-24, 25, 6)] for y, off in ((1.12, .02), (1.13, .034), (1.15, .036), (1.164, .02))]
    sheet(m, rows, .022, 'white', bevel=.006)


def pads(m):
    # One flat from the waist to the collarbones, leaning out as the chest does.
    body = [(.768, .182, .142), (.785, .19, .15), (.985, .25, .1765), (1.03, .25, .18), (1.085, .182, .143), (1.095, .16, .125)]
    facet(m, body, CHEST, .014, 'main', seg=3)
    facet(m, [(.758, .186, .145), (.763, .19, .149), (.782, .192, .151), (.787, .186, .145)], CHEST, .003, 'trim')
    # The collar of the jersey, inside the figure's own.
    facet(m, [(1.078, .164, .135), (1.098, .172, .146), (1.11, .177, .152), (1.114, .173, .148)], OCTAGON, .004, 'trim')
    # The jersey goes on up into the helmet, over the dark plate in the figure's collar, for when a player looks up.
    neck = [(1.1, .16, .137), (1.13, .173, .15), (1.143, .171, .148), (1.156, .125, .118), (1.18, .07, .07)]
    facet(m, neck, OCTAGON, .006, 'main')
    for s in (-1, 1):
        for z in (-1, 1):
            m.rod((s * .128, 1.072, z * .1545), (s * .012, 1.036, z * .181), .009, 'white')
        # A stripe down either side of the ribs.
        ribs = [(y, w - .003, .034) for y, w in ((.79, .192), (.97, .249))]
        rows = [[Vector((s * (w + d), y, z)) for d, z in ((-.02, -h), (.006, -h), (.006, h), (-.02, h))] for y, w, h in ribs]
        skin(m, rows, 'trim', bevel=.003, seg=1)


def sleeve(m, s):
    a = arm(s)
    cap = [
        (-.15, .118, .124), (-.137, .128, .134), (-.03, .137, .144), (.03, .134, .141), (.082, .108, .114), (.112, .066, .07),
    ]
    facet(m, cap, OCTAGON, .02, 'main', a, seg=4)
    facet(m, [(-.151, .124, .13), (-.146, .131, .137), (-.112, .135, .141), (-.107, .13, .136)], OCTAGON, .004, 'white', a)
    facet(m, [(-.178, .108, .114), (-.173, .119, .125), (-.15, .126, .132), (-.142, .12, .126)], OCTAGON, .004, 'trim', a)
    # A band on the forearm.
    facet(m, [(-.274, .098, .102), (-.27, .103, .107), (-.226, .099, .103), (-.222, .093, .097)], OCTAGON, .004, 'dark', a)
    facet(m, [(-.262, .1, .104), (-.259, .106, .11), (-.24, .1045, .1085), (-.237, .098, .102)], OCTAGON, .003, 'trim', a)


def stripe(m, s):
    """Down the outside of the trousers, from the joint into the boot."""
    for half, up, mat in ((.05, .005, 'main'), (.018, .009, 'trim')):
        rows = [
            [Vector((s * (.118 + w + d), y, z)) for d, z in ((-.02, -half), (up, -half), (up, half), (-.02, half))]
            for y, w in ((.27, .09), (.47, .074), (.545, .075))
        ]
        skin(m, rows, mat, bevel=.003, seg=1)


def ball():
    m=Mesh()
    a=rot('X',90)
    def size(t):
        return .129*(max(0,1-abs(t/.216)**1.72))**.64
    profile=[(size(i*.009),i*.009) for i in range(-24,25)]
    m.tint=srgb(0xA23C15)
    m.lathe(profile,32,'hide',a)
    m.tint=srgb(0xFFF3D2)
    for s in (-1,1):
        m.lathe([(size(z*s)+.002,z*s) for z in (.124,.138,.15)[::s]],32,'hide',a)
    for i in range(-4,5):
        z=.019*i
        m.rod((-.032,size(z),z),(.032,size(z),z),.006,'hide')
    for i in range(-4,4):
        m.rod((0,size(.019*i)+.004,.019*i),(0,size(.019*(i+1))+.004,.019*(i+1)),.005,'hide')
    m.finish('pigskin',tinted=True,samples=24,reach=.05)


def posts():
    m=Mesh()
    m.tint=srgb(0xFFCA0B)
    m.rod((0,0,1.55),(0,2.3,1.55),.125,'goal')
    m.rod((0,2.3,1.55),(0,3.12,0),.129,'goal')
    m.rod((-2.85,3.12,0),(2.85,3.12,0),.12,'goal')
    for s in (-1,1):
        m.rod((s*2.82,3.07,0),(s*2.82,13.1,0),.087,'goal')
        m.ball(.09,'goal',at(s*2.82,13.1,0))
    m.tint=srgb(0x0B2144)
    m.cyl(.37,0,2.28,24,'goal',.096,at(0,0,1.55))
    m.tint=srgb(0xE2F6FF)
    for h in (.2,1.98):
        m.cyl(.376,h,h+.12,24,'goal',.016,at(0,0,1.55))
    m.finish('uprights',tinted=True,ground=True)
    m=Mesh()
    m.tint=srgb(0xFF6319)
    m.box(-.086,.086,0,.54,-.086,.086,'pylon',.018)
    m.tint=srgb(0xFFFCF1)
    m.box(-.09,.09,.39,.46,-.09,.09,'pylon',.007)
    m.finish('pylon',tinted=True)


def build():
    piece('shell', 'head', shell, 'own')
    piece('pads', 'torso', pads, 'own')
    for s,n in ((-1,'L'),(1,'R')):
        piece('sleeve'+n,'arm'+n,lambda m: sleeve(m, s), 'own')
        piece('stripe'+n,'leg'+n,lambda m: stripe(m, s), 'own')
    ball()
    posts()
