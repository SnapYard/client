"""What rises over the citadel of the forged flagship, and what hangs beside it: the armored bridge, the mast, the boats and the anchor cranes.
The solid shapes are in src/core/catalog/ironclad-dress.ts.
"""
from parts_barque_dress import cloth
from parts_ironclad_hull import flame
from parts_ironclad_shapes import *

FLOOR = 8 * PLATE


def between(a, b):
    """A matrix in the middle of a straight run in plan, x along it, y up and z away from the origin's side, and half its length."""
    a, b = Vector((a[0], 0, a[1])), Vector((b[0], 0, b[1]))
    x = (b - a).normalized()
    out = Vector((x.z, 0, -x.x))
    if out.dot(a + b - Vector((0, 0, -.6))) < 0:
        out = -out
    X_ = Vector((0, 1, 0)).cross(out)
    return Matrix.Translation((a + b) / 2) @ Matrix((X_, Vector((0, 1, 0)), out)).transposed().to_4x4(), (b - a).length / 2


def around(half):
    """The runs of an outline that is the same on both sides, from half of its corners in studs, the last of them at the front."""
    p = [(x * STUD, z * STUD) for x, z in half]
    q = [(-x, z) for x, z in reversed(p)]
    pts = p + (q[1:] if abs(p[-1][0]) < 1e-6 else q)
    return list(zip(pts, pts[1:]))


def plan(m, half, y0, y1, mat, D, cut=.012):
    pts = [(x * STUD, z * STUD) for x, z in half]
    pts += [(-x, z) for x, z in reversed(pts) if x > 1e-6]
    m.prism([(z, -x) for x, z in reversed(pts)], y0, y1, mat, cut if D else 0, seg=1, matrix=rot('Z', 90))


DRUM = [(3.3, 1.46), (3.62, .7), (3.62, -1.3), (2.95, -2.5), (1.62, -3.3)]
BRIDGE = [(3.7, 1.49), (4.92, .7), (4.92, -1.9), (3.3, -3.6), (1.6, -4.42)]
BREAST = [(4.82, .62), (4.82, -1.86), (3.24, -3.52), (1.57, -4.33)]


