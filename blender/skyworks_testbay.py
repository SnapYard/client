"""The riggers' test bay on the hall's west wall: a gantry with guide posts for the two practice loads, trestles and a cradle that they rest on,
a board with the three weights in chalk, what a rigger needs on pegs, and marks on the floor. What moves is in skyworks_rigs.py. All of
it is in the hall's meters (skyworks_plan.py); the loads stand where islands/destinations/kestrel-rock.json has their doors."""
from skyworks_kit import *
from skyworks_letters import chalked, letters

# The middle of each load on the floor, as the hall has it: its door's `at`, less the hall's own 0, 0.
CRATE, SPAR = (-1.9 - AT[0], -39.9 - AT[1]), (-1.55 - AT[0], -43.4 - AT[1])
SHUTTER = (0, GATE_AT)
HEAD = 4.05  # the underside of the gantry's beam over the floor: over both loads when they are up
UP = 2.4  # how far they rise
W = -HALF  # the wall
facing = lambda spot: at(spot[0], FLOOR, spot[1]) @ rot('Y', 90)  # a load's own frame: x north along the wall, z into the hall


def guide(c, T, x, z, tall, staff=False):
    """A post of rolled iron that a load's shoe runs on, with a buffer of leather and timber at its top."""
    c.box(x - .17, x + .17, 0, .05, z - .17, z + .17, 'slate2', .012, T); c.box(x - .14, x + .14, .05, .08, z - .14, z + .14, 'blue3', .01, T)
    for u, v in ((-1, -1), (1, -1), (-1, 1), (1, 1)): c.turned(T @ at(x + u * .11, .08, z + v * .11), [(0, 0), (.022, 0), (.022, .018), (0, .024)], 6, 'brass', False)
    F = lambda p: T @ Vector(p)
    c.ibeam(F((x, .08, z)), F((x, tall, z)), .17, .17, 'blue', T.to_3x3() @ Vector((1, 0, 0)), .025)
    if c.lod: return
    if staff:
        # A staff on its front, a hand to each band, with brass for every half meter: how high the load has come is read from it.
        S = T @ at(x, 0, z + .087)
        for k in range(16): c.slab(S, -.055, .055, .5 + k * .2, .7 + k * .2, 0, .012, ('signal', 'cream')[k % 2], .003)
        for k in range(1, 8): c.slab(S, -.08, .08, .5 * k - .008, .5 * k + .008, 0, .02, 'brass', .003)


def buffer(c, T, x, y, z, s):
    """What a load's shoe comes up against at the top: a block of oak on a bracket, faced with leather."""
    c.box(*sorted((x, x + s * .2)), y + .05, y + .2, z - .11, z + .11, 'beam', .015, T); c.box(*sorted((x + s * .005, x + s * .195)), y, y + .05, z - .1, z + .1, 'tar', .012, T); c.box(*sorted((x - s * .04, x + s * .21)), y + .2, y + .235, z - .12, z + .12, 'blue2', .008, T)


