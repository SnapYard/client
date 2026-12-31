"""The face of the Cinder Forge toward the sea: the water gate under its crest, with a portcullis drawn up over it; the wall with the
great window and the people's door; and the landing ground with what boats are tied to."""
from forge_kit import *
from forge_plan import *
from forge_floor import FLAT, bollard, tile
from forge_shell import anchor_plate
from forge_sluice import emblem
from forge_walls import WINDOW, belt, gable, stones

OUT = PORCH + .02
GATE_FACE = west(OUT)  # x is the hall's z backwards


def big_lamp(c, T, size=.62, reach=.95):
    """A lantern as big as a barrel on an arm of iron, that boats steer by. The arm starts at the frame's origin and comes out along z."""
    c.relief(T, [(-.2, -.55), (.2, -.55), (.2, .35), (-.2, .35)], .1, 'iron2', .02)
    c.bar([(0, 0, .06), (0, .12, reach * .5), (0, .05, reach)], .12, .16, 'iron2', (1, 0, 0), .3, T); c.bar([(0, -.45, .06), (0, -.02, reach * .62)], .08, .08, 'gun', (1, 0, 0), .2, T)
    c.lamp(T @ at(0, 0, reach), size, .12)


# ---------------------------------------------------------------- the water gate
def water_gate(c):
    T = GATE_FACE
    # The spandrels in courses, cut to the ring of the arch, and the flanks where the towers do not stand before them.
    ring = RADIUS + 1.0
    rows, y0 = 10, SPRING + 1.4
    if c.lod:
        for a, b, p, q in ((-6.3, 6.3, 13.1, PORCH_TOP), (-6.3, -4.4, 11.2, 13.1), (4.4, 6.3, 11.2, 13.1)): c.sheet(T, [(a, p), (b, p), (b, q), (a, q)], .03, 'basalt')
    else:
        for r in range(rows):
            p, q = y0 + (PORCH_TOP - y0) * r / rows, y0 + (PORCH_TOP - y0) * (r + 1) / rows
            d = p - SPRING
            free = math.sqrt(max(0, ring * ring - d * d)) if d < ring else 0
            for a, b in (((-6.32, -free), (free, 6.32)) if free else ((-6.32, 6.32),)):
                if b - a < .25: continue
                n = max(1, round((b - a) / 1.35)); marks = [a] + [a + (b - a) * (i + (.35 if r % 2 else 0)) / n for i in range(0 if r % 2 and n > 1 else 1, n)] + [b]
                for u, v in zip(marks, marks[1:]):
                    if v - u > .1: c.slab(T, u + .014, v - .014, p + .014, q - .014, -.02, c.rnd.choice((.03, .05, .07)), c.rnd.choice(STONES), .025)
    c.arch(T, 0, BED, SPRING, RADIUS, .5, .1, .92, 23, ('coping', 'basalt4', 'coping2'), 'coping')
    # An iron hoop outside the wedges, in plates bolted end to end, that runs down over the towers' feet.
    n = 18 if not c.lod else 9
    for i in range(n):
        a, b = math.pi * i / n + .006, math.pi * (i + 1) / n - .006
        q0, q1 = RADIUS + 1.38, RADIUS + 1.86
        p = lambda q, t: (q * math.cos(t), SPRING + q * math.sin(t))
        c.relief(T, [p(q0, a), p(q1, a), p(q1, b), p(q0, b)], .26, 'iron2', .03, -.05)
        c.relief(T, [p(q0 - .07, a), p(q0, a), p(q0, b), p(q0 - .07, b)], .3, 'brass', 0, -.05)
        if c.lod: continue
        c.relief(T, [p(q0 - .02, a - .035), p(q1 + .04, a - .035), p(q1 + .04, a + .035), p(q0 - .02, a + .035)], .34, 'gun', .012, .2)
        for t in (.25, .5, .75): c.rivet(T, *p((q0 + q1) / 2, a + (b - a) * t), .26, .075, 'brass')
    # The keystone carries a lion's share of the looks: an iron shield with a flame.
    c.relief(T, [(-.62, 11.9), (.62, 11.9), (.86, 13.5), (-.86, 13.5)], .5, 'iron2', .06, .1); c.relief(T, [(-.46, 12.06), (.46, 12.06), (.66, 13.34), (-.66, 13.34)], .56, 'red2', .03, .3)
    if not c.lod: flame_sign(c, T @ at(0, 12.2, .56), .95)
    for s in (-1, 1):  # springers: a pale block with a ring to moor by, and the tide's mark
        c.slab(T, *sorted((s * RADIUS, s * (RADIUS + 1.7))), SPRING - .3, SPRING + .22, -.05, .3, 'coping', .05)
        if not c.lod:
            P = T @ at(s * (RADIUS + .62), 2.2, .22); c.hub(P, .24, .16, 'iron2'); c.m.torus(.3, .05, 14, 6, c.use('steel'), P @ at(0, -.32, .1) @ rot('X', 90))
    portcullis(c, T)
    crest(c)