def ironclad_tower(m, d, D):
    # The conning tower: slabs of armor all around, a slit with fire behind it, and a hood over the slit.
    shrink = lambda k: [(x * k, z * k) for x, z in DRUM]
    plan(m, shrink(.93), .01, FLOOR - .08, 'ember', D, 0)
    runs = around(DRUM) + [((-3.3 * STUD, 1.46 * STUD), (3.3 * STUD, 1.46 * STUD))]
    for i, (a, b) in enumerate(runs):
        W, h = between(a, b)
        if i == len(runs) - 1:
            W = at(0, 0, 1.46 * STUD)
        flat(m, [(-h, 0), (h, 0), (h, .6), (-h, .6)], -.14, -.01, 'plastic', .016 if D else 0, W)
        flat(m, [(-h + .01, .76), (h - .01, .76), (h - .01, FLOOR - .1), (-h + .01, FLOOR - .1)], -.14, -.01, 'plastic', .014 if D else 0, W)
        flat(m, [(-h - .01, 0), (h + .01, 0), (h + .012, .13), (-h - .012, .13)], -.1, .035, 'iron', .014 if D else 0, W)
        # Sill and hood, in iron with a brass lip.
        flat(m, [(-h - .008, .56), (h + .008, .56), (h + .008, .615), (-h - .008, .615)], -.13, .026, 'gold', .01 if D else 0, W)
        m.prism([(-.13, .74), (.075, .74), (.075, .765), (-.0, .83), (-.13, .83)], -h - .02, h + .02, 'iron', .008 if D else 0, seg=1, matrix=W)
        if D:
            # The slit is parted by posts.
            n = max(1, round(2 * h / .34))
            for k in range(n + 1):
                x = mix(-h, h, k / n)
                m.box(max(-h, x - .035), min(h, x + .035), .6, .76, -.12, -.02, 'iron', .006, seg=1, matrix=W)
            heads = [W @ at(x, y, -.01) @ OUT['+z'] for x in [mix(-h + .06, h - .06, k / max(1, round(h / .13))) for k in range(max(1, round(h / .13)) + 1)] for y in (.19, .49)]
            rivets(m, heads, .017, .012, 'gold')
    # A plate over each corner.
    for x, z in DRUM[1:]:
        for s in (-1, 1):
            m.cyl(.055, .1, .57, 6, 'iron', .01 if D else 0, at(s * x * STUD, 0, z * STUD))
    # The doors at the back, on both sides of the steps.
    for s in (-1, 1):
        B = at(s * 2.35 * STUD, 0, 1.46 * STUD)
        flat(m, [(-.2, .14), (.2, .14), (.2, .9), (.14, .97), (-.14, .97), (-.2, .9)], -.04, .025, 'iron', .012 if D else 0, B)
        if D:
            for y in (.3, .78):
                m.box(s * .2 - .05, s * .2 + .02, y - .025, y + .025, .02, .045, 'gold', .005, seg=1, matrix=B)
            m.torus(.06, .011, 14, 5, 'gold', B @ at(0, .52, .045) @ OUT['+z'])
    # The floor of the bridge, whose wings stand out on brackets.
    plan(m, BRIDGE, FLOOR - .1, FLOOR, 'plastic', D)
    plan(m, [(x + .05 if x > 4 else x + .03, z - .04 if z < 0 else z) for x, z in BRIDGE], FLOOR - .075, FLOOR - .03, 'gold', D, .006)
    for s in (-1, 1):
        for z in (-1.2, .1):
            rail(m, [Vector((s * 3.6 * STUD, .6, z * STUD)), Vector((s * 3.95 * STUD, .82, z * STUD)), Vector((s * 4.75 * STUD, FLOOR - .1, z * STUD))], .06, [.12, .1, .06], 'iron', across=(0, 0, 1), cut=.01)

    def ends(x):
        # Boards stop where the floor narrows, before and abaft.
        k = x / STUD
        front = line([(0, -4.2), (1.5, -4.2), (3.2, -3.4), (4.75, -1.8)], k)
        back = line([(0, 1.4), (3.6, 1.4), (4.75, .65)], k)
        return front * STUD, back * STUD
    planks(m, -4.7 * STUD, 4.7 * STUD, -4.3 * STUD, 1.42 * STUD, D, y=FLOOR, ends=ends)
    # The breastwork: armor as high as the hip, and a brass rail over it.
    for a, b in around(BREAST):
        W, h = between(a, b)
        flat(m, [(-h, FLOOR), (h, FLOOR), (h, FLOOR + .56), (-h, FLOOR + .56)], -.045, .0, 'plastic', .012 if D else 0, W)
        flat(m, [(-h - .004, FLOOR + .53), (h + .004, FLOOR + .53), (h + .004, FLOOR + .59), (-h - .004, FLOOR + .59)], -.07, .024, 'gold', .01 if D else 0, W)
        flat(m, [(-h, FLOOR), (h, FLOOR), (h, FLOOR + .08), (-h, FLOOR + .08)], -.03, .018, 'iron', .008 if D else 0, W)
        k = max(1, round(2 * h / .5))
        for i in range(k):
            x0, x1 = mix(-h, h, i / k) + .05, mix(-h, h, (i + 1) / k) - .05
            ring(m, [(x0, FLOOR + .12), (x1, FLOOR + .12), (x1, FLOOR + .49), (x0, FLOOR + .49)], [(x0 + .035, FLOOR + .155), (x1 - .035, FLOOR + .155), (x1 - .035, FLOOR + .455), (x0 + .035, FLOOR + .455)], -.01, .016, 'iron', W, .005 if D else 0)
            if D:
                rivets(m, [W @ at(x, y, .016) @ OUT['+z'] for x in (x0 + .018, x1 - .018) for y in (FLOOR + .14, FLOOR + .3, FLOOR + .47)], .01, .008, 'gold', 4)
    top = FLOOR + .84
    path = [(3.55, 1.42), (4.78, .62), *BREAST[1:]]
    ring_ = [Vector((x * STUD, top, z * STUD)) for x, z in path] + [Vector((-x * STUD, top, z * STUD)) for x, z in reversed(path)]
    tuber(m, [Vector((1.75 * STUD, top, 1.42 * STUD))] + ring_ + [Vector((-1.75 * STUD, top, 1.42 * STUD))], .024, 'gold', 7 if D else 4)
    low = [q - Vector((0, .42, 0)) for q in ring_[:2]]
    for s in (-1, 1):
        tuber(m, [Vector((s * 1.75 * STUD, top - .42, 1.42 * STUD))] + [Vector((q.x * s, q.y, q.z)) for q in low], .014, 'gold', 5 if D else 3)
        posts = [(1.75, 1.42, 0), (2.65, 1.42, 0), (3.55, 1.42, 0), (4.78, .62, 0)] + [(mix(p[0], q[0], f), mix(p[1], q[1], f), .56) for p, q in zip(BREAST, BREAST[1:]) for f in (.5, 1)]
        for x, z, y in posts:
            T = at(s * x * STUD, FLOOR + y, z * STUD)
            m.cyl(.016, 0, .84 - y, 7 if D else 4, 'gold', 0, T)
            m.ball(.036, 'gold', T @ at(0, .845 - y, 0), 8 if D else 5, 5 if D else 3)
    # The badge of the forge at the front.
    F = at(0, FLOOR + .3, -4.33 * STUD - .012) @ rot('Y', 180)
    m.cyl(.2, -.01, .02, 24 if D else 10, 'gold', .008 if D else 0, F @ OUT['+z'])
    m.cyl(.16, .01, .03, 24 if D else 10, 'iron', .005 if D else 0, F @ OUT['+z'])
    flame(m, F @ at(0, .01, .03), .135, D)
    # Steps up from the roof.
    for i, k in enumerate((6, 4, 2)):
        z, y = (1.5 + i) * STUD, k * PLATE
        m.box(-1.5 * STUD, 1.5 * STUD, y - .06, y, z, z + STUD, 'iron', .01 if D else 0, seg=1)
        m.box(-1.5 * STUD, 1.5 * STUD, y - .045, y + .005, z + STUD - .03, z + STUD + .004, 'gold', .005 if D else 0, seg=1)
        for j in range(5 if D else 0):
            m.box(-.44, .44, y, y + .008, z + .04 + j * .055, z + .065 + j * .055, 'dark', 0)
    for s in (-1, 1):
        x = s * 1.5 * STUD
        m.prism([(1.5 * STUD, .0), (4.45 * STUD, 0), (4.45 * STUD, .2), (1.5 * STUD, FLOOR - .1)], x - .02, x + .02, 'plastic', .008 if D else 0, seg=1)
        tuber(m, [(x, FLOOR + .8, 1.5 * STUD), (x, FLOOR + .74, 1.7 * STUD), (x, .28 + .72, 4.1 * STUD), (x, .8, 4.42 * STUD), (x, .15, 4.42 * STUD)], .02, 'gold', 7 if D else 4)
    # Binnacle, engine telegraph and speaking tube.
    n = 14 if D else 7
    B = at(0, FLOOR, -3.35 * STUD)
    m.lathe([(.13, 0), (.13, .04), (.085, .07), (.07, .3), (.075, .44), (.12, .5)], n, 'timber', B)
    m.lathe([(.12, .49), (.14, .51), (.14, .56), (.115, .6), (.1, .66), (.05, .71), (0, .72)], n, 'gold', B)
    m.box(-.05, .05, .57, .64, .1, .125, 'ember', 0, matrix=B @ rot('X', -10))
    for s in (-1, 1):
        m.ball(.05, 'iron', B @ at(s * .18, .5, 0), 10 if D else 6, 6 if D else 4)
        m.rod(B @ Vector((s * .08, .5, 0)), B @ Vector((s * .15, .5, 0)), .016, 'gold', 6)
    T = at(1.72 * STUD, FLOOR, -2.3 * STUD)
    m.lathe([(.11, 0), (.11, .03), (.045, .07), (.035, .55), (.05, .6)], n, 'gold', T)
    K = T @ at(0, .72, 0) @ rot('Z', 90) @ at(0, -.05, 0)
    m.cyl(.14, 0, .1, 18 if D else 8, 'gold', .012 if D else 0, K)
    m.cyl(.11, .095, .106, 18 if D else 8, 'panel', 0, K)
    m.cyl(.11, -.006, .004, 18 if D else 8, 'panel', 0, K)
    m.rod(T @ Vector((0, .72, 0)), T @ Vector((-.0, .93, -.1)), .014, 'brake', 6)
    m.ball(.028, 'timber', T @ at(0, .94, -.105), 8 if D else 5, 5 if D else 3)
    P = at(-1.72 * STUD, FLOOR, -2.3 * STUD)
    for x in (-.07, .07):
        tuber(m, [P @ Vector((x, 0, 0)), P @ Vector((x, .6, 0)), P @ Vector((x, .72, .05)), P @ Vector((x, .76, .13))], [.022, .022, .026, .055], 'gold', 8 if D else 4)
    # A searchlight on each wing.
    for s in (-1, 1):
        L = at(s * 4.05 * STUD, FLOOR, -1.15 * STUD) @ rot('Y', -s * 9)
        m.lathe([(.14, 0), (.14, .04), (.06, .08), (.05, .6), (.1, .64), (.1, .67), (0, .67)], n, 'iron', L)
        for q in (-1, 1):
            rail(m, [L @ Vector((q * .06, .66, 0)), L @ Vector((q * .235, .7, 0)), L @ Vector((q * .245, .92, 0))], .05, .025, 'gold', across=(0, 0, 1), cut=.005)
        H = L @ at(0, .92, 0) @ rot('X', -86)
        k = 22 if D else 9
        m.lathe([(0, -.19), (.09, -.18), (.16, -.12), (.2, 0), (.205, .13)], k, 'plastic', H)
        m.lathe([(.19, .1), (.228, .11), (.228, .185), (.19, .195), (.185, .15)], k, 'gold', H)
        m.lathe([(.19, .15), (.1, .175), (0, .18)], k, 'glow', H)
        if D:
            for q in (-.07, .07):
                m.box(q - .006, q + .006, .17, .186, -.175, .175, 'iron', 0, matrix=H)
            m.lathe([(.198, -.02), (.21, -.01), (.21, .03), (.2, .04)], k, 'gold', H)
    studs(m, d, 9 if D else 5)


