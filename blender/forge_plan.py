"""The Cinder Forge's measurements, in meters: +x east out to sea, +y up from the sea's level, +z south. The hall stands over the
fairway and its quay, and the dock lies in the mountain behind it. The walls that are drawn and the boxes that are bumped into both
come from here, so they cannot disagree. Nothing here needs Blender."""
import math

FLOOR, BED = 1.54, -2.7  # one plate over the ground of the notch, and just over the bed of the channel
WATER = .06
HALL = (0, 25.2, -23.1, 6.3)  # x0, x1, z0, z1 inside
QUAY = -6.3  # its edge: the fairway is between this and the south wall
NORTH, SOUTH = -25.2, 10.5  # outside of the long walls, a little way into the slope
FACE = 26.6  # outside of the wall toward the sea
WEST = -1.4  # the dock's side of the wall between hall and dock
CAST = (7.7, 17.5, -19.6, -9.8)  # the casting floor: 7 by 7 cells
RIM = .35  # the frame around it. Floor and frame are the game's own pieces, a puzzle in the destination's file, so the hall leaves a hole for them
FURNACE = (7.2, 18, -28, -21.4)
MOUTH = (2.3, FLOOR, 5.4)  # half its width, its sill and where its arch springs
DOOR = (-16.8, -13.3, FLOOR + 5)  # z0, z1, top
SPRING, RADIUS = 5.76, 6.3  # of the water gate's arch
PORCH, PORCH_TOP = 33.0, 15.4  # how far the arch comes out between the towers: a little past them
TOWER = (26.6, 32.9)
TOWERS = ((-12.6, -6.3), (6.3, 12.6))
TOWER_TOP = 27.6
APRON = (26.6, 39.3, -24.5, QUAY)
PORTAL = (20.2, 23.6, 2.94, 7.5)  # the way in from the beach: x0, x1, its threshold and its top
PORTAL_OUT = -30.2  # how far north its porch comes
# Before that way in: the forecourt and the yard beside it, both as high as its threshold, as x0, x1, z0, z1; the way up to it over
# its whole width, and down from the yard to the landing ground (from x to x, and from z to z in steps). A palm stands there in a well.
COURT, YARD = (18.4, 29.5, -38.2, PORTAL_OUT), (25.4, 29.5, PORTAL_OUT, -26.3)
COURT_STEPS, YARD_STEPS = (19.3, 25.4, .45, 2), (27.2, 29.3, .45, 4)
WELL = (26.6, 28.4, -35.3, -33.5)
CURBS = ((25.4, 29.5, -38.2, -37.75), (29.05, 29.5, -37.75, -26.3))
BANK = (18.2, 19.2, -38.2, PORTAL_OUT)
BASKETS = (17.3, -31.0), (26.9, -31.3)
CART = 24.9, -36.1
# What stands there (forge_land.py): what, x, z, how far it is turned, its size; and its solid boxes as (x0, x1, height, z0, z1).
OUTDOORS = (('plates', 26.25, -28.1, 90, 1), ('anchor', 28.1, -36.6, 40, 1.05), ('coil', 26.2, -36.8, 0, .9), ('crates', 28.4, -29.6, -90, 1.1), ('post', 19.75, -37.5, 90, 1), ('post', 25.0, -37.6, 90, 1), ('gear', 19.85, -31.6, 62, 1))
OUTDOOR_BOXES = ((25.55, 26.95, 2.4, -30.1, -26.2), (27.4, 28.8, 2.4, -37.3, -35.9), (25.4, 27.0, .6, -37.6, -36.0), (27.95, 28.85, 1.0, -30.5, -28.7), (24.1, 25.7, 1.1, -36.7, -35.5), (19.2, 20.4, 3.2, -32.5, -30.7))
DOLPHINS = (39.5, 9.2), (48.5, 9.2), (48.5, -9.2)  # piles that show a ship the way in: x and z
# The stairs out of the water, along the quay: where they begin, how far each goes east, how many, and how far they come out
# into the fairway. The lowest is well under a swimmer's feet, and each is a step that somebody walking takes without a jump.
STAIRS = (20.5, .45, 10, 1.5)
RISE = .28
STEPS = ((-25.2, 2.94), (-24.75, 2.66), (-24.3, 2.38), (-23.85, 2.1), (-23.4, 1.82), (-22.95, FLOOR))  # each from there south
OPENING = (-10.5, 6.3, 12.5)  # the way to the dock: z0, z1, top
GATE = (-.7, -2.8, -2.1, 16.8, 15.3, 1.0)  # the middle of its foot; width, height, thickness
GATE_LAMPS = -7.6, -2.1, 3.4  # the lamps over its far side, as z
DOCK = (-25.2, -1.4, -23.1, 8.4)
BASIN = (-23.1, -8.4)  # its west and north edges
FALL = (9.45, 12.9)  # its middle and the height that the lava comes in at
NICHE = (6.95, 11.95, 14.2, 8.9)  # what it falls in: x0, x1, top, back
POOL = 5.35  # how near the fairway its basin comes: 11.65 m are left
BAYS = ((3.5, 2.05), (15.75, 2.25), (21.7, 2.2))  # the arched bays of the south wall: middle and half width
TRUSSES = (.7, 6.3, 12.6, 18.9, 24.5)
CHORD = 15.6
# Outside of the roof, as z and height from south to north: eaves, the raised lantern over the water, and a step in the long side.
ROOF = ((SOUTH + .7, 16.4), (4.2, 22.4), (4.2, 24.6), (0, 25.8), (-4.2, 24.6), (-4.2, 22.4), (-13.3, 20.4), (-13.3, 18.6), (NORTH - .7, 16.0))
THICK = .7
# x, z, radius at the foot and at the top, where it starts and how high it goes
CHIMNEYS = ((12.6, -27.2, 2.9, 1.8, 13, 47), (21.4, -16.6, 1.8, 1.2, 14.5, 35), (3.9, -24.9, 2.1, 1.35, 13.5, 41), (4.4, 8.7, 1.75, 1.15, 14, 39))
LADLE = 19.3, -11.2  # where it hangs
BUTTRESSES = (.4, 6.3, 18.9, 25.4)
AQUEDUCT = ((-6.2, 16.9, 15.4), (9.45, 13.2, 10.4))  # from the river of lava to the south wall: where the lava runs