def flame_sign(c, T, tall):
    """Three tongues of brass."""
    tongue = [(0, 0), (.2, .06), (.32, .24), (.27, .46), (.14, .7), (.05, 1.0), (-.06, .78), (-.2, .56), (-.31, .34), (-.26, .12)]
    for x, k, col, z in ((-.22, .62, 'copper', .04), (.22, .62, 'copper', .04), (0, 1, 'brass', .08), (0, .5, 'glow', .11)): c.relief(T, [(x * tall + p * k * tall, q * k * tall) for p, q in tongue], z, col, .012, 0)


def portcullis(c, T):
    """The outer gate, drawn up: a grid of square bars shod with steel, between rails that go down into the water, under the girder
    that it hangs from."""
    low, high, z = 13.0, 16.1, .55
    n = 11
    for i in range(n):
        u = -5.6 + 11.2 * i / (n - 1)
        c.slab(T, u - .13, u + .13, low, high, z, z + .24, 'iron2', .04)
        if not c.lod: c.relief(T, [(u - .2, low + .05), (u + .2, low + .05), (u + .2, low - .12), (u, low - .72), (u - .2, low - .12)], z + .28, 'steel', .05, z - .03)
    for y in (13.35, 14.45, 15.55):
        c.slab(T, -5.85, 5.85, y - .14, y + .14, z + .24, z + .4, 'iron', .03)
        if not c.lod:
            for i in range(n): c.rivet(T, -5.6 + 11.2 * i / (n - 1), y, z + .4, .1, 'brass')
    for s in (-1, 1):  # the rails, and clamps that hold them to the towers
        a, b = sorted((s * 5.9, s * 6.5))
        c.slab(T, a, b, 13.0, 16.6, .1, z + .5, 'iron2', .04)
        a, b = sorted((s * 8.35, s * 8.8))
        c.slab(T, a, b, -2.7, 8.6, .02, .34, 'iron2', .04); c.slab(T, *sorted((s * 8.52, s * 8.63)), -2.7, 8.6, .34, .42, 'brass', .02)
    # The girder over it, with a wheel at either end and one chain to each.
    c.slab(T, -6.6, 6.6, 16.1, 17.0, -.4, .95, 'iron', .05)
    for y in (16.1, 16.92): c.slab(T, -6.7, 6.7, y - .06, y + .1, -.4, 1.05, 'iron2', .03)
    c.slab(T, -6.6, 6.6, 16.26, 16.32, .95, 1.0, 'brass', .01); c.slab(T, -6.6, 6.6, 16.74, 16.8, .95, 1.0, 'brass', .01)
    if not c.lod: c.rivets(T, -6.4, 16.53, 6.4, 16.53, .4, .95, .07, 'steel')
    for s in (-1, 1):
        P = T @ at(s * 5.0, 17.75, .5)
        c.gear(P, .85, 20, .3, 'iron2', 'brass', 6)
        for d in (-.32, .32): c.relief(P @ at(0, 0, d - .05), [(-.5, -.85), (.5, -.85), (.16, .22), (-.16, .22)], .1, 'red2', .02)
        if not c.lod: c.chain(P @ Vector((-s * .72, -.1, 0)), P @ Vector((-s * .72, -2.1, 0)), .42)


