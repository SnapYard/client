"""What flies, or will: the wing on its rack, the hull in its cradle, the engine on its stand, and all that hangs under the vault. Each
stands or hangs on its own origin; what stands has its front to +z. `STANDS` in skyworks_plan.py says where."""
from skyworks_kit import *


def section(x, chord, thick, n=7):
    """A wing's section across: places as (along the chord, up), over the top from the front and back under."""
    up = [(chord * f, thick * 2.6 * (math.sqrt(f) * (1 - f)) * (1 - .15 * f)) for f in (i / n for i in range(n + 1))]
    return up + [(u, -v * .28) for u, v in reversed(up[1:-1])]


def wing(c):
    """It leans on its rack along the wall, front edge down, so that one sees into it and there is room to pass."""
    for z in (-5.0, -1.7, 1.7, 5.0):
        c.bar([(-1.0, .07, z), (.85, .07, z)], .16, .14, 'beam', (0, 0, 1), .2); c.bar([(-1.0, .1, z), (-.95, 2.75, z)], .12, .12, 'beam', (0, 0, 1), .2); c.bar([(.55, .1, z), (-.95, 2.6, z)], .1, .1, 'oak3', (0, 0, 1), .2)
        c.box(.68, .8, .1, .36, z - .12, z + .12, 'signal', .02)
    c.bar([(-1.0, 2.75, -5.4), (-1.0, 2.75, 5.4)], .12, .12, 'oak2', (0, 1, 0), .2)
    place(c, wing_itself, frame=at(-1.27, .98, 0) @ rot('Z', -62))
    if not c.lod:
        for k in range(18): c.bar([(-.06, .012, 0), (0, .06, .02), (.06, .03, .03)], .05, .008, 'spruce', (0, 0, 1), 0, at(c.rnd.uniform(-.8, .8), 0, c.rnd.uniform(-5.5, .6)) @ rot('Y', c.rnd.random() * 360))


def wing_itself(c):
    """A wing twelve meters long, half of it still ribs and half in canvas, still being built."""
    y = 1.25
    z0, z1 = -5.9, 5.9
    chord = lambda z: 2.9 - 1.1 * max(0, (z - z0) / (z1 - z0)) ** 2.2
    spot = lambda z, k=1.0: [(1.55 - u * k, y + v * k, z) for u, v in section(0, chord(z), .3)]
    n = 25 if not c.lod else 8
    for i in range(n + 1):
        z = z0 + (z1 - z0) * i / n
        if z > .8: continue
        p = spot(z)
        # A rib cut from thin board, with round holes that show as pale discs.
        top, low = p[:8], [p[0]] + p[8:][::-1] + [p[7]]
        c.skin([[(x, h, z + s) for x, h, _ in p] for s in (-.018, .018)], 'spruce', False)
        for s in (-1, 1): c.flat([(x, h, z + s * .019) for x, h, _ in p], 'spruce2', (0, 0, s))
        if not c.lod:
            for k in (1, 2, 4, 5):
                (a, h, _), (b, g, _) = p[k], p[(14 - k) % 14]
                r = abs(h - g) * .28; m = (h + g) / 2
                for s in (-1, 1): c.relief(at(a, m, z + s * .02) @ rot('Y', 0 if s > 0 else 180), disc(r, 8), .004, 'beam2')
    for f, r in ((.02, .07), (.28, .075), (.68, .06)):
        c.bar([(1.55 - chord(z) * f, y + .3 * (1 if .1 < f < .5 else .45 if f > .5 else .1), z) for z in (z0 - .1, z0 / 2, 0, z1 / 2, z1)], r * 1.5, r * 2, 'oak4', (1, 0, 0), .25)
    c.bar([(1.55 - chord(z) * .985, y + .01, z) for z in (z0 - .1, z0 / 2, 0, z1 / 2, z1)], .07, .05, 'oak4', (1, 0, 0), .25)
    # The part that is covered, with its stitches, and the canvas that waits to go on, thrown back over it.
    m = 8 if not c.lod else 3
    c.skin([[(x, h + .012, z) for x, h, _ in spot(z, 1.012)] for z in (.85 + (z1 - .85) * i / m for i in range(m + 1))], 'canvas')
    for i in range(9 if not c.lod else 0):
        z = 1.0 + i * .6; p = spot(z, 1.02); c.bar([(x, h + .018, z) for x, h, _ in p[:8]], .05, .012, 'cream', (0, 0, 1), 0)
    E = spot(z1); c.flat([(x, h, z1 + .01) for x, h, _ in E], 'signal', (0, 0, 1))
    c.skin([[(x, h + .02, z) for x, h, _ in spot(z, 1.02)][:14] for z in (z1 - 1.5, z1 - .02)], 'signal')
    def cloth(u, v): z = .82 - .75 * v; return 1.62 - 3.0 * u, y + .34 + .05 * math.sin(v * 7) * (1 - v * .4) - (2.2 * max(0, u - .92)) - .12 * abs(u - .35), z + .1 * math.sin(u * 8)
    c.cloth(cloth, 12, 5, 'sail')
    if c.lod: return
    # Wires and clamps.
    for z in (-5.6, -3.4, -1.2): c.bar([(1.2, y + .1, z), (-.9, y + .06, z + 2.0)], .012, .012, 'steel', (0, 1, 0), 0); c.bar([(-.9, y + .06, z), (1.2, y + .1, z + 2.0)], .012, .012, 'steel', (0, 1, 0), 0)
    for z in (-4.2, -2.4): c.box(1.45, 1.66, y - .1, y + .2, z - .05, z + .05, 'signal2', .015); c.rod((1.56, y - .3, z), (1.56, y - .1, z), .02, 'steel', 6)


