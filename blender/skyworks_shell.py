"""The outside of the hall: its roof of lead with the slots that let the sun in, the east wall with its tall windows, the back, and the
round bay behind it. The front has a file of its own (skyworks_front.py)."""
from skyworks_kit import *

HALFWAY = 14  # strips on each side of the roof


def span(u0, u1, out=0, inward=False):
    """A frame on a strip of the vault between two places around it: x is the hall's z on the east side and -z on the west, y goes up the
    strip, z out of it. And half the strip's width."""
    (a, b), (p, q) = arc(u0, out), arc(u1, out)
    if abs(u0) < abs(u1): a, b, p, q = p, q, a, b  # from the foot to the crown
    up = Vector((p - a, q - b, 0)); half = up.length / 2; up.normalize()
    side = 1 if u0 + u1 > 0 else -1
    normal = Vector((up.y * side, -up.x * side, 0))  # outwards
    if normal.x * side < 0 and abs(normal.x) > 1e-6: normal = -normal
    if normal.y < 0 and abs(normal.x) < .5: normal = -normal
    if inward: normal = -normal
    right = up.cross(normal)
    M = Matrix((right, up, normal)).transposed().to_4x4(); M.translation = Vector(((a + p) / 2, (b + q) / 2, 0))
    return M, half, (1 if right.z > 0 else -1)


def strips(n=HALFWAY):
    """The strips around the whole vault, cut where the slots begin and end."""
    marks = sorted({i / n for i in range(n + 1)} | {1 - SLOT[1], 1 - SLOT[2]})
    marks = [m for i, m in enumerate(marks) if m in (1 - SLOT[1], 1 - SLOT[2], 0, 1) or min(abs(m - (1 - SLOT[1])), abs(m - (1 - SLOT[2]))) > .02]
    return [(-b, -a) for a, b in zip(marks, marks[1:])][::-1] + list(zip(marks, marks[1:]))


def in_slot(u0, u1): return (u0 + u1) / 2 > 0 and 1 - SLOT[2] < (u0 + u1) / 2 < 1 - SLOT[1]


def lengths(z0, z1, slotted):
    """A strip's length from z0 to z1 without its slots."""
    out = [(z0, z1)]
    if slotted:
        for k in SLOTS:
            a, b = MIDDLE(k) - SLOT[0], MIDDLE(k) + SLOT[0]
            out = [p for lo, hi in out for p in ((lo, min(hi, a)), (max(lo, b), hi)) if p[1] - p[0] > .02]
    return out


def lead(c):
    """Sheets of lead with standing seams, a gutter of copper at the foot, and the ridge."""
    z0, z1 = BACK + .2, .1
    for n, (u0, u1) in enumerate(strips()):
        T, h, s = span(u0, u1, THICK)
        slotted = in_slot(u0, u1)
        for lo, hi in lengths(z0, z1, slotted):
            if c.lod:
                a, b = sorted((s * lo, s * hi)); c.sheet(T, [(a, -h), (b, -h), (b, h), (a, h)], 0, ('lead', 'lead2')[n % 2]); continue
            m = max(1, round((hi - lo) / 1.3))
            for i in range(m):
                a, b = sorted((s * (lo + (hi - lo) * i / m), s * (lo + (hi - lo) * (i + 1) / m)))
                c.slab(T, a + .01, b - .01, -h, h, -.03, .03 + .02 * ((n + i) % 2), ('lead', 'lead2', 'lead', 'lead3')[(i * 3 + n * 5) % 4], .012)
                if i: c.slab(T, a - .04, a + .04, -h, h, 0, .14, 'lead2', .02)
    for s in (-1, 1):
        x, y = arc(s, THICK)
        c.bar([(s * (WALL + .12), y + .1, z0), (s * (WALL + .12), y + .1, z1)], .42, .34, 'copper', (1, 0, 0))
    x, y = arc(0, THICK)
    c.bar([(0, y + .1, z0), (0, y + .1, z1 - .2)], .8, .4, 'verdi2', (1, 0, 0)); 
    if not c.lod:
        for k in range(18): c.turned(at(0, y + .28, z0 + 1.5 + k * 3), [(.16, 0), (.05, .22), (.12, .42), (0, .62)], 8, 'brass')