# ---- the mast
def ironclad_mast(m, d, D):
    """Two legs that stand apart, so that the captain can be seen between them, and carry a round fighting top, a topmast and a yard."""
    n = 14 if D else 6
    JOIN, TOP, YARD, HEAD = 3.82, 3.9, 5.35, 6.27
    P = -.245
    c = lambda y: P + .03 * (y - JOIN)  # it rakes a little
    for s in (-1, 1):
        m.box(s * 3.5 * STUD - .17, s * 3.5 * STUD + .17, 0, .09, -.172, .172, 'iron', .012 if D else 0, seg=1)
        foot, neck = Vector((s * 3.4 * STUD, .06, 0)), Vector((s * .11, JOIN, P))
        tuber(m, [foot, foot.lerp(neck, .5), neck], [.128, .112, .092], 'plastic', n)
        for f in (.03, .33, .66, .97):
            q = foot.lerp(neck, f)
            u = (neck - foot).normalized() * .035
            m.rod(q - u, q + u, .15 - .036 * f, 'gold', n)
        if D:
            rivets(m, [at(s * 3.5 * STUD + x, .09, z) for x in (-.145, .145) for z in (-.145, .145)], .02, .014, 'gold', domed=True)
            # Rungs up one of them.
            for i in range(14):
                q = foot.lerp(neck, .1 + i * .06)
                m.rod(q + Vector((-.17, 0, .04)), q + Vector((.17, 0, .04)), .013, 'gold', 5)
    # The fighting top: a round tub of plates on a flared foot, with slits that glow.
    T = at(0, TOP, P)
    k = 28 if D else 12
    m.lathe([(.15, -.2), (.19, -.14), (.35, -.03), (.44, .0), (.44, .03), (0, .03)], k, 'iron', T)
    m.lathe([(.435, -.01), (.465, .0), (.465, .045), (.435, .055)], k, 'gold', T)
    m.lathe([(.43, .05), (.452, .36), (.415, .36), (.395, .04)], k, 'plastic', T)
    m.lathe([(.445, .34), (.475, .35), (.475, .39), (.4, .4), (.395, .34)], k, 'gold', T)
    for i in range(8):
        R = T @ rot('Y', i * 45 + 22.5)
        m.box(.43, .456, .17, .23, -.1, .1, 'ember', 0, matrix=R)
        if D:
            m.box(.43, .472, .235, .26, -.12, .12, 'iron', .006, seg=1, matrix=R)
            m.box(.42, .458, .06, .34, -.02, .02, 'iron', .006, seg=1, matrix=T @ rot('Y', i * 45))
            rivets(m, [T @ rot('Y', i * 45) @ at(.458, y, 0) @ OUT['+x'] for y in (.11, .29)], .013, .01, 'gold', 4)
    # Lower mast, doubling and topmast.
    tuber(m, [(0, y, c(y)) for y in (JOIN - .1, 4.4, 5.05)], [.12, .11, .1], 'plastic', n)
    tuber(m, [(0, y, c(y) - .0) for y in (4.9, YARD, 5.9, HEAD)], [.074, .066, .054, .04], 'iron', n)
    for y, r in ((4.36, .135), (4.75, .127), (5.04, .122), (5.27, .09), (5.75, .076)):
        m.lathe([(r - .02, y - .03), (r, y - .022), (r, y + .022), (r - .02, y + .03)], n, 'gold', at(0, 0, c(y)))
    m.lathe([(.1, 5.0), (.2, 5.03), (.2, 5.06), (.07, 5.08)], n, 'iron', at(0, 0, c(5.03)))
    # The masthead lamp, under a brass truck.
    L = at(0, HEAD, c(HEAD))
    m.lathe([(.03, -.04), (.085, -.01), (.085, .02), (.05, .03)], n, 'gold', L)
    m.lathe([(.055, .02), (.075, .06), (.07, .12), (.05, .15)], n, 'glow', L)
    m.lathe([(.09, .14), (.07, .18), (.025, .21), (.02, .25), (.0, .27)], n, 'gold', L)
    # The yard, with its lifts and halyards.
    z = c(YARD) - .07
    w = 1.33
    tuber(m, [(-w, YARD + .03, z), (-w * .5, YARD, z), (0, YARD - .01, z), (w * .5, YARD, z), (w, YARD + .03, z)], [.028, .046, .056, .046, .028], 'timber', 8 if D else 4)
    for s in (-1, 1):
        m.ball(.042, 'gold', at(s * w, YARD + .03, z), 8 if D else 5, 5 if D else 3)
        m.rod((s * w * .94, YARD + .04, z), (0, 5.92, c(5.9)), .007, 'dark', 4)
        # Shrouds from the head of the mast to the edges of the roof.
        for q in (-.42, .42):
            m.rod((s * .03, 5.02, c(5.0)), (s * 3.78 * STUD, .03, q), .009, 'dark', 4)
        m.cyl(.03, 0, .1, 6, 'gold', 0, at(s * 3.78 * STUD, 0, .42))
        m.cyl(.03, 0, .1, 6, 'gold', 0, at(s * 3.78 * STUD, 0, -.42))
        # Pennants on each halyard, one under another.
        for j, x in enumerate((1.12, .7)):
            a, b = Vector((s * x, YARD - .02, z + .02)), Vector((s * (.42 if j else .44), TOP + .4, P + (.02 if j else -.1)))
            m.rod(a, b, .006, 'dark', 4)
            for i, mat in enumerate(('flag', 'flag-spring', 'flag-soft') if j == 0 else ('flag-spring', 'flag')):
                q = a.lerp(b, .1 + i * .27)

                def pennant(u, v, q=q, i=i, j=j):
                    u = max(0, u)
                    return q.x + (.12 + u) * .035 * math.sin(u * 7 + i * 2 + j), q.y - .1 + (v - .5) * .21 * (1 - .82 * u) - .05 * u * u, q.z + .01 + .6 * u
                cloth(m, pennant, 8 if D else 3, 2 if D else 1, 0, 1, 0, 1, mat, thick=.01)


