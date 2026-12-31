"""What the riggers have built on Kestrel Rock: the gate in the arch over the way up, two lookouts with signal flags between them, the
gallery that joins them and winds up the cliff (skyworks_gallery.py), and the beacon on the rock's head."""
from skyworks_kit import *
from skyworks_gallery import corners, edges, in_way, lamps, landings, rails, spans
from skyworks_rock import ARCH, BEACON, LOOKOUTS, head

def gallery(c):
    """Planks on struts out of the rock, with a rail on the side of the sea and wherever one could step off."""
    n = 0
    for i, (a, b, (u, w), sides) in enumerate(spans()):
        a, b = Vector(a), Vector(b); d = b - a; long = d.length; d.normalize(); out = Vector((u, 0, w))
        side = Vector((-d.z, 0, d.x)).normalized(); s = 1 if side.dot(out) > 0 else -1; up = side.cross(d).normalized()
        if up.y < 0: up = -up
        M = Matrix((d, up, d.cross(up))).transposed().to_4x4(); M.translation = (a + b) / 2; s = 1 if d.cross(up).dot(out) > 0 else -1
        if c.lod:
            c.box(-long / 2, long / 2, -.15, .1, -.8, .8, 'oak2', 0, M); c.box(-long / 2, long / 2, .8, 1.05, *sorted((s * .6, s * .8)), 'cream', 0, M); continue
        k = max(3, round(long / .7))
        # They meet the next ones and do not lie over them: `part` would push the two apart.
        for p in range(k): c.box(-long / 2 + long * p / k + (.02 if p else 0), -long / 2 + long * (p + 1) / k - (.02 if p < k - 1 else 0), -.05, .05, -.75, .75, OAK[(i + p * 2) % 6], 0, M)
        for q in (1, -1): c.box(-long / 2, long / 2, -.2, -.05, *sorted((q * .5, q * .66)), 'beam', 0, M)
        for q in (s * e for e in sides):
            c.box(-long / 2, long / 2, 1.0, 1.09, *sorted((q * .66, q * .76)), 'cream', 0, M); c.box(-long / 2, long / 2, .52, .58, *sorted((q * .68, q * .73)), 'cream', 0, M)
            for e in (a + d * .06, b - d * .06) if long > 2.4 else (a + d * .06,): c.bar([e + d.cross(up) * q * .71 - Vector((0, .2, 0)), e + d.cross(up) * q * .71 + Vector((0, 1.12, 0))], .1, .1, 'cream', d, 0)
        # A strut goes down into the rock, but not through the flight below.
        p, q = a + out * .55 - Vector((0, .12, 0)), a - out * .95 - Vector((0, 1.6, 0))
        if not any(in_way(*p.lerp(q, k / 4)) for k in range(1, 5)): c.bar([p, q], .14, .14, 'beam', d, 0)
    for i, (a, b, p, q) in enumerate(corners()):
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); M = Matrix((d, (0, 1, 0), d.cross(Vector((0, 1, 0))))).transposed().to_4x4(); M.translation = a
        c.box(0, (b - a).length, -.05, .05, -.75, .75, OAK[(i * 5) % 6], 0, M)
        if math.dist(p, q) > .12: rail(c, Vector(p) + Vector((0, .05, 0)), Vector(q) + Vector((0, .05, 0)), 1)
    for (x, y, z), long, wide, (u, w), sides in landings():
        M = Matrix(((u, 0, -w, x), (0, 1, 0, y), (w, 0, u, z), (0, 0, 0, 1)))
        k = 7 if not c.lod else 1
        for p in range(k): c.box(-long + 2 * long * p / k + .015, -long + 2 * long * (p + 1) / k - .015, -.05, .05, -wide, wide, OAK[(p * 5) % 6], 0, M)
        for q in (-.7, .7): c.box(-long, long, -.24, -.05, q * wide - .09, q * wide + .09, 'beam', 0, M)
        for e in (-long + .3, long - .3): c.bar([M @ Vector((e, -.2, wide - .4)), M @ Vector((e, -2.6, -wide - .3))], .18, .18, 'beam', (0, 1, 0), 0)
        for p, q in edges(long, wide, sides): rail(c, M @ Vector((p[0], .05, p[1])), M @ Vector((q[0], .05, q[1])), max(1, round(math.dist(p, q) / 1.4)))
    for x, y, z, u, w in lamps():
        p = Vector((x, y, z))
        if not c.lod: c.bar([p, p + Vector((0, 2.3, 0))], .11, .11, 'blue', (u, 0, w), 0)
        c.lamp(Matrix.Translation(p + Vector((0, 2.25, 0))), .5 if not c.lod else .9)


def rail(c, a, b, n):
    """A rail from one place to another: posts, two bars, and a rope of brass along the top."""
    a, b = Vector(a), Vector(b); d = (b - a).normalized()
    for i in range(n + 1): p = a.lerp(b, i / n); c.bar([p, p + Vector((0, 1.15, 0))], .11, .11, 'cream', d, 0)
    for y, w, col in ((1.12, .13, 'cream'), (.6, .07, 'cream')): c.bar([a + Vector((0, y, 0)), b + Vector((0, y, 0))], w, .08, col, d.cross(Vector((0, 1, 0))), 0)


