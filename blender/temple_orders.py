"""The temple's architecture in pieces: columns, beams, wall bays inside and out, ceilings, floors and frames.
Walls are drawn in a frame `T` (x right, y up, z out of the wall); columns and floors stand on their own origin."""
from temple_reliefs import *


# ---- columns
def bell(low, high, r0, r1):
    """The curve of an open flower: how wide it is at a height."""
    return lambda y: r0 + (r1 - r0) * max(0, min(1, (y - low) / (high - low))) ** 2.1


def column(c, T, h=7.36, r=.56, scheme=0):
    """A bundle of stalks in stone, bound with gold, that opens into a painted flower under the beams."""
    a, b = (('teal', 'lapis'), ('lapis', 'teal'))[scheme % 2]
    neck, top = h * .725, h - .28
    s = r / .56
    if c.lod:
        c.box(-.7 * s, .7 * s, 0, .3, -.7 * s, .7 * s, 'gold', 0, T); c.box(-.7 * s, .7 * s, h - .25, h, -.7 * s, .7 * s, b, 0, T)
        for rows, col in (([(.55 * s, .3), (.55 * s, 1.4)], a), ([(.55 * s, 1.4), (.5 * s, neck)], 'pale'), ([(.6 * s, h * .36), (.6 * s, h * .44)], 'navy'), ([(.5 * s, neck), (.62 * s, (neck + top) / 2), (.98 * s, top)], a)): c.turned(T, rows, 16, col)
        return
    c.box(-.7 * s, .7 * s, 0, .2, -.7 * s, .7 * s, 'sand', .03, T)
    c.turned(T, [(.68 * s, .2), (.7 * s, .26), (.68 * s, .33), (.62 * s, .36), (.6 * s, .4)], 24, 'gold')
    c.turned(T, [(.6 * s, .38), (.64 * s, .45), (.64 * s, .52), (.59 * s, .58), (.5 * s, .6)], 24, b)
    shaft = lambda y: r * (.9 + .1 * math.sin(min(1, (y - .55) / 1.3) * math.pi / 2)) * (1 - .14 * max(0, (y - 1.8) / (h - 1.8)))
    lozenges = h * .4
    for y0, y1 in ((.56, lozenges - .3), (lozenges + .3, neck - .36)):
        k = 3 if not c.lod else 1
        c.fluted(T, [(y0 + (y1 - y0) * i / k, shaft(y0 + (y1 - y0) * i / k)) for i in range(k + 1)], 20 if not c.lod else 10, .035 * s, 'pale')
    # Leaves that clasp the foot.
    n = 10 if not c.lod else 5
    c.petals(T, shaft, n, .57, 1.55, .5 * s, (a,), .035)
    c.petals(T, shaft, n, .57, 1.25, .34 * s, ('gold',), .06, 180 / n)
    if not c.lod: c.petals(T, shaft, n, .57, 1.18, .2 * s, ('pale',), .062)
    # The band of cut stones at the height of the eyes, and the binding of the neck.
    q = shaft(lozenges)
    c.turned(T, [(q, lozenges - .3), (q + .02, lozenges - .3), (q + .02, lozenges + .3), (q, lozenges + .3)], 24, 'navy')
    for y in (lozenges - .3, lozenges + .3): c.turned(T, [(q, y - .05), (q + .05, y - .035), (q + .05, y + .035), (q, y + .05)], 24, 'gold')
    if not c.lod:
        for i in range(12): c.lozenge(T @ rot('Y', i * 30) @ at(0, lozenges, q + .012), 0, 0, .2 * s, .34, 0)
    q = shaft(neck - .3)
    for i in range(5):
        y = neck - .36 + i * .075
        c.turned(T, [(q - .02, y), (q + .035, y + .008), (q + .045, y + .037), (q + .035, y + .066), (q - .02, y + .075)], 22, ('gold', a, 'pale', a, 'gold')[i])
    # The flower.
    flare = bell(neck, top - .06, q * .98, .98 * s)
    k = 7 if not c.lod else 3
    c.turned(T, [(flare(neck + (top - .06 - neck) * i / k), neck + (top - .06 - neck) * i / k) for i in range(k + 1)] + [(.98 * s, top), (.6 * s, top)], 24, 'pale')
    n = 12 if not c.lod else 6
    c.petals(T, flare, n, neck + .01, top - .02, .5 * s, (a,), .03, 0, .62)
    c.petals(T, flare, n, neck + .01, top - .2, .34 * s, ('gold',), .046, 180 / n, .5)
    if not c.lod:
        c.petals(T, flare, n, neck + .01, top - .55, .27 * s, ('coral',), .042, 0, .4)
        c.petals(T, flare, n, neck + .01, top - .86, .16 * s, ('white',), .07, 0, .4)
        c.petals(T, flare, n, neck + .01, top - .8, .15 * s, (b,), .072, 180 / n, .4)
    c.turned(T, [(.96 * s, top - .06), (1.0 * s, top - .045), (1.0 * s, top + .005), (.93 * s, top + .02), (0, top + .02)], 24, 'gold')
    w = .66 * s
    c.box(-w, w, top + .01, h - .08, -w, w, b, .02, T)
    c.box(-w - .05, w + .05, h - .09, h, -w - .05, w + .05, 'gold', .015, T)