def slots(c):
    """A frame of iron and brass around each opening, bars over it, and a ventilator's hood that stands open."""
    u0, u1 = 1 - SLOT[2], 1 - SLOT[1]
    T, h, s = span(u0, u1, THICK)
    I, hi, si = span(u0, u1, 0)
    for k in SLOTS:
        m = MIDDLE(k); a, b = m - SLOT[0], m + SLOT[0]; e, f = sorted((s * a, s * b))
        # The four sides through the roof, all pale so that they hand the light on.
        inn, out = [arc(u, -.02) for u in (u0, u1)], [arc(u, THICK) for u in (u0, u1)]
        for z, way in ((a, 1), (b, -1)): c.flat([(*inn[0], z), (*inn[1], z), (*out[1], z), (*out[0], z)], 'cream', (0, 0, way))
        mid = Vector(((inn[0][0] + inn[1][0]) / 2, (inn[0][1] + inn[1][1]) / 2, m))
        for i in (0, 1): c.flat([(*inn[i], a), (*inn[i], b), (*out[i], b), (*out[i], a)], 'cream', mid - Vector((*inn[i], m)))
        for p, q in ((e - .22, e), (f, f + .22)): c.slab(T, p, q, -h - .22, h + .22, -.05, .42, 'copper', .03)
        for p, q in ((-h - .22, -h), (h, h + .22)): c.slab(T, e, f, p, q, -.05, .42, 'copper', .03)
        for i in range(1, 6 if not c.lod else 3): x = e + (f - e) * i / (6 if not c.lod else 3); c.slab(T, x - .05, x + .05, -h, h, .1, .24, 'blue2', .01)
        c.slab(T, e, f, -.06, .06, .12, .28, 'blue2', .01)


def east_side(c):
    """The wall the morning falls on: stone in courses between buttresses, with a window in each of five bays."""
    T = at(WALL, 0, 0) @ rot('Y', 90)  # x is -z
    half, sill, spring, head = WINDOW
    top = SPRING + .5
    holes = [(-MIDDLE(k) - half, -MIDDLE(k) + half, sill, head) for k in WINDOWS]
    c.stones(T, 0, -BACK, GROUND + 1.1, top, holes, 1.7, .8)
    c.slab(T, 0, -BACK, GROUND - 1.2, GROUND + 1.1, -.1, .3, 'ash4', .05); c.slab(T, 0, -BACK, GROUND + 1.1, GROUND + 1.3, -.1, .38, 'step', .04)
    c.slab(T, 0, -BACK, top, top + .45, -.1, .4, 'step', .05)
    for k in range(0, 8):
        x = BAY * k + (.6 if k == 0 else 0)
        c.slab(T, x - .7, x + .7, GROUND - 1.2, GROUND + 3.4, 0, 1.1, 'ash2', .06); c.slab(T, x - .55, x + .55, GROUND + 3.4, top, 0, .7, 'ash', .05)
        c.relief(T, [(x - .7, GROUND + 3.4), (x + .7, GROUND + 3.4), (x + .55, GROUND + 4.1), (x - .55, GROUND + 4.1)], .92, 'step', .03)
    for k in WINDOWS:
        x = -MIDDLE(k)
        rounded(c, T, x, .02, 'ash2', 1)
        jambs(c, T, x, 1.36, 'ash3')
        frame(c, T, x, -.55); frame(c, T @ at(x, 0, -.56) @ rot('Y', 180), 0, 0)
        n = 11
        for i in range(n):
            a, b = (math.pi * (i + e) / n for e in (.02, .98)); q = 1.24 if i % 2 == 0 else 1.16
            c.relief(T, [(x + half * r * math.cos(t), spring + (head - spring) * r * math.sin(t)) for r, t in ((1, a), (q, a), (q, b), (1, b), (1, (a + b) / 2))], .2, 'step' if i % 2 == 0 else 'ash4', .02, -.1)
        c.slab(T, x - half - .4, x + half + .4, sill - .3, sill, -.3, .45, 'step', .04)


