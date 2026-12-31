"""The bay behind the shutter, where the reward stands: a round room of night blue under a sky of brass stars, open where the sun comes
in, with a turntable. And the shutter itself, which is a door."""
from skyworks_kit import *
from skyworks_shell import shellof
from skyworks_rigs import on_shutter
from skyworks_rock import hash2

R, CZ, BACKMOST = APSE


def wallpiece(a, b):
    """A frame on a piece of the wall from one corner to the next, facing in, and half its length."""
    A, B = Vector((a[0], 0, a[1])), Vector((b[0], 0, b[1])); mid = (A + B) / 2
    way = Vector((0, 0, max(CZ, min(BACK, mid.z)))) - mid; way.y = 0
    right = Vector((0, 1, 0)).cross(way.normalized())
    M = Matrix((right, Vector((0, 1, 0)), way.normalized())).transposed().to_4x4(); M.translation = mid
    # The corner pieces are not square to the middle, so the frame is made from the piece itself.
    along = (B - A).normalized(); z = along.cross(Vector((0, 1, 0)))
    if z.dot(way) < 0: along, z = -along, -z
    M = Matrix((along, Vector((0, 1, 0)), z)).transposed().to_4x4(); M.translation = mid
    return M, (B - A).length / 2


def drum_wall(c):
    pts = apse(18 if not c.lod else 8)
    side = (CZ - BACK) / 2
    pts = [pts[0], (R, BACK + side)] + pts[1:-1] + [(-R, BACK + side), pts[-1]]
    top = APSE_SPRING
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        T, h = wallpiece(a, b)
        big = h > 2
        c.stones(T, -h, h, FLOOR + .35, FLOOR + 2.0, (), 1.0, .55, 0, ('slate', 'slate2', 'slate3', 'slate2')); c.slab(T, -h - .02, h + .02, FLOOR, FLOOR + .35, -.02, .16, 'night', .03); c.slab(T, -h - .02, h + .02, FLOOR + 2.0, FLOOR + 2.14, -.02, .2, 'brass', .02)
        n = 1 if not big else 2
        for k in range(n):
            x0, x1 = -h + 2 * h * k / n, -h + 2 * h * (k + 1) / n
            c.sheet(T, [(x0, FLOOR + 2.1), (x1, FLOOR + 2.1), (x1, top), (x0, top)], 0, 'night')
            if c.lod: continue
            c.slab(T, x0 + .22, x1 - .22, FLOOR + 2.45, top - .85, 0, .05, 'night2', .02)
            for p, q, r, s in ((x0 + .22, x1 - .22, FLOOR + 2.45, FLOOR + 2.5), (x0 + .22, x1 - .22, top - .9, top - .85), (x0 + .22, x0 + .27, FLOOR + 2.5, top - .9), (x1 - .27, x1 - .22, FLOOR + 2.5, top - .9)): c.slab(T, p, q, r, s, .05, .085, 'brass', .008)
            m = (x0 + x1) / 2
            if i % 2 == 0 and x1 - x0 > 1.5: c.kestrel(T @ at(m, FLOOR + 4.4, 0), .72, .06, thick=.9)
            elif x1 - x0 > 1.5: c.relief(T @ at(m, FLOOR + 4.45, 0), disc(.72, 24), .1, 'brass', .02, .05); c.rose(T @ at(m, FLOOR + 4.45, 0), .64, .1, points=8)
        # A cornice with lamps, and a rib up the dome at each corner.
        c.slab(T, -h - .05, h + .05, top - .5, top, -.02, .3, 'blue', .03); c.slab(T, -h - .06, h + .06, top, top + .12, -.02, .42, 'brass', .02); c.slab(T, -h - .06, h + .06, top - .56, top - .5, -.02, .34, 'brass', .01)
        if not c.lod: c.rivets(T, -h + .2, top - .25, h - .2, top - .25, .4, .3, .05, 'brass')
        for i in range(max(1, round(2 * h / .9)) if not c.lod else 0): u = -h + (i + .5) * 2 * h / max(1, round(2 * h / .9)); c.ball(T @ at(u, top + .2, .34), .085, 'glow', 8); c.turned(T @ at(u, top + .12, .34), [(.07, 0), (.05, .05)], 8, 'brass')
    for x, z in pts[1:-1]:
        d = Vector((-x, 0, max(CZ, min(BACK, z)) - z)).normalized() if z < CZ + .1 else Vector((-1 if x > 0 else 1, 0, 0))
        p = Vector((x, 0, z))
        q = d.cross(Vector((0, 1, 0)))
        c.bar([p + d * .12 + Vector((0, FLOOR, 0)), p + d * .12 + Vector((0, top, 0))], .34, .3, 'blue2', q)
        if not c.lod: c.bar([p + d * .3 + Vector((0, FLOOR + 2.2, 0)), p + d * .3 + Vector((0, top - .6, 0))], .1, .05, 'brass', q, 0)