def hull(c):
    """The body of a flying boat, keel and frames, half planked, in a cradle."""
    for z in (-2.1, .3, 2.5):
        c.bar([(-1.3, 0, z), (-1.3, .22, z)], .3, .2, 'beam'); c.bar([(1.3, 0, z), (1.3, .22, z)], .3, .2, 'beam'); c.bar([(-1.45, .14, z), (1.45, .14, z)], .28, .2, 'beam', (0, 0, 1))
        for s in (-1, 1): c.bar([(s * 1.05, .2, z), (s * .75, .95, z)], .24, .14, 'oak3', (0, 0, 1))
    n = 15 if not c.lod else 6
    L0, L1 = -3.1, 3.5
    def ring(z, k=1.0, a0=-1.15, a1=1.15, m=10):
        f = (z - L0) / (L1 - L0); w = 1.12 * k * math.sin(math.pi * min(1, .22 + f * .72)) ** .7 * (1 if f < .85 else 1 - (f - .85) * 2); h = 1.5 * k * (.75 + .25 * math.sin(math.pi * f))
        foot = .42 + .35 * max(0, f - .72) * 3
        return [(w * math.sin(a) * (1 if abs(a) < 1.6 else 1), foot + h * (1 - math.cos(a)) / (1 - math.cos(1.15)) * .85, z) for a in (a0 + (a1 - a0) * i / m for i in range(m + 1))]
    for i in range(n + 1):
        z = L0 + (L1 - L0) * i / n
        p = [Vector(q) for q in ring(z)]
        c.bar([q for q in p], .07, .09, 'spruce', (0, 0, 1), .2)
        if i % 5 == 0: c.bar([p[0], p[-1]], .08, .08, 'spruce2', (0, 0, 1), 0)
    c.bar([(0, ring(z)[5][1] - .06, z) for z in (L0 - .1, -1, 1, 2.6, L1 + .1)], .12, .2, 'beam', (1, 0, 0))
    for e in (0, 10): c.bar([ring(z)[e] for z in (L0, -1.5, .5, 2.2, L1)], .1, .1, 'oak4', (1, 0, 0))
    # Planks of cedar on the lower half, with copper nails.
    m = 6 if not c.lod else 3
    zs = [L0 + (L1 - L0) * i / m for i in range(m + 1)]
    planks = [(k, k + 1) for k in range(10) if k not in (0, 1, 9)] if not c.lod else [(2, 9)]
    for a, b in planks:
        end = m if a != 2 else m - 2
        rows = [[ring(z, 1.045)[a], ring(z, 1.045)[b], ring(z, 1.0)[b], ring(z, 1.0)[a]] for z in zs[:end + 1]]
        c.skin(rows, OAK[a % 6], False)
    if c.lod: return
    for a in (3, 5, 7):
        for z in zs[1:-1]: p = Vector(ring(z, 1.05)[a]); c.ball(at(*p), .022, 'copper', 5)
    c.bar([(-1.2, 1.9, -1.0), (1.35, 1.9, -1.0)], .3, .05, 'oak2', (0, 0, 1)); c.box(.35, .7, 1.93, 2.1, -1.1, -.9, 'signal', .03)