def lookout(c, x, y, z, wide=2.6, deep=2.3, legs=4.0):
    """A deck of planks on a frame that stands on the rock, with a rail, a lamp at each corner to the sea, and a telescope."""
    T = at(x, y, z)
    n = 9 if not c.lod else 1
    for i in range(n): a, b = -wide + 2 * wide * i / n, -wide + 2 * wide * (i + 1) / n; c.box(a + .015, b - .015, -.06, .06, -deep, deep, OAK[(i * 5) % 6], 0, T)
    for s in (-1, 1): c.box(-wide - .1, wide + .1, -.34, -.06, *sorted((s * (deep - .3), s * (deep - .55))), 'beam', .02, T)
    for u in (-1, 1):
        for v in (-1, 1): c.bar([T @ Vector((u * (wide - .25), -.2, v * (deep - .4))), T @ Vector((u * (wide - .9), -legs, v * (deep - 1.0)))], .24, .24, 'beam', (0, 0, 1), 0)
        c.bar([T @ Vector((u * (wide - .4), -legs * .75, -deep + .8)), T @ Vector((u * (wide - .3), -.3, deep - .5))], .12, .12, 'oak3', (1, 0, 0), 0)
    if c.lod: c.box(-wide, wide, .75, 1.1, deep - .15, deep, 'cream', 0, T); c.box(-wide, -wide + .15, .75, 1.1, -deep, deep, 'cream', 0, T)
    else:
        for a, b, h in rails():
            if h == y: rail(c, (a[0], y + .06, a[1]), (b[0], y + .06, b[1]), max(1, round(math.dist(a, b) / 1.4)))
        S = T @ at(-wide + .8, .06, .3)
        for k in range(3): a = k * 2.094; c.bar([S @ Vector((0, 1.2, 0)), S @ Vector((.42 * math.cos(a), 0, .42 * math.sin(a)))], .05, .05, 'beam', (0, 1, .1), 0)
        c.turned(S @ at(0, 1.3, 0) @ rot('Z', 82), [(0, -.6), (.07, -.6), (.075, -.1), (.1, -.08), (.1, .35), (.13, .37), (.13, .8), (.15, .82), (.15, .9), (.1, .9), (0, .82)], 12, 'brass')
    for u in (-1, 1): c.lamp(T @ at(u * (wide - .1), 1.2, deep - .1), .5 if not c.lod else .8)


CODE = (('sailred', 'sail'), ('sailblue', 'sail'), ('sailsun', 'sailnight'), ('sail', 'sailred'), ('sailnight', 'sailsun'))


def signals(c, a, b, dip, n):
    """A line of signal flags between two places, each in two colors."""
    a, b = Vector(a), Vector(b)
    spot = lambda t: a.lerp(b, t) - Vector((0, dip * (1 - (2 * t - 1) ** 2), 0))
    c.bar([spot(i / 12) for i in range(13)], .05, .05, 'canvas2', (b - a).cross(Vector((0, 1, 0))), 0)
    for i in range(n):
        t = (i + .8) / (n + .6); half = .5 / (b - a).length
        p, q = spot(t - half), spot(t + half); one, two = CODE[(i * 3) % 5]
        for v0, v1, col in (((0, .5, one), (.5, 1, two)) if i % 2 else ((0, 1, one),)):
            c.cloth(lambda u, v: p.lerp(q, v0 + (v1 - v0) * v) - Vector((0, .03 + .85 * u, 0)), 2, 2, col, .012)
        if not i % 2 and not c.lod: c.cloth(lambda u, v: p.lerp(q, v) - Vector((0, .3 + .3 * u, 0)), 1, 2, two, .03)


def arch_gate(c):
    """In the arch: the sign of the works over it, and lamps on chains from its crown."""
    x, z, _, half, way, ground, under, over = ARCH
    W = at(x - half - 1.1, under + 2.9, z) @ rot('Y', -90) @ Matrix.Scale(.72, 4)
    c.relief(W, disc(1.9, 36), .16, 'brass', .04, -1.6); c.relief(W, disc(1.72, 36), .2, 'blue', 0, .1); c.fan(W, 1.66, 0, 360, 40, 'night2', .2, .012, .7); c.kestrel(W @ at(0, -.08, 0), 1.45, .22, 'brass', 'brass', 'bronze2', 1.6)
    if not c.lod:
        for i in range(24): a = i * math.tau / 24; c.rivet(W, 1.81 * math.cos(a), 1.81 * math.sin(a), .16, .06, 'steel')
    for u, h in ((-2.0, 2.4), (2.0, 2.4)):
        c.chain((x, under - .6, z + u), (x, under - h, z + u), .3, 'steel') if not c.lod else None
        c.lamp(at(x, under - h - 1.2, z + u), .62)