def dome_ribs(c):
    """Ribs of brass that run together over the round end, hoops across them, and stars between."""
    n = 10 if not c.lod else 4
    lift = -.12
    for k in range(13):
        t = math.pi * k / 12
        pts = [(q * math.cos(t), CZ - q * math.sin(t)) for q in (R * math.sin(math.pi / 2 * (1 - j / n)) for j in range(n + 1))]
        line = [(x, dome(x, z) + lift, z) for x, z in pts]
        if any(inside(x, z) for x, z in pts): line = line[:next(i for i, (x, z) in enumerate(pts) if inside(x, z))]
        if len(line) > 1: c.bar(line, .22, .2, 'brass' if k % 2 == 0 else 'bronze2', Vector((math.sin(t), 0, math.cos(t))))
    for z in (BACK - .2, (BACK + CZ) / 2, CZ):
        line = [(R * math.cos(math.pi * i / 24), z) for i in range(25)]
        runs, now = [], []
        for x, w in line:
            if inside(x, w): runs.append(now); now = []
            else: now.append((x * .99, dome(x * .99, w) + lift, w))
        for run in runs + [now]:
            if len(run) > 1: c.bar(run, .34, .24, 'blue2', (0, 0, 1)); c.bar([(x * .985, y - .14, w) for x, y, w in run], .1, .05, 'brass', (0, 0, 1), 0)
    if c.lod: return
    stars = []
    for i in range(330):
        x, z = (hash2(i, 1) * 2 - 1) * R * .96, BACKMOST + .6 + hash2(i, 2) * (BACK - BACKMOST - 1.2)
        if math.hypot(x, min(0, z - CZ)) > R * .95 or inside(x, z, .5): continue
        stars.append((x, z, .05 + .13 * hash2(i, 3) ** 3))
    birds_ = (((-6.2, -66), (-5.0, -67.4), (-3.6, -68.4), (-2.4, -67.6), (-3.0, -70.6), (-1.6, -72.4)), ((2.6, -72.8), (4.2, -73.6), (5.8, -72.2), (7.4, -71.2), (5.2, -70.0)), ((-7.6, -60), (-6.0, -59.2), (-4.2, -60.6), (-2.6, -59.6), (-4.8, -62.6)))
    def frame(x, z, out=-.05):
        e = .05; P = lambda a, b: Vector((a, dome(a, b), b)); u = (P(x + e, z) - P(x - e, z)).normalized(); v = (P(x, z - e) - P(x, z + e)).normalized(); w = u.cross(v).normalized()
        if w.y > 0: w = -w; u = -u
        v = w.cross(u); M = Matrix((u, v, w)).transposed().to_4x4(); M.translation = P(x, z) + w * .05; return M
    def star(x, z, r):
        F = frame(x, z); m = 8 if r > .11 else 4
        c.relief(F, [(r * (1 if i % 2 == 0 else .36) * math.cos(i * math.pi / m), r * (1 if i % 2 == 0 else .36) * math.sin(i * math.pi / m)) for i in range(2 * m)], .035, 'star' if r > .09 else 'brass', 0, -.05)
    for s in stars: star(*s)
    for fig in birds_:
        for x, z in fig: star(x, z, .26)
        for (a, p), (b, q) in zip(fig, fig[1:]): line = [(a + (b - a) * f, p + (q - p) * f) for f in (.06, .35, .65, .94)]; c.bar([(x, dome(x, z) - .05, z) for x, z in line], .05, .03, 'brass', (0, 0, 1) if abs(b - a) > abs(q - p) else (1, 0, 0), 0)


def inside(x, z, more=.25):
    from skyworks_shell import bay_hole
    x0, x1, z0, z1 = bay_hole()
    return x0 - more < x < x1 + more and z0 - more < z < z1 + more


