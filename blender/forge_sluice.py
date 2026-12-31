"""The sluice gate, the wall it stands in, and the wheels, chains and weights that lift it. What the hall has been working for lies
behind it, so everything on this wall points at it."""
from forge_kit import *
from forge_plan import *
from forge_walls import EAVES, X0, Z0, Z1, column, gable, stones

LINTEL = 12.5, 14.2
SHEAVES = -8.6, 4.4  # where the two great wheels are, along z
HANG = -5.4, 5.22  # and the chains that the gate hangs by, over the water: a ship goes out between them, and people walk by the north post
AXLE = 16.3


def west_wall(c):
    T = west(X0)
    a, b, top = OPENING
    n, s = -a, -b  # its north and south edges in the wall's own frame
    stones(c, T, n + 1.3, -Z0, FLOOR + .6, 10.6); stones(c, T, n + 1.3, -Z0, 10.6, EAVES, (), 1.15, .56)
    c.slab(T, n + 1.3, -Z0, FLOOR, FLOOR + .6, -.01, .2, 'coping2', .05)
    c.slab(T, n + 1.3, -Z0, EAVES, EAVES + .3, 0, .3, 'coping2', .04)
    gable(c, T, True, n + 1.3, -Z0, EAVES + .3)
    c.sheet(T, [(s, LINTEL[1]), (n + 1.3, LINTEL[1]), (n + 1.3, 18.6), (s, 18.6)], 0, 'soot')
    gable(c, T, True, s, n + 1.3, 18.6)
    # The posts at its sides: plates over plates, with a groove that the gate runs in, and a brass edge toward it.
    for x0, x1 in ((n, n + 1.3), (s, s + .34)):
        c.slab(T, x0, x1, FLOOR if x0 > 0 else .85, LINTEL[0], -.2, .62, 'iron', .03)
        c.slab(T, *((x0, x0 + .14) if x0 > 0 else (x1 - .14, x1)), 0, LINTEL[0], -.2, .74, 'brass', .025)
        if x0 > 0:
            for k in range(6): c.plate(T, x0 + .22, x1 - .08, FLOOR + .15 + k * 1.8, FLOOR + 1.8 + k * 1.8, .62, .08, 'iron2', .5, .06, .12)
        for y in (3.4, 6.1, 8.8, 11.5):  # clamps over the groove
            c.slab(T, x0 - (.18 if x0 > 0 else 0), x1 + (.18 if x0 < 0 else 0), y - .22, y + .22, .6, .84, 'gun', .04)
            if not c.lod: c.rivets(T, x0 + .1, y, x1 - .1, y, .36, .84, .075, 'brass')
    # The lintel: a box girder with a course of brass, and a slot for each chain.
    y0, y1 = LINTEL
    c.slab(T, s, n + 1.42, y0, y1, -.1, .8, 'iron2', .04)
    for p, q, z in ((y0, y0 + .16, .95), (y1 - .16, y1, .95)): c.slab(T, s, n + 1.46, p, q, .7, z, 'iron', .03)
    c.slab(T, s, n + 1.44, y0 + .16, y0 + .24, .7, .9, 'brass', .015); c.slab(T, s, n + 1.44, y1 - .24, y1 - .16, .7, .9, 'brass', .015)
    k = 12
    for i in range(k + 1):
        x = s + .2 + (n - s + 1.0) * i / k
        c.slab(T, x - .09, x + .09, y0 + .24, y1 - .24, .8, .92, 'iron', .02)
        if i < k and not c.lod:
            w = (n - s + 1.0) / k; c.slab(T, x + .2, x + w - .2, y0 + .42, y1 - .42, .8, .84, 'red2', .02)
            for p in (x + .28, x + w - .28):
                for q in (y0 + .5, y1 - .5): c.rivet(T, p, q, .84, .05, 'brass')
    c.flat([T @ Vector(p) for p in ((s, y0, -1.3), (n, y0, -1.3), (n, y0, .8), (s, y0, .8))], 'iron', (0, -1, 0))
    machinery(c)
    # A great fan in the gable, with the fire of the mountain behind it.
    F = T @ at(0, 21.4, 0)
    c.turned(F @ rot('X', 90), [(2.05, 0), (2.05, .4), (1.8, .4), (1.75, .05), (0, .05)], 28, 'iron2'); c.relief(F, disc(1.7, 20), .1, 'ember', 0, .06)
    for i in range(9):
        B = F @ rot('Z', i * 40); c.skin([[(.3 * q, .35, .16 + .1 * z), (.3 * q + .06, 1.68, .14 + .2 * z), (.3 * q + .5, 1.6, .14 + .24 * (1 - z)), (.3 * q + .28, .35, .16 + .1 * (1 - z))] for q, z in ((0, 0), (.08, .25))], 'iron', False, B)
    c.hub(F @ at(0, 0, .3), .42, .34, 'brass')


