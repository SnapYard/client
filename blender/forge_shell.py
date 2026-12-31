"""The outside of the forge's hall: the masses that keep the light out, the roof as a pilot sees it, the long walls that stand in the
mountain, and the rock that has closed around them. The face toward the sea is in forge_front.py, its towers and chimneys in
forge_towers.py, and the way in from the beach in forge_land.py."""
from forge_kit import *
from forge_plan import *
from forge_walls import corbels, fire_window, gable, round_head, stones

BEHIND = .15  # how far back the plain masses are from the faces that the hall draws (forge_walls.py)
# How high the island's ground is along the two long walls, as x and height.
NORTH_GROUND = ((-6, 11), (0, 8.7), (4, 7.3), (8, 5.9), (12, 4.6), (16, 3.4), (20, 2.8), (30, 1.5))
SOUTH_GROUND = ((-6, 21), (0, 15.6), (2, 13.9), (6, 11.8), (10, 9.1), (14, 5.9), (18, 3.1), (24, .6), (30, -2.7))


def on(ground, x):
    for (a, p), (b, q) in zip(ground, ground[1:]):
        if x <= b: return p + (q - p) * (max(x, a) - a) / (b - a)
    return ground[-1][1]


def mass(c, x0, x1, y0, y1, z0, z1, col='mortar'): c.box(x0, x1, y0, y1, z0, z1, col, 0)


def prism(c, outline, x0, x1, col):
    """An outline of z and y drawn out along x."""
    c.m.prism(outline, x0, x1, c.use(col), 0)


# ---------------------------------------------------------------- what keeps the light out
def masses(c):
    x0, x1, z0, z1 = HALL
    p0, p1, _, top = PORTAL
    for a, b, d, e in round_cast(WEST, FACE, z0 - .3, QUAY - .3): mass(c, a, b, BED - .3, FLOOR - .3, d, e)
    for a, b in ((WEST, 0), (x1, FACE)): mass(c, a, b, BED - .3, FLOOR, z0 - .3, QUAY, 'sett2')
    c.box(WEST - .05, -.02, 1.3, FLOOR + .05, QUAY - .7, QUAY + .07, 'worn', .03)  # the curb along the water, a step proud
    mass(c, WEST, 34, BED - .5, BED, QUAY - .4, DOCK[3] + 1, 'basalt3')
    # The north wall, the south wall around its bays, and the wall to the dock.
    n = z0 - BEHIND
    for a, b, low in ((WEST, p0, 1), (p1, FACE, 1), (p0, p1, top)): mass(c, a, b, low, 16.3, NORTH, n)
    back, high = NICHE[3], 16.8
    mass(c, WEST, FACE, -6.6, high, back, SOUTH)
    s, at_ = z1 + BEHIND, WEST
    for x, h, foot, head in sorted([(x, h + BEHIND, 1.8, 9.5) for x, h in BAYS] + [((NICHE[0] + NICHE[1]) / 2, (NICHE[1] - NICHE[0]) / 2 + BEHIND, .1, NICHE[2] + BEHIND)]):
        mass(c, at_, x - h, -6.6, high, s, back); at_ = x + h
        mass(c, x - h, x + h, -6.6, foot, s, back); mass(c, x - h, x + h, head, high, s, back)
    mass(c, at_, FACE, -6.6, high, s, back)
    a, b, lintel = OPENING
    x = -BEHIND
    prism(c, [(NORTH, 1), (a, 1), (a, roof_at(a) + .1), (-13.3, roof_at(-13.2) + .1), (NORTH, roof_at(NORTH) + .1)], WEST, x, 'soot')
    prism(c, [(a, lintel + .02), (b, lintel + .02), (b, roof_at(b) + .1), (4.2, 21.8), (4.2, 24.2), (0, 25.4), (-4.2, 24.2), (-4.2, 21.8), (a, roof_at(a) + .1)], WEST, x, 'soot')
    # The wall toward the sea, around the door, the window and the water gate.
    e = x1 + BEHIND
    d0, d1, door = DOOR
    w0, low, head = -22, 8.7, 13.5
    def peak(u, v, y): prism(c, [(u, y), (v, y), (v, roof_at(v) + .1), (u, roof_at(u) + .1)], e, FACE, 'mortar')
    peak(NORTH, w0, 1); peak(w0, d1, head); peak(d1, QUAY, 1)
    mass(c, e, FACE, 1, low, w0, d0); mass(c, e, FACE, door, low, d0, d1)
    prism(c, [(-6.4, PORCH_TOP), (6.4, PORCH_TOP), (6.4, 20.2), (4.2, 21.8), (4.2, 24.2), (0, 25.4), (-4.2, 24.2), (-4.2, 21.8), (-6.4, 21.3)], e, FACE, 'mortar')
    n = 14 if not c.lod else 7
    curve = [(RADIUS * math.cos(i * math.pi / n), SPRING + RADIUS * math.sin(i * math.pi / n)) for i in range(n + 1)]
    for (u, y), (v, w) in zip(curve, curve[1:]): prism(c, [(u, y), (u, PORCH_TOP), (v, PORCH_TOP), (v, w)], e, PORCH, 'basalt3')
    for k in (-1, 1): mass(c, e, PORCH, BED, SPRING, *sorted((k * RADIUS, k * (RADIUS + .9))), 'basalt3')


