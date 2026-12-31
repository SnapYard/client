"""The dock's measurements, in the hall's meters (forge_plan.py): the rock of the cave as columns of basalt, where lava runs through
it, and what the smiths have set into it. What is drawn (forge_cave.py, forge_dock.py, forge_yard.py) and what is solid both come from
here. Nothing here needs Blender."""
import math
from functools import lru_cache
from forge_plan import BASIN, BED, DOCK, FLOOR, OPENING, WATER, WEST, ceiling, hash2, noise

X0, X1, Z0, Z1 = DOCK
R = .66  # of a column, from its middle to a corner
# The ship lies along z = 0 from x = -22.6 to -2.6, 2.8 m to each side. Nothing comes nearer to her than 4 m but the gangway.
CLEAR, OVER = 6.85, 11.25
BERTH = -11.0, -9.7  # where somebody stands to go aboard
STAGE = (-13.3, -8.7, -11.3, BASIN[1])
GANGWAY = (-11.9, -10.1, BASIN[1], -3.4)  # its end is .6 m from the hull
GANGWAY_UP = .4  # how much higher that end is
PATH = (-13.5, -11.5)  # the lit walk along the ledge, as z
WALK = -24.95, -23.35  # and around the end of the basin, as x

# Where lava shows in the vault, as x and z: a trunk along the ship's far side, limbs down to the water, and limbs over the works.
VEINS = (
    ((-25.0, -1.2), (-21.6, 3.2), (-17.4, 5.0), (-12.2, 4.3), (-7.4, 5.2), (-1.6, 3.6)),
    ((-19.2, 4.6), (-18.8, 7.6)), ((-10.2, 4.7), (-10.3, 7.6)), ((-4.4, 4.6), (-4.2, 7.6)),
    ((-12.2, 4.3), (-10.4, 0), (-12.4, -4.6), (-11.0, -9.6), (-13.6, -14.4), (-13.2, -18.6)),
    ((-21.6, 3.2), (-19.8, -2.6), (-21.6, -8.6), (-20.8, -14.2), (-23.2, -20.6)),
    ((-11.0, -9.6), (-6.4, -12.4), (-4.2, -17.4)),
)
# Where it comes down: x, z, half its width, the foot of the fall, and how far its pool reaches.
FALLS = ((-18.8, 7.95, .62, .3, .78), (-10.3, 7.95, .74, .3, .85), (-4.2, 7.95, .55, .3, .74), (-23.5, -21.6, .72, FLOOR + .5, 1.5))
CASCADE = (-3.9, 2.3, 6.3)  # behind bars in the west wall, astern of the ship: z0, z1, top
CASCADE_BACK = -27.0
STAGINGS = ((-17.6, -11.9), (-8.8, -5.5))  # of timber, against the far wall, as x
DECKS = 2.5, 4.7, 6.9
CRADLE = (-21.4, -18.2, -15.0, -7.0, -4.0)  # where its arms stand, as x
CRANES = -17.4, -6.4  # the bridges over the berth, as x
RAIL = 12.1  # what they run on
RAIL_N, RAIL_S = -9.3, 5.6
POSTS = -22.6, -15.6, -6.2
LAMPS = (-20.6, -14.3, -7.6, -3.4)  # posts along the water
# Lamps under shades, hung from the rock over the works and the walk, and two under the bridges over the ship: x, z, height, watts.
HOODS = ((-20.4, -15.9, 6.95, 140), (-14.4, -17.9, 5.95, 130), (-8.4, -16.9, 5.95, 130), (-3.4, -17.9, 5.95, 120), (-14.4, -12.9, 7.95, 120), (-5.4, -12.9, 7.95, 120), (-17.4, .1, 11.95, 240), (-6.4, .1, 11.95, 240))
# What stands on the ledge: what, x, z, turned by, what it is made with, its solid boxes as (x0, x1, height, z0, z1).
STANDS = (
    ('hearth', -17.9, -20.9, 0, {}, ((-19.4, -16.4, 1.2, -21.9, -19.9),)),
    ('hearth', -10.4, -20.9, 0, {'k': 1}, ((-11.9, -8.9, 1.2, -21.9, -19.9),)),
    ('workbench', -14.15, -21.3, 0, {}, ((-15.8, -12.5, 1.0, -21.7, -20.4),)),
    ('anvil', -17.3, -18.6, 20, {}, ((-17.7, -16.9, .98, -18.9, -18.3),)),
    ('anvil', -10.9, -18.7, 160, {}, ((-11.3, -10.5, .98, -19.0, -18.4),)),
    ('hammer', -5.9, -19.6, 0, {}, ((-7.3, -4.5, 5.2, -20.3, -18.7),)),
    ('plates', -2.1, -18.7, -90, {}, ((-2.9, WEST, 2.4, -20.7, -16.7),)),
    ('ribs', -2.5, -14.8, -90, {}, ((-3.3, WEST, 2.2, -16.2, -13.7),)),
    ('screws', -21.3, -16.5, 0, {}, ((-22.9, -19.7, 2.6, -17.0, -16.0),)),
    ('anchor', -16.9, -16.0, 0, {}, ((-17.9, -15.9, 2.7, -16.5, -15.5),)),
    ('coil', -13.9, -16.4, 0, {}, ((-14.7, -13.1, .8, -17.2, -15.6),)),
    ('coil', -12.2, -16.9, 60, {'r': .6, 'n': 3}, ((-12.8, -11.6, .5, -17.5, -16.3),)),
    ('crates', -23.9, -17.7, 90, {}, ((-24.6, -23.2, 1.1, -18.6, -16.8),)),
    *(('post', x, BASIN[1] - .55, 0, {}, ((x - .13, x + .13, 3.45, BASIN[1] - .68, BASIN[1] - .42),)) for x in LAMPS),
)
ROLLERS = (-7.0, -4.8, -17.9, BASIN[1] - .8)  # a way of rollers level with the floor, from the hammer to the water
BOLLARDS = -15.2, -5.4, -22.0