def machinery(c):
    """Two wheels turn the drums that the gate hangs from; a third between them drives both. Their weights hang at the gate's sides."""
    x, y = 1.05, AXLE
    side = lambda z, dx=0: at(x + dx, y, z) @ rot('Y', 90)
    for z, turn in zip(SHEAVES, (0, 6)):
        c.gear(side(z) @ rot('Z', turn), 1.95, 30, .34, 'iron2', 'brass', 6)
        c.turned(side(z, -.45) @ rot('X', 90), [(0, -.3), (.95, -.3), (.95, -.2), (.74, -.16), (.74, .16), (.95, .2), (.95, .3), (0, .3)], 18, 'gun')
        for s in (-1, 1): c.bar([(x - .1, 14.2, z + s * .95), (x - .1, y + .2, z + s * .2)], .5, .22, 'iron', (1, 0, 0), .2)
        c.box(.0, x + .55, y - .22, y + .22, z - .22, z + .22, 'iron', .03); c.hub(side(z, .5), .42, .3, 'brass')
        # The chain that goes down through the lintel to the gate, and the one that goes to the weight.
        out = -1 if z < 0 else 1
        c.chain((x - .45, y, z + out * .82), (x - .45, LINTEL[1] - .1, z + out * .82), .42, 'gun')
        end = OPENING[0] - .62 if z < 0 else Z1 - .72
        c.chain((x - .1, y + .2, z + out * 1.6), (x - .1, 17.6, end), .36); c.turned(at(x - .1, 17.35, end) @ rot('Y', 90) @ rot('X', 90), [(0, -.12), (.32, -.12), (.26, 0), (.32, .12), (0, .12)], 14, 'brass')
        c.bar([(0, 17.35, end), (x + .15, 17.35, end)], .16, .16, 'iron', (0, 1, 0), .2)
        low = 9.4 if z < 0 else 11.7
        c.chain((x - .1, 17.05, end), (x - .1, low + 1.55, end), .36)
        weight(c, x - .1, low, end)
    mid = sum(SHEAVES) / 2
    c.gear(side(mid) @ rot('Z', 3), 1.7, 26, .34, 'bronze2', 'steel', 6); c.box(0, x + .5, y - .2, y + .2, mid - .2, mid + .2, 'iron', .03)
    for s in (-1, 1):  # the shafts and small wheels between them
        z = mid + s * 3.13
        c.gear(side(z, .02) @ rot('Z', 9), 1.45, 22, .3, 'iron', 'steel', 5); c.box(0, x + .4, y - .16, y + .16, z - .16, z + .16, 'iron2', .03)
    c.bar([(.45, y - .0, SHEAVES[0] - 1.2), (.45, y - .0, SHEAVES[1] + 1.2)], .16, .16, 'steel', (1, 0, 0), .3)
    c.pipe([(.35, 14.9, -9.9), (.35, 14.9, -3.2), (.35, 14.9, 5.2)], .16, 'verdi', 10, every=3.2)