def beacon(c):
    """The lamp on the head of the rock: a drum of white stone with a band of red, a gallery, a cage of brass and glass, and a vane."""
    x, z = BEACON
    T = at(x, head(), z) @ Matrix.Scale(1.9, 4)
    seg = 16
    c.turned(T, [(3.4, -1.0), (3.4, .5), (3.1, .7)], seg, 'ash2', False); c.turned(T, [(3.1, .7), (0, .7)], seg, 'ash3', False)
    c.turned(T, [(2.2, .7), (1.95, 2.3)], seg, 'cream'); c.turned(T, [(1.97, 2.3), (1.85, 3.6)], seg, 'signal'); c.turned(T, [(1.87, 3.6), (1.72, 5.2)], seg, 'cream')
    c.turned(T, [(1.7, 5.0), (2.1, 5.3), (2.75, 5.45), (2.75, 5.75), (0, 5.75)], seg, 'blue', False); c.turned(T, [(2.72, 5.5), (2.82, 5.5), (2.82, 5.7), (2.72, 5.7)], seg, 'brass', False)
    c.turned(T, [(.5, 5.75), (.8, 6.0), (1.35, 6.15), (1.35, 6.3), (0, 6.3)], 14, 'brass'); c.flame(T @ at(0, 6.25, 0), 2.5)
    # Four mirrors of polished brass stand behind the fire and shine with it.
    if c.lod: c.turned(T, [(1.0, 5.9), (2.0, 6.3), (2.1, 8.2), (1.2, 8.6)], 10, 'glow')
    for a in (45, 135, 225, 315): c.skin([[(-.5, 6.2, 1.42), (.5, 6.2, 1.42), (.5, 6.2, 1.36), (-.5, 6.2, 1.36)], [(-.5, 8.5, 1.42), (.5, 8.5, 1.42), (.5, 8.5, 1.36), (-.5, 8.5, 1.36)]], 'glow', False, T @ rot('Y', a))
    for k in range(8):
        a = math.tau * k / 8; u, v = math.cos(a), math.sin(a)
        if not c.lod: c.bar([T @ Vector((1.6 * u, 5.7, 1.6 * v)), T @ Vector((1.6 * u, 8.7, 1.6 * v))], .13, .13, 'brass', (u, 0, v), 0); c.bar([T @ Vector((2.65 * u, 5.7, 2.65 * v)), T @ Vector((2.65 * u, 6.75, 2.65 * v))], .08, .08, 'blue2', (u, 0, v), 0)
    if not c.lod:
        for h in (6.25, 6.75): c.m.torus(2.65, .045, 24, 5, c.use('brass'), T @ at(0, h, 0))
        c.box(-.5, .5, .7, 2.3, 1.9, 2.25, 'blue3', .03, T); c.ball(T @ at(.3, 1.5, 2.27), .07, 'brass', 8)
    c.turned(T, [(1.95, 8.6), (1.9, 8.85), (1.3, 9.7), (.5, 10.35), (.2, 10.6), (.2, 11.0), (0, 11.05)], seg, 'verdi2'); c.turned(T, [(1.9, 8.55), (2.05, 8.6), (2.05, 8.8), (1.9, 8.9)], seg, 'brass', False)
    c.bar([T @ Vector((0, 11.0, 0)), T @ Vector((0, 13.4, 0))], .09, .09, 'steel', (0, 0, 1), 0)
    if not c.lod: K = T @ at(0, 12.9, 0) @ rot('Y', 35); c.kestrel(K, .95, 0, thick=.7); c.kestrel(K @ rot('Y', 180), .95, 0, thick=.7)


def climb(c):
    gallery(c); arch_gate(c); beacon(c)
    a, b = LOOKOUTS
    lookout(c, *a); lookout(c, *b, 2.3, 2.6, 5.0)
    # A mast on the arch, and flags from it to the wing's top and down to the other lookout.
    top = Vector((a[0] + 2.0, a[1] + 8.6, a[2] - 1.6))
    c.bar([(top.x, a[1], top.z), top], [.2, .1], [.2, .1], 'cream', (0, 0, 1), .2); c.ball(Matrix.Translation(top), .16, 'brass', 8)
    c.bar([(top.x, top.y - 1.8, top.z - 1.7), (top.x, top.y - 1.8, top.z + 1.7)], .1, .1, 'cream', (1, 0, 0), 0)
    signals(c, top - Vector((0, .3, 0)), (-26, 33.5, -14.5), 1.6, 15)
    signals(c, top - Vector((0, .5, 0)), (b[0] - 2.2, b[1] + 3.4, b[2] + 2.5), 1.4, 15)
    c.bar([(b[0] - 2.2, b[1], b[2] + 2.5), (b[0] - 2.2, b[1] + 3.5, b[2] + 2.5)], .13, .13, 'cream', (0, 0, 1), 0)
    c.bar([(-26, 29, -14.5), (-26, 34, -14.5)], .16, .16, 'cream', (0, 0, 1), 0)