# ---------------------------------------------------------------- the roof
def slope(a, b):
    """A frame on a slope of the roof between two of its corners (z, y): x along the ridge, y up the slope, z out. And how long it is."""
    low, high = (a, b) if a[1] < b[1] else (b, a)
    up = Vector((0, high[1] - low[1], high[0] - low[0])); long = up.length; up.normalize()
    right = Vector((-1 if up.z > 0 else 1, 0, 0))
    M = Matrix((right, up, right.cross(up))).transposed().to_4x4(); M.translation = Vector((0, low[1], low[0]))
    return M, long, right.x


def roof(c):
    """Sheets of black iron between ribs, in two long steps to the north and one to the south; and over the water a lantern with a roof
    of copper that the sea air has turned green, open on the side of the sun."""
    ends = WEST - .1, FACE + .35
    for i, (a, b) in enumerate(zip(ROOF, ROOF[1:])):
        if abs(a[0] - b[0]) < .01: upright(c, a[0], *sorted((a[1], b[1])), ends); continue
        T, long, way = slope(a, b)
        copper = i in (2, 3)
        over = .5 if copper else .35  # past its lower corner
        x0, x1 = sorted((ends[0] * way, ends[1] * way))
        cuts = []
        if i == 2:  # the lights along the ridge
            up = lambda z: (a[0] - z) / (a[0] - b[0]) * long
            cuts = [(*sorted((p * way, q * way)), up(GLASS[1]), up(GLASS[0])) for p, q in LIGHTS]
        for p, q, u, v in minus((x0, x1, -over, long), cuts):
            c.slab(T, p, q, u, v, -THICK, 0, 'mortar', 0)
            c.sheet(T @ rot('Y', 180), [(-q, u), (-p, u), (-p, v), (-q, v)], THICK, 'mortar')
        if c.lod:
            for p, q, u, v in minus((x0, x1, -over, long), cuts): c.sheet(T, [(p, u), (q, u), (q, v), (p, v)], .03, 'verdi2' if copper else 'iron')
        else:
            rows, n = max(1, round(long / 1.75)), 20
            for r in range(rows):
                for k in range(n):
                    p, q = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
                    y0, y1 = -over + (long + over) * r / rows, -over + (long + over) * (r + 1) / rows
                    col = c.rnd.choice(('verdi', 'verdi2', 'verdi2', 'verdi3') if copper else ('iron', 'soot', 'iron', 'iron2', 'plate2'))
                    for g, h, u, v in minus((p, q, y0, y1), cuts):
                        if h - g > .1 and v - u > .1: c.slab(T, g, h, u, v + .06, 0, .035 + .02 * (r % 2), col, 0)
            for k in range(1, n):  # standing seams
                p = x0 + (x1 - x0) * k / n
                for g, h, u, v in minus((p - .05, p + .05, -over, long), cuts):
                    if v - u > .1: c.slab(T, g, h, u, v, 0, .15, 'verdi2' if copper else 'gun', 0)
        for x in (ends[0] + .35, *TRUSSES[1:-1], ends[1] - .35):  # over each truss a rib, riveted, with a band of brass along it
            w = .26 if not copper else .2
            for g, h, u, v in minus((x * way - w, x * way + w, -over - .05, long), cuts):
                c.slab(T, g, h, u, v, -.1, .32, 'iron2', .03); c.slab(T, x * way - .07, x * way + .07, u, v, .32, .37, 'brass' if copper else 'gun', 0)
                if not c.lod and not copper:
                    for s in (-1, 1): c.rivets(T, x * way + s * .16, u + .2, x * way + s * .16, v - .2, .8, .32, .05)
        c.bar([T @ Vector((x0, -over, -.12)), T @ Vector((x1, -over, -.12))], .34, .42, 'iron2', (0, 0, 1), .3)  # its lower edge, with a gutter
        c.bar([T @ Vector((x0, -over - .03, .12)), T @ Vector((x1, -over - .03, .12))], .1, .1, 'brass', (0, 0, 1), 0)
        for g, h, u, v in cuts:  # the frames of the lights
            for p, q in (((g, u), (h, u)), ((h, u), (h, v)), ((h, v), (g, v)), ((g, v), (g, u))): c.bar([T @ Vector((*p, .16)), T @ Vector((*q, .16))], .2, .34, 'brass' if not c.lod else 'gun', (0, 1, 0) if p[0] != q[0] else (1, 0, 0), .2)
    ridge(c, ends)
    # Mushroom vents on the long slope, and the hatches over the stoves.
    for x, z, r in ((9.6, -11.2, .7), (15.8, -11.0, .7), (22.2, -8.6, .8), (2.4, -16.0, .6), (15.6, -17.6, .65), (3.4, 7.2, .6), (17.0, 7.4, .7), (23.2, 7.4, .7)):
        y = roof_at(z) + THICK; T = at(x, y, z)
        c.turned(T, [(r * .95, -.5), (r * .95, .18), (r * .6, .3), (r * .6, .95)], 14, 'iron2'); c.turned(T, [(r * .5, .85), (r * 1.35, .8), (r * 1.4, .92), (r * .95, 1.3), (r * .3, 1.52), (0, 1.55)], 14, 'copper' if not c.lod else 'verdi')
        c.turned(T, [(r * .62, .5), (r * .7, .52), (r * .7, .64), (r * .62, .66)], 14, 'brass', False)