# The bays of the roof's ridge that are open to the sky, from x to x and from z to z, and where the sun comes in: through those, and
# through the great window (x0, x1, height, z0, z1, how far it goes on).
LIGHTS = ((6.95, 11.95), (13.25, 18.25), (19.55, 23.85))
GLASS = (.55, 3.75)
BEAMS = (*(((a + b) / 2 - .9, (a + b) / 2 + .9, 24.3, .9, 3.2, long) for (a, b), long in zip(LIGHTS, (19, 30, 38))), (22.8, 25.0, 11, -20.8, -18.4, 16), (22.8, 25.0, 11, -17.0, -14.6, 18))
# The openings through which somebody in the hall or the dock sees what is outside, as x0, x1, y0, y1, z0, z1.
SEEN = ((25.2, 33.2, -3, SPRING + RADIUS, -RADIUS, RADIUS), (25.2, 27, FLOOR, 6.6, -16.8, -13.3), (25.2, 27, 8.7, 13.5, -22, -13.3), (20.2, 23.6, FLOOR, 7.5, -30.2, -23.1), *((a, b, 23.6, 26, *GLASS) for a, b in LIGHTS))
# The lamps under shades that hang from the roof: x, z, how high, and their watts.
HANGING = ((3.6, -7.9, 7.95, 230), (22.6, -19.9, 6.95, 260), (21.6, 1.1, 10.95, 260), (12.6, 1.1, 10.95, 260))
# A ring of white lamps over the casting floor, for its colors have to be told apart at a glance: its middle, height and radius. A
# player's camera goes up to 14.0 there (src/game/view.ts: 11 m off with a piece in hand, zoomed out, looking down), so its shades end over that.
RING = 12.6, -14.7, 15.15, 2.7
RING_LAMPS, SHADE = 10, .98  # how many, and how deep their shades are
# Lanterns on the trusses, which show the far side of the roof: x and z.
HIGH_LAMPS = tuple((x, z) for x in (6.3, 12.6, 18.9) for z in (-19.0, -11.6))
# What stands about in the hall (forge_things.py): what, x, z, how far it is turned, what it is made with, and its solid boxes as
# (x0, x1, height, z0, z1).
LANTERNS = 4.6, 13.6, 20.6  # posts with a lamp along the edge of the quay
STANDS = (
    ('desk', 15.7, -7.9, -118, {}, ((15.0, 16.5, 1.35, -8.75, -7.15),)),
    ('patterns', 17.55, -8.1, 90, {}, ((17.2, 17.9, 1.9, -9.15, -7.05),)),
    ('bench', 25.14, -11.0, -90, {}, ((24.25, 25.2, 1.0, -12.75, -9.75),)),
    ('anvil', 22.9, -10.3, 30, {}, ((22.5, 23.3, .98, -10.65, -9.95),)),
    ('trough', 24.55, -18.0, 90, {}, ((24.15, 24.95, .74, -18.9, -17.1),)),
    ('bins', 25.15, -21.4, -90, {}, ((23.9, 25.2, .9, -22.95, -19.6),)),
    ('molds', 6.3, -17.6, 90, {}, ((5.72, 6.88, .42, -18.9, -16.3),)),
    ('stack', 19.15, -19.2, 8, {'k': 0}, ((18.6, 19.7, 1.05, -19.8, -15.0),)),
    ('stack', 19.15, -17.95, -5, {'k': 1}, ()),
    ('stack', 19.1, -16.7, 4, {'k': 2}, ()),
    ('stack', 19.15, -15.5, -3, {'k': 3}, ()),
    ('plates_cart', 8.6, -8.0, 14, {}, ((7.95, 9.3, .7, -8.5, -7.5),)),
    ('cart', 5.05, -16.4, 90, {}, ((4.5, 5.6, 1.1, -17.15, -15.65),)),
    ('cart', 5.05, -14.4, 90, {}, ((4.5, 5.6, 1.1, -15.15, -13.65),)),
    ('derrick', 17.55, -6.75, 0, {}, ((17.3, 17.8, 3.5, -7.0, -6.5),)),
    *(('lantern', x, -6.65, 0, {}, ((x - .12, x + .12, 2.8, -6.77, -6.53),)) for x in LANTERNS),
    ('brazier', 6.7, -7.75, 0, {}, ((6.35, 7.05, 1.0, -8.1, -7.4),)),
    ('brazier', 24.4, -7.5, 0, {}, ((24.05, 24.75, 1.0, -7.85, -7.15),)),
)

