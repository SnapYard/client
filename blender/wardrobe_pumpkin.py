"""Pumpkin King. Carve the lantern in an unrolled strip of rind before wrapping it around the head."""
from math import cos, sin, pi, tau
from mathutils.geometry import delaunay_2d_cdt
from head_shapes import Vector, bmesh, sweep, at, rot, scale, soften, polar, jewel, facing, on_top, slim

R, H, Y = .314, .243, 1.414
SIDES = 100


def rind(x, h, depth=0):
    a = x / R
    v = h / H
    # Deep furrows by the stalk, shallower across the face.
    groove = (.5 - .5 * cos(10 * a)) ** 3
    cheek = max(0, 1 - (a / 1.1) ** 4) * (1 - v ** 2)
    r = (R - (.035 - .024 * cheek) * groove + .006 * cos(10 * a)) * max(0, 1 - v * v) ** .41
    r -= depth
    return r * sin(a), Y + h - .024 * v * abs(v) ** 19, -r * cos(a)


def cuts(d):
    """Clockwise contours. d runs from the outside edge to the much smaller window at the back of the cut."""
    eye = []
    for i in range(32):
        t = min(i, 32 - i) / 16
        y = .053 + .106 * t ** 1.7 - d * (.013 + .02 * t)
        if i > 16:
            y -= (.105 - .04 * d) * sin(pi * t) ** .76
        eye.append((.033 + .196 * t + d * (.02 - .05 * t), y))
    yield eye
    yield [(-x, h) for x, h in reversed(eye)]
    yield [(x * (1 - .43 * d), -.01 + h * (1 - .43 * d)) for x, h in
           [(-.035, -.021), (-.029, -.007), (0, .032), (.029, -.007), (.035, -.021), (0, -.016)]]
    grin = []
    for i in range(-20, 21):
        t = abs(i / 20)
        tooth = max(0, 1 - abs(t - .51) * 8)
        grin.append(((.263 - .034 * d) * i / 20, -.071 - .013 * d + (.086 - .012 * d) * t ** 2 - .034 * tooth))
    for i in range(19, -20, -1):
        t = abs(i / 20)
        grin.append(((.263 - .034 * d) * i / 20, -.168 + .018 * d + (.183 - .043 * d) * t ** 2.58))
    yield grin


def inside(x, y, loop):
    hit = False
    for (a, b), (c, d) in zip(loop, loop[1:] + loop[:1]):
        if (b > y) != (d > y) and x < (c - a) * (y - b) / (d - b) + a:
            hit = not hit
    return hit


def skin(m, grid, loops, depth=0):
    """Constrain the edges of the cuts, keeping the regular samples between them for smooth ribs."""
    b = bmesh.new()
    points, edges = [], []
    for loop in loops:
        start = len(points)
        points.extend(loop)
        edges.extend((start + i, start + (i + 1) % len(loop)) for i in range(len(loop)))

    def keep(x, y):
        # The glowing back fills exactly the part we cut out of the front.
        return any(inside(x, y, p) for p in loops) == bool(depth)

    points.extend((x, y) for x, y in grid if keep(x, y))
    verts, _, faces, *_ = delaunay_2d_cdt([Vector(p) for p in points], edges, [], 0, 1e-7)
    v = [b.verts.new(rind(p.x, p.y, depth)) for p in verts]
    for face in faces:
        center = sum((verts[i] for i in face), Vector((0, 0))) / len(face)
        if keep(*center):
            b.faces.new([v[i] for i in reversed(face)])
    if not depth:
        # Cap the two ends, then weld the seam at the back.
        end = max(p.y for p in verts)
        for sign in (-1, 1):
            ring = [v[i] for i, p in sorted(enumerate(verts), key=lambda ip: ip[1].x) if sign * p.y == end]
            pole = b.verts.new((0, Y + sign * .215, 0))
            for a, c in zip(ring, ring[1:]):
                b.faces.new([a, c, pole] if sign < 0 else [c, a, pole])
        bmesh.ops.remove_doubles(b, verts=b.verts[:], dist=.00001)
    m.add(b, 'glow' if depth else 'main')


def lantern(m):
    grid = [(R * (tau * i / SIDES - pi), H * sin(pi * j / 28))
            for i in range(SIDES + 1) for j in range(-13, 14)]
    openings, windows = list(cuts(0)), list(cuts(1))
    skin(m, grid, openings)
    # The rolled lip catches the light. The walls beyond it stay dark even if the player re-dyes the rind.
    lip, well, ember = bmesh.new(), bmesh.new(), bmesh.new()
    for outer, inner in zip(openings, windows):
        for b, steps in ((lip, [(0, 0), (.14, .0006), (.25, .0035)]),
                         (well, [(.25, .0035), (.52, .013), (.81, .018)]),
                         (ember, [(.81, .018), (1, .021)])):
            prior = None
            for d, depth in steps:
                ring = [b.verts.new(rind(x + (u - x) * d, y + (v - y) * d, depth))
                        for (x, y), (u, v) in zip(outer, inner)]
                if prior:
                    for i in range(len(ring)):
                        b.faces.new([prior[i - 1], prior[i], ring[i], ring[i - 1]])
                prior = ring
    m.add(lip)
    m.add(well, 'dark')
    m.add(ember, 'amber')
    skin(m, grid, windows, .021)


def coronet(m):
    """A little crown leaning on the stalk, with the player's vine color in its stones."""
    M = at(0, 1.613, 0) @ rot('Z', 4)
    b = bmesh.new()
    count, n = 7, 56
    low, high = [], []
    for i in range(n):
        a = i * 360 / n
        tip = (1 - abs((i * count / n + .5) % 1 - .5) * 2) ** 1.4
        low.append(b.verts.new(polar(.112, 0, a)))
        high.append(b.verts.new(polar(.121 + .022 * tip, .054 + .056 * tip, a)))
    for i in range(n):
        b.faces.new([low[i - 1], low[i], high[i], high[i - 1]])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    bmesh.ops.solidify(b, geom=b.faces[:], thickness=.006)
    soften(b, .002, 1)
    m.add(b, 'gold', M)
    m.torus(.118, .008, 42, 7, 'gold', M @ at(0, .018, 0))
    for i in range(count):
        a = i * 360 / count
        m.ball(.012, 'gold', M @ facing(.143, .11, a), seg=8, rings=4)
        jewel(m, .017, 'trim', M @ facing(.124, .049, a) @ scale(.8, 1, 1.3), seg=4)


def pumpkin(m):
    slim(m, .982)
    lantern(m)
    with on_top(m, 1.613, 1.22):
        coronet(m)
    sweep(m, [(0, 1.607, 0), (0, 1.657, 0), (-.024, 1.736, .008), (-.071, 1.77, .013)],
          [.068, .042, .032, .038], 12, 'wood', n=4)
    sweep(m, [(-.016, 1.713, .006), (.029, 1.743, .01), (.085, 1.768, .008),
              (.137, 1.76, -.005), (.151, 1.732, -.01), (.139, 1.715, -.01), (.122, 1.723, -.01),
              (.128, 1.736, -.01)], [.014, .011, .007, .0025], 8, 'trim', n=4)