def upright(c, z, low, high, ends):
    """A step in the roof: louvers that let the glow out, between posts, under a cornice."""
    s = 1 if z > 0 else -1
    T = (north if s > 0 else south)(z)
    x0, x1 = sorted((ends[0] * s, ends[1] * s))
    c.slab(T, x0, x1, low - THICK, high, -.3, 0, 'mortar', 0)
    n = 10
    for k in range(n):
        a, b = x0 + (x1 - x0) * k / n + .26, x0 + (x1 - x0) * (k + 1) / n - .26
        c.sheet(T, [(a, low + .3), (b, low + .3), (b, high - .4), (a, high - .4)], .02, 'embers')
        if not c.lod:
            c.sheet(T, [(a + .2, low + .34), (b - .2, low + .34), (b - .5, low + (high - low) * .6), (a + .5, low + (high - low) * .6)], .03, 'ember')
            for j in range(4):
                y = low + .42 + (high - low - .95) * j / 3
                c.skin([[(x, y, .03), (x, y + .2, .03), (x, y + .02, .26), (x, y - .03, .26)] for x in (a - .04, b + .04)], 'iron2', False, T)
        c.slab(T, b, b + .52, low - .1, high, 0, .3, 'iron2', .04)
        if not c.lod: c.slab(T, b + .2, b + .32, low + .1, high - .2, .3, .36, 'brass', .01)
    c.slab(T, x0, x1, low - .1, low + .26, 0, .24, 'iron', .03); c.slab(T, x0, x1, high - .4, high - .12, 0, .42, 'iron2', .04); c.slab(T, x0, x1, high - .46, high - .4, 0, .36, 'brass', 0)


