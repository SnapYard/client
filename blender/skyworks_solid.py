"""What is bumped into of Kestrel Rock where somebody can put a hand on it: on the side of the land, up to over one's head. It is taken
from the stone as it is drawn, for beds step in and out by half a meter and more, and nobody should lean on air there. All in the hall's
own meters (skyworks_plan.py)."""
import itertools
import math
import numpy as np
from skyworks_gallery import HALF, ROOM, corners, edges, landings, spans, stands, stands_in
from skyworks_rock import BEACON, LOOKOUTS, STEP, beds, head, solid, tilt

FINER, SUB, GAP, BACK = 8, 4, 2, .5                 # how many cells lie across a wide one, how many dots across a cell, and across a gap to be shut. How far back a block goes
MOST = .52                               # how much of a cell has to be stone
EDGE = -11                               # the first row of wide cells that is worked so: north of it there is only the sea
STORY = (-1.2, 2.1, 3.1, 4.2, 5.3, 6.3, 7.4, 9.4)  # each is asked for by itself. The last one ends over the head of whoever stands on the terrace


def cut(tris, y):
    """Where a level cuts what is drawn: places close together along it, and the way out of the stone at each."""
    p = tris[(tris[:, :, 1].min(1) < y) & (tris[:, :, 1].max(1) > y)]
    ends = []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        t = (y - p[:, a, 1]) / np.where(p[:, b, 1] == p[:, a, 1], 1, p[:, b, 1] - p[:, a, 1])
        ends.append(np.where(((t >= 0) & (t < 1) & (p[:, b, 1] != p[:, a, 1]))[:, None], p[:, a] + (p[:, b] - p[:, a]) * t[:, None], np.nan))
    ends = np.stack(ends, 1)[:, :, [0, 2]]
    # Of three sides two are cut, so the two ends are the ones that are not missing.
    order = np.argsort(np.isnan(ends[:, :, 0]), axis=1, kind='stable'); ends = np.take_along_axis(ends, order[:, :2, None], 1)
    n = int(np.ceil(np.linalg.norm(ends[:, 1] - ends[:, 0], axis=1).max() / .04)) + 1
    way = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); way /= np.maximum(np.linalg.norm(way, axis=1), 1e-9)[:, None]
    return np.concatenate([ends[:, 0] + (ends[:, 1] - ends[:, 0]) * i / n for i in range(n + 1)]), np.tile(way, (n + 1, 1))


def wider(some, by):
    """Dots, and those within so many of them."""
    for _ in range(by):
        a = np.pad(some, 1); some = a[1:-1, 1:-1] | a[2:, 1:-1] | a[:-2, 1:-1] | a[1:-1, 2:] | a[1:-1, :-2]
    return some


def stone(tris, y, x, z, small):
    """How much of each dot is stone at a height: all that cannot be come to from outside without crossing a face, 0 to 1. A face is as
    good as half. The field has the last word far in and far out, for there is no face where the stone lies against the building."""
    at, way = cut(tris, y)
    def dots(p):
        some, i, j = np.zeros((len(x), len(z)), bool), np.floor((p[:, 0] - x[0]) / small + .5).astype(int), np.floor((p[:, 1] - z[0]) / small + .5).astype(int)
        ok = (i >= 0) & (j >= 0) & (i < len(x)) & (j < len(z)); some[i[ok], j[ok]] = True
        return some
    wall, steep = dots(at), np.abs(way[:, 1]) < .7
    # Every block goes some way back into the rock, though behind it there may be nothing that anybody sees.
    back = np.any([dots(at[steep] - way[steep][:, [0, 2]] * t) for t in np.arange(1, BACK / small) * small], axis=0) & ~wall
    X, Z = np.meshgrid(x, z, indexing='ij'); deep = solid(X.ravel(), y, Z.ravel()).reshape(X.shape)
    # Between two blocks that stand out unalike there can be a gap, for nobody sees into it. A thicker face shuts it.
    shut = wider(wall, GAP) | back | (deep > 1.2); out = (deep < -1.8) & ~shut
    while (more := wider(out, 1) & ~shut).sum() > out.sum(): out = more
    return np.where(wall, .5, ~wider(out, GAP) | back)