# ---------------------------------------------------------------- the rock over the dock
TILE, BRICK = .7, .42
I0, I1, J0, J1 = 48, 85, -31, 20  # the island's tiles that it covers: from, and up to but not with
AT = 60.9, 3.5  # the model's origin in the destination's own meters
RIVER = ((33, 10.6), (39, 11.6), (46.6, 13.8))  # how the lava crosses it, in the destination's own meters
# The natural ground around it in whole bricks: along the north and south from tile 47, and down the west from tile -32.
RIM_NORTH = [83, 82, 81, 80, 78, 76, 75, 72, 70, 68, 65, 62, 60, 57, 55, 53, 50, 48, 46, 45, 43, 41, 40, 39, 37, 36, 35, 34, 33, 32, 32, 31, 30, 29, 29, 28, 27, 27, 26, 26]
RIM_SOUTH = [114, 112, 109, 107, 105, 103, 101, 99, 97, 95, 93, 91, 89, 87, 85, 83, 80, 77, 75, 72, 70, 68, 65, 63, 62, 60, 58, 56, 54, 53, 51, 49, 48, 46, 45, 43, 42, 41, 40, 39]
RIM_WEST = [83, 85, 86, 88, 89, 90, 91, 92, 92, 93, 95, 96, 98, 99, 101, 102, 104, 106, 107, 109, 110, 112, 113, 114, 115, 116, 117, 118, 120, 121, 122, 123, 124, 125, 126, 126, 127, 127, 127, 127, 127, 127, 126, 125, 124, 123, 122, 121, 120, 119, 118, 117, 114]