def bay_front(c):
    """The bay's side of the wall that the shutter stands in."""
    T = south(BACK)
    w, top = OPENING
    n = 24
    pts = [(x, dome(x, BACK)) for x in sorted([R * math.cos(math.pi * i / n) for i in range(n + 1)] + [-w, w], reverse=True)]
    for (a, p), (b, q) in zip(pts, pts[1:]):
        if (abs(a) + abs(b)) / 2 < w and max(p, q) > top: c.flat([(a, max(p, top), BACK), (b, max(q, top), BACK), (b, top, BACK), (a, top, BACK)], 'night', (0, 0, -1))
    for s in (-1, 1):
        side = [(s * abs(x), y) for x, y in pts if abs(x) > w and x > 0]
        c.flat([(s * w, FLOOR, BACK), (s * R, FLOOR, BACK)] + [(x, y, BACK) for x, y in side] + [(s * w, dome(w, BACK), BACK)], 'night', (0, 0, -1))
        c.slab(T, *sorted((s * w, s * (w + .6))), FLOOR, top + .6, -.02, .3, 'blue', .03); c.slab(T, *sorted((s * w, s * (w + .12))), FLOOR, top + .12, -.02, .38, 'brass', .01)
    c.slab(T, -w, w, top, top + .6, -.02, .3, 'blue', .03); c.slab(T, -w, w, top, top + .12, -.02, .38, 'brass', .01)


def over_the_door(c):
    """A kestrel over the way out, between two winds."""
    T = south(BACK - .03) @ at(0, OPENING[1] + 3.0, 0)
    c.relief(T, disc(1.9, 36), .08, 'brass', .03); c.relief(T, disc(1.72, 36), .1, 'blue', 0, .05); c.fan(T, 1.66, 0, 360, 40, 'night2', .1, .012, .7); c.kestrel(T @ at(0, -.1, 0), 2.6, .11, 'copper', 'brass', 'bronze2', 1.4)
    for s in (-1, 1): c.relief(T @ at(s * 5.2, -.9, 0), disc(.95, 28), .08, 'brass', .03); c.rose(T @ at(s * 5.2, -.9, 0), .84, .08, points=8)


def turntable(c):
    """Rings and boards about the middle, a rail around them, and wheels of brass under its edge: it looks as if it turned."""
    x, z, r = TURN
    T = at(x, LAID, z) @ rot('X', -90)
    c.flat([(a, LAID, b) for a, b in apse(24, R + .05)], 'slate3', (0, 1, 0))
    if c.lod: c.relief(T, disc(r, 24), .04, 'oak2', 0, -.01); return
    # Slate around it, laid in rings.
    for q0, q1, n in ((r + .5, r + 1.7, 40), (r + 1.7, r + 2.9, 46), (r + 2.9, r + 4.3, 52), (r + 4.3, r + 6, 56)):
        for i in range(n):
            a, b = (math.tau * (i + e) / n for e in (.02, .98))
            pts = [(q * math.cos(t), q * math.sin(t)) for q, t in ((q0 + .015, a), (q1 - .015, a), (q1 - .015, b), (q0 + .015, b))]
            world = [(x + u, z - v) for u, v in pts]
            if any(v > BACK or math.hypot(u, min(0, v - CZ)) > R for u, v in world): continue
            c.sheet(T, pts, 0, ('slate', 'slate2', 'slate3', 'slate')[(i * 7 + n) % 4])
    for q, col, up in ((r + .5, 'night', .004), (r + .42, 'brass', .012), (r + .32, 'night', .016), (r + .06, 'brass', .03)): c.relief(T, disc(q, 72), up, col, 0, -.01)
    for i in range(36): c.relief(T @ rot('Z', i * 10), [(-.05, r + .1), (.05, r + .1), (.05, r + .29), (-.05, r + .29)], .026, 'steel', 0, 0)
    c.relief(T, disc(r, 72), .034, 'beam2', 0, -.01)
    for a0, a1, n, cols in ((2.3, 4.9, 44, DECK), (5.0, r - .1, 72, DECK)):
        for i in range(n):
            a, b = (math.tau * (i + e) / n for e in (.03, .97)); c.sheet(T, [(q * math.cos(t), q * math.sin(t)) for q, t in ((a0, a), (a1, a), (a1, b), (a0, b))], .042, cols[(i * 5) % 6])
    for i in range(72):
        a, b = math.tau * i / 72, math.tau * (i + 1) / 72; c.sheet(T, [(q * math.cos(t), q * math.sin(t)) for q, t in ((4.9, a), (5.0, a), (5.0, b), (4.9, b))], .046, 'brass')
    c.rose(T, 2.25, .036, step=.003)
    # Marks that lead out to the hall.
    from skyworks_floor import level, taxi_line
    taxi_line(c, T, -r + .15, -2.5, .046); taxi_line(c, flat_at(LAID), -BACK, -z - r - .55, .006)
    for k in range(2):
        for s in (-1, 1): c.sheet(T, [(s * .5, -5.6 - k * .8), (s * 1.7, -5.0 - k * .8), (s * 1.7, -5.4 - k * .8), (s * .5, -6.0 - k * .8)], .05, 'signal')
    level(c, -90, BACK + .1)