def crest(c):
    """Over the gate, for every ship to see: the flame and the anvil in their ring of teeth, taller than three people, on a gable of
    plate with fire behind it. It is held up from behind by raking struts."""
    x, y, r = OUT - .75, 20.3, 2.95
    side = [(-6.2, 17.0), (6.2, 17.0), (6.0, 17.6), (4.3, 18.5), (3.75, 20.3), (3.3, 22.0), (2.0, 23.4), (0, 24.0), (-2.0, 23.4), (-3.3, 22.0), (-3.75, 20.3), (-4.3, 18.5), (-6.0, 17.6)]
    c.m.prism([(-u, v) for u, v in side], x - .5, x, c.use('iron'), 0)
    T = west(x)
    c.ribbon(T, side[2:-1] + [side[-1]], .3, .3, 'iron2'); c.ribbon(T, [(p * .955, 17 + (q - 17) * .965) for p, q in side[2:]], .09, .34, 'brass')
    B = west(x - .5) @ rot('Y', 180)
    c.ribbon(B, side[2:], .3, .2, 'iron2')
    for k in range(3): c.slab(B, -5.0 + k * .8, 5.0 - k * .8, 18.4 + k * 1.7, 18.6 + k * 1.7, 0, .18, 'iron2', .02)
    c.ring(T @ at(0, y, .1), r * 1.17, .34, .2, 'gun', 40 if not c.lod else 16); c.relief(T, disc(r * 1.08, 40 if not c.lod else 16, 0, y), .12, 'ember')
    emblem(c, T @ at(0, y, .18), r)
    if not c.lod:
        for i in range(20): R = T @ at(0, y, 0) @ rot('Z', i * 18); c.rivet(R, r * 1.12, 0, .2, .07, 'brass')
        for s in (-1, 1):  # scrolls of iron at its feet
            line = [(s * (5.7 - .85 * t * math.cos(t * 5.2) - .3), 18.0 + .3 + .55 * t * math.sin(t * 5.2)) for t in (k / 14 for k in range(4, 15))]
            c.ribbon(T, line, .14, .24, 'bronze2')
    for s in (-1, 1):
        c.bar([(x - .5, 21.6, s * 2.3), (FACE + .1, 17.0, s * 2.9)], .3, .36, 'iron2', (0, 0, 1), .3); c.bar([(x - .5, 18.8, s * 3.6), (FACE + .1, 16.2, s * 3.6)], .24, .3, 'iron2', (0, 0, 1), .3)
        c.lamp(at(x + .3, 17.02, s * 3.65), .5)
    # The deck behind it, on top of the porch.
    c.box(FACE - .1, PORCH + .5, PORCH_TOP, PORCH_TOP + .4, -6.35, 6.35, 'coping2', .05)


# ---------------------------------------------------------------- the wall
def wall(c):
    """North of the water gate: courses of basalt with pale corners, a girder, the great window over the door, iron up to the roof."""
    T = west(FACE)
    d0, d1, top = -DOOR[1], -DOOR[0], DOOR[2]
    w0, w1, low, high = -WINDOW[1], -WINDOW[0], WINDOW[2], WINDOW[3]
    end, near, roofline = -NORTH, -TOWERS[0][0] - .1, 14.4
    holes = [(d0 - .3, d1 + .3, 0, top + .3), (w0 - .3, w1 + .3, low - .35, high + .35)]
    c.slab(T, near, d0 - .5, FLOOR, FLOOR + .7, 0, .3, 'coping2', .06); c.slab(T, d1 + .5, end, FLOOR, FLOOR + .7, 0, .3, 'coping2', .06)
    stones(c, T, near, end, FLOOR + .7, 7.75, holes, 1.5, .76); stones(c, T, near, end, 8.55, roofline, holes, 1.35, .66)
    for k in range(8 if not c.lod else 0):  # its corner
        y0, y1 = FLOOR + .7 + k * 1.52, FLOOR + .7 + (k + 1) * 1.52 - .03
        wide = 1.15 if k % 2 else .7
        if not 7.4 < (y0 + y1) / 2 < 8.7: c.slab(T, end - wide, end + .08, y0, y1, 0, .14, 'coping2' if k % 2 else 'coping', .04); c.slab(south(NORTH), -FACE - .08, -FACE + (1.85 - wide), y0, y1, 0, .1, 'coping2' if k % 2 else 'coping', .04)
    belt(c, T, near, end + .1); belt(c, T, near, end + .1, (roofline, roofline + .6))
    gable(c, T, True, near, end, roofline + .6, .02)
    gable(c, T, True, -SOUTH, 6.4, 16.0, .02)
    stones(c, T, -SOUTH, -6.3, 9.4, 16.0, (), 1.4, .7)
    # The edge of the roof, that follows the gable.
    line = [(-24.9 - .9, 16.0), (-13.4, 20.3), (-13.25, 18.5), (-4.3, 22.3), (-4.3, 24.55), (0, 25.75), (4.3, 24.55), (4.3, 22.3), (SOUTH + .6, 16.5)]
    line = [(-25.8, roof_at(-25.7) + .35), (-13.35, roof_at(-13.4) + .35), (-13.25, roof_at(-13.2) + .35), (-4.35, roof_at(-4.3) + .35), (-4.2, roof_at(-4.1) + .35), (0, roof_at(0) + .35), (4.2, roof_at(4.1) + .35), (4.35, roof_at(4.3) + .35), (SOUTH + .6, roof_at(SOUTH) + .35)]
    for (a, p), (b, q) in zip(line, line[1:]):
        c.bar([(FACE + .24, p, a), (FACE + .24, q, b)], .5, .78, 'iron2', (1, 0, 0), .2); c.bar([(FACE + .5, p + .3, a), (FACE + .5, q + .3, b)], .1, .12, 'brass', (1, 0, 0), 0); c.bar([(FACE + .5, p - .28, a), (FACE + .5, q - .28, b)], .08, .1, 'brass', (1, 0, 0), 0)
        n = round(abs(b - a) / .7) if not c.lod else 0
        for i in range(n): t = (i + .5) / n; c.rivet(T, -(a + (b - a) * t), p + (q - p) * t, .49, .07, 'steel')
    window(c, T, w0, w1, low, high)
    door(c, T, d0, d1, top)
    mains(c, T)