def hash2(i, j, k=0):
    v = math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453
    return v - math.floor(v)


def noise(x, y, k=0):
    """Smooth, from -1 to 1."""
    i, j = math.floor(x), math.floor(y)
    u, v = x - i, y - j
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    a, b, c, d = (hash2(i + p, j + q, k) for q in (0, 1) for p in (0, 1))
    return 2 * ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) - 1


def ceiling(x, z):
    """The cave's roof before it is made rough: high in the middle, and closing at its west end."""
    x0, x1, z0, z1 = DOCK
    across = min(1, abs(z - (z0 + z1) / 2) / ((z1 - z0) / 2))
    deep = min(1, max(0, (x - x0 + .4) / 6))
    top = (17.2 + .8 * math.sin(x * .5)) * (.36 + .64 * math.sin(deep * math.pi / 2) ** .9)
    return FLOOR + (top - FLOOR) * (1 - across ** 2.7) ** (1 / 2.7)


def off_river(x, z):
    """Meters from the middle of the lava that crosses the rock."""
    best = 1e9
    for (ax, az), (bx, bz) in zip(RIVER, RIVER[1:]):
        t = max(0, min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))
        best = min(best, math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z))
    return best


def rock():
    """How high the rock is on each tile, and whether lava runs there. It is stretched between the natural ground on three sides and
    the hall's back wall on the fourth, stays clear of the cave, and goes up in terraces of whole bricks like the island's own."""
    ni, nj = I1 - I0 + 2, J1 - J0 + 2
    h = [[0.0] * nj for _ in range(ni)]
    for a in range(ni):
        h[a][0], h[a][-1] = RIM_NORTH[a] * BRICK, RIM_SOUTH[a] * BRICK
        for b in range(1, nj - 1): h[a][b] = h[a][0] + (h[a][-1] - h[a][0]) * b / (nj - 1)
    for b in range(nj):
        h[0][b] = RIM_WEST[b] * BRICK
        t = b / (nj - 1)
        h[-1][b] = h[-1][0] + (h[-1][-1] - h[-1][0]) * t + 7.6 * math.sin(math.pi * t) ** .8
    for _ in range(260):
        for a in range(1, ni - 1):
            for b in range(1, nj - 1): h[a][b] += 1.7 * ((h[a - 1][b] + h[a + 1][b] + h[a][b - 1] + h[a][b + 1]) / 4 - h[a][b])
    out = {}
    for a in range(1, ni - 1):
        for b in range(1, nj - 1):
            i, j = I0 + a - 1, J0 + b - 1
            x, z = (i + .5) * TILE, (j + .5) * TILE
            inner = min(1, min(a, b, nj - 1 - b, ni - 1 - a) / 6)
            y = h[a][b] + inner * (2.1 * noise(x * .16, z * .16) + .9 * noise(x * .4, z * .4, 3))
            terrace = round((y + .5 * noise(x * .7, z * .7, 5)) / 2.1) * 2.1
            y += (terrace - y) * .72 * inner
            hot = off_river(x, z)
            if hot < 1.9: y = h[a][b] - .5
            mx, mz = x - AT[0], z - AT[1]
            if DOCK[0] < mx < DOCK[1] and DOCK[2] < mz < DOCK[3]: y = max(y, ceiling(mx, mz) + 1.5)
            out[i, j] = max(1, round(y / BRICK)) * BRICK, hot < 1.9
    return out


# ---------------------------------------------------------------- what is solid
def roof_at(z):
    """The underside of the roof."""
    pts = sorted(ROOF)
    for (a, p), (b, q) in zip(pts, pts[1:]):
        if a <= z <= b and b > a: return p + (q - p) * (z - a) / (b - a) - THICK
    return ROOF[-1][1] - THICK