def engine(c):
    """Seven cylinders in a ring on a bed of iron, a hood over their pipes that burn, dials beside it, and a cage around the propeller."""
    for x in (-1.9, 2.2): c.box(x - .16, x + .16, 0, .35, -1.5, 1.2, 'blue3', .03)
    for z in (-.9, .6): c.ibeam((-2.0, .46, z), (2.4, .46, z), .26, .34, 'blue', (0, 0, 1), .05)
    X = .4
    for s in (-1, 1): c.bar([(X + s * .95, .6, -.4), (X + s * .32, 1.55, -.4)], .3, .16, 'blue2', (0, 0, 1)); c.bar([(X + s * .95, .6, .5), (X + s * .32, 1.55, .5)], .2, .14, 'blue2', (0, 0, 1))
    C = at(X, 1.75, 0)
    c.turned(C @ rot('X', 90), [(0, -.75), (.3, -.72), (.42, -.5), (.46, .3), (.4, .55), (.2, .68), (0, .7)], 20, 'steel')
    c.turned(C @ rot('X', 90), [(.47, -.1), (.52, -.08), (.52, .08), (.47, .1)], 20, 'brass', False)
    for k in range(7):
        R = C @ rot('Z', k * 360 / 7)
        fins = [(.2, .4)]
        for j in range(5): y = .5 + j * .1; fins += [(.24, y), (.24, y + .045), (.17, y + .05), (.17, y + .095)]
        c.turned(R, fins + [(.2, 1.02), (.2, 1.16), (.1, 1.2), (0, 1.2)], 12, 'gun' if False else 'blue2', False)
        if not c.lod: c.turned(R, [(.205, 1.0), (.23, 1.02), (.23, 1.08), (.205, 1.1)], 12, 'brass', False); c.rod(R @ Vector((.1, .45, .26)), R @ Vector((.1, 1.12, .2)), .022, 'copper', 6); c.rod(R @ Vector((-.1, .45, .26)), R @ Vector((-.1, 1.12, .2)), .022, 'copper', 6)
    c.pipe([C @ Vector((1.05 * math.cos(a), 1.05 * math.sin(a), -.32)) for a in (k * math.tau / 14 for k in range(15))], .07, 'copper', 8, .1, None)
    # The propeller faces the hall, in a cage of brass hoops.
    c.prop(C @ at(0, 0, .82) @ rot('Z', 24), 1.35, 3, 'spruce', 'signal')
    for r, col in ((1.52, 'signal'), (1.0, 'brass')): c.m.torus(r, .035, 32 if not c.lod else 14, 6, c.use(col), C @ at(0, 0, 1.18) @ rot('X', 90))
    if not c.lod:
        for k in range(12): a = k * math.tau / 12; c.bar([C @ Vector((.12 * math.cos(a), .12 * math.sin(a), 1.2)), C @ Vector((1.52 * math.cos(a), 1.52 * math.sin(a), 1.18))], .025, .025, 'steel', (0, 0, 1), 0)
        for s in (-1, 1): c.bar([(X + s * 1.1, .6, .95), C @ Vector((s * 1.08, -1.07, 1.18))], .07, .07, 'signal', (0, 0, 1))
    # Its three stacks, over which it burns, and the hood that takes the heat to the roof.
    for x in (-.6, .4, 1.4): c.pipe([(x * .7 + .12, 2.2, -.45), (x, 2.55, -.3), (x, 2.86, .25 - .02), (x, 3.0, .25)], .12, 'copper', 10, .2, None); c.turned(at(x, 2.92, .25), [(.15, 0), (.19, 0), (.19, .13), (.15, .13)], 12, 'brass', False); c.flame(at(x, 3.0, .25), .85)
    q = lambda w, y, a, b: [(X - w, y, a), (X + w, y, a), (X + w, y, b), (X - w, y, b)]
    c.skin([q(1.75, 4.0, -.55, 1.05), q(1.75, 4.25, -.55, 1.05), q(.5, 5.3, -.6, .3), q(.42, 6.6, -.7, .1)], 'copper', False); c.skin([q(.45, 5.2, -.55, .25), q(1.68, 4.2, -.48, .98), q(1.68, 4.0, -.48, .98)], 'blue3', False)
    for s in (-1, 1): c.bar([(X + s * 1.7, .5, -.5), (X + s * 1.7, 4.05, -.5)], .11, .11, 'blue', (0, 0, 1))
    c.bar([(X - 1.8, 4.04, 1.09), (X + 1.8, 4.04, 1.09)], .1, .14, 'brass', (0, 0, 1))
    if c.lod: return
    # A desk of dials, a tank, its pipes and a wheel.
    D = at(2.62, 0, .35)
    c.box(-.42, .42, 0, 1.0, -.3, .3, 'oak3', .03, D); c.skin([[(-.46, .98, .36), (.46, .98, .36), (.46, .98, -.34), (-.46, .98, -.34)], [(-.46, 1.08, .36), (.46, 1.08, .36), (.46, 1.72, -.24), (-.46, 1.72, -.24)]], 'night', False, D); 
    P = D @ at(0, 1.4, .06) @ rot('X', -43)
    for k, (x, y, r) in enumerate(((-.27, .16, .16), (.08, .16, .16), (-.27, -.2, .13), (.03, -.2, .13), (.31, -.02, .12))): c.gauge(P @ at(x, y, .03), r, 60 - k * 38)
    c.turned(at(-1.75, .5, -.35), [(0, 0), (.38, .02), (.42, .1), (.42, 1.2), (.34, 1.42), (0, 1.48)], 18, 'signal'); c.turned(at(-1.75, .5, -.35), [(.425, .3), (.45, .3), (.45, .4), (.425, .4)], 18, 'brass', False); c.turned(at(-1.75, .5, -.35), [(.425, .95), (.45, .95), (.45, 1.05), (.425, 1.05)], 18, 'brass', False)
    c.pipe([(-1.4, .75, -.2), (-.7, .75, -.2), (-.5, 1.3, -.3), (X - .3, 1.5, -.3)], .05, 'copper', 8, .15, None); c.handwheel(at(-1.75, 1.3, .06), .17, 'brass', .12)