# ---- a ship's boat
def ironclad_boat(m, d, D):
    """A clinker boat that hangs in its davits, over the side deck and beside the funnels. The davits' feet are in line along the deck, and the boat hangs a little inboard."""
    X0, L = -.07, 1.36
    n = 14 if D else 6
    keel = lambda f: 1.88 + .05 * abs(f) ** 3
    top = lambda f: 2.33 + .15 * f * f
    half = lambda f: .335 * max(0, 1 - abs(f) ** 2.7) ** .75
    fs = [math.sin((i / n * 2 - 1) * math.pi / 2) for i in range(n + 1)]
    # Planks, each over the edge of the next one down.
    strakes = 5 if D else 2
    shape = lambda v: math.sin(min(1, v * 1.02) * math.pi / 2) ** .72
    for s in (-1, 1):
        for j in range(strakes):
            v0, v1 = j / strakes, (j + 1) / strakes
            rings = []
            for f in fs:
                p = lambda v, o: Vector((X0 + s * (.018 + half(f) * shape(v) + o), mix(keel(f), top(f), v), f * L))
                rings.append([p(v0, .012), p(v1, .0), p(v1, -.022), p(v0, -.012)])
            skin(m, rings, 'plastic' if j == strakes - 1 else 'timber')
        rail(m, [Vector((X0 + s * (.02 + half(f)), top(f) + .012, f * L)) for f in fs], .045, .03, 'gold', cut=.006)
    rail(m, [Vector((X0, keel(f) - .02 + (.3 * (abs(f) - .97) / .03 if abs(f) > .97 else 0), f * L)) for f in fs], .035, .06, 'iron', cut=.006)
    for f in (-1, 1):
        m.rod((X0, keel(1) - .03, f * (L + .01)), (X0, top(1) + .06, f * (L + .02)), .026, 'gold', 6)
    for z, y in ((-.72, 2.24), (0, 2.21), (.72, 2.24)):
        w = half(z / L) - .02
        m.box(X0 - w, X0 + w, y, y + .025, z - .08, z + .08, 'timber', .005 if D else 0, seg=1)
    if D:
        for s, z in ((-1, .2), (1, -.1), (-1, -.05)):
            m.rod((X0 + s * .12, 2.26, z - .85), (X0 + s * .09, 2.26, z + .75), .014, 'timber', 5)
    # Davits: stout at the foot, and round over the boat.
    for z in (-3 * STUD, 3 * STUD):
        m.box(-.15, .15, 0, .07, z - .16, z + .16, 'iron', .012 if D else 0, seg=1)
        m.lathe([(.1, .06), (.08, .14), (.065, .3)], 12 if D else 6, 'gold', at(0, 0, z))
        path = [(0, .1), (.03, .7), (.13, 1.35), (.27, 1.9), (.315, 2.25), (.28, 2.55), (.15, 2.74), (0, 2.76), (X0 - .02, 2.72)]
        tuber(m, [(x, y, z) for x, y in path], [.055, .055, .05, .046, .044, .04, .036, .032, .034], 'iron', 9 if D else 5)
        for x, y in ((.03, .7), (.27, 1.9)):
            m.ball(.066, 'gold', at(x, y, z), 9 if D else 5, 6 if D else 3)
        for q in (-.02, .02):
            m.rod((X0 + q, 2.7, z), (X0 + q, 2.42, z), .007, 'dark', 4)
        m.box(X0 - .03, X0 + .03, 2.6, 2.7, z - .02, z + .02, 'gold', .006 if D else 0, seg=1)
        m.box(X0 - .03, X0 + .03, 2.36, 2.45, z - .02, z + .02, 'gold', .006 if D else 0, seg=1)
        # A gripe holds the boat in.
        rail(m, [(X0 + sx * (.03 + half(z / L) * shape(v)), mix(keel(z / L), top(z / L), v) - .012, z) for sx, v in ((-1, 1), (-1, .55), (-1, .15), (1, .15), (1, .55), (1, 1))], .035, .014, 'dark', across=(0, 0, 1), cut=.003)
    if D:
        m.rod((.1, 1.2, -3 * STUD), (.1, 1.2, 3 * STUD), .01, 'dark', 4)