def gantry(c):
    """Four posts and the beam over them, which is tied to the wall and carries the bay's name."""
    A, B = facing(CRATE), facing(SPAR)
    for s in (-1, 1):
        guide(c, A, s * 1.32, 0, HEAD, True); guide(c, B, s, -.38 - .1, HEAD, False)
        if not c.lod: buffer(c, A, s * 1.215, 1.005 + UP, .02, -s); [buffer(c, B, s + k * .1, 1.005 + UP, -.36, k) for k in (-1, 1)]
    z0, z1, x = -31.25, -37.62, -12.45
    T = west(x + .16)
    for a, b, d in ((FLOOR + HEAD, FLOOR + HEAD + .44, .0),):
        c.box(x - .16, x + .1, a, b, z1, z0, 'blue', .02); c.box(x - .2, x + .18, a - .035, a, z1 - .03, z0 + .03, 'blue2', .01); c.box(x - .2, x + .18, b, b + .035, z1 - .03, z0 + .03, 'blue2', .01); c.box(x - .18, x + .2, b + .035, b + .055, z1 - .03, z0 + .03, 'brass', .006)
    for z in (z0 - .5, (z0 + z1) / 2, z1 + .5): c.bar([(W + .02, FLOOR + HEAD + .22, z), (x - .14, FLOOR + HEAD + .22, z)], .16, .3, 'blue3', (0, 0, 1), .15); c.box(W, W + .05, FLOOR + HEAD - .05, FLOOR + HEAD + .5, z - .2, z + .2, 'blue3', .012)
    N = west(x + .1) @ at(0, FLOOR + HEAD + .22, 0)
    if c.lod: return
    c.rivets(N, -z0 + .12, .17, -z1 - .12, .17, .26, 0, .022, 'brass'); c.rivets(N, -z0 + .12, -.17, -z1 - .12, -.17, .26, 0, .022, 'brass')
    m = -(z0 + z1) / 2
    # The loads come up before this beam, so the bay's name is on the girder over the board, where nothing ever hides it: see `slate`.
    c.kestrel(N @ at(m, -.03, 0), .3, .0, thick=.5)
    # Snatch blocks under the beam, with the riggers' own chain over them.
    for z in (-34.42, -34.62): c.gear(at(x + .02, FLOOR + HEAD - .17, z) @ rot('Y', 90), .11, 12, .04, 'signal', 'brass', 4)


def cradle(c):
    """A tray of iron under the crate, with horns at its corners that lead it home."""
    T = facing(CRATE)
    c.box(-1.16, 1.16, .0, .03, -.42, .62, 'blue3', .008, T)
    for s in (-1, 1):
        c.box(*sorted((s * 1.06, s * 1.17)), .03, .1, -.42, .62, 'blue2', .012, T)
        if not c.lod:
            for z in (-.3, .5): c.bar([(s * 1.1, .1, z), (s * 1.1, .24, z), (s * 1.18, .36, z)], .1, .035, 'brass', (0, 0, 1), .2, T)
            c.rivets(T @ at(0, .1, 0) @ rot('X', -90), s * 1.115, -.42, s * 1.115, .2, .16, 0, .016, 'brass')


def trestles(c):
    """What the spar lies on: two horses of oak with leather on their backs. It leaves them where they are when it goes up."""
    T = facing(SPAR)
    for x, y in ((-1.36, .695), (1.33, .82)):
        c.box(x - .07, x + .07, y - .12, y - .025, -.3, .3, 'beam', .015, T); c.box(x - .075, x + .075, y - .03, y - .002, -.16, .16, 'tar', .008, T)
        for s in (-1, 1):
            for k in (-1, 1): c.bar([(x + k * .03, y - .1, s * .2), (x + k * .17, 0, s * .33)], .085, .06, 'oak3', (0, 0, 1), .2, T)
            if not c.lod: c.bar([(x - .12, .22, s * .29), (x + .12, .22, s * .29)], .05, .06, 'oak', (0, 1, 0), .2, T); c.box(x - .1, x + .1, y - .2, y - .16, s * .25 - .03, s * .25 + .03, 'steel', .006, T)
        if not c.lod: c.bar([(x, .3, -.28), (x, .3, .28)], .05, .07, 'oak', (1, 0, 0), .2, T)