# ---------------------------------------------------------------- what hangs
def glider(c, col='canvas', tail='signal', span_=4.6):
    """A sailplane of ribs and canvas; it flies toward +z. Its lines go up to the vault from `lines` places."""
    b = span_
    for s in (-1, 1):
        rows = []
        for i in range(8 if not c.lod else 3):
            f = i / (7 if not c.lod else 2); ch = 1.25 * (1 - .55 * f ** 1.6); x = s * (.12 + (b - .12) * f); y = .28 + .55 * f - .55 * f * f
            rows.append([(x, y + v * .8, .55 - .75 * f ** 2 - u) for u, v in section(0, ch, .12, 5)])
        c.skin(rows[:6] if not c.lod else rows[:2], col); c.skin(rows[5:] if not c.lod else rows[1:], tail)
        if c.lod: continue
        for i in range(1, 7):
            r = rows[i]; c.bar([(x, y + .012, z) for x, y, z in r[:6]], .03, .012, 'oak4', (1, 0, 0), 0)
        c.bar([(s * .1, -.12, .1), (s * b * .5, .41, .2)], .04, .05, 'oak4', (0, 0, 1), 0)
    c.skin([[(w * math.cos(a), h + g * math.sin(a), z) for a in (k * math.tau / 8 for k in range(8))] for z, w, g, h in ((1.75, .02, .02, .08), (1.5, .13, .15, .08), (.7, .24, .27, .06), (-.3, .2, .2, .08), (-1.8, .08, .09, .15), (-2.9, .04, .05, .2))], 'oak')
    c.skin([[(x, .2, z) for x, z in ((-1.0, -2.75), (0, -2.3), (1.0, -2.75), (0, -2.95))], [(x, .225, z) for x, z in ((-1.0, -2.75), (0, -2.3), (1.0, -2.75), (0, -2.95))]], tail, False)
    c.skin([[(s * .015, y, z) for y, z in ((.2, -2.3), (.95, -2.8), (.95, -3.1), (.15, -3.0))] for s in (-1, 1)], tail, False)
    if not c.lod: c.turned(at(0, .12, 1.62) @ rot('X', 90), [(.1, -.12), (.14, -.05), (.14, .04), (.1, .1)], 10, 'brass')