def engaged(c, T, h, r=.3, scheme=0, foot=0):
    """Half a column against a wall, for between the pictures and along the outside."""
    place(c, half_column, unseen=lambda n: n.z < -.3, frame=T, h=h, r=r, scheme=scheme, foot=foot)


def half_column(c, h, r, scheme, foot):
    T = Matrix()
    a, b = (('teal', 'lapis'), ('lapis', 'teal'))[scheme % 2]
    neck = h - r * 3.1
    c.slab(T, -r * 1.35, r * 1.35, foot, foot + r * .8, -.02, r * 1.3, 'sand', .02)
    if c.lod:
        for rows, col in (([(r, foot + r * .8), (r, neck)], 'pale'), ([(r, neck), (r * 1.7, h)], a)): c.turned(T, rows, 12, col)
        c.slab(T, -r * 1.7, r * 1.7, h, h + r * .65, -.02, r * 1.8, 'gold')
        return
    n = 5
    for i in range(n if not c.lod else 1):
        # Five stalks side by side around the half.
        t = math.pi * (i + .5) / n if not c.lod else math.pi / 2
        q = r * .42 if not c.lod else r
        c.turned(T @ at(r * .72 * math.cos(t) * (not c.lod), 0, r * .72 * math.sin(t) * (not c.lod)), [(q, foot + r * .8), (q * .94, neck)], 7, 'pale')
    for y, col in ((foot + r * .8, 'gold'), (h * .42 + foot * .5, a), (neck - r * .75, 'gold'), (neck - r * .5, a), (neck - r * .25, 'gold')):
        c.turned(T, [(r * 1.08, y), (r * 1.2, y + r * .05), (r * 1.2, y + r * .19), (r * 1.08, y + r * .24)], 14, col)
    flare = bell(neck, h, r * 1.05, r * 1.75)
    c.turned(T, [(flare(neck + (h - neck) * i / 5), neck + (h - neck) * i / 5) for i in range(6)] + [(0, h)], 16, 'pale')
    if not c.lod:
        c.petals(T, flare, 8, neck, h - .02, r * 1.05, (a,), .025, 0, .6)
        c.petals(T, flare, 8, neck, h - r * .6, r * .7, ('gold',), .04, 22.5, .5)
    c.slab(T, -r * 1.6, r * 1.6, h, h + r * .45, -.02, r * 1.75, b, .015)
    c.slab(T, -r * 1.75, r * 1.75, h + r * .45, h + r * .65, -.02, r * 1.9, 'gold', .012)


def beam(c, T, x0, x1, y0, y1, under=0, bays=1):
    """One face of a beam: a gilded roll, the lozenge band, and a run of small suns."""
    h = y1 - y0
    c.slab(T, x0, x1, y0, y1, -.02, .02, 'pale', 0)
    c.slab(T, x0, x1, y0, y0 + h * .08, 0, .07, 'gold', .015)
    c.band(T, x0, x1, y0 + h * .13, y0 + h * .5, .02, .4)
    c.slab(T, x0, x1, y0 + h * .56, y0 + h * .92, 0, .035, 'teal', .01)
    if not c.lod:
        n = max(1, round((x1 - x0) / (h * .55)))
        for i in range(n):
            x = x0 + (x1 - x0) * (i + .5) / n
            c.relief(T, disc(h * .125, 14, x, y0 + h * .74), .06, 'gold', .012, .035)
            c.relief(T, disc(h * .06, 10, x, y0 + h * .74), .075, 'pale', .006, .035)
            for k in range(8): c.relief(T @ at(x, y0 + h * .74, 0) @ rot('Z', k * 45), [(-.018, h * .13), (.018, h * .13), (0, h * .17)], .055, 'gold', 0, .035)
    c.slab(T, x0, x1, y0 + h * .94, y1, 0, .1, 'gold', .015)