def rounded(c, T, x, z, col, way):
    """The stone between a window's round head and the square hole that was left for it."""
    half, sill, spring, head = WINDOW
    n = 12 if not c.lod else 6
    p = [(x + half * math.cos(math.pi * i / n), spring + (head - spring) * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for (a, u), (b, v) in zip(p, p[1:]): c.sheet(T, [(b, v), (a, u), (a, head), (b, head)], z, col)


def jambs(c, T, x, deep, col):
    """The sides of a window through the wall, from the face at 0 inwards."""
    half, sill, spring, head = WINDOW
    n = 12 if not c.lod else 6
    pts = [(x + half, sill)] + [(x + half * math.cos(math.pi * i / n), spring + (head - spring) * math.sin(math.pi * i / n)) for i in range(n + 1)] + [(x - half, sill)]
    mid = Vector((x, (sill + spring) / 2, 0))
    for (a, u), (b, v) in zip(pts, pts[1:] + pts[:1]):
        way = mid - Vector(((a + b) / 2, (u + v) / 2, 0))
        c.flat([T @ Vector(q) for q in ((a, u, 0), (b, v, 0), (b, v, -deep), (a, u, -deep))], col, T.to_3x3() @ way)


def frame(c, T, x, z):
    """A window's iron: bars up and across, and rays in its head. There is no glass in it: the wind may come in."""
    half, sill, spring, head = WINDOW
    for u in (-.5, 0, .5) if not c.lod else (0,): c.slab(T, x + u * half - .05, x + u * half + .05, sill, spring, z, z + .12, 'blue', .012)
    for i in range(1, 4 if not c.lod else 2): y = sill + (spring - sill) * i / 4; c.slab(T, x - half, x + half, y - .035, y + .035, z + .01, z + .1, 'blue', .01)
    c.slab(T, x - half, x + half, spring - .08, spring + .08, z, z + .16, 'blue2', .015)
    high = head - spring
    if c.lod: return
    for k in range(1, 6):
        t = math.pi * k / 6
        c.ribbon(T, [(x + .5 * math.cos(t), spring + .35 * math.sin(t)), (x + half * math.cos(t), spring + high * math.sin(t))], .08, z + .1, 'blue', z)
    c.ribbon(T, [(x + .55 * math.cos(math.pi * i / 10), spring + .4 * math.sin(math.pi * i / 10)) for i in range(11)], .14, z + .14, 'brass', z)


def west_side(c):
    """Rock stands before it. It is here to keep the light out."""
    T = at(-WALL, 0, 0) @ rot('Y', -90)
    c.sheet(T, [(BACK, GROUND - 1), (0, GROUND - 1), (0, SPRING + 1), (BACK, SPRING + 1)], 0, 'ash4')


def bay_outside(c):
    """The round end: a drum of stone, a ring of brass, and a dome of copper with a great slot toward the sun."""
    r = APSE[0] + APSE_WALL
    pts = apse(18 if not c.lod else 8, r)
    for (a, p), (b, q) in zip(pts, pts[1:]):
        A, B = Vector((a, 0, p)), Vector((b, 0, q)); mid = (A + B) / 2
        d = (B - A); long = d.length; d.normalize()
        T = Matrix((d, Vector((0, 1, 0)), d.cross(Vector((0, 1, 0))))).transposed().to_4x4(); T.translation = mid
        if (T.to_3x3() @ Vector((0, 0, 1))).dot(mid - Vector((0, 0, APSE[1]))) < 0: T = T @ rot('Y', 180)
        c.stones(T, -long / 2, long / 2, GROUND - 1, APSE_SPRING + .4, (), 1.7, .8)
        c.slab(T, -long / 2 - .03, long / 2 + .03, APSE_SPRING + .4, APSE_SPRING + .95, -.4, .42, 'step', .05)
    shellof(c, 1.4, 'verdi', True)


def shellof(c, out, col, outside):
    """The bay's roof as a net over x and z, seen from outside or from inside, with its slot left open."""
    r = APSE[0] + out
    n = 26 if not c.lod else 12
    hole = bay_hole()
    rows = []
    # Round the back it is half a dome; before that a barrel. Both have the same ribs: a from the east side over the top.
    for j in range(n // 2 + 1):  # over the barrel, from the front to the round end's middle
        z = BACK + (APSE[1] - BACK) * j / (n // 2); rows.append([(r * math.cos(math.pi * i / n), z) for i in range(n + 1)])
    def put(quad, k):
        p = [Vector((x, dome(x, z, out), z)) for x, z in quad]
        mid = sum(p, Vector()) / len(p)
        way = mid - Vector((0, APSE_SPRING - 2, min(BACK, max(APSE[1], mid.z))))
        uniq = [q for i, q in enumerate(p) if (q - p[i - 1]).length > 1e-4]
        if len(uniq) > 2: c.flat(uniq, col if k % 2 else {'verdi': 'verdi2', 'night': 'night2'}.get(col, col), way if outside else -way)
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            quad = (a[i], a[i + 1], b[i + 1], b[i])
            for part_ in cut_out(quad, hole): put(part_, i)
    m = n
    for i in range(m):
        for j in range(n // 2):
            t0, t1 = math.pi * i / m, math.pi * (i + 1) / m
            q0, q1 = (r * math.sin(math.pi / 2 * (1 - (j + e) / (n // 2))) for e in (0, 1))
            quad = [(q * math.cos(t), APSE[1] - q * math.sin(t)) for q, t in ((q0, t0), (q0, t1), (q1, t1), (q1, t0))]
            for part_ in cut_out(quad, hole): put(part_, i)


def bay_hole():
    """The slot as seen from above: an oblong around the place the sun comes in by, on both skins of the roof."""
    x, _, z = bay_slot()
    return x - 2.1, x + 2.1, max(z - 2.0, APSE[1] - 1), min(BACK - .6, z + 2.0)


def cut_out(quad, hole):
    """A piece of the net around the slot: the four parts of it that lie to its sides."""
    x0, x1, z0, z1 = hole

    def clip(poly, axis, at_, keep):
        out = []
        for i, p in enumerate(poly):
            q = poly[(i + 1) % len(poly)]
            a, b = (p[axis] - at_) * keep, (q[axis] - at_) * keep
            if a >= 0: out.append(p)
            if a * b < 0: t = a / (a - b); out.append(tuple(p[k] + (q[k] - p[k]) * t for k in (0, 1)))
        return out if len(out) > 2 else []
    xs, zs = [p[0] for p in quad], [p[1] for p in quad]
    if max(xs) <= x0 or min(xs) >= x1 or max(zs) <= z0 or min(zs) >= z1: return [quad]
    out = [clip(quad, 0, x0, -1), clip(quad, 0, x1, 1)]
    mid = clip(clip(quad, 0, x0, 1), 0, x1, -1)
    if mid: out += [clip(mid, 1, z0, -1), clip(mid, 1, z1, 1)]
    return [p for p in out if len(p) > 2]


def bay_eye(c):
    """The slot's sides through the roof, a rim of brass on it, and its bars."""
    x0, x1, z0, z1 = bay_hole()
    ring = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
    n = 4
    for (a, p), (b, q) in zip(ring, ring[1:] + ring[:1]):
        for i in range(n):
            (u, v), (s, t) = ((a + (b - a) * (i + e) / n, p + (q - p) * (i + e) / n) for e in (0, 1))
            c.flat([(u, dome(u, v), v), (s, dome(s, t), t), (s, dome(s, t, 1.4) + .1, t), (u, dome(u, v, 1.4) + .1, v)], 'cream', ((x0 + x1) / 2 - (a + b) / 2, 0, (z0 + z1) / 2 - (p + q) / 2))
        line = [(a + (b - a) * i / n, dome(a + (b - a) * i / n, p + (q - p) * i / n, 1.4) + .12, p + (q - p) * i / n) for i in range(n + 1)]
        c.bar(line, .4, .4, 'brass', (0, 0, 1) if p == q else (1, 0, 0))
    for i in range(1, 4):
        x = x0 + (x1 - x0) * i / 4
        c.bar([(x, dome(x, z, 1.1), z) for z in (z0, (z0 + z1) / 2, z1)], .1, .14, 'blue2', (1, 0, 0))


def shell(c):
    lead(c); slots(c); east_side(c); west_side(c); bay_outside(c); bay_eye(c)
    # The wall between the hall and the bay, where it stands over both roofs: a parapet on the hall's end, and stone toward the bay.
    pts, inner = [arc(1 - 2 * i / 24, THICK + .5) for i in range(25)], [arc(1 - 2 * i / 24, THICK - .1) for i in range(25)]
    low = OPENING[1] + .3
    for (a, p), (b, q), (u, v), (x, y) in zip(pts, pts[1:], inner, inner[1:]):
        c.flat([(a, p, BACK + .1), (b, q, BACK + .1), (b, q, SHUT + .6), (a, p, SHUT + .6)], 'step', ((a + b) / 2, 10, 0)); c.flat([(a, p, SHUT + .6), (b, q, SHUT + .6), (x, y, SHUT + .6), (u, v, SHUT + .6)], 'ash3', (0, 0, 1))
        if min(p, q) > low: c.flat([(a, p, BACK + .1), (b, q, BACK + .1), (b, low, BACK + .1), (a, low, BACK + .1)], 'ash2', (0, 0, -1))