def ornithopter(c):
    """The old master's machine: two wings like a bat's, ribs of ash and red canvas between them."""
    for s in (-1, 1):
        root = Vector((s * .25, .1, .2)); elbow = Vector((s * 2.3, 1.25, .75)); tip = Vector((s * 5.6, .35, -.2))
        ends = [tip, Vector((s * 4.7, -.15, -1.55)), Vector((s * 3.4, -.05, -2.3)), Vector((s * 2.0, .0, -2.5)), Vector((s * .35, -.05, -2.0))]
        c.bar([root, elbow, tip], [.14, .13, .05], [.16, .15, .05], 'oak4', (0, 0, 1))
        for k, e in enumerate(ends[1:4]): m = (elbow + e) / 2 + Vector((0, .3, 0)); c.bar([elbow, m, e], [.08, .06, .03], [.08, .06, .03], 'oak4', (0, 0, 1))
        c.bar([root, ends[4]], .06, .06, 'oak4', (1, 0, 0))
        spokes = [[tip], *[[e] for e in ends[1:4]], [ends[4]]]
        for k in range(4):
            a, b = ends[k], ends[k + 1]
            o = elbow if k < 3 else elbow
            def face(u, v, a=a, b=b, o=o): e = a.lerp(b, v); e = e + (o - e) * .16 * math.sin(math.pi * v); m = o.lerp(e, u); return m + Vector((0, .3 * math.sin(math.pi * u) * 1.0 - .22 * math.sin(math.pi * v) * u, 0))
            n = 6 if not c.lod else 2
            c.skin([[face(max(.02, i / n), j / n) for j in range(n + 1)] + [face(max(.02, i / n), j / n) + Vector((0, -.02, 0)) for j in range(n, -1, -1)] for i in range(n + 1)], 'signal' if k % 2 == 0 else 'canvas')
        def inner(u, v): p = root.lerp(elbow, v); q = ends[4].lerp(ends[3], v); return p.lerp(q, u) + Vector((0, .12 * math.sin(math.pi * u), 0))
    c.skin([[(w * math.cos(a), h + w * 1.1 * math.sin(a), z) for a in (k * math.tau / 8 for k in range(8))] for z, w, h in ((1.9, .03, .1), (1.5, .16, .08), (.6, .3, .0), (-.8, .26, 0), (-2.2, .1, .1), (-3.2, .04, .15))], 'oak2')
    c.skin([[(x, y, z) for x, z in ((-1.25, -4.4), (-.1, -2.8), (.1, -2.8), (1.25, -4.4), (0, -4.1))] for y in (.13, .155)], 'signal', False)
    c.gear(at(.0, .42, .35) @ rot('Y', 90), .42, 16, .08, 'brass', 'brass', 5)


def kite(c, a=(1.0, 1.5), cols=('sailred', 'sail'), tail=2.6):
    """A kite that faces +z, with a tail of ribbons that moves."""
    w, h = a
    pts = [(0, h * .55), (w * .62, h * .12), (0, -h * .5), (-w * .62, h * .12)]
    solid_ = {'sailred': 'signal', 'sail': 'cream', 'sailblue': 'aqua', 'sailsun': 'sunny', 'sailnight': 'night'}
    for i in range(4):
        tri = [(0, h * .12), pts[i], pts[(i + 1) % 4]]
        for s in (-1, 1): c.flat([(x, y, .01 * s + .1 * (abs(x) < .01 and y == h * .12)) for x, y in tri], solid_[cols[i % 2]], (0, 0, s))
    c.bar([(0, h * .55, .0), (0, h * .12, .09), (0, -h * .5, .0)], .03, .03, 'oak4', (1, 0, 0), 0); c.bar([(-w * .62, h * .12, 0), (0, h * .12, .09), (w * .62, h * .12, 0)], .03, .03, 'oak4', (0, 1, 0), 0)
    if tail: c.streamer((0, -h * .5, 0), tail, .22, cols[0], .3)
    if tail and not c.lod: c.streamer((.05, -h * .5, .02), tail * .7, .16, cols[1], .3, .6)