# ---- the anchor crane
def ironclad_crane(m, d, D):
    """A post with a curved jib, that lifts an anchor in over the bow. Its hook hangs forward of its foot."""
    z = 1.5 * STUD
    w = STUD / 2 - G
    n = 14 if D else 7
    m.box(-w * 2, w * 2, 0, .1, z - w, z + w, 'iron', .012 if D else 0, seg=1)
    if D:
        rivets(m, [at(x, .1, z + q) for x in (-.28, .28) for q in (-.11, .11)], .022, .014, 'gold', domed=True)
    m.lathe([(.14, .09), (.12, .14), (.08, .2), (.075, .5)], n, 'plastic', at(0, 0, z))
    for y in (.24, .47):
        m.lathe([(.078, y - .025), (.1, y - .015), (.1, y + .015), (.078, y + .025)], n, 'gold', at(0, 0, z))
    path = [(.45, z), (.8, z + .02), (1.08, z - .06), (1.28, z - .28), (1.33, z - .58), (1.27, z - .92)]
    rail(m, [(0, y, q) for y, q in path], [.09, .085, .08, .07, .06, .05], [.15, .14, .13, .12, .1, .08], 'plastic', across=(1, 0, 0), cut=.012)
    tuber(m, [(0, y + .075 * (1 if i > 1 else 0), q - (.08 if i < 2 else 0) + .02) for i, (y, q) in enumerate(path)][2:], .014, 'gold', 6 if D else 4)
    rail(m, [(0, .52, z - .06), (0, .86, z - .3), (0, 1.24, z - .52)], .035, .035, 'gold', cut=.006)
    # The winch on its back, the fall and the hook.
    W = at(0, .62, z + .12) @ rot('Z', 90)
    m.lathe([(.03, -.12), (.09, -.115), (.09, -.09), (.055, -.08), (.055, .08), (.09, .09), (.09, .115), (.03, .12)], n, 'iron', W)
    m.rod((.12, .62, z + .12), (.18, .62, z + .12), .014, 'gold', 6)
    m.rod((.17, .62, z + .12), (.17, .74, z + .17), .012, 'gold', 6)
    e = z - .9
    m.cyl(.06, -.03, .03, n, 'gold', .008 if D else 0, at(0, 1.24, e) @ rot('Z', 90))
    m.rod((0, 1.22, e - .055), (0, .86, e - .055), .008, 'dark', 4)
    m.box(-.035, .035, .76, .88, e - .1, e - .01, 'gold', .01 if D else 0, seg=1)
    c = Vector((0, .67, e - .055))
    tuber(m, [c + Vector((0, .1, 0)), c + Vector((0, .04, 0))] + [c + Vector((0, -.055 * math.sin(a), .055 * math.cos(a) - .055)) for a in (0, .8, 1.6, 2.4, 3.2, 3.9)], [.018, .02, .022, .024, .024, .022, .017, .008], 'iron', 7 if D else 4)