# ---------------------------------------------------------------- on the wall
def slate(c):
    """The board: a crate, a spar and, past a double line, the shutter, each with what it weighs. The arrow points at the real one."""
    T = west(W) @ at(-MIDDLE(4) - .1, FLOOR + 5.5, .05)
    w, h = 2.75, .86
    c.slab(T, -w, w, -h, h, 0, .05, 'night', 0)
    for a, b, p, q in ((-w - .1, w + .1, h, h + .11), (-w - .1, w + .1, -h - .11, -h), (-w - .1, -w, -h, h), (w, w + .1, -h, h)): c.slab(T, a, b, p, q, 0, .1, 'beam', .02)
    c.slab(T, -w - .1, w + .1, -h - .15, -h - .1, 0, .2, 'oak2', .012)
    if c.lod: return
    for u, v in ((-1, 1), (1, 1), (-1, -1), (1, -1)): c.slab(T, *sorted((u * (w - .1), u * (w + .12))), *sorted((v * (h - .1), v * (h + .13))), 0, .115, 'brass', .012)
    S = T @ at(0, 0, .051)
    line = lambda pts, wide=.034, col='chalk': c.ribbon(S, [(x + c.rnd.uniform(-.006, .006), y + c.rnd.uniform(-.006, .006)) for x, y in pts], wide, .004, col)
    loop = lambda pts, wide=.034, col='chalk': line(pts + pts[:1], wide, col)
    # The crate with its two bands, and a small balloon over it.
    x = -1.95
    loop([(x - .34, -.12), (x + .34, -.12), (x + .34, .3), (x - .34, .3)]); [line([(x + s * .2, -.12), (x + s * .2, .3)], .016) for s in (-1, 1)]; line([(x - .42, .36), (x + .42, .36)], .045, 'sunny')
    chalked(c, S, '500', .36, x, -.5)
    # The spar: deep at one end, with its mount.
    x = -.45
    loop([(x - .62, .02), (x - .62, .22), (x + .62, .22), (x + .62, .12), (x - .2, .02)]); loop([(x - .36, -.18), (x - .1, -.18), (x - .1, .4), (x - .36, .4)], .04, 'signal'); line([(x - .5, .5), (x + .5, .5)], .045, 'sunny')
    line([(x - .23, .72), (x - .23, .55)], .04, 'signal'); line([(x - .3, .63), (x - .23, .54), (x - .16, .63)], .026, 'signal'); chalked(c, S, '700', .36, x, -.5)
    for u in (.34, .4): line([(u, -.74), (u, .74)], .014)
    # The shutter, as wide as what is left, with its bird; and the way to it.
    x = 1.42
    loop([(x - .82, -.2), (x + .82, -.2), (x + .82, .6), (x - .82, .6)], .03); [line([(x - .78, -.1 + k * .14), (x + .78, -.1 + k * .14)], .014) for k in range(5)]
    for s in (-1, 1): line([(x, .2), (x + s * .16, .38), (x + s * .42, .34), (x + s * .5, .2), (x + s * .3, .22), (x, .1)], .034, 'sunny')
    chalked(c, S, '1,900', .42, x - .06, -.5); line([(x + .72, -.5), (x + 1.16, -.5)], .034, 'signal'); line([(x + 1.0, -.38), (x + 1.17, -.5), (x + 1.0, -.62)], .034, 'signal')
    # The bay's name on the girder over it, whose face stands .36 out of the wall.
    S_ = west(W) @ at(-MIDDLE(4) - .1, SPRING - .14, .3)
    c.slab(S_, -1.56, 1.56, -.29, .29, 0, .1, 'blue3', .015); c.slab(S_, -1.49, 1.49, -.22, .22, 0, .11, 'cream', .004); letters(c, S_, 'TEST BAY', .36, .1, .122, 'night')
    # Chalk and a rag on the ledge, and two lamps over it.
    for k, col in enumerate(('chalk', 'sunny', 'chalk', 'signal')): c.rod(T @ Vector((.9 + k * .13, -h - .085, .13)), T @ Vector((.99 + k * .13, -h - .085, .15)), .013, col, 6)
    c.box(-.12, .12, 0, .035, -.05, .05, 'canvas2', .012, T @ at(-.4, -h - .1, .13))
    for u in (-1.5, 1.5):
        c.bar([T @ Vector((u, 1.72, 0)), T @ Vector((u, 1.86, .5)), T @ Vector((u, 1.72, .95))], .05, .06, 'brass', T.to_3x3() @ Vector((1, 0, 0))); c.bowl(T @ at(u, 1.72, .95), .26, 'signal')


def coil(c, T, r=.2, n=4, col='canvas2'):
    for k in range(n): c.m.torus(r - .012 * (k % 2), .024, 18, 6, c.use(col), T @ at(.012 * (k % 3), -.01 * k, .03 + .035 * k) @ rot('X', 90))