def ridge(c, ends):
    """A cap of brass along the ridge, with a row of finials like flames."""
    y = ROOF[3][1]
    c.bar([(ends[0], y + .1, 0), (ends[1], y + .1, 0)], .7, .5, 'iron2', (0, 0, 1), .3); c.bar([(ends[0], y + .38, 0), (ends[1], y + .38, 0)], .3, .14, 'brass', (0, 0, 1), .3)
    n = 14
    for k in range(n + 1):
        x = ends[0] + .3 + (ends[1] - ends[0] - .6) * k / n
        tall = 1.5 if k in (0, n) else 1.05 if k % 2 == 0 else .7
        T = at(x, y + .4, 0)
        c.turned(T, [(.13, 0), (.16, .1), (.06, .18), (.05, tall * .4), (.17, tall * .5), (.12, tall * .72), (0, tall)], 8, 'brass' if k % 2 == 0 else 'bronze2')


# ---------------------------------------------------------------- the long walls
def buttress(c, x, z, s, foot):
    """A raking leg of dressed stone with a strap of iron down its back. `s` is which way is out."""
    out = [(2.7, foot), (2.4, 5.5), (.7, 15.6)]
    if foot > 5: out = [(2.45, foot), (.7, 15.6)]
    line = [(z + s * d, y) for d, y in out]
    prism(c, [(z - s * .2, foot), *line, (z - s * .2, 16)], x - .85, x + .85, 'basalt3')
    for (p, y0), (q, y1) in zip(line, line[1:]):
        n = max(1, round((y1 - y0) / 1.3)) if not c.lod else 1
        for k in range(n):
            a, b = Vector((p, y0)).lerp(Vector((q, y1)), k / n), Vector((p, y0)).lerp(Vector((q, y1)), (k + 1) / n)
            for u, v in ((x - .9, x - .32), (x + .32, x + .9)):
                c.m.prism([(a.x - s * .5, a.y + .02), (a.x + s * .07, a.y + .02), (b.x + s * .07, b.y - .02), (b.x - s * .5, b.y - .02)], u, v, c.use(STONES[(k * 3 + int(u)) % 6]), 0 if c.lod else .03, seg=1)
        c.bar([(x, y0, p + s * .1), (x, y1, q + s * .1)], .6, .16, 'iron2', (1, 0, 0), .2); c.bar([(x, y0, p + s * .2), (x, y1, q + s * .2)], .12, .08, 'brass', (1, 0, 0), 0)
        if c.lod: continue
        m = max(2, round((y1 - y0) / .8))
        for k in range(m):
            for d in (-.2, .2): c.ball(at(x + d, y0 + (y1 - y0) * (k + .5) / m, p + (q - p) * (k + .5) / m + s * .18), .06, 'steel', 6)
    c.box(x - 1.0, x + 1.0, 15.4, 15.9, *sorted((z - s * .1, z + s * .95)), 'coping2', .05)


def anchor_plate(c, T, x, y, r=.55):
    """Where a tie rod that goes through the wall into the mountain is held: an iron star with a nut."""
    for k in range(3): R = T @ at(x, y, 0) @ rot('Z', k * 60); c.relief(R, [(-r, -.09), (r, -.09), (r + .06, 0), (r, .09), (-r, .09), (-r - .06, 0)], .07 + .02 * k, 'iron2', .015)
    c.hub(T @ at(x, y, .12), .2, .16, 'brass')