# ---- walls indoors
def bay(c, T, w, h, kind, low=.0, scheme=0, top=None):
    """One bay of the hall's wall, `w` wide and `h` high: a carved foot, the band, a picture, flowers, and a cornice."""
    c.slab(T, 0, w, 0, h, -.05, 0, 'pale', 0)
    if c.lod:
        for y0, y1, col in ((0, .33, 'navy'), (1.36, 1.74, 'navy'), (h - .95, h, 'teal')): c.slab(T, 0, w, y0, y1, 0, .06, col, 0)
        c.slab(T, .2, w - .2, 2, min(5.4, h - 1.9), 0, .05, 'lapis', 0)
        if kind == 'sun': c.sun(T @ at(w / 2, 3.9, .05), min(.95, w * .27))
        return
    c.slab(T, 0, w, 0, .3, 0, .12, 'navy', .02)
    c.slab(T, 0, w, .3, .36, 0, .14, 'gold', .012)
    # The foot of the wall: upright reeds in stone, between pale posts.
    n = max(2, round(w / .26))
    if not c.lod:
        rows = [[], []]
        for i in range(n * 3 + 1):
            x = w * i / (n * 3)
            z = .03 if i % 3 == 0 else .085
            for r, y in zip(rows, (.36, 1.3)): r.append((x, y, z))
        b = bmesh.new()
        lo, hi = ([b.verts.new(p) for p in r] for r in rows)
        for i in range(len(lo) - 1): b.faces.new((lo[i], lo[i + 1], hi[i + 1], hi[i])).smooth = True
        c.m.add(b, c.use('stone'), T)
    c.slab(T, 0, w, 1.28, 1.36, 0, .12, 'gold', .012)
    c.band(T, 0, w, 1.36, 1.74, .05, .4)
    c.slab(T, 0, w, 1.74, 1.8, 0, .13, 'pale', .012)
    # The picture, and a smaller course of flowers and blocks above.
    crown = h - .95
    tall = min(3.6, crown - 1.95 - .95)
    picture(c, T @ at(.14, 1.95, .03), w - .28, tall, kind)
    y = 1.95 + tall + .13
    c.slab(T, 0, w, y, y + .05, 0, .06, 'gold', .01)
    c.frieze(T, 0, w, y + .05, y + .67, .01, 'navy' if scheme % 2 else 'teal')
    c.slab(T, 0, w, y + .67, y + .73, 0, .06, 'gold', .01)
    y += .73
    if crown - y > .3: c.blocks(T, 0, w, y, crown, 1.4, max(.4, (crown - y) / max(1, round((crown - y) / .6))), cols=('pale', 'white', 'stone'))
    c.cavetto(T, 0, w, crown, .95, .34, (0, 0))


