"""Kestrel Rock itself, as numbers: old sandstone in beds, worn back into cliffs, shoulders, arches and stacks. A bed is where `solid` is
over nothing at its height, so what is drawn (skyworks_crag.py) and what is bumped into both come from one rule. The top leans out like
the head of the bird that the rock is named after. All in the hall's own meters (skyworks_plan.py)."""
import functools
import math
import numpy as np
from skyworks_plan import APSE, APSE_SPRING, APSE_WALL, BACK, CENTER, GROUND, HALF, LONG, SPRING, SUN, THICK, WALL, bay_slot, dome, vault_over

LOW = -4.0  # under the lowest wave


def hash2(i, j, k=0):
    v = math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453
    return v - math.floor(v)


def hashes(i, j, k=0):
    v = np.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453
    return v - np.floor(v)


def noise(x, y, k=0):
    """Smooth, from -1 to 1. For numbers and for arrays."""
    i, j = np.floor(x), np.floor(y)
    u, v = x - i, y - j
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    a, b, c, d = (hashes(i + p, j + q, k) for q in (0, 1) for p in (0, 1))
    return 2 * ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) - 1


# Each mass of the rock: where its middle is at a height, and how wide it is there, as (height, x, z, radius) from the bottom up.
MASSES = (
    # The rock proper, with its shoulders, its neck, and the head that looks west with a hooked beak.
    ((-8, -15, -64, 33), (6, -15, -64, 31), (18, -16, -64, 26.5), (34, -17, -65, 20.5), (47, -17, -66, 15.0), (56, -16, -67, 10.2), (61, -16, -67, 8.8), (66.5, -19, -67, 11.4), (73, -21, -67, 13.4), (79, -20, -67, 10.6), (83, -18, -67, 5.5)),
    ((62.2, -40.5, -65, 0), (63.4, -40.5, -65, 2.2), (66, -39.5, -65, 3.8), (69.5, -37, -65, 5.6), (73, -34, -65, 6.8), (76.5, -31, -65, 5.6), (78, -28, -65, 0)),
    # The wing that falls away along the west side of the hall, in three steps.
    ((-8, -31, -36, 19), (8, -31, -36, 17), (22, -29, -38, 13.5), (34, -27, -41, 9.5), (43, -25, -44, 5), (45, -25, -44, 0)),
    ((-8, -28.5, -13, 14), (6, -28, -13, 12.6), (15, -27, -13, 10.6), (24, -26, -14, 7.5), (31, -25.5, -15, 4), (32.5, -25, -15, 0)),
    # Behind the bay and east of it.
    ((-8, 14, -86, 20), (8, 14, -86, 17.5), (22, 12, -86, 13.5), (34, 8, -84, 9), (41, 6, -83, 5), (43, 5, -83, 0)),
    ((-8, 25, -66, 13), (6, 25, -66, 11.6), (13, 25, -67, 9), (19, 25, -69, 5), (20.5, 25, -69, 0)),
    # Low rocks along the east side, under the windows.
    ((-8, 24, -40, 10), (4, 24, -40, 8.6), (7.6, 24, -40, 5), (8.4, 24, -40, 0)),
    ((-8, 25, -6, 9), (6, 25, -6, 8), (12, 24.5, -6, 6), (17.5, 24, -6.5, 3.4), (18.5, 24, -6.5, 0)),
    # Stacks that the sea has cut off. The first holds up the far end of the sea arch.
    ((-8, -63, -88, 9.4), (3, -63, -88, 8.0), (15, -62.5, -88, 7.4), (26, -62, -88, 6.6), (35, -63, -88, 4.6), (41, -63, -88, 2.6), (42, -63, -88, 0)),
    ((-8, -69, -62, 5.8), (5, -69, -62, 4.4), (11, -69, -62, 3.4), (17, -69, -62, 2.2), (18, -69, -62, 0)),
    ((-8, 43, -80, 6.4), (6, 43, -80, 4.8), (15, 43, -80, 3.6), (22, 43.4, -80, 3), (25, 43.4, -80, 0)),
    ((-8, -71, -30, 4.6), (2, -71, -30, 3.6), (8, -71, -30, 2.8), (12, -71, -30, 1.6), (13, -71, -30, 0)),
    # The far foot of the arch over the way up.
    ((-8, -27.5, 17.2, 5.4), (8, -27.5, 16.8, 4.5), (15, -27.5, 15.6, 4.3), (20, -27.5, 14.4, 0)),
)
# Arches: the middle of the opening, the way that it spans (degrees from east to south), half the rock's depth that way, half the opening, its foot, how
# high it is under the crown, and the top of the rock over it.
ARCH = (-27.5, 7.0, 90, 4.0, 5.0, GROUND, GROUND + 8.0, GROUND + 14.2)
SEA_ARCH = (-51.6, -80.0, 37, 4.2, 7.0, -8, 18.5, 28.5)