def weight(c, x, y, z):
    """Cast blocks on a rod, with an eye on top."""
    for k in range(4): c.box(x - .34, x + .34, y + k * .36, y + k * .36 + .33, z - .4, z + .4, ('iron2', 'gun')[k % 2], .05)
    c.box(x - .36, x + .36, y + 1.46, y + 1.54, z - .42, z + .42, 'brass', .02); c.rod((x, y - .14, z), (x, y + 1.7, z), .06, 'steel', 8)


# ---------------------------------------------------------------- the gate itself, x across, y up from its foot, the hall at +z
W, H = GATE[3] / 2, GATE[4]
EMBLEM = 9.55  # how high its middle is


def emblem(c, T, r):
    """The sign of the forge: a flame over an anvil in a ring with teeth."""
    k = 24
    ring = [(q * math.cos((i + f) * math.tau / k), q * math.sin((i + f) * math.tau / k)) for i in range(k) for f, q in ((-.3, r * .93), (-.17, r * 1.05), (.17, r * 1.05), (.3, r * .93))]
    c.relief(T, ring, .2, 'iron2', .03); c.relief(T, disc(r * .9, 40), .28, 'brass', .04, .1); c.relief(T, disc(r * .82, 40), .3, 'soot', 0, .1)
    for i in range(12 if not c.lod else 0): c.rivet(T @ rot('Z', i * 30 + 15), r * .985, 0, .2, .085, 'brass')
    for i in range(24 if not c.lod else 0):  # rays between the ring and the flame
        R = T @ rot('Z', i * 15); long = .79 if i % 2 else .74
        c.relief(R, [(-r * .02, r * .64), (r * .02, r * .64), (r * .034, r * long), (-r * .034, r * long)], .36, 'bronze2', .01, .3)
    c.relief(T, disc(r * .6, 32), .34, 'red2', .02, .3); c.ring(T @ at(0, 0, .34), r * .62, r * .045, .12, 'brass', 32)
    tongue = lambda s, lean, w: [(x * s * w + lean * y * y * s, y * s) for x, y in ((0, 0), (.2, .06), (.32, .24), (.27, .46), (.14, .7), (.05, 1.0), (-.06, .78), (-.2, .56), (-.31, .34), (-.26, .12))]
    B = T @ at(0, -r * .2, 0)
    for s, x, lean, w, col, z in ((.5, -.2, -.35, 1.0, 'copper', .42), (.5, .2, .35, 1.0, 'copper', .42), (.74, 0, .0, 1.05, 'brass', .5), (.42, 0, .1, .95, 'glow', .56)): c.relief(B @ at(x * r, 0, 0), [(p * r, q * r) for p, q in tongue(s, lean, w)], z, col, .02, .34)
    # The anvil.
    a = [(-.42, -.2), (-.2, -.24), (-.13, -.36), (-.13, -.42), (-.25, -.5), (.25, -.5), (.13, -.42), (.13, -.36), (.2, -.26), (.32, -.2), (.32, -.12), (-.42, -.12)]
    c.relief(T, [(x * r * 1.05, y * r + .02) for x, y in a], .56, 'steel', .035, .34)