def tower_radius(y):
    """Of the furnace shell on each tower."""
    pts = ((9.4, 2.7), (12, 3.0), (15, 2.85), (24.6, 2.15))
    for (a, p), (b, q) in zip(pts, pts[1:]):
        if y <= b: return p + (q - p) * (max(y, a) - a) / (b - a)
    return pts[-1][1]


def patches(top, over=.42):
    """The tiles of the rock in as few oblongs as will do, none of them with more than `over` between its highest and its lowest
    tile: i0, i1, j0, j1, lowest, highest."""
    left, out = set(top), []
    while left:
        i, j = min(left, key=lambda k: (k[1], k[0]))
        low, high, wide, deep, best = 1e9, -1e9, 99, 0, None
        while (i, j + deep) in left:
            w, a, b = 0, low, high
            while w < wide and (i + w, j + deep) in left:
                p, q = min(a, top[i + w, j + deep]), max(b, top[i + w, j + deep])
                if q - p > over + 1e-6: break
                a, b, w = p, q, w + 1
            if not w: break
            wide, low, high, deep = w, a, b, deep + 1
            if best is None or wide * deep > best[0]: best = wide * deep, (i, i + wide, j, j + deep, low, high)
        i0, i1, j0, j1, low, high = best[1]
        out.append(best[1])
        left -= {(x, y) for x in range(i0, i1) for y in range(j0, j1)}
    return out