def window(c, T, w0, w1, low, high):
    for a, b, p, q in ((w0 - .4, w0, low - .4, high + .4), (w1, w1 + .4, low - .4, high + .4), (w0, w1, low - .4, low), (w0, w1, high, high + .4)): c.plate(T, a, b, p, q, -.25, .55, 'iron2', .5, .06, .12, .03, 'brass')
    c.slab(T, w0 - .6, w1 + .6, low - .62, low - .38, 0, .62, 'coping', .05)
    for i in range(1, 6): u = w0 + (w1 - w0) * i / 6; c.slab(T, u - .1, u + .1, low, high, -.3, .12, 'iron2', .03); c.slab(T, u - .03, u + .03, low, high, .12, .17, 'brass', 0)
    for y in (low + 1.6, low + 3.2): c.slab(T, w0, w1, y - .07, y + .07, -.22, .06, 'iron', .02)
    if c.lod: return
    # A hood of green copper over it on brackets, in sheets with seams.
    y = high + .5
    c.skin([[(u, y + .75, .05), (u, y + .85, .05), (u, y + .22, 1.5), (u, y + .1, 1.5)] for u in (w0 - .7, w1 + .7)], 'verdi2', False, T)
    for i in range(11): u = w0 - .6 + (w1 - w0 + 1.2) * i / 10; c.bar([(u, y + .88, .05), (u, y + .25, 1.52)], .06, .06, 'verdi', (1, 0, 0), 0, T)
    c.bar([(w0 - .72, y + .15, 1.53), (w1 + .72, y + .15, 1.53)], .08, .14, 'brass', (0, 0, 1), .2, T)
    for i in range(5): u = w0 - .3 + (w1 - w0 + .6) * i / 4; c.bar([(u, y - .4, .1), (u, y - .3, .7), (u, y + .14, 1.4)], .1, .1, 'iron2', (1, 0, 0), .2, T)


def door(c, T, d0, d1, top):
    """The people's door on the landing ground, under a canopy of copper with a lamp on either side."""
    for a, b in ((d0 - .55, d0), (d1, d1 + .55)): c.plate(T, a, b, FLOOR, top + .4, -.1, .5, 'iron2', .45, .06, .13, .03, 'brass'); c.slab(T, *((b - .1, b) if a < d0 else (a, a + .1)), FLOOR, top, -.1, .46, 'brass', .02)
    c.plate(T, d0 - .55, d1 + .55, top, top + .7, -.1, .56, 'red2', .4, .06, .13, .03, 'brass')
    for U, u, v in ((north(-d1), HALL[1], FACE), (south(-d0), -FACE, -HALL[1])): stones(c, U, u, v, FLOOR + .7, top, (), .75, .72, .02); c.slab(U, u, v, FLOOR, FLOOR + .7, 0, .08, 'coping2', .03)
    mid = (d0 + d1) / 2
    if not c.lod: flame_sign(c, T @ at(mid, top + .06, .5), .56)
    y = top + .95
    k = 6 if not c.lod else 3
    curve = [(.1 + 2.3 * math.sin(t), y + 1.0 * math.cos(t)) for t in (i / k * math.pi / 2 for i in range(k + 1))]
    for (a, p), (b, q) in zip(curve, curve[1:]): c.skin([[(u, p, a), (u, p + .1, a), (u, q + .1, b), (u, q, b)] for u in (d0 - 1.0, d1 + 1.0)], 'verdi2', False, T)
    if not c.lod:
        for i in range(8): u = d0 - .94 + (d1 - d0 + 1.88) * i / 7; c.bar([(u, p + .12, a) for a, p in curve], .06, .07, 'verdi', (1, 0, 0), 0, T)
    c.bar([(d0 - 1.02, y + .02, 2.42), (d1 + 1.02, y + .02, 2.42)], .09, .18, 'brass', (0, 0, 1), .2, T)
    for u in (d0 - .8, d1 + .8):
        c.bar([(u, top - 1.0, .1), (u, top - .3, 1.0), (u, y - .02, 2.2)], .14, .14, 'iron2', (1, 0, 0), .3, T); c.lamp(T @ at(u, top - .55, 1.55), .46, .1)