def shackle(c, T, s=.14):
    c.bar([(-s * .5, 0, 0)] + [(s * .5 * math.cos(a), -s * .75 + -s * .5 * math.sin(a), 0) for a in (math.pi - k * math.pi / 6 for k in range(7))] + [(s * .5, 0, 0)], s * .2, s * .2, 'steel', (0, 0, 1), .3, T); c.rod(T @ Vector((-s * .75, -s * .05, 0)), T @ Vector((s * .75, -s * .05, 0)), s * .11, 'signal', 8)


def pegs(c):
    """Two boards of pegs behind the loads: what holds and what is held."""
    for spot, w in ((CRATE, 1.0), (SPAR, 1.1)):
        T = west(W) @ at(-spot[1], FLOOR + 2.55, .05)
        c.slab(T, -w, w, -1.0, 1.05, 0, .06, 'blue3', .015); c.slab(T, -w - .05, w + .05, 1.05, 1.12, 0, .11, 'brass', .01); c.slab(T, -w - .05, w + .05, -1.07, -1.0, 0, .11, 'brass', .01)
        if c.lod: continue
        for i in range(int(w * 2 / .2)):
            for j in range(10): c.relief(T, disc(.012, 6, -w + .1 + i * .2, -.9 + j * .2), .063, 'night', 0, .05)
    if c.lod: return
    A, B = (west(W) @ at(-z, FLOOR + 2.55, .11) for z in (CRATE[1], SPAR[1]))
    peg = lambda T, x, y: c.rod(T @ Vector((x, y, -.01)), T @ Vector((x, y, .13)), .014, 'brass', 6)
    for k in range(5): peg(A, -.8 + k * .22, .78); shackle(c, A @ at(-.8 + k * .22, .75, .06), .1 + .022 * k)
    for x, col in ((.52, 'canvas2'), (.76, 'signal')): peg(A, x, .72); coil(c, A @ at(x, .55, 0), .17, 4, col)
    for k, x in enumerate((-.75, -.5, -.25)): peg(A, x, .3); c.chain(A @ Vector((x, .27, .07)), A @ Vector((x, -.62 + .12 * k, .07)), .1, 'steel'); c.hook(A @ at(x, -.62 + .12 * k, .07), .2)
    for x in (.12, .42, .72): peg(A, x, .16); c.gear(A @ at(x, -.02, .06), .13, 14, .05, ('blue2', 'signal', 'blue2')[round(x * 3) % 3], 'brass', 5); c.bar([(x, .16, .06), (x, -.0, .06)], .05, .02, 'steel', (1, 0, 0), .2, A)
    for k in range(4): x = .1 + k * .2; h = .34 + .05 * k; peg(A, x, -.33); c.slab(A, x - .022, x + .022, -.33 - h, -.33, .03, .06, 'steel', .006); c.relief(A, disc(.05, 8, x, -.33 - h), .065, 'steel', .008, .02)
    # Behind the spar: slings of canvas, two more coils, and a spring balance with its hook.
    for k, col in enumerate(('signal', 'cream', 'aqua', 'sunny', 'signal')):
        x = -.88 + k * .19; peg(B, x, .8); c.bar([(x - .035, .8, .05), (x - .045, .0, .06), (x, -.12, .06), (x + .045, .0, .06), (x + .035, .8, .05)], .05, .012, col, (0, 0, 1), 0, B)
    for x in (.3, .72): peg(B, x, .74); coil(c, B @ at(x, .53, 0), .2, 5, 'canvas2')
    peg(B, .5, .16); c.gauge(B @ at(.5, -.16, .04), .24, 62); c.bar([(.5, .16, .06), (.5, .07, .06)], .04, .02, 'steel', (1, 0, 0), 0, B); c.hook(B @ at(.5, -.38, .07), .24)
    for k, x in enumerate((-.7, -.35, 0)): peg(B, x, -.36); c.chain(B @ Vector((x, -.38, .07)), B @ Vector((x, -.86, .07)), .09, ('steel', 'brass', 'steel')[k])