def base(x, z):
    """What a column stands on."""
    return BED if x > BASIN[0] and z > BASIN[1] else FLOOR


def low(x, z, i, j):
    """How high the rock stands at a place, as broken columns that step down from the walls."""
    h, foot = hash2(i, j, 3), base(x, z)
    for fx, fz, half, *_ in FALLS:  # what has fallen has worn its bed
        if abs(x - fx) < half + .35 and abs(z - fz) < 1.05: return foot
    if x < X0:
        return foot - 9 if CASCADE[0] < z < CASCADE[1] and x > CASCADE_BACK + .5 else 99
    if z > 8.0 or z < Z0 + .55: return 99
    t = foot
    if any(a - .45 < x < b + .45 and c - 1.5 < z < d + .45 for *_, own in STANDS for a, b, _, c, d in own): return foot
    edge = Z0 + 1.9 + .8 * noise(x * .33, 4, 5)
    if z < edge: t = max(t, FLOOR + .5 + 7 * (edge - z) / 1.9 + 1.8 * (h - .5))
    for px, pz, r, high in ((-25.0, -23.0, 4.2, 7), (-1.4, -23.6, 3.3, 6), (-25.6, 8.9, 1.9, 5)):
        d = math.hypot(x - px, z - pz) + .5 * (h - .5)
        if d < r: t = max(t, FLOOR + .2 + high * (1 - d / r))
    if z > 7.35 and not any(a - .5 < x < b + .5 for a, b in STAGINGS): t = max(t, .25 + 3.2 * h * h)
    return t


def high(x, z, i, j):
    """How low the vault hangs there."""
    top = ceiling(x, z)
    if x < X0: return CASCADE[2] - 1.5 * abs((z - sum(CASCADE[:2]) / 2) / 3.1) ** 2 if CASCADE[0] < z < CASCADE[1] else FLOOR
    y = top - max(0, .45 + 1.1 * noise(x * .24, z * .24, 7)) - .75 * hash2(i, j, 1) ** 2 - .25 * noise(x * 1.1, z * 1.1, 8)
    if abs(z) < CLEAR + .5 and x > -23.6: y = max(y, min(OVER + .3 * hash2(i, j, 4), top + 1.2))
    return y


def crown(x, z):
    """How low the vault hangs without its broken ends: what lava runs along."""
    y = ceiling(x, z) - max(0, .45 + 1.1 * noise(x * .24, z * .24, 7))
    return max(y, min(OVER + .3, ceiling(x, z) + 1.2)) if abs(z) < CLEAR + .5 and x > -23.6 else y


def vein(x, z):
    """How far down a vein a place is, in meters, and how far from its middle: or nothing."""
    best = None
    for k, line in enumerate(VEINS):
        run = 3 * k
        for (ax, az), (bx, bz) in zip(line, line[1:]):
            long = math.hypot(bx - ax, bz - az)
            t = max(0, min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / long ** 2))
            d = math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z)
            if best is None or d < best[1]: best = run + long * t, d
            run += long
    return best