def mains(c, T):
    """Pipes along the wall: one of copper that goes up and over the window, and a green one with a wheel to shut it."""
    e = -NORTH
    c.pipe([T @ Vector(p) for p in ((e - .9, FLOOR, .75), (e - .9, 14.95, .75), (12.9, 14.95, .75))], .36, 'copper', 14, 1.0, 'brass', 3.0)
    c.pipe([T @ Vector(p) for p in ((e - 1.9, FLOOR, .6), (e - 1.9, 7.0, .6), (e - 6.4, 7.0, .6), (e - 6.4, FLOOR, .6))], .2, 'verdi', 10, .6, 'brass', 2.4)
    c.handwheel(T @ at(e - .9, 4.4, 1.1), .52, 'red', .3); c.handwheel(T @ at(e - 6.4, 3.6, .8), .34, 'red', .2)
    if not c.lod: c.gauge(T @ at(e - 1.9, 4.3, .8), .26, 20)
    for y in (11.4, 5.8): anchor_plate(c, T, e - 2.9 if y > 8 else e - 3.9, y, .5)


# ---------------------------------------------------------------- the landing ground
CIRCLE = 34.0, -16.4, 4.4


def apron(c):
    """Paving on a wall of its own that goes down to the sea's bed: basalt setts with a pale curb, and in the middle the ring of iron and
    brass that whatever comes by air sets down on."""
    a, b, n, s = APRON
    cx, cz, r = CIRCLE
    mass_top = FLOOR - .08
    c.box(a, b, -6.9, mass_top, n, s, 'mortar', 0)
    if c.lod: c.flat([(x, FLOOR, z) for x, z in ((a, n), (b, n), (b, s), (a, s))], 'basalt4', (0, 1, 0))
    else:
        rows, cols = 15, 9
        for j in range(rows):
            for i in range(cols + (j % 2)):
                x0, x1 = a + .1 + (b - a - .9) * max(0, i - .5 * (j % 2)) / cols, a + .1 + (b - a - .9) * min(cols, i + 1 - .5 * (j % 2)) / cols
                z0, z1 = n + .7 + (s - n - 1.4) * j / rows, n + .7 + (s - n - 1.4) * (j + 1) / rows
                far = [math.hypot(x - cx, z - cz) for x in (x0, x1) for z in (z0, z1)]
                if max(far) < r + .2: continue
                tile(c, x0 + .02, x1 - .02, z0 + .02, z1 - .02, FLOOR - c.rnd.choice((0, .006, .012)), c.rnd.choice(('basalt', 'basalt4', 'basalt2', 'plate2', 'basalt')), .07, .02)
    k = 40 if not c.lod else 14
    D = FLAT @ at(cx, -cz, 0)
    for q, y, col in ((r, FLOOR + .03, 'iron2'), (r - .5, FLOOR + .045, 'basalt3'), (r * .5, FLOOR + .06, 'plate2')): c.relief(D, disc(q, k), y, col, .02, FLOOR - .1)
    for q in (r - .06, r - .5, r * .5): c.ring(D @ at(0, 0, FLOOR + .05), q + .05, .1, .05, 'brass', k)
    if not c.lod:
        for i in range(16):
            R = D @ rot('Z', i * 22.5); c.rivet(R, r - .28, 0, FLOOR + .03, .09, 'brass')
            long = r - .85 if i % 4 == 0 else r - 1.5
            c.relief(R, [(-.05 if i % 4 else -.16, r * .5 + .1), (.05 if i % 4 else .16, r * .5 + .1), (0 if i % 4 == 0 else .05, long), (0 if i % 4 == 0 else -.05, long)][:4 if i % 4 else 3], FLOOR + .06, 'brass' if i % 4 == 0 else 'bronze2', .006, FLOOR)
        flame_sign(c, D @ at(0, -.95, FLOOR + .06), 1.9)
        for i in range(24): R = D @ rot('Z', i * 15); c.relief(R, [(-.1, 1.75), (.1, 1.75), (.1, 1.95), (-.1, 1.95)], FLOOR + .075, 'gun', .008, FLOOR)
    for x0, x1, z0, z1, m in ((b - .75, b + .1, n, s, 'z'), (a + 6.5, b - .75, s - .7, s + .1, 'x'), (a, b - .75, n - .1, n + .65, 'x')):  # the curb
        k = round((z1 - z0 if m == 'z' else x1 - x0) / 1.5) if not c.lod else 1
        for i in range(k):
            box = (x0, x1, z0 + (z1 - z0) * i / k + .012, z0 + (z1 - z0) * (i + 1) / k - .012) if m == 'z' else (x0 + (x1 - x0) * i / k + .012, x0 + (x1 - x0) * (i + 1) / k - .012, z0, z1)
            c.box(box[0], box[1], FLOOR - .4, FLOOR + .24, box[2], box[3], ('coping', 'coping2')[i % 2], .04)
            if i and not c.lod: c.box(*((box[0] + .3, box[0] + .42, FLOOR + .23, FLOOR + .25, box[2] - .22, box[2] + .22) if m == 'z' else (box[0] - .22, box[0] + .22, FLOOR + .23, FLOOR + .25, box[2] + .3, box[2] + .42)), 'iron2', 0)
    # Its walls: courses with buttresses between them, green where the tide comes.
    for T, u0, u1 in ((west(b), -s, -n), (north(s), a + 6.4, b), (south(n), -b, -a - 3.2)):
        stones(c, T, u0, u1, -1.3, FLOOR - .4, (), 1.6, .68); c.sheet(T, [(u0, -6.9), (u1, -6.9), (u1, -1.3), (u0, -1.3)], .02, 'basalt3')
        c.slab(T, u0, u1, .1, .34, 0, .12, 'verdi2', .03); c.slab(T, u0, u1, -.5, .1, 0, .09, 'moss', .03)
        k = max(2, round((u1 - u0) / 4.4))
        for i in range(k + 1):
            u = u0 + .45 + (u1 - u0 - .9) * i / k
            c.skin([[(u + p * .5, y, z) for p, z in ((-1, -.1), (1, -.1), (1, d), (-1, d))] for y, d in ((-6.9, 1.4), (.5, .5), (FLOOR - .42, .34))], 'basalt4', False, T); c.slab(T, u - .56, u + .56, FLOOR - .62, FLOOR - .4, 0, .42, 'coping2', .04)
            if i and not c.lod: v = u - (u1 - u0 - .9) / k / 2; c.box(v - .19, v + .19, -1.2, FLOOR + .1, .1, .42, 'wood', .05, T); c.box(v - .22, v + .22, -.2, -.05, .1, .46, 'iron2', .02, T); c.box(v - .22, v + .22, .95, 1.1, .1, .46, 'iron2', .02, T)
    for z in (-22.4, -18.9, -13.9, -10.4): bollard(c, b - 1.35, z)
    for x in (35.0, 37.3): bollard(c, x, s - 1.35)


def moorings(c):
    """Piles that stand in the water before the gate, three together under an iron cap, each with a lamp: they show a ship the way in."""
    for x, z in DOLPHINS:
        for k in range(3):
            t = k * math.tau / 3 + .4; p = (x + .62 * math.cos(t), z + .62 * math.sin(t)); q = (x + .3 * math.cos(t), z + .3 * math.sin(t))
            c.rod((p[0], -7, p[1]), (q[0], 2.5, q[1]), .24, 'wood' if k else 'wood2', 10)
        c.turned(at(x, 0, z), [(.66, 2.0), (.72, 2.02), (.72, 2.3), (.62, 2.36), (.5, 2.62), (.2, 2.7), (.16, 3.3), (0, 3.3)], 12, 'iron2'); c.turned(at(x, 0, z), [(.72, 2.1), (.76, 2.12), (.76, 2.2), (.72, 2.22)], 12, 'brass', False)
        c.turned(at(x, 0, z), [(.6, -.4), (.68, -.38), (.68, .3), (.6, .32)], 10, 'moss')
        c.lamp(at(x, 3.28, z), .55)


def front(c):
    for make in (water_gate, wall, apron, moorings): make(c)