def between(rows, y):
    """The middle and the radius of a mass at a height, or None."""
    for (a, *p), (b, *q) in zip(rows, rows[1:]):
        if a <= y <= b: t = (y - a) / (b - a); return [u + (v - u) * t for u, v in zip(p, q)]
    return None


def grain(x, z):
    """How the rock is worn at a place, whatever the height: pillars a few meters wide that stand forward or back with a cleft between
    each two, and slower waves."""
    near = []
    i, j = np.floor(x / 6.4), np.floor(z / 6.4)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1): near.append((np.hypot((i + a + .15 + .7 * hashes(i + a, j + b, 1)) * 6.4 - x, (j + b + .15 + .7 * hashes(i + a, j + b, 2)) * 6.4 - z), hashes(i + a, j + b, 3)))
    d, own = np.array([n[0] for n in near]), np.array([n[1] for n in near])
    order = np.argsort(d, axis=0, kind='stable')
    first, second = (np.take_along_axis(d, order[k:k + 1], 0)[0] for k in (0, 1))
    return (np.take_along_axis(own, order[:1], 0)[0] - .5) * 5.4 - 3.4 * np.maximum(0, 1 - (second - first) / 2.3) + 1.7 * noise(x * .09, z * .09, 4)


def ledged(y, k):
    """The rock goes up in cliffs with ledges between them: most of each story is as wide as its foot."""
    story = (12.5, 9.5, 10.5, 9.0, 11.5)[k % 5]
    n, f = divmod(y + 3.0 * k, story)
    f = max(0, (f / story - .74) / .26)
    return (n + f * f * (3 - 2 * f)) * story - 3.0 * k


def carved(x, y, z):
    """How far a place is outside what has been cut out of the rock for the building: less than nothing is in it."""
    best = 1e9
    if -LONG - 1 < z < 60:  # the hall, and all that lies before it
        wide = WALL + .3 if z < 0 else 19.5 if z < 4 else 22
        out = abs(x) - wide
        if z < .4 and abs(x) < wide: out = max(out, y - vault_over(x, THICK) - .15)
        if z > 1.9 and y > GROUND + 3 and x < -19 and z < 30: out = 9  # not the arch
        best = min(best, max(out, -LONG - 1 - z))
    if APSE[2] - 3 < z < BACK + 1.5:
        d = math.hypot(x, min(0, z - APSE[1])) - (APSE[0] + APSE_WALL + .2)
        best = min(best, max(d, y - dome(x, z, 1.4) - .2) if d < 0 else d)
    # The way of the sun into the bay.
    sx, sy, sz = bay_slot()
    t = (x - sx) / SUN[0]
    if t > -3: best = min(best, max(abs(z - (sz + SUN[2] * t)) - 3.4, (sy + SUN[1] * t - 3.2) - y))
    return best


def ceiling(x, z):
    """Over the hall and the bay: the height from which a room is under a place, and one between the two skins of its roof, which is as
    low as rock may be drawn there. A bed is thicker than the roof, so its foot would come out under it. None anywhere else."""
    if APSE[2] < z < BACK and math.hypot(x, min(0, z - APSE[1])) < APSE[0]: return APSE_SPRING - .5, dome(x, z, .95)
    if -LONG < z < 0 and abs(x) < HALF: return SPRING - .5, vault_over(x, .9)
    return None