@lru_cache
def field(r=R):
    """The rock as columns with six sides: for each its middle, its corners, how high it stands, how low the vault hangs over it, how
    far down a vein it is if lava shows there, and whether rock fills it from floor to vault."""
    wide, deep = math.sqrt(3) * r, 1.5 * r
    def corner(a, b):
        """The columns that meet in a corner all count it the same way, in halves of a width and of a side, and so leave no crack."""
        return a * wide / 2 + .4 * r * (hash2(a, b, 11) - .5), b * r / 2 + .4 * r * (hash2(a, b, 12) - .5)
    out = {}
    for j in range(math.floor((Z0 - 2) / deep), math.ceil((Z1 + 2) / deep) + 1):
        for i in range(math.floor((CASCADE_BACK - 2) / wide), math.ceil((X1 + 1.2) / wide) + 1):
            x, z = (i + .5 * (j % 2)) * wide, j * deep
            if x > X1 + .5: continue
            ring = [corner(2 * i + j % 2 + a, 3 * j + b) for a, b in ((0, 2), (1, 1), (1, -1), (0, -2), (-1, -1), (-1, 1))]
            y0, y1, hot = low(x, z, i, j), high(x, z, i, j), vein(x, z)
            hot = hot[0] if hot[1] < (.7 if hot[0] < 27 else .5) * r / R and y1 - y0 > 2 else None
            if hot is not None: y1 = crown(x, z) + .3
            out[i, j] = {'at': (x, z), 'ring': ring, 'low': y0, 'high': y1, 'hot': hot, 'full': y0 > y1 - .5, 'base': base(x, z)}
    return out


def beside(i, j, k):
    """The column on the other side of side `k`, which goes from corner k to the next."""
    a = j % 2
    return ((i + a, j + 1), (i + 1, j), (i + a, j - 1), (i + a - 1, j - 1), (i - 1, j), (i + a - 1, j + 1))[k]


def solids():
    """What stops somebody in the dock, besides its floor and the rock around it."""
    out = []
    # The broken columns: each row of them along the walls, joined where they are about as high.
    grid = field()
    seen = lambda key: any(n in grid and not grid[n]['full'] for n in (beside(*key, k) for k in range(6)))
    rows = {}
    for key, c in grid.items():
        x, z = c['at']
        if X0 < x < X1 and Z0 < z < Z1 and (seen(key) if c['full'] else c['low'] > c['base'] + .2): rows.setdefault(round(z, 2), []).append((x, min(c['low'], 7), c['base']))
    for z, row in sorted(rows.items()):
        run = []
        for c in sorted(row) + [None]:
            if run and (c is None or c[0] - run[-1][0] > 1.3 or abs(c[1] - run[0][1]) > (.45 if min(c[1], run[0][1]) < 3 else 9)):
                out.append((run[0][0] - .52, min(X1, run[-1][0] + .52), run[0][2], sum(q[1] for q in run) / len(run), z - .5, z + .5)); run = []
            if c: run.append(c)
    for _, _, _, _, _, own in STANDS:
        for a, b, h, c, d in own: out.append((a, b, FLOOR, FLOOR + h, c, d))
    a, b, c, d = GANGWAY
    n = 6
    for k in range(n): out.append((a, b, FLOOR - .5, FLOOR + GANGWAY_UP * (k + 1) / n, c + (d - c) * k / n, c + (d - c) * (k + 1) / n))
    x0, x1, z0, z1 = STAGE
    for x in (x0, x1): out.append((x - .12, x + .12, FLOOR, 5, z0 - .12, z0 + .12))
    out.append((x0 - .05, x0 + .05, FLOOR, FLOOR + 1.1, z0 + 1.2, z1 - .15)); out.append((x1 - .15, x1 + .15, FLOOR, FLOOR + 2, z1 - .3, z1))  # toward the hall it is open
    for p, q in ((x0, a), (b, x1)): out.append((p, q, FLOOR, FLOOR + 1.1, z1 - .2, z1 - .1))
    for s in (a, b): out.append((s - .05, s + .05, FLOOR, FLOOR + 1.4, z1, d))
    for x in POSTS: out.append((x - .3, x + .3, FLOOR, RAIL, RAIL_N - .3, RAIL_N + .3))
    for x in CRADLE:
        for s in (-1, 1): out.append((x - .3, x + .3, BED, 3.2, *sorted((s * CLEAR, s * 8.35))))
    for a, b in STAGINGS: out.append((a, b, BED, DECKS[0], CLEAR, 7.7))
    x, z, *_ = FALLS[3]; out.append((X0, x + 1.75, FLOOR, FLOOR + .7, Z0, z + 1.75))
    out.append((X0 - .3, X0 + .06, FLOOR, 7, *CASCADE[:2]))
    return out