# ---- ceilings
def coffer(c, T, w, d, scheme=0):
    """A sunk square of the ceiling, seen from below: `T` looks down out of it. Steps of gold and blue, and a star. The square
    itself comes in few sizes, and the stone about it makes up the difference."""
    e = round((min(w, d) / 2 - .13) * 10) / 10
    steps = ((None, 0, 'pale'), (e, 0, 'gold'), (e - .04, -.09, 'gold'), (e - .1, -.09, 'teal'), (e - .1, -.18, 'teal'), (e - .24, -.18, 'gold'), (e - .28, -.27, None))
    ring = lambda q, z: [(x * (q or w / 2), y * (q or d / 2), z) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for (g, z, col), (h, q, _) in zip(steps, steps[1:]):
        b = bmesh.new()
        p, r = ([b.verts.new(v) for v in ring(*k)] for k in ((g, z), (h, q)))
        for i in range(4): b.faces.new((p[i - 1], p[i], r[i], r[i - 1])).smooth = False
        c.m.add(b, c.use(col), T, smooth=False)
    g, z, _ = steps[-1]
    b = bmesh.new(); b.faces.new([b.verts.new(v) for v in ring(g, z)]); c.m.add(b, c.use('lapis' if scheme % 2 else 'navy'), T, smooth=False)
    if c.lod: return
    star(c, T, e * .6, 'gold', z + .01)
    c.relief(T, disc(e * .17, 10), z + .12, 'pale', .01, z)


def coffers(c, x0, x1, z0, z1, y, holes=(), size=1.5):
    """A ceiling of them at the height y, but for its openings."""
    if c.lod:
        from temple_plan import minus
        for a, b, p, q in minus((x0, x1, z0, z1), holes): c.slab(at(0, y, 0) @ rot('X', 90), a, b, p, q, -.1, 0, 'stone', 0)
        return
    nx, nz = max(1, round((x1 - x0) / size)), max(1, round((z1 - z0) / size))
    w, d = (x1 - x0) / nx, (z1 - z0) / nz
    for i in range(nx):
        for k in range(nz):
            a, b = x0 + i * w, z0 + k * d
            if any(a < q1 - .01 and a + w > q0 + .01 and b < r1 - .01 and b + d > r0 + .01 for q0, q1, r0, r1 in holes):
                # Plain stone around an opening.
                from temple_plan import minus
                for u0, u1, v0, v1 in minus((a, a + w, b, b + d), holes): c.slab(at(0, y, 0) @ rot('X', 90), u0, u1, v0, v1, -.1, 0, 'pale', 0)
                continue
            coffer(c, at(a + w / 2, y, b + d / 2) @ rot('X', 90), w, d, i + k)


# ---- floors
def tiles(c, x0, x1, z0, z1, y, size=1.4, cols=('pale', 'stone', 'white', 'pale'), seam=.012, bed='sand'):
    """Polished flags in one plane, with fine dark seams."""
    nx, nz = max(1, round((x1 - x0) / size)), max(1, round((z1 - z0) / size))
    F = at(0, y, 0) @ rot('X', -90)
    c.slab(F, x0, x1, -z1, -z0, -.06, -.02, bed if not c.lod else cols[0], 0)
    if c.lod: return
    w, d = (x1 - x0) / nx, (z1 - z0) / nz
    for i in range(nx):
        for k in range(nz): c.slab(F, x0 + i * w + seam / 2, x0 + (i + 1) * w - seam / 2, -(z0 + (k + 1) * d) + seam / 2, -(z0 + k * d) - seam / 2, -.02, 0, c.rnd.choice(cols), .003)


def inlay(c, x0, x1, z0, z1, y, col='teal', edge='gold', wide=.05):
    """A flush strip of enamel with a fine gold edge, a hair above the flags."""
    F = at(0, y, 0) @ rot('X', -90)
    c.slab(F, x0, x1, -z1, -z0, 0, .01, edge, 0)
    c.slab(F, x0 + wide, x1 - wide, -z1 + wide, -z0 - wide, .01, .02, col, 0)


def sun_floor(c, x, z, y, r):
    """The great sun in the floor: rings, thirty-two rays and a heart, all but flat."""
    F = at(x, y, z) @ rot('X', -90)
    lay = lambda pts, h, col: c.relief(F, pts, h, col, 0, 0)
    n = 48 if not c.lod else 16
    lay(disc(r, n), .01, 'gold'); lay(disc(r * .975, n), .02, 'navy')
    k = 32 if not c.lod else 12
    for i in range(k):
        R = F @ rot('Z', i * 360 / k)
        tall = i % 2 == 0
        c.relief(R, [(-r * .055, r * .43), (r * .055, r * .43), (r * .04, r * (.72 if tall else .6)), (0, r * (.93 if tall else .76)), (-r * .04, r * (.72 if tall else .6))], .04 if tall else .03, 'gold' if tall else 'teal')
        if tall and not c.lod: c.relief(F @ rot('Z', (i + 1) * 360 / k), [(-r * .03, r * .87), (0, r * .83), (r * .03, r * .87), (0, r * .91)], .03, 'pale')
    lay(disc(r * .45, n), .05, 'gold'); lay(disc(r * .425, n), .06, 'pale')
    for i in range(12 if not c.lod else 0): c.relief(F @ rot('Z', i * 30) @ at(0, r * .1, 0), leaf(r * .3, r * .125, 5), .07 + .01 * (i % 2), 'teal' if i % 2 else 'lapis')
    lay(disc(r * .13, 20), .09, 'gold')


def runner(c, x, z0, z1, y, w=2.3):
    """The barge's own carpet, at the temple's scale. It lies flat, each color a little over the one under it."""
    long = z1 - z0
    F = at(x, y, 0) @ rot('X', -90)
    k = max(1, round(long / .95))
    # In lengths, so that the light of each fire falls where it should.
    run = lambda a, b, h, col, cut=0: [c.slab(F, a, b, -z1 + long * i / k, -z1 + long * (i + 1) / k, 0, h, col, cut) for i in range(k if not c.lod else 1)]
    run(-w / 2, w / 2, .014, 'wool2')
    for s in (-1, 1):
        run(*sorted((s * w * .465, s * w * .435)), .024, 'weft'); run(*sorted((s * w * .33, s * w * .305)), .034, 'weft')
    run(-w * .305, w * .305, .024, 'wool')
    for i in range(k if not c.lod else 0):
        z = z0 + long * (i + .5) / k
        for q, col, h in ((1, 'wool3', .034), (.55, 'weft', .044)): c.relief(F, [(w * .2 * q, -z), (0, -z + .38 * q), (-w * .2 * q, -z), (0, -z - .38 * q)], h, col, .003)
        for s in (-1, 1): c.relief(F, [(s * w * .385 + .05, -z), (s * w * .385, -z + .08), (s * w * .385 - .05, -z), (s * w * .385, -z - .08)], .024, 'weft', .003)
    for e, z in ((-1, z0), (1, z1)):
        for i in range(24 if not c.lod else 0):
            a = x - w / 2 + w * (i + .5) / 24
            c.bar([(a, y + .014, z), (a, y + .008, z + e * .12)], .03, .01, 'weft', (1, 0, 0))


# ---- drapery
def curtain(c, T, h, wide, out=1, col='linen', tie=.42):
    """A tall curtain gathered to one side: it hangs from y = h at x from 0 to out * wide."""
    knot = h * tie

    def reach(y):
        return .16 + (wide - .16) * ((y - knot) / (h - knot)) ** 1.6 if y > knot else .16 + wide * .34 * ((knot - y) / knot) ** .8

    def face(u, v):
        y = h * (1 - .985 * u)
        w = reach(y)
        deep = .03 + .06 * min(1, abs(y - knot) / 1.1)
        p = T @ Vector((out * (.05 + v * w), y, .12 + deep * math.cos(v * math.tau * 5.5 + .4 * math.sin(y * 2)) + .03 * math.sin(y * 2.3)))
        return tuple(p)
    c.cloth(face, 16, 33, col, .02)
    c.cloth(face, 1, 33, 'thread', .022, (.955, .999, 0, 1), .006)
    c.cloth(face, 1, 33, 'cloth', .022, (.9, .935, 0, 1), .005)
    K = T @ at(out * .14, knot, .13)
    c.turned(K @ Matrix.Diagonal((1.05, 1, .8, 1)), [(.1, -.07), (.135, -.045), (.135, .045), (.1, .07)], 14, 'gold')
    for k in (-1, 1): tassel(c, K @ at(k * .06, -.06, .1), .3)


def tassel(c, T, s):
    c.turned(T, [(.012, 0), (.012, -.35 * s)][::-1], 5, 'thread')
    c.turned(T, [(0, -s), (.16 * s, -s), (.13 * s, -.6 * s), (.07 * s, -.45 * s), (.1 * s, -.38 * s), (0, -.3 * s)], 8, 'thread')


def swag(c, a, b, deep, tall=.5, col='cloth'):
    """Cloth in a curve from a to b, with a fringe."""
    a, b = Vector(a), Vector(b)
    side = (b - a).cross(Vector((0, 1, 0))).normalized()

    def face(u, v):
        f = max(0, min(1, v))
        sag = math.sin(max(0, min(1, f)) * math.pi) ** .85
        return tuple(a.lerp(b, v) - Vector((0, deep * sag * .55 + u * (tall * .45 + deep * .6 * sag), 0)) + side * ((.03 + .06 * sag) * math.sin(u * math.pi * 4.4)))
    c.cloth(face, 9, 14, col, .02, (0, 1, .002, .998))
    c.cloth(face, 1, 14, 'thread', .022, (.9, 1.05, .002, .998), .006)
    for p in (a, b):
        c.ball(at(*p), .09, 'gold', 10)
        tassel(c, at(*p) @ at(0, -.05, 0), .6)


def banner(c, T, w, h, sign='sun', col='cloth'):
    """A long hanging from a gilded rod, its foot cut to a swallow's tail."""
    def face(u, v):
        notch = h * (1 - .14 * (1 - abs(2 * v - 1)) * max(0, u) ** 2)
        x = (v - .5) * w * (1 - .04 * u)
        return tuple(T @ Vector((x, -notch * u, .1 + .05 * u * math.sin(v * math.pi * 3 + u * 2) + .03 * math.sin(u * 5))))
    c.cloth(face, 9, 9, col, .018)
    for a, b in ((0, .05), (.95, 1)): c.cloth(face, 9, 1, 'thread', .02, (0, 1, a, b), .005)
    for a, b in ((.09, .13), (.87, .91)): c.cloth(face, 9, 1, 'linen', .02, (0, .97, a, b), .003)
    c.cloth(face, 1, 9, 'thread', .02, (.955, 1, 0, 1), .006)
    c.cloth(face, 1, 9, 'dye', .02, (.0, .09, 0, 1), .004)
    c.bar([T @ Vector((-w / 2 - .22, .03, .1)), T @ Vector((w / 2 + .22, .03, .1))], .09, .09, 'gold', T.to_3x3() @ Vector((0, 0, 1)))
    for s in (-1, 1): c.ball(T @ at(s * (w / 2 + .25), .03, .1), .085, 'gold', 10)
    S = T @ at(0, -h * .33, .15)
    if sign == 'sun': c.sun(S, w * .24, 16, heart='gold', inner='navy')
    else: c.lotus(S @ at(0, -w * .15, 0), w * .6, 0)
    for k in range(3 if not c.lod else 0): c.lozenge(T, 0, -h * (.56 + k * .1), w * .2, h * .075, .16)


# ---- frames
def altar(c, T, w, h, sun=1.35, reach=2.6):
    """The frame of the sun wall, around an opening w by h whose lower left corner is 0, 0. It is .5 deep and nowhere stands in the opening."""
    for k, (g, t, z, col) in enumerate(((0, .13, .1, 'gold'), (.13, .16, .2, 'navy'), (.29, .1, .3, 'gold'))):
        a = g + t
        c.slab(T, -a, -g, 0, h + g, 0, z, col, .015); c.slab(T, w + g, w + a, 0, h + g, 0, z, col, .015); c.slab(T, -a, w + a, h + g, h + a, 0, z, col, .015)
    n = round(h / .42)
    for i in range(n if not c.lod else 0):
        for x in (-.21, w + .21): c.lozenge(T, x, h * (i + .5) / n, .12, .26, .2)
    m = round(w / .5)
    for i in range(m if not c.lod else 0): c.lozenge(T, w * (i + .5) / m, h + .21, .26, .12, .2)
    y = h + .39
    c.frieze(T, -.39, w + .39, y, y + .5, .16, 'teal')
    c.cavetto(T @ at(0, 0, .1), -.39, w + .39, y + .5, .72, .34, (0, 0))
    # Over it the sun comes up.
    if sun: sunrise(c, T @ at(w / 2, y + 1.22 + sun * .12, .06), sun, 0, reach)


def portal(c, T, w, h, deep, pictures=True):
    """The great frame of a doorway w wide and h high: steps of gold and blue, then posts of pale stone with a column of signs."""
    steps = ((0, .12, .12, 'gold'), (.12, .2, .26, 'navy'), (.32, .12, .4, 'gold'), (.44, 1.1, deep, 'pale'))
    for g, t, z, col in steps:
        a = g + t
        for s in (-1, 1):
            c.slab(T, *sorted((s * (w / 2 + g), s * (w / 2 + a))), 0, h + g, -.02, z, col, .02)
        c.slab(T, -w / 2 - a, w / 2 + a, h + g, h + a, -.02, z, col, .02)
    n = round(h / .5)
    for i in range(n if not c.lod else 0):
        for s in (-1, 1): c.lozenge(T, s * (w / 2 + .22), h * (i + .5) / n, .15, .32, .26)
    for i in range(round(w / .5) if not c.lod else 0): c.lozenge(T, -w / 2 + .25 + i * .5, h + .22, .32, .15, .26)
    # The posts: panels of enamel, a sign in each.
    k = max(2, round(h / 1.35))
    for s in (-1, 1):
        x = s * (w / 2 + .99)
        for i in range(k):
            y0, y1 = .5 + (h - .3) * i / k, .5 + (h - .3) * (i + 1) / k - .14
            c.slab(T, x - .4, x + .4, y0, y1, deep - .02, deep + .03, 'gold', .012)
            c.slab(T, x - .34, x + .34, y0 + .06, y1 - .06, deep, deep + .04, ('lapis', 'teal')[(i + (s > 0)) % 2], 0)
            S = T @ at(x, (y0 + y1) / 2, deep + .04)
            if i % 3 == 0: c.sun(S, .2, 16)
            elif i % 3 == 1: c.lotus(S @ at(0, -.2, 0), .5, 0)
            else: bearer(c, S @ at(s * .04, -.45, 0), .88, i, -s)