def solid(x, y, z, worn=None):
    """Over nothing inside the rock, by about as many meters as it is deep in it. x and z may be arrays; `worn` is their `grain`."""
    x, z = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(z, float))
    g = grain(x, z) if worn is None else worn
    best = np.full(x.shape, -9.0)
    for k, rows in enumerate(MASSES):
        m = between(rows, y)
        w = between(rows, max(rows[0][0], min(rows[-1][0], ledged(y, k)))) if y < 58 else m
        if not m or not w or m[2] <= 0: continue
        r = max(m[2], w[2]) if y < 58 else m[2]
        best = np.maximum(best, r + g * min(1, r / 9) - np.hypot(x - m[0], z - m[1]))
    for ax, az, through, half, way, foot, under, over in (ARCH, SEA_ARCH):
        t = math.radians(through); u, v = (x - ax) * math.cos(t) + (z - az) * math.sin(t), (z - az) * math.cos(t) - (x - ax) * math.sin(t)
        inside = np.abs(u) < way
        roof = np.where(inside, foot + (under - foot) * np.sqrt(np.maximum(0, 1 - (u / way) ** 2)) + .5 * g * inside, -20)
        crown = over + .6 * g - .035 * u * u
        span = np.minimum.reduce([half + .55 * g - np.abs(v), y - roof, crown - y, way + 5 - np.abs(u)])
        best = np.maximum(best, span)
        if y > foot: best = np.where(inside & (np.abs(v) < half + 4) & (y < roof), np.minimum(best, y - roof), best)
    for i in np.flatnonzero(best > -4): best[i] = min(best[i], carved(x[i], y, z[i]))
    return best


def beds():
    """The beds from the bottom up: (foot, top, how far it stands out, which kind of stone). Hard beds overhang the soft ones under them."""
    out, y, k = [(LOW, .5, .6, 0), (.5, 2.1, .2, 1)], 2.1, 0
    while y < 83.5:
        thick = (3.2, .6, 1.2, 2.3, .7, 3.7, .9, 1.7, .6, 2.7)[k % 10]
        out.append((y, y + thick, (.45, -.85, .1, .3, -.95, .55, -.75, .15, -.9, .35)[k % 10], (0, 2, 4, 1, 2, 3, 4, 0, 2, 1, 3, 2, 0)[k % 13])); y += thick; k += 1
    return out


# The way from the quay up under the arch to the front of the hall and around its towers, along which the stone is worked out finely.
WAY = ((-74, 7), (-46, 7), (-18, 8), (0, 12), (26, 13))


def beside(x, z):
    """How far a place is from that way."""
    best = 1e9
    for (a, b), (c, d) in zip(WAY, WAY[1:]):
        u, v = c - a, d - b; t = max(0, min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v)))
        best = min(best, math.hypot(x - a - u * t, z - b - v * t))
    return best


def tilt(x, y, z):
    """How far a place of the rock is lifted as it is drawn: the beds dip to the west and roll, less at the sea and by the building."""
    # How far it is from the building and from the way of the sun. It must change slowly, or blocks would be torn where it jumps.
    clear = max(math.hypot(max(0, abs(x) - 19.5), max(0, z - 4), max(0, -82 - z)), y - 34)
    sx, sy, sz = bay_slot(); t = (x - sx) / SUN[0]
    if t > -3: clear = min(clear, math.hypot(max(0, abs(z - (sz + SUN[2] * t)) - 3.9), max(0, sy + SUN[1] * t - 3.7 - y)))
    if y < 2.7 or clear <= 0: return 0
    top = max(0, min(1, (math.hypot(x - BEACON[0], z - BEACON[1]) - 3) / 6)) if y > 70 else 1
    slow, wave = float(noise(x * .055, z * .055, 9)), float(noise(x * .13, z * .13, 13))
    return top * (max(0, min(1, (y - 6) / 16)) * min(1, clear / 7) * (.075 * max(-40, min(40, x - AXIS[0])) + 1.0 * slow) + min(1, (y - 2.7) / 3) * min(1, clear / 3) * .32 * wave)


AXIS = (-17, -66)  # the rock proper stands around this line