def irons(c):
    """Slabs of iron with handles, for whoever wants a load of their own: beside the gantry, clear of where the wright walks."""
    for x, y, z, r, h, col in ((-12.42, 0, -30.35, .3, .34, 'night'), (-12.46, .34, -30.33, .24, .27, 'signal'), (-12.5, 0, -29.76, .22, .25, 'slate3')):
        T = at(x, FLOOR + y, z)
        c.turned(T, [(0, 0), (r * .92, 0), (r, r * .1), (r, h * .72), (r * .55, h * .88), (r * .34, h), (0, h)], 18, col)
        if not c.lod: c.turned(T, [(r * 1.0, h * .3), (r * 1.03, h * .33), (r * 1.03, h * .42), (r * 1.0, h * .45)], 18, 'brass', False); c.m.torus(r * .32, r * .09, 14, 6, c.use('steel'), T @ at(0, h + r * .2, 0) @ rot('X', 90))


def testbay(c):
    gantry(c); cradle(c); trestles(c); slate(c); pegs(c); irons(c)


# ---------------------------------------------------------------- on the floor
def marks(c, T):
    """Paint: a striped edge round where the practice loads stand, and before the shutter."""
    def stripes(a, b, wide, across, z0=.02):
        """From a to b, along the hall or, `across`, from wall to wall."""
        (x0, y0), (x1, y1) = a, b
        long = (y1 - y0) if not across else (x1 - x0)
        rect = [(x0, y0), (x0 + wide, y0), (x0 + wide, y1), (x0, y1)] if not across else [(x0, y0), (x1, y0), (x1, y0 + wide), (x0, y0 + wide)]
        c.sheet(T, rect, z0, 'night')
        n = max(1, round(long / (wide * 1.7)))
        for k in range(n):
            s, e = long * k / n, long * (k + .5) / n; lean = min(wide, long / n * .5)
            pts = [(x0, y0 + s), (x0 + wide, y0 + s + lean), (x0 + wide, y0 + e + lean), (x0, y0 + e)] if not across else [(x0 + s, y0), (x0 + e, y0), (x0 + e + lean, y0 + wide), (x0 + s + lean, y0 + wide)]
            if k == n - 1: pts = [(min(u, x1) if across else u, min(v, y1) if not across else v) for u, v in pts]
            c.sheet(T, pts, z0 + .006, 'sunny')
    y0, y1 = 31.35, 37.75
    stripes((-10.86, y0), (-10.7, y1), .16, False)
    for y in (y0, 34.38, y1 - .16): stripes((-11.95 if y > 37 else -12.7, y), (-10.86, y), .16, True)
    stripes((-10.2, 53.25), (10.2, 53.5), .22, True)



def roundels(c, T):
    """A ring with a number before each of the three: first, second, and the real one in red. They are laid once the rest of the floor is one
    sheet, and each color has its own ring, so that nothing lies under anything."""
    for k, (x, y, r) in enumerate(((-9.72, -CRATE[1], .42), (-9.72, -SPAR[1], .42), (1.75, 50.75, .62))):
        F, ground = T @ at(x, y, 0) @ rot('Z', 90 if k < 2 else 0), 'cream' if k < 2 else 'signal'  # read by whoever stands on it and looks at the load
        n, spot = 32, lambda q, i: (r * q * math.cos(i * math.tau / 32), r * q * math.sin(i * math.tau / 32))
        for q0, q1, col in ((.93, 1, 'night'), (.77, .93, ground), (.71, .77, 'night')):
            for i in range(n): c.sheet(F, [spot(q0, i), spot(q1, i), spot(q1, i + 1), spot(q0, i + 1)], .014, col)
        c.sheet(F, [spot(.71, i) for i in range(n)], .014, ground)
        letters(c, F, str(k + 1), r * .92, .012, .028, 'night' if k < 2 else 'cream')