LAMPS_AT = POSTS


def stands(c):
    """Lamps on posts around it, a ladder on wheels, and the ropes that are let down for whoever takes it out."""
    for x, z in LAMPS_AT:
        T = at(x, FLOOR, z)
        c.turned(T, [(.34, 0), (.34, .1), (.2, .16), (.08, .3), (.07, 2.3), (.12, 2.4), (.05, 2.5), (0, 2.5)], 12, 'brass'); c.lamp(T @ at(0, 2.45, 0), .4)
    if c.lod: return
    for (a, p), (b, q) in zip(LAMPS_AT, LAMPS_AT[1:]):
        c.bar([(a + (b - a) * f, FLOOR + 1.1 - .32 * math.sin(math.pi * f), p + (q - p) * f) for f in (i / 8 for i in range(9))], .05, .05, 'signal', (0, 1, 0), .3)


def bay(c):
    drum_wall(c); shellof(c, 0, 'night', False); dome_ribs(c); bay_front(c); over_the_door(c); turntable(c); stands(c)


# ---------------------------------------------------------------- the shutter
def shutter(c):
    """A door as wide along x as doors are, its foot at 0 and its face to +z: slats of blue iron in a frame, bars of brass, and a kestrel
    nine meters wide over all of it."""
    w, h, t = GATE
    w /= 2; z = t / 2
    for T in (at(0, 0, 0), at(0, 0, 0) @ rot('Y', 180)):
        n = 11
        for i in range(n):
            a, b = .5 + (h - 1.0) * i / n, .5 + (h - 1.0) * (i + 1) / n
            c.relief(T, [(-w + .4, a + .02), (w - .4, a + .02), (w - .4, b - .02), (-w + .4, b - .02)], z - .1, ('blue', 'blue2')[i % 2], .05, 0)
            c.rivets(T, -w + .7, (a + b) / 2, w - .7, (a + b) / 2, .8, z - .1, .05, 'steel')
        for a, b, p, q in ((-w, w, 0, .5), (-w, w, h - .5, h), (-w, -w + .45, .5, h - .5), (w - .45, w, .5, h - .5)): c.slab(T, a, b, p, q, 0, z, 'blue3', .03)
        c.rivets(T, -w + .25, .25, w - .25, .25, .55, z, .07, 'brass'); c.rivets(T, -w + .25, h - .25, w - .25, h - .25, .55, z, .07, 'brass')
        for a, b, p, q in ((-w + .45, w - .45, .5, .58), (-w + .45, w - .45, h - .58, h - .5), (-w + .45, -w + .53, .58, h - .58), (w - .53, w - .45, .58, h - .58)): c.slab(T, a, b, p, q, 0, z + .03, 'brass', .01)
        for x in (-7.2, 7.2): c.slab(T, x - .3, x + .3, .5, h - .5, 0, z - .02, 'signal', .03); c.rivets(T, x, .9, x, h - .9, .6, z - .02, .07, 'brass')
    M = at(0, h * .5, z - .1)
    c.relief(M, disc(2.75, 48), .16, 'brass', .04); c.relief(M, disc(2.5, 48), .19, 'night', 0, .1); c.fan(M, 2.42, 0, 360, 48, 'blue2', .19, .015, 1.0)
    c.kestrel(M @ at(0, -.15, 0), 3.6, .2, 'copper', 'brass', 'bronze2', 1.5)
    for s in (-1, 1): c.relief(M @ at(s * 5.1, 0, 0), disc(1.0, 28), .08, 'brass', .03); c.rose(M @ at(s * 5.1, 0, 0), .88, .08, points=8)
    on_shutter(c)