def cover(full):
    """Few boxes that fill a block of cells: from, to along each way. They may lie over one another, for that takes fewer."""
    left, out = full.copy(), []
    while left.any():
        spot, best = np.argwhere(left)[0], None
        for order in itertools.permutations(range(3)):
            low, high = spot.copy(), spot + 1
            for axis in order:
                for end, step in ((high, 1), (low, -1)):
                    while True:
                        k = end[axis] if step > 0 else end[axis] - 1
                        if not 0 <= k < full.shape[axis]: break
                        side = [slice(low[q], high[q]) for q in range(3)]; side[axis] = k
                        if not full[tuple(side)].all(): break
                        end[axis] += step
            box = tuple(slice(a, b) for a, b in zip(low, high)); much = left[box].sum()
            if best is None or much > best[0]: best = much, box
        left[best[1]] = False; out.append(tuple(v for q in best[1] for v in (q.start, q.stop)))
    return out


def close(tris, cells):
    """Takes the stories up to one's head out of the wide `cells` on the side of the land, and gives the boxes that stand in their place."""
    mine = [k for k in cells if k[1] >= EDGE]
    if not mine: return []
    s = STEP / FINER; small = s / SUB
    i0, i1, j0, j1 = min(k[0] for k in mine) - 1, max(k[0] for k in mine) + 2, EDGE, max(k[1] for k in mine) + 2
    for k in mine:
        low, high = cells.pop(k)
        if high > STORY[-1] + .3: cells[k] = max(low, STORY[-1]), high
    x, z = i0 * STEP + (np.arange((i1 - i0) * FINER * SUB) + .5) * small, j0 * STEP + (np.arange((j1 - j0) * FINER * SUB) + .5) * small
    ni, nj, full = (i1 - i0) * FINER, (j1 - j0) * FINER, []
    for a, b in zip(STORY, STORY[1:]):
        much = np.mean([stone(tris, a + (b - a) * t, x, z, small) for t in ((.6, .85) if a < 0 else (.2, .5, .8))], axis=0)
        full.append(much.reshape(ni, SUB, nj, SUB).mean((1, 3)) > MOST)
    full, out = np.stack(full, 2), []
    for a, b, c, d, e, f in cover(full): out.append((i0 * STEP + a * s, i0 * STEP + b * s, STORY[e] - (2 if not e else 0), STORY[f], j0 * STEP + c * s, j0 * STEP + d * s))
    return out



def lies(a, b, half, over, under, off=0, out=(0, 0), more=0):
    """A box that lies along the line from one place to another: half as wide, how far over it and under it, how far off it to the side."""
    a, b = np.array(a, float), np.array(b, float); d = b - a; flat = math.hypot(d[0], d[2]); tilt = math.atan2(d[1], flat)
    m = (a + b) / 2 + np.array([out[0] * off, 0, out[1] * off]) + np.array([-d[0] / flat * math.sin(tilt), math.cos(tilt), -d[2] / flat * math.sin(tilt)]) * (over - under) / 2
    return (*m, np.linalg.norm(d) / 2 + more, (over + under) / 2, half, math.degrees(math.atan2(-d[2], d[0])), math.degrees(tilt))


def held(a, b, off=0, out=(0, 0), more=0):
    """The rail along that line. It stands upright, and leaves the feet free: somebody who goes uphill with a shoulder to it would catch on the
    slanting ends of one that lies along the planks, and between it and them."""
    x, y, z, long, _, half, turn, tilt = lies(a, b, .03, 0, 0, off, out, more); t = math.radians(tilt)
    return x, (a[1] + b[1]) / 2 + .81, z, long * math.cos(t), .31 + long * math.sin(abs(t)), half, turn, 0


def round_(x, z, r, low, high, n=8):
    """A drum of twice as many sides as boxes, as `turned` in kit.py makes it."""
    a = math.pi / 2 / n
    return [(x, (low + high) / 2, z, r * math.cos(a), (high - low) / 2, r * math.sin(a), math.degrees(a) * (2 * k + 1), 0) for k in range(n)]