LOOKOUTS = ((-27.5, GROUND + 14.9, 7.0), (-40.2, 15.4, -9.0))  # over the arch, and on the wing's shoulder over the way up
BEACON = (-18.6, -66.8)


def head():
    """How high the rock is where the beacon stands."""
    return max(b for a, b, *_ in beds() if solid(BEACON[0], (a + b) / 2, BEACON[1])[0] > .6) - .1


def patches(cells, over):
    """Cells of (low, high) in as few oblongs as will do, whose tops differ by no more than `over`: i0, i1, j0, j1, low, high."""
    left, out = dict(cells), []
    while left:
        i, j = min(left, key=lambda k: (k[1], k[0]))
        tops, lows, wide, deep, best = [], [], 99, 0, None
        while (i, j + deep) in left:
            w = 0
            row = []
            while w < wide and (i + w, j + deep) in left:
                p, q = left[i + w, j + deep]
                if max([t for t in tops + [r[1] for r in row]] + [q]) - min([t for t in tops + [r[1] for r in row]] + [q]) > over or abs(p - (lows + [r[0] for r in row] + [p])[0]) > 2: break
                row.append((p, q)); w += 1
            if not w: break
            wide, deep = w, deep + 1
            tops += [q for _, q in row[:w]]; lows += [p for p, _ in row[:w]]
            if best is None or wide * deep > best[0]: best = wide * deep, wide, deep
        _, w, d = best
        mine = [left.pop((a, b)) for a in range(i, i + w) for b in range(j, j + d)]
        out.append((i, i + w, j, j + d, max(p for p, _ in mine), sum(q for _, q in mine) / len(mine)))
    return out


STEP = 3.2  # the size of a cell that is bumped into
# The rock is drawn with the outside of the hall, whose light it shares. What is bumped into, the foam and the fallen blocks at its foot are
# these three, each with its middle, its size, and which part of the land is its own.
PARTS = (('kestrelRock', (-16, -62), 60, lambda x, z: z < -46), ('kestrelWing', (-30, -20), 50, lambda x, z: z >= -46 and x < 0), ('kestrelFoot', (25, -36), 46, lambda x, z: z >= -46 and x >= 0))


def rocks(drawn):
    """The rock's models, each with its middle, its size, and its solid boxes as (x0, x1, y0, y1, z0, z1). `drawn` is the triangles that
    the rock is drawn with, which count where one can touch it (skyworks_solid.py)."""
    from skyworks_solid import close, gallery
    levels, tops = [(a + b) / 2 for a, b, *_ in beds()], [b for _, b, *_ in beds()]
    where = [(i, j) for i in range(-25, 17) for j in range(-34, 8)]
    x, z = (np.array([(k[a] + .5) * STEP for k in where]) for a in (0, 1))
    worn = grain(x, z)
    inside = np.array([solid(x, y, z, worn) > .3 for y in levels])
    cells = {}
    for n, k in enumerate(where):
        own = np.flatnonzero(inside[:, n])
        if not len(own): continue
        top = foot = int(own[-1])
        while foot and inside[foot - 1, n]: foot -= 1
        if tops[top] > 1: cells[k] = (tops[foot - 1] if foot else -8), tops[top]
    fine = close(drawn, cells); up, more = gallery(cells); fine += up; out = []
    for name, middle, size, mine in PARTS:
        here = lambda k: mine((k[0] + .5) * STEP, (k[1] + .5) * STEP)
        own, fine_ = {k: v for k, v in cells.items() if here(k)}, [b for b in fine if mine(*((b[0], b[2]) if len(b) == 8 else ((b[0] + b[1]) / 2, (b[4] + b[5]) / 2)))]
        fine_ += [(k[0] * STEP, (k[0] + 1) * STEP, a, b, k[1] * STEP, (k[1] + 1) * STEP) for k, a, b in more if here(k)]
        over = 2.4
        while len(found := patches(own, over)) > 196: over += .5
        out.append((name, middle, size, [(i0 * STEP, i1 * STEP, low, high, j0 * STEP, j1 * STEP) for i0, i1, j0, j1, low, high in found] + fine_))
    return out