def rocks():
    """The rock in as many models as its solid boxes need, 200 to each, from west to east: the tiles of each, its boxes, and where
    its middle is. Under the thin steps that somebody can stand on, thick boxes go down to the roof of the cave."""
    top = {k: h for k, (h, _) in rock().items()}
    side = lambda i, k: i * TILE - AT[k]
    thick = []
    xs = (-27.3, -25.2, -23.4, -20.5, -16.8, -12.6, -8.4, -4.9, -1.4)
    zs = (-24.5, -23.1, -22.1, -20.4, -17.5, -14, -10.5, -7, -3.5, 0, 3, 5.4, 7.3, 8.4, 9.8)
    for x0, x1 in zip(xs, xs[1:]):
        for z0, z1 in zip(zs, zs[1:]):
            x, z = (x0 + x1) / 2, (z0 + z1) / 2
            low = min(h for (i, j), h in top.items() if x0 <= side(i + .5, 0) <= x1 and z0 <= side(j + .5, 1) <= z1)
            shut = not (DOCK[0] < x < DOCK[1] and DOCK[2] < z < DOCK[3])
            foot = BED - 1 if shut else ceiling(x, z) - .3
            thick.append((x0, x1, foot, max(foot + .3, low - .5), z0, z1))
    whole = sorted(patches(top), key=lambda p: (p[0] + p[1]))
    parts = math.ceil((len(whole) + len(thick)) / 185)
    out = []
    for k in range(parts):
        mine = whole[len(whole) * k // parts:len(whole) * (k + 1) // parts]
        tiles = {(i, j) for i0, i1, j0, j1, _, _ in mine for i in range(i0, i1) for j in range(j0, j1)}
        solid = [(side(i0, 0), side(i1, 0), low - 2.4, (low + high) / 2, side(j0, 1), side(j1, 1)) for i0, i1, j0, j1, low, high in mine]
        out.append([tiles, solid + thick[len(thick) * k // parts:len(thick) * (k + 1) // parts], (-22.4 + 18 * k / max(1, parts - 1), -7.7)])
    return out


def roof_strips():
    """The roof in level strips, close enough that somebody on it stands on what can be seen."""
    out = []
    pts = sorted(ROOF)
    for (a, p), (b, q) in zip(pts, pts[1:]):
        if b - a < .01: continue
        n = max(1, math.ceil(abs(q - p) / .4))
        for k in range(n): out.append((WEST, FACE, p + (q - p) * (k + .5) / n - THICK - .2, p + (q - p) * (k + .5) / n, a + (b - a) * k / n, a + (b - a) * (k + 1) / n))
    return out


def stairs():
    """The stairs out of the water as (x0, x1, top), from the quay down."""
    x, run, n, _ = STAIRS
    return [(x + k * run, x + (k + 1) * run, FLOOR - RISE * (k + 1)) for k in range(n)]


def court_steps():
    """Up to the forecourt from the north, as (x0, x1, z0, z1, top), from the highest down."""
    a, b, run, n = COURT_STEPS
    return [(a, b, COURT[2] - run * (k + 1), COURT[2] - run * k, PORTAL[2] - RISE * (k + 1)) for k in range(n)]


def yard_steps():
    """Down from the yard to the landing ground, the same way."""
    a, b, run, n = YARD_STEPS
    return [(a, b, YARD[3] + run * k, YARD[3] + run * (k + 1), PORTAL[2] - RISE * (k + 1)) for k in range(n)]


def round_cast(x0, x1, z0, z1):
    """A stretch of the hall's floor without the casting floor and its frame, in four oblongs: (x0, x1, z0, z1)."""
    a, b, c, d = CAST[0] - RIM, CAST[1] + RIM, CAST[2] - RIM, CAST[3] + RIM
    return [(x0, a, z0, z1), (b, x1, z0, z1), (a, b, z0, c), (a, b, d, z1)]


def solids():
    """Every box of the building that stops somebody, as (x0, x1, y0, y1, z0, z1)."""
    out = []
    add = lambda *b: out.append(b)
    x0, x1, z0, z1 = HALL
    p0, p1, sill, top = PORTAL
    deep = BED - .3
    for a, b, c, d in round_cast(WEST, FACE, z0, QUAY): add(a, b, deep, FLOOR, c, d)
    for a, b, y in stairs(): add(a, b, BED, y, QUAY, QUAY + STAIRS[3])  # not x0 and x1: the walls below are measured from the hall's
    add(*APRON[:2], -6.8, FLOOR, *APRON[2:])
    # The long walls and the two ends, around their openings.
    add(WEST, p0, 0, 16.4, NORTH, z0)
    add(p1, FACE, 0, 16.4, NORTH, z0)
    add(p0, p1, top, 16.4, NORTH, z0)
    for (z, y), (w, _) in zip(STEPS, STEPS[1:]): add(p0, p1, 0, y, z, w)
    add(p0 - 1.8, p1 + 1.8, 0, sill + .12, PORTAL_OUT, NORTH)
    a, b, c, d = COURT
    u, v, w, t = WELL
    for q in ((a, b, c, w), (a, b, t, d), (a, u, w, t), (v, b, w, t), YARD): add(*q[:2], -.8, sill, *q[2:])
    for *q, y in court_steps() + yard_steps(): add(*q[:2], -.8, y, *q[2:])
    for q in CURBS: add(*q[:2], sill, sill + .84, *q[2:])
    add(*BANK[:2], 1, sill + .24, *BANK[2:])
    for a, b, h, c, d in OUTDOOR_BOXES: add(a, b, sill, sill + h, c, d)
    for x, z in BASKETS: add(x - .9, x + .9, 1, sill + 2.4, z - .9, z + .9)
    for x, z in DOLPHINS: add(x - .7, x + .7, -7, 3.2, z - .7, z + .7)
    add(p0 - 1.8, p0, sill, 10.2, PORTAL_OUT + .4, NORTH)
    add(p1, p1 + 1.8, sill, 10.2, PORTAL_OUT + .4, NORTH)
    add(p0, p1, top, 10.2, PORTAL_OUT + .4, NORTH)
    add(WEST, NICHE[0], deep, 17.4, z1, SOUTH)
    add(NICHE[1], FACE, deep, 17.4, z1, SOUTH)
    add(NICHE[0], NICHE[1], deep, 17.4, z1 + .9, SOUTH)
    add(x0, 3.6, FLOOR, 11, z0, -11.8)  # the stoves
    for a, b in ((x0 + 1.7, NICHE[0] - .3), (NICHE[1] + .3, x1)): add(a, b, 10.7, 11.1, z1 - 1.28, z1)
    for *_, own in STANDS:
        for a, b, h, c, d in own: add(a, b, FLOOR, FLOOR + h, c, d)
    for x, z, y, _ in HANGING[:2]: add(x - .6, x + .6, y, y + .6, z - .6, z + .6)  # so that no camera looks through them
    add(3.9, 6.85, FLOOR, 6.7, z0, z0 + 2.55)  # the engine that blows the furnace
    add(18.65, 19.45, FLOOR, 10.6, z0, z0 + .7)  # the ladder to its gallery
    add(LADLE[0] - 1.35, LADLE[0] + 1.35, 5.5, 8, LADLE[1] - 1.6, LADLE[1] + 1.6)
    add(x1, FACE, FLOOR, 18, z0, DOOR[0])
    add(x1, FACE, DOOR[2], 18, *DOOR[:2])
    add(x1, FACE, FLOOR, 20, DOOR[1], QUAY)
    add(x1, FACE, PORCH_TOP, 24, -6.3, 6.3)
    add(WEST, x0, FLOOR, 18, z0, OPENING[0])
    add(WEST, x0, OPENING[2], 21, *OPENING[:2])
    for a, b in ((0, 2.6), (2.6, 4.5), (4.5, 5.7), (5.7, 6.3)):  # the arch
        low = SPRING + math.sqrt(max(0, RADIUS ** 2 - ((a + b) / 2) ** 2))
        for s in (-1, 1): add(x1, PORCH, low, PORCH_TOP, *sorted((s * a, s * b)))
    cx = sum(TOWER) / 2
    for a, b in TOWERS:
        add(*TOWER, -6.6, 9.4, a, b)
        for low, high in ((9.4, 14.5), (14.5, 19.5), (19.5, 25)):
            r = tower_radius((low + high) / 2) * .92
            add(cx - r, cx + r, low, high, (a + b) / 2 - r, (a + b) / 2 + r)
        add(cx - 3.1, cx + 3.1, 25, 25.5, (a + b) / 2 - 3.1, (a + b) / 2 + 3.1)
        add(cx - 1.6, cx + 1.6, 25.5, 28.6, (a + b) / 2 - 1.6, (a + b) / 2 + 1.6)
    out += roof_strips()
    add(FURNACE[0], FURNACE[1], FLOOR, 10, FURNACE[2], FURNACE[3] - 1)
    add(8.65, 16.55, FLOOR, 10, FURNACE[3] - 1, FURNACE[3])
    add(FURNACE[0] - .1, FURNACE[1] + 2, 10.6, 10.95, z0, -19.75)  # the gallery that it is fed from
    add(9, 16.2, 10, 17, -28, -22.6)
    for x, z, r, s, low, high in CHIMNEYS: add(x - r * .85, x + r * .85, low, high, z - r * .85, z + r * .85)
    for x in BUTTRESSES[:2]:
        add(x - .9, x + .9, 0, 7.5, NORTH - 2.6, NORTH)
        add(x - .9, x + .9, 7.5, 13, NORTH - 1.4, NORTH)
    add(NICHE[0], NICHE[1], BED, .8, POOL, z1 + .9)
    add(NICHE[0] - 1.4, NICHE[1] + 1.4, 0, FALL[1] + 4.2, SOUTH, SOUTH + 2.9)
    (ax, ay, az), (bx, by, bz) = AQUEDUCT
    for k in range(4):
        p, q = k / 4, (k + 1) / 4
        z, y = az + (bz - az) * (p + q) / 2, ay + (by - ay) * (p + q) / 2
        add(ax + (bx - ax) * p, ax + (bx - ax) * q, y - 1.4, y + .4, z - 1.6, z + 1.6)
    return out


def quays():
    """The floor of the dock."""
    deep = BED - .3
    return [(DOCK[0], WEST, deep, FLOOR, DOCK[2], BASIN[1]), (DOCK[0], BASIN[0], deep, FLOOR, BASIN[1], DOCK[3]), (DOCK[0], WEST, -6, BED, BASIN[1], DOCK[3])]


def boxes(solid):
    """The same as centers and half sizes, the way the game wants them."""
    r = lambda v: int(v) if round(v, 3) == int(v) else round(v, 3)
    return [
        [r((x0 + x1) / 2), r((y0 + y1) / 2), r((z0 + z1) / 2), r((x1 - x0) / 2), r((y1 - y0) / 2), r((z1 - z0) / 2)]
        for x0, x1, y0, y1, z0, z1 in solid
    ]


CENTER = (12.6, -8.4)  # where the building's own model has its origin, so that all of it is solid for whoever comes near it


def away_box(x0, x1, y0, y1, z0, z1):
    """A box in the building's own frame, from its lesser to its greater sides."""
    return [round(v, 3) for v in (x0 - CENTER[0], x1 - CENTER[0], y0, y1, z0 - CENTER[1], z1 - CENTER[1])]


def away_beam(x0, x1, y, z0, z1, long): return [round(v, 3) for v in (x0 - CENTER[0], x1 - CENTER[0], y, z0 - CENTER[1], z1 - CENTER[1], long)]


def data():
    """What the game is told. A site's boxes count from its own middle."""
    _, _, _, w, h, t = GATE
    away = lambda solid, x, z: boxes([(a - x, b - x, c, d, e - z, f - z) for a, b, c, d, e, f in solid])
    far = [260, 900]
    inside = away_box(-27.2, 25.2, -3, 15.6, -23.1, 8.4)
    smoke = [[round(x - CENTER[0], 3), high, round(z - CENTER[1], 3), s] for x, z, _, s, _, high in CHIMNEYS]  # the mouth of each, and half how wide it is
    sites = {
        'forge': {'draw': [190, 900], 'size': 48, 'smoke': smoke, 'within': {'box': inside, 'seen': [away_box(*b) for b in SEEN]}, 'blocks': away(solids(), *CENTER)},
        'forgeHall': {'draw': [30, 500], 'size': 30, 'blocks': [], 'box': away_box(-1.4, 26.6, -3, 25.8, -25.2, 9)},
        'forgeDock': {'draw': [30, 500], 'size': 42, 'blocks': [], 'box': away_box(-27.2, -1.3, -3, 18.6, -24.2, 9.2)},
    }
    # What is solid in the dock is shared out among the rocks around it: a site is only solid while somebody is near its middle.
    from forge_dock_plan import solids as dock
    parts, inside = rocks(), quays() + dock()
    for k, (_, solid, middle) in enumerate(parts):
        sites['forgeRock' + 'ABCDEF'[k]] = {'draw': far, 'size': 27, 'blocks': away(solid + inside[k::len(parts)], *middle)}
    # The sluice gate is a door: the casting floor opens it. It sinks until its top is under the bed of the channel.
    lit = [{'site': site, 'map': [f'{file}-map', f'{file}-map-half'], 'points': f'{file}-points'} for site, file in (('forge', 'forge-out'), ('forgeHall', 'forge'), ('forgeDock', 'forge-dock'))]
    light = {'at': 'volcano-island', 'of': lit, 'air': 'forge-air', 'beams': [away_beam(*b) for b in BEAMS]}
    return {'pack': 'forge', 'sites': sites, 'doors': {'forgeGate': {'size': [w, h, t], 'sinks': h + .2}}, 'light': light}


def write(path):
    """Plain JSON with two spaces, and each block on a line of its own, as Prettier leaves them."""
    import json, re
    text = json.dumps(data(), indent=2)
    text = re.sub(r'\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]', lambda m: '[' + re.sub(r',\s+', ', ', m[1]) + ']', text)
    text = re.sub(r'\[\s+(\[[^\[\]]*\])\s+\]', r'[\1]', text)
    with open(path, 'w') as f: f.write(text + '\n')