def long_walls(c):
    """North and south: courses of basalt out of the hillside up to a girder, small windows with fire behind them, and iron above."""
    top = 14.4
    T = south(NORTH)  # its x is the hall's x backwards
    xs = WEST, FURNACE[0] - .2
    g = lambda x: on(NORTH_GROUND, x) - 1.2
    stones(c, T, -xs[1], -xs[0], g(xs[1]), top, (), 1.7, .8)
    stones(c, T, -FACE, -FURNACE[1] - .2, g(FACE), top, [(-PORTAL[1] - 1.85, -PORTAL[0] + 1.85, 0, 10.2), (-23.15, -20.65, 10.3, 14.1)], 1.6, .8)
    round_head(c, T, -21.9, .8, 13.0, 14.1, .02, 'basalt3', 6)
    for s in (-1, 1): c.sheet(T, [(-21.9 + s * .8, 10.3), (-21.9 + s * 1.25, 10.3), (-21.9 + s * 1.25, 14.1), (-21.9 + s * .8, 14.1)][::s], .02, 'basalt3')
    fire_window(c, T, -21.9, .8, 10.6, 13.0, .3, 'ember', .33)
    for a, b in ((-xs[1], -xs[0]), (-FACE, -FURNACE[1] - .2)):
        c.slab(T, a, b, top, 15.0, 0, .2, 'iron2', .03); c.slab(T, a, b, top - .1, top, 0, .3, 'brass', .02); corbels(c, T, a, b, 15.0, .05)
        c.sheet(T, [(a, 15.2), (b, 15.2), (b, 16.3), (a, 16.3)], .02, 'soot')
        if not c.lod: c.rivets(T, a + .3, top + .3, b - .3, top + .3, .45, .2, .06, 'steel')
    for x in (.4, 6.3): buttress(c, x, NORTH, -1, g(x))
    for x in (1.6, 5.4): anchor_plate(c, T, -x, 9.2)
    for y in (6.2, 12.6): anchor_plate(c, T, -25.9, y)
    # The south wall, with one leg by the sea and one either side of where the lava comes in.
    T = north(SOUTH)
    parts = ((WEST, NICHE[0] - 1.5), (NICHE[1] + 1.5, FACE))
    for a, b in parts:
        low = on(SOUTH_GROUND, b) - 1.2
        holes = [(20.7, 23.3, 6.2, 11.4)] if b == FACE else []
        stones(c, T, a, b, max(low, -2.5), top, holes, 1.7, .8)
        if low < -2.5: c.sheet(T, [(a, -6.6), (b, -6.6), (b, -2.5), (a, -2.5)], .02, 'basalt3')
        c.slab(T, a, b, top, 15.0, 0, .2, 'iron2', .03); c.slab(T, a, b, top - .1, top, 0, .3, 'brass', .02); corbels(c, T, a, b, 15.0, .05)
        c.sheet(T, [(a, 15.2), (b, 15.2), (b, 16.8), (a, 16.8)], .02, 'soot')
        if not c.lod: c.rivets(T, a + .3, top + .3, b - .3, top + .3, .45, .2, .06, 'steel')
    round_head(c, T, 22, .95, 10.1, 11.4, .02, 'basalt3', 6)
    for s in (-1, 1): c.sheet(T, [(22 + s * .95, 6.2), (22 + s * 1.3, 6.2), (22 + s * 1.3, 11.4), (22 + s * .95, 11.4)][::s], .02, 'basalt3')
    fire_window(c, T, 22, .95, 6.5, 10.1, .3, 'ember', .33)
    for x in (.4, 18.9, 25.4): buttress(c, x, SOUTH, 1, max(-5, on(SOUTH_GROUND, x) - 1.2))
    for y in (3.4, 12.9): anchor_plate(c, T, 20.4, y); anchor_plate(c, T, 16.4, y)
    # The gable toward the mountain, over the rock of the dock.
    T = east(WEST)
    gable(c, T, False, NORTH + .1, SOUTH, 12.0, .02)