def decks():
    """Everything of timber that one can stand on up there, and its rails, just as skyworks_climb.py draws it. And the beacon."""
    out = []
    # Each lies well over the next one: where slopes only just meet, somebody who runs uphill along the rail can catch.
    for a, b, way, sides in spans():
        out.append(lies(a, b, HALF, .05, .2, more=.12))
        for q in sides: out.append(held(a, b, .71 * q, way))
    for a, b, p, q in corners():
        out.append(lies(a, b, HALF, .05, .2)); out.append(held(p, q, more=.03))
    for (x, y, z), long, wide, (u, w), rails in landings():
        at = lambda p, q: (x + u * p - w * q, y, z + w * p + u * q)
        out.append(lies(at(-long, 0), at(long, 0), wide, .05, .2))
        for p, q in edges(long, wide, rails): out.append(held(at(*p), at(*q)))
    for p, q, y0, y1 in stands():
        out.append((min(p[0], q[0]), max(p[0], q[0]), y0, y1, min(p[1], q[1]), max(p[1], q[1])))
    (x, z), y, k = BEACON, head(), 1.9
    out += round_(x, z, 3.2 * k, y - 1.9, y + .7 * k) + round_(x, z, 1.98 * k, y + .7 * k, y + 5.3 * k) + round_(x, z, 2.75 * k, y + 5.45 * k, y + 5.75 * k)
    out += round_(x, z, 1.66 * k, y + 5.75 * k, y + 9.6 * k, 4)
    for i in range(16):
        a = [math.tau * (i + j) / 16 for j in (0, 1)]; r = 2.65 * k
        out.append(lies(*((x + r * math.cos(t), y + 5.75 * k, z + r * math.sin(t)) for t in a), .03, 1.03 * k, 0))
    return out


def gallery(cells):
    """The boxes of all that, and room to walk there: the wide `cells` are cut where they would stand in the way, and what is stone beside
    the planks is put back in cells a fourth as wide. Gives the boxes, and what is left over of the cells in which one piece stands over
    another, as (cell, foot, top)."""
    at = [np.array(a) + (np.array(b) - np.array(a)) * t for a, b, *_ in spans() for t in (0, .25, .5, .75)]
    for (x, y, z), long, wide, (u, w), _ in landings(): at += [np.array((x + u * p - w * q, y, z + w * p + u * q)) for p in np.linspace(-long, long, 4) for q in np.linspace(-wide, wide, 5)]
    for x, y, z in LOOKOUTS: at += [np.array((x + p, y, z + q)) for p in np.linspace(-2.2, 2.2, 5) for q in np.linspace(-2.2, 2.2, 5)]
    at, out, more, s, free = np.array(at), [], [], STEP / 4, HALF + .1
    for k in list(cells):
        x, z = (k[0] + .5) * STEP, (k[1] + .5) * STEP
        near = np.hypot(np.maximum(0, np.abs(at[:, 0] - x) - STEP / 2), np.maximum(0, np.abs(at[:, 2] - z) - STEP / 2)) < free
        if not near.any(): continue
        low, high = cells.pop(k); cuts = []
        for y in np.sort(at[near, 1]):
            if cuts and y - .2 <= cuts[-1][1]: cuts[-1][1] = y + ROOM
            else: cuts.append([y - .2, y + ROOM])
        left, high = low, high + 2
        for a, b in cuts:
            a, b = max(low, a), min(high, b)
            if a >= b: continue
            if a - left > .2: more.append((k, left, a))
            left = b; n = max(1, round((b - a) / 1.6))
            for i in range(4):
                for j in range(4):
                    u, w = k[0] * STEP + (i + .5) * s, k[1] * STEP + (j + .5) * s; far = np.hypot(np.maximum(0, np.abs(at[:, 0] - u) - s / 2), np.maximum(0, np.abs(at[:, 2] - w) - s / 2)); run = None
                    for h in range(n + 1):
                        p, q = a + (b - a) * h / n, a + (b - a) * (h + 1) / n
                        on = h < n and not (far[(at[:, 1] < q + .1) & (at[:, 1] + ROOM > p)] < free).any() and stands_in(u, (p + q) / 2, w)
                        if on and run is None: run = p
                        if not on and run is not None: out.append((u - s / 2, u + s / 2, run, p, w - s / 2, w + s / 2)); run = None
        if high - 2 - left > .2: more.append((k, left, high - 2))
    mine = decks(); print(f'-- the gallery: {len(mine)} boxes of deck, rail and beacon, {len(out)} of stone beside it, {len(more)} pieces over or under it', flush=True)
    return out + mine, more