def face(c, T, front=True):
    """One side of it: a frame, five bays of plate between ribs, and the sign. On the hall's side channels run around that; on the dock's
    the bolts that hold the gate shut meet in it, and the heat of those channels shows through slots."""
    xs = [-W, -5.5, -3.0, 3.0, 5.5, W]
    ys = [0, 3.4, 6.55, 9.55, 12.55, H]
    c.sheet(T, [(-W, 0), (W, 0), (W, H), (-W, H)], .1, 'soot')
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        for j, (p, q) in enumerate(zip(ys, ys[1:])):
            if i == 2 and j in (2, 3): continue
            col = 'red' if (i + j) % 2 else 'red2'
            for u, v in (((a, b),) if b - a < 4 else ((a, (a + b) / 2), ((a + b) / 2, b))):
                c.plate(T, u + .24, v - .24, p + .24, q - .24, .1, .07, col, .46, .055, .13, .03, 'steel')
                # A brace across each panel, leaning toward the middle.
                if i != 2 and not c.lod:
                    s = 1 if (a + b) / 2 < 0 else -1
                    l, r = (u + .36, v - .36) if s * (1 if j < 3 else -1) > 0 else (v - .36, u + .36)
                    c.ribbon(T, [(l, p + .36), (r, q - .36)], .2, .26, 'iron2', .16)
    for x in xs:
        a, b = max(-W, x - .24), min(W, x + .24)
        c.slab(T, a, b, 0, H, .1, .34, 'iron2', .03); c.slab(T, a + .13, b - .13, 0, H, .34, .42, 'gun', .02)
    for y in ys:
        a, b = max(0, y - .24), min(H, y + .24)
        c.slab(T, -W, W, a, b, .1, .38, 'iron', .03)
        c.slab(T, -W, W, (a + b) / 2 - .05, (a + b) / 2 + .05, .38, .43, 'brass', .015)
        for x in xs[1:-1]:
            c.hub(T @ at(x, (a + b) / 2, .42), .24, .16, 'brass')
    for x0 in (-1, 1):  # bosses down both edges
        c.rivets(T, x0 * (W - .11), .5, x0 * (W - .11), H - .5, .6, .42, .07, 'brass')
    if c.lod: emblem(c, T @ at(0, EMBLEM, .1), 2.7); return
    if not front: bolts(c, T); return
    # The channels: from the lintel down on both sides of the sign, around it, and out to the corners of the foot.
    lines = []
    for s in (-1, 1): lines += [[(s * 1.5, H - .1), (s * 1.5, 13.35), (s * 3.95, 11.6), (s * 3.95, 7.2), (s * 1.6, 5.3), (s * 1.6, .1)], [(s * 3.95, 9.55), (s * 6.95, 9.55), (s * 6.95, 4.4), (s * 6.95, .1)]]
    for line in lines:
        c.ribbon(T, line, .62, .5, 'iron', .3)
        for off in (-.25, .25): edge(c, T, line, off, .1, .58, 'bronze2')
        down, rows = H - line[0][1], []
        fine = [Vector((*p, 0)).lerp(Vector((*q, 0)), t) for p, q in zip(line, line[1:]) for t in (0, .5)] + [Vector((*line[-1], 0))]
        for i, p in enumerate(fine):
            if i: down += (p - fine[i - 1]).length
            d = (fine[min(len(fine) - 1, i + 1)] - fine[max(0, i - 1)]).normalized()
            across = Vector((-d.y, d.x, 0))
            rows.append([(T @ (p + across * k * .19 + Vector((0, 0, .515))), down, k * .19, (.8 if k == 0 else .6), .22) for k in (-1, 0, 1)])
        c.molten(rows, T.to_3x3() @ Vector((0, 0, 1)))
    c.turned(T @ at(0, EMBLEM, .1) @ rot('X', 90), [(3.02, 0), (3.02, .32), (2.78, .36), (2.78, 0)], 48, 'gun', False)
    emblem(c, T @ at(0, EMBLEM, .22), 2.62)