def furnace_back(c):
    """The furnace in the mountain, with a hood that draws in to the tallest chimney."""
    x0, x1, z0, _ = FURNACE
    z1, cx = NORTH + .1, (x0 + x1) / 2
    T = south(z0)
    mass(c, x0, x1, 1.2, 9.6, z0, z1); stones(c, T, -x1, -x0, 2.4, 9.6, (), 1.6, .8)
    for U, a, b in ((west(x1), -z1, -z0), (east(x0), z0, z1)): stones(c, U, a, b, 3.0, 9.6, (), 1.4, .8)
    c.box(x0 - .4, x1 + .4, 9.6, 10.4, z0 - .3, z1, 'coping2', .06); c.box(x0 - .46, x1 + .46, 9.72, 9.86, z0 - .36, z1, 'brass', .02)
    ring = lambda a, b, y, d, e: [(a, y, d), (b, y, d), (b, y, e), (a, y, e)]
    c.skin([ring(x0, x1, 10.4, z0, z1), ring(9.6, 15.6, 15.6, -29, z1), ring(9.6, 15.6, 19.5, -30.2, -23.2)], 'plate2', False)
    for t in (.2, .5, .8):  # bands around the hood
        a, b, y, d = x0 + (9.6 - x0) * t, x1 + (15.6 - x1) * t, 10.4 + 5.2 * t, z0 + (-29 - z0) * t
        c.bar([(a - .05, y, z1), (a - .05, y, d - .08), (b + .05, y, d - .08), (b + .05, y, z1)], .2, .3, 'iron2', (0, 1, 0), .2)
        if not c.lod: c.bar([(a - .12, y, z1), (a - .12, y, d - .18), (b + .12, y, d - .18), (b + .12, y, z1)], .06, .08, 'brass', (0, 1, 0), 0)
    for u in (0, .25, .5, .75, 1): c.bar([(x0 + (x1 - x0) * u, 10.4, z0 - .06), (9.6 + 6 * u, 15.6, -29.08), (9.6 + 6 * u, 19.4, -30.26)], .24, .2, 'iron2', (1, 0, 0), .2)
    for s in (-1, 1):  # two legs of masonry under it
        a, b = sorted((cx + s * 5.4, cx + s * 4.2))
        mass(c, a, b, 0, 12.2, -30.4, -27.6, 'basalt3'); stones(c, south(-30.4), -b, -a, 1.5, 12.2, (), 1.2, .8); stones(c, (west(b) if s > 0 else east(a)), *((27.6, 30.4) if s > 0 else (-30.4, -27.6)), 1.5, 12.2, (), 1.4, .8)
        c.box(a - .12, b + .12, 12.2, 12.6, -30.55, -27.5, 'coping', .05)
    # Three fire doors at the back, where the ash is drawn.
    for x in (cx - 2.4, cx, cx + 2.4):
        c.slab(T, -x - .8, -x + .8, 5.6, 7.6, 0, .16, 'iron2', .04); c.sheet(T, [(-x - .56, 5.84), (-x + .56, 5.84), (-x + .56, 7.36), (-x - .56, 7.36)], .19, 'ember')
        for k in range(4): c.slab(T, -x - .5 + k * .33 - .05, -x - .5 + k * .33 + .05, 5.8, 7.4, .19, .27, 'soot', 0)