def hung(c, make, x, y, z, turn=0, tilt=(0, 0), scale=1, lines=((-1.6, .4, 0), (1.6, .4, 0), (0, .3, -2.4)), **k):
    """Something in the air of the hall, with the lines that it hangs by."""
    M = at(x, y, z) @ rot('Y', turn) @ rot('X', tilt[0]) @ rot('Z', tilt[1]) @ Matrix.Scale(scale, 4)
    place(c, make, frame=M, **k)
    if c.lod: return
    for p in lines:
        q = M @ Vector(p)
        c.bar([q, (q.x * .92, vault_over(q.x * .92) - .1, q.z)], .022, .022, 'canvas2', (0, 0, 1), 0)


def aloft(c):
    """Everything under the vault. The way down the middle of the hall is free up to ten meters."""
    hung(c, ornithopter, 0.6, FLOOR + 14.0, MIDDLE(2) + .6, 8, (-6, 4), 1.12, ((-2.3, 1.25, .75), (2.3, 1.25, .75), (0, .15, -3)))
    hung(c, glider, -4.4, FLOOR + 13.2, MIDDLE(0) - .8, 24, (5, -9), 1.0)
    hung(c, glider, 4.8, FLOOR + 11.6, MIDDLE(1) + 1.2, -18, (4, 10), .9, col='cream', tail='aqua')
    hung(c, glider, 4.6, FLOOR + 13.4, MIDDLE(5) - 1.0, 14, (6, 8), 1.0, col='canvas', tail='sunny')
    hung(c, glider, -5.0, FLOOR + 12.2, MIDDLE(3) - 2.4, -16, (3, -8), .85, col='aqua', tail='cream')
    knots = ((0, .7, 0),)
    for x, dy, z, t, cols, a in ((-9.4, 12.0, -1.9, 60, ('sailred', 'sail'), (1.6, 2.3)), (9.6, 12.2, -5.0, -50, ('sailblue', 'sail'), (1.7, 2.4)), (8.0, 13.6, -2.4, -30, ('sailsun', 'sailred'), (1.2, 1.7)), (-9.0, 11.9, -14.0, 70, ('sailblue', 'sailsun'), (1.4, 2.0)), (9.2, 11.8, -13.4, -65, ('sailred', 'sailsun'), (1.4, 2.0)), (-8.8, 12.2, -23.5, 50, ('sailnight', 'sail'), (1.5, 2.1)), (-9.0, 12.0, -41.5, 60, ('sailred', 'sail'), (1.5, 2.2)), (9.0, 12.0, -44.0, -60, ('sailblue', 'sail'), (1.5, 2.2))):
        hung(c, kite, x, FLOOR + dy, z, t, (-14, 6), 1, knots, a=a, cols=cols)
    # Sails that hang in swags under the crown, across the hall, and move in the wind that comes through it.
    for k, (z, cols) in enumerate(((-BAY * 1 - 2.4, ('sail', 'sailred')), (-BAY * 4 + 1.6, ('sail', 'sailblue')), (-BAY * 6 + 2.6, ('sail', 'sailsun')))):
        for s in (-1, 1):
            a, b = arc(s * .30, -1.0), arc(s * .78, -1.2)
            def face(u, v, a=a, b=b, z=z): x = a[0] + (b[0] - a[0]) * v; y = a[1] + (b[1] - a[1]) * v - 1.0 * math.sin(math.pi * v); return x, y - 1.9 * u * (1 - .25 * math.sin(v * math.pi * 5) ** 2), z + .22 * math.sin(v * 21) * (.35 + u)
            c.cloth(face, 6, 40, cols[0])
            if not c.lod: c.cloth(face, 1, 40, cols[1], .012, (.8, .94, 0, 1), .014)
            c.bar([(a[0], a[1], z), (a[0], vault_over(abs(a[0])) - .1, z)], .03, .03, 'canvas2', (0, 0, 1), 0); c.bar([(b[0], b[1], z), (b[0], vault_over(abs(b[0])) - .1, z)], .03, .03, 'canvas2', (0, 0, 1), 0)