def bolts(c, T):
    """The dock's side: a great wheel around the sign draws four bolts of steel out of the frame, and slots glow between them."""
    c.turned(T @ at(0, EMBLEM, .1) @ rot('X', 90), [(3.02, 0), (3.02, .24), (2.8, .3), (2.8, 0)], 40, 'gun', False); c.relief(T, disc(2.79, 40, 0, EMBLEM), .22, 'ember', 0, .1)
    c.gear(T @ at(0, EMBLEM, .34), 2.62, 36, .2, 'iron2', 'brass', 0); emblem(c, T @ at(0, EMBLEM, .36), 2.05)
    for s in (-1, 1):
        for y in (EMBLEM - 1.1, EMBLEM + 1.1):
            c.bar([T @ Vector((s * 2.5, y, .58)), T @ Vector((s * (W - .12), y, .58))], .36, .3, 'gun', T.to_3x3() @ Vector((0, 1, 0)), .25)
            for x in (3.5, 5.5, 7.6): c.slab(T, s * x - .24, s * x + .24, y - .34, y + .34, .3, .82, 'iron2', .05); c.slab(T, s * x - .26, s * x + .26, y - .06, y + .06, .3, .85, 'brass', .02)
        for y in (EMBLEM - .32, EMBLEM + .04):  # the rack between them
            c.slab(T, *sorted((s * 3.3, s * 7.9)), y, y + .28, .12, .2, 'ember', 0)
            for k in range(9): x = s * (3.55 + k * .52); c.slab(T, x - .07, x + .07, y - .06, y + .34, .12, .32, 'soot', .02)
        # Below, tall slots behind bars, and a wheel to work the drains by.
        for x in (4.25, 6.95):
            c.slab(T, s * x - .62, s * x + .62, .75, 2.65, .16, .3, 'iron2', .04); c.sheet(T, [(s * x - .46, .92), (s * x + .46, .92), (s * x + .46, 2.48), (s * x - .46, 2.48)], .31, 'ember')
            for k in range(4): u = s * x - .36 + k * .24; c.slab(T, u - .04, u + .04, .85, 2.55, .31, .4, 'soot', .01)
        c.handwheel(T @ at(s * 1.35, 4.95, .3), .85, 'red', .4)
    for x in (-1.35, 0, 1.35): c.slab(T, x - .16, x + .16, .5, 6.3 if x else 2.9, .3, .46, 'gun', .04)
    for y in (13.35, 14.0): c.pipe([T @ Vector((-W + .5, y, .52)), T @ Vector((W - .5, y, .52))], .14, 'copper' if y < 13.5 else 'verdi', 10, every=2.2)


def edge(c, T, line, off, wide, high, col):
    """A lip along a channel."""
    pts, out = [Vector((*p, 0)) for p in line], []
    for i, p in enumerate(pts):
        a = (p - pts[i - 1]).normalized() if i else (pts[1] - p).normalized()
        b = (pts[i + 1] - p).normalized() if i < len(pts) - 1 else a
        n = Vector((-a.y - b.y, a.x + b.x, 0)).normalized()
        k = max(.6, n.dot(Vector((-a.y, a.x, 0)))); out.append((p.x + n.x * off / k, p.y + n.y * off / k))
    c.ribbon(T, out, wide, high, col, .3)


def gate(c):
    T = Matrix()
    c.box(-W, W, 0, H, -.38, .1, 'iron', 0)
    face(c, T)
    face(c, at(0, 0, -.1) @ rot('Y', 180) @ at(0, 0, -.02), False)
    for z in HANG:  # the eyes that it hangs by
        x = -(z - GATE[2]); c.box(x - .3, x + .3, H, H + .12, -.3, .3, 'iron2', .03)


def opened(c):
    """What shows once it has gone, in the hall's meters: the chains that it hangs by, and the metal that runs to it from the floor.
    The game draws both from the first face to the last while the gate sinks (src/render/world/doors.ts)."""
    from forge_floor import RUN, RUNNER_Y
    for k in range(52):
        for z in HANG:
            y = LINTEL[0] - .15 - k * .3
            c.link(at(-.6, y, z) @ rot('Y', 45 + 90 * (k % 2)), .42, 'gun')
    c.runnel([Vector((x, RUNNER_Y, z)) for x, z in finer(RUN)], .4, 0, .95, .35)


def finer(line, step=.35):
    out = []
    for (a, b), (p, q) in zip(line, line[1:]):
        n = max(1, round(math.hypot(p - a, q - b) / step)); out += [(a + (p - a) * i / n, b + (q - b) * i / n) for i in range(n)]
    return out + [line[-1]]