def aqueduct(c):
    """The raised channel that brings the lava to the fall: cast iron on legs of stone, and the house it goes in by."""
    p, q = (Vector(v) for v in AQUEDUCT)
    up = Vector((0, 1, 0)); side = (q - p).cross(up).normalized()
    c.skin([[e + side * s * w - up * h for s, w, h in ((-1, 1.5, 1.3), (1, 1.5, 1.3), (1, 1.65, .4), (-1, 1.65, .4))] for e in (p, q)], 'iron', False)
    for s in (-1, 1):
        c.bar([p + side * s * 1.55 - up * .3, q + side * s * 1.55 - up * .3], .34, 1.0, 'iron2', side, .2); c.bar([p + side * s * 1.55 + up * .24, q + side * s * 1.55 + up * .24], .42, .12, 'brass', side, .2)
        n = 13 if not c.lod else 0
        for k in range(n + 1 if n else 0): e = p.lerp(q, k / n); c.bar([e + side * s * 1.74 - up * 1.0, e + side * s * 1.74 + up * .12], .16, .12, 'gun', (q - p).normalized(), 0)
    rows, n = [], 14
    for k in range(n + 1):
        e = p.lerp(q, k / n); rows.append([(e + side * u + Vector((0, -.12, 0)), k * 1.3, u, .8 if abs(u) < 1 else .55, .3) for u in (-1.3, -.6, 0, .6, 1.3)])
    c.molten(rows, up)
    for t in (.3, .58):
        e = p.lerp(q, t); c.skin([[(e.x + u * w, y, e.z + v * w * 1.5) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for y, w in ((4, 1.25), (e.y - 1.9, .85), (e.y - 1.3, 1.1))], 'basalt2', False)
        for y in (7.5, 10): c.box(e.x - 1.15, e.x + 1.15, y, y + .3, e.z - 1.65, e.z + 1.65, 'iron2', .03)
    # The house, with a round-headed fire door in its back.
    a, b, top = NICHE[0] - 1.4, NICHE[1] + 1.4, FALL[1] + 3.4
    T = north(SOUTH + 2.9)
    mass(c, a, b, 0, top, SOUTH - .2, SOUTH + 2.9); stones(c, T, a, b, 5, top, (), 1.7, .8)
    for U, u, v in ((west(b), -SOUTH - 2.9, -SOUTH), (east(a), SOUTH, SOUTH + 2.9)): stones(c, U, u, v, 5, top, (), 1.4, .8)
    c.box(a - .3, b + .3, top, top + .5, SOUTH - .2, SOUTH + 3.2, 'coping2', .06); c.box(a - .2, b + .2, top + .5, top + .9, SOUTH - .2, SOUTH + 3.0, 'iron2', .04)
    for x in (a + .4, b - .4): c.box(x - .45, x + .45, 5, top + .1, SOUTH + 2.8, SOUTH + 3.35, 'iron2', .05); c.box(x - .1, x + .1, 5, top, SOUTH + 3.3, SOUTH + 3.42, 'brass', .02)


# ---------------------------------------------------------------- the rock
def crag(c, x, z, r, low, high, k):
    """A column of basalt, six-sided as they stand all over this island, with a paler cap."""
    turn = .3 * hash2(k, 3); lean = Vector(((hash2(k, 4) - .5) * .5, 0, (hash2(k, 5) - .5) * .5))
    ring = lambda q, y, o: [Vector((x + q * math.cos(turn + i * math.tau / 6), y, z + q * math.sin(turn + i * math.tau / 6))) + lean * o for i in range(6)]
    col = ('crag', 'crag2', 'crag3', 'crag')[k % 4]
    rows = [ring(r, low, 0), ring(r, high - .14, 1), ring(r * .86, high, 1)] if not c.lod else [ring(r, low, 0), ring(r, high, 1)]
    c.skin(rows, col, False)
    c.flat([p + Vector((0, .02, 0)) for p in rows[-1]], 'crag4' if k % 3 else 'crag2', (0, 1, 0))


def rock(c):
    """Columns that have grown up against the long walls and over their corners: the mountain holds the hall between them."""
    k = 0
    def line(ground, z, s, x0, x1, rise, step=1.12, rows=3, skip=()):
        nonlocal k
        for row in range(rows):
            x = x0 + (row % 2) * step / 2
            while x < x1:
                k += 1
                g, w = on(ground, x), z + s * (.35 + row * step * .86)
                h = g + rise(x) * (1 - row / (rows + .4)) * (.6 + .75 * hash2(k, 1)) + .3
                if not any(a < x < b for a, b in skip): crag(c, x + .2 * (hash2(k, 2) - .5), w, step * .62, g - 2.0, h, k)
                x += step
    line(NORTH_GROUND, NORTH, -1, -3.6, 6.6, lambda x: 7.4 - .62 * (x + 3.6), rows=4)
    line(NORTH_GROUND, FURNACE[2], -1, 6.9, 13.8, lambda x: 3.0 - .3 * (x - 6.9), rows=3, skip=((7.0, 8.8),))
    line(SOUTH_GROUND, SOUTH, 1, -3.4, 5.2, lambda x: 2.6 + .1 * x, rows=3)
    line(SOUTH_GROUND, SOUTH, 1, 13.9, 26.4, lambda x: 4.2 - .12 * (x - 13), rows=3, skip=((17.9, 19.9), (24.4, 26.4)))
    for x, z, r, y in ((-1.7, NORTH + .4, .95, 18.4), (-2.5, NORTH + 1.5, .9, 19.0), (-1.9, NORTH + 2.4, .8, 17.8), (-2.9, NORTH - .4, .9, 17.2), (-1.6, NORTH - .8, .8, 16.2), (-.7, NORTH - .7, .75, 15.0), (-1.8, SOUTH - .3, .95, 21.0), (-2.6, SOUTH - 1.4, .9, 20.4), (-2.0, SOUTH - 2.4, .8, 19.4), (-2.8, SOUTH + .6, .9, 22.4), (-1.2, SOUTH + .8, .8, 20.0)):
        k += 1; crag(c, x, z, r, 9, y, k)


def shell(c):
    for make in (masses, roof, long_walls, furnace_back, aqueduct, rock): make(c)
